// Haelt das Arzneimittelverzeichnis aktuell. scripts/start.sh startet es als eigenen Prozess neben dem Server, damit das Einlesen die Einsatzzentrale nicht bremst.
// Swissmedic veroeffentlicht monatlich. Einmal ausfuehren: npm run arzneimittel -- --einmal
import { aktualisiere } from '../lib/arzneimittel.js';

const warte = (minuten) => new Promise((r) => setTimeout(r, minuten * 60_000));
for (;;) {
  let ok = true;
  try { console.log('Arzneimittelverzeichnis:', await aktualisiere()); } catch (e) { ok = false; console.error('Arzneimittelverzeichnis:', e.message); }
  if (process.argv.includes('--einmal')) process.exit(ok ? 0 : 1);
  await warte(ok ? 12 * 60 : 15);
}
