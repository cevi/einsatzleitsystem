import { tx } from './db.js';
import { Fehler, pflicht, zahl } from './fehler.js';

const protokoll = (q, id, autor, art, text) =>
  q('INSERT INTO medizin.protokoll (patient_id, autor, art, text) VALUES ($1,$2,$3,$4)', [id, autor, art, text]);

export const uebersicht = () => tx('nfz', async (q) => ({
  jetzt: new Date(), // Wartezeiten nach der Uhr des Servers
  angemeldet: await q(`SELECT a.* FROM core.anmeldung a
    WHERE NOT EXISTS (SELECT 1 FROM medizin.aufnahme x WHERE x.anmeldung_id = a.id) ORDER BY a.id`),
  patienten: await q('SELECT * FROM medizin.patient ORDER BY geschlossen DESC, seit'),
  raeume: await q(`SELECT r.*, t.name AS typ, t.icon, t.plaetze, s.name AS status, s.farbe, s.kategorie FROM medizin.raum r
    JOIN medizin.raumtyp t ON t.id = r.typ_id JOIN medizin.raumstatus s ON s.id = r.status_id ORDER BY r.position, r.id`),
  raumstatus: await q('SELECT * FROM medizin.raumstatus ORDER BY position, id'),
}));

/** Jedes Oeffnen einer Akte wird festgehalten. */
export const akte = (user, id) => tx('nfz', async (q) => {
  const [patient] = await q('SELECT * FROM medizin.patient WHERE id=$1', [zahl(id)]);
  if (!patient) throw new Fehler(404, 'Patient unbekannt');
  await q('INSERT INTO medizin.zugriff (patient_id, autor) VALUES ($1,$2)', [patient.id, user]);
  return { patient, protokoll: await q('SELECT * FROM medizin.protokoll WHERE patient_id=$1 ORDER BY id', [patient.id]) };
});

async function sperre(q, id) {
  const [p] = await q('SELECT * FROM medizin.patient WHERE id=$1 FOR UPDATE', [zahl(id)]);
  if (!p) throw new Fehler(404, 'Patient unbekannt');
  return p;
}
async function offen(q, id) {
  const p = await sperre(q, id);
  if (p.geschlossen) throw new Fehler(409, 'Akte ist abgeschlossen');
  return p;
}

/** Verknuepft einen Besuch mit seiner Anmeldung und uebernimmt die Einschaetzung der Sanitaet ins Protokoll. */
async function aufnehmen(q, user, patientId, anmeldung, text) {
  await q('INSERT INTO medizin.aufnahme (patient_id, anmeldung_id) VALUES ($1,$2)', [patientId, anmeldung?.id ?? null]);
  await protokoll(q, patientId, user, 'system', text);
  if (anmeldung?.einschaetzung) await protokoll(q, patientId, user, 'einschaetzung', anmeldung.einschaetzung);
}
async function holeAnmeldung(q, id) {
  if (!id) return null;
  const [a] = await q(`SELECT a.*, x.id AS aufnahme FROM core.anmeldung a LEFT JOIN medizin.aufnahme x ON x.anmeldung_id = a.id WHERE a.id=$1`, [zahl(id)]);
  if (!a) throw new Fehler(404, 'Anmeldung unbekannt');
  if (a.aufnahme) throw new Fehler(409, 'Diese Anmeldung ist schon aufgenommen');
  return a;
}

/** Raum samt Plaetzen und Anzahl Patienten. Nur mit gesperrter Raumzeile aufrufen, sonst stimmt die Anzahl nicht sicher. */
async function belegung(q, raumId) {
  const [r] = await q(`SELECT r.id, r.name, t.plaetze, s.name AS status, s.kategorie,
    (SELECT count(*)::int FROM medizin.patient p WHERE p.raum_id = r.id) AS patienten
    FROM medizin.raum r JOIN medizin.raumtyp t ON t.id = r.typ_id JOIN medizin.raumstatus s ON s.id = r.status_id WHERE r.id=$1`, [raumId]);
  return r;
}

