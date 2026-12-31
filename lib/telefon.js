// Anrufe auf die Notfallnummer, gemeldet von den Telefonen der Einsatzzentrale. Gemeinsam fuer Server, Oberflaeche und Filme.
import { uhrKurz } from './zeit.js';

/** Was ein Telefon meldet, und wie die Einstellung dazu am Snom heisst. */
export const EREIGNISSE = { klingelt: 'action_incoming_url', verbunden: 'action_connected_url', beendet: 'action_disconnected_url', verpasst: 'action_missed_url' };
export const meldeadresse = (herkunft, ereignis, schluessel) => `${herkunft}/api/v1/anrufe/${ereignis}?k=${schluessel}&n=$remote&c=$call-id`;

/** Eine Schreibweise fuer alle: «+41 79 000 00 01», «sip:0790000001@…» und «079 000 00 01» sind dieselbe Nummer. '' = unterdrueckt. */
export function rufnummer(text) {
  const t = String(text ?? '').replace(/^.*<|>.*$/g, '').trim().replace(/^sips?:/i, '').split(/[@;]/)[0].replace(/\(0\)|[\s()./-]/g, '').replace(/^\+/, '00');
  if (!/^\d+$/.test(t)) return '';
  return t.replace(/^0041(?=[1-9]\d{8}$)|^00410(?=[1-9]\d{8}$)|^41(?=[1-9]\d{8}$)/, '0');
}
export const anzeige = (nummer) => (!nummer ? 'Unterdrückte Nummer' : /^0[1-9]\d{8}$/.test(nummer) ? nummer.replace(/(...)(...)(..)(..)/, '$1 $2 $3 $4') : nummer.replace(/^00/, '+'));

const SEKUNDE = 1000, KLINGELDAUER = 120 * SEKUNDE, PAUSE = 30 * SEKUNDE;
/** Kennung des Anrufs vom Telefon. Hat es den Platzhalter nicht ersetzt, waere sie bei allen Anrufen gleich. */
export const kennungAus = (text) => (!text || text.startsWith('$') ? null : text.slice(0, 200));
const zuletztGeklingelt = (a) => Math.max(...[a.beginn, ...Object.values(a.geraete ?? {}).map((g) => g.seit ?? a.beginn)].map((z) => new Date(z).getTime()));
/**
 * Zu welchem Anruf gehoert die Meldung eines Telefons? `anrufe`: neuste zuerst. Klingeln mehrere Telefone, ist es ein Anruf.
 * Nimmt niemand ab, klingelt eine Warteschlaufe nach einer Pause erneut, mit neuer Kennung. Auch das bleibt derselbe Anruf.
 * Laeuft das Gespraech schon, ist es ein weiterer: Eine interne Nummer kann mehrere Leitungen haben.
 * Was erledigt ist, nimmt kein neues Klingeln auf: Es waere sonst nicht zu sehen.
 * Nichts gefunden: Bei «klingelt» ist es ein neuer Anruf, sonst eines der eigenen Gespraeche nach aussen.
 */
export function findeAnruf(anrufe, { telefon, ereignis, nummer, kennung }, jetzt) {
  const neu = ereignis === 'klingelt';
  const eigener = anrufe.find((a) => { const g = a.geraete[telefon];
    return g && (kennung ? g.kennung === kennung && !(neu && g.stand === 'beendet') : g.stand !== 'beendet' && (!neu || a.nummer === nummer)); });
  return eigener ?? (neu ? anrufe.find((a) => klingeltWeiter(a, telefon, nummer, kennung, jetzt)) : undefined);
}
function klingeltWeiter(a, telefon, nummer, kennung, jetzt) {
  const g = a.geraete[telefon], ruhe = jetzt - zuletztGeklingelt(a);
  if (!a.beendet && !g && kennung && Object.values(a.geraete).some((x) => x.kennung === kennung)) return true;
  if (a.nummer !== nummer) return false;
  // Abgenommen, waehrend das andere Telefon noch zu klingeln beginnt
  if (a.angenommen) return !a.beendet && jetzt - new Date(a.angenommen) <= 3 * SEKUNDE && (nummer ? g?.stand !== 'verbunden' : !g && ruhe < 5 * SEKUNDE);
  if (a.erledigt) return !a.beendet && !g && ruhe < 5 * SEKUNDE;
  if (a.beendet) return jetzt - new Date(a.beendet) <= PAUSE && Boolean(nummer || !a.einsatz_id);
  // Ohne Nummer koennen es zwei Personen sein: nur zusammen, wenn die Telefone gleichzeitig beginnen
  return nummer ? ruhe <= KLINGELDAUER : g?.stand !== 'klingelt' && ruhe < 5 * SEKUNDE;
}

