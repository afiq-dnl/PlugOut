-- ─────────────────────────────────────────────────────────────────────────────
-- PlugOut — Community moderation: report, block, suspend, word filter
--
-- Paste the WHOLE file into Supabase → SQL Editor → New query → Run.
-- Needs 01_security_fixes.sql first (already applied).
-- • One transaction: if anything fails, nothing is changed.
-- • Safe to re-run. Does not drop tables or delete posts.
-- • App versions already in the store keep working.
--
-- Checked by supabase/tests/run.sh on a local Postgres.
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

-- ═════ 1. Tables ═════════════════════════════════════════════════════════════

-- A report points at one post or one reply. Nobody can edit a post, so no copy is
-- kept: when the post goes (removed, or its author deleted their account) so does the report.
CREATE TABLE IF NOT EXISTS public.forum_reports (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id   text        REFERENCES public.forum_threads(id) ON DELETE CASCADE,
  reply_id    text        REFERENCES public.forum_replies(id) ON DELETE CASCADE,
  reporter_id uuid        DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  reason      text        NOT NULL CHECK (reason IN ('abuse','hate','sexual','violence','spam','false','other')),
  note        text        CHECK (char_length(note) <= 500),
  created_at  timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,                                   -- set when an admin decides to keep the post
  CHECK (num_nonnulls(thread_id, reply_id) = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS forum_reports_thread_once ON public.forum_reports(reporter_id, thread_id) WHERE thread_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS forum_reports_reply_once  ON public.forum_reports(reporter_id, reply_id)  WHERE reply_id  IS NOT NULL;
CREATE INDEX IF NOT EXISTS forum_reports_thread_idx ON public.forum_reports(thread_id);
CREATE INDEX IF NOT EXISTS forum_reports_reply_idx  ON public.forum_reports(reply_id);

CREATE TABLE IF NOT EXISTS public.forum_blocks (
  blocker_id   uuid        NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id   uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_name text        NOT NULL DEFAULT '',              -- only ever shown to the person who blocked
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

-- Suspended people can still sign in, find chargers and read. They can't post or reply.
CREATE TABLE IF NOT EXISTS public.forum_suspensions (
  user_id    uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Words and phrases that can't be posted. Add or remove rows any time.
CREATE TABLE IF NOT EXISTS public.forum_blocked_words (
  word text PRIMARY KEY CHECK (word = lower(word) AND word ~ '^[[:alpha:]]+( [[:alpha:]]+)*$')
);

-- Only filled the first time, so words you remove later don't come back on a re-run.
INSERT INTO public.forum_blocked_words (word)
SELECT w FROM unnest(ARRAY[
  'fuck','fucker','motherfuck','motherfucker','cunt','bitch','whore','slut','asshole','dickhead','bastard','wanker',
  'nigger','nigga','faggot','fag','chink','retard','paki','tranny','keling',
  'porn','porno','blowjob','handjob','rape','raped','rapist','pedo','pedophile','paedophile',
  'kill yourself','kill urself','kys','i will kill you',
  'pukimak','puki mak','puki','cibai','cb kia','lancau','lanjiao','kontol','memek','kepala butoh','butoh','anak haram',
  'jubur','sundal','pelacur','kanina','kaninabu','knnccb','diu lei','sohai','pundek','pundeh','bodoh babi'
]) AS w
WHERE NOT EXISTS (SELECT 1 FROM public.forum_blocked_words)
ON CONFLICT DO NOTHING;

-- ═════ 2. Who can do what ════════════════════════════════════════════════════
-- Supabase gives new tables to everyone by default, so take that back first.

ALTER TABLE public.forum_reports       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_blocks        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_suspensions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forum_blocked_words ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.forum_reports, public.forum_blocks, public.forum_suspensions, public.forum_blocked_words
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.forum_reports, public.forum_blocks, public.forum_suspensions, public.forum_blocked_words TO service_role;

-- Signed-in people can file reports and see only their own. They can't change or resolve them.
GRANT SELECT (id, thread_id, reply_id, reporter_id) ON public.forum_reports TO authenticated;
GRANT INSERT (thread_id, reply_id, reason, note)    ON public.forum_reports TO authenticated;
DROP POLICY IF EXISTS reports_select ON public.forum_reports;
DROP POLICY IF EXISTS reports_insert ON public.forum_reports;
CREATE POLICY reports_select ON public.forum_reports FOR SELECT TO authenticated USING (reporter_id = auth.uid());
CREATE POLICY reports_insert ON public.forum_reports FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid());

-- Your block list is yours alone. The person you block isn't told.
GRANT SELECT, DELETE                    ON public.forum_blocks TO authenticated;
GRANT INSERT (blocked_id, blocked_name) ON public.forum_blocks TO authenticated;
DROP POLICY IF EXISTS blocks_select ON public.forum_blocks;
DROP POLICY IF EXISTS blocks_insert ON public.forum_blocks;
DROP POLICY IF EXISTS blocks_delete ON public.forum_blocks;
CREATE POLICY blocks_select ON public.forum_blocks FOR SELECT TO authenticated USING (blocker_id = auth.uid());
CREATE POLICY blocks_insert ON public.forum_blocks FOR INSERT TO authenticated WITH CHECK (blocker_id = auth.uid());
CREATE POLICY blocks_delete ON public.forum_blocks FOR DELETE TO authenticated USING (blocker_id = auth.uid());

-- forum_suspensions and forum_blocked_words have no policies: admin only.

-- Signed-in people don't get posts from anyone they blocked, or posts they reported.
DROP POLICY IF EXISTS threads_select        ON public.forum_threads;
DROP POLICY IF EXISTS threads_select_anon   ON public.forum_threads;
DROP POLICY IF EXISTS threads_select_authed ON public.forum_threads;
CREATE POLICY threads_select_anon   ON public.forum_threads FOR SELECT TO anon USING (true);
CREATE POLICY threads_select_authed ON public.forum_threads FOR SELECT TO authenticated USING (
  NOT EXISTS (SELECT 1 FROM public.forum_blocks b  WHERE b.blocker_id = auth.uid() AND b.blocked_id::text = forum_threads.author_id)
  AND NOT EXISTS (SELECT 1 FROM public.forum_reports r WHERE r.reporter_id = auth.uid() AND r.thread_id = forum_threads.id)
);

DROP POLICY IF EXISTS replies_select        ON public.forum_replies;
DROP POLICY IF EXISTS replies_select_anon   ON public.forum_replies;
DROP POLICY IF EXISTS replies_select_authed ON public.forum_replies;
CREATE POLICY replies_select_anon   ON public.forum_replies FOR SELECT TO anon USING (true);
CREATE POLICY replies_select_authed ON public.forum_replies FOR SELECT TO authenticated USING (
  NOT EXISTS (SELECT 1 FROM public.forum_blocks b  WHERE b.blocker_id = auth.uid() AND b.blocked_id::text = forum_replies.author_id)
  AND NOT EXISTS (SELECT 1 FROM public.forum_reports r WHERE r.reporter_id = auth.uid() AND r.reply_id = forum_replies.id)
);

-- ═════ 3. Checks on every new post and reply ═════════════════════════════════

-- True when the text has a blocked word standing on its own (so "Scunthorpe" is fine).
-- Sees through capitals, "sh1t"-style digits and "fuuuck"-style stretching.
CREATE OR REPLACE FUNCTION public.has_blocked_word(p_text text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.forum_blocked_words w,
         (SELECT regexp_replace(translate(lower(coalesce(p_text, '')), '013457@$', 'oieastas'), '(.)\1{2,}', '\1', 'g') AS t) x
    WHERE x.t ~ ('\m' || replace(w.word, ' ', '\s+') || '(s|es|ed|er|ers|in|ing)?\M')
  );
$$;

CREATE OR REPLACE FUNCTION public.check_forum_post()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.forum_suspensions s WHERE s.user_id::text = NEW.author_id) THEN
    RAISE EXCEPTION 'posting_suspended';
  END IF;
  IF public.has_blocked_word(NEW.author_name) THEN
    RAISE EXCEPTION 'name_not_allowed';
  END IF;
  IF public.has_blocked_word(NEW.content) OR public.has_blocked_word(to_jsonb(NEW) ->> 'title') THEN
    RAISE EXCEPTION 'words_not_allowed';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.has_blocked_word(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_forum_post()     FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_check_thread ON public.forum_threads;
CREATE TRIGGER trg_check_thread BEFORE INSERT ON public.forum_threads
  FOR EACH ROW EXECUTE FUNCTION public.check_forum_post();
DROP TRIGGER IF EXISTS trg_check_reply ON public.forum_replies;
CREATE TRIGGER trg_check_reply BEFORE INSERT ON public.forum_replies
  FOR EACH ROW EXECUTE FUNCTION public.check_forum_post();

COMMIT;
