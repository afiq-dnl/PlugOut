-- ─────────────────────────────────────────────────────────────────────────────
-- EV Navigator — Community Forum Tables
-- Paste and run the entire file in Supabase → SQL Editor → New query
-- ─────────────────────────────────────────────────────────────────────────────

-- ─── 0. Drop existing tables (safe re-run) ───────────────────────────────────

DROP TABLE IF EXISTS public.forum_replies  CASCADE;
DROP TABLE IF EXISTS public.forum_threads  CASCADE;
DROP FUNCTION IF EXISTS public.inc_reply_count()       CASCADE;
DROP FUNCTION IF EXISTS public.toggle_thread_upvote(text, text) CASCADE;
DROP FUNCTION IF EXISTS public.toggle_reply_upvote(text, text)  CASCADE;
DROP FUNCTION IF EXISTS public.verify_status_report(text, text) CASCADE;

-- ─── 1. Tables ────────────────────────────────────────────────────────────────

CREATE TABLE public.forum_threads (
  id              text        PRIMARY KEY,
  title           text        NOT NULL,
  content         text        NOT NULL,
  category        text        NOT NULL CHECK (category IN ('range_anxiety','hardware','local_updates','charging_tips','general')),
  author_id       text        NOT NULL,
  author_name     text        NOT NULL,
  reputation_tags text[]      NOT NULL DEFAULT '{}',
  vehicle_tag     text,
  upvotes         integer     NOT NULL DEFAULT 0,
  upvoted_by      text[]      NOT NULL DEFAULT '{}',
  reply_count     integer     NOT NULL DEFAULT 0,
  is_pinned       boolean     NOT NULL DEFAULT false,
  is_seed         boolean     NOT NULL DEFAULT false,
  charger_id      text,
  charger_name    text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.forum_replies (
  id               text        PRIMARY KEY,
  thread_id        text        NOT NULL REFERENCES public.forum_threads(id) ON DELETE CASCADE,
  content          text        NOT NULL,
  author_id        text        NOT NULL,
  author_name      text        NOT NULL,
  reputation_tags  text[]      NOT NULL DEFAULT '{}',
  vehicle_tag      text,
  upvotes          integer     NOT NULL DEFAULT 0,
  upvoted_by       text[]      NOT NULL DEFAULT '{}',
  is_status_report boolean     NOT NULL DEFAULT false,
  status_value     text        CHECK (status_value IN ('operational','degraded','offline')),
  verified_by      text[]      NOT NULL DEFAULT '{}',
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- ─── 2. Indexes ───────────────────────────────────────────────────────────────

CREATE INDEX forum_threads_category_idx ON public.forum_threads(category);
CREATE INDEX forum_threads_created_idx  ON public.forum_threads(created_at DESC);
CREATE INDEX forum_threads_pinned_idx   ON public.forum_threads(is_pinned);
CREATE INDEX forum_replies_thread_idx   ON public.forum_replies(thread_id);

-- ─── 3. Trigger: auto-increment reply_count on each new reply ─────────────────

CREATE OR REPLACE FUNCTION public.inc_reply_count()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public.forum_threads
  SET reply_count = reply_count + 1
  WHERE id = NEW.thread_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inc_reply_count ON public.forum_replies;
CREATE TRIGGER trg_inc_reply_count
  AFTER INSERT ON public.forum_replies
  FOR EACH ROW EXECUTE FUNCTION public.inc_reply_count();

-- ─── 4. Row Level Security ────────────────────────────────────────────────────

ALTER TABLE public.forum_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_replies  ENABLE ROW LEVEL SECURITY;

-- Anyone (anon + authenticated) can read
CREATE POLICY "threads_select" ON public.forum_threads FOR SELECT USING (true);
CREATE POLICY "replies_select" ON public.forum_replies  FOR SELECT USING (true);

-- Only authenticated users can post; author_id must match their Supabase UID
CREATE POLICY "threads_insert" ON public.forum_threads
  FOR INSERT WITH CHECK (auth.uid()::text = author_id);
CREATE POLICY "replies_insert" ON public.forum_replies
  FOR INSERT WITH CHECK (auth.uid()::text = author_id);

-- Any authenticated user can update (needed for upvotes via RPC)
CREATE POLICY "threads_update" ON public.forum_threads
  FOR UPDATE USING (auth.uid() IS NOT NULL);
CREATE POLICY "replies_update" ON public.forum_replies
  FOR UPDATE USING (auth.uid() IS NOT NULL);

-- ─── 5. RPC functions (atomic, race-condition-safe) ───────────────────────────

-- Toggle upvote on a thread
CREATE OR REPLACE FUNCTION public.toggle_thread_upvote(p_thread_id text, p_user_id text)
RETURNS public.forum_threads LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE result public.forum_threads;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.forum_threads
    WHERE id = p_thread_id AND p_user_id = ANY(upvoted_by)
  ) THEN
    UPDATE public.forum_threads
    SET upvotes    = GREATEST(0, upvotes - 1),
        upvoted_by = array_remove(upvoted_by, p_user_id)
    WHERE id = p_thread_id RETURNING * INTO result;
  ELSE
    UPDATE public.forum_threads
    SET upvotes    = upvotes + 1,
        upvoted_by = array_append(upvoted_by, p_user_id)
    WHERE id = p_thread_id RETURNING * INTO result;
  END IF;
  RETURN result;
END;
$$;

-- Toggle upvote on a reply
CREATE OR REPLACE FUNCTION public.toggle_reply_upvote(p_reply_id text, p_user_id text)
RETURNS public.forum_replies LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE result public.forum_replies;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.forum_replies
    WHERE id = p_reply_id AND p_user_id = ANY(upvoted_by)
  ) THEN
    UPDATE public.forum_replies
    SET upvotes    = GREATEST(0, upvotes - 1),
        upvoted_by = array_remove(upvoted_by, p_user_id)
    WHERE id = p_reply_id RETURNING * INTO result;
  ELSE
    UPDATE public.forum_replies
    SET upvotes    = upvotes + 1,
        upvoted_by = array_append(upvoted_by, p_user_id)
    WHERE id = p_reply_id RETURNING * INTO result;
  END IF;
  RETURN result;
