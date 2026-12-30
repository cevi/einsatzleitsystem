-- ---------- Felder fuer Vitalwerte ----------
CREATE TABLE medizin.vitalfeld (
  id serial PRIMARY KEY,
  name text UNIQUE NOT NULL,
  typ text NOT NULL CHECK (typ IN ('zahl','blutdruck','text')),
  einheit text NOT NULL DEFAULT '',
  min double precision, max double precision,   -- was moeglich ist, gegen Tippfehler; keine Normalwerte
  aktiv boolean NOT NULL DEFAULT true,
  position int NOT NULL,
  CHECK (min < max)
);
GRANT SELECT ON medizin.vitalfeld TO els_nfz;
GRANT SELECT, INSERT, UPDATE, DELETE ON medizin.vitalfeld TO els_admin;
GRANT USAGE ON SEQUENCE medizin.vitalfeld_id_seq TO els_admin;

CREATE FUNCTION medizin.vitalfeld_startwerte() RETURNS void LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO medizin.vitalfeld (name, typ, einheit, min, max, position) VALUES
   ('Blutdruck','blutdruck','mmHg',0,300,1),('Atemfrequenz','zahl','/min',0,100,2),('Temperatur','zahl','°C',15,45,3),
   ('Herzfrequenz','zahl','/min',0,300,4),('Sauerstoffsättigung','zahl','%',0,100,5),('Bemerkung','text','',NULL,NULL,6);
$$;
REVOKE ALL ON FUNCTION medizin.vitalfeld_startwerte() FROM PUBLIC;
SELECT medizin.vitalfeld_startwerte();

-- ---------- Fotos ----------
CREATE TABLE medizin.bild (
  id serial PRIMARY KEY,
  patient_id int NOT NULL REFERENCES medizin.patient,
  zeit timestamptz NOT NULL DEFAULT now(),
  autor text NOT NULL,
  daten bytea,                                  -- JPEG, leer sobald entfernt
  entfernt timestamptz, entfernt_von text,
  CHECK ((daten IS NULL) = (entfernt IS NOT NULL))
);
CREATE INDEX bild_patient ON medizin.bild (patient_id);
-- Ein Foto beim falschen Patienten muss verschwinden koennen. Austauschen laesst es sich nicht.
CREATE FUNCTION medizin.nur_entfernen() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF OLD.daten IS NULL OR NEW.daten IS NOT NULL THEN RAISE EXCEPTION 'Fotos lassen sich nur entfernen'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER nur_entfernen BEFORE UPDATE ON medizin.bild FOR EACH ROW EXECUTE FUNCTION medizin.nur_entfernen();
GRANT SELECT, INSERT, UPDATE (daten, entfernt, entfernt_von) ON medizin.bild TO els_nfz;
GRANT USAGE ON SEQUENCE medizin.bild_id_seq TO els_nfz;

ALTER TABLE medizin.protokoll
  ADD COLUMN werte jsonb,                       -- Vitalwerte samt Bezeichnung und Einheit, unabhaengig von spaeteren Aenderungen der Felder
  ADD COLUMN bild_id int REFERENCES medizin.bild,
  DROP CONSTRAINT protokoll_art_check,
  ADD CONSTRAINT protokoll_art_check CHECK (art IN ('einschaetzung','anamnese','befund','vitalwerte','massnahme','medikament','foto','uebergabe','system')),
  ADD CONSTRAINT foto_mit_bild CHECK ((art = 'foto') = (bild_id IS NOT NULL));
CREATE INDEX protokoll_patient ON medizin.protokoll (patient_id, id);

-- ---------- Daten loeschen ----------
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
$$;

CREATE OR REPLACE FUNCTION einsatz.daten_loeschen(alles boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = '' SET lock_timeout = '5s' AS $$
BEGIN
  TRUNCATE einsatz.journal, einsatz.disposition, einsatz.notruf, einsatz.einsatz,
    medizin.zugriff, medizin.protokoll, medizin.bild, medizin.aufnahme, medizin.patient, core.anmeldung RESTART IDENTITY;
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
