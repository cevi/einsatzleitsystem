// Gemeinsam fuer Server, Oberflaeche und Filme
import { Fehler } from './fehler.js';

/** [Buchstabe, Bezeichnung, wonach fragen]. «A» gehoert zu den Allergien im Kopf des Falls, damit es nur einen Stand gibt. */
export const SAMPLER = [
  ['S', 'Symptome', 'Beschwerden: wo, wie stark, seit wann?'],
  ['A', 'Allergien', 'Medikamente, Insekten, Nahrungsmittel, Latex'],
  ['M', 'Medikamente', 'Dauermedikation, Reserve, heute eingenommen'],
  ['P', 'Patientengeschichte', 'Vorerkrankungen, Operationen, Spitalaufenthalte'],
  ['L', 'Letzte Mahlzeit u.a.', 'Mahlzeit, Getränk, Stuhlgang, Menstruation, Impfung'],
  ['E', 'Ereignis', 'Was ist passiert, was ging voraus?'],
  ['R', 'Risikofaktoren', 'z.B. Rauchen, Alkohol, Schwangerschaft, Reise'],
];
/** «keine» heisst keine bekannt und darf nicht wie eine Allergie erscheinen. */
export const liesAllergien = (text) => (/^(-|–|nein|nichts|keine?( bekannte?n?)?( allergien?)?( bekannt)?)[.!]?$/i.test(text.trim()) ? '' : text.trim());
/** Auch fuer aeltere Eintraege, in denen noch «keine» als Text steht. null = nicht erfragt. */
export const keineAllergien = (allergien) => allergien != null && !liesAllergien(allergien);
const allergietext = (a) => (a == null ? 'noch nicht erfasst' : a || 'keine bekannt');

/** Letzte Angabe je Buchstabe: { S: { wert, zeit } }. Was zuletzt eingetragen wurde, gilt. */
export function samplerstand(protokoll) {
  const stand = {};
  for (const l of protokoll.filter((x) => x.art === 'sampler').sort((a, b) => a.id - b.id)) for (const w of l.werte ?? []) {
    if (w.wert) stand[w.schluessel] = { wert: w.wert, zeit: l.geschehen ?? l.zeit }; else delete stand[w.schluessel];
  }
  return stand;
}

/** `b.antworten` nennt nur geaenderte Buchstaben, `A: ''` heisst keine bekannt. Liefert die Werte, den Text und bei «A» die neuen Allergien. */
export function liesSampler(b, stand, allergien) {
  const antworten = b.antworten ?? {}, werte = [], zeilen = [];
  if (typeof antworten !== 'object' || Object.entries(antworten).some(([k, v]) => !SAMPLER.some(([s]) => s === k) || typeof v !== 'string')) throw new Fehler(400, 'Ungültige Angaben');
  let neueAllergien;
  for (const [schluessel, name] of SAMPLER) {
    if (!Object.hasOwn(antworten, schluessel)) continue;
    const neu = schluessel === 'A' ? liesAllergien(antworten.A) : antworten[schluessel].trim(), hoechstens = schluessel === 'A' ? 500 : 2000;
    if (neu.length > hoechstens) throw new Fehler(400, `${name}: Text ist zu lang (höchstens ${hoechstens} Zeichen)`);
    if (neu === (schluessel === 'A' ? allergien : stand[schluessel]?.wert ?? '')) continue;
    if (schluessel === 'A') { neueAllergien = neu; zeilen.push(`A ${name}: ${allergien == null ? '' : `${allergietext(allergien)} → `}${allergietext(neu)}`); }
    else zeilen.push(`${schluessel} ${name}: ${neu || 'Angabe entfernt'}`);
    werte.push({ schluessel, name, typ: 'text', einheit: '', wert: schluessel === 'A' ? allergietext(neu) : neu });
  }
  if (!werte.length) throw new Fehler(400, 'Bitte mindestens eine Angabe erfassen oder ändern');
  return { werte, text: zeilen.join('\n'), allergien: neueAllergien };
}
