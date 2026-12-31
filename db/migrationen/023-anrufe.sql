-- ---------- Anrufe auf die Notfallnummer ----------
-- Tischtelefone der Einsatzzentrale. Der Schluessel erlaubt nur, Anrufe zu melden. Er steht lesbar hier, weil ihn die Administration ins Telefon uebertraegt.
CREATE TABLE einsatz.telefon (
  id serial PRIMARY KEY,
  name text UNIQUE NOT NULL,
  schluessel text UNIQUE NOT NULL,
  zuletzt timestamptz                      -- letzte Meldung, zeigt ob die Verbindung steht
);
CREATE TABLE einsatz.anruf (
  id serial PRIMARY KEY,
  nummer text NOT NULL,                    -- einheitlich geschrieben, siehe lib/telefon.js; leer = unterdrueckt
  beginn timestamptz NOT NULL,
  angenommen timestamptz,
  beendet timestamptz,
  platz text,                              -- Telefon, das angenommen hat
  geraete jsonb NOT NULL,                  -- pro Telefon: Kennung des Anrufs und Stand. Klingeln zwei, ist es ein Anruf
  einsatz_id int REFERENCES einsatz.einsatz,
  automatisch boolean NOT NULL DEFAULT false, -- wegen gleicher Nummer zugeordnet
  getrennt boolean NOT NULL DEFAULT false, -- von Hand vom Einsatz geloest, wird nicht wieder von selbst zugeordnet
  erledigt timestamptz                     -- «Kein Einsatz», oder ein verpasster Anruf zu einem Einsatz ist erledigt
);
CREATE INDEX anruf_beginn ON einsatz.anruf (beginn);
GRANT SELECT, INSERT, UPDATE ON einsatz.anruf TO els_ez;
GRANT USAGE ON SEQUENCE einsatz.anruf_id_seq TO els_ez;
GRANT SELECT ON einsatz.anruf TO els_leitung;
GRANT SELECT, UPDATE (zuletzt) ON einsatz.telefon TO els_ez;
GRANT SELECT, INSERT, UPDATE, DELETE ON einsatz.telefon TO els_admin;
GRANT USAGE ON SEQUENCE einsatz.telefon_id_seq TO els_admin;

-- Testdaten nur in einem leeren System: sonst loeschte ihr Ende auch echte Anrufe
CREATE FUNCTION core.testdaten_ohne_anrufe() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  LOCK TABLE einsatz.anruf IN SHARE ROW EXCLUSIVE MODE;
  IF EXISTS (SELECT 1 FROM einsatz.anruf) THEN RAISE EXCEPTION 'Es gibt schon Anrufe. Testdaten sind nur in einem leeren System möglich'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION core.testdaten_ohne_anrufe() FROM PUBLIC;
CREATE TRIGGER ohne_anrufe BEFORE INSERT ON core.testdaten FOR EACH ROW EXECUTE FUNCTION core.testdaten_ohne_anrufe();

-- ---------- Daten loeschen ----------
CREATE OR REPLACE FUNCTION einsatz.daten_loeschen(alles boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = '' SET lock_timeout = '5s' AS $$
BEGIN
  TRUNCATE einsatz.journal, einsatz.disposition, einsatz.anruf, einsatz.notruf, einsatz.einsatz,
    medizin.zugriff, medizin.protokoll, medizin.bild, medizin.sauerstoff, medizin.infusion, medizin.aufnahme, medizin.patient, core.anmeldung RESTART IDENTITY;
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
  DELETE FROM einsatz.telefon;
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
