-- Plaetze mancher Raumtypen (Isolation) sind keine freien Plaetze fuer alle und zaehlen nicht zur Auslastung.
ALTER TABLE medizin.raumtyp ADD COLUMN zaehlt boolean NOT NULL DEFAULT true;
UPDATE medizin.raumtyp SET zaehlt = false WHERE name ILIKE 'isolation%';

-- wie in 009, «plaetze» und «frei» ohne diese Raumtypen. Patienten zaehlen immer.
CREATE OR REPLACE FUNCTION core.notfallzentrum_zahlen(von timestamptz, bis timestamptz) RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT json_build_object(
    'patienten', (SELECT count(DISTINCT patient_id) FROM medizin.aufnahme WHERE zeit >= $1 AND zeit < $2),
    'unterwegs', (SELECT count(*) FROM core.anmeldung a WHERE a.storniert IS NULL AND NOT EXISTS (SELECT 1 FROM medizin.aufnahme x WHERE x.anmeldung_id = a.id)),
    'wartend', (SELECT count(*) FROM medizin.patient WHERE geschlossen IS NULL AND raum_id IS NULL),
    'behandlung', (SELECT count(*) FROM medizin.patient WHERE raum_id IS NOT NULL),
    'plaetze', (SELECT coalesce(sum(r.plaetze), 0) FROM medizin.raum r JOIN medizin.raumtyp t ON t.id = r.typ_id WHERE t.zaehlt),
    'frei', (SELECT coalesce(sum(greatest(0, r.plaetze - (SELECT count(*) FROM medizin.patient p WHERE p.raum_id = r.id))), 0)
      FROM medizin.raum r JOIN medizin.raumstatus s ON s.id = r.status_id JOIN medizin.raumtyp t ON t.id = r.typ_id WHERE s.kategorie = 'frei' AND t.zaehlt),
    'gelb', (SELECT auslastung_gelb FROM medizin.raumeinstellung),
    'rot', (SELECT auslastung_rot FROM medizin.raumeinstellung))
$$;
