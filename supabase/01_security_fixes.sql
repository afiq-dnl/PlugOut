-- ─────────────────────────────────────────────────────────────────────────────
-- PlugOut — Security fixes (F-01, F-02, F-03)
--
-- Paste the WHOLE file into Supabase → SQL Editor → New query → Run.
-- • Runs as ONE transaction: if anything fails, nothing is changed.
-- • Safe to re-run (idempotent). Does NOT drop tables or delete any data.
-- • The app needs NO update: function names, parameters and return types
--   are unchanged. Admin panel uses the service-role key and bypasses RLS.
--
-- What it fixes
--   F-01  Any signed-in user could UPDATE any forum thread/reply (edit text,
--         pin, fake upvotes). Also: inserts could self-pin or pre-load upvotes.
--   F-02  Vote / verify RPCs trusted a user id sent by the client, and were
--         callable by anonymous visitors → fake votes as any user.
--   F-03  Schema for ev_fleet, charging_sessions and delete_account was not in
--         the repo, and their RLS was unverified.
--   Plus: SECURITY DEFINER functions pinned to a safe search_path.
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

-- ═════════════════════════════════════════════════════════════════════════════
-- 1. Schema (documents what the app uses; no-ops where tables already exist)
-- ═════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.ev_fleet (
  id                       text        PRIMARY KEY,           -- client-generated uuid
  user_id                  text        NOT NULL,
  make                     text        NOT NULL,
  model                    text        NOT NULL,
  year                     integer     NOT NULL,
  battery_capacity_kwh     numeric     NOT NULL,
  range_km                 numeric     NOT NULL,
  max_charge_rate_kw       numeric     NOT NULL,
  connector_types          text[]      NOT NULL DEFAULT '{}',
  efficiency_kwh_per_100km numeric,
  created_at               timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ev_fleet_user_idx ON public.ev_fleet(user_id);

CREATE TABLE IF NOT EXISTS public.charging_sessions (
  id             text        PRIMARY KEY,                     -- client-generated uuid
  user_id        text        NOT NULL,
  vehicle_id     text,
  charger_id     text        NOT NULL,
  charger_name   text        NOT NULL,
  start_time     timestamptz NOT NULL,
  end_time       timestamptz,
  kwh_added      numeric     NOT NULL,
  cost           numeric,
  connector_type text        NOT NULL,
  distance_km    numeric,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS charging_sessions_user_idx ON public.charging_sessions(user_id, start_time DESC);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz;

-- ═════════════════════════════════════════════════════════════════════════════
-- 2. Row Level Security — wipe every existing policy on these tables, then
--    recreate exactly what the app needs (nothing more).
--    (user_id is compared as text on both sides so it works whether the live
--     column is text or uuid.)
-- ═════════════════════════════════════════════════════════════════════════════

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('profiles','vehicles','ev_fleet','charging_sessions','forum_threads','forum_replies')
  LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

ALTER TABLE public.profiles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ev_fleet          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.charging_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_threads     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_replies     ENABLE ROW LEVEL SECURITY;

-- ── profiles: own row only
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id);
CREATE POLICY profiles_insert ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- ── vehicles: own row only
CREATE POLICY vehicles_select ON public.vehicles FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id::text);
CREATE POLICY vehicles_insert ON public.vehicles FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id::text);
CREATE POLICY vehicles_update ON public.vehicles FOR UPDATE TO authenticated
  USING (auth.uid()::text = user_id::text) WITH CHECK (auth.uid()::text = user_id::text);
CREATE POLICY vehicles_delete ON public.vehicles FOR DELETE TO authenticated
  USING (auth.uid()::text = user_id::text);

-- ── ev_fleet: own rows only (the app inserts, updates, deletes, reads)
CREATE POLICY ev_fleet_select ON public.ev_fleet FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id::text);
CREATE POLICY ev_fleet_insert ON public.ev_fleet FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id::text);
CREATE POLICY ev_fleet_update ON public.ev_fleet FOR UPDATE TO authenticated
  USING (auth.uid()::text = user_id::text) WITH CHECK (auth.uid()::text = user_id::text);
