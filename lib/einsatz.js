import { tx } from './db.js';
import { Fehler, pflicht, zahl } from './fehler.js';
import { liesFormular } from './formular.js';
import { einsatzId as nr } from './konstanten.js';
import { antworttext, ergaenze, liesNotruf, notruftext } from './notruf.js';

const journal = (q, einsatzId, autor, text, automatisch = true) =>
  q('INSERT INTO einsatz.journal (einsatz_id, autor, automatisch, text) VALUES ($1,$2,$3,$4)', [einsatzId, autor, automatisch, text]);

/** Sperrt den Einsatz bis zum Ende der Transaktion und lehnt Aenderungen an geschlossenen ab. */
async function offenerEinsatz(q, id) {
  const [e] = await q('SELECT * FROM einsatz.einsatz WHERE id=$1 FOR UPDATE', [zahl(id)]);
  if (!e) throw new Fehler(404, 'Einsatz unbekannt');
  if (e.geschlossen) throw new Fehler(409, 'Einsatz ist abgeschlossen');
  return e;
}

async function disponiere(q, user, einsatzId, einheitId) {
  const [u] = await q(`UPDATE einsatz.einheit SET status_id = (SELECT status_disposition FROM einsatz.einstellung)
    WHERE id=$1 AND geloescht IS NULL AND status_id IN (SELECT id FROM einsatz.status WHERE kategorie='bereit') RETURNING name`, [zahl(einheitId)]);
  if (!u) {
    const [e] = await q('SELECT name FROM einsatz.einheit WHERE id=$1', [einheitId]);
    throw new Fehler(409, `${e?.name ?? 'Einheit'} ist nicht einsatzbereit`);
  }
  await q(`INSERT INTO einsatz.disposition (einsatz_id, einheit_id, typ_id, typ_name)
    SELECT $1::int, e.id, t.id, t.name FROM einsatz.einheit e JOIN einsatz.einheitstyp t ON t.id = e.typ_id WHERE e.id = $2`, [einsatzId, einheitId]);
  await journal(q, einsatzId, user, `${u.name} disponiert`);
}

/** Fuer EZ und Leitung gleich, gelesen wird mit den Datenbankrechten der eigenen Rolle. */
export const lage = (rolle) => tx(rolle, async (q) => ({
  rolle,
  notrufe: await q('SELECT * FROM einsatz.notruf WHERE einsatz_id IS NULL ORDER BY COALESCE(ausgeloest, eingang), id'),
  verbindung: (await q("SELECT zuletzt, zuletzt < now() - interval '5 minutes' AS unterbrochen FROM einsatz.verbindung"))[0] ?? null,
  weitereNotrufe: await q('SELECT * FROM einsatz.notruf WHERE zugeordnet IS NOT NULL ORDER BY zugeordnet, id'),
  // laufende nach Prioritaet, abgeschlossene nur nach Zeit
  einsaetze: await q('SELECT * FROM einsatz.einsatz ORDER BY geschlossen IS NOT NULL, CASE WHEN geschlossen IS NULL THEN prio END, eroeffnet DESC'),
  einheiten: await q(`SELECT e.id, e.name, e.status_id, t.name AS typ, t.icon, s.kategorie, s.farbe, d.einsatz_id
    FROM einsatz.einheit e JOIN einsatz.einheitstyp t ON t.id = e.typ_id JOIN einsatz.status s ON s.id = e.status_id
    LEFT JOIN einsatz.disposition d ON d.einheit_id = e.id AND d.bis IS NULL
    WHERE e.geloescht IS NULL ORDER BY t.name, e.name`),
  status: await q('SELECT * FROM einsatz.status ORDER BY position, id'),
  formular: await q('SELECT * FROM einsatz.formularfeld WHERE aktiv ORDER BY position, id'),
  arten: await q('SELECT * FROM einsatz.notfallart ORDER BY position, id'),
  abschlussarten: await q('SELECT * FROM einsatz.abschlussart ORDER BY position, id'),
  stichwoerter: await q('SELECT * FROM einsatz.stichwort ORDER BY name'),
}));

