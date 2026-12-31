import { bandperson, liesBand, personenfrage } from './band.js';
import { tx } from './db.js';
import { Fehler, pflicht, zahl } from './fehler.js';
import { EINTRAGSARTEN, uebergabetext } from './konstanten.js';
import { liesGabe, normal, suchwoerter } from './medikament.js';
import { GABEN, beendeteGabe, beiEntlassung, geaenderteGabe, neueGabe } from './gaben.js';
import { liesAllergien, liesSampler, samplerstand } from './sampler.js';
import { liesZeitpunkt } from './zeit.js';

const protokoll = (q, id, autor, art, text, { werte = null, bildId = null, medikament = null, geschehen = null } = {}) =>
  q('INSERT INTO medizin.protokoll (patient_id, autor, art, text, werte, bild_id, medikament, geschehen) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [id, autor, art, text, werte && JSON.stringify(werte), bildId, medikament, geschehen]);

// Ein Fall kann mehrere Besuche haben. `anlass` ist der Grund des ersten, `anliegen` der des letzten.
const FALL = `SELECT p.*, coalesce((SELECT a.anliegen FROM medizin.aufnahme a WHERE a.patient_id = p.id AND a.anliegen <> '' ORDER BY a.id LIMIT 1), p.anliegen) AS anlass,
    (SELECT max(l.id) FROM medizin.protokoll l WHERE l.patient_id = p.id) AS letzter_eintrag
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
  vitalfelder: await q('SELECT * FROM medizin.vitalfeld WHERE aktiv ORDER BY position, id'),
  auslastung: (await q('SELECT auslastung_gelb AS gelb, auslastung_rot AS rot FROM medizin.raumeinstellung'))[0],
  sichtungsstufen: await q('SELECT * FROM medizin.sichtungsstufe ORDER BY id'),
  wartezeitWarnung: (await q('SELECT wartezeit_warnung FROM medizin.raumeinstellung'))[0].wartezeit_warnung,
}));

// `zugelassen` ist nur dann falsch, wenn das Verzeichnis geladen ist und das Mittel darin fehlt
const LAGER = `SELECT l.*, l.arzneimittel_id IS NULL OR a.id IS NOT NULL OR s.stand IS NULL AS zugelassen
  FROM medizin.lagerapotheke l CROSS JOIN medizin.arzneimittelstand s LEFT JOIN medizin.arzneimittel a ON a.id = l.arzneimittel_id`;

export const lagerapotheke = () => tx('nfz', async (q) => ({
  lager: await q(`${LAGER} ORDER BY lower(l.name), l.id`),
  verzeichnis: (await q(`SELECT to_char(stand, 'YYYY-MM-DD') AS stand, geprueft, fehler, (SELECT count(*)::int FROM medizin.arzneimittel) AS anzahl FROM medizin.arzneimittelstand`))[0],
}));

/** Sucht in der lokalen Kopie, nichts geht nach aussen. Ohne Suchbegriff nur die Lagerapotheke. */
export const arzneimittel = (suche) => tx('nfz', async (q) => {
  const woerter = suchwoerter(suche), muster = woerter.map((w) => `%${w.replace(/[\\%_]/g, '\\$&')}%`);
  const lager = (await q(`${LAGER.replace('AS zugelassen', "AS zugelassen, coalesce(a.suche, '') AS suche")} ORDER BY l.vorraetig DESC, lower(l.name), l.id`))
    .filter((l) => { const text = `${l.suche} ${normal(`${l.name} ${l.wirkstoff} ${l.staerke}`)}`; return woerter.every((w) => text.includes(w)); }).map(({ suche: _, ...l }) => l);
  if (woerter.join('').length < 2) return { lager, verzeichnis: [], total: 0 };
  const wo = 'suche LIKE ALL($1::text[]) AND NOT EXISTS (SELECT 1 FROM medizin.lagerapotheke l WHERE l.arzneimittel_id = a.id)';
  // Name beginnt mit dem Suchwort, dann einzelne Wirkstoffe vor Kombinationen
  return { lager, verzeichnis: await q(`SELECT id, name, wirkstoff, packung, abgabe, betaeubungsmittel FROM medizin.arzneimittel a WHERE ${wo}
      ORDER BY starts_with(suche, $2) DESC, length(wirkstoff) - length(replace(wirkstoff, ',', '')), name, id LIMIT 30`, [muster, woerter[0]]),
    total: (await q(`SELECT count(*)::int AS n FROM medizin.arzneimittel a WHERE ${wo}`, [muster]))[0].n };
});

/** Name und Wirkstoff kommen immer aus der Datenbank, nie aus der Eingabe. */
async function mittel(q, b) {
  const [m] = b.lagerId ? await q('SELECT * FROM medizin.lagerapotheke WHERE id=$1', [zahl(b.lagerId)]) : await q('SELECT * FROM medizin.arzneimittel WHERE id=$1', [String(b.arzneimittelId)]);
  if (!m) throw new Fehler(409, 'Dieses Medikament gibt es hier nicht mehr, bitte neu suchen');
  return m;
}
async function lagereintrag(q, id) {
  const [l] = await q('SELECT * FROM medizin.lagerapotheke WHERE id=$1 FOR UPDATE', [zahl(id)]);
  if (!l) throw new Fehler(409, 'Dieser Eintrag ist nicht mehr in der Lagerapotheke');
  return l;
}
const kurz = (text, hoechstens = 200) => {
  const t = String(text ?? '').trim();
  if (t.length > hoechstens) throw new Fehler(400, `Text ist zu lang (höchstens ${hoechstens} Zeichen)`);
  return t;
};
const allergietext = (a) => (a == null ? 'noch nicht erfasst' : a || 'keine bekannt');
/** Bekannte Allergien aus dem letzten Fall. «Keine bekannt» gilt nicht weiter, da ist jedes Mal neu zu fragen. */
async function allergienUebernehmen(q, user, id, faelle) {
  const frueher = faelle.find((f) => f.id !== id && f.allergien)?.allergien;
  if (!frueher) return;
  await q('UPDATE medizin.patient SET allergien=$1 WHERE id=$2', [frueher, id]);
  await protokoll(q, id, user, 'system', `Allergien aus früherem Fall übernommen: ${frueher}`);
}

/** Jedes Oeffnen einer Akte wird festgehalten. */
export const akte = (user, id) => tx('nfz', async (q) => {
  const [patient] = await q('SELECT * FROM medizin.patient WHERE id=$1', [zahl(id)]);
  if (!patient) throw new Fehler(404, 'Patient unbekannt');
  await q('INSERT INTO medizin.zugriff (patient_id, autor) VALUES ($1,$2)', [patient.id, user]);
  return { patient, protokoll: await q(`SELECT l.*, b.entfernt FROM medizin.protokoll l LEFT JOIN medizin.bild b ON b.id = l.bild_id
    WHERE l.patient_id=$1 ORDER BY coalesce(l.geschehen, l.zeit), l.id`, [patient.id]),
    sauerstoff: await q('SELECT * FROM medizin.sauerstoff WHERE patient_id=$1 ORDER BY beginn DESC, id DESC', [patient.id]),
    infusion: await q('SELECT * FROM medizin.infusion WHERE patient_id=$1 ORDER BY beginn DESC, id DESC', [patient.id]),
    besuche: await q('SELECT id, zeit, anliegen FROM medizin.aufnahme WHERE patient_id=$1 ORDER BY id', [patient.id]) };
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
async function aufnehmen(q, user, patientId, anmeldung, text, anliegen = '', weitere = false) {
  await q('INSERT INTO medizin.aufnahme (patient_id, anmeldung_id, anliegen, weitere) VALUES ($1,$2,$3,$4)', [patientId, anmeldung?.id ?? null, anliegen, weitere]);
  await protokoll(q, patientId, user, 'system', text);
  if (anmeldung?.einschaetzung) await protokoll(q, patientId, user, 'einschaetzung', anmeldung.einschaetzung);
}
/** Eckdaten des laufenden oder letzten Besuchs fuer den Tagesrapport. Sie bleiben, auch wenn der Fall spaeter wieder aufgeht. */
const besuch = (q, patientId, setze, ...werte) =>
  q(`UPDATE medizin.aufnahme SET ${setze} WHERE id = (SELECT max(id) FROM medizin.aufnahme WHERE patient_id=$1 AND NOT weitere)`, [patientId, ...werte]);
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

function bandUid(text) {
  const { uid, fehler } = liesBand(text);
  if (fehler) throw new Fehler(400, fehler);
  return uid;
}
/** Alle Faelle zum Armband, neuste zuerst. Die Sperre verhindert, dass zweimal Scannen zwei Faelle ergibt. */
async function faelleZu(q, uid) {
  await q('SELECT pg_advisory_xact_lock(hashtext($1))', [uid]);
  return q(`${FALL} WHERE p.uid=$1 ORDER BY p.id DESC`, [uid]);
}
/** Das Band gehoert jetzt jemand anderem. Die bisherigen Faelle bleiben, haengen aber nicht mehr am Band. */
async function bandLoesen(q, user, uid, faelle) {
  await q('UPDATE medizin.patient SET uid=NULL WHERE uid=$1', [uid]);
  for (const f of faelle) await protokoll(q, f.id, user, 'system', `Armband ${uid} gehört jetzt einer anderen Person und ist von diesem Fall gelöst`);
}
const DOPPELT = 10_000; // ms: wird ein Band so kurz nach dem Aufnehmen nochmals gelesen, ist es derselbe Vorgang
const genannt = (faelle, id) => faelle.some((f) => f.id === Number(id));
async function holeGrund(q, id) {
  if (!id) throw new Fehler(400, 'Bitte einen Entlassungsgrund wählen');
  const [g] = await q('SELECT * FROM medizin.entlassungsgrund WHERE id=$1 AND aktiv', [zahl(id)]);
  if (!g) throw new Fehler(409, 'Diesen Entlassungsgrund gibt es nicht mehr');
  return g;
}

/** Sauerstoff und Infusionen samt Eintraegen im Protokoll. `typ` kommt immer aus GABEN, nie aus der Eingabe. */
async function speichereGabe(q, user, typ, patientId, id, { gabe: g, eintraege }) {
  const spalten = [...GABEN[typ].felder, 'beginn', 'ende'], werte = spalten.map((s) => g[s]);
  await q(`UPDATE medizin.${typ} SET ${spalten.map((s, i) => `${s}=$${i + 1}`).join(', ')}, version=version+1 WHERE id=$${spalten.length + 1}`, [...werte, id]);
  for (const [text, geschehen] of eintraege) await protokoll(q, patientId, user, typ, text, { geschehen });
}
async function holeGabe(q, typ, p, id) {
  const [g] = await q(`SELECT * FROM medizin.${typ} WHERE id=$1 AND patient_id=$2 FOR UPDATE`, [zahl(id), p.id]);
  if (!g) throw new Fehler(404, 'Diesen Eintrag gibt es nicht');
  return g;
}
const gabenaktionen = (typ) => ({
  [`${typ}Neu`]: (user, b) => tx('nfz', async (q) => {
    const p = await offen(q, b.patientId), { gabe: g, eintraege } = neueGabe(typ, b, p.eroeffnet), spalten = ['patient_id', ...GABEN[typ].felder, 'beginn', 'ende'];
    const [{ id }] = await q(`INSERT INTO medizin.${typ} (${spalten}) VALUES (${spalten.map((_, i) => `$${i + 1}`)}) RETURNING id`, spalten.map((s) => ({ ...g, patient_id: p.id })[s]));
    for (const [text, geschehen] of eintraege) await protokoll(q, p.id, user, typ, text, { geschehen });
    return { id };
  }),
  [`${typ}Aendern`]: (user, b) => tx('nfz', async (q) => {
    const p = await offen(q, b.patientId), alt = await holeGabe(q, typ, p, b.id);
    if (alt.version !== b.version) throw new Fehler(409, 'Das wurde inzwischen geändert, bitte neu öffnen');
    await speichereGabe(q, user, typ, p.id, alt.id, geaenderteGabe(typ, alt, b, p.eroeffnet));
  }),
  [`${typ}Beenden`]: (user, b) => tx('nfz', async (q) => {
    const p = await offen(q, b.patientId), alt = await holeGabe(q, typ, p, b.id);
    await speichereGabe(q, user, typ, p.id, alt.id, beendeteGabe(typ, alt));
  }),
});

/** Auch wer nur ein Foto oder Dokument abruft, hat in die Akte geschaut. */
export const bild = (user, id) => tx('nfz', async (q) => {
  const [b] = await q('SELECT patient_id, daten, typ FROM medizin.bild WHERE id=$1', [zahl(id)]);
  if (!b?.daten) throw new Fehler(404, 'Datei gibt es nicht oder wurde entfernt');
  await q('INSERT INTO medizin.zugriff (patient_id, autor) VALUES ($1,$2)', [b.patient_id, user]);
  return b;
});

/** Prueft die Eingaben gegen die Felder aus dem Admin-Bereich. `eingabe` ist { Feld-ID: Text }. */
async function vitalwerte(q, eingabe) {
  const felder = await q('SELECT * FROM medizin.vitalfeld WHERE aktiv ORDER BY position, id');
  const text = Object.fromEntries(Object.entries(eingabe ?? {}).map(([id, v]) => [id, String(v ?? '').trim()]).filter(([, v]) => v));
  // nichts still verschlucken, wenn die Administration inzwischen ein Feld ausgeblendet hat
  if (Object.keys(text).some((id) => !felder.some((f) => String(f.id) === id))) throw new Fehler(409, 'Die Felder wurden inzwischen geändert, bitte prüfen und nochmals eintragen');
  const werte = felder.filter((f) => text[f.id]).map((f) => {
    let wert = text[f.id];
    if (f.typ !== 'text') {
      const muster = f.typ === 'blutdruck' ? /^\d{1,3}\s*\/\s*\d{1,3}$/ : /^\d{1,4}([.,]\d{1,2})?$/;
      if (!muster.test(wert)) throw new Fehler(400, f.typ === 'blutdruck' ? `${f.name}: bitte beide Werte erfassen, z.B. 120 / 80` : `${f.name}: «${wert}» ist keine gültige Zahl`);
      wert = wert.replace(',', '.').replace(/\s/g, '');
      const zahlen = wert.split('/').map(Number);
      if (zahlen.some((n) => (f.min != null && n < f.min) || (f.max != null && n > f.max))) throw new Fehler(400, `${f.name}: ${wert} ist nicht möglich (${f.min ?? '…'} bis ${f.max ?? '…'}), bitte prüfen`);
      if (zahlen[1] > zahlen[0]) throw new Fehler(400, `${f.name}: der erste Wert muss der höhere sein`);
    }
    return { name: f.name, typ: f.typ, einheit: f.einheit, wert };
  });
  if (!werte.length) throw new Fehler(400, 'Bitte mindestens einen Wert erfassen');
  return werte;
}

const ausDatenUrl = (text, typ) => {
  const kopf = `data:${typ};base64,`, daten = String(text ?? '');
  return Buffer.from(daten.startsWith(kopf) ? daten.slice(kopf.length) : '', 'base64');
};
async function dateiSpeichern(q, user, b, art, typ, daten) {
  const p = await offen(q, b.patientId), geschehen = liesZeitpunkt(b.zeitpunkt, p.eroeffnet);
  const [{ id }] = await q('INSERT INTO medizin.bild (patient_id, autor, daten, typ) VALUES ($1,$2,$3,$4) RETURNING id', [p.id, user, daten, typ]);
  await protokoll(q, p.id, user, art, b.text?.trim() || 'Ohne Beschreibung', { bildId: id, geschehen });
  return { id };
}

export const aktionen = {
  ...Object.assign({}, ...Object.keys(GABEN).map(gabenaktionen)),
  /**
   * Aufnahme mit Armband. Antwort ist entweder die `id` des neuen Falls oder was als Naechstes zu klaeren ist:
   * `pruefen` = es gibt Faelle zum Band, ist es dieselbe Person? Die Antwort nennt den gezeigten Fall: `dieselbe` oder `andere`.
   * Erst danach gelten fruehere Faelle und Allergien. `vorhanden` = laeuft schon, `auswahl` = fruehere Faelle, `unbekannt` = Name fehlt. Ohne Armband nur mit `ohneBand`.
   */
  patientNeu: (user, b) => tx('nfz', async (q) => {
    const uid = b.ohneBand ? null : bandUid(b.uid);
    const anmeldung = await holeAnmeldung(q, b.anmeldungId);
    const anliegen = b.anliegen?.trim() || anmeldung?.stichwort || '';
    let person = null, faelle = [];
    if (uid) {
      faelle = await faelleZu(q, uid);
      const offen = faelle.find((f) => !f.geschlossen), andere = genannt(faelle, b.andere);
      const [eintrag] = await q('SELECT * FROM medizin.person WHERE uid=$1', [uid]);
      if (faelle.length && !andere && !genannt(faelle, b.dieselbe) && !(offen && Date.now() - offen.seit < DOPPELT)) return { pruefen: personenfrage(faelle, eintrag) };
      if (offen && !andere) {
        if (anmeldung) await aufnehmen(q, user, offen.id, anmeldung, 'Anmeldung der EZ diesem Fall zugeordnet', '', true);
        return { id: offen.id, vorhanden: true };
      }
      person = bandperson(faelle, eintrag, andere);
      if (faelle.length && !andere && !b.neuerFall) return { name: person.name, auswahl: faelle.map(({ id, anlass, anliegen: zuletzt, eroeffnet, geschlossen, entlassungsgrund_id }) =>
        ({ id, anlass, zuletzt, eroeffnet, geschlossen, entlassungsgrund_id })) };
      if (!person && !b.name?.trim()) return { unbekannt: true };
      if (andere) { await bandLoesen(q, user, uid, faelle); faelle = []; }
    }
    const [p] = await q('INSERT INTO medizin.patient (uid, name, geburtsdatum, hof, anliegen) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [uid, person?.name ?? (b.name?.trim() || 'Unbekannt'), person?.geburtsdatum ?? null, person?.hof ?? null, anliegen]);
    await aufnehmen(q, user, p.id, anmeldung, `${anmeldung ? 'Aufnahme aus Anmeldung der EZ' : 'Aufnahme zu Fuss'}${uid ? '' : ', ohne Armband'}`, anliegen);
    await allergienUebernehmen(q, user, p.id, faelle);
    return { id: p.id };
  }),

  /** Armband nachtragen, sobald es lesbar ist. Erst damit findet man den Fall beim naechsten Besuch wieder. Fragt wie `patientNeu` nach der Person. */
  armband: (user, b) => tx('nfz', async (q) => {
    const uid = bandUid(b.uid);
    let faelle = await faelleZu(q, uid);
    const p = await offen(q, b.patientId);
    if (p.uid) throw new Fehler(409, 'Dieser Fall hat schon ein Armband');
    const anderer = faelle.find((f) => !f.geschlossen);
    if (anderer) throw new Fehler(409, `Zu diesem Armband läuft schon ein Fall (${anderer.name})`);
    const [eintrag] = await q('SELECT * FROM medizin.person WHERE uid=$1', [uid]), andere = genannt(faelle, b.andere);
    if (faelle.length && !andere && !genannt(faelle, b.dieselbe)) return { pruefen: personenfrage(faelle, eintrag) };
    const person = bandperson(faelle, eintrag, andere);
    if (andere) { await bandLoesen(q, user, uid, faelle); faelle = []; }
    await q('UPDATE medizin.patient SET uid=$1, name=$2, geburtsdatum=$3, hof=$4 WHERE id=$5',
      [uid, person?.name ?? p.name, person?.geburtsdatum ?? p.geburtsdatum, person?.hof ?? p.hof, p.id]);
    await protokoll(q, p.id, user, 'system', `Armband nachgetragen${person && person.name !== p.name ? `, bisher erfasst als ${p.name}` : ''}`);
    if (!p.allergien) await allergienUebernehmen(q, user, p.id, faelle);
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
    if (!EINTRAGSARTEN.includes(b.art)) throw new Fehler(400, 'Unbekannte Art des Eintrags');
    const p = await offen(q, b.patientId), geschehen = liesZeitpunkt(b.zeitpunkt, p.eroeffnet);
    if (b.art === 'medikament' && (b.lagerId || b.arzneimittelId)) {
      const { text, medikament } = liesGabe(await mittel(q, b), b);
      return void await protokoll(q, p.id, user, b.art, text, { medikament, geschehen });
    }
    if (b.art !== 'vitalwerte') return void await protokoll(q, p.id, user, b.art, pflicht(b.text), { geschehen });
    const werte = await vitalwerte(q, b.werte);
    await protokoll(q, p.id, user, b.art, werte.map((w) => `${w.name} ${w.wert} ${w.einheit}`.trim()).join(' · '), { werte, geschehen });
  }),

  /** Befragung nach SAMPLER. «A» aendert die Allergien im Kopf des Falls gleich mit. */
  sampler: (user, b) => tx('nfz', async (q) => {
    const p = await offen(q, b.patientId), geschehen = liesZeitpunkt(b.zeitpunkt, p.eroeffnet);
    const bisher = await q("SELECT id, art, werte, zeit, geschehen FROM medizin.protokoll WHERE patient_id=$1 AND art='sampler'", [p.id]);
    const { werte, text, allergien } = liesSampler(b, samplerstand(bisher), p.allergien);
    if (allergien !== undefined) await q('UPDATE medizin.patient SET allergien=$1 WHERE id=$2', [allergien, p.id]);
    await protokoll(q, p.id, user, 'sampler', text, { werte, geschehen });
  }),

  /** `allergien` leer = keine bekannt. Der fruehere Text bleibt im Protokoll. */
  allergien: (user, b) => tx('nfz', async (q) => {
    if (typeof b.allergien !== 'string') throw new Fehler(400, 'Pflichtfeld fehlt');
    const neu = liesAllergien(kurz(b.allergien, 500)), p = await offen(q, b.patientId);
    await q('UPDATE medizin.patient SET allergien=$1 WHERE id=$2', [neu, p.id]);
    await protokoll(q, p.id, user, 'system', p.allergien === neu ? `Allergien bestätigt: ${allergietext(neu)}` : `Allergien: ${allergietext(p.allergien)} → ${allergietext(neu)}`);
  }),

  /** Aus dem Verzeichnis (`arzneimittelId`) oder als eigener Eintrag mit `name`. */
  lagerNeu: (user, b) => tx('nfz', async (q) => {
    const m = b.arzneimittelId ? await mittel(q, { arzneimittelId: b.arzneimittelId }) : { name: kurz(pflicht(b.name)), wirkstoff: kurz(b.wirkstoff), betaeubungsmittel: Boolean(b.betaeubungsmittel) };
    const [neu] = await q(`INSERT INTO medizin.lagerapotheke (arzneimittel_id, name, wirkstoff, staerke, betaeubungsmittel, geaendert_von) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id`,
      [m.id ?? null, m.name, m.wirkstoff, kurz(b.staerke, 60), m.betaeubungsmittel, user]);
    if (!neu) throw new Fehler(409, `«${m.name}» ist schon in der Lagerapotheke`);
    return neu;
  }),
  lagerSpeichern: (user, b) => tx('nfz', async (q) => {
    const l = await lagereintrag(q, b.id);
    await q('UPDATE medizin.lagerapotheke SET staerke=$1, bemerkung=$2, vorraetig=$3, geaendert=now(), geaendert_von=$4 WHERE id=$5', [kurz(b.staerke, 60), kurz(b.bemerkung), Boolean(b.vorraetig), user, l.id]);
  }),
  lagerEntfernen: (user, b) => tx('nfz', async (q) => {
    const l = await lagereintrag(q, b.id);
    await q('DELETE FROM medizin.lagerapotheke WHERE id=$1', [l.id]);
  }),

  /** Der Browser verkleinert das Foto und laesst dabei den Aufnahmeort weg. Hier zaehlt nur, dass es ein JPEG ist. */
  foto: (user, b) => tx('nfz', async (q) => {
    const jpeg = ausDatenUrl(b.datei, 'image/jpeg');
    if (jpeg.length < 4 || jpeg.readUIntBE(0, 3) !== 0xffd8ff) throw new Fehler(400, 'Nur Fotos im Format JPEG sind möglich');
    if (jpeg.length > 4_000_000) throw new Fehler(400, 'Das Foto ist zu gross');
    return dateiSpeichern(q, user, b, 'foto', 'image/jpeg', jpeg);
  }),

  /** Nur PDF: Das zeigt jeder Browser an, ohne dass ein Programm mit Makros startet. */
  dokument: (user, b) => tx('nfz', async (q) => {
    const pdf = ausDatenUrl(b.datei, 'application/pdf');
    if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Fehler(400, 'Nur Dokumente im Format PDF sind möglich');
    if (pdf.length > 10_000_000) throw new Fehler(400, 'Das Dokument ist zu gross (höchstens 10 MB)');
    return dateiSpeichern(q, user, b, 'dokument', 'application/pdf', pdf);
  }),

  /** Zum Beispiel beim falschen Patienten. Geht auch nach der Entlassung. Dass es ein Foto oder Dokument gab, bleibt im Protokoll. */
  fotoEntfernen: (user, b) => tx('nfz', async (q) => {
    const warum = pflicht(b.begruendung);
    const p = await sperre(q, b.patientId);
    const [weg] = await q('UPDATE medizin.bild SET daten=NULL, entfernt=now(), entfernt_von=$1 WHERE id=$2 AND patient_id=$3 AND daten IS NOT NULL RETURNING typ', [user, zahl(b.bildId), p.id]);
    if (!weg) throw new Fehler(409, 'Die Datei ist schon entfernt');
    await protokoll(q, p.id, user, 'system', `${weg.typ === 'image/jpeg' ? 'Foto' : 'Dokument'} entfernt: ${warum}`);
  }),

  /** Dieselbe Stufe nochmals zu waehlen, haelt eine Reevaluation fest. */
  sichtung: (user, b) => tx('nfz', async (q) => {
    const id = zahl(b.sichtung), p = await offen(q, b.patientId);
    const stufen = await q('SELECT id, name FROM medizin.sichtungsstufe WHERE id IN ($1,$2)', [id, p.sichtung]);
    const name = (wert) => { const s = stufen.find((x) => x.id === wert); return s ? `${s.id} ${s.name}` : 'noch keine'; };
    if (!stufen.some((s) => s.id === id)) throw new Fehler(400, 'Diese Stufe gibt es nicht');
    await q('UPDATE medizin.patient SET sichtung=$1 WHERE id=$2', [id, p.id]);
    // nach Beginn der Behandlung zaehlt eine neue Stufe nicht mehr fuer die Wartezeit
    await besuch(q, p.id, 'gesichtet = coalesce(gesichtet, now()), sichtung = CASE WHEN behandelt IS NULL THEN $2 ELSE coalesce(sichtung, $2) END', id);
    await protokoll(q, p.id, user, 'system', id === p.sichtung ? `Sichtung bestätigt: ${name(id)}` : `Sichtung: ${name(p.sichtung)} → ${name(id)}`);
  }),

  /** Ohne `raumId` geht es zurueck ins Wartezimmer. */
  verlegen: (user, b) => tx('nfz', async (q) => {
    const p = await offen(q, b.patientId);
    const ziel = b.raumId ? zahl(b.raumId) : null;
    if (ziel === p.raum_id) throw new Fehler(409, 'Patient ist schon dort');
    const [von, nach] = await raumwechsel(q, p, ziel);
    await q('UPDATE medizin.patient SET raum_id=$1, seit=now() WHERE id=$2', [ziel, p.id]);
    if (!p.raum_id) await besuch(q, p.id, 'belegt = belegt + tstzmultirange(tstzrange(now(), NULL))');
    if (!ziel) await besuch(q, p.id, 'belegt = belegt * tstzmultirange(tstzrange(NULL, now()))');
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
    const [{ jetzt }] = await q("SELECT date_trunc('milliseconds', now()) AS jetzt");
    for (const typ of Object.keys(GABEN)) for (const g of await q(`SELECT * FROM medizin.${typ} WHERE patient_id=$1 AND ende IS NULL ORDER BY id FOR UPDATE`, [p.id]))
      await speichereGabe(q, user, typ, p.id, g.id, beiEntlassung(typ, g, jetzt));
    await protokoll(q, p.id, user, 'uebergabe', [grund.name, b.text?.trim()].filter(Boolean).join(': '));
    if (p.raum_id) await raumwechsel(q, p, null);
    await q('UPDATE medizin.patient SET geschlossen=$3, raum_id=NULL, entlassungsgrund_id=$1 WHERE id=$2', [grund.id, p.id, jetzt]);
    await besuch(q, p.id, 'beendet=$2, entlassungsgrund_id=$3, belegt = belegt * tstzmultirange(tstzrange(NULL, $2))', jetzt, grund.id);
  }),

  /** Fuer den Rettungsdienst gedruckt. Geht auch nach der Entlassung. */
  uebergabeprotokoll: (user, b) => tx('nfz', async (q) => {
    const p = await sperre(q, b.patientId);
    await protokoll(q, p.id, user, 'uebergabe', uebergabetext(Object.fromEntries(['an', 'ziel', 'text'].map((k) => [k, kurz(b[k], 300)]))), { geschehen: liesZeitpunkt(b.zeitpunkt, p.eroeffnet) });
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
    await besuch(q, p.id, 'entlassungsgrund_id=$2', grund.id);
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
    await q("UPDATE medizin.patient SET geschlossen=NULL, entlassungsgrund_id=NULL, sichtung=NULL, anliegen=$1, seit=now() WHERE id=$2", [anliegen, p.id]);
    await aufnehmen(q, user, p.id, anmeldung, `Fall wieder geöffnet: ${anliegen}`, anliegen);
  }),
};
