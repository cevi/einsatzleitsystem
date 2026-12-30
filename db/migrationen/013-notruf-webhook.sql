-- Notrufe aus conveniat: Alarmzeit, Hof und Antworten auf die Notfallfragen. `eingang` bleibt der Zeitpunkt des Empfangs.
ALTER TABLE einsatz.notruf
  ADD COLUMN ausgeloest timestamptz,
  ADD COLUMN hof text,
  ADD COLUMN antworten jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(antworten) = 'array');

-- Letztes Lebenszeichen von conveniat, hoechstens eine Zeile. Ohne Zeile war conveniat noch nie verbunden.
CREATE TABLE einsatz.verbindung (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  zuletzt timestamptz NOT NULL
);
GRANT SELECT, INSERT, UPDATE ON einsatz.verbindung TO els_ez;
GRANT SELECT ON einsatz.verbindung TO els_leitung;
