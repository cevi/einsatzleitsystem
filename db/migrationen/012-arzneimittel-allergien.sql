-- ---------- Arzneimittelverzeichnis ----------
-- Lokale Kopie der offenen Daten von Swissmedic, damit die Suche auch ohne Internet geht und keine Anfrage das System verlaesst.
-- Der Dienst `arzneimittel` (scripts/arzneimittel.mjs) ersetzt sie, sobald es einen neuen Stand gibt.
CREATE TABLE medizin.arzneimittel (
  id text PRIMARY KEY,                          -- Zulassungsnummer-Sequenznummer
  name text NOT NULL,
  wirkstoff text NOT NULL,                      -- ohne Menge: die deklarierte weicht teils von der Staerke im Namen ab
  packung text NOT NULL,
  abgabe text NOT NULL,                         -- Abgabekategorien, z.B. «B»
  betaeubungsmittel boolean NOT NULL,
  suche text NOT NULL                           -- Kleinbuchstaben ohne Akzente, samt weiteren Namen des Wirkstoffs
);
CREATE TABLE medizin.arzneimittelstand (        -- genau eine Zeile
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  stand date,                                   -- Datum der Daten, leer = noch nie geladen
  marke text,                                   -- ETag, damit nur Neues geladen wird
  geprueft timestamptz,                         -- letzte erfolgreiche Abfrage
  fehler text                                   -- weshalb die letzte Abfrage misslang
);
INSERT INTO medizin.arzneimittelstand DEFAULT VALUES;
GRANT SELECT, INSERT, DELETE ON medizin.arzneimittel TO els_nfz;
GRANT SELECT, UPDATE ON medizin.arzneimittelstand TO els_nfz;

-- ---------- Lagerapotheke, vom Notfallzentrum selbst gefuehrt ----------
CREATE TABLE medizin.lagerapotheke (
  id serial PRIMARY KEY,
  arzneimittel_id text UNIQUE,                  -- ohne Fremdschluessel: bleibt, auch wenn die Zulassung endet. Leer = eigener Eintrag
  name text NOT NULL,
  wirkstoff text NOT NULL DEFAULT '',
  staerke text NOT NULL DEFAULT '',             -- falls sie im Namen fehlt
  bemerkung text NOT NULL DEFAULT '',           -- z.B. Lagerort
  betaeubungsmittel boolean NOT NULL DEFAULT false,
  vorraetig boolean NOT NULL DEFAULT true,
  geaendert timestamptz NOT NULL DEFAULT now(),
  geaendert_von text NOT NULL
);
CREATE UNIQUE INDEX lagerapotheke_eigene ON medizin.lagerapotheke (lower(name), lower(staerke)) WHERE arzneimittel_id IS NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON medizin.lagerapotheke TO els_nfz;
GRANT USAGE ON SEQUENCE medizin.lagerapotheke_id_seq TO els_nfz;

-- ---------- Fall ----------
ALTER TABLE medizin.patient ADD COLUMN allergien text;   -- NULL = noch nicht gefragt, leer = keine bekannt
ALTER TABLE medizin.protokoll
  ADD COLUMN medikament jsonb,                  -- Name, Wirkstoff, Menge, unabhaengig von spaeteren Aenderungen am Verzeichnis
  ADD CONSTRAINT medikament_nur_bei_medikament CHECK (medikament IS NULL OR art = 'medikament');

-- ---------- Daten loeschen ----------
-- Die Lagerapotheke geht mit «Saemtliche Daten», das Verzeichnis von Swissmedic bleibt.
CREATE OR REPLACE FUNCTION medizin.raum_startwerte() RETURNS void LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO medizin.raumtyp (name, icon) VALUES ('Behandlung','bed'),('Intensiv','heart-pulse'),('Besprechung','messages-square'),('Kurzbehandlung','bandage');
  INSERT INTO medizin.raumstatus (name, farbe, kategorie, position) VALUES
   ('Frei','#2a9d4b','frei',1),('Belegt','#d03b3b','belegt',2),('Desinfizierung','#e8a000','gesperrt',3),('Nicht verfügbar','#7a808a','gesperrt',4);
  INSERT INTO medizin.raumeinstellung (status_belegung, status_verlassen)
    SELECT a.id, b.id FROM medizin.raumstatus a, medizin.raumstatus b WHERE a.name = 'Belegt' AND b.name = 'Desinfizierung';
  DELETE FROM medizin.entlassungsgrund;
  SELECT medizin.entlassungsgrund_startwerte();
  DELETE FROM medizin.vitalfeld;
  SELECT medizin.vitalfeld_startwerte();
  DELETE FROM medizin.sichtungsstufe;
  SELECT medizin.sichtungsstufe_startwerte();
  DELETE FROM medizin.lagerapotheke;
$$;