/** Der Anruf nach der Meldung. `anruf` fehlt bei einem neuen. */
export function melde(anruf, { telefon, name, ereignis, nummer, kennung }, jetzt) {
  const a = { nummer, beginn: jetzt, angenommen: null, beendet: null, platz: null, ...anruf, geraete: { ...anruf?.geraete } }, bisher = a.geraete[telefon];
  if (ereignis === 'klingelt') {
    if (bisher && bisher.stand !== 'beendet' && (!kennung || bisher.kennung === kennung)) return a; // doppelt gemeldet
    a.geraete[telefon] = { kennung, stand: 'klingelt', seit: jetzt, runde: (bisher?.runde ?? 0) + 1 };
    if (!a.angenommen) a.beendet = null;
    return a;
  }
  a.geraete[telefon] = { ...bisher, stand: ereignis === 'verbunden' ? 'verbunden' : 'beendet' };
  const staende = Object.values(a.geraete).map((g) => g.stand);
  if (ereignis === 'verbunden') Object.assign(a, { angenommen: a.angenommen ?? jetzt, platz: name, beendet: null });
  else if (a.angenommen ? !staende.includes('verbunden') : staende.every((s) => s === 'beendet')) a.beendet ??= jetzt;
  return a;
}
/** Was davon ins Journal des Einsatzes gehoert. «Nicht angenommen» nur nach der ersten Runde der Warteschlaufe. */
export function meldetext(vorher, a) {
  if (a.angenommen && !vorher.angenommen) return `Anruf von ${anzeige(a.nummer)} angenommen`;
  if (a.beendet && !vorher.beendet && !a.angenommen && !Object.values(a.geraete).some((g) => g.runde > 1)) return `Anruf von ${anzeige(a.nummer)} nicht angenommen`;
  return null;
}

/** Meldet ein Telefon das Ende nicht (Stromausfall), gilt der Anruf zwei Minuten nach dem letzten Klingeln als verpasst. */
export const anrufstand = (a, jetzt) => (a.angenommen ? (a.beendet ? 'beendet' : 'verbunden') : a.beendet || jetzt - zuletztGeklingelt(a) > KLINGELDAUER ? 'verpasst' : 'klingelt');
export const fuerLage = (a, jetzt) => ({ id: a.id, nummer: a.nummer, beginn: a.beginn, platz: a.platz, einsatz_id: a.einsatz_id, automatisch: a.automatisch, erledigt: Boolean(a.erledigt), stand: anrufstand(a, jetzt) });

/**
 * Einsatz, zu dem ein neuer Anruf von selbst gehoert: der einzige laufende mit derselben Nummer, aus der App oder von einem frueheren Anruf.
 * Wartet noch ein Notruf mit dieser Nummer, gehoert der Anruf zu ihm und kommt mit ihm zum Einsatz.
 */
export function einsatzZu(nummer, notrufe, anrufe, laufend) {
  if (!nummer || notrufe.some((n) => !n.einsatz_id && rufnummer(n.telefon) === nummer)) return null;
  const ids = einsaetzeZu(nummer, notrufe, anrufe, laufend);
  return ids.length === 1 ? ids[0] : null;
}
export const einsaetzeZu = (nummer, notrufe, anrufe, laufend) => (!nummer ? [] : laufend.filter((id) =>
  notrufe.some((n) => n.einsatz_id === id && rufnummer(n.telefon) === nummer) || anrufe.some((a) => a.einsatz_id === id && a.nummer === nummer)));

const WIE = { klingelt: () => 'klingelt', verbunden: (a) => `angenommen, ${a.platz}`, beendet: (a) => `angenommen, ${a.platz}`, verpasst: () => 'nicht angenommen' };
/** Anruf im Journal. */
export const anruftext = (a, jetzt) => `Anruf von ${anzeige(a.nummer)} um ${uhrKurz(a.beginn).slice(-5)} (${WIE[anrufstand(a, jetzt)](a)})`;
