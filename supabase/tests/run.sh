#!/bin/sh
# Runs the SQL files on a throwaway Postgres and checks the community rules. Never touches Supabase.
#   sh supabase/tests/run.sh      (needs Homebrew's postgresql@16)
set -e
export LC_ALL=C.UTF-8
cd "$(dirname "$0")/.."
D=$(mktemp -d /tmp/plugout-pg.XXXXXX)
trap 'pg_ctl -D "$D/data" -m immediate stop >/dev/null 2>&1; rm -rf "$D"' EXIT
initdb -D "$D/data" -U postgres -A trust --no-sync --locale=C --encoding=UTF8 >/dev/null
pg_ctl -D "$D/data" -w -o "-k $D -c listen_addresses='' -F" -l "$D/log" start >/dev/null
export PGHOST="$D" PGUSER=postgres PGDATABASE=postgres PGOPTIONS='-c client_min_messages=notice'
q() { PGOPTIONS='-c client_min_messages=warning' psql -qX -v ON_ERROR_STOP=1 -f "$1" >/dev/null; }
q tests/setup.sql
q vehicles_table.sql
q forum_tables.sql
psql -qXc 'DELETE FROM forum_threads'
q 01_security_fixes.sql
q 02_moderation.sql
q 02_moderation.sql   # must be safe to run twice
q 03_saved_places.sql
q 03_saved_places.sql
q 04_admin_login_limit.sql
q 04_admin_login_limit.sql
{ psql -qXAt -v ON_ERROR_STOP=1 -f tests/moderation.sql; psql -qXAt -v ON_ERROR_STOP=1 -f tests/saved_places.sql; psql -qXAt -v ON_ERROR_STOP=1 -f tests/admin_login.sql; } 2>&1 | sed -n 's/.*NOTICE:  //p;/ERROR/p' | tee "$D/out"
! grep -q ERROR "$D/out"
echo "$(grep -c PASS "$D/out") passed"
