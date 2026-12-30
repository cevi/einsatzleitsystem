-- Raumtypen mit mehreren Plaetzen, z.B. Kurzbehandlung. Ueberbuchung verhindert die Sperre auf dem Raum beim Zuordnen.
ALTER TABLE medizin.raumtyp ADD COLUMN plaetze int NOT NULL DEFAULT 1 CHECK (plaetze BETWEEN 1 AND 99);
ALTER TABLE medizin.patient DROP CONSTRAINT patient_raum_id_key;
CREATE INDEX patient_raum ON medizin.patient (raum_id) WHERE raum_id IS NOT NULL;
INSERT INTO medizin.raumtyp (name, icon, plaetze) VALUES ('Kurzbehandlung','bandage',4) ON CONFLICT (name) DO NOTHING;

CREATE OR REPLACE FUNCTION medizin.raum_startwerte() RETURNS void LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO medizin.raumtyp (name, icon, plaetze) VALUES ('Behandlung','bed',1),('Intensiv','heart-pulse',1),('Besprechung','messages-square',1),('Kurzbehandlung','bandage',4);
  INSERT INTO medizin.raumstatus (name, farbe, kategorie, position) VALUES
   ('Frei','#2a9d4b','frei',1),('Belegt','#d03b3b','belegt',2),('Desinfizierung','#e8a000','gesperrt',3),('Nicht verfügbar','#7a808a','gesperrt',4);
  INSERT INTO medizin.raumeinstellung (status_belegung, status_verlassen)
    SELECT a.id, b.id FROM medizin.raumstatus a, medizin.raumstatus b WHERE a.name = 'Belegt' AND b.name = 'Desinfizierung';
$$;
