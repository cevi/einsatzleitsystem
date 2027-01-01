import { createHash } from 'node:crypto';
import { Fehler } from './fehler.js';
import { ADMINBEREICHE, STANDARDFELDER } from './konstanten.js';
import { freierStatus, istIcon, logobild, mindestensEine } from './regeln.js';
import * as testdaten from './testdaten.js';

// Einstellungen als Datei, um sie auf ein anderes System zu uebertragen. Ohne Einsaetze, Patienten, Personen, Rollen und Schluessel.
// Auch ohne Lagerapotheke: Sie gehoert dem Notfallzentrum, die Administration hat in der Datenbank kein Recht darauf.
// Nummern aus der Datenbank stehen nicht darin: Eintraege finden sich ueber ihren Namen.
// Kommt eine Einstellung dazu, hier eintragen. test/e2e.mjs vergleicht die Spalten mit der Datenbank.
const ART = 'els-einstellungen', VERSION = 1;

// Pruefungen: geben den Wert zurueck, undefined = ungueltig
const text = (max = 200) => (v) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : undefined);
const frei = (max = 500) => (v) => (typeof v === 'string' && v.length <= max ? v.trim() : undefined);
const ja = (v) => (typeof v === 'boolean' ? v : undefined);
const ganz = (v) => (Number.isInteger(v) && Math.abs(v) < 1e6 ? v : undefined);
const oderLeer = (pruefe) => (v) => (v === null ? null : pruefe(v));
const symbol = (v) => (istIcon(v) ? v : undefined);
const farbe = (v) => (/^#[0-9a-f]{6}$/.test(v) ? v : undefined);
const eins = (...werte) => (v) => (werte.includes(v) ? v : undefined);
const tag = (v) => (/^20\d\d-\d\d-\d\d$/.test(v) ? v : undefined);
const moeglichkeiten = (v) => (Array.isArray(v) && v.length <= 200 && v.every((o) => text()(o)) ? v : undefined);

/** Spalten: [Spalte, Beschriftung, Pruefung] oder fuer einen Verweis [Spalte, Beschriftung, Pruefung, Tabelle, Spalte dort]. In der Datei heissen sie ohne «_id». */
const s = (spalte, titel, pruefe, ref, nach = 'name') => ({ k: spalte.replace(/_id$/, ''), spalte, titel, pruefe, ref, nach });
const NAME = s('name', 'Name', text());

/** In dieser Reihenfolge eingelesen und umgekehrt geloescht, damit Verweise immer stimmen. `schluessel`: woran ein Eintrag wiedererkannt wird. */
export const LISTEN = [
  { k: 'einheitstypen', name: 'Einheitstypen', bereich: 'einsatzmittel', tabelle: 'einsatz.einheitstyp', felder: [NAME, s('icon', 'Icon', symbol)] },
  { k: 'status', name: 'Status der Einheiten', bereich: 'einsatzmittel', tabelle: 'einsatz.status', geordnet: true, schluessel: [(x) => x.nummer, (x) => x.name], eindeutig: 'name',
    felder: [s('nummer', 'Nummer', ganz), NAME, s('farbe', 'Farbe', farbe), s('kategorie', 'Kategorie', eins('bereit', 'im_einsatz', 'nicht_bereit'))], benutzt: 'einsatz.einheit' },
  { k: 'einheiten', name: 'Einheiten', bereich: 'einsatzmittel', tabelle: 'einsatz.einheit', nur: 'geloescht IS NULL', felder: [NAME, s('typ_id', 'Typ', text(), 'einsatz.einheitstyp')],
    neu: { status_id: '(SELECT status_abschluss FROM einsatz.einstellung)' } },
  { k: 'arten', name: 'Arten des Notfalls', bereich: 'einsatzfuehrung', tabelle: 'einsatz.notfallart', geordnet: true, felder: [NAME, s('icon', 'Icon', symbol), s('farbe', 'Farbe', farbe), s('aktiv', 'sichtbar', ja)], eine: true },
  { k: 'abschlussarten', name: 'Abschlussarten', bereich: 'einsatzfuehrung', tabelle: 'einsatz.abschlussart', geordnet: true, felder: [NAME, s('aktiv', 'sichtbar', ja)], eine: true },
  { k: 'stichwoerter', name: 'Stichwörter', bereich: 'einsatzfuehrung', tabelle: 'einsatz.stichwort', felder: [NAME, s('art_id', 'Art', oderLeer(text()), 'einsatz.notfallart'), s('prio', 'Priorität', oderLeer(ganz))] },
  { k: 'einsatzmaske', name: 'Einsatzmaske', bereich: 'einsatzfuehrung', tabelle: 'einsatz.formularfeld', geordnet: true, schluessel: [(x) => x.schluessel, (x) => x.bezeichnung], eindeutig: 'bezeichnung', titel: 'bezeichnung',
    felder: [s('schluessel', 'Schlüssel', oderLeer((v) => (/^[a-z_]{1,40}$/.test(v) ? v : undefined))), s('bezeichnung', 'Name', text()), s('typ', 'Art des Feldes', eins('text', 'mehrzeilig', 'auswahl')), s('optionen', 'Auswahl', moeglichkeiten), s('pflicht', 'Pflichtfeld', ja), s('aktiv', 'sichtbar', ja)],
    bleibt: (x) => STANDARDFELDER.includes(x.schluessel) && 'Standardfeld' },
  { k: 'raumtypen', name: 'Raumtypen', bereich: 'notfallzentrum', tabelle: 'medizin.raumtyp', felder: [NAME, s('icon', 'Icon', symbol), s('zaehlt', 'zählt zur Auslastung', ja)] },
  { k: 'raumstatus', name: 'Raumstatus', bereich: 'notfallzentrum', tabelle: 'medizin.raumstatus', geordnet: true, felder: [NAME, s('farbe', 'Farbe', farbe), s('kategorie', 'Kategorie', eins('frei', 'belegt', 'gesperrt'))], benutzt: 'medizin.raum' },
  { k: 'raeume', name: 'Räume', bereich: 'notfallzentrum', tabelle: 'medizin.raum', geordnet: true, felder: [NAME, s('typ_id', 'Typ', text(), 'medizin.raumtyp'), s('plaetze', 'Plätze', ganz)],
    neu: { status_id: "(SELECT id FROM medizin.raumstatus WHERE kategorie='frei' ORDER BY position, id LIMIT 1)" } },
  { k: 'sichtung', name: 'Sichtungsstufen', bereich: 'notfallzentrum', tabelle: 'medizin.sichtungsstufe', fest: true, schluessel: [(x) => x.stufe], eindeutig: 'name',
    felder: [{ k: 'stufe', spalte: 'id', titel: 'Stufe', pruefe: ganz }, NAME, s('farbe', 'Farbe', farbe), s('wartezeit', 'Wartezeit', ganz), s('reevaluation', 'Reevaluation', oderLeer(ganz)), s('beschreibung', 'Beschreibung', frei(2000))] },
  { k: 'vitalwerte', name: 'Vitalwerte', bereich: 'notfallzentrum', tabelle: 'medizin.vitalfeld', geordnet: true, eine: true,
    felder: [NAME, s('typ', 'Art des Feldes', eins('zahl', 'blutdruck', 'text')), s('einheit', 'Einheit', frei(40)), ...['min', 'max'].map((x) => s(x, x, oderLeer((v) => (Number.isFinite(v) ? v : undefined)))), s('aktiv', 'sichtbar', ja)] },
  { k: 'entlassungsgruende', name: 'Entlassungsgründe', bereich: 'notfallzentrum', tabelle: 'medizin.entlassungsgrund', geordnet: true, felder: [NAME, s('icon', 'Icon', symbol), s('aktiv', 'sichtbar', ja)], eine: true },
];
const E = 'einsatz.einstellung', R = 'medizin.raumeinstellung';
export const WERTE = [
  { k: 'statusautomatik', name: 'Automatische Status der Einheiten', bereich: 'einsatzmittel', tabelle: E, felder: [s('status_disposition', 'Disposition', ganz, 'einsatz.status', 'nummer'), s('status_abschluss', 'Abschluss', ganz, 'einsatz.status', 'nummer')],
    passt: ["SELECT 1 FROM einsatz.einstellung e JOIN einsatz.status a ON a.id=status_disposition JOIN einsatz.status b ON b.id=status_abschluss WHERE a.kategorie='im_einsatz' AND b.kategorie='bereit'"] },
  { k: 'wind', name: 'Wind', bereich: 'einsatzfuehrung', tabelle: E, felder: [...[2, 3, 4, 5].map((n) => s(`wind_ab${n}`, `Stufe ${n} ab`, ganz)), s('messstation', 'Messstation', text(10))] },
  { k: 'raumautomatik', name: 'Automatische Raumstatus', bereich: 'notfallzentrum', tabelle: R, felder: [s('status_belegung', 'Belegung', text(), 'medizin.raumstatus'), s('status_verlassen', 'Verlassen', text(), 'medizin.raumstatus')],
    passt: ["SELECT 1 FROM medizin.raumeinstellung e JOIN medizin.raumstatus a ON a.id=status_belegung JOIN medizin.raumstatus b ON b.id=status_verlassen WHERE a.kategorie='belegt' AND b.kategorie IN ('frei','gesperrt')"] },
  { k: 'grenzwerte', name: 'Auslastung, Wartezeit und Kompetenzen', bereich: 'notfallzentrum', tabelle: R,
    felder: [s('auslastung_gelb', 'Gelb ab', ganz), s('auslastung_rot', 'Rot ab', ganz), s('wartezeit_warnung', 'Warnung Wartezeit ab', ganz), s('medikamente', 'Medikamente', ja), s('zugaenge', 'Zugänge', ja)] },
  { k: 'veranstaltung', name: 'Zeitraum der Veranstaltung', bereich: 'system', tabelle: E, felder: [{ ...s('beginn', 'Beginn', oderLeer(tag)), lies: 'beginn::text' }, { ...s('ende', 'Ende', oderLeer(tag)), lies: 'ende::text' }] },
];
const LOGOS = { k: 'logos', name: 'Logos', bereich: 'system' };
// nach Bereich geordnet, wie im Menue
const TEILE = Object.keys(ADMINBEREICHE).flatMap((b) => [...LISTEN, ...WERTE, LOGOS].filter((t) => t.bereich === b));

const spalten = (t) => t.felder.map((f) => `${f.ref ? `(SELECT r.${f.nach} FROM ${f.ref} r WHERE r.id = t.${f.spalte})` : f.lies ?? `t.${f.spalte}`} AS "${f.k}"`).join(', ');
const liesListe = (q, l) => q(`SELECT t.id AS "#", ${spalten(l)} FROM ${l.tabelle} t WHERE ${l.nur ?? 'true'} ORDER BY ${l.geordnet ? 't.position, t.id' : l.fest ? 't.id' : 't.name, t.id'}`);
const liesWerte = async (q, w) => (await q(`SELECT ${spalten(w)} FROM ${w.tabelle} t`))[0];
const liesLogos = async (q) => Object.fromEntries((await q('SELECT variante, typ, daten FROM einsatz.logo ORDER BY variante')).map((l) => [l.variante, `data:${l.typ};base64,${l.daten.toString('base64')}`]));

/** Alle Einstellungen. Was nur fuer die Testdaten angelegt wurde, bleibt weg. */
export async function ausgeben(q) {
  const d = { art: ART, version: VERSION, erstellt: new Date().toISOString() };
  const [demo] = await q('SELECT einheiten, raeume FROM core.testdaten');
  for (const l of LISTEN) d[l.k] = (await liesListe(q, l)).filter((x) => !demo?.[l.k]?.includes(x['#'])).map(({ '#': _, ...x }) => x);
  for (const w of WERTE) d[w.k] = await liesWerte(q, w);
  d.logos = await liesLogos(q);
  return d;
}

const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const zeig = (v) => { const t = v === true ? 'ja' : v === false ? 'nein' : v === null || v === '' ? 'leer' : Array.isArray(v) ? v.join(', ') || 'leer' : String(v); return t.length > 60 ? `${t.slice(0, 57)}…` : t; };
const titel = (l, x) => String(x[l.titel ?? 'name']);

/** Werte aus der Datei. Fehlt einer, etwa aus einer aelteren Version, bleibt der bestehende. */
function pruefe(t, x, wo) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Fehler(400, `${t.name}: Die Datei ist beschädigt`);
  return Object.fromEntries(t.felder.filter((f) => x[f.k] !== undefined).map((f) => {
    const v = f.pruefe(x[f.k]);
    if (v === undefined) throw new Fehler(400, `${t.name}${wo ? ` «${wo}»` : ''}: Ungültiger Wert bei «${f.titel}»`);
    return [f.k, v];
  }));
}
async function verweis(q, t, f, v) {
  if (!f.ref || v === null) return v;
  const [r] = await q(`SELECT id FROM ${f.ref} WHERE ${f.nach}=$1`, [v]);
  if (!r) throw new Fehler(409, `${t.name}: «${v}» gibt es hier nicht. Bitte auch ${LISTEN.find((l) => l.tabelle === f.ref).name} einlesen`);
  return r.id;
}
async function setze(q, t, x, felder, wo = '', werte = []) {
  const neu = [];
  for (const f of felder) neu.push(await verweis(q, t, f, x[f.k]));
  await q(`UPDATE ${t.tabelle} SET ${[...felder.map((f, i) => `${f.spalte}=$${werte.length + i + 1}`)].join(', ')} ${wo}`, [...werte, ...neu]);
}

