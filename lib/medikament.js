// Gemeinsam fuer Server, Oberflaeche und Filme
import { Fehler } from './fehler.js';

/** Einzahl und Mehrzahl. */
export const EINHEITEN = [['Tablette', 'Tabletten'], ['Kapsel', 'Kapseln'], ['Dragée', 'Dragées'], ['Beutel', 'Beutel'], ['Zäpfchen', 'Zäpfchen'], ['Tropfen', 'Tropfen'], ['Hub', 'Hübe'], ['ml', 'ml'],
  ['mg', 'mg'], ['µg', 'µg'], ['g', 'g'], ['I.E.', 'I.E.'], ['Ampulle', 'Ampullen'], ['Fertigspritze / Pen', 'Fertigspritzen / Pens'], ['Stück', 'Stück'], ['Anwendung', 'Anwendungen']];
export const WEGE = ['oral', 'sublingual', 'inhalativ', 'nasal', 'auf die Haut', 'ins Auge', 'ins Ohr', 'rektal', 'subkutan', 'intramuskulär', 'intravenös', 'anderer Weg'];

/** Fuer die Suche: ohne Gross- und Kleinschreibung und Akzente, «0,9» wie «0.9». */
export const normal = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\d),(?=\d)/g, '$1.');
export const suchwoerter = (text) => normal(String(text ?? '').slice(0, 100)).split(/\s+/).filter(Boolean);
export const vollerName = (m) => (m.staerke ? `${m.name} (${m.staerke})` : m.name);

/** Prueft Menge, Einheit und Weg. `mittel` stammt aus Lagerapotheke oder Verzeichnis, nie aus der Eingabe. */
export function liesGabe(mittel, b) {
  const menge = String(b.menge ?? '').trim().replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,3})?$/.test(menge) || !Number(menge)) throw new Fehler(400, `Menge: ${menge ? `«${menge}» ist keine gültige Zahl` : 'bitte erfassen'}`);
  const einheit = EINHEITEN.find(([k]) => k === b.einheit);
  if (!einheit) throw new Fehler(400, 'Bitte die Einheit wählen');
  if (!WEGE.includes(b.weg)) throw new Fehler(400, 'Bitte die Art der Verabreichung wählen');
  const gabe = `${Number(menge)} ${einheit[Number(menge) > 1 ? 1 : 0]}`, name = vollerName(mittel), bemerkung = b.text?.trim();
  return { text: `${name}: ${gabe}, ${b.weg}${bemerkung ? `. ${bemerkung}` : ''}`, medikament: { name, wirkstoff: mittel.wirkstoff, betaeubungsmittel: mittel.betaeubungsmittel, gabe, weg: b.weg } };
}
