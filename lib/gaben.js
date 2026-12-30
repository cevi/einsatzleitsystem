// Was ueber eine Zeit laeuft: Sauerstoff und Infusionen. Gemeinsam fuer Server, Oberflaeche und Filme.
import { Fehler } from './fehler.js';
import { dauer, feldzeit, liesZeitpunkt, uhrKurz, vorher } from './zeit.js';

export const SAUERSTOFFARTEN = ['Nasenbrille', 'Maske ohne Reservoir', 'Maske mit Reservoir', 'Vernebler'];
export const ZUGAENGE = [['i.v.', 'i.v. (Vene)'], ['i.o.', 'i.o. (Knochen)']];
export const ORTE = ['Hand', 'Unterarm', 'Fuss', 'Ellbogen', 'Tibia', 'Humerus', 'Sonstiges'];
export const SEITEN = ['links', 'rechts'];
export const LOESUNGEN = ['nichts', 'Ringerfundin', 'NaCl 0.9%', 'Glucose 5%', 'Glucose 20%'];
const HOECHSTENS = 30; // l/min, gegen Tippfehler; kein Richtwert

const waehle = (liste, wert, was) => { if (!liste.includes(wert)) throw new Fehler(400, `Bitte ${was} wählen`); return wert; };
const stelle = (g) => [g.ort === 'Sonstiges' ? g.ort_text : g.ort, g.seite].filter(Boolean).join(' ');

/** Fliesst gerade etwas? An einem Zugang kann auch nichts angeschlossen sein. */
export const fliesst = (g) => !g.ende && g.loesung !== 'nichts';

/** `felder` sind die Spalten der Tabelle medizin.<typ>, `ende` heisst das Beenden. */
export const GABEN = {
  sauerstoff: {
    name: 'Sauerstoff', ende: 'Ende', felder: ['art', 'liter'],
    lies(b) {
      const art = waehle(SAUERSTOFFARTEN, b.art, 'die Art der Verabreichung'), menge = String(b.liter ?? '').trim().replace(',', '.');
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(menge) || !Number(menge)) throw new Fehler(400, `Menge: ${menge ? `«${menge}» ist keine gültige Zahl` : 'bitte erfassen'}`);
      if (Number(menge) > HOECHSTENS) throw new Fehler(400, `Menge: ${menge} l/min ist nicht möglich (höchstens ${HOECHSTENS}), bitte prüfen`);
      return { art, liter: Number(menge) };
    },
    text: (g) => `${g.art}, ${g.liter} l/min`,
    teile: (alt, neu) => [alt.art !== neu.art && `${alt.art} → ${neu.art}`, alt.liter !== neu.liter && `${alt.liter} → ${neu.liter} l/min`],
  },
  infusion: {
    name: 'Infusion', ende: 'Stopp', felder: ['zugang', 'ort', 'ort_text', 'seite', 'loesung'],
    lies(b) {
      const zugang = waehle(ZUGAENGE.map(([k]) => k), b.zugang, 'i.v. oder i.o.'), ort = waehle(ORTE, b.ort, 'den Ort'), sonst = ort === 'Sonstiges', ort_text = sonst ? String(b.ort_text ?? '').trim() : '';
      if (sonst && (!ort_text || ort_text.length > 60)) throw new Fehler(400, 'Bitte den Ort in höchstens 60 Zeichen angeben');
      return { zugang, ort, ort_text, seite: sonst && !b.seite ? '' : waehle(SEITEN, b.seite, 'die Seite'), loesung: waehle(LOESUNGEN, b.loesung, 'was angeschlossen ist') };
    },
    text: (g) => `${g.zugang} ${stelle(g)}, ${g.loesung === 'nichts' ? 'nichts angeschlossen' : g.loesung}`,
    teile: (alt, neu) => [alt.zugang !== neu.zugang && `${alt.zugang} → ${neu.zugang}`, stelle(alt) !== stelle(neu) && `${stelle(alt)} → ${stelle(neu)}`, alt.loesung !== neu.loesung && `Angeschlossen: ${alt.loesung} → ${neu.loesung}`],
  },
};

