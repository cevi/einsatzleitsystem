-- ---------- Eckdaten pro Besuch ----------
-- Beim Wiederoeffnen eines Falls gehen Sichtung und Entlassung am Patienten verloren. Der Rapport frueherer Tage darf sich dadurch nicht aendern.
ALTER TABLE medizin.aufnahme
  ADD COLUMN weitere boolean NOT NULL DEFAULT false,      -- Anmeldung der EZ zu jemandem, der schon da ist: keine neue Ankunft
  ADD COLUMN gesichtet timestamptz,                       -- erste Sichtung
  ADD COLUMN sichtung int REFERENCES medizin.sichtungsstufe, -- Stand bei Beginn der Behandlung, daran misst sich die Wartezeit
  ADD COLUMN belegt tstzmultirange NOT NULL DEFAULT '{}', -- wann ein Behandlungsplatz belegt war, ohne Ende = jetzt noch
  ADD COLUMN behandelt timestamptz GENERATED ALWAYS AS (lower(belegt)) STORED, -- erster Behandlungsplatz, leer = noch keiner
  ADD COLUMN beendet timestamptz,
  ADD COLUMN entlassungsgrund_id int REFERENCES medizin.entlassungsgrund,
  ADD CONSTRAINT grund_nur_beendet CHECK (entlassungsgrund_id IS NULL OR beendet IS NOT NULL);
GRANT UPDATE (gesichtet, sichtung, belegt, beendet, entlassungsgrund_id) ON medizin.aufnahme TO els_nfz;
CREATE INDEX aufnahme_patient ON medizin.aufnahme (patient_id, id);
CREATE INDEX aufnahme_zeit ON medizin.aufnahme (zeit);

-- Bisherige Besuche aus dem Protokoll. Aufnahme und Protokolleintrag derselben Transaktion tragen dieselbe Zeit.
UPDATE medizin.aufnahme a SET weitere = true WHERE EXISTS (SELECT 1 FROM medizin.protokoll l
  WHERE l.patient_id = a.patient_id AND l.zeit = a.zeit AND l.art = 'system' AND l.text = 'Anmeldung der EZ diesem Fall zugeordnet');
WITH b AS (
  SELECT id, patient_id, zeit AS von, lead(zeit, 1, 'infinity') OVER w AS bis, lead(id) OVER w IS NULL AS letzter
  FROM medizin.aufnahme WHERE NOT weitere WINDOW w AS (PARTITION BY patient_id ORDER BY id)
), r AS (
  SELECT b.*, p.sichtung AS p_sichtung, p.entlassungsgrund_id AS p_grund,
    (SELECT min(l.zeit) FROM medizin.protokoll l WHERE l.patient_id = b.patient_id AND l.zeit >= von AND l.zeit < bis AND l.art = 'system' AND l.text LIKE 'Wartezimmer → %') AS behandelt,
    CASE WHEN letzter THEN p.geschlossen ELSE coalesce((SELECT max(l.zeit) FROM medizin.protokoll l WHERE l.patient_id = b.patient_id AND l.zeit >= von AND l.zeit < bis AND l.art = 'uebergabe'
      AND l.text NOT LIKE 'Übergabeprotokoll erstellt%' AND l.text NOT LIKE 'Grund korrigiert: %'), bis) END AS beendet
  FROM b JOIN medizin.patient p ON p.id = b.patient_id
), e AS (
  SELECT r.*,
    (SELECT min(l.zeit) FROM medizin.protokoll l WHERE l.patient_id = r.patient_id AND l.zeit >= von AND l.zeit < bis AND l.art = 'system' AND l.text ~ '^Sichtung: .* → [1-5] ') AS gesichtet,
    -- die letzte Stufe vor der Behandlung, sonst die erste danach
    (SELECT substring(l.text FROM '^Sichtung: .* → ([1-5]) ')::int FROM medizin.protokoll l
      WHERE l.patient_id = r.patient_id AND l.zeit >= von AND l.zeit < bis AND l.art = 'system' AND l.text ~ '^Sichtung: .* → [1-5] '
      ORDER BY coalesce(l.zeit <= r.behandelt, true) DESC, CASE WHEN l.zeit > r.behandelt THEN -l.id ELSE l.id END DESC LIMIT 1) AS stufe,
    -- vom Wartezimmer auf einen Platz, bis zurueck ins Wartezimmer oder zur Entlassung
    (SELECT range_agg(tstzrange(l.zeit, coalesce((SELECT min(z.zeit) FROM medizin.protokoll z WHERE z.patient_id = r.patient_id AND z.zeit > l.zeit AND z.zeit < bis
        AND z.art = 'system' AND z.text LIKE '% → Wartezimmer' AND z.text NOT LIKE 'Grund: %' AND z.text NOT LIKE 'Allergien: %'), r.beendet)))
      FROM medizin.protokoll l WHERE l.patient_id = r.patient_id AND l.zeit >= von AND l.zeit < bis AND l.art = 'system' AND l.text LIKE 'Wartezimmer → %') AS belegt,
    (SELECT g.id FROM medizin.protokoll l JOIN medizin.entlassungsgrund g ON l.text = g.name OR starts_with(l.text, g.name || ': ')
        OR (l.text LIKE 'Grund korrigiert: %' AND position(' → ' || g.name || ' (' IN l.text) > 0)
      WHERE l.patient_id = r.patient_id AND l.zeit >= von AND l.zeit < bis AND l.art = 'uebergabe' ORDER BY l.id DESC, length(g.name) DESC LIMIT 1) AS grund
  FROM r
)
UPDATE medizin.aufnahme a SET belegt = coalesce(e.belegt, '{}'), gesichtet = e.gesichtet, sichtung = coalesce(e.stufe, CASE WHEN letzter THEN e.p_sichtung END),
    beendet = e.beendet, entlassungsgrund_id = CASE WHEN letzter THEN e.p_grund ELSE e.grund END
  FROM e WHERE e.id = a.id;

