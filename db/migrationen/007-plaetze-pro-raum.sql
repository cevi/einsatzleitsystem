-- Anzahl Plaetze gehoert zum einzelnen Raum statt zum Raumtyp. Bisherige Werte werden uebernommen.
ALTER TABLE medizin.raum ADD COLUMN plaetze int NOT NULL DEFAULT 1 CHECK (plaetze BETWEEN 1 AND 99);
UPDATE medizin.raum r SET plaetze = t.plaetze FROM medizin.raumtyp t WHERE t.id = r.typ_id;
ALTER TABLE medizin.raumtyp DROP COLUMN plaetze;

-- Die Administration darf keine Patienten sehen. Darum prueft die Datenbank, ob die neue Anzahl reicht, und passt den Status an.
CREATE FUNCTION medizin.plaetze_geaendert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  patienten int := (SELECT count(*) FROM medizin.patient WHERE raum_id = NEW.id);
  kat text := (SELECT kategorie FROM medizin.raumstatus WHERE id = NEW.status_id);
BEGIN
  IF patienten > NEW.plaetze THEN
    RAISE EXCEPTION 'Mehr Patienten als Plaetze' USING ERRCODE = 'object_in_use';
  ELSIF kat = 'frei' AND patienten = NEW.plaetze THEN
    NEW.status_id := (SELECT status_belegung FROM medizin.raumeinstellung);
  ELSIF kat = 'belegt' AND NEW.plaetze > OLD.plaetze THEN
    NEW.status_id := (SELECT id FROM medizin.raumstatus WHERE kategorie = 'frei' ORDER BY position, id LIMIT 1);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION medizin.plaetze_geaendert() FROM PUBLIC;
CREATE TRIGGER plaetze_geaendert BEFORE UPDATE OF plaetze ON medizin.raum
  FOR EACH ROW WHEN (NEW.plaetze <> OLD.plaetze) EXECUTE FUNCTION medizin.plaetze_geaendert();

CREATE OR REPLACE FUNCTION medizin.raum_startwerte() RETURNS void LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO medizin.raumtyp (name, icon) VALUES ('Behandlung','bed'),('Intensiv','heart-pulse'),('Besprechung','messages-square'),('Kurzbehandlung','bandage');
  INSERT INTO medizin.raumstatus (name, farbe, kategorie, position) VALUES
   ('Frei','#2a9d4b','frei',1),('Belegt','#d03b3b','belegt',2),('Desinfizierung','#e8a000','gesperrt',3),('Nicht verfügbar','#7a808a','gesperrt',4);
  INSERT INTO medizin.raumeinstellung (status_belegung, status_verlassen)
    SELECT a.id, b.id FROM medizin.raumstatus a, medizin.raumstatus b WHERE a.name = 'Belegt' AND b.name = 'Desinfizierung';
$$;