/** Der Beginn hat Sekunden, die Eingabe nicht: in derselben Minute gilt das Ende als gleichzeitig. */
function pruefeEnde(typ, beginn, ende) {
  if (vorher(ende, beginn)) throw new Fehler(400, `${GABEN[typ].ende} liegt vor dem Beginn`);
  return new Date(Math.max(ende, new Date(beginn)));
}
const endeintrag = (typ, g, jetzt) => [`${GABEN[typ].ende}: ${GABEN[typ].text(g)}, nach ${dauer(g.beginn, g.ende)}`, vorher(g.ende, jetzt) ? g.ende : null];

/** Liefert die neue Gabe und die Eintraege fuers Protokoll als [Text, Zeitpunkt oder null fuer jetzt]. */
export function neueGabe(typ, b, eroeffnet, jetzt = new Date()) {
  const { lies, text, ende: wort } = GABEN[typ];
  const wann = liesZeitpunkt(b.beginn, eroeffnet, 'Beginn'), beginn = wann ?? jetzt;
  const ende = b.ende ? pruefeEnde(typ, beginn, liesZeitpunkt(b.ende, eroeffnet, wort) ?? jetzt) : null;
  const g = { ...lies(b), beginn, ende };
  return { gabe: g, eintraege: [[`Beginn: ${text(g)}`, wann], ...(ende ? [endeintrag(typ, g, jetzt)] : [])] };
}

/** `zeitpunkt` sagt, seit wann die Aenderung gilt. */
export function geaenderteGabe(typ, alt, b, eroeffnet, jetzt = new Date()) {
  const { lies, teile, ende: wort } = GABEN[typ];
  const zeit = (text, bisher, was) => (!text ? null : bisher && feldzeit(bisher) === text ? new Date(bisher) : liesZeitpunkt(text, eroeffnet, was) ?? jetzt);
  const beginn = zeit(b.beginn, alt.beginn, 'Beginn'), wann = liesZeitpunkt(b.zeitpunkt, eroeffnet, 'Zeitpunkt der Änderung');
  if (!beginn) throw new Fehler(400, 'Beginn: bitte Datum und Uhrzeit angeben');
  const ende = zeit(b.ende, alt.ende, wort);
  const g = { ...lies(b), beginn, ende: ende && pruefeEnde(typ, beginn, ende) };
  if (wann && vorher(wann, beginn)) throw new Fehler(400, 'Die Änderung liegt vor dem Beginn');
  const anders = (a, c) => (a ? feldzeit(a) : '') !== (c ? feldzeit(c) : '');
  const geaendert = [...teile(alt, g), anders(alt.beginn, g.beginn) && `Beginn ${uhrKurz(alt.beginn)} → ${uhrKurz(g.beginn)}`,
    alt.ende && anders(alt.ende, g.ende) && `${wort} ${uhrKurz(alt.ende)} → ${g.ende ? uhrKurz(g.ende) : 'läuft weiter'}`].filter(Boolean);
  const eintraege = [...(geaendert.length ? [[`Geändert: ${geaendert.join(' · ')}`, wann]] : []), ...(!alt.ende && g.ende ? [endeintrag(typ, g, jetzt)] : [])];
  if (!eintraege.length) throw new Fehler(400, 'Es wurde nichts geändert');
  return { gabe: g, eintraege };
}

export function beendeteGabe(typ, alt, jetzt = new Date()) {
  if (alt.ende) throw new Fehler(409, 'Das ist schon beendet');
  const g = { ...alt, ende: new Date(Math.max(jetzt, new Date(alt.beginn))) };
  return { gabe: g, eintraege: [endeintrag(typ, g, jetzt)] };
}

/** Mit dem Fall endet nur die Aufzeichnung: Ein Zugang bleibt beim Rettungsdienst meist liegen. Ende = Zeitpunkt der Entlassung. */
export const beiEntlassung = (typ, alt, geschlossen) => ({ gabe: { ...alt, ende: new Date(Math.max(geschlossen, new Date(alt.beginn))) }, eintraege: [[`Bei der Entlassung noch vorhanden: ${GABEN[typ].text(alt)}`, null]] });
export const liefNoch = (g, geschlossen) => !g.ende || (geschlossen && Number(new Date(g.ende)) === Number(new Date(geschlossen)));
