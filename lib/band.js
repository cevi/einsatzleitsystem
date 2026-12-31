const EINSTELLEN = 'Bitte nochmals hinhalten. Bleibt es dabei, den Leser auf «UID hexadezimal, 7 Byte» einstellen.';

/**
 * Nummer eines Armbands (NTAG213: 7 Byte, 14 Hex-Zeichen, NXP beginnt immer mit 04) aus der Ausgabe eines Lesers.
 * Trennzeichen sind erlaubt, z.B. 04:A1:B2:... Je nach Tastaturbelegung kommen sie als é oder ' an.
 * Liefert { uid } oder { fehler } mit einem Text fuer die Person am PC.
 */
export function liesBand(text) {
  const roh = String(text ?? ''), uid = roh.replace(/[^0-9a-f]/gi, '').toUpperCase();
  if (!roh.trim()) return { fehler: 'Bitte zuerst das Armband auslesen.' };
  if (/[g-z]/i.test(roh)) return { fehler: `Das ist keine Armbandnummer. ${EINSTELLEN}` };
  if (uid.length === 8) return { fehler: `Der Leser liefert nur die kurze Nummer mit 8 statt 14 Zeichen. ${EINSTELLEN}` };
  if (uid.length > 14 && /^\d+$/.test(uid)) return { fehler: `Der Leser liefert die Nummer als Dezimalzahl. ${EINSTELLEN}` };
  if (uid.length !== 14) return { fehler: `Die Armbandnummer hat 14 Zeichen, gelesen wurden ${uid.length}. ${EINSTELLEN}` };
  if (!uid.startsWith('04') && uid.endsWith('04')) return { fehler: `Der Leser liefert die Nummer rückwärts. ${EINSTELLEN}` };
  return { uid };
}

/** «Anna» und «Anna Muster» koennen dieselbe Person sein, «Unbekannt» jede. */
const gleicherName = (a, b) => {
  const woerter = (n) => String(n ?? '').toLowerCase().split(/[\s/]+/).filter(Boolean), x = woerter(a), y = woerter(b);
  return [a, b].includes('Unbekannt') || x.every((w) => y.includes(w)) || y.every((w) => x.includes(w));
};
const letzter = (faelle) => faelle.find((f) => !f.geschlossen) ?? faelle[0];

/**
 * Ein Band kann die Person wechseln. Darum nennt das System zuerst, auf wen die Faelle zum Band lauten, und fragt nach.
 * `liste`: wem das Band laut Personenliste gehoert, nur wenn das jemand anderes ist.
 */
export function personenfrage(faelle, eintrag) {
  const f = letzter(faelle), kurz = ({ name, geburtsdatum, hof }) => ({ name, geburtsdatum, hof });
  return { id: f.id, ...kurz(f), geschlossen: f.geschlossen, liste: eintrag && !gleicherName(eintrag.name, f.name) ? kurz(eintrag) : null };
}
/** Name, Geburtsdatum und Hof fuer den neuen Fall, null wenn der Name zu erfassen ist. */
export function bandperson(faelle, eintrag, andere) {
  const f = letzter(faelle), passt = eintrag && (!f || gleicherName(eintrag.name, f.name));
  if (andere) return (!passt && eintrag) || null; // die Personenliste nennt noch die bisherige Person
  return (passt ? eintrag : f) ?? null;
}
