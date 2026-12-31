-- Notrufe, die zu einem laufenden Einsatz dazukamen. NULL = noch offen oder der Notruf, mit dem der Einsatz eroeffnet wurde.
-- Nur solche Zuordnungen lassen sich rueckgaengig machen.
ALTER TABLE einsatz.notruf ADD COLUMN zugeordnet timestamptz;
