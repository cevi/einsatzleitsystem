-- Reihenfolge der Status
ALTER TABLE einsatz.status ADD COLUMN position int;
UPDATE einsatz.status SET position = nummer;
ALTER TABLE einsatz.status ALTER COLUMN position SET NOT NULL;

-- Felder der Einsatzmaske. Standardfelder (stichwort, art, prio, ort) landen in eigenen Spalten des Einsatzes.
CREATE TABLE einsatz.formularfeld (
  id serial PRIMARY KEY,
  schluessel text UNIQUE,                  -- nur bei mitgelieferten Feldern
  bezeichnung text UNIQUE NOT NULL,
  typ text NOT NULL CHECK (typ IN ('text','mehrzeilig','auswahl')),
  optionen text[] NOT NULL DEFAULT '{}',
  pflicht boolean NOT NULL DEFAULT false,
  aktiv boolean NOT NULL DEFAULT true,
  position int NOT NULL
);
INSERT INTO einsatz.formularfeld (schluessel, bezeichnung, typ, pflicht, position) VALUES
 ('stichwort','Einsatzstichwort','text',true,1),
 ('art','Art des Notfalls','auswahl',true,2),
 ('auftrag','Beschreibung / Einsatzauftrag','mehrzeilig',false,3),
 ('ort','Wo ist der Notfall?','text',false,4),
 ('prio','Priorität','auswahl',false,5),
 ('melder','Wer meldet den Notfall?','text',false,6),
 ('kontakt','Telefon / Funk der meldenden Person','text',false,7);
-- Uebrige Angaben samt damaliger Bezeichnung: spaetere Aenderungen am Formular beruehren alte Einsaetze nicht
ALTER TABLE einsatz.einsatz ADD COLUMN angaben jsonb NOT NULL DEFAULT '[]';

ALTER TABLE einsatz.einsatz DROP CONSTRAINT einsatz_art_check;
UPDATE einsatz.einsatz SET art = 'hilfe' WHERE art = 'diverses';
ALTER TABLE einsatz.einsatz ADD CONSTRAINT einsatz_art_check CHECK (art IN ('sanitaet','security','feuer','hilfe'));

CREATE TABLE einsatz.logo (                -- hoechstens eine Zeile, ohne Zeile gilt public/logo.svg
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  typ text NOT NULL CHECK (typ IN ('image/svg+xml','image/png','image/jpeg','image/webp')),
  daten bytea NOT NULL CHECK (octet_length(daten) <= 512000)
);

-- Welche Cevi.DB-Gruppe welche Rolle erhaelt, wie CEVIDB_GROUP_* in conveniat-webpage
CREATE TABLE einsatz.rollenzuordnung (
  id serial PRIMARY KEY,
  rolle text NOT NULL CHECK (rolle IN ('ez','nfz','admin')),
  gruppe_id int NOT NULL CHECK (gruppe_id > 0),
  gruppe_name text NOT NULL,
  cevidb_rolle text NOT NULL DEFAULT '',   -- role_name in der Gruppe, leer = alle Mitglieder
  UNIQUE (rolle, gruppe_id, cevidb_rolle)
);

GRANT SELECT ON einsatz.formularfeld TO els_ez;
GRANT SELECT, INSERT, UPDATE, DELETE ON einsatz.formularfeld, einsatz.logo, einsatz.rollenzuordnung TO els_admin;
GRANT USAGE ON SEQUENCE einsatz.formularfeld_id_seq, einsatz.rollenzuordnung_id_seq TO els_admin;
