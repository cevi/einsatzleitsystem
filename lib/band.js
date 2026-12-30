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
