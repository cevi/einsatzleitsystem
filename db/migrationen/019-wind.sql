-- ---------- Wind an der Station Ulrichen ----------
-- Offene Daten von MeteoSchweiz. Der Dienst `wind` (scripts/wind.mjs) holt sie, damit nicht jeder Browser selbst fragt und der Verlauf bleibt.
CREATE TABLE einsatz.wind (
  zeit timestamptz PRIMARY KEY,                 -- Ende der 10 Minuten, fuer die der Wert gilt
  mittel real,                                  -- km/h, leer = Sensor lieferte nichts
  boe real,                                     -- staerkste Boe in diesen 10 Minuten, km/h
  richtung int                                  -- Grad, aus der der Wind weht
);
CREATE TABLE einsatz.windstand (                -- genau eine Zeile
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  geprueft timestamptz,                         -- letzte erfolgreiche Abfrage der Messwerte
  fehler text,                                  -- weshalb die letzte Abfrage misslang
  lauf timestamptz,                             -- Rechenlauf der Prognose
  prognose jsonb NOT NULL DEFAULT '[]',         -- je Stunde: zeit (Ende), mittel, boe, hoch, richtung
  prognose_fehler text
);
INSERT INTO einsatz.windstand DEFAULT VALUES;
GRANT SELECT, INSERT, UPDATE ON einsatz.wind TO els_ez;
GRANT SELECT, UPDATE ON einsatz.windstand TO els_ez;
GRANT SELECT ON einsatz.wind, einsatz.windstand TO els_leitung;

-- Warnstufen aus dem Konzept: Stufe 1 bis 3 gelten bis und mit diesem Wert, darueber Stufe 4.
-- Als Vorgabe der Spalten, damit «Saemtliche Daten loeschen» sie von selbst zuruecksetzt.
ALTER TABLE einsatz.einstellung
  ADD COLUMN wind_bis1 int NOT NULL DEFAULT 30, ADD COLUMN wind_bis2 int NOT NULL DEFAULT 60, ADD COLUMN wind_bis3 int NOT NULL DEFAULT 80,
  ADD CONSTRAINT windstufen CHECK (wind_bis1 >= 1 AND wind_bis1 < wind_bis2 AND wind_bis2 < wind_bis3 AND wind_bis3 <= 250);