CREATE POLICY ev_fleet_delete ON public.ev_fleet FOR DELETE TO authenticated
  USING (auth.uid()::text = user_id::text);

-- ── charging_sessions: own rows only (the app upserts and reads)
CREATE POLICY sessions_select ON public.charging_sessions FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id::text);
CREATE POLICY sessions_insert ON public.charging_sessions FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id::text);
CREATE POLICY sessions_update ON public.charging_sessions FOR UPDATE TO authenticated
  USING (auth.uid()::text = user_id::text) WITH CHECK (auth.uid()::text = user_id::text);

-- ── forum: everyone can read; only signed-in users can post AS THEMSELVES, and
--    can't pre-set moderation/vote fields. There is deliberately NO update or
--    delete policy: votes go through the RPCs below, moderation through the
--    admin panel (service role bypasses RLS).
CREATE POLICY threads_select ON public.forum_threads FOR SELECT TO anon, authenticated
  USING (true);
CREATE POLICY replies_select ON public.forum_replies FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY threads_insert ON public.forum_threads FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid()::text = author_id
    AND is_pinned = false AND is_seed = false
    AND upvotes = 0 AND reply_count = 0 AND upvoted_by = '{}'
  );

CREATE POLICY replies_insert ON public.forum_replies FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid()::text = author_id
    AND upvotes = 0 AND upvoted_by = '{}' AND verified_by = '{}'
  );

-- ═════════════════════════════════════════════════════════════════════════════
-- 3. Functions
-- ═════════════════════════════════════════════════════════════════════════════

-- Remove every existing overload of the three vote RPCs so only the hardened
-- version below can exist (an old overload with different argument types
-- would otherwise stay callable).
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('toggle_thread_upvote','toggle_reply_upvote','verify_status_report')
  LOOP
    EXECUTE 'DROP FUNCTION ' || r.sig::text;
  END LOOP;
END $$;

-- Reply counter. Must be SECURITY DEFINER now that clients can no longer
-- UPDATE forum_threads directly — otherwise reply_count would silently stop.
CREATE OR REPLACE FUNCTION public.inc_reply_count()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.forum_threads SET reply_count = reply_count + 1 WHERE id = NEW.thread_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inc_reply_count ON public.forum_replies;
CREATE TRIGGER trg_inc_reply_count
  AFTER INSERT ON public.forum_replies
  FOR EACH ROW EXECUTE FUNCTION public.inc_reply_count();

-- The voter is ALWAYS the authenticated caller (auth.uid()). The p_user_id
-- argument is kept only so the existing app code keeps working; it is ignored.
-- Each toggle is a single UPDATE, so concurrent taps can't double-count.

CREATE FUNCTION public.toggle_thread_upvote(p_thread_id text, p_user_id text)
RETURNS public.forum_threads LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid    text := auth.uid()::text;
  result public.forum_threads;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  UPDATE public.forum_threads t
  SET upvotes    = CASE WHEN uid = ANY(t.upvoted_by) THEN GREATEST(0, t.upvotes - 1) ELSE t.upvotes + 1 END,
      upvoted_by = CASE WHEN uid = ANY(t.upvoted_by) THEN array_remove(t.upvoted_by, uid)
                        ELSE array_append(t.upvoted_by, uid) END
  WHERE t.id = p_thread_id
  RETURNING * INTO result;

  RETURN result;
END;
$$;

CREATE FUNCTION public.toggle_reply_upvote(p_reply_id text, p_user_id text)
RETURNS public.forum_replies LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid    text := auth.uid()::text;
  result public.forum_replies;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  UPDATE public.forum_replies r
  SET upvotes    = CASE WHEN uid = ANY(r.upvoted_by) THEN GREATEST(0, r.upvotes - 1) ELSE r.upvotes + 1 END,
      upvoted_by = CASE WHEN uid = ANY(r.upvoted_by) THEN array_remove(r.upvoted_by, uid)
                        ELSE array_append(r.upvoted_by, uid) END
  WHERE r.id = p_reply_id
  RETURNING * INTO result;

  RETURN result;
