-- Instanz der Cevi.DB fuer Login und Links. Ohne Zeile gelten die Werte des Servers (HITOBITO_BASE_URL, CEVI_DB_CLIENT_*).
-- Eigene Tabelle statt einsatz.einstellung: Das Secret darf nur die Administration lesen.
CREATE TABLE einsatz.cevidb (
  eine boolean PRIMARY KEY DEFAULT true CHECK (eine),
  adresse text NOT NULL,
  client_id text NOT NULL DEFAULT '',
  client_secret text NOT NULL DEFAULT ''
);
GRANT SELECT, INSERT, DELETE ON einsatz.cevidb TO els_admin;
