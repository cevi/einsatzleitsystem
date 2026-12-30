-- ---------- Ersteinschaetzung der Sanitaet bei der Anmeldung ----------
-- Gesundheitsangabe: Die EZ gibt sie mit, lesen kann sie danach nur das Notfallzentrum.
ALTER TABLE core.anmeldung ADD COLUMN einschaetzung text NOT NULL DEFAULT '';
REVOKE SELECT ON core.anmeldung FROM els_ez, els_leitung;
GRANT SELECT (id) ON core.anmeldung TO els_ez;

-- ---------- Raeume ----------
CREATE TABLE medizin.raumtyp (
  id serial PRIMARY KEY,
  name text UNIQUE NOT NULL,
  icon text NOT NULL
);
CREATE TABLE medizin.raumstatus (
  id serial PRIMARY KEY,
  name text UNIQUE NOT NULL,
  farbe text NOT NULL CHECK (farbe ~ '^#[0-9a-f]{6}$'),
  -- frei = Patient zuordenbar, belegt = nur mit Patient, gesperrt = weder noch (z.B. Desinfizierung)
  kategorie text NOT NULL CHECK (kategorie IN ('frei','belegt','gesperrt')),
  position int NOT NULL
);
CREATE TABLE medizin.raumeinstellung (     -- genau eine Zeile: automatische Status
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  status_belegung int NOT NULL REFERENCES medizin.raumstatus,
  status_verlassen int NOT NULL REFERENCES medizin.raumstatus
);
CREATE TABLE medizin.raum (
  id serial PRIMARY KEY,
  name text UNIQUE NOT NULL,
  typ_id int NOT NULL REFERENCES medizin.raumtyp,
  status_id int NOT NULL REFERENCES medizin.raumstatus,
  position int NOT NULL
);

-- ---------- Patient: Aufenthaltsort und mehrere Besuche ----------
ALTER TABLE medizin.patient
  ADD COLUMN anliegen text NOT NULL DEFAULT '',
  ADD COLUMN raum_id int UNIQUE REFERENCES medizin.raum,           -- leer = Wartezimmer; ein Raum hat einen Platz
  ADD COLUMN seit timestamptz NOT NULL DEFAULT now(),              -- am jetzigen Ort
  ADD CONSTRAINT entlassen_ohne_raum CHECK (geschlossen IS NULL OR raum_id IS NULL);
UPDATE medizin.patient SET seit = eroeffnet;
-- Eine Akte kann mehrere Besuche haben, jeder mit eigener Anmeldung
CREATE TABLE medizin.aufnahme (
  id serial PRIMARY KEY,
  patient_id int NOT NULL REFERENCES medizin.patient,
  anmeldung_id int UNIQUE REFERENCES core.anmeldung,
  zeit timestamptz NOT NULL DEFAULT now()
);
INSERT INTO medizin.aufnahme (patient_id, anmeldung_id, zeit) SELECT id, anmeldung_id, eroeffnet FROM medizin.patient ORDER BY id;
ALTER TABLE medizin.patient DROP COLUMN anmeldung_id;
ALTER TABLE medizin.protokoll DROP CONSTRAINT protokoll_art_check,
  ADD CONSTRAINT protokoll_art_check CHECK (art IN ('einschaetzung','anamnese','befund','vitalwerte','massnahme','medikament','uebergabe','system'));

-- ---------- Startwerte, auch nach dem Loeschen saemtlicher Daten ----------
CREATE FUNCTION medizin.raum_startwerte() RETURNS void LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO medizin.raumtyp (name, icon) VALUES ('Behandlung','bed'),('Intensiv','heart-pulse'),('Besprechung','messages-square');
  INSERT INTO medizin.raumstatus (name, farbe, kategorie, position) VALUES
   ('Frei','#2a9d4b','frei',1),('Belegt','#d03b3b','belegt',2),('Desinfizierung','#e8a000','gesperrt',3),('Nicht verfügbar','#7a808a','gesperrt',4);
  INSERT INTO medizin.raumeinstellung (status_belegung, status_verlassen)
    SELECT a.id, b.id FROM medizin.raumstatus a, medizin.raumstatus b WHERE a.name = 'Belegt' AND b.name = 'Desinfizierung';
$$;
REVOKE ALL ON FUNCTION medizin.raum_startwerte() FROM PUBLIC;
SELECT medizin.raum_startwerte();

-- ---------- Rechte ----------
GRANT SELECT ON medizin.raumtyp, medizin.raumstatus, medizin.raumeinstellung, medizin.raum TO els_nfz;
GRANT UPDATE (status_id) ON medizin.raum TO els_nfz;
GRANT SELECT, INSERT ON medizin.aufnahme TO els_nfz;
GRANT USAGE ON SEQUENCE medizin.aufnahme_id_seq TO els_nfz;
-- Die Administration verwaltet nur die Raeume, Patienten und Protokolle bleiben ihr verschlossen
GRANT USAGE ON SCHEMA medizin TO els_admin;
GRANT SELECT, INSERT, UPDATE, DELETE ON medizin.raumtyp, medizin.raumstatus, medizin.raum TO els_admin;
GRANT SELECT, UPDATE ON medizin.raumeinstellung TO els_admin;
GRANT USAGE ON SEQUENCE medizin.raumtyp_id_seq, medizin.raumstatus_id_seq, medizin.raum_id_seq TO els_admin;

