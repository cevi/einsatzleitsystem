import { tx } from './db.js';
import { Fehler, pflicht, zahl } from './fehler.js';

const protokoll = (q, id, autor, art, text) =>
  q('INSERT INTO medizin.protokoll (patient_id, autor, art, text) VALUES ($1,$2,$3,$4)', [id, autor, art, text]);

// Ein Fall kann mehrere Besuche haben. `anlass` ist der Grund des ersten, `anliegen` der des letzten.
const FALL = `SELECT p.*, coalesce((SELECT a.anliegen FROM medizin.aufnahme a WHERE a.patient_id = p.id AND a.anliegen <> '' ORDER BY a.id LIMIT 1), p.anliegen) AS anlass
  FROM medizin.patient p`;

export const uebersicht = () => tx('nfz', async (q) => ({
  jetzt: new Date(), // Wartezeiten nach der Uhr des Servers
  angemeldet: await q(`SELECT a.* FROM core.anmeldung a
    WHERE a.storniert IS NULL AND NOT EXISTS (SELECT 1 FROM medizin.aufnahme x WHERE x.anmeldung_id = a.id) ORDER BY a.id`),
  patienten: await q(`${FALL} ORDER BY geschlossen DESC, seit`),
  raeume: await q(`SELECT r.*, t.name AS typ, t.icon, s.name AS status, s.farbe, s.kategorie FROM medizin.raum r
    JOIN medizin.raumtyp t ON t.id = r.typ_id JOIN medizin.raumstatus s ON s.id = r.status_id ORDER BY r.position, r.id`),
  raumstatus: await q('SELECT * FROM medizin.raumstatus ORDER BY position, id'),
  entlassungsgruende: await q('SELECT * FROM medizin.entlassungsgrund ORDER BY position, id'),
  auslastung: (await q('SELECT auslastung_gelb AS gelb, auslastung_rot AS rot FROM medizin.raumeinstellung'))[0],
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
  if (p.geschlossen) throw new Fehler(409, 'Fall ist abgeschlossen');
  return p;
}

/** Verknuepft einen Besuch mit seiner Anmeldung und uebernimmt die Einschaetzung der Sanitaet ins Protokoll. */
async function aufnehmen(q, user, patientId, anmeldung, text, anliegen = '') {
  await q('INSERT INTO medizin.aufnahme (patient_id, anmeldung_id, anliegen) VALUES ($1,$2,$3)', [patientId, anmeldung?.id ?? null, anliegen]);
  await protokoll(q, patientId, user, 'system', text);
  if (anmeldung?.einschaetzung) await protokoll(q, patientId, user, 'einschaetzung', anmeldung.einschaetzung);
}
async function holeAnmeldung(q, id) {
  if (!id) return null;
  const [a] = await q(`SELECT a.*, x.id AS aufnahme FROM core.anmeldung a LEFT JOIN medizin.aufnahme x ON x.anmeldung_id = a.id WHERE a.id=$1 FOR UPDATE OF a`, [zahl(id)]);
  if (!a) throw new Fehler(404, 'Anmeldung unbekannt');
  if (a.aufnahme) throw new Fehler(409, 'Diese Anmeldung ist schon aufgenommen');
  if (a.storniert) throw new Fehler(409, 'Diese Anmeldung ist als «Kommt nicht» erledigt');
  return a;
}

/** Raum samt Plaetzen und Anzahl Patienten. Nur mit gesperrter Raumzeile aufrufen, sonst stimmt die Anzahl nicht sicher. */
async function belegung(q, raumId) {
  const [r] = await q(`SELECT r.id, r.name, r.plaetze, s.name AS status, s.kategorie,
    (SELECT count(*)::int FROM medizin.patient p WHERE p.raum_id = r.id) AS patienten
    FROM medizin.raum r JOIN medizin.raumstatus s ON s.id = r.status_id WHERE r.id=$1`, [raumId]);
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

/** USB-Leser liefern die UID oft mit Trennzeichen, z.B. 04:A1:B2:... */
function bandUid(text) {
  const uid = String(text ?? '').replace(/[^0-9a-f]/gi, '').toUpperCase();
  if (!uid) throw new Fehler(400, 'Bitte zuerst das Armband auslesen');
  if (uid.length !== 14) throw new Fehler(400, 'Band-UID muss 14 Hex-Zeichen haben');
  return uid;
}
/** Alle Faelle zum Armband, neuste zuerst. Die Sperre verhindert, dass zweimal Scannen zwei Faelle ergibt. */
async function faelleZu(q, uid) {
  await q('SELECT pg_advisory_xact_lock(hashtext($1))', [uid]);
  return q(`${FALL} WHERE p.uid=$1 ORDER BY p.id DESC`, [uid]);
}
async function holeGrund(q, id) {
  if (!id) throw new Fehler(400, 'Bitte einen Entlassungsgrund wählen');
  const [g] = await q('SELECT * FROM medizin.entlassungsgrund WHERE id=$1 AND aktiv', [zahl(id)]);
  if (!g) throw new Fehler(409, 'Diesen Entlassungsgrund gibt es nicht mehr');
  return g;
}

export const aktionen = {
  /**
   * Aufnahme mit Armband. Antwort ist entweder die `id` des neuen Falls oder was als Naechstes zu klaeren ist:
   * `vorhanden` = laeuft schon, `auswahl` = fruehere Faelle, `unbekannt` = Name fehlt. Ohne Armband nur mit `ohneBand`.
   */
  patientNeu: (user, b) => tx('nfz', async (q) => {
    const uid = b.ohneBand ? null : bandUid(b.uid);
    const anmeldung = await holeAnmeldung(q, b.anmeldungId);
    const anliegen = b.anliegen?.trim() || anmeldung?.stichwort || '';
    let person = null;
    if (uid) {
      const faelle = await faelleZu(q, uid);
      const offen = faelle.find((f) => !f.geschlossen);
      if (offen) {
        if (anmeldung) await aufnehmen(q, user, offen.id, anmeldung, 'Anmeldung der EZ diesem Fall zugeordnet');
        return { id: offen.id, vorhanden: true };
      }
      [person] = await q('SELECT * FROM medizin.person WHERE uid=$1', [uid]);
      person ??= faelle[0]; // Band ohne Eintrag in der Personenliste, Name beim letzten Mal von Hand erfasst
      if (faelle.length && !b.neuerFall) return { name: person.name, auswahl: faelle.map(({ id, anlass, anliegen: zuletzt, eroeffnet, geschlossen, entlassungsgrund_id }) =>
        ({ id, anlass, zuletzt, eroeffnet, geschlossen, entlassungsgrund_id })) };
      if (!person && !b.name?.trim()) return { unbekannt: true };
    }
    const [p] = await q('INSERT INTO medizin.patient (uid, name, geburtsdatum, hof, anliegen) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [uid, person?.name ?? (b.name?.trim() || 'Unbekannt'), person?.geburtsdatum ?? null, person?.hof ?? null, anliegen]);
    await aufnehmen(q, user, p.id, anmeldung, `${anmeldung ? 'Aufnahme aus Anmeldung der EZ' : 'Aufnahme zu Fuss'}${uid ? '' : ', ohne Armband'}`, anliegen);
    return { id: p.id };
  }),

  /** Armband nachtragen, sobald es lesbar ist. Erst damit findet man den Fall beim naechsten Besuch wieder. */
  armband: (user, b) => tx('nfz', async (q) => {
    const uid = bandUid(b.uid);
    const faelle = await faelleZu(q, uid);
    const p = await offen(q, b.patientId);
    if (p.uid) throw new Fehler(409, 'Dieser Fall hat schon ein Armband');
    const anderer = faelle.find((f) => !f.geschlossen);
    if (anderer) throw new Fehler(409, `Zu diesem Armband läuft schon ein Fall (${anderer.name})`);
    const [person] = await q('SELECT * FROM medizin.person WHERE uid=$1', [uid]);
    await q('UPDATE medizin.patient SET uid=$1, name=$2, geburtsdatum=$3, hof=$4 WHERE id=$5',
      [uid, person?.name ?? p.name, person?.geburtsdatum ?? p.geburtsdatum, person?.hof ?? p.hof, p.id]);
    await protokoll(q, p.id, user, 'system', `Armband nachgetragen${person && person.name !== p.name ? `, bisher erfasst als ${p.name}` : ''}`);
  }),

  anliegen: (user, b) => tx('nfz', async (q) => {
    const neu = pflicht(b.anliegen);
    const p = await offen(q, b.patientId);
    await q('UPDATE medizin.patient SET anliegen=$1 WHERE id=$2', [neu, p.id]);
    await q("UPDATE medizin.aufnahme SET anliegen=$1 WHERE id = (SELECT max(id) FROM medizin.aufnahme WHERE patient_id=$2 AND (anliegen <> '' OR $3 = ''))", [neu, p.id, p.anliegen]);
    await protokoll(q, p.id, user, 'system', `Grund: ${p.anliegen || 'ohne Angabe'} → ${neu}`);
  }),

  /** Angemeldet, trifft aber nicht ein: doppelt gemeldet oder anderswo versorgt. */
  kommtNicht: (user, b) => tx('nfz', async (q) => {
    const a = await holeAnmeldung(q, zahl(b.anmeldungId));
    await q('UPDATE core.anmeldung SET storniert=now(), storniert_von=$1 WHERE id=$2', [user, a.id]);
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
    const grund = await holeGrund(q, b.grundId);
    const p = await offen(q, b.patientId);
    await protokoll(q, p.id, user, 'uebergabe', [grund.name, b.text?.trim()].filter(Boolean).join(': '));
    if (p.raum_id) await raumwechsel(q, p, null);
    await q('UPDATE medizin.patient SET geschlossen=now(), raum_id=NULL, entlassungsgrund_id=$1 WHERE id=$2', [grund.id, p.id]);
  }),

  /** Falsch angetippt: Der urspruengliche Eintrag bleibt im Protokoll, die Korrektur kommt dazu. */
  grundKorrigieren: (user, b) => tx('nfz', async (q) => {
    const warum = pflicht(b.begruendung);
    const grund = await holeGrund(q, b.grundId);
    const p = await sperre(q, b.patientId);
    if (!p.geschlossen) throw new Fehler(409, 'Der Fall ist wieder offen');
    if (p.entlassungsgrund_id === grund.id) throw new Fehler(409, 'Das ist schon der Entlassungsgrund');
    const [alt] = await q('SELECT name FROM medizin.entlassungsgrund WHERE id=$1', [p.entlassungsgrund_id]);
    await q('UPDATE medizin.patient SET entlassungsgrund_id=$1 WHERE id=$2', [grund.id, p.id]);
    await protokoll(q, p.id, user, 'uebergabe', `Grund korrigiert: ${alt?.name ?? 'ohne Angabe'} → ${grund.name} (${warum})`);
  }),

  /** Neuer Besuch im selben Fall. Die Sichtung vom letzten Mal gilt nicht mehr. */
  wiederoeffnen: (user, b) => tx('nfz', async (q) => {
    const anliegen = pflicht(b.anliegen);
    const [{ uid } = {}] = await q('SELECT uid FROM medizin.patient WHERE id=$1', [zahl(b.patientId)]);
    // dieselbe Person kann nicht zweimal gleichzeitig da sein
    if (uid && (await faelleZu(q, uid)).some((f) => !f.geschlossen && f.id !== zahl(b.patientId))) throw new Fehler(409, 'Diese Person ist schon mit einem anderen Fall aufgenommen');
    const p = await sperre(q, b.patientId);
    if (!p.geschlossen) throw new Fehler(409, 'Fall ist schon offen');
    const anmeldung = await holeAnmeldung(q, b.anmeldungId);
    await q("UPDATE medizin.patient SET geschlossen=NULL, entlassungsgrund_id=NULL, sichtung='offen', anliegen=$1, seit=now() WHERE id=$2", [anliegen, p.id]);
    await aufnehmen(q, user, p.id, anmeldung, `Fall wieder geöffnet: ${anliegen}`, anliegen);
  }),
};
