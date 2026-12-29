set -e
P=$(ls -d /usr/lib/postgresql/*/bin); D=/tmp/elspg
pg_su() { su postgres -c "$*"; }
[ -d $D ] || { mkdir -p $D; chown postgres $D; pg_su "$P/initdb -D $D >/dev/null"; }
pg_su "$P/pg_ctl -D $D status >/dev/null" || pg_su "$P/pg_ctl -D $D -o '-p 5432 -k /tmp' -l $D/log start >/dev/null"
pg_su "dropdb -h /tmp --if-exists els"; pg_su "psql -h /tmp -qc 'DROP ROLE IF EXISTS els_ez' -c 'DROP ROLE IF EXISTS els_nfz' -c 'DROP ROLE IF EXISTS els_admin' -c 'DROP ROLE IF EXISTS els_leitung'"; pg_su "createdb -h /tmp els"
for f in db/schema.sql db/testdaten.sql; do su postgres -c "psql -h /tmp -q -v ON_ERROR_STOP=1 els" < $f; done
su postgres -c "PGHOST=/tmp PGDATABASE=els sh $PWD/db/migrieren.sh"
