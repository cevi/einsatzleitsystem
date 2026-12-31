import { tx } from './db.js';
import { Fehler } from './fehler.js';
import { GRENZEN } from './wetter.js';

// Ein Tag dauert von Mitternacht bis Mitternacht Schweizer Zeit, egal in welcher Zeitzone der Server laeuft
const ZONE = "'Europe/Zurich'";

/** Ein Tag, ohne `tag` heute. Der Verlauf umfasst die 14 Tage bis dahin. */
async function zeitraumTag(q, tag) {
  if (tag && !/^\d{4}-\d{2}-\d{2}$/.test(tag)) throw new Fehler(400, 'Ungültiges Datum');
  const [z] = await q(`SELECT t::text AS tag, heute::text AS heute, now() AS jetzt, t::timestamp AT TIME ZONE ${ZONE} AS von, (t + 1)::timestamp AT TIME ZONE ${ZONE} AS bis
    FROM (SELECT coalesce($1::date, (now() AT TIME ZONE ${ZONE})::date) AS t, (now() AT TIME ZONE ${ZONE})::date AS heute) x`, [tag || null]);
  return { ...z, erster: new Date(Date.parse(`${z.tag}T00:00:00Z`) - 13 * 86_400_000).toISOString().slice(0, 10), letzter: z.tag };
}
/** Die ganze Veranstaltung, Beginn und Ende stehen in der Administration. Bei Testdaten deren zwei Wochen. */
const zeitraumGesamt = async (q) => (await q(`SELECT beginn::text AS erster, ende::text AS letzter, heute::text AS heute, now() AS jetzt, (ende - beginn + 1) AS tage, (least(ende, heute) - beginn + 1) AS bisher,
    beginn::timestamp AT TIME ZONE ${ZONE} AS von, (ende + 1)::timestamp AT TIME ZONE ${ZONE} AS bis
  FROM (SELECT coalesce(t.erster, e.beginn) AS beginn, coalesce(t.letzter, e.ende) AS ende FROM einsatz.einstellung e LEFT JOIN core.testdaten t ON true) e, (SELECT (now() AT TIME ZONE ${ZONE})::date AS heute) x`))[0];

/**
 * Zahlen fuer Wallboard (`tag`), Tagesrapport (`rapport`) und Gesamtstatistik (`gesamt`).
 * Das Wallboard erhaelt weder Sichtung noch Entlassungen. Vor dem Beginn der Veranstaltung gibt es nur den Zeitraum.
 */
