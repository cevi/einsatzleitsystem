import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Fehler } from './fehler.js';

// Regeln fuer Einstellungen, gleich beim Bearbeiten und beim Einlesen einer Datei
export const istIcon = (name) => /^[a-z0-9-]+$/.test(name ?? '') && existsSync(join(process.cwd(), 'public/lucide', `${name}.svg`));
export const icon = (name) => {
  if (!istIcon(name)) throw new Fehler(400, 'Unbekanntes Icon');
  return name;
};

/** [Typ, Inhalt] aus einer data:-Adresse. */
export function logobild(datei) {
  const [, typ, daten] = /^data:(image\/(?:svg\+xml|png|jpeg|webp));base64,([A-Za-z0-9+\/=]+)$/.exec(datei ?? '') ?? [];
  if (!typ) throw new Fehler(400, 'Das Logo muss SVG, PNG, JPEG oder WebP sein');
  const bild = Buffer.from(daten, 'base64');
  if (bild.length > 512000) throw new Fehler(400, 'Das Logo darf höchstens 500 KB gross sein');
  return [typ, bild];
}

/** Tabellen ohne Schema liegen in "einsatz". */
export const voll = (tabelle) => (tabelle.includes('.') ? tabelle : `einsatz.${tabelle}`);

/** Ohne freien Status liesse sich kein Patient mehr einem Raum zuordnen. */
export async function freierStatus(q) {
  if (!(await q("SELECT 1 FROM medizin.raumstatus WHERE kategorie='frei' LIMIT 1")).length) throw new Fehler(409, 'Mindestens ein Status der Kategorie «Frei» muss bleiben');
}

/** Ohne waehlbaren Eintrag liesse sich kein Einsatz mehr eroeffnen oder abschliessen und niemand entlassen. */
export async function mindestensEine(q, tabelle) {
  if (!(await q(`SELECT 1 FROM ${voll(tabelle)} WHERE aktiv LIMIT 1`)).length) throw new Fehler(409, 'Mindestens ein Eintrag muss sichtbar bleiben');
}
