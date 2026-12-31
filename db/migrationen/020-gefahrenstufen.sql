-- Gefahrenstufen von MeteoSchweiz statt der vier Warnstufen aus dem Konzept: fuenf Stufen, jede gilt ab ihrem Wert.
-- Startwerte sind die Windspitzen fuer tiefe und mittlere Lagen, in den Alpen bis 1600 m ue. M. Ulrichen liegt auf 1346 m.
ALTER TABLE einsatz.einstellung DROP CONSTRAINT windstufen;
ALTER TABLE einsatz.einstellung RENAME COLUMN wind_bis1 TO wind_ab2;
ALTER TABLE einsatz.einstellung RENAME COLUMN wind_bis2 TO wind_ab3;
ALTER TABLE einsatz.einstellung RENAME COLUMN wind_bis3 TO wind_ab4;
ALTER TABLE einsatz.einstellung ADD COLUMN wind_ab5 int NOT NULL DEFAULT 140,
  ALTER COLUMN wind_ab2 SET DEFAULT 70, ALTER COLUMN wind_ab3 SET DEFAULT 90, ALTER COLUMN wind_ab4 SET DEFAULT 110;
UPDATE einsatz.einstellung SET wind_ab2 = DEFAULT, wind_ab3 = DEFAULT, wind_ab4 = DEFAULT, wind_ab5 = DEFAULT;
ALTER TABLE einsatz.einstellung ADD CONSTRAINT windstufen CHECK (wind_ab2 >= 1 AND wind_ab2 < wind_ab3 AND wind_ab3 < wind_ab4 AND wind_ab4 < wind_ab5 AND wind_ab5 <= 250);
