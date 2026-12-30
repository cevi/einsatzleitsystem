-- Leserolle fuer Leitungen: sieht dieselbe Lage wie die EZ, kann nichts aendern. Kein Zugriff auf das Schema "medizin".
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'els_leitung') THEN CREATE ROLE els_leitung LOGIN PASSWORD 'leitung_dev'; END IF;
END $$;
GRANT USAGE ON SCHEMA core, einsatz TO els_leitung;
GRANT SELECT ON core.anmeldung, einsatz.notruf, einsatz.einsatz, einsatz.disposition, einsatz.journal, einsatz.einheit, einsatz.einheitstyp,
  einsatz.status, einsatz.formularfeld, einsatz.notfallart, einsatz.abschlussart, einsatz.stichwort TO els_leitung;
ALTER TABLE einsatz.rollenzuordnung DROP CONSTRAINT rollenzuordnung_rolle_check,
  ADD CONSTRAINT rollenzuordnung_rolle_check CHECK (rolle IN ('ez','leitung','nfz','admin'));

-- Die Administration liest weder Einsaetze noch Patienten. Fuer das Loeschen erhaelt sie nur diese zwei Funktionen,
-- die mit den Rechten der Datenbankverwaltung laufen: eine zaehlt, eine loescht.
CREATE FUNCTION einsatz.datenbestand() RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT json_build_object(
    'laufend', (SELECT count(*) FROM einsatz.einsatz WHERE geschlossen IS NULL),
    'einsaetze', (SELECT count(*) FROM einsatz.einsatz),
    'notrufe', (SELECT count(*) FROM einsatz.notruf),
    'journal', (SELECT count(*) FROM einsatz.journal),
    'patienten', (SELECT count(*) FROM medizin.patient),
    'personen', (SELECT count(*) FROM medizin.person),
    'einheiten', (SELECT count(*) FROM einsatz.einheit WHERE geloescht IS NULL))
$$;

-- TRUNCATE statt DELETE: Journal und Protokoll sind sonst durch Trigger unveraenderlich. Die Einsatznummern beginnen wieder bei 1.
CREATE FUNCTION einsatz.daten_loeschen(alles boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = '' SET lock_timeout = '5s' AS $$
BEGIN
  TRUNCATE einsatz.journal, einsatz.disposition, einsatz.notruf, einsatz.einsatz,
    medizin.zugriff, medizin.protokoll, medizin.patient, core.anmeldung RESTART IDENTITY;
  DELETE FROM einsatz.einheit WHERE geloescht IS NOT NULL;
  UPDATE einsatz.einheit SET status_id = (SELECT status_abschluss FROM einsatz.einstellung)
    WHERE status_id IN (SELECT id FROM einsatz.status WHERE kategorie = 'im_einsatz');
  IF NOT alles THEN RETURN; END IF;

  -- Die Rollenzuordnung bleibt: ohne sie kaeme mit dem Cevi.DB-Login niemand mehr hinein
  DELETE FROM medizin.person;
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
REVOKE ALL ON FUNCTION einsatz.datenbestand(), einsatz.daten_loeschen(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION einsatz.datenbestand(), einsatz.daten_loeschen(boolean) TO els_admin;
