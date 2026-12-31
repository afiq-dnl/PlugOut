-- Runs after moderation.sql, which makes the helpers. Dee and Eli.
\set ON_ERROR_STOP 1
\set QUIET 1
RESET ROLE;
INSERT INTO auth.users(id) VALUES ('00000000-0000-0000-0000-0000000000d1'),('00000000-0000-0000-0000-0000000000e1');
SET ROLE authenticated;
SET test.uid = '00000000-0000-0000-0000-0000000000d1';
INSERT INTO saved_places(id,kind,name,latitude,longitude) VALUES ('home','home','Home',3.1,101.7),('charger:9','charger','KLCC',3.15,101.71);
INSERT INTO saved_places(user_id,id,kind,name,latitude,longitude) VALUES (auth.uid(),'home','home','Home',3.2,101.6)
  ON CONFLICT (user_id,id) DO UPDATE SET latitude=excluded.latitude, longitude=excluded.longitude;
SELECT ok('saved: Dee has two, and Home moved', n('saved_places')=2 AND n('saved_places WHERE latitude=3.2')=1);
SET test.uid = '00000000-0000-0000-0000-0000000000e1';
SELECT ok('saved: Eli sees none of them', n('saved_places')=0);
INSERT INTO saved_places(id,kind,name,latitude,longitude) VALUES ('home','home','Home',5.4,100.3);
SELECT ok('saved: Eli can have a Home too', n('saved_places')=1);
SELECT fails('saved: Eli cannot write to Dee''s list', $$INSERT INTO saved_places(user_id,id,kind,name,latitude,longitude) VALUES ('00000000-0000-0000-0000-0000000000d1','x','place','x',1,1)$$,'42501');
SELECT fails('saved: nor hand a place over', $$UPDATE saved_places SET user_id='00000000-0000-0000-0000-0000000000d1', id='y'$$,'42501');
UPDATE saved_places SET name='taken' WHERE user_id='00000000-0000-0000-0000-0000000000d1';
DELETE FROM saved_places WHERE user_id='00000000-0000-0000-0000-0000000000d1';
SELECT fails('saved: impossible position refused', $$INSERT INTO saved_places(id,kind,name,latitude,longitude) VALUES ('z','place','z',95,1)$$,'23514');
RESET ROLE;
SELECT ok('saved: Dee''s list is untouched', n($$saved_places WHERE user_id='00000000-0000-0000-0000-0000000000d1' AND name<>'taken'$$)=2);
SET ROLE anon; SET test.uid = '';
SELECT fails('saved: signed-out visitors get nothing', 'SELECT * FROM saved_places', '42501');
RESET ROLE;
DELETE FROM auth.users WHERE id='00000000-0000-0000-0000-0000000000d1';
SELECT ok('saved: deleting the account deletes the list', n($$saved_places WHERE user_id='00000000-0000-0000-0000-0000000000d1'$$)=0);
