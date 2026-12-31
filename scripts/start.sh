#!/bin/sh
# Start des Containers auf einem Server. Mit MIGRATION_DATABASE_URL (Eigentuemer der Datenbank, z.B. postgres)
# legt das Skript eine leere Datenbank an, wendet die Migrationen an und setzt die Passwoerter der vier
# Datenbankbenutzer auf die aus DATABASE_URL_*. Die App selbst laeuft danach ohne diese Adresse.
set -e
cd /app

if [ -n "$MIGRATION_DATABASE_URL" ]; then
  # psql nimmt die Verbindung aus PG*, migrieren.sh ebenso
  eval "$(node -e 'const u = new URL(process.env.MIGRATION_DATABASE_URL), d = decodeURIComponent;
    for (const [k, v] of Object.entries({ PGHOST: u.hostname, PGPORT: u.port || 5432, PGUSER: d(u.username), PGPASSWORD: d(u.password), PGDATABASE: d(u.pathname.slice(1)) }))
      console.log(`export ${k}=${JSON.stringify(String(v)).replace(/[$`]/g, "\\$&")}`)')"
  export PGCONNECT_TIMEOUT=5
  i=0
  until psql -qAtc 'SELECT 1' > /dev/null 2>&1; do
    i=$((i + 1)); [ "$i" -ge 30 ] && { echo "Datenbank nicht erreichbar"; exit 1; }
    sleep 2
  done

  # Leere Datenbank: Schema anlegen, auf Wunsch mit den erfundenen Testdaten (Einheiten, Armbaender)
  if [ "$(psql -Atc "SELECT to_regnamespace('core') IS NULL")" = t ]; then
    echo "Leere Datenbank, lege das Schema an"
    psql -qv ON_ERROR_STOP=1 --single-transaction -f db/schema.sql
    if [ "$TESTDATEN" = 1 ]; then psql -qv ON_ERROR_STOP=1 --single-transaction -f db/testdaten.sql; fi
  fi
  sh db/migrieren.sh

  # Passwoerter aus den Adressen der App, damit sie nur an einer Stelle stehen
  for var in DATABASE_URL_EZ DATABASE_URL_LEITUNG DATABASE_URL_NFZ DATABASE_URL_ADMIN; do
    eval "url=\$$var"
    [ -n "$url" ] || { echo "$var fehlt"; exit 1; }
    benutzer=$(node -e 'console.log(decodeURIComponent(new URL(process.argv[1]).username))' "$url")
    passwort=$(node -e 'console.log(decodeURIComponent(new URL(process.argv[1]).password))' "$url")
    psql -qv ON_ERROR_STOP=1 -v benutzer="$benutzer" -v passwort="$passwort" <<'SQL'
SET client_min_messages = warning;
ALTER ROLE :"benutzer" PASSWORD :'passwort';
SQL
  done
fi

unset MIGRATION_DATABASE_URL PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE

# Haelt das Arzneimittelverzeichnis neben dem Server aktuell. Eigener Prozess mit tieferer Prioritaet, damit das Einlesen den
# Server nicht bremst; wird der Speicher knapp, trifft es ihn zuerst. Stuerzt er ab, beginnt er nach 15 Minuten von vorn.
if [ "$ARZNEIMITTEL_ABGLEICH" != 0 ]; then
  (
    set +e
    echo 1000 > /proc/self/oom_score_adj
    while :; do nice -n 10 node scripts/arzneimittel.mjs; sleep 900; done
  ) &
fi

# Wind von MeteoSchweiz, auf dieselbe Weise neben dem Server
if [ "$WIND_ABGLEICH" != 0 ]; then
  (
    set +e
    echo 1000 > /proc/self/oom_score_adj
    while :; do nice -n 10 node scripts/wind.mjs; sleep 60; done
  ) &
fi

exec node server.js
