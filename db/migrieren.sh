#!/bin/sh
# Wendet jede Datei aus db/migrationen genau einmal an, in der Reihenfolge der Namen.
# db/schema.sql ist der Stand davor und bleibt unveraendert.
set -e
psql -qv ON_ERROR_STOP=1 -c "SET client_min_messages=warning" -c "CREATE TABLE IF NOT EXISTS core.migration (name text PRIMARY KEY, zeit timestamptz NOT NULL DEFAULT now())"
for datei in "$(dirname "$0")"/migrationen/*.sql; do
  name=$(basename "$datei")
  [ "$(psql -Atc "SELECT 1 FROM core.migration WHERE name='$name'")" = 1 ] && continue
  psql -qv ON_ERROR_STOP=1 --single-transaction -f "$datei" -c "INSERT INTO core.migration (name) VALUES ('$name')"
  echo "Migration $name angewendet"
done
