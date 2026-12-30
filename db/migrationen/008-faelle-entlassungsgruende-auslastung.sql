-- ---------- Anmeldungen, die nie eintreffen ----------
-- Sonst zaehlte das Notfallzentrum doppelt angemeldete Patienten fuer immer als «Unterwegs».
ALTER TABLE core.anmeldung ADD COLUMN storniert timestamptz, ADD COLUMN storniert_von text;
GRANT UPDATE (storniert, storniert_von) ON core.anmeldung TO els_nfz;

-- ---------- Grund pro Besuch ----------
-- Bei der Auswahl eines frueheren Falls zaehlt, weshalb er begann, nicht der letzte Verbandswechsel.
ALTER TABLE medizin.aufnahme ADD COLUMN anliegen text NOT NULL DEFAULT '';
UPDATE medizin.aufnahme a SET anliegen = p.anliegen FROM medizin.patient p
  WHERE p.id = a.patient_id AND a.id = (SELECT max(id) FROM medizin.aufnahme WHERE patient_id = p.id);
GRANT UPDATE (anliegen) ON medizin.aufnahme TO els_nfz;
CREATE INDEX patient_uid ON medizin.patient (uid) WHERE uid IS NOT NULL;

-- ---------- Entlassungsgruende ----------
CREATE TABLE medizin.entlassungsgrund (
  id serial PRIMARY KEY,
  name text UNIQUE NOT NULL,
  icon text NOT NULL,
  aktiv boolean NOT NULL DEFAULT true,
  position int NOT NULL
);
ALTER TABLE medizin.patient
  ADD COLUMN entlassungsgrund_id int REFERENCES medizin.entlassungsgrund,  -- leer auch bei Faellen von frueher
  ADD CONSTRAINT grund_nur_entlassen CHECK (entlassungsgrund_id IS NULL OR geschlossen IS NOT NULL);
GRANT SELECT ON medizin.entlassungsgrund TO els_nfz;
GRANT SELECT, INSERT, UPDATE, DELETE ON medizin.entlassungsgrund TO els_admin;
GRANT USAGE ON SEQUENCE medizin.entlassungsgrund_id_seq TO els_admin;

CREATE FUNCTION medizin.entlassungsgrund_startwerte() RETURNS void LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO medizin.entlassungsgrund (name, icon, position) VALUES
   ('Behandelt / entlassen','heart',1),('In Begleitung entlassen','users',2),('Vorsorglich','shield-user',3),
   ('Gegen medizinischen Rat entlassen','thumbs-down',4),('Verschwunden','circle-question-mark',5),('Intern abgegeben','handshake',6),
   ('An Rettungsdienst abgegeben','ambulance',7),('An externe Behandlung verwiesen','house-plus',8),('Verstorben','flower-2',9),
   ('Irrtümlich erfasst','file-x',10);
$$;
REVOKE ALL ON FUNCTION medizin.entlassungsgrund_startwerte() FROM PUBLIC;
SELECT medizin.entlassungsgrund_startwerte();

-- ---------- Auslastung: ab wie viel Prozent wechselt die Farbe ----------
ALTER TABLE medizin.raumeinstellung
  ADD COLUMN auslastung_gelb int NOT NULL DEFAULT 70,
  ADD COLUMN auslastung_rot int NOT NULL DEFAULT 90,
  ADD CONSTRAINT auslastung CHECK (auslastung_gelb >= 1 AND auslastung_gelb < auslastung_rot AND auslastung_rot <= 100);

-- Laeuft beim Loeschen saemtlicher Daten (einsatz.daten_loeschen), nachdem Patienten, Raeume und Raumstatus weg sind
CREATE OR REPLACE FUNCTION medizin.raum_startwerte() RETURNS void LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO medizin.raumtyp (name, icon) VALUES ('Behandlung','bed'),('Intensiv','heart-pulse'),('Besprechung','messages-square'),('Kurzbehandlung','bandage');
  INSERT INTO medizin.raumstatus (name, farbe, kategorie, position) VALUES
   ('Frei','#2a9d4b','frei',1),('Belegt','#d03b3b','belegt',2),('Desinfizierung','#e8a000','gesperrt',3),('Nicht verfügbar','#7a808a','gesperrt',4);
  INSERT INTO medizin.raumeinstellung (status_belegung, status_verlassen)
    SELECT a.id, b.id FROM medizin.raumstatus a, medizin.raumstatus b WHERE a.name = 'Belegt' AND b.name = 'Desinfizierung';
  DELETE FROM medizin.entlassungsgrund;
  SELECT medizin.entlassungsgrund_startwerte();
$$;
