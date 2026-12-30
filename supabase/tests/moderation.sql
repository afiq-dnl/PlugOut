-- Ana, Ben and Cid. Each check raises if it fails.
\set ON_ERROR_STOP 1
\set QUIET 1
INSERT INTO auth.users(id) VALUES ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c');

CREATE FUNCTION public.ok(what text, pass boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF pass IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %', what; END IF; RAISE NOTICE 'PASS %', what; END $$;
CREATE FUNCTION public.fails(what text, q text, want text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE got text;
BEGIN
  BEGIN EXECUTE q; EXCEPTION WHEN OTHERS THEN got := SQLSTATE || ' ' || SQLERRM; END;
  IF got IS NULL OR position(want in got) = 0 THEN RAISE EXCEPTION 'FAIL % (got: %)', what, coalesce(got, 'no error'); END IF;
  RAISE NOTICE 'PASS %', what;
END $$;
CREATE FUNCTION public.n(q text) RETURNS bigint LANGUAGE plpgsql AS $$ DECLARE r bigint; BEGIN EXECUTE 'SELECT count(*) FROM '||q INTO r; RETURN r; END $$;

SET ROLE authenticated;
SET test.uid = '00000000-0000-0000-0000-00000000000b';
INSERT INTO forum_threads(id,title,content,category,author_id,author_name) VALUES ('t1','Bay 2 keeps tripping','At the mall','general',auth.uid()::text,'Ben');
INSERT INTO forum_threads(id,title,content,category,author_id,author_name) VALUES ('t2','Second','Post','general',auth.uid()::text,'Ben') RETURNING id \g /dev/null
SET test.uid = '00000000-0000-0000-0000-00000000000c';
INSERT INTO forum_replies(id,thread_id,content,author_id,author_name) VALUES ('r1','t1','Same here',auth.uid()::text,'Cid'),('r2','t1','Fixed now',auth.uid()::text,'Cid');

-- word filter
SELECT fails('filter: '||x, format('INSERT INTO forum_threads(id,title,content,category,author_id,author_name) VALUES (%L,%L,%L,%L,%L,%L)','x',x,'ok','general',auth.uid()::text,'Cid'),'words_not_allowed')
FROM unnest(ARRAY['What the FUCK','fuuuuck this','fucking charger','you b1tch','P U K I no, pukimak','kill   yourself']) x;
SELECT fails('filter: reply', $$INSERT INTO forum_replies(id,thread_id,content,author_id,author_name) VALUES ('x','t1','cibai',auth.uid()::text,'Cid')$$,'words_not_allowed');
SELECT fails('filter: name', $$INSERT INTO forum_replies(id,thread_id,content,author_id,author_name) VALUES ('x','t1','hi',auth.uid()::text,'Slut')$$,'name_not_allowed');
INSERT INTO forum_replies(id,thread_id,content,author_id,author_name) VALUES
 ('ok1','t2','50 kW at RM1.20, 350 V, bay 13 and 14. Butuh cas? 100% @ KLCC $5',auth.uid()::text,'Cid'),
 ('ok2','t2','Scunthorpe, grape, drapes, Pakistan, therapist, assassin. Rate 5557777 okay!!!!',auth.uid()::text,'Cid'),
 ('ok3','t2','BYD Atto 3 bodoh sikit harga, kedai babi guling sebelah stesen',auth.uid()::text,'Cid');
SELECT ok('filter: ordinary posts go through', true);

-- reports
SET test.uid = '00000000-0000-0000-0000-00000000000a';
SELECT ok('Ana sees both posts', n('forum_threads')=2 AND n($$forum_replies WHERE thread_id='t1'$$)=2);
INSERT INTO forum_reports(reply_id,reason,note) VALUES ('r1','spam','advert');
SELECT ok('reported reply hidden from Ana only', n($$forum_replies WHERE thread_id='t1'$$)=1);
SELECT fails('no second report on the same reply', $$INSERT INTO forum_reports(reply_id,reason) VALUES ('r1','spam')$$,'23505');
SELECT fails('a report needs a target', $$INSERT INTO forum_reports(reason) VALUES ('spam')$$,'23514');
SELECT fails('a report can''t claim another reporter', $$INSERT INTO forum_reports(reply_id,reason,reporter_id) VALUES ('r2','spam','00000000-0000-0000-0000-00000000000b')$$,'42501');
SELECT fails('reporters can''t resolve reports', $$UPDATE forum_reports SET resolved_at=now()$$,'42501');
SELECT fails('reporters can''t delete reports', $$DELETE FROM forum_reports$$,'42501');
SET test.uid = '00000000-0000-0000-0000-00000000000c';
SELECT ok('Cid can''t see who reported them, and still sees the reply', n('forum_reports')=0 AND n($$forum_replies WHERE id='r1'$$)=1);

-- blocks
SET test.uid = '00000000-0000-0000-0000-00000000000a';
INSERT INTO forum_blocks(blocked_id,blocked_name) VALUES ('00000000-0000-0000-0000-00000000000b','Ben');
SELECT ok('blocked person''s posts are gone for Ana', n('forum_threads')=0);
SELECT fails('can''t block yourself', $$INSERT INTO forum_blocks(blocked_id) VALUES (auth.uid())$$,'23514');
SELECT fails('can''t block for someone else', $$INSERT INTO forum_blocks(blocker_id,blocked_id) VALUES ('00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-00000000000b')$$,'42501');
SET test.uid = '00000000-0000-0000-0000-00000000000b';
SELECT ok('Ben can''t see the block, and still sees his posts', n('forum_blocks')=0 AND n('forum_threads')=2);
DELETE FROM forum_blocks;
SET test.uid = '00000000-0000-0000-0000-00000000000a';
SELECT ok('Ben couldn''t lift it', n('forum_blocks')=1);
DELETE FROM forum_blocks;
SELECT ok('unblocking brings the posts back', n('forum_threads')=2);

-- suspension and admin-only tables
SELECT fails('suspensions are private', 'SELECT * FROM forum_suspensions','42501');
SELECT fails('nobody can lift a suspension', 'DELETE FROM forum_suspensions','42501');
SELECT fails('word list is private', 'SELECT * FROM forum_blocked_words','42501');
SELECT fails('filter can''t be probed', $$SELECT has_blocked_word('x')$$,'42501');
SET ROLE service_role;
INSERT INTO forum_suspensions(user_id) VALUES ('00000000-0000-0000-0000-00000000000b');
SELECT ok('admin sees every report', n('forum_reports')=1);
SET ROLE authenticated; SET test.uid = '00000000-0000-0000-0000-00000000000b';
SELECT fails('suspended person can''t post', $$INSERT INTO forum_threads(id,title,content,category,author_id,author_name) VALUES ('x','a','b','general',auth.uid()::text,'Ben')$$,'posting_suspended');
SELECT fails('suspended person can''t reply', $$INSERT INTO forum_replies(id,thread_id,content,author_id,author_name) VALUES ('x','t1','b',auth.uid()::text,'Ben')$$,'posting_suspended');
SELECT ok('suspended person can still read', n('forum_threads')=2);
SELECT ok('votes still work', (toggle_thread_upvote('t1','x')).upvotes=1);

-- signed out
SET test.uid = ''; SET ROLE anon;
SELECT ok('visitors can read', n('forum_threads')=2);
SELECT fails('visitors can''t report', $$INSERT INTO forum_reports(reply_id,reason) VALUES ('r1','spam')$$,'42501');
SELECT fails('visitors can''t read blocks', 'SELECT * FROM forum_blocks','42501');

-- deleting
SET ROLE authenticated; SET test.uid = '00000000-0000-0000-0000-00000000000a';
SELECT delete_account() \g /dev/null
RESET ROLE;
SELECT ok('report survives the reporter leaving', (SELECT count(*)=1 FROM forum_reports WHERE reporter_id IS NULL));
SET ROLE authenticated; SET test.uid = '00000000-0000-0000-0000-00000000000c';
SELECT delete_account() \g /dev/null
RESET ROLE;
SELECT ok('report goes with the deleted post', n('forum_reports')=0);
