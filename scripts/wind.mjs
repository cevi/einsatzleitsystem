// Haelt die Windwerte aktuell. scripts/start.sh startet es als eigenen Prozess neben dem Server.
// Messwerte gibt es alle 10 Minuten, eine Prognose jede Stunde. Die Station waehlt die Administration. Einmal ausfuehren: npm run wind -- --einmal
import { messwerte, prognose, station, stationen } from '../lib/wetter.js';

const MINUTE = 60_000, einmal = process.argv.includes('--einmal');
const zuletzt = {}; // jede Stoerung nur einmal melden, nicht alle zwei Minuten
const versuche = async (was, tue) => {
  try { const r = await tue(); if (zuletzt[was] !== 'ok') console.log(`${was}: aktuell`); zuletzt[was] = 'ok'; return r; }
  catch (e) { if (zuletzt[was] !== e.message) console.error(`${was}:`, e.message); zuletzt[was] = e.message; return undefined; }
};
let kuerzel, marke, lauf, naechste = 0, listeAb = 0;
for (;;) {
  const s = await versuche('Messstation', station);
  if (s && s.kuerzel !== kuerzel) { ({ kuerzel, lauf } = s); marke = undefined; naechste = 0; }
  if (s) marke = await versuche('Windwerte', () => messwerte(s, undefined, marke));
  if (Date.now() >= listeAb && await versuche('Liste der Messstationen', stationen)) listeAb = Date.now() + 24 * 60 * MINUTE;
  if (s && Date.now() >= naechste) {
    lauf = (await versuche('Windprognose', () => prognose(s, undefined, lauf))) || lauf;
    // bis zum naechsten Lauf warten, danach alle 10 Minuten nachsehen
    naechste = Math.max(Date.now() + 10 * MINUTE, lauf ? +lauf + 65 * MINUTE : 0);
  }
  if (einmal) process.exit(Object.values(zuletzt).every((x) => x === 'ok') ? 0 : 1);
  // eine neu gewaehlte Station soll nach wenigen Sekunden Werte zeigen
  for (const bis = Date.now() + 2 * MINUTE; Date.now() < bis;) {
    await new Promise((r) => setTimeout(r, 5_000));
    if ((await station().catch(() => null))?.kuerzel !== kuerzel) break;
  }
}
