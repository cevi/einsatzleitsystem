import { tx } from './db.js';
import { Fehler, pflicht, zahl } from './fehler.js';
import { liesFormular } from './formular.js';
import { einsatzId as nr, notruftext } from './konstanten.js';
import { EREIGNISSE, anruftext, anzeige, einsatzZu, findeAnruf, fuerLage, kennungAus, melde, meldetext, rufnummer } from './telefon.js';

const journal = (q, einsatzId, autor, text, automatisch = true) =>
  q('INSERT INTO einsatz.journal (einsatz_id, autor, automatisch, text) VALUES ($1,$2,$3,$4)', [einsatzId, autor, automatisch, text]);

/** Sperrt den Einsatz bis zum Ende der Transaktion und lehnt Aenderungen an geschlossenen ab. */
async function offenerEinsatz(q, id) {
  const [e] = await q('SELECT * FROM einsatz.einsatz WHERE id=$1 FOR UPDATE', [zahl(id)]);
  if (!e) throw new Fehler(404, 'Einsatz unbekannt');
  if (e.geschlossen) throw new Fehler(409, 'Einsatz ist abgeschlossen');
  return e;
}

/** Anrufe laufen der Reihe nach, sonst entstuenden aus zwei klingelnden Telefonen zwei Anrufe. Immer vor allen anderen Sperren. */
const anrufsperre = (q) => q("SELECT pg_advisory_xact_lock(hashtext('els-anruf'))");
/** Offene Anrufe derselben Nummer. Unterdrueckte Nummern lassen sich nicht vergleichen. */
const offeneAnrufe = (q, nummer, id = null) => q('SELECT * FROM einsatz.anruf WHERE einsatz_id IS NULL AND erledigt IS NULL AND (id=$2 OR (nummer=$1 AND nummer<>\'\')) ORDER BY id', [nummer, id]);
async function anrufeZuordnen(q, user, einsatzId, anrufe, automatisch) {
  for (const a of anrufe) {
    await q('UPDATE einsatz.anruf SET einsatz_id=$1, automatisch=$2 WHERE id=$3', [einsatzId, automatisch, a.id]);
    await journal(q, einsatzId, user, `${anruftext(a, new Date())}${automatisch ? ', gleiche Nummer, automatisch zugeordnet' : ' zugeordnet'}`);
  }
}
async function offenerAnruf(q, id) {
  const [a] = await q('SELECT * FROM einsatz.anruf WHERE id=$1 AND einsatz_id IS NULL AND erledigt IS NULL', [zahl(id)]);
  if (!a) throw new Fehler(409, 'Anruf ist schon erledigt oder zugeordnet');
  return a;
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
  notrufe: await q('SELECT * FROM einsatz.notruf WHERE einsatz_id IS NULL ORDER BY eingang'),
  // Notrufe, mit denen laufende Einsaetze eroeffnet wurden: nur die Nummer, um Anrufe zuzuordnen
  ersteNotrufe: await q('SELECT n.einsatz_id, n.telefon FROM einsatz.notruf n JOIN einsatz.einsatz e ON e.id = n.einsatz_id WHERE n.zugeordnet IS NULL AND e.geschlossen IS NULL ORDER BY n.id'),
  weitereNotrufe: await q('SELECT * FROM einsatz.notruf WHERE zugeordnet IS NOT NULL ORDER BY zugeordnet, id'),
  anrufe: (await q('SELECT * FROM einsatz.anruf WHERE einsatz_id IS NOT NULL OR erledigt IS NULL ORDER BY id DESC')).map((a) => fuerLage(a, new Date())),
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
    await anrufsperre(q);
    const anruf = b.anrufId && await offenerAnruf(q, b.anrufId);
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
      await journal(q, e.id, user, `Notruf von ${notruf.name} übernommen (${notruf.fallnummer ?? notruf.external_id})`);
      await anrufeZuordnen(q, user, e.id, await offeneAnrufe(q, rufnummer(notruf.telefon)), true);
    }
    if (anruf) await anrufeZuordnen(q, user, e.id, await offeneAnrufe(q, anruf.nummer, anruf.id), false);
    // feste Reihenfolge, damit sich gleichzeitige Dispositionen nicht gegenseitig sperren
    const einheiten = [...new Set((b.einheiten ?? []).map(zahl))].sort((x, y) => x - y);
    for (const id of einheiten) await disponiere(q, user, e.id, id);
    return { id: e.id };
  }),

  notrufZuordnen: (user, b) => tx('ez', async (q) => {
    await anrufsperre(q);
    // zuerst der Notruf, dann der Einsatz: ueberall gleich, sonst sperren sie sich gegenseitig
    await q('SELECT id FROM einsatz.notruf WHERE id=$1 FOR UPDATE', [zahl(b.notrufId)]);
    await offenerEinsatz(q, b.einsatzId);
    const [n] = await q('UPDATE einsatz.notruf SET einsatz_id=$1, zugeordnet=now() WHERE id=$2 AND einsatz_id IS NULL RETURNING *',
      [b.einsatzId, zahl(b.notrufId)]);
    if (!n) throw new Fehler(409, 'Notruf ist schon zugeordnet');
    await journal(q, b.einsatzId, user, `Weiterer Notruf von ${notruftext(n)}`);
    await anrufeZuordnen(q, user, b.einsatzId, await offeneAnrufe(q, rufnummer(n.telefon)), true);
  }),

  /** Rueckgaengig: Der Notruf ist wieder offen und klingelt. Den ersten Notruf eines Einsatzes betrifft das nicht. */
  notrufLoesen: (user, b) => tx('ez', async (q) => {
    await anrufsperre(q);
    const [n] = await q('SELECT * FROM einsatz.notruf WHERE id=$1 AND einsatz_id=$2 AND zugeordnet IS NOT NULL FOR UPDATE', [zahl(b.notrufId), zahl(b.einsatzId)]);
    if (!n) throw new Fehler(409, 'Notruf ist diesem Einsatz nicht mehr zugeordnet');
    await offenerEinsatz(q, b.einsatzId);
    await q('UPDATE einsatz.notruf SET einsatz_id=NULL, zugeordnet=NULL WHERE id=$1', [n.id]);
    await journal(q, b.einsatzId, user, `Zuordnung rückgängig: Notruf von ${n.name} (${n.fallnummer ?? n.external_id}) gehört nicht zu diesem Einsatz`);
    // Anrufe, die nur wegen dieses Notrufs hier sind, gehen mit
    const nummer = rufnummer(n.telefon), rest = await q('SELECT telefon FROM einsatz.notruf WHERE einsatz_id=$1', [b.einsatzId]);
    if (!rest.some((x) => rufnummer(x.telefon) === nummer)) await q(`UPDATE einsatz.anruf SET einsatz_id=NULL, automatisch=false, erledigt=NULL WHERE einsatz_id=$1 AND nummer=$2 AND automatisch
      AND NOT EXISTS (SELECT 1 FROM einsatz.anruf x WHERE x.einsatz_id=$1 AND x.nummer=$2 AND NOT x.automatisch)`, [b.einsatzId, nummer]);
  }),

  anrufZuordnen: (user, b) => tx('ez', async (q) => {
    await anrufsperre(q);
    const a = await offenerAnruf(q, b.anrufId), e = await offenerEinsatz(q, b.einsatzId);
    await anrufeZuordnen(q, user, e.id, await offeneAnrufe(q, a.nummer, a.id), false);
  }),

  /** Dieselbe Nummer kann etwas anderes melden: Der Anruf ist wieder offen und wird nicht nochmals von selbst zugeordnet. */
  anrufLoesen: (user, b) => tx('ez', async (q) => {
    await anrufsperre(q);
    const [a] = await q('SELECT * FROM einsatz.anruf WHERE id=$1 AND einsatz_id=$2', [zahl(b.anrufId), zahl(b.einsatzId)]);
    if (!a) throw new Fehler(409, 'Anruf ist diesem Einsatz nicht mehr zugeordnet');
    await offenerEinsatz(q, b.einsatzId);
    await q('UPDATE einsatz.anruf SET einsatz_id=NULL, automatisch=false, getrennt=true, erledigt=NULL WHERE id=$1', [a.id]);
    await journal(q, b.einsatzId, user, `Zuordnung rückgängig: ${anruftext(a, new Date())} gehört nicht zu diesem Einsatz`);
  }),

  /** «Kein Einsatz», oder bei einem verpassten Anruf zu einem Einsatz: jemand hat sich darum gekuemmert. */
  anrufErledigen: (user, b) => tx('ez', async (q) => {
    await anrufsperre(q);
    const [a] = await q('SELECT * FROM einsatz.anruf WHERE id=$1 AND erledigt IS NULL', [zahl(b.anrufId)]);
    if (!a) throw new Fehler(409, 'Anruf ist schon erledigt oder zugeordnet');
    for (const x of a.einsatz_id ? [a] : await offeneAnrufe(q, a.nummer, a.id)) {
      await q('UPDATE einsatz.anruf SET erledigt=now() WHERE id=$1', [x.id]);
      await journal(q, x.einsatz_id, user, `${anruftext(x, new Date())}: ${x.einsatz_id ? 'erledigt' : 'kein Einsatz'}`);
    }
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

/** Eingang aus conveniat. Mehrfaches Senden desselben Notrufs ergaenzt nur fehlende Angaben. */
export const notrufEmpfangen = (b) => tx('ez', async (q) => {
  const [n] = await q(`INSERT INTO einsatz.notruf (external_id, fallnummer, name, telefon, lat, lng, genauigkeit_m, text)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (external_id) DO UPDATE SET
      telefon = COALESCE(EXCLUDED.telefon, notruf.telefon),
      lat = COALESCE(EXCLUDED.lat, notruf.lat), lng = COALESCE(EXCLUDED.lng, notruf.lng),
      genauigkeit_m = COALESCE(EXCLUDED.genauigkeit_m, notruf.genauigkeit_m),
      text = COALESCE(EXCLUDED.text, notruf.text)
    RETURNING id`,
    [pflicht(b.externalId), b.fallnummer ?? null, pflicht(b.name), b.telefon ?? null,
     b.lat ?? null, b.lng ?? null, b.genauigkeit ?? null, b.text ?? null]);
  return { id: n.id };
});

/** Meldung eines Tischtelefons: klingelt, verbunden, beendet, verpasst. Doppelte Meldungen aendern nichts. */
export const anrufMelden = (schluessel, ereignis, nummer, kennung) => tx('ez', async (q) => {
  await anrufsperre(q);
  const [t] = await q('UPDATE einsatz.telefon SET zuletzt=now() WHERE schluessel=$1 RETURNING id, name', [schluessel]);
  if (!t) throw new Fehler(401, 'Schlüssel ungültig');
  if (!Object.hasOwn(EREIGNISSE, ereignis ?? '')) throw new Fehler(404, 'Unbekanntes Ereignis');
  // Ein «+» in der Adresse kommt als Leerzeichen an
  const m = { telefon: t.id, name: t.name, ereignis, nummer: rufnummer(nummer?.replace(/^((?:.*<)?(?:sips?:)?) (?=\d)/i, '$1+')), kennung: kennungAus(kennung) }, jetzt = new Date();
  // Ein abgeschlossener Einsatz zaehlt wie erledigt: Klingelt es danach, muss es wieder jemand sehen
  const alt = findeAnruf(await q(`SELECT a.*, coalesce(a.erledigt, e.geschlossen) AS erledigt FROM einsatz.anruf a LEFT JOIN einsatz.einsatz e ON e.id = a.einsatz_id
    WHERE a.beginn > now() - interval '1 day' ORDER BY a.id DESC`), m, jetzt);
  if (!alt && ereignis !== 'klingelt') return; // Gespraech nach aussen
  const a = melde(alt, m, jetzt);
  if (alt) {
    await q('UPDATE einsatz.anruf SET angenommen=$1, beendet=$2, platz=$3, geraete=$4 WHERE id=$5', [a.angenommen, a.beendet, a.platz, JSON.stringify(a.geraete), alt.id]);
    const text = meldetext(alt, a);
    if (alt.einsatz_id && text) await journal(q, alt.einsatz_id, t.name, text);
    return;
  }
  const [neu] = await q('INSERT INTO einsatz.anruf (nummer, beginn, geraete) VALUES ($1,$2,$3) RETURNING *', [a.nummer, a.beginn, JSON.stringify(a.geraete)]);
  const ziel = einsatzZu(a.nummer, await q('SELECT einsatz_id, telefon FROM einsatz.notruf WHERE telefon IS NOT NULL'), await q('SELECT einsatz_id, nummer FROM einsatz.anruf WHERE nummer=$1', [a.nummer]),
    (await q('SELECT id FROM einsatz.einsatz WHERE geschlossen IS NULL')).map((e) => e.id));
  // wird der Einsatz genau jetzt abgeschlossen, bleibt der Anruf offen
  if (ziel && (await q('SELECT 1 FROM einsatz.einsatz WHERE id=$1 AND geschlossen IS NULL FOR UPDATE', [ziel])).length) await anrufeZuordnen(q, t.name, ziel, [neu], true);
});