/**
 * Eine Seite des Journals, neuste zuerst. `bis` haelt die Seiten fest, waehrend neue Eintraege dazukommen:
 * sonst rutschte beim Blaettern jede Zeile weiter. `neue` zaehlt, was seither dazukam.
 */
export const journalSeite = (rolle, p) => tx(rolle, async (q) => {
  const optional = (name) => (p.get(name) ? zahl(p.get(name)) : null);
  const anzahl = Math.min(optional('anzahl') ?? 20, 100), seite = optional('seite') ?? 1, bis = optional('bis');
  const wo = '($1::int IS NULL OR einsatz_id = $1) AND ($2::boolean OR NOT administration)';
  const filter = [optional('einsatz'), p.get('admin') === '1'];
  const [z] = await q(`SELECT count(*) FILTER (WHERE $3::int IS NULL OR id <= $3)::int AS total, count(*) FILTER (WHERE id > $3)::int AS neue, max(id) AS letzter
    FROM einsatz.journal WHERE ${wo}`, [...filter, bis]);
  return { ...z, eintraege: await q(`SELECT * FROM einsatz.journal WHERE ${wo} AND ($3::int IS NULL OR id <= $3) ORDER BY id DESC LIMIT $4 OFFSET $5`,
    [...filter, bis, anzahl, (seite - 1) * anzahl]) };
});

