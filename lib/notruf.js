import { Fehler } from './fehler.js';

// Gemeinsam fuer Server und Filme. Beschrieb fuer conveniat: docs/NOTRUF-WEBHOOK.md

/** Text ohne Steuerzeichen, gekuerzt. Leeres und andere Typen ergeben null. */
const text = (v, laenge) => (typeof v === 'string' ? v.toWellFormed().replace(/[^\P{Cc}\n]/gu, ' ').trim().slice(0, laenge).toWellFormed() || null : null);
const zahlBis = (v, max) => typeof v === 'number' && Math.abs(v) <= max;
const zeitpunkt = (v) => {
  const t = typeof v === 'string' && /^\d{4}-\d\d-\d\dT.+(Z|[+-]\d\d:\d\d)$/.test(v) ? Date.parse(v) : NaN;
  return t <= Date.now() + 60_000 ? new Date(t).toISOString() : null;
};

/**
 * Liest eine Meldung von conveniat. Nur die externalId ist zwingend: Ein Notruf soll nie an einer
 * fehlerhaften Nebenangabe scheitern. Was unbrauchbar ist, faellt weg und steht in `ignoriert`.
 */
export function liesNotruf(b) {
  const external_id = text(b?.externalId, 101);
  if (!external_id || external_id.length > 100) throw new Fehler(400, 'externalId fehlt oder ist zu lang');
  const ort = zahlBis(b.lat, 90) && zahlBis(b.lng, 180);
  const antworten = (Array.isArray(b.antworten) ? b.antworten : []).slice(0, 30)
    .map((a) => ({ frage: text(a?.frage, 500), antwort: text(a?.antwort, 500) })).filter((a) => a.frage && a.antwort);
  const n = {
    external_id, fallnummer: text(b.fallnummer, 50), name: text(b.name, 200), hof: text(b.hof, 300), telefon: text(b.telefon, 50), text: text(b.text, 5000),
    ausgeloest: zeitpunkt(b.ausgeloest), lat: ort ? b.lat : null, lng: ort ? b.lng : null,
    genauigkeit_m: ort && zahlBis(b.genauigkeit, 1e6) && b.genauigkeit >= 0 ? b.genauigkeit : null, antworten,
  };
  const da = (feld) => b[feld] != null && b[feld] !== '';
  const ignoriert = ['fallnummer', 'name', 'hof', 'telefon', 'text', 'ausgeloest', 'lat', 'lng'].filter((f) => da(f) && n[f] === null);
  if (da('genauigkeit') && n.genauigkeit_m === null) ignoriert.push('genauigkeit');
  if (da('antworten') && !(Array.isArray(b.antworten) && b.antworten.length === antworten.length)) ignoriert.push('antworten');
  return { n, ignoriert };
}

export const antwortzeile = ({ frage, antwort }) => `${frage}${/[?:]$/.test(frage) ? '' : ':'} ${antwort}`;
/** Anhang fuer den Journaleintrag, wenn ein Notruf zu einem Einsatz kommt. */
export const antworttext = (n) => (n.antworten.length ? `. ${n.antworten.map(antwortzeile).join('; ')}` : '');
/** Notruf, der zu einem laufenden Einsatz dazukommt: alles, was die Zentrale braucht, wenn er aus der Liste verschwindet. */
export const notruftext = (n) => {
  const meldung = [n.text, n.antworten.map(antwortzeile).join('; ')].filter(Boolean).join(' · ');
  return `${n.name} zugeordnet (${[n.fallnummer ?? n.external_id, n.telefon].filter(Boolean).join(', ')})${meldung ? `: ${meldung}` : ', ohne Meldetext'}`;
};

/**
 * Fuehrt eine weitere Meldung mit dem bekannten Notruf zusammen. Fehlendes loescht nichts, und eine verspaetete aeltere
 * Meldung nimmt keine Antworten weg. `nachtrag` nennt in Worten, was neu ist.
 */
export function ergaenze(alt, neu) {
  const n = { ...alt };
  for (const f of ['fallnummer', 'name', 'hof', 'telefon', 'text']) n[f] = neu[f] ?? alt[f];
  n.ausgeloest = alt.ausgeloest ?? neu.ausgeloest;
  const bewegt = neu.lat !== null && (neu.lat !== alt.lat || neu.lng !== alt.lng);
  if (bewegt) Object.assign(n, { lat: neu.lat, lng: neu.lng, genauigkeit_m: neu.genauigkeit_m });
  else if (neu.lat !== null) n.genauigkeit_m = neu.genauigkeit_m ?? alt.genauigkeit_m;
  if (neu.antworten.length >= alt.antworten.length) n.antworten = neu.antworten;
  const bekannt = alt.antworten.map(antwortzeile);
  const nachtrag = [
    bewegt && `Standort ${n.lat.toFixed(5)}, ${n.lng.toFixed(5)}${n.genauigkeit_m === null ? '' : ` (±${Math.round(n.genauigkeit_m)} m)`}`,
    n.telefon !== alt.telefon && `Telefon ${n.telefon}`, n.text !== alt.text && n.text,
    ...n.antworten.map(antwortzeile).filter((z) => !bekannt.includes(z)),
  ].filter(Boolean).join('; ');
  return { n, nachtrag };
}