async function leseListe(q, l, datei) {
  if (!Array.isArray(datei) || datei.length > 1000) throw new Fehler(400, `${l.name}: Die Datei ist beschädigt`);
  const da = await liesListe(q, l), schluessel = l.schluessel ?? [(x) => x.name], e = { teil: l.k, neu: [], geaendert: [], fehlt: [], geloescht: [], bleibt: [], reihenfolge: false };
  const offen = new Set(da), paare = datei.map((roh) => ({ x: pruefe(l, roh, roh?.[l.titel ?? 'name']) }));
  // zuerst der sichere Schluessel (z.B. die Nummer) fuer alle, dann der Name fuer den Rest
  for (const wert of schluessel) for (const p of paare) if (!p.alt && wert(p.x) != null) { p.alt = [...offen].find((a) => wert(a) === wert(p.x)); offen.delete(p.alt); }
  for (const wert of schluessel) { const alle = paare.map((p) => wert(p.x)).filter((w) => w != null); if (new Set(alle).size < alle.length) throw new Fehler(400, `${l.name}: «${alle.find((w, i) => alle.indexOf(w) !== i)}» kommt in der Datei doppelt vor`); }
  for (const p of paare) {
    if (l.k === 'einsatzmaske') {
      // dieselben Regeln wie beim Bearbeiten: Standardfelder behalten ihren Typ, das Stichwort ist immer da
      if (STANDARDFELDER.includes(p.x.schluessel) && p.alt) p.x.typ = p.alt.typ;
      if (p.x.schluessel === 'stichwort') p.x.pflicht = p.x.aktiv = true;
      if (p.x.typ === 'auswahl' && !STANDARDFELDER.includes(p.x.schluessel) && !p.x.optionen?.length) throw new Fehler(400, `Einsatzmaske «${p.x.bezeichnung}»: Eine Auswahl braucht mindestens eine Möglichkeit`);
    }
    p.anders = p.alt ? l.felder.filter((f) => p.x[f.k] !== undefined && !gleich(p.x[f.k], p.alt[f.k])) : [];
  }
  // Zwei Eintraege koennen ihre Namen tauschen
  if (l.eindeutig) await q(`UPDATE ${l.tabelle} SET ${l.eindeutig} = '#' || id WHERE id = ANY($1::int[])`, [paare.filter((p) => p.anders.some((f) => f.k === l.eindeutig)).map((p) => p.alt['#'])]);
  for (const p of paare) {
    if (p.alt) {
      p.id = p.alt['#'];
      if (!p.anders.length) continue;
      if (l.benutzt && p.anders.some((f) => f.k === 'kategorie') && (await q(`SELECT 1 FROM ${l.benutzt} WHERE status_id=$1 LIMIT 1`, [p.id])).length)
        throw new Fehler(409, `${l.name} «${titel(l, p.alt)}»: Die Kategorie ist nicht änderbar, solange der Status verwendet wird`);
      await setze(q, l, p.x, p.anders, 'WHERE id=$1', [p.id]);
      e.geaendert.push({ name: titel(l, p.alt), was: p.anders.map((f) => `${f.titel}: ${zeig(p.alt[f.k])} → ${zeig(p.x[f.k])}`) });
    } else {
      if (l.fest) throw new Fehler(400, `${l.name}: Diese Stufe gibt es nicht`);
      const fehlt = l.felder.find((f) => p.x[f.k] === undefined);
      if (fehlt) throw new Fehler(400, `${l.name} «${titel(l, p.x)}»: «${fehlt.titel}» fehlt`);
      const fest = { ...l.neu, ...(l.geordnet && { position: '0' }) }, werte = [];
      for (const f of l.felder) werte.push(await verweis(q, l, f, p.x[f.k]));
      [{ id: p.id }] = await q(`INSERT INTO ${l.tabelle} (${[...l.felder.map((f) => f.spalte), ...Object.keys(fest)]}) VALUES (${[...werte.map((_, i) => `$${i + 1}`), ...Object.values(fest)]}) RETURNING id`, werte);
      e.neu.push(titel(l, p.x));
    }
  }
  const uebrig = da.filter((a) => offen.has(a));
  if (l.geordnet) {
    const ids = [...paare.map((p) => p.id), ...uebrig.map((a) => a['#'])], vorher = da.map((a) => a['#']);
    e.reihenfolge = !gleich(ids.filter((id) => vorher.includes(id)), vorher);
    await q(`UPDATE ${l.tabelle} t SET position = n.position FROM unnest($1::int[]) WITH ORDINALITY n(id, position) WHERE t.id = n.id AND t.position <> n.position`, [ids]);
  }
  return [e, l.fest ? [] : uebrig];
}

