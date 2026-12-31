// Gemeinsam fuer Server, Oberflaeche und Filme. Alle Zeiten gelten in der Schweiz, egal wie Server und Geraet eingestellt sind.
import { Fehler } from './fehler.js';

const ZONE = { timeZone: 'Europe/Zurich' }, MINUTE = 60_000;
export const uhr = (t) => new Date(t).toLocaleString('de-CH', { ...ZONE, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const uhrKurz = (t) => uhr(t).slice(0, -3);
/** Zeitpunkt im Format des Eingabefelds «datetime-local», z.B. 2027-07-28T14:05. */
export const feldzeit = (t) => new Date(t).toLocaleString('sv-SE', ZONE).slice(0, 16).replace(' ', 'T');
export const ausFeld = (text) => { const u = new Date(`${text}Z`); return new Date(2 * u - new Date(`${feldzeit(u)}Z`)); };
const aufMinute = (t) => Math.floor(new Date(t) / MINUTE);
export const dauer = (von, bis) => { const m = Math.max(0, aufMinute(bis) - aufMinute(von)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

/** Von Hand gewaehlte Zeit. Leer oder in der laufenden Minute = jetzt, dann null. Die Grenzen fangen Tippfehler beim Datum ab. */
export function liesZeitpunkt(text, eroeffnet, was = 'Zeitpunkt') {
  if (text == null || text === '') return null;
  const t = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(text) ? ausFeld(text) : NaN;
  if (Number.isNaN(Number(t)) || feldzeit(t) !== text) throw new Fehler(400, `${was}: bitte Datum und Uhrzeit angeben`);
  const voraus = aufMinute(t) - aufMinute(Date.now());
  if (voraus > 1) throw new Fehler(400, `${was}: ${uhrKurz(t)} liegt in der Zukunft`);
  if (voraus >= 0) return null;
  if (t < new Date(eroeffnet) - 24 * 60 * MINUTE) throw new Fehler(400, `${was}: ${uhrKurz(t)} liegt mehr als einen Tag vor der Aufnahme, bitte prüfen`);
  return t;
}
export const vorher = (a, b) => aufMinute(a) < aufMinute(b);
