// Die erfundenen Lagerwochen sind in sich stimmig, egal wann man sie anlegt. Ohne Server und Datenbank: npm run test:testdaten
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { erfinde } from '../lib/testdaten.js';

const STAMM = { ...JSON.parse(fs.readFileSync('app/anleitung/stammdaten.json', 'utf8')), einheiten: [], raeume: [] };
const ms = (x, sonst = Infinity) => (x ? +new Date(x) : sonst);
let n = 0;
const ok = (wert, soll, was) => { assert.deepEqual(wert, soll, was); console.log(`ok ${++n} ${was}`); };
// Mittag, Nacht der Zeitumstellung, kurz nach Mitternacht, Morgen und Abend
for (const jetzt of ['2027-05-01T12:00:00Z', '2027-03-28T03:30:00Z', '2027-02-10T23:20:00Z', '2027-04-01T06:05:00Z', '2027-06-10T18:00:00Z']) {
  const nun = ms(jetzt), d = erfinde(STAMM, new Date(jetzt)), falsch = [];
  const pruefe = (stimmt, was) => { if (!stimmt) falsch.push(was); };
  for (const zeit of JSON.stringify(d).match(/\d{4}-\d\d-\d\dT[\d:.]+Z/g)) pruefe(ms(zeit) <= nun, `Zukunft ${zeit}`);
  const proEinheit = Map.groupBy(d.dispositionen, (x) => x.einheit), proPatient = Map.groupBy(d.besuche, (b) => b.patient_id);
  for (const [name, liste] of proEinheit) liste.sort((a, b) => ms(a.von) - ms(b.von)).forEach((x, i) => pruefe(!i || ms(liste[i - 1].bis) <= ms(x.von), `${name} in zwei Einsätzen`));
  for (const e of d.einsaetze) for (const j of d.journal.filter((x) => x.einsatz_id === e.id)) pruefe(ms(j.zeit) >= ms(e.eroeffnet) && ms(j.zeit) <= ms(e.geschlossen), `Journal ausserhalb von Einsatz ${e.id}`);
  for (const b of d.besuche) { const z = [b.zeit, b.gesichtet, b.behandelt, b.beendet].filter(Boolean).map((x) => ms(x)); pruefe(z.every((x, i) => !i || z[i - 1] <= x), `Besuch von Patient ${b.patient_id}`); }
  for (const p of d.patienten) { const letzter = proPatient.get(p.id).at(-1); pruefe(p.geschlossen === letzter.beendet && p.sichtung === letzter.sichtung, `Patient ${p.id} passt nicht zum letzten Besuch`); }
  for (const l of d.protokoll) pruefe(ms(l.zeit) >= ms(d.patienten[l.patient_id - 1].eroeffnet), `Protokoll vor der Aufnahme von Patient ${l.patient_id}`);
  // nie mehr Personen in einem Raum, als er Plaetze hat: nachgezaehlt aus dem Protokoll
  for (const r of d.raeume_neu) {
    const drin = d.protokoll.filter((l) => l.text === `Wartezimmer → ${r.name}`).map((l) => { const b = proPatient.get(l.patient_id).find((x) => x.behandelt === l.zeit); return [ms(l.zeit), ms(b.beendet)]; });
    for (const [von] of drin) pruefe(drin.filter(([a, b]) => a <= von && b > von).length <= r.plaetze, `${r.name} überbelegt`);
  }
  ok(falsch.slice(0, 5), [], `Stimmig am ${jetzt}: ${d.einsaetze.length} Einsätze, ${d.patienten.length} Patienten`);
  ok([d.einsaetze.filter((e) => !e.geschlossen).length, d.notrufe.filter((x) => !x.einsatz_id).length, d.patienten.filter((p) => !p.geschlossen).length], [3, 2, 9], 'Genau die Lage von jetzt ist offen');
}
