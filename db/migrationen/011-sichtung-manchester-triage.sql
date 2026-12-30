-- Sichtung nach dem Manchester Triage System: fuenf feste Stufen, Bezeichnung und Zeiten einstellbar
CREATE TABLE medizin.sichtungsstufe (
  id int PRIMARY KEY CHECK (id BETWEEN 1 AND 5),                -- 1 = dringendste
  name text UNIQUE NOT NULL,
  farbe text NOT NULL CHECK (farbe ~ '^#[0-9a-f]{6}$'),
  wartezeit int NOT NULL CHECK (wartezeit BETWEEN 0 AND 1440),  -- Minuten bis zum Arztkontakt
  reevaluation int CHECK (reevaluation BETWEEN 1 AND 1440),     -- alle x Minuten, leer = nicht vorgesehen
  beschreibung text NOT NULL DEFAULT ''
);
GRANT SELECT ON medizin.sichtungsstufe TO els_nfz;
GRANT SELECT, UPDATE ON medizin.sichtungsstufe TO els_admin;

CREATE FUNCTION medizin.sichtungsstufe_startwerte() RETURNS void LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO medizin.sichtungsstufe (id, name, farbe, wartezeit, reevaluation, beschreibung) VALUES
   (1,'Sofort','#c62828',0,NULL,'Akute Lebensgefahr, z.B. Reanimation, schweres Trauma, akuter Herzinfarkt'),
   (2,'Sehr dringend','#e8710a',10,10,'Schwerwiegende Zustände, z.B. ausgeprägte Atemnot'),
   (3,'Dringend','#f2c200',30,30,'Dringende Abklärung, z.B. starke akute Schmerzen'),
   (4,'Normal','#1e7e3b',90,90,'Eher leichte oder aufschiebbare Beschwerden, z.B. kleine Schnittwunde'),
   (5,'Nicht dringend','#1d5fb8',120,120,'Chronische oder subakute Beschwerden, oft auch hausärztlich möglich');
$$;
REVOKE ALL ON FUNCTION medizin.sichtungsstufe_startwerte() FROM PUBLIC;
SELECT medizin.sichtungsstufe_startwerte();

-- Bisherige Farben auf die gleichfarbige Stufe, leer = noch keine Sichtung
ALTER TABLE medizin.patient DROP CONSTRAINT patient_sichtung_check, ALTER COLUMN sichtung DROP DEFAULT, ALTER COLUMN sichtung DROP NOT NULL;
ALTER TABLE medizin.patient ALTER COLUMN sichtung TYPE int USING CASE sichtung WHEN 'rot' THEN 1 WHEN 'gelb' THEN 3 WHEN 'gruen' THEN 4 END;
ALTER TABLE medizin.patient ADD FOREIGN KEY (sichtung) REFERENCES medizin.sichtungsstufe;

-- Ab wie viel Prozent der maximalen Wartezeit gewarnt wird
ALTER TABLE medizin.raumeinstellung ADD COLUMN wartezeit_warnung int NOT NULL DEFAULT 80 CHECK (wartezeit_warnung BETWEEN 1 AND 99);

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
$$;
