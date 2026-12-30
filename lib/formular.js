import { Fehler } from './fehler.js';
import { STANDARDFELDER, auswahl } from './konstanten.js';

/** Prueft die Eingaben gegen die Felder aus dem Admin-Bereich. `werte` ist nach Feld-ID abgelegt. */
export function liesFormular(felder, arten, werte) {
  if (Object.entries(werte).some(([id, w]) => String(w ?? '').trim() && !felder.some((f) => String(f.id) === id)))
    throw new Fehler(409, 'Das Formular wurde inzwischen geändert, bitte Angaben prüfen');
  const kern = { art: null, prio: 2, ort: '' };
  const angaben = [], text = [];
  for (const f of felder) {
    const wert = String(werte[f.id] ?? '').trim();
    if (!wert && f.pflicht) throw new Fehler(400, `«${f.bezeichnung}» fehlt`);
    if (!wert) continue;
    const optionen = auswahl(f, arten);
    const option = optionen?.find(([k]) => k === wert);
    if (wert.length > 5000 || (optionen && !option)) throw new Fehler(400, `«${f.bezeichnung}» ist ungültig`);
    if (STANDARDFELDER.includes(f.schluessel)) kern[f.schluessel] = wert;
    else angaben.push({ bezeichnung: f.bezeichnung, wert });
    text.push(`${f.bezeichnung}: ${option?.[1] ?? wert}`);
  }
  return { ...kern, angaben, text: text.join(' · ') };
}