/** Status des Raums, den ein Patient verlaesst oder bekommt. `ziel` leer = Wartezimmer. */
async function raumwechsel(q, p, ziel) {
  // immer in derselben Reihenfolge sperren, damit sich gleichzeitige Verlegungen nicht blockieren
  await q('SELECT 1 FROM medizin.raum WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE', [[p.raum_id, ziel].filter(Boolean)]);
  const alt = p.raum_id && await belegung(q, p.raum_id), neu = ziel && await belegung(q, ziel);
  if (ziel) {
    if (!neu) throw new Fehler(404, 'Raum gibt es nicht mehr');
    if (neu.kategorie !== 'frei') throw new Fehler(409, `${neu.name} ist nicht frei (${neu.status})`);
    if (neu.patienten >= neu.plaetze) throw new Fehler(409, `${neu.name} ist voll`);
    // «Belegt» erst mit dem letzten Platz
    if (neu.patienten + 1 >= neu.plaetze) await q('UPDATE medizin.raum SET status_id = (SELECT status_belegung FROM medizin.raumeinstellung) WHERE id=$1', [neu.id]);
  }
  // Nur Raeume mit einem Platz gehen nach dem Verlassen z.B. in Desinfizierung. Bei mehreren Plaetzen waeren sonst die anderen blockiert.
  if (alt?.plaetze === 1 && alt.patienten === 1)
    await q('UPDATE medizin.raum SET status_id = (SELECT status_verlassen FROM medizin.raumeinstellung) WHERE id=$1', [alt.id]);
  else if (alt?.kategorie === 'belegt' && alt.patienten - 1 < alt.plaetze)
    await q("UPDATE medizin.raum SET status_id = (SELECT id FROM medizin.raumstatus WHERE kategorie='frei' ORDER BY position, id LIMIT 1) WHERE id=$1", [alt.id]);
  return [alt?.name ?? 'Wartezimmer', neu?.name ?? 'Wartezimmer'];
}

