-- ─────────────────────────────────────────────────────────────────────────────
-- PlugOut — Limit wrong passwords on the admin site (plugout.app/admin)
--
-- Paste the WHOLE file into Supabase → SQL Editor → New query → Run.
-- • Adds one table and one function. Doesn't touch or delete existing data.
-- • Safe to run twice.
--
-- 5 wrong tries from one visitor, then a wait of up to 15 minutes. Only the admin site
-- can use it. "visitor" is a scrambled form of the internet address, never the address.
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

CREATE TABLE IF NOT EXISTS public.admin_login_attempts (
  visitor  text        NOT NULL,
  tried_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_login_attempts_idx ON public.admin_login_attempts(visitor, tried_at);

ALTER TABLE public.admin_login_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_login_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.admin_login_attempts TO service_role;

-- True if this visitor may try a password now. Counts the try before the password is
-- checked, so many tries sent at once can't slip through.
CREATE OR REPLACE FUNCTION public.admin_login_attempt(p_visitor text)
RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('admin_login:' || p_visitor));
  DELETE FROM public.admin_login_attempts WHERE tried_at < now() - interval '15 minutes';
  IF (SELECT count(*) FROM public.admin_login_attempts WHERE visitor = p_visitor) >= 5 THEN
    RETURN false;
  END IF;
  INSERT INTO public.admin_login_attempts(visitor) VALUES (p_visitor);
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_login_attempt(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_login_attempt(text) TO service_role;

COMMIT;