END;
$$;

-- Idempotent: verifying twice has no effect. Only status reports can be verified.
CREATE FUNCTION public.verify_status_report(p_reply_id text, p_user_id text)
RETURNS public.forum_replies LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid    text := auth.uid()::text;
  result public.forum_replies;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  UPDATE public.forum_replies r
  SET verified_by = CASE WHEN uid = ANY(r.verified_by) THEN r.verified_by
                         ELSE array_append(r.verified_by, uid) END,
      upvotes     = CASE WHEN uid = ANY(r.upvoted_by)  THEN r.upvotes ELSE r.upvotes + 1 END,
      upvoted_by  = CASE WHEN uid = ANY(r.upvoted_by)  THEN r.upvoted_by
                         ELSE array_append(r.upvoted_by, uid) END
  WHERE r.id = p_reply_id AND r.is_status_report = true
  RETURNING * INTO result;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_thread_upvote(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.toggle_reply_upvote(text, text)  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_status_report(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_thread_upvote(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_reply_upvote(text, text)  TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_status_report(text, text) TO authenticated;

-- ── delete_account(): created ONLY if it doesn't already exist, so a working
--    live version is never overwritten. (Run 00_audit_readonly.sql query 5 to
--    see what's there.) Either way it is then locked to signed-in users.
--    Removes the user's data everywhere, scrubs their id from vote lists, then
--    removes the auth record so they can never sign in again.
DO $do$
BEGIN
  IF to_regprocedure('public.delete_account()') IS NULL THEN
    EXECUTE $fn$
      CREATE FUNCTION public.delete_account()
      RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $body$
      DECLARE uid uuid := auth.uid();
      BEGIN
        IF uid IS NULL THEN
          RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
        END IF;

        -- Keep other threads' reply counters correct before removing replies
        UPDATE public.forum_threads t
        SET reply_count = GREATEST(0, t.reply_count - d.n)
        FROM (SELECT thread_id, count(*)::int AS n
              FROM public.forum_replies WHERE author_id = uid::text GROUP BY thread_id) d
        WHERE t.id = d.thread_id;

        DELETE FROM public.forum_replies WHERE author_id = uid::text;
        DELETE FROM public.forum_threads WHERE author_id = uid::text;   -- cascades to its replies

        -- Scrub the user's id from other people's vote / verification lists
        UPDATE public.forum_threads
        SET upvotes = GREATEST(0, upvotes - 1), upvoted_by = array_remove(upvoted_by, uid::text)
        WHERE uid::text = ANY(upvoted_by);
        UPDATE public.forum_replies
        SET upvotes = GREATEST(0, upvotes - 1), upvoted_by = array_remove(upvoted_by, uid::text)
        WHERE uid::text = ANY(upvoted_by);
        UPDATE public.forum_replies
        SET verified_by = array_remove(verified_by, uid::text)
        WHERE uid::text = ANY(verified_by);

        DELETE FROM public.charging_sessions WHERE user_id::text = uid::text;
        DELETE FROM public.ev_fleet          WHERE user_id::text = uid::text;
        DELETE FROM public.vehicles          WHERE user_id::text = uid::text;
        DELETE FROM public.profiles          WHERE id = uid;

        DELETE FROM auth.users WHERE id = uid;
      END;
      $body$
    $fn$;
  END IF;
END
$do$;

REVOKE ALL ON FUNCTION public.delete_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_account() TO authenticated;

-- ── handle_new_user(): pin search_path (it is SECURITY DEFINER on auth.users)
DO $$
BEGIN
  IF to_regprocedure('public.handle_new_user()') IS NOT NULL THEN
    ALTER FUNCTION public.handle_new_user() SET search_path = public;
  END IF;
END $$;

COMMIT;

-- ─────────────────────────────────────────────────────────────────────────────
-- Afterwards: run 00_audit_readonly.sql queries 2 and 3 again.
--   • No threads_update / replies_update policies.
--   • anon_can_run = false for the 3 vote functions and delete_account.
-- ─────────────────────────────────────────────────────────────────────────────