export const aktionen = {
  /** Gibt es zum Armband schon eine Akte, entsteht keine zweite: `vorhanden` sagt, ob sie offen oder geschlossen ist. */
  patientNeu: (user, b) => tx('nfz', async (q) => {
    // USB-Leser liefern die UID oft mit Trennzeichen, z.B. 04:A1:B2:...
    const uid = (b.uid ?? '').replace(/[^0-9a-f]/gi, '').toUpperCase() || null;
    if (uid && uid.length !== 14) throw new Fehler(400, 'Band-UID muss 14 Hex-Zeichen haben');
    const anmeldung = await holeAnmeldung(q, b.anmeldungId);
    if (uid) {
      await q('SELECT pg_advisory_xact_lock(hashtext($1))', [uid]); // zweimal gescannt ergibt trotzdem nur eine Akte
      const [da] = await q('SELECT id, geschlossen FROM medizin.patient WHERE uid=$1 ORDER BY geschlossen IS NOT NULL, id DESC LIMIT 1', [uid]);
      if (da?.geschlossen) return { id: da.id, vorhanden: 'geschlossen' };
      if (da) {
        if (anmeldung) await aufnehmen(q, user, da.id, anmeldung, 'Anmeldung der EZ dieser Akte zugeordnet');
        return { id: da.id, vorhanden: 'offen' };
      }
    }
    const [person] = uid ? await q('SELECT * FROM medizin.person WHERE uid=$1', [uid]) : [];
    if (uid && !person && !b.name?.trim()) throw new Fehler(404, 'Band unbekannt, bitte Namen von Hand erfassen');
    const [p] = await q('INSERT INTO medizin.patient (uid, name, geburtsdatum, hof, anliegen) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [uid, person?.name ?? (b.name?.trim() || 'Unbekannt'), person?.geburtsdatum ?? null, person?.hof ?? null, b.anliegen?.trim() || anmeldung?.stichwort || '']);
    await aufnehmen(q, user, p.id, anmeldung, anmeldung ? 'Aufnahme aus Anmeldung der EZ' : 'Aufnahme zu Fuss');
    return { id: p.id };
  }),

  eintrag: (user, b) => tx('nfz', async (q) => {
    const p = await offen(q, b.patientId);
    await protokoll(q, p.id, user, b.art, pflicht(b.text));
  }),

  sichtung: (user, b) => tx('nfz', async (q) => {
    const p = await offen(q, b.patientId);
    await q('UPDATE medizin.patient SET sichtung=$1 WHERE id=$2', [b.sichtung, p.id]);
    await protokoll(q, p.id, user, 'system', `Sichtung: ${p.sichtung} → ${b.sichtung}`);
  }),

  /** Ohne `raumId` geht es zurueck ins Wartezimmer. */
  verlegen: (user, b) => tx('nfz', async (q) => {
    const p = await offen(q, b.patientId);
    const ziel = b.raumId ? zahl(b.raumId) : null;
    if (ziel === p.raum_id) throw new Fehler(409, 'Patient ist schon dort');
    const [von, nach] = await raumwechsel(q, p, ziel);
    await q('UPDATE medizin.patient SET raum_id=$1, seit=now() WHERE id=$2', [ziel, p.id]);
    await protokoll(q, p.id, user, 'system', `${von} → ${nach}`);
  }),

  raumstatus: (user, b) => tx('nfz', async (q) => {
    const [r] = await q('SELECT * FROM medizin.raum WHERE id=$1 FOR UPDATE', [zahl(b.raumId)]);
    if (!r) throw new Fehler(404, 'Raum gibt es nicht mehr');
    const [s] = await q('SELECT * FROM medizin.raumstatus WHERE id=$1', [zahl(b.statusId)]);
    if (!s) throw new Fehler(404, 'Status gibt es nicht mehr');
    const { patienten, plaetze } = await belegung(q, r.id);
    if (patienten && s.kategorie === 'gesperrt') throw new Fehler(409, `In ${r.name} ist noch jemand, zuerst Patienten verlegen oder entlassen`);
    if (patienten >= plaetze && s.kategorie === 'frei') throw new Fehler(409, `${r.name} ist voll belegt, zuerst Patienten verlegen oder entlassen`);
    if (!patienten && s.kategorie === 'belegt') throw new Fehler(409, `In ${r.name} ist niemand, bitte einen Patienten zuordnen`);
    await q('UPDATE medizin.raum SET status_id=$1 WHERE id=$2', [s.id, r.id]);
  }),

  entlassen: (user, b) => tx('nfz', async (q) => {
    const p = await offen(q, b.patientId);
    await protokoll(q, p.id, user, 'uebergabe', pflicht(b.text));
    if (p.raum_id) await raumwechsel(q, p, null);
    await q('UPDATE medizin.patient SET geschlossen=now(), raum_id=NULL WHERE id=$1', [p.id]);
  }),

  /** Neuer Besuch in derselben Akte. Die Sichtung vom letzten Mal gilt nicht mehr. */
  wiederoeffnen: (user, b) => tx('nfz', async (q) => {
    const anliegen = pflicht(b.anliegen);
    const p = await sperre(q, b.patientId);
    if (!p.geschlossen) throw new Fehler(409, 'Akte ist schon offen');
    const anmeldung = await holeAnmeldung(q, b.anmeldungId);
    await q("UPDATE medizin.patient SET geschlossen=NULL, sichtung='offen', anliegen=$1, seit=now() WHERE id=$2", [anliegen, p.id]);
    await aufnehmen(q, user, p.id, anmeldung, `Akte wieder geöffnet: ${anliegen}`);
  }),
};