END;
$$;

-- Verify a charger status report (idempotent — calling twice has no effect)
CREATE OR REPLACE FUNCTION public.verify_status_report(p_reply_id text, p_user_id text)
RETURNS public.forum_replies LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE result public.forum_replies;
BEGIN
  UPDATE public.forum_replies
  SET
    verified_by = CASE WHEN p_user_id = ANY(verified_by) THEN verified_by
                       ELSE array_append(verified_by, p_user_id) END,
    upvotes     = CASE WHEN p_user_id = ANY(upvoted_by)  THEN upvotes
                       ELSE upvotes + 1 END,
    upvoted_by  = CASE WHEN p_user_id = ANY(upvoted_by)  THEN upvoted_by
                       ELSE array_append(upvoted_by, p_user_id) END
  WHERE id = p_reply_id
  RETURNING * INTO result;
  RETURN result;
END;
$$;

-- ─── 6. Seed data ─────────────────────────────────────────────────────────────

INSERT INTO public.forum_threads
  (id, title, content, category, author_id, author_name, reputation_tags, vehicle_tag, upvotes, reply_count, is_pinned, is_seed, created_at)
VALUES
  (
    'seed_1',
    'Tips for PLUS Highway KL→Penang on single charge?',
    'Planning my first long-distance trip from KL to Penang next month in my BYD Atto 3. Total ~370 km — the car shows 410 km range but I know real-world is different. Anyone done this route? Which charging stops do you recommend and what SoC should I target when leaving each stop?',
    'range_anxiety', 'seed_user_1', 'Azman R.',
    ARRAY['BYD Atto 3 Owner','Experienced EV Driver'], 'BYD Atto 3',
    34, 12, false, true, now() - interval '3 days'
  ),
  (
    'seed_2',
    'Tesla Model 3 LR front tyre chewing — any M''sian experience?',
    'My 2022 Model 3 LR has done 28,000 km and the front tyres (Michelin PS4S) are already at 3mm. Alignment was checked and is fine. Is this normal for the Model 3? The instant torque must be killing them. Has anyone switched to EV-rated tyres and seen a difference?',
    'hardware', 'seed_user_2', 'Wei Liang T.',
    ARRAY['Tesla Model 3 Owner','Road Warrior'], 'Tesla Model 3',
    47, 19, false, true, now() - interval '7 days'
  ),
  (
    'seed_3',
    '⚡ STATUS UPDATE: Sunway Pyramid DC Fast chargers (all 4 working)',
    'Just left Sunway Pyramid B2 carpark. All 4 ChargEV DC fast chargers (62 kW) are operational as of today. Parking was tight but manageable on a Sunday afternoon. Queue of about 15 min during lunch hour. Bring the ChargEV app — payment only through app, no walk-in.',
    'local_updates', 'seed_user_3', 'Priya M.',
    ARRAY['Experienced EV Driver','Active Contributor'], 'Hyundai Ioniq 5',
    61, 8, true, true, now() - interval '6 hours'
  ),
  (
    'seed_4',
    'Best time to charge to minimise electricity bill (TNB ToU tariff)',
    'Under TNB''s E1 tariff for residential, the peak rate (7am–11pm) is RM 0.571/kWh. Off-peak (11pm–7am) is RM 0.286/kWh — exactly half. If you charge a 75 kWh battery from 20% to 80% (45 kWh), you save RM 12.83 per charge just by switching to overnight charging. Over a year (assuming weekly full charges) that''s RM 667 saved.',
    'charging_tips', 'seed_user_4', 'Hafizuddin K.',
    ARRAY['Community Expert','Road Warrior'], 'Mercedes EQC',
    112, 23, true, true, now() - interval '14 days'
  ),
  (
    'seed_5',
    'ChargEV vs JomCharge vs Tesla Supercharger — honest comparison',
    E'After 2 years and 45,000 km in Malaysia, here''s my honest take:\n\n**ChargEV**: Widest coverage, mixed reliability. DC chargers mostly fine, AC wall boxes sometimes offline. App is clunky but functional.\n\n**JomCharge**: Better app UX, reliability has improved a lot in 2024. Growing network especially in Klang Valley.\n\n**Tesla Supercharger**: Best-in-class reliability and speed. Only for Tesla unless using CCS adapter. KL coverage is now solid — KLCC, The Starhill, Bangsar Shopping Centre.',
    'general', 'seed_user_5', 'Suresh N.',
    ARRAY['Tesla Model 3 Owner','Road Warrior','Community Expert'], 'Tesla Model 3',
    89, 31, false, true, now() - interval '5 days'
  ),
  (
    'seed_6',
    'Ioniq 6 sudden 12V battery drain — anyone else?',
    E'Third time this month my Ioniq 6 won''t start in the morning — the main HV battery shows 65% but the 12V auxiliary is completely dead. Hyundai service says "no fault found" after charging it. Found some posts on US forums about a software bug but no official recall in Malaysia yet. Is this covered under the 5-year warranty?',
    'hardware', 'seed_user_6', 'Amirul F.',
    ARRAY['Hyundai Ioniq 6 Owner','EV Enthusiast'], 'Hyundai Ioniq 6',
    28, 14, false, true, now() - interval '2 days'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.forum_replies
  (id, thread_id, content, author_id, author_name, reputation_tags, upvotes, is_status_report, status_value, verified_by, created_at)
VALUES
  (
    'seed_reply_3_1', 'seed_3',
    'Confirmed — was there at 3pm today. Spot 4 (leftmost) had a slightly loose connector but worked fine after re-seating. The others were all good.',
    'seed_user_7', 'Kevin L.', ARRAY['Active Contributor'],
    18, true, 'operational', ARRAY['seed_user_8','seed_user_9','seed_user_10'],
    now() - interval '2 hours'
  ),
  (
    'seed_reply_3_2', 'seed_3',
    'Tip: park in B2 near column J11, it''s right next to the chargers and usually has spaces even when the main floor is full.',
    'seed_user_8', 'Nurul H.', ARRAY['EV Enthusiast'],
    9, false, null, '{}',
    now() - interval '1 hour'
  ),
  (
    'seed_reply_1_1', 'seed_1',
    'Done this route 4 times in my Model Y. Leave KL with at least 80%. First stop: R&R Tapah (about 160 km) — there''s a 50kW JomCharge there, charge to 70-75%. Second stop is optional depending on your SoC — Ipoh has a Tesla SC at Ipoh Parade if needed. You''ll arrive Penang with ~30% which is plenty.',
    'seed_user_5', 'Suresh N.', ARRAY['Tesla Model 3 Owner','Road Warrior','Community Expert'],
    22, false, null, '{}',
    now() - interval '2 days'
  )
ON CONFLICT (id) DO NOTHING;