-- ---------- Zeitraum der Veranstaltung ----------
-- Ganze Tage in Schweizer Zeit. Fuer die Gesamtstatistik, leer = noch nicht festgelegt.
ALTER TABLE einsatz.einstellung ADD COLUMN beginn date, ADD COLUMN ende date,
  ADD CONSTRAINT zeitraum CHECK ((beginn IS NULL) = (ende IS NULL) AND ende >= beginn AND ende - beginn < 60);
GRANT SELECT ON einsatz.einstellung TO els_leitung;

-- ---------- Tagesrapport und Gesamtstatistik ----------
-- Einsatzzentrale und Leitung duerfen keine Patienten lesen. Sie erhalten nur Anzahlen und Zeiten, ohne Namen, Gruende des Besuchs und Diagnosen.
-- `verlauf_ab`: erster Tag der Zahlen pro Tag, der letzte ist der Tag vor `bis`.
CREATE FUNCTION core.notfallzentrum_bericht(von timestamptz, bis timestamptz, verlauf_ab date) RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH a AS (
    -- wer mit demselben Armband einen zweiten Fall hat, ist eine Person
    SELECT x.*, coalesce(p.uid, p.id::text) AS person, (x.zeit AT TIME ZONE 'Europe/Zurich') AS ortszeit
    FROM medizin.aufnahme x JOIN medizin.patient p ON p.id = x.patient_id WHERE NOT x.weitere
  ), b AS (
    SELECT a.*, extract(epoch FROM a.behandelt - a.zeit) AS gewartet, extract(epoch FROM coalesce(a.behandelt, a.beendet, now()) - a.zeit) AS bisher,
      (SELECT array_agg(n.einsatz_nr) FROM medizin.aufnahme x JOIN core.anmeldung n ON n.id = x.anmeldung_id
        WHERE x.patient_id = a.patient_id AND x.id >= a.id AND x.id < coalesce((SELECT min(y.id) FROM medizin.aufnahme y WHERE y.patient_id = a.patient_id AND y.id > a.id AND NOT y.weitere), 2147483647)) AS einsaetze
    FROM a WHERE a.zeit >= $1 AND a.zeit < $2
  ), weg AS (SELECT * FROM a WHERE beendet >= $1 AND beendet < $2),
  da AS (SELECT * FROM a WHERE zeit < $2 AND (beendet IS NULL OR beendet >= $2)),
  -- jede Belegung zaehlt ab Beginn eins dazu und am Ende eins weg, der hoechste Zwischenstand ist die Spitze
  platz AS (SELECT greatest(lower(z), $1) AS ab, upper(z) AS frei FROM a, unnest(a.belegt) z WHERE z && tstzrange($1, $2)),
  schritt AS (SELECT ab AS t, 1 AS n FROM platz UNION ALL SELECT frei, -1 FROM platz WHERE frei < $2),
  stand AS (SELECT t, sum(n) OVER (ORDER BY t, n) AS anzahl FROM schritt)
  SELECT json_build_object(
    'patienten', (SELECT count(DISTINCT person) FROM b),
    'besuche', (SELECT count(*) FROM b),
    'aus_einsaetzen', (SELECT count(DISTINCT person) FROM b WHERE einsaetze IS NOT NULL),
    'einsaetze', (SELECT count(DISTINCT nr) FROM b, unnest(b.einsaetze) nr),
    'bis_sichtung', (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM gesichtet - zeit)) FROM b),
    'wartezeit', (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY gewartet) FROM b),
    'laengste', (SELECT max(gewartet) FROM b),
    -- im Ziel bis zum Ende der letzten Minute. Wer noch wartet, zaehlt erst, wenn das Ziel verpasst ist
    'stufen', (SELECT coalesce(json_agg(x ORDER BY x.id NULLS LAST), '[]') FROM (
      SELECT s.id, s.name, s.farbe, s.wartezeit, s.reevaluation, count(b.id) AS anzahl, percentile_cont(0.5) WITHIN GROUP (ORDER BY b.gewartet) AS median, max(b.gewartet) AS laengste,
        count(*) FILTER (WHERE b.gewartet < (s.wartezeit + 1) * 60) AS im_ziel,
        count(*) FILTER (WHERE b.behandelt IS NOT NULL OR b.bisher >= (s.wartezeit + 1) * 60) AS gemessen
      FROM medizin.sichtungsstufe s FULL JOIN b ON b.sichtung = s.id GROUP BY s.id) x),
    'spitze', (SELECT json_build_object('anzahl', anzahl, 'zeit', t) FROM stand ORDER BY anzahl DESC, t LIMIT 1),
    'aufenthalt', (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM beendet - zeit)) FROM weg),
    'entlassen', (SELECT count(*) FROM weg),
    'ohne_behandlung', (SELECT count(*) FROM weg WHERE behandelt IS NULL),
    'gruende', (SELECT coalesce(json_agg(x ORDER BY x.anzahl DESC, x.name), '[]') FROM (
      SELECT coalesce(g.name, 'Ohne Angabe') AS name, g.icon, count(*) AS anzahl FROM weg LEFT JOIN medizin.entlassungsgrund g ON g.id = weg.entlassungsgrund_id GROUP BY g.id) x),
    'noch_da', (SELECT count(*) FROM da),
    'ohne_platz', (SELECT count(*) FROM da WHERE behandelt IS NULL OR behandelt >= $2),
    'stunden', (SELECT json_agg(n ORDER BY h) FROM (SELECT h, count(b.id) AS n FROM generate_series(0, 23) h LEFT JOIN b ON extract(hour FROM b.ortszeit) = h GROUP BY h) x),
    'verlauf', (SELECT json_agg(json_build_object('tag', tag, 'anzahl', n) ORDER BY tag) FROM (
      SELECT t::date AS tag, count(DISTINCT a.person) AS n FROM generate_series($3::timestamp, ($2 AT TIME ZONE 'Europe/Zurich') - interval '1 day', interval '1 day') t
        LEFT JOIN a ON a.ortszeit >= t AND a.ortszeit < t + interval '1 day' GROUP BY t) x))
$$;
REVOKE ALL ON FUNCTION core.notfallzentrum_bericht(timestamptz, timestamptz, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.notfallzentrum_bericht(timestamptz, timestamptz, date) TO els_ez, els_leitung;
