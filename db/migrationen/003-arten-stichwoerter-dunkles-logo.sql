-- Listen, die bisher fest im Code standen. Ausgeblendete Eintraege bleiben fuer alte Einsaetze lesbar.
CREATE TABLE einsatz.notfallart (
  id serial PRIMARY KEY,
  name text UNIQUE NOT NULL,
  icon text NOT NULL,
  farbe text NOT NULL CHECK (farbe ~ '^#[0-9a-f]{6}$'),
  aktiv boolean NOT NULL DEFAULT true,
  position int NOT NULL
);
INSERT INTO einsatz.notfallart (name, icon, farbe, position) VALUES
 ('Sanität','heart-pulse','#d03b3b',1),('Security','shield','#2f74d0',2),('Feuerwehr','flame','#e0701a',3),('Allg. Hilfe','life-buoy','#5f8a70',4);

CREATE TABLE einsatz.abschlussart (
  id serial PRIMARY KEY,
  name text UNIQUE NOT NULL,
  aktiv boolean NOT NULL DEFAULT true,
  position int NOT NULL
);
INSERT INTO einsatz.abschlussart (name, position) VALUES
 ('Auftrag erledigt',1),('Intern abgegeben',2),('An Extern abgegeben',3),('Abgebrochen',4),('Fehlalarm',5);

ALTER TABLE einsatz.einsatz ADD COLUMN art_id int REFERENCES einsatz.notfallart, ADD COLUMN abschlussart_id int REFERENCES einsatz.abschlussart;
UPDATE einsatz.einsatz e SET art_id = a.id FROM einsatz.notfallart a
  WHERE a.name = CASE e.art WHEN 'sanitaet' THEN 'Sanität' WHEN 'security' THEN 'Security' WHEN 'feuer' THEN 'Feuerwehr' ELSE 'Allg. Hilfe' END;
UPDATE einsatz.einsatz e SET abschlussart_id = a.id FROM einsatz.abschlussart a
  WHERE a.name = CASE e.abschlussart WHEN 'erledigt' THEN 'Auftrag erledigt' WHEN 'intern_abgegeben' THEN 'Intern abgegeben'
    WHEN 'extern_abgegeben' THEN 'An Extern abgegeben' WHEN 'abgebrochen' THEN 'Abgebrochen' WHEN 'fehlalarm' THEN 'Fehlalarm' END;
ALTER TABLE einsatz.einsatz DROP COLUMN art, DROP COLUMN abschlussart;

-- Vorschlaege beim Tippen, frei eingegebene Stichwoerter bleiben moeglich
CREATE TABLE einsatz.stichwort (
  id serial PRIMARY KEY,
  name text UNIQUE NOT NULL,
  art_id int REFERENCES einsatz.notfallart ON DELETE SET NULL,
  prio int CHECK (prio BETWEEN 1 AND 3)
);
-- Ereignisse aus dem Konzept Einsatzzentrale, Kapitel 4.1. Die Dringlichkeit legt erst das Alarmierungsdispositiv fest.
INSERT INTO einsatz.stichwort (name, art_id)
  SELECT v.name, a.id FROM (VALUES ('Medizinischer Notfall','Sanität'),('Brand auf dem Lagergelände','Feuerwehr'),
    ('Sicherheitsereignis','Security'),('Ereignis am Wasser',NULL),('Psychosoziale Belastung',NULL)) v(name, art)
  LEFT JOIN einsatz.notfallart a ON a.name = v.art;

-- Zweites Logo fuer die dunkle Ansicht
ALTER TABLE einsatz.logo ADD COLUMN variante text NOT NULL DEFAULT 'hell' CHECK (variante IN ('hell','dunkel'));
ALTER TABLE einsatz.logo DROP COLUMN id;
ALTER TABLE einsatz.logo ALTER COLUMN variante DROP DEFAULT, ADD PRIMARY KEY (variante);

GRANT SELECT ON einsatz.notfallart, einsatz.abschlussart, einsatz.stichwort TO els_ez;
GRANT SELECT, INSERT, UPDATE, DELETE ON einsatz.notfallart, einsatz.abschlussart, einsatz.stichwort TO els_admin;
GRANT USAGE ON SEQUENCE einsatz.notfallart_id_seq, einsatz.abschlussart_id_seq, einsatz.stichwort_id_seq TO els_admin;
