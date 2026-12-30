-- ---------- Journal ----------
-- Stammdatenaenderungen sind in der Einsatzzentrale nur auf Wunsch sichtbar. Berechnet, damit es auch fuer bestehende Eintraege stimmt;
-- von Hand geschriebener Text (automatisch = false) kann sich nicht als Administration ausgeben.
ALTER TABLE einsatz.journal ADD COLUMN administration boolean NOT NULL
  GENERATED ALWAYS AS (automatisch AND einsatz_id IS NULL AND text LIKE 'Administration: %') STORED;
CREATE INDEX journal_einsatz ON einsatz.journal (einsatz_id, id);

-- ---------- Statistik ----------
-- Der Einheitstyp gehoert zur Disposition: geloeschte Einheiten haben keinen Typ mehr, und ein Wechsel soll frueheres nicht aendern.
ALTER TABLE einsatz.disposition
  ADD COLUMN typ_id int REFERENCES einsatz.einheitstyp ON DELETE SET NULL,
  ADD COLUMN typ_name text NOT NULL DEFAULT 'Unbekannt';
UPDATE einsatz.disposition d SET typ_id = t.id, typ_name = t.name
  FROM einsatz.einheit e JOIN einsatz.einheitstyp t ON t.id = e.typ_id WHERE e.id = d.einheit_id;
CREATE INDEX disposition_von ON einsatz.disposition (von);
CREATE INDEX einsatz_eroeffnet ON einsatz.einsatz (eroeffnet);

-- Einsatzzentrale und Leitung duerfen keine Patienten lesen. Sie erhalten nur Anzahlen, ohne Namen, Diagnosen und Entlassungsgruende.
CREATE FUNCTION core.notfallzentrum_zahlen(von timestamptz, bis timestamptz) RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT json_build_object(
    'patienten', (SELECT count(DISTINCT patient_id) FROM medizin.aufnahme WHERE zeit >= $1 AND zeit < $2),
    'unterwegs', (SELECT count(*) FROM core.anmeldung a WHERE a.storniert IS NULL AND NOT EXISTS (SELECT 1 FROM medizin.aufnahme x WHERE x.anmeldung_id = a.id)),
    'wartend', (SELECT count(*) FROM medizin.patient WHERE geschlossen IS NULL AND raum_id IS NULL),
    'behandlung', (SELECT count(*) FROM medizin.patient WHERE raum_id IS NOT NULL),
    'plaetze', (SELECT coalesce(sum(plaetze), 0) FROM medizin.raum),
    'frei', (SELECT coalesce(sum(greatest(0, r.plaetze - (SELECT count(*) FROM medizin.patient p WHERE p.raum_id = r.id))), 0)
      FROM medizin.raum r JOIN medizin.raumstatus s ON s.id = r.status_id WHERE s.kategorie = 'frei'),
    'gelb', (SELECT auslastung_gelb FROM medizin.raumeinstellung),
    'rot', (SELECT auslastung_rot FROM medizin.raumeinstellung))
$$;
REVOKE ALL ON FUNCTION core.notfallzentrum_zahlen(timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.notfallzentrum_zahlen(timestamptz, timestamptz) TO els_ez, els_leitung;
