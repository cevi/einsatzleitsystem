-- ---------- Waehlbare Messstation ----------
-- Alle Stationen von MeteoSchweiz mit Wind. scripts/wind.mjs fuehrt die Liste nach, Ulrichen (conveniat27) ist die Vorgabe.
CREATE TABLE einsatz.messstation (
  kuerzel text PRIMARY KEY,
  name text NOT NULL,
  kanton text NOT NULL,
  hoehe int NOT NULL,                           -- m ue. M.
  lage text NOT NULL,                           -- zum Beispiel «Ebene» oder «Gipfellage»
  ost int NOT NULL, nord int NOT NULL,          -- LV95
  punkt int                                     -- Nummer in der Lokalprognose, leer = keine Prognose
);
INSERT INTO einsatz.messstation VALUES ('ULR', 'Ulrichen', 'VS', 1346, 'Ebene', 2666748, 1150767, 45);
GRANT SELECT, INSERT, UPDATE, DELETE ON einsatz.messstation TO els_ez;
GRANT SELECT ON einsatz.messstation TO els_leitung, els_admin;

ALTER TABLE einsatz.einstellung ADD COLUMN messstation text NOT NULL DEFAULT 'ULR' REFERENCES einsatz.messstation;

-- Werte bleiben je Station getrennt: nach einem Wechsel gilt nichts von der alten
ALTER TABLE einsatz.wind ADD COLUMN station text NOT NULL DEFAULT 'ULR';
ALTER TABLE einsatz.wind ALTER COLUMN station DROP DEFAULT, DROP CONSTRAINT wind_pkey, ADD PRIMARY KEY (station, zeit);
ALTER TABLE einsatz.windstand ADD COLUMN station text; -- zu welcher Station Stand und Prognose gehoeren
UPDATE einsatz.windstand SET station = 'ULR';
