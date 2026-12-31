-- ─────────────────────────────────────────────────────────────────────────────
-- PlugOut — favourite chargers and saved places (Home, Work, ...)
--
-- Paste the WHOLE file into Supabase → SQL Editor → New query → Run.
-- • One transaction, safe to re-run, touches no existing table.
-- • People can only see and change their own rows. This is where someone lives:
--   there is no admin access through the app and nothing for signed-out visitors.
-- • Rows go when the account is deleted.
--
-- Checked by supabase/tests/run.sh on a local Postgres.
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

CREATE TABLE IF NOT EXISTS public.saved_places (
  user_id    uuid             NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  id         text             NOT NULL CHECK (char_length(id) BETWEEN 1 AND 200),   -- 'home', 'work', 'charger:<id>' or a uuid
  kind       text             NOT NULL CHECK (kind IN ('home','work','place','charger')),
  name       text             NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  address    text             CHECK (char_length(address) <= 400),
  latitude   double precision NOT NULL CHECK (latitude  BETWEEN -90  AND 90),
  longitude  double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  created_at timestamptz      NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);

ALTER TABLE public.saved_places ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.saved_places FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_places TO authenticated;

DROP POLICY IF EXISTS saved_places_own ON public.saved_places;
CREATE POLICY saved_places_own ON public.saved_places FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

COMMIT;
