import { tx } from './db.js';
import { Fehler, pflicht, zahl } from './fehler.js';

export const STATUS = ['frei', 'disponiert', 'unterwegs', 'vor_ort', 'transport', 'am_ziel', 'nicht_verfuegbar'];

const journal = (q, einsatzId, autor, text, automatisch = true) =>
  q('INSERT INTO einsatz.journal (einsatz_id, autor, automatisch, text) VALUES ($1,$2,$3,$4)', [einsatzId, autor, automatisch, text]);

const nr = (id) => `E-${String(id).padStart(4, '0')}`;

/** Sperrt den Einsatz bis zum Ende der Transaktion und lehnt Aenderungen an geschlossenen ab. */
async function offenerEinsatz(q, id) {
  const [e] = await q('SELECT * FROM einsatz.einsatz WHERE id=$1 FOR UPDATE', [zahl(id)]);
  if (!e) throw new Fehler(404, 'Einsatz unbekannt');
  if (e.geschlossen) throw new Fehler(409, 'Einsatz ist abgeschlossen');
  return e;
}

export const lage = () => tx('ez', async (q) => ({
  notrufe: await q('SELECT * FROM einsatz.notruf WHERE einsatz_id IS NULL ORDER BY eingang'),
  einsaetze: await q('SELECT * FROM einsatz.einsatz ORDER BY geschlossen IS NOT NULL, prio, eroeffnet DESC'),
  einheiten: await q(`SELECT e.*, d.einsatz_id FROM einsatz.einheit e
    LEFT JOIN einsatz.disposition d ON d.einheit_id = e.id AND d.bis IS NULL ORDER BY e.typ, e.name`),
  journal: await q('SELECT * FROM einsatz.journal ORDER BY id'),
  anmeldungen: await q('SELECT * FROM core.anmeldung ORDER BY id'),
}));

export const aktionen = {
  einsatzNeu: (user, b) => tx('ez', async (q) => {
    let notruf;
    if (b.notrufId) {
      [notruf] = await q('SELECT * FROM einsatz.notruf WHERE id=$1 FOR UPDATE', [zahl(b.notrufId)]);
      if (!notruf || notruf.einsatz_id) throw new Fehler(409, 'Notruf ist schon zugeordnet');
    }
    const [e] = await q(
      'INSERT INTO einsatz.einsatz (stichwort, art, prio, ort, lat, lng) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      [pflicht(b.stichwort), b.art, zahl(b.prio ?? 2), b.ort ?? '', notruf?.lat ?? null, notruf?.lng ?? null]);
    await journal(q, e.id, user, `Einsatz ${nr(e.id)} eröffnet: ${b.stichwort}`);
    if (notruf) {
      await q('UPDATE einsatz.notruf SET einsatz_id=$1 WHERE id=$2', [e.id, notruf.id]);
      await journal(q, e.id, user, `Notruf von ${notruf.name} übernommen (${notruf.fallnummer ?? notruf.external_id})`);
    }
    return { id: e.id };
  }),

  notrufZuordnen: (user, b) => tx('ez', async (q) => {
    await offenerEinsatz(q, b.einsatzId);
    const [n] = await q('UPDATE einsatz.notruf SET einsatz_id=$1 WHERE id=$2 AND einsatz_id IS NULL RETURNING *',
      [b.einsatzId, zahl(b.notrufId)]);
    if (!n) throw new Fehler(409, 'Notruf ist schon zugeordnet');
    await journal(q, b.einsatzId, user, `Weiterer Notruf von ${n.name} zugeordnet`);
  }),

  disponieren: (user, b) => tx('ez', async (q) => {
    await offenerEinsatz(q, b.einsatzId);
    const [u] = await q(`UPDATE einsatz.einheit SET status='disponiert' WHERE id=$1 AND status='frei' RETURNING name`,
      [zahl(b.einheitId)]);
    if (!u) throw new Fehler(409, 'Einheit ist nicht frei');
    await q('INSERT INTO einsatz.disposition (einsatz_id, einheit_id) VALUES ($1,$2)', [b.einsatzId, b.einheitId]);
    await journal(q, b.einsatzId, user, `${u.name} disponiert`);
  }),

  status: (user, b) => tx('ez', async (q) => {
    if (!STATUS.includes(b.status)) throw new Fehler(400, 'Unbekannter Status');
    const [u] = await q('SELECT * FROM einsatz.einheit WHERE id=$1 FOR UPDATE', [zahl(b.einheitId)]);
    if (!u) throw new Fehler(404, 'Einheit unbekannt');
    const [d] = await q('SELECT * FROM einsatz.disposition WHERE einheit_id=$1 AND bis IS NULL', [u.id]);
    if (!d && !['frei', 'nicht_verfuegbar'].includes(b.status)) throw new Fehler(409, 'Einheit hat keinen Einsatz');
    // "frei" und "nicht verfuegbar" loesen die Einheit vom Einsatz
    if (d && ['frei', 'nicht_verfuegbar'].includes(b.status)) await q('UPDATE einsatz.disposition SET bis=now() WHERE id=$1', [d.id]);
    await q('UPDATE einsatz.einheit SET status=$1 WHERE id=$2', [b.status, u.id]);
    await journal(q, d?.einsatz_id ?? null, user, `${u.name}: ${u.status} → ${b.status}`);
  }),

  sprechwunsch: (user, b) => tx('ez', async (q) => {
    const [u] = await q('UPDATE einsatz.einheit SET sprechwunsch = NOT sprechwunsch WHERE id=$1 RETURNING *', [zahl(b.einheitId)]);
    if (!u) throw new Fehler(404, 'Einheit unbekannt');
    const [d] = await q('SELECT einsatz_id FROM einsatz.disposition WHERE einheit_id=$1 AND bis IS NULL', [u.id]);
    await journal(q, d?.einsatz_id ?? null, user, `${u.name}: Sprechwunsch ${u.sprechwunsch ? 'gemeldet' : 'erledigt'}`);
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

  patientAnmelden: (user, b) => tx('ez', async (q) => {
    const e = await offenerEinsatz(q, b.einsatzId);
    const [a] = await q('INSERT INTO core.anmeldung (einsatz_nr, stichwort) VALUES ($1,$2) RETURNING id', [e.id, e.stichwort]);
    await journal(q, e.id, user, `Patient beim Notfallzentrum angemeldet (Anmeldung ${a.id})`);
  }),

  abschliessen: (user, b) => tx('ez', async (q) => {
    const e = await offenerEinsatz(q, b.einsatzId);
    const frei = await q(`UPDATE einsatz.einheit SET status='frei', sprechwunsch=false WHERE id IN
      (SELECT einheit_id FROM einsatz.disposition WHERE einsatz_id=$1 AND bis IS NULL) RETURNING name`, [e.id]);
    await q('UPDATE einsatz.disposition SET bis=now() WHERE einsatz_id=$1 AND bis IS NULL', [e.id]);
    for (const u of frei) await journal(q, e.id, user, `${u.name} freigegeben`);
    await q('UPDATE einsatz.einsatz SET geschlossen=now(), abschlussart=$1 WHERE id=$2', [pflicht(b.abschlussart), e.id]);
    await journal(q, e.id, user, `Einsatz abgeschlossen: ${b.abschlussart}`);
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