/** Was nicht in der Datei steht. Gebrauchtes bleibt: Einheiten im Einsatz, belegte Raeume, verwendete Typen und Status. */
async function loesche(q, l, uebrig, e) {
  for (const a of uebrig) {
    const grund = l.bleibt?.(a);
    if (grund) { e.bleibt.push(`${titel(l, a)} (${grund})`); continue; }
    if (l.k === 'einheiten') {
      if ((await q('SELECT 1 FROM einsatz.disposition WHERE einheit_id=$1 AND bis IS NULL', [a['#']])).length) { e.bleibt.push(`${titel(l, a)} (im Einsatz)`); continue; }
      await q('UPDATE einsatz.einheit SET geloescht=now(), typ_id=NULL, status_id=NULL WHERE id=$1', [a['#']]);
    } else {
      await q('SAVEPOINT eintrag');
      try { await q(`DELETE FROM ${l.tabelle} WHERE id=$1`, [a['#']]); await q('RELEASE SAVEPOINT eintrag'); }
      catch (error) {
        if (error.code !== '23503') throw error;
        await q('ROLLBACK TO SAVEPOINT eintrag'); e.bleibt.push(`${titel(l, a)} (wird noch verwendet)`); continue;
      }
    }
    e.geloescht.push(titel(l, a));
  }
}

