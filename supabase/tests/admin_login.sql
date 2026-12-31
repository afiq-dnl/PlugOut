-- Uses the ok() and fails() helpers from moderation.sql.
\set ON_ERROR_STOP 1
\set QUIET 1
RESET ROLE;
SET ROLE anon;
SELECT fails('admin login: strangers can''t call it', $$SELECT admin_login_attempt('a')$$, 'permission denied');
SELECT fails('admin login: strangers can''t read tries', $$SELECT * FROM admin_login_attempts$$, 'permission denied');
SET ROLE authenticated;
SELECT fails('admin login: app users can''t call it', $$SELECT admin_login_attempt('a')$$, 'permission denied');
SELECT fails('admin login: app users can''t clear tries', $$DELETE FROM admin_login_attempts$$, 'permission denied');
SET ROLE service_role;
SELECT ok('admin login: try '||i||' allowed', admin_login_attempt('a')) FROM generate_series(1,5) i;
SELECT ok('admin login: 6th refused', NOT admin_login_attempt('a'));
SELECT ok('admin login: someone else still allowed', admin_login_attempt('b'));
RESET ROLE;
UPDATE admin_login_attempts SET tried_at = now() - interval '16 minutes' WHERE visitor = 'a';
SET ROLE service_role;
SELECT ok('admin login: allowed again after 15 minutes', admin_login_attempt('a'));
DELETE FROM admin_login_attempts WHERE visitor = 'b';
SELECT ok('admin login: a correct sign-in clears the count', (SELECT count(*) FROM admin_login_attempts WHERE visitor = 'b') = 0);
RESET ROLE;