export const statistik = (rolle, { tag, rapport = false, gesamt = false }) => tx(rolle, async (q) => {
  const z = gesamt ? await zeitraumGesamt(q) : await zeitraumTag(q, tag);
  if (gesamt && !(z.bisher > 0)) return z;
  const spanne = [z.von, z.bis];
  const [zahlen] = await q(`SELECT
      count(*) FILTER (WHERE eroeffnet >= $1 AND eroeffnet < $2)::int AS eroeffnet,
      -- heute nur bis zur gleichen Uhrzeit, sonst saehe jeder Morgen ruhig aus
      count(*) FILTER (WHERE eroeffnet >= $1 - interval '1 day' AND eroeffnet < least($2, now()) - interval '1 day')::int AS vortag,
      count(*) FILTER (WHERE geschlossen >= $1 AND geschlossen < $2)::int AS abgeschlossen,
      count(*) FILTER (WHERE eroeffnet < $2 AND (geschlossen IS NULL OR geschlossen >= $2))::int AS offen,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM geschlossen - eroeffnet)) FILTER (WHERE geschlossen >= $1 AND geschlossen < $2) AS dauer
    FROM einsatz.einsatz`, spanne);
  const [{ bis_disposition }] = await q(`SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM erste - eroeffnet)) AS bis_disposition
    FROM (SELECT e.eroeffnet, min(d.von) AS erste FROM einsatz.einsatz e JOIN einsatz.disposition d ON d.einsatz_id = e.id
      WHERE e.eroeffnet >= $1 AND e.eroeffnet < $2 GROUP BY e.id) x`, spanne);
  const [notrufe] = await q(`SELECT count(*) FILTER (WHERE eingang >= $1 AND eingang < $2)::int AS eingegangen, count(*) FILTER (WHERE einsatz_id IS NULL)::int AS offen
    FROM einsatz.notruf`, spanne);
  return {
    ...z, zahlen: { ...zahlen, bis_disposition }, notrufe,
    // Ein Einsatz mit mehreren Typen zaehlt bei jedem davon
    typen: await q(`WITH d AS (SELECT typ_id, typ_name, einsatz_id FROM einsatz.disposition WHERE von >= $1 AND von < $2)
      SELECT t.name, t.icon, (SELECT count(DISTINCT einsatz_id)::int FROM d WHERE typ_id = t.id) AS einsaetze,
        count(u.id)::int AS einheiten, count(u.id) FILTER (WHERE s.kategorie = 'bereit')::int AS bereit, count(u.id) FILTER (WHERE s.kategorie = 'im_einsatz')::int AS im_einsatz
      FROM einsatz.einheitstyp t LEFT JOIN einsatz.einheit u ON u.typ_id = t.id AND u.geloescht IS NULL LEFT JOIN einsatz.status s ON s.id = u.status_id GROUP BY t.id
      UNION ALL SELECT typ_name, NULL, count(DISTINCT einsatz_id)::int, 0, 0, 0 FROM d WHERE typ_id IS NULL GROUP BY typ_name ORDER BY 1`, spanne),
    arten: await q(`SELECT coalesce(a.name, 'Ohne Art') AS name, a.icon, a.farbe, count(*)::int AS anzahl FROM einsatz.einsatz e LEFT JOIN einsatz.notfallart a ON a.id = e.art_id
      WHERE e.eroeffnet >= $1 AND e.eroeffnet < $2 GROUP BY a.id ORDER BY 4 DESC, 1`, spanne),
    prios: await q('SELECT prio, count(*)::int AS anzahl FROM einsatz.einsatz WHERE eroeffnet >= $1 AND eroeffnet < $2 GROUP BY prio ORDER BY prio', spanne),
    abschluesse: await q(`SELECT a.name, count(*)::int AS anzahl FROM einsatz.einsatz e JOIN einsatz.abschlussart a ON a.id = e.abschlussart_id
      WHERE e.geschlossen >= $1 AND e.geschlossen < $2 GROUP BY a.id ORDER BY 2 DESC, 1`, spanne),
    stichwoerter: await q(`SELECT min(stichwort) AS name, count(*)::int AS anzahl FROM einsatz.einsatz WHERE eroeffnet >= $1 AND eroeffnet < $2
      GROUP BY lower(trim(stichwort)) ORDER BY 2 DESC, 1 LIMIT 5`, spanne),
    stunden: (await q(`SELECT count(e.id)::int AS anzahl FROM generate_series(0, 23) h LEFT JOIN einsatz.einsatz e
      ON e.eroeffnet >= $1 AND e.eroeffnet < $2 AND extract(hour FROM e.eroeffnet AT TIME ZONE ${ZONE}) = h GROUP BY h ORDER BY h`, spanne)).map((s) => s.anzahl),
    verlauf: await q(`SELECT t::date::text AS tag, count(e.id)::int AS anzahl FROM generate_series($1::date, $2::date, interval '1 day') t
      LEFT JOIN einsatz.einsatz e ON (e.eroeffnet AT TIME ZONE ${ZONE})::date = t::date GROUP BY t ORDER BY t`, [z.erster, z.letzter]),
    einheiten: await q(`SELECT u.name, max(d.typ_name) AS typ, count(DISTINCT d.einsatz_id)::int AS einsaetze,
        sum(extract(epoch FROM least(coalesce(d.bis, now()), $2) - greatest(d.von, $1)))::int AS sekunden
      FROM einsatz.disposition d JOIN einsatz.einheit u ON u.id = d.einheit_id WHERE d.von < $2 AND (d.bis IS NULL OR d.bis > $1) GROUP BY u.id ORDER BY 3 DESC, 4 DESC`, spanne),
    // auch Einsaetze vom Vortag, die in diesen Tag hinein liefen. Ueber die ganze Veranstaltung waeren es zu viele
    einsaetze: gesamt ? [] : await q(`SELECT e.id, e.stichwort, e.prio, e.ort, e.eroeffnet, e.geschlossen, a.name AS art, a.icon, a.farbe, z.name AS abschluss,
        (SELECT string_agg(DISTINCT u.name, ', ') FROM einsatz.disposition d JOIN einsatz.einheit u ON u.id = d.einheit_id WHERE d.einsatz_id = e.id) AS einheiten
      FROM einsatz.einsatz e LEFT JOIN einsatz.notfallart a ON a.id = e.art_id LEFT JOIN einsatz.abschlussart z ON z.id = e.abschlussart_id
      WHERE e.eroeffnet < $2 AND (e.eroeffnet >= $1 OR e.geschlossen IS NULL OR e.geschlossen >= $1) ORDER BY e.eroeffnet, e.id`, spanne),
    notfallzentrum: (await q('SELECT core.notfallzentrum_zahlen($1, $2) AS n', spanne))[0].n,
    ...((rapport || gesamt) && { nfz: (await q('SELECT core.notfallzentrum_bericht($1, $2, $3) AS n', [...spanne, z.erster]))[0].n,
      // die Zeit eines Messwerts ist sein Ende: der von Mitternacht gehoert zum Tag davor
      wind: { ...(await q(`SELECT ${GRENZEN} AS grenzen, name AS station FROM einsatz.einstellung JOIN einsatz.messstation ON kuerzel = messstation`))[0], boe: (await q('SELECT zeit, boe FROM einsatz.wind WHERE station = (SELECT messstation FROM einsatz.einstellung) AND zeit > $1 AND zeit <= $2 AND boe IS NOT NULL ORDER BY boe DESC, zeit LIMIT 1', spanne))[0] ?? null } }),
  };
});