async function leseLogos(q, datei, loeschen) {
  const da = await liesLogos(q), e = { teil: 'logos', neu: [], geaendert: [], fehlt: [], geloescht: [], bleibt: [], reihenfolge: false }, namen = { hell: 'Helle Ansicht', dunkel: 'Dunkle Ansicht' };
  if (!datei || typeof datei !== 'object') throw new Fehler(400, 'Logos: Die Datei ist beschädigt');
  for (const [variante, name] of Object.entries(namen)) {
    if (datei[variante]) {
      const [typ, bild] = logobild(datei[variante]);
      if (da[variante] === datei[variante]) continue;
      await q('INSERT INTO einsatz.logo (typ, daten, variante) VALUES ($1,$2,$3) ON CONFLICT (variante) DO UPDATE SET typ=EXCLUDED.typ, daten=EXCLUDED.daten', [typ, bild, variante]);
      if (da[variante]) e.geaendert.push({ name, was: ['anderes Bild'] }); else e.neu.push(name);
    } else if (da[variante] && loeschen) { await q('DELETE FROM einsatz.logo WHERE variante=$1', [variante]); e.geloescht.push(name); }
    else if (da[variante]) e.fehlt.push(name);
  }
  return e;
}

const MELDUNG = { 23505: 'Ein Name oder eine Nummer ist schon vergeben', 55006: 'In einem Raum sind gerade mehr Patienten als neue Plätze' };
/** Nennt bei einem Fehler der Datenbank, in welchem Teil er steckt. */
const inTeil = (t, versprechen) => versprechen.catch((error) => {
  if (MELDUNG[error.code]) throw new Fehler(409, `${t.name}: ${MELDUNG[error.code]}`);
  if (['23502', '23503', '23514', '22P02', '22003', '22008'].includes(error.code)) throw new Fehler(400, `${t.name}: Die Werte passen nicht zusammen oder sind ungültig`);
  throw error;
});

