// Gegen einen laufenden Server mit frischer Datenbank samt Testdaten: npm run test:anleitungen
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ARZNEIMITTEL from '../app/anleitung/arzneimittel.json' with { type: 'json' };
import { beispielserver } from '../app/anleitung/beispiel.js';
import { MODULE, passt, teile, vonFrueher } from '../lib/adressen.js';
import { ANLEITUNGEN, AUSGANGSLAGE, FILME, THEMEN } from '../lib/anleitungen.js';
import { speichere } from '../lib/arzneimittel.js';
import { feldzeit } from '../lib/zeit.js';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
async function call(pfad, { cookie, body, token } = {}) {
  const res = await fetch(`${BASE}/api/${pfad}`, {
    method: body ? 'POST' : 'GET',
    headers: { ...(body && { 'content-type': 'application/json' }), ...(cookie && { cookie }), ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: res.status === 204 ? {} : await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
let n = 0;
const ok = (wert, soll, was) => { assert.deepEqual(wert, soll, was); console.log(`ok ${++n} ${was}`); };

// Anleitungen: vollstaendig, und der Beispiel-Server der Filme verhaelt sich wie der echte
const adminSeiten = [...fs.readFileSync('app/admin.js', 'utf8').match(/const MENUE = \[[^]*?\n\];/)[0].matchAll(/\['([a-z]+)', '/g)].map((m) => m[1]);
ok([adminSeiten.length > 10, adminSeiten.filter((id) => !THEMEN.some((t) => t.pfad === `admin/${id}`))], [true, []], 'Jede Seite der Administration hat eine Anleitung');
ok(THEMEN.filter((t) => !t.titel || !t.text || !t.schritte.length || t.schritte.some((s) => !s.text) || !fs.existsSync(`public/lucide/${t.icon}.svg`)).map((t) => t.pfad), [], 'Anleitungen sind vollständig');
ok([new Set(THEMEN.map((t) => t.pfad)).size, ANLEITUNGEN.length], [THEMEN.length, 5], 'Jedes Thema kommt einmal vor');
ok(FILME.filter((t) => !t.schritte.some((s) => s.tu)).map((t) => t.pfad), [], 'Jeder Film hat eine Handlung');
ok(FILME.filter(({ film: { adresse, rolle } }) => { const [seite, unter] = teile(adresse);
  return !passt(adresse, rolle) || (seite === 'admin' ? !adminSeiten.includes(unter) : !MODULE[seite] && !['karte', 'wind', 'foto', 'uebergabe'].includes(seite)); }).map((t) => t.pfad), [], 'Jeder Film spielt auf einer Seite, die es gibt');
ok(adminSeiten.filter((id) => !['', null, `/admin/${id}`].includes(vonFrueher(`#${id}`))), [], 'Alte Lesezeichen der Administration führen auf dieselbe Seite');

await speichere(ARZNEIMITTEL, { mindestens: 1 }); // dasselbe kleine Verzeichnis wie in den Filmen
const cookies = {};
for (const rolle of ['ez', 'nfz', 'admin']) cookies[rolle] = (await call('login', { body: { name: 'Test', rolle } })).cookie;
const beispiel = beispielserver('ez', 'Test');
// Die Filme melden Anrufe mit der Nummer des Telefons, in echt steht dessen Schluessel in der Adresse
const melde = async ({ telefonId, ereignis, nummer = '', kennung = '' }) => { const t = (await call('admin/stammdaten', { cookie: cookies.admin })).data.telefone.find((x) => x.id === telefonId);
  return call(`v1/anrufe/${ereignis}?${new URLSearchParams({ k: t.schluessel, n: nummer, c: kennung })}`); };
const beide = async (pfad, body) => {
  const res = pfad === 'v1/anrufe' ? await melde(body) : await call(pfad, { cookie: cookies[pfad.split('/')[0]], body, token: pfad.startsWith('v1/') && 'dev-token' });
  let hier; try { hier = beispiel.antworte(pfad, body && structuredClone(body)); } catch (e) { hier = { fehler: e.message }; }
  return [res.data, JSON.parse(JSON.stringify(hier))];
};
const vor = (min) => feldzeit(Date.now() - min * 60_000), PDF = `data:application/pdf;base64,${Buffer.from('%PDF-1.4').toString('base64')}`;
// «anruf-app» baut dieselbe Lage nochmals auf wie Filme davor
const befehle = [...[...AUSGANGSLAGE, ...FILME.filter((t) => t.id !== 'anruf-app').flatMap((t) => t.film.vorher ?? [])].filter(([was]) => was !== 'zeit'),
  ['v1/notrufe', { externalId: 'b1', fallnummer: 'F-1', name: 'Beat', telefon: '079', text: 'Hilfe', lat: 46.5, lng: 8.3, genauigkeit: 12 }],
  ['ez/einsatzNeu', { felder: { 1: 'Sturz', 2: '1', 3: 'Auftrag', 4: 'Kirche', 5: '1' }, einheiten: [1], notrufId: 1 }],
  ['v1/notrufe', { externalId: 'b2', fallnummer: 'F-2', name: 'Cora', telefon: '078', text: 'Auch gesehen', lat: 46.5, lng: 8.3, genauigkeit: 9 }],
  ['ez/notrufLoesen', { einsatzId: 3, notrufId: 1 }], ['ez/notrufZuordnen', { einsatzId: 3, notrufId: 3 }], ['ez/notrufZuordnen', { einsatzId: 3, notrufId: 3 }], ['ez/notrufLoesen', { einsatzId: 3, notrufId: 3 }], ['ez/notrufZuordnen', { einsatzId: 3, notrufId: 3 }],
  ...[['klingelt', '079', 'b'], ['klingelt', '+41 79 111 11 11', 'c'], ['verbunden', '', 'c'], ['beendet', '', 'c'], ['klingelt', 'anonymous', 'd'], ['verpasst', '', 'd'], ['klingelt', '0792222222', 'e'], ['verbunden', '', 'aussen']].map(([ereignis, nummer, kennung]) => ['v1/anrufe', { telefonId: 1, ereignis, nummer, kennung }]),
  ['ez/anrufErledigen', { anrufId: 1 }], ['ez/anrufErledigen', { anrufId: 1 }], ['ez/anrufZuordnen', { anrufId: 2, einsatzId: 3 }], ['ez/anrufZuordnen', { anrufId: 2, einsatzId: 3 }], ['ez/anrufLoesen', { anrufId: 2, einsatzId: 3 }], ['ez/anrufErledigen', { anrufId: 3 }], ['ez/einsatzNeu', { felder: { 1: 'Vom Telefon', 2: '1' }, anrufId: 4 }], ['v1/anrufe', { telefonId: 1, ereignis: 'klingelt', nummer: '0792222222', kennung: 'f' }],
  ['ez/einsatzNeu', { felder: { 1: 'Ohne Art' } }], ['ez/disponieren', { einsatzId: 2, einheitId: 1 }], ['ez/disponieren', { einsatzId: 2, einheitId: 3 }],
  ['ez/status', { einheitId: 3, statusId: 4 }], ['ez/status', { einheitId: 3, statusId: 1 }], ['ez/standort', { einsatzId: 2, lat: 46.501, lng: 8.299 }],
  ['ez/journal', { einsatzId: '', text: 'Allgemein' }], ['ez/patientAnmelden', { einsatzId: 3, einschaetzung: '' }], ['ez/abschliessen', { einsatzId: 2, abschlussartId: 2 }],
  ['nfz/patientNeu', { anmeldungId: 1, uid: '04112233445566' }], ['nfz/patientNeu', { uid: '04112233445566' }], ['nfz/patientNeu', { uid: 'xyz' }], ['nfz/patientNeu', { uid: '04FFFFFFFFFFFF' }],
  ['nfz/patientNeu', { uid: '04A1B2C3D4E5F6' }], ['nfz/wiederoeffnen', { patientId: 1, anliegen: 'Verband' }], ['nfz/kommtNicht', { anmeldungId: 2 }],
  ['nfz/patientNeu', { ohneBand: true, name: 'Dora', anliegen: 'Kopfweh' }], ['nfz/armband', { patientId: 5, uid: '04C0A100000009' }], ['nfz/anliegen', { patientId: 5, anliegen: 'Fieber' }],
  ['nfz/sichtung', { patientId: 5, sichtung: 1 }], ['nfz/sichtung', { patientId: 5, sichtung: 1 }], ['nfz/verlegen', { patientId: 5, raumId: 3 }], ['nfz/verlegen', { patientId: 2, raumId: 3 }], ['nfz/raumstatus', { raumId: 1, statusId: 1 }],
  ['nfz/eintrag', { patientId: 5, art: 'befund', text: 'Befund' }], ['nfz/eintrag', { patientId: 5, art: 'vitalwerte', werte: { 1: '110/70', 3: '38,4', 4: '96' } }],
  ['nfz/allergien', { patientId: 5, allergien: 'Penicillin' }], ['nfz/allergien', { patientId: 5, allergien: 'Penicillin' }], ['nfz/allergien', { patientId: 3, allergien: '' }],
  ['nfz/lagerNeu', { arzneimittelId: '58941-1' }], ['nfz/lagerNeu', { name: 'Traubenzucker', wirkstoff: '', staerke: '5 g' }], ['nfz/lagerNeu', { arzneimittelId: '58941-1' }], ['nfz/lagerSpeichern', { id: 6, staerke: '10 mg', bemerkung: 'Schrank 2', vorraetig: 'on' }], ['nfz/lagerSpeichern', { id: 2, staerke: '', bemerkung: '' }],
  ['nfz/eintrag', { patientId: 5, art: 'medikament', lagerId: 6, menge: '1', einheit: 'Tablette', weg: 'oral', text: 'nach dem Essen' }], ['nfz/eintrag', { patientId: 5, art: 'medikament', arzneimittelId: '53571-1', menge: '2,5', einheit: 'ml', weg: 'intravenös', text: '' }],
  ['nfz/eintrag', { patientId: 5, art: 'medikament', lagerId: 6, menge: 'x', einheit: 'Tablette', weg: 'oral' }], ['nfz/eintrag', { patientId: 5, art: 'medikament', text: 'Tee' }], ['nfz/lagerEntfernen', { id: 7 }],
  ['nfz/eintrag', { patientId: 5, art: 'massnahme', text: 'Früher', zeitpunkt: vor(30) }], ['nfz/eintrag', { patientId: 5, art: 'massnahme', text: 'Später', zeitpunkt: vor(-30) }], ['nfz/dokument', { patientId: 5, text: 'Bericht', datei: PDF, zeitpunkt: vor(10) }],
  ['nfz/sampler', { patientId: 5, antworten: { S: 'Husten', A: '', M: 'keine' } }], ['nfz/sampler', { patientId: 5, antworten: { S: '', A: 'Penicillin', M: 'keine' }, zeitpunkt: vor(5) }], ['nfz/sampler', { patientId: 5, antworten: { M: 'keine' } }],
  ['nfz/sauerstoffNeu', { patientId: 5, art: 'Nasenbrille', liter: '2,5', beginn: vor(40), ende: vor(20) }], ['nfz/sauerstoffNeu', { patientId: 5, art: 'Vernebler', liter: '6' }], ['nfz/sauerstoffNeu', { patientId: 5, art: 'Maske mit Reservoir', liter: '10', beginn: vor(15) }], ['nfz/sauerstoffNeu', { patientId: 5, art: 'Zelt', liter: '1' }],
  ['nfz/sauerstoffAendern', { patientId: 5, id: 3, version: 1, art: 'Maske ohne Reservoir', liter: '6', beginn: vor(16), zeitpunkt: vor(8) }], ['nfz/sauerstoffAendern', { patientId: 5, id: 3, version: 1, art: 'Vernebler', liter: '6', beginn: vor(16) }], ['nfz/sauerstoffBeenden', { patientId: 5, id: 2 }], ['nfz/sauerstoffBeenden', { patientId: 5, id: 2 }],
  ['nfz/infusionNeu', { patientId: 5, zugang: 'i.v.', ort: 'Hand', seite: 'links', loesung: 'nichts', beginn: vor(30) }], ['nfz/infusionNeu', { patientId: 5, zugang: 'i.o.', ort: 'Sonstiges', ort_text: 'Brustbein', loesung: 'NaCl 0.9%' }], ['nfz/infusionNeu', { patientId: 5, zugang: 'i.v.', ort: 'Hand', loesung: 'nichts' }],
  ['nfz/infusionAendern', { patientId: 5, id: 2, version: 1, zugang: 'i.v.', ort: 'Unterarm', seite: 'rechts', loesung: 'Ringerfundin', beginn: vor(30), ende: vor(3), zeitpunkt: vor(20) }], ['nfz/allergien', { patientId: 5, allergien: 'keine' }], ['nfz/uebergabeprotokoll', { patientId: 5, an: 'Rettung', ziel: 'Spital', text: '' }],
  ['nfz/entlassen', { patientId: 5, grundId: 2, text: 'Kontrolle' }], ['nfz/grundKorrigieren', { patientId: 5, grundId: 1, begruendung: 'Vertippt' }], ['nfz/patientNeu', { uid: '04C0A100000009', neuerFall: true, anliegen: 'Husten' }],
  ['admin/stichwortSpeichern', { name: 'Vermisst', artId: 2, prio: 1 }], ['admin/sichtungsstufeSpeichern', { id: 4, name: 'Normal', farbe: '#112233', wartezeit: '60', reevaluation: '', beschreibung: 'x' }], ['admin/kompetenzenSpeichern', { zugaenge: 'on' }], ['nfz/eintrag', { patientId: 2, art: 'medikament', text: 'Tee' }], ['admin/wartezeitWarnungSpeichern', { prozent: '70' }], ['admin/zuordnungSpeichern', { rolle: 'admin', gruppeId: '1234', gruppeName: 'Ressort Sicherheit', cevidbRolle: '', einsatzmittel: 'on' }], ['admin/messstationSpeichern', { kuerzel: 'ULR' }], ['admin/windSpeichern', { ab2: '25', ab3: '55', ab4: '75', ab5: '95' }], ['admin/veranstaltungSpeichern', { beginn: '2027-07-19', ende: '2027-07-30' }], ['admin/feldOrdnen', { ids: [1, 4, 2, 3, 5, 6, 7] }], ['admin/raumSpeichern', { name: 'Liegezelt', typId: 4, plaetze: 4 }],
];
// Zeiten, Verfasser und Listenreihenfolge duerfen abweichen, sonst nichts, was die Filme zeigen
const gleich = (wert) => (Array.isArray(wert) ? wert.map(gleich).sort((a, b) => (a?.id ?? 0) - (b?.id ?? 0))
  : wert && typeof wert === 'object' ? Object.fromEntries(Object.entries(wert).filter(([k, v]) => v !== null && !['jetzt', 'zeit', 'geprueft', 'geaendert', 'geaendert_von', 'autor', 'eingang', 'zugeordnet', 'eroeffnet', 'seit', 'entlassen', 'zuletzt', 'beginn'].includes(k)).map(([k, v]) => [k, ['geschlossen', 'ende'].includes(k) ? Boolean(v) : gleich(v)]).sort(([a], [b]) => a.localeCompare(b))) : wert);
// Felder, die nur das Beispiel kennt, sieht die Oberflaeche nie
const ohneMehr = (film, echt) => (Array.isArray(film) && Array.isArray(echt) ? film.map((f, i) => ohneMehr(f, echt.find((e) => e?.id && e.id === f?.id) ?? echt[i]))
  : film && echt && typeof film === 'object' && typeof echt === 'object' ? Object.fromEntries(Object.entries(film).filter(([k]) => k in echt).map(([k, v]) => [k, ohneMehr(v, echt[k])])) : film);
const abweichungen = [];
const vergleiche = async (pfad, body, teil = (x) => x) => {
  const antworten = (await beide(pfad, body)).map(teil);
  const echt = gleich(antworten[0]), film = gleich(ohneMehr(antworten[1], antworten[0]));
  try { assert.deepEqual(film, echt); } catch (e) { abweichungen.push(`${pfad} ${body ? JSON.stringify(body) : ''}\n${e.message}`); }
};
for (const [pfad, body] of befehle) await vergleiche(pfad, body);
await vergleiche('ez/lage', undefined, ({ notrufe, weitereNotrufe, ersteNotrufe, anrufe, einsaetze, einheiten, status, formular, arten, abschlussarten, stichwoerter }) => ({ notrufe, weitereNotrufe, ersteNotrufe, anrufe, einsaetze, einheiten, status, formular: formular.map((f) => f.name), arten, abschlussarten, stichwoerter }));
await vergleiche('ez/journal?anzahl=100', undefined, ({ eintraege }) => eintraege.map((j) => [j.einsatz_id, j.text, j.automatisch]).slice(0, 20));
await vergleiche('ez/wind', undefined, (w) => [w.grenzen, w.station, Object.keys(w).filter((k) => k !== 'id').sort()]);
await vergleiche('nfz/uebersicht');
await vergleiche('nfz/lagerapotheke');
for (const suche of ['', 'x', 'paracetamol', 'cetirizine', 'Epinephrin', 'ibuprofen 400', '0,9', '100%']) await vergleiche(`nfz/arzneimittel?suche=${encodeURIComponent(suche)}`);
for (const id of [1, 2, 3, 4, 5, 6]) await vergleiche(`nfz/akte/${id}`);
if (abweichungen.length) console.log(abweichungen.join('\n\n'));
ok(abweichungen.length, 0, 'Der Beispiel-Server der Filme antwortet wie der echte Server');
