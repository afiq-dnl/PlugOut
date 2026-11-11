-- ─────────────────────────────────────────────────────────────────────────────
-- PlugOut — Security audit (READ-ONLY, changes nothing)
-- Run BEFORE and AFTER 01_security_fixes.sql to compare.
--
-- Supabase SQL Editor shows only the LAST result set of a script, so run each
-- numbered query on its own (select it, then Run — or paste one at a time).
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Is Row Level Security switched on? (every row should say true)
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('profiles','vehicles','ev_fleet','charging_sessions','forum_threads','forum_replies')
ORDER BY 1;

-- 2. Every policy that exists today.
--    Red flags BEFORE the fix: threads_update / replies_update with
--    qual = (auth.uid() IS NOT NULL), or any policy with qual = true on a
--    table other than forum_threads / forum_replies SELECT.
SELECT tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, cmd, policyname;

-- 3. Functions: who may run them, and are they hardened?
--    Want AFTER the fix: anon_can_run = false, authed_can_run = true (except
--    trigger functions), search_path pinned in "config".
SELECT p.oid::regprocedure                        AS signature,
       p.prosecdef                                AS security_definer,
       p.proconfig                                AS config,
       has_function_privilege('anon',          p.oid, 'EXECUTE') AS anon_can_run,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed_can_run
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('toggle_thread_upvote','toggle_reply_upvote','verify_status_report',
                    'delete_account','handle_new_user','inc_reply_count')
ORDER BY 1;

-- 4. Column types (tells us whether user_id is text or uuid on each table).
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('profiles','ev_fleet','charging_sessions')
ORDER BY table_name, ordinal_position;

-- 5. Does delete_account exist, and what does it do today?
--    (0 rows = it does not exist; 01_security_fixes.sql will create it.)
SELECT pg_get_functiondef(p.oid) AS definition
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname = 'delete_account';

-- 6. Triggers that matter: reply counter and new-user profile creation.
--    Expect trg_inc_reply_count on forum_replies and on_auth_user_created on auth.users.
SELECT tgrelid::regclass AS on_table, tgname AS trigger_name, tgenabled AS enabled
FROM pg_trigger
WHERE NOT tgisinternal
  AND tgrelid IN ('public.forum_replies'::regclass, 'auth.users'::regclass)
ORDER BY 1, 2;