-- ---------- Daten loeschen: um Raeume und Besuche erweitert ----------
CREATE OR REPLACE FUNCTION einsatz.datenbestand() RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT json_build_object(
    'laufend', (SELECT count(*) FROM einsatz.einsatz WHERE geschlossen IS NULL),
    'einsaetze', (SELECT count(*) FROM einsatz.einsatz),
    'notrufe', (SELECT count(*) FROM einsatz.notruf),
    'journal', (SELECT count(*) FROM einsatz.journal),
    'patienten', (SELECT count(*) FROM medizin.patient),
    'personen', (SELECT count(*) FROM medizin.person),
    'einheiten', (SELECT count(*) FROM einsatz.einheit WHERE geloescht IS NULL),
    'raeume', (SELECT count(*) FROM medizin.raum))
$$;

-- TRUNCATE statt DELETE: Journal und Protokoll sind sonst durch Trigger unveraenderlich. Die Einsatznummern beginnen wieder bei 1.
CREATE OR REPLACE FUNCTION einsatz.daten_loeschen(alles boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = '' SET lock_timeout = '5s' AS $$
BEGIN
  TRUNCATE einsatz.journal, einsatz.disposition, einsatz.notruf, einsatz.einsatz,
    medizin.zugriff, medizin.protokoll, medizin.aufnahme, medizin.patient, core.anmeldung RESTART IDENTITY;
  DELETE FROM einsatz.einheit WHERE geloescht IS NOT NULL;
  UPDATE einsatz.einheit SET status_id = (SELECT status_abschluss FROM einsatz.einstellung)
    WHERE status_id IN (SELECT id FROM einsatz.status WHERE kategorie = 'im_einsatz');
  UPDATE medizin.raum SET status_id = (SELECT status_verlassen FROM medizin.raumeinstellung)
    WHERE status_id IN (SELECT id FROM medizin.raumstatus WHERE kategorie = 'belegt');
  IF NOT alles THEN RETURN; END IF;

  -- Die Rollenzuordnung bleibt: ohne sie kaeme mit dem Cevi.DB-Login niemand mehr hinein
  DELETE FROM medizin.person;
  DELETE FROM medizin.raum;
  DELETE FROM medizin.raumtyp;
  DELETE FROM medizin.raumeinstellung;
  DELETE FROM medizin.raumstatus;
  PERFORM medizin.raum_startwerte();
  DELETE FROM einsatz.einheit;
  DELETE FROM einsatz.einheitstyp;
  DELETE FROM einsatz.einstellung;
  DELETE FROM einsatz.status;
  DELETE FROM einsatz.stichwort;
  DELETE FROM einsatz.notfallart;
  DELETE FROM einsatz.abschlussart;
  DELETE FROM einsatz.formularfeld;
  DELETE FROM einsatz.logo;
  -- Startwerte wie in db/schema.sql und den Migrationen 002 und 003
  INSERT INTO einsatz.einheitstyp (name, icon) VALUES ('Sanität','ambulance'),('Security','shield-user'),('Feuerwehr','flame');
  INSERT INTO einsatz.status (nummer, name, farbe, kategorie, position) VALUES
   (1,'Einsatzbereit Funk','#2a9d4b','bereit',1),(2,'Einsatzbereit NFZ','#16869c','bereit',2),(3,'Unterwegs zu Einsatz','#e8a000','im_einsatz',3),
   (4,'An Einsatzstelle','#d9480f','im_einsatz',4),(6,'Nicht einsatzbereit','#7a808a','nicht_bereit',6);
  INSERT INTO einsatz.einstellung (status_disposition, status_abschluss)
    SELECT a.id, b.id FROM einsatz.status a, einsatz.status b WHERE a.nummer = 3 AND b.nummer = 1;
  INSERT INTO einsatz.formularfeld (schluessel, bezeichnung, typ, pflicht, position) VALUES
   ('stichwort','Einsatzstichwort','text',true,1),('art','Art des Notfalls','auswahl',true,2),
   ('auftrag','Beschreibung / Einsatzauftrag','mehrzeilig',false,3),('ort','Wo ist der Notfall?','text',false,4),
   ('prio','Priorität','auswahl',false,5),('melder','Wer meldet den Notfall?','text',false,6),
   ('kontakt','Telefon / Funk der meldenden Person','text',false,7);
  INSERT INTO einsatz.notfallart (name, icon, farbe, position) VALUES
   ('Sanität','heart-pulse','#d03b3b',1),('Security','shield','#2f74d0',2),('Feuerwehr','flame','#e0701a',3),('Allg. Hilfe','life-buoy','#5f8a70',4);
  INSERT INTO einsatz.abschlussart (name, position) VALUES
   ('Auftrag erledigt',1),('Intern abgegeben',2),('An Extern abgegeben',3),('Abgebrochen',4),('Fehlalarm',5);
  INSERT INTO einsatz.stichwort (name, art_id)
    SELECT v.name, a.id FROM (VALUES ('Medizinischer Notfall','Sanität'),('Brand auf dem Lagergelände','Feuerwehr'),
      ('Sicherheitsereignis','Security'),('Ereignis am Wasser',NULL),('Psychosoziale Belastung',NULL)) v(name, art)
    LEFT JOIN einsatz.notfallart a ON a.name = v.art;
END $$;
