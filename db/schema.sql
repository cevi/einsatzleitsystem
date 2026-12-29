-- Rechte werden in der Datenbank durchgesetzt: Die EZ-Verbindung kann das Schema "medizin"
-- nicht lesen, die NFZ-Verbindung nicht das Schema "einsatz".
CREATE SCHEMA core;
CREATE SCHEMA einsatz;
CREATE SCHEMA medizin;

CREATE FUNCTION core.nur_anfuegen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Eintraege sind unveraenderlich'; END $$;

-- ---------- gemeinsam: die einzige Bruecke zwischen EZ und NFZ ----------
CREATE TABLE core.anmeldung (
  id serial PRIMARY KEY,
  einsatz_nr int,
  stichwort text NOT NULL,
  zeit timestamptz NOT NULL DEFAULT now()
);

-- ---------- Einsatzleitung ----------
CREATE TABLE einsatz.notruf (
  id serial PRIMARY KEY,
  external_id text UNIQUE NOT NULL,        -- Chat-UUID aus conveniat
  fallnummer text,
  name text NOT NULL,
  telefon text,
  lat double precision, lng double precision, genauigkeit_m double precision,
  text text,
  eingang timestamptz NOT NULL DEFAULT now(),
  einsatz_id int
);
CREATE TABLE einsatz.einsatz (
  id serial PRIMARY KEY,
  stichwort text NOT NULL,
  art text NOT NULL CHECK (art IN ('sanitaet','security','feuer','diverses')),
  prio int NOT NULL DEFAULT 2 CHECK (prio BETWEEN 1 AND 3),
  ort text NOT NULL DEFAULT '',
  lat double precision, lng double precision,
  eroeffnet timestamptz NOT NULL DEFAULT now(),
  geschlossen timestamptz,
  abschlussart text CHECK (abschlussart IN ('erledigt','intern_abgegeben','extern_abgegeben','abgebrochen','fehlalarm'))
);
ALTER TABLE einsatz.notruf ADD FOREIGN KEY (einsatz_id) REFERENCES einsatz.einsatz;
CREATE TABLE einsatz.einheit (
  id serial PRIMARY KEY,
  name text UNIQUE NOT NULL,
  typ text NOT NULL CHECK (typ IN ('sanitaet','security','feuerwehr')),
  status text NOT NULL DEFAULT 'frei' CHECK (status IN ('frei','disponiert','unterwegs','vor_ort','transport','am_ziel','nicht_verfuegbar')),
  sprechwunsch boolean NOT NULL DEFAULT false
);
CREATE TABLE einsatz.disposition (
  id serial PRIMARY KEY,
  einsatz_id int NOT NULL REFERENCES einsatz.einsatz,
  einheit_id int NOT NULL REFERENCES einsatz.einheit,
  von timestamptz NOT NULL DEFAULT now(),
  bis timestamptz
);
-- eine Einheit ist hoechstens in einem Einsatz
CREATE UNIQUE INDEX eine_aktive_disposition ON einsatz.disposition (einheit_id) WHERE bis IS NULL;
CREATE TABLE einsatz.journal (
  id serial PRIMARY KEY,
  einsatz_id int REFERENCES einsatz.einsatz,
  zeit timestamptz NOT NULL DEFAULT now(),
  autor text NOT NULL,
  automatisch boolean NOT NULL,
  text text NOT NULL
);
CREATE TRIGGER unveraenderlich BEFORE UPDATE OR DELETE ON einsatz.journal
  FOR EACH ROW EXECUTE FUNCTION core.nur_anfuegen();

-- ---------- Notfallzentrum ----------
CREATE TABLE medizin.person (              -- lokale Kopie aus der Cevi.DB, damit sie offline bereitsteht
  uid text PRIMARY KEY,                    -- NTAG213-UID, 14 Hex-Zeichen
  name text NOT NULL, ceviname text, geburtsdatum date, hof text
);
CREATE TABLE medizin.patient (
  id serial PRIMARY KEY,
  anmeldung_id int UNIQUE REFERENCES core.anmeldung,
  uid text,
  name text NOT NULL DEFAULT 'Unbekannt', geburtsdatum date, hof text,
  sichtung text NOT NULL DEFAULT 'offen' CHECK (sichtung IN ('offen','gruen','gelb','rot')),
  eroeffnet timestamptz NOT NULL DEFAULT now(),
  geschlossen timestamptz
);
CREATE TABLE medizin.protokoll (
  id serial PRIMARY KEY,
  patient_id int NOT NULL REFERENCES medizin.patient,
  zeit timestamptz NOT NULL DEFAULT now(),
  autor text NOT NULL,
  art text NOT NULL CHECK (art IN ('anamnese','befund','vitalwerte','massnahme','medikament','uebergabe','system')),
  text text NOT NULL
);
CREATE TRIGGER unveraenderlich BEFORE UPDATE OR DELETE ON medizin.protokoll
  FOR EACH ROW EXECUTE FUNCTION core.nur_anfuegen();
CREATE TABLE medizin.zugriff (             -- wer hat welche Akte geoeffnet
  id serial PRIMARY KEY, patient_id int NOT NULL, autor text NOT NULL, zeit timestamptz NOT NULL DEFAULT now()
);

-- ---------- Datenbankrollen ----------
CREATE ROLE els_ez LOGIN PASSWORD 'ez_dev';
CREATE ROLE els_nfz LOGIN PASSWORD 'nfz_dev';
GRANT USAGE ON SCHEMA core, einsatz TO els_ez;
GRANT USAGE ON SCHEMA core, medizin TO els_nfz;
GRANT SELECT, INSERT ON core.anmeldung TO els_ez;
GRANT SELECT ON core.anmeldung TO els_nfz;
GRANT SELECT, INSERT, UPDATE ON einsatz.notruf, einsatz.einsatz, einsatz.einheit, einsatz.disposition TO els_ez;
GRANT SELECT, INSERT ON einsatz.journal TO els_ez;
GRANT SELECT ON medizin.person TO els_nfz;
GRANT SELECT, INSERT, UPDATE ON medizin.patient TO els_nfz;
GRANT SELECT, INSERT ON medizin.protokoll, medizin.zugriff TO els_nfz;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA core TO els_ez;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA einsatz TO els_ez;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA medizin TO els_nfz;