export const aktionen = {
  einsatzNeu: (user, b) => tx('ez', async (q) => {
    let notruf;
    if (b.notrufId) {
      [notruf] = await q('SELECT * FROM einsatz.notruf WHERE id=$1 FOR UPDATE', [zahl(b.notrufId)]);
      if (!notruf || notruf.einsatz_id) throw new Fehler(409, 'Notruf ist schon zugeordnet');
    }
    const f = liesFormular(await q('SELECT * FROM einsatz.formularfeld WHERE aktiv ORDER BY position, id'),
      await q('SELECT * FROM einsatz.notfallart'), b.felder ?? {});
    const [e] = await q(
      'INSERT INTO einsatz.einsatz (stichwort, art_id, prio, ort, angaben, lat, lng) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
      [f.stichwort, f.art, f.prio, f.ort, JSON.stringify(f.angaben), notruf?.lat ?? null, notruf?.lng ?? null]);
    await journal(q, e.id, user, `Einsatz ${nr(e.id)} eröffnet. ${f.text}`);
    if (notruf) {
      await q('UPDATE einsatz.notruf SET einsatz_id=$1 WHERE id=$2', [e.id, notruf.id]);
      await journal(q, e.id, user, `Notruf von ${notruf.name} übernommen (${notruf.fallnummer ?? notruf.external_id})${antworttext(notruf)}`);
    }
    // feste Reihenfolge, damit sich gleichzeitige Dispositionen nicht gegenseitig sperren
    const einheiten = [...new Set((b.einheiten ?? []).map(zahl))].sort((x, y) => x - y);
    for (const id of einheiten) await disponiere(q, user, e.id, id);
    return { id: e.id };
  }),

  notrufZuordnen: (user, b) => tx('ez', async (q) => {
    // zuerst der Notruf, dann der Einsatz: gleiche Reihenfolge wie beim Empfang, sonst sperren sie sich gegenseitig
    await q('SELECT id FROM einsatz.notruf WHERE id=$1 FOR UPDATE', [zahl(b.notrufId)]);
    await offenerEinsatz(q, b.einsatzId);
    const [n] = await q('UPDATE einsatz.notruf SET einsatz_id=$1, zugeordnet=now() WHERE id=$2 AND einsatz_id IS NULL RETURNING *',
      [b.einsatzId, zahl(b.notrufId)]);
    if (!n) throw new Fehler(409, 'Notruf ist schon zugeordnet');
    await journal(q, b.einsatzId, user, `Weiterer Notruf von ${notruftext(n)}`);
  }),

  /** Rueckgaengig: Der Notruf ist wieder offen und klingelt. Den ersten Notruf eines Einsatzes betrifft das nicht. */
  notrufLoesen: (user, b) => tx('ez', async (q) => {
    const [n] = await q('SELECT * FROM einsatz.notruf WHERE id=$1 AND einsatz_id=$2 AND zugeordnet IS NOT NULL FOR UPDATE', [zahl(b.notrufId), zahl(b.einsatzId)]);
    if (!n) throw new Fehler(409, 'Notruf ist diesem Einsatz nicht mehr zugeordnet');
    await offenerEinsatz(q, b.einsatzId);
    await q('UPDATE einsatz.notruf SET einsatz_id=NULL, zugeordnet=NULL WHERE id=$1', [n.id]);
    await journal(q, b.einsatzId, user, `Zuordnung rückgängig: Notruf von ${n.name} (${n.fallnummer ?? n.external_id}) gehört nicht zu diesem Einsatz`);
  }),

  disponieren: (user, b) => tx('ez', async (q) => {
    await offenerEinsatz(q, b.einsatzId);
    await disponiere(q, user, b.einsatzId, b.einheitId);
  }),

  status: (user, b) => tx('ez', async (q) => {
    const [u] = await q(`SELECT e.id, e.name, s.nummer, s.name AS status FROM einsatz.einheit e
      JOIN einsatz.status s ON s.id = e.status_id WHERE e.id=$1 AND e.geloescht IS NULL FOR UPDATE OF e`, [zahl(b.einheitId)]);
    if (!u) throw new Fehler(404, 'Einheit unbekannt');
    // Zuerst setzen: der Fremdschluessel haelt den Status fest, bevor seine Kategorie gelesen wird
    await q('UPDATE einsatz.einheit SET status_id=$1 WHERE id=$2', [zahl(b.statusId), u.id]);
    const [s] = await q('SELECT * FROM einsatz.status WHERE id=$1', [b.statusId]);
    const [d] = await q('SELECT * FROM einsatz.disposition WHERE einheit_id=$1 AND bis IS NULL', [u.id]);
    if (!d && s.kategorie === 'im_einsatz') throw new Fehler(409, 'Einheit hat keinen Einsatz');
    if (d && s.kategorie !== 'im_einsatz') await q('UPDATE einsatz.disposition SET bis=now() WHERE id=$1', [d.id]);
    // Klartext statt Verweis: spaetere Umbenennungen aendern das Journal nicht
    await journal(q, d?.einsatz_id ?? null, user, `${u.name}: ${u.nummer} ${u.status} → ${s.nummer} ${s.name}`);
  }),

  standort: (user, b) => tx('ez', async (q) => {
    const e = await offenerEinsatz(q, b.einsatzId);
    const { lat, lng } = b;
    if (typeof lat !== 'number' || typeof lng !== 'number' || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Fehler(400, 'Ungültiger Standort');
    await q('UPDATE einsatz.einsatz SET lat=$1, lng=$2 WHERE id=$3', [lat, lng, e.id]);
    await journal(q, e.id, user, `Standort auf der Karte gesetzt: ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
  }),

  journal: (user, b) => tx('ez', async (q) => {
    // Freitext ist auch nach Abschluss moeglich: Nachtraege und Korrekturen
    await journal(q, b.einsatzId ? zahl(b.einsatzId) : null, user, pflicht(b.text), false);
  }),

  // Die Einschaetzung ist eine Gesundheitsangabe: nicht ins Journal, dort steht nur, dass es eine gibt
  patientAnmelden: (user, b) => tx('ez', async (q) => {
    const e = await offenerEinsatz(q, b.einsatzId);
    const einschaetzung = String(b.einschaetzung ?? '').trim();
    if (einschaetzung.length > 5000) throw new Fehler(400, 'Die Einschätzung ist zu lang');
    const [a] = await q('INSERT INTO core.anmeldung (einsatz_nr, stichwort, einschaetzung) VALUES ($1,$2,$3) RETURNING id', [e.id, e.stichwort, einschaetzung]);
    await journal(q, e.id, user, `Patient beim Notfallzentrum angemeldet (Anmeldung ${a.id}${einschaetzung && ', mit Ersteinschätzung'})`);
  }),

  abschliessen: (user, b) => tx('ez', async (q) => {
    const e = await offenerEinsatz(q, b.einsatzId);
    const [art] = await q('SELECT * FROM einsatz.abschlussart WHERE id=$1 AND aktiv', [zahl(b.abschlussartId)]);
    if (!art) throw new Fehler(409, 'Diese Abschlussart gibt es nicht mehr');
    const frei = await q(`UPDATE einsatz.einheit SET status_id = (SELECT status_abschluss FROM einsatz.einstellung) WHERE id IN
      (SELECT einheit_id FROM einsatz.disposition WHERE einsatz_id=$1 AND bis IS NULL) RETURNING name`, [e.id]);
    await q('UPDATE einsatz.disposition SET bis=now() WHERE einsatz_id=$1 AND bis IS NULL', [e.id]);
    for (const u of frei) await journal(q, e.id, user, `${u.name} freigegeben`);
    await q('UPDATE einsatz.einsatz SET geschlossen=now(), abschlussart_id=$1 WHERE id=$2', [art.id, e.id]);
    await journal(q, e.id, user, `Einsatz abgeschlossen: ${art.name}`);
  }),
};

/**
 * Eingang aus conveniat. Dieselbe externalId ergaenzt den bekannten Notruf. Gehoert er schon zu einem Einsatz,
 * kommt das Neue ins Journal, und ein nachgelieferter Standort setzt den Einsatz auf die Karte.
 */
export const notrufEmpfangen = (b) => tx('ez', async (q) => {
  const { n: neu, ignoriert } = liesNotruf(b);
  await q('UPDATE einsatz.verbindung SET zuletzt=now()');
  const bekannt = async () => (await q('SELECT * FROM einsatz.notruf WHERE external_id=$1 FOR UPDATE', [neu.external_id]))[0];
  let alt = await bekannt();
  const [erster] = alt ? [] : await q(`INSERT INTO einsatz.notruf (external_id, fallnummer, name, hof, telefon, text, ausgeloest, lat, lng, genauigkeit_m, antworten)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (external_id) DO NOTHING RETURNING id`,
    [neu.external_id, neu.fallnummer, neu.name ?? 'Name unbekannt', neu.hof, neu.telefon, neu.text, neu.ausgeloest, neu.lat, neu.lng, neu.genauigkeit_m, JSON.stringify(neu.antworten)]);
  if (erster) return { id: erster.id, ignoriert };
  alt ??= await bekannt(); // eine gleichzeitige Meldung war schneller
  const { n, nachtrag } = ergaenze(alt, neu);
  await q('UPDATE einsatz.notruf SET fallnummer=$1, name=$2, hof=$3, telefon=$4, text=$5, ausgeloest=$6, lat=$7, lng=$8, genauigkeit_m=$9, antworten=$10 WHERE id=$11',
    [n.fallnummer, n.name, n.hof, n.telefon, n.text, n.ausgeloest, n.lat, n.lng, n.genauigkeit_m, JSON.stringify(n.antworten), alt.id]);
  if (alt.einsatz_id && nachtrag) {
    // nur der Notruf, mit dem der Einsatz eroeffnet wurde: ein irrtuemlich zugeordneter setzt ihn nicht an den falschen Ort
    if (!alt.zugeordnet) await q('UPDATE einsatz.einsatz SET lat=$1, lng=$2 WHERE id=$3 AND lat IS NULL AND geschlossen IS NULL', [n.lat, n.lng, alt.einsatz_id]);
    await journal(q, alt.einsatz_id, 'conveniat', `Nachtrag zum Notruf von ${n.name}: ${nachtrag}`);
  }
  return { id: alt.id, ignoriert };
});

/** Lebenszeichen von conveniat, auch wenn gerade kein Notruf laeuft. Erst damit beginnt die Ueberwachung der Verbindung. */
export const lebenszeichen = () => tx('ez', async (q) => {
  await q('INSERT INTO einsatz.verbindung (zuletzt) VALUES (now()) ON CONFLICT (id) DO UPDATE SET zuletzt = now()');
  return {};
});