/**
 * Uebernimmt die Datei und gibt zurueck, was sich geaendert hat. Die Vorschau ruft dasselbe auf und macht es rueckgaengig, zeigt also genau das, was geschieht.
 * `teile`: nur diese, sonst alle aus der Datei. `loeschen`: auch entfernen, was nicht in der Datei steht.
 */
export async function einlesen(q, { datei, teile, loeschen }) {
  if (datei?.art !== ART) throw new Fehler(400, 'Das ist keine Datei mit Einstellungen des Einsatzleitsystems');
  if (datei.version !== VERSION) throw new Fehler(400, 'Die Datei stammt aus einer anderen Version. Bitte beide Systeme aktualisieren und neu exportieren');
  if (await testdaten.lies(q)) throw new Fehler(409, 'Zuerst die Testdaten entfernen: Ihre Einheiten und Räume würden sich mit der Datei vermischen');
  await q("SET LOCAL lock_timeout = '5s'");
  const vorhanden = TEILE.filter((t) => datei[t.k] !== undefined), dran = (t) => vorhanden.includes(t) && (!Array.isArray(teile) || teile.includes(t.k)), ergebnis = {}, rest = [];
  for (const l of LISTEN.filter(dran)) { const [e, uebrig] = await inTeil(l, leseListe(q, l, datei[l.k])); ergebnis[l.k] = e; if (loeschen) rest.unshift([l, uebrig, e]); else e.fehlt = uebrig.map((a) => titel(l, a)); }
  for (const w of WERTE.filter(dran)) {
    const alt = await liesWerte(q, w), x = pruefe(w, datei[w.k]), anders = w.felder.filter((f) => x[f.k] !== undefined && !gleich(x[f.k], alt[f.k]));
    if (anders.length) await inTeil(w, setze(q, w, x, anders));
    ergebnis[w.k] = { teil: w.k, neu: [], geaendert: anders.map((f) => ({ name: f.titel, was: [`${zeig(alt[f.k])} → ${zeig(x[f.k])}`] })), fehlt: [], geloescht: [], bleibt: [], reihenfolge: false };
  }
  for (const [l, uebrig, e] of rest) await inTeil(l, loesche(q, l, uebrig, e));
  if (dran(LOGOS)) ergebnis.logos = await leseLogos(q, datei.logos, loeschen);
  for (const l of LISTEN.filter((x) => x.eine && dran(x))) await mindestensEine(q, l.tabelle).catch((e) => { throw new Fehler(409, `${l.name}: ${e.message}`); });
  await freierStatus(q);
  for (const w of WERTE) for (const sql of w.passt ?? []) if (!(await q(sql)).length) throw new Fehler(409, `${w.name}: Die Kategorien der gewählten Status passen nicht`);
  const liste = TEILE.filter((t) => ergebnis[t.k]).map((t) => ({ ...ergebnis[t.k], name: t.name, bereich: ADMINBEREICHE[t.bereich] }));
  return { erstellt: String(datei.erstellt ?? ''), alle: vorhanden.map((t) => ({ teil: t.k, name: t.name, bereich: ADMINBEREICHE[t.bereich] })), teile: liste, kennung: createHash('sha256').update(JSON.stringify(liste)).digest('base64url') };
}

export const zusammenfassung = ({ teile }) => teile.map((t) => [t.name, [[t.neu.length, 'neu'], [t.geaendert.length, 'geändert'], [t.geloescht.length, 'gelöscht'], [t.reihenfolge ? '' : 0, 'Reihenfolge']].filter(([n]) => n !== 0).map((x) => x.join(' ').trim())])
  .filter(([, was]) => was.length).map(([name, was]) => `${name} (${was.join(', ')})`).join('; ') || 'keine Änderung';
