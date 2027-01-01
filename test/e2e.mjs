// Gegen einen laufenden Server mit frischer Datenbank: npm test
import assert from 'node:assert/strict';
import { liesBand } from '../lib/band.js';
import { nummer, passt, vonFrueher } from '../lib/adressen.js';
import { ZUGEORDNET, aktionen, bereichVon } from '../lib/admin.js';
import { createSession, signieren } from '../lib/auth.js';
import { adminGruppenVon, bereicheAus, gescheitert, rollenAus, ziel } from '../lib/oauth.js';
import { nachLV95, plane } from '../lib/wmts.js';
import pg from 'pg';
import http from 'node:http';
import { deflateRawSync } from 'node:zlib';
import { aktualisiere, lies } from '../lib/arzneimittel.js';
import { feldzeit } from '../lib/zeit.js';
import { liesMesswerte, liesStationen, messwerte, prognose, station, stationen } from '../lib/wetter.js';
import { anzeige, meldeadresse, rufnummer, anrufstand, findeAnruf, kennungAus, melde } from '../lib/telefon.js';
import { LISTEN, WERTE } from '../lib/einstellungen.js';
import { beaufort, himmelsrichtung, windstufe } from '../lib/wind.js';

process.env.SESSION_SECRET ??= 'nur-lokal'; // wie in docker-compose.yml
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
async function call(pfad, { cookie, body, token } = {}) {
  const res = await fetch(`${BASE}/api/${pfad}`, {
    method: body ? 'POST' : 'GET',
    headers: { ...(body && { 'content-type': 'application/json' }), ...(cookie && { cookie }), ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: res.status === 204 ? {} : await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
const sitzungAus = (res) => res.headers.getSetCookie().find((c) => c.startsWith('els=')).split(';')[0];
let n = 0;
const ok = (wert, soll, was) => { assert.deepEqual(wert, soll, was); console.log(`ok ${++n} ${was}`); };

const ez = (await call('login', { body: { name: 'Eva EZ', rolle: 'ez' } })).cookie;
const nfz = (await call('login', { body: { name: 'Nils NFZ', rolle: 'nfz' } })).cookie;
const admin = (await call('login', { body: { name: 'Ada Admin', rolle: 'admin' } })).cookie;
const leitung = (await call('login', { body: { name: 'Lea Leitung', rolle: 'leitung' } })).cookie;
// Stammdaten ohne IDs, Einstellung ueber die Statusnummern: so sind zwei Staende vergleichbar
const startwerte = async () => {
  const s = (await call('admin/stammdaten', { cookie: admin })).data;
  const ohne = (l) => l.map(({ id, art_id, ...w }) => ({ ...w, art: s.arten.find((a) => a.id === art_id)?.name }));
  const nummer = (id) => s.status.find((x) => x.id === id).nummer;
  const raumname = (id) => s.raumstatus.find((x) => x.id === id).name;
  return { typen: ohne(s.typen), raumtypen: ohne(s.raumtypen), raumstatus: ohne(s.raumstatus), raumeinstellung: [raumname(s.raumeinstellung.status_belegung), raumname(s.raumeinstellung.status_verlassen), s.raumeinstellung.auslastung_gelb, s.raumeinstellung.auslastung_rot, s.raumeinstellung.medikamente, s.raumeinstellung.zugaenge], entlassungsgruende: ohne(s.entlassungsgruende), vitalfelder: ohne(s.vitalfelder), sichtungsstufen: s.sichtungsstufen, wartezeitWarnung: s.raumeinstellung.wartezeit_warnung, status: ohne(s.status), arten: ohne(s.arten), abschlussarten: ohne(s.abschlussarten), stichwoerter: ohne(s.stichwoerter), felder: ohne(s.felder),
    logos: s.eigeneLogos, einstellung: [nummer(s.einstellung.status_disposition), nummer(s.einstellung.status_abschluss), s.einstellung.beginn, s.einstellung.ende, s.einstellung.wind_ab2, s.einstellung.wind_ab3, s.einstellung.wind_ab4, s.einstellung.wind_ab5, s.einstellung.messstation] };
};
const frisch = await startwerte();
// Ganzes Journal, aelteste zuerst, ueber alle Seiten
const journalVon = async (cookie, rest = '&admin=1') => {
  const alle = [];
  for (let seite = 1; ; seite++) {
    const { eintraege, total } = (await call(`ez/journal?anzahl=100&seite=${seite}${rest}`, { cookie })).data;
    alle.push(...eintraege);
    if (!eintraege.length || alle.length >= total) return alle.reverse();
  }
};
const lageEz = async () => ({ ...(await call('ez/lage', { cookie: ez })).data, journal: await journalVon(ez) });
const statusId = Object.fromEntries((await lageEz()).status.map((s) => [s.nummer, s.id]));
const felder = Object.fromEntries((await lageEz()).formular.map((f) => [f.schluessel, f.id]));
const arten = Object.fromEntries((await lageEz()).arten.map((a) => [a.name, String(a.id)]));
const HILFE = arten['Allg. Hilfe'];
const neuerEinsatz = (werte, rest) => call('ez/einsatzNeu', { cookie: ez, body: { felder: Object.fromEntries(Object.entries(werte).map(([k, w]) => [felder[k] ?? k, w])), ...rest } });

const notruf = { externalId: 'chat-1', fallnummer: 'TEST-001', name: 'Testperson', lat: 47.1, lng: 8.1 };
ok((await call('v1/notrufe', { body: notruf, token: 'falsch' })).status, 401, 'Notruf ohne gültiges Token abgelehnt');
const a = await call('v1/notrufe', { body: notruf, token: 'dev-token' });
const b = await call('v1/notrufe', { body: { ...notruf, genauigkeit: 12 }, token: 'dev-token' });
ok(a.data.id, b.data.id, 'Doppelt gesendeter Notruf ergibt nur einen');

const e = (await neuerEinsatz({ stichwort: 'Sturz', art: arten['Sanität'], prio: '2', melder: 'Testperson' }, { notrufId: a.data.id })).data.id;
ok((await call('ez/disponieren', { cookie: ez, body: { einsatzId: e, einheitId: 1 } })).status, 200, 'Einheit disponiert');
ok((await call('ez/disponieren', { cookie: ez, body: { einsatzId: e, einheitId: 1 } })).status, 409, 'Keine Doppeldisposition');
ok((await lageEz()).einheiten.find((x) => x.id === 1).status_id, statusId[3], 'Disposition setzt Status 3');
ok((await call('ez/status', { cookie: ez, body: { einheitId: 1, statusId: statusId[4] } })).status, 200, 'Status 4 mit Einsatz erlaubt');
ok((await call('ez/status', { cookie: ez, body: { einheitId: 2, statusId: statusId[4] } })).status, 409, 'Status 4 ohne Einsatz abgelehnt');
ok((await call('admin/einheitLoeschen', { cookie: admin, body: { id: 1 } })).status, 409, 'Einheit im Einsatz ist nicht löschbar');

// Zweite Meldung zum selben Ereignis
const chat2 = (await call('v1/notrufe', { body: { externalId: 'chat-2', fallnummer: 'TEST-002', name: 'Zweite Person', telefon: '079 000 00 99', text: 'Jemand ist gestürzt', lat: 47.1, lng: 8.1 }, token: 'dev-token' })).data.id;
const notrufTue = (aktion, notrufId, einsatzId = e) => call(`ez/notruf${aktion}`, { cookie: ez, body: { notrufId, einsatzId } });
const zeilenZu = async (muster) => (await lageEz()).journal.filter((j) => j.einsatz_id === e && muster.test(j.text)).map((j) => j.text);
ok((await Promise.all([notrufTue('Zuordnen', chat2), notrufTue('Zuordnen', chat2)])).map((x) => x.status).sort(), [200, 409], 'Notruf lässt sich nur einmal zuordnen');
ok([await zeilenZu(/Weiterer Notruf/), (await lageEz()).notrufe.length, (await lageEz()).weitereNotrufe.map((n) => [n.id, n.einsatz_id])], [['Weiterer Notruf von Zweite Person zugeordnet (TEST-002, 079 000 00 99): Jemand ist gestürzt'], 0, [[chat2, e]]], 'Journal enthält Telefon und Meldetext, der Einsatz zeigt den Notruf');
ok([(await notrufTue('Loesen', a.data.id)).status, (await notrufTue('Loesen', chat2, 9999)).status], [409, 409], 'Rückgängig nur für später zugeordnete Notrufe dieses Einsatzes');
ok((await Promise.all([notrufTue('Loesen', chat2), notrufTue('Loesen', chat2)])).map((x) => x.status).sort(), [200, 409], 'Zuordnung rückgängig gemacht');
ok([(await lageEz()).notrufe.map((n) => n.id), (await lageEz()).weitereNotrufe, (await zeilenZu(/rückgängig/)).length], [[chat2], [], 1], 'Notruf ist wieder offen, das Journal behält beide Schritte');
const kurzEinsatz = (await neuerEinsatz({ stichwort: 'Kurz', art: HILFE })).data.id;
await notrufTue('Zuordnen', chat2, kurzEinsatz);
await call('ez/abschliessen', { cookie: ez, body: { einsatzId: kurzEinsatz, abschlussartId: (await lageEz()).abschlussarten[0].id } });
ok((await notrufTue('Loesen', chat2, kurzEinsatz)).status, 409, 'Nach dem Abschluss lässt sich nichts mehr rückgängig machen');
await call('ez/journal', { cookie: ez, body: { einsatzId: e, text: 'Person ansprechbar' } });
await call('ez/patientAnmelden', { cookie: ez, body: { einsatzId: e, einschaetzung: 'Verdacht auf Handgelenkfraktur' } });

ok((await call('nfz/uebersicht', { cookie: ez })).status, 403, 'EZ sieht das Notfallzentrum nicht');
ok((await call('ez/lage', { cookie: nfz })).status, 403, 'NFZ sieht die Einsatzleitung nicht');
ok(Boolean((await call('version')).data.version), true, 'Version ist abrufbar');
ok((await call('ez/lage')).status, 401, 'Ohne Anmeldung kein Zugriff');

const u = (await call('nfz/uebersicht', { cookie: nfz })).data;
const p = (await call('nfz/patientNeu', { cookie: nfz, body: { uid: '04:a1:b2:c3:d4:e5:f6', anmeldungId: u.angemeldet[0].id } })).data.id;
await call('nfz/eintrag', { cookie: nfz, body: { patientId: p, art: 'befund', text: 'Testbefund' } });
ok(u.angemeldet[0].einschaetzung, 'Verdacht auf Handgelenkfraktur', 'Notfallzentrum sieht die Ersteinschätzung');
ok((await call(`nfz/akte/${p}`, { cookie: nfz })).data.protokoll.find((l) => l.art === 'einschaetzung').text, 'Verdacht auf Handgelenkfraktur', 'Ersteinschätzung steht im Behandlungsprotokoll');
ok([JSON.stringify(await lageEz()).includes('Handgelenk'), (await lageEz()).journal.some((j) => j.text.includes('mit Ersteinschätzung'))], [false, true], 'Journal vermerkt die Ersteinschätzung ohne Inhalt');
ok((await call(`nfz/akte/${p}`, { cookie: nfz })).data.patient.name, 'Anna Muster', 'Person über Armband erkannt');
ok((await call('nfz/patientNeu', { cookie: nfz, body: { uid: '04000000000000' } })).data, { unbekannt: true }, 'Unbekanntes Band verlangt Namen');

ok((await call('ez/standort', { cookie: ez, body: { einsatzId: e, lat: 46.5028, lng: 8.3012 } })).status, 200, 'Standort auf der Karte gesetzt');
ok((await call('ez/standort', { cookie: nfz, body: { einsatzId: e, lat: 46.5, lng: 8.3 } })).status, 403, 'NFZ kann keinen Standort setzen');

const abschluss = Object.fromEntries((await lageEz()).abschlussarten.map((a) => [a.name, a.id]));
ok((await call('ez/abschliessen', { cookie: ez, body: { einsatzId: e, abschlussartId: 9999 } })).status, 409, 'Unbekannte Abschlussart abgelehnt');
await call('ez/abschliessen', { cookie: ez, body: { einsatzId: e, abschlussartId: abschluss['Auftrag erledigt'] } });

const lage = await lageEz();
ok(lage.einheiten.find((x) => x.id === 1).status_id, statusId[1], 'Abschluss gibt Einheiten mit Status 1 frei');
ok(lage.journal.length >= 7, true, 'Handlungen stehen im Journal');
ok(JSON.stringify(lage).includes('Testbefund') || JSON.stringify(lage).includes('Anna Muster'), false, 'Keine Patientendaten in der Lage');

// Administration
const verwalte = async (aktion, body, cookie = admin) => (await call(`admin/${aktion}`, { cookie, body })).status;
const stamm = async () => (await call('admin/stammdaten', { cookie: admin })).data;
ok([await verwalte('statusLoeschen', { id: 1 }, ez), await verwalte('statusLoeschen', { id: 1 }, nfz)], [403, 403], 'EZ und NFZ dürfen nichts verwalten');
ok([(await call('ez/lage', { cookie: admin })).status, (await call('nfz/uebersicht', { cookie: admin })).status], [403, 403], 'Administration sieht weder Einsätze noch Patienten');
ok((await stamm()).status.map((s) => `${s.nummer} ${s.name}`),
  ['1 Einsatzbereit Funk', '2 Einsatzbereit NFZ', '3 Unterwegs zu Einsatz', '4 An Einsatzstelle', '6 Nicht einsatzbereit'], 'Vorgegebene Status');
ok(await verwalte('typSpeichern', { name: 'Technik', icon: '../x' }), 400, 'Unbekanntes Icon abgelehnt');
ok(await verwalte('typSpeichern', { name: 'Technik', icon: 'wrench' }), 200, 'Einheitstyp angelegt');
const technik = (await stamm()).typen.find((t) => t.name === 'Technik');
ok(await verwalte('einheitSpeichern', { name: 'Technik 1', typId: technik.id }), 200, 'Einheit angelegt');
ok(await verwalte('einheitSpeichern', { name: 'Technik 1', typId: technik.id }), 409, 'Doppelter Name abgelehnt');
ok(await verwalte('typSpeichern', { ...technik, icon: 'hammer' }), 200, 'Icon geändert');
const t1 = (await lageEz()).einheiten.find((x) => x.name === 'Technik 1');
ok([t1.icon, t1.status_id], ['hammer', statusId[1]], 'EZ sieht neue Einheit mit Icon');
ok(await verwalte('einheitSpeichern', { id: t1.id, name: 'Technik A', typId: technik.id }), 200, 'Einheit umbenannt');
ok(await verwalte('typLoeschen', { id: technik.id }), 409, 'Verwendeter Typ ist nicht löschbar');
ok(await verwalte('statusSpeichern', { nummer: 7, name: 'Pause', farbe: '#123456', kategorie: 'nicht_bereit' }), 200, 'Status angelegt');
const pause = (await stamm()).status.find((s) => s.nummer === 7);
await call('ez/status', { cookie: ez, body: { einheitId: t1.id, statusId: pause.id } });
ok(await verwalte('statusLoeschen', { id: pause.id }), 409, 'Verwendeter Status ist nicht löschbar');
ok(await verwalte('statusSpeichern', { ...pause, kategorie: 'bereit' }), 409, 'Kategorie eines verwendeten Status bleibt');
ok(await verwalte('statusSpeichern', { ...pause, nummer: 8, name: 'Verpflegung' }), 200, 'Status umbenannt');
ok(await verwalte('einheitLoeschen', { id: t1.id }), 200, 'Einheit gelöscht');
ok(await verwalte('statusLoeschen', { id: pause.id }), 200, 'Unbenutzter Status gelöscht');
ok(await verwalte('typLoeschen', { id: technik.id }), 200, 'Unbenutzter Typ gelöscht');
ok(await verwalte('einheitSpeichern', { name: 'Technik A', typId: 1 }), 200, 'Name einer gelöschten Einheit ist wieder frei');
ok(await verwalte('einstellungSpeichern', { statusDisposition: statusId[1], statusAbschluss: statusId[1] }), 400, 'Unpassender automatischer Status abgelehnt');
ok(await verwalte('einstellungSpeichern', { statusDisposition: statusId[4], statusAbschluss: statusId[2] }), 200, 'Automatische Status geändert');
await verwalte('einstellungSpeichern', { statusDisposition: statusId[3], statusAbschluss: statusId[1] });
const eintraege = (await lageEz()).journal.map((j) => j.text);
ok(eintraege.includes('Technik A: 1 Einsatzbereit Funk → 7 Pause') && eintraege.includes('Administration: Einheit Technik A gelöscht'), true, 'Änderungen stehen im Klartext im Journal');

// Einsatzmaske
const maske = await neuerEinsatz({ stichwort: 'Brand', art: arten.Feuerwehr, ort: 'Küche', auftrag: 'Rauch' }, { einheiten: [2, 5] });
const brand = maske.data.id;
let stand = await lageEz();
ok(stand.einheiten.filter((x) => x.einsatz_id === brand).map((x) => x.id).sort(), [2, 5], 'Einheiten direkt beim Eröffnen disponiert');
ok(stand.einsaetze.find((x) => x.id === brand).angaben, [{ bezeichnung: 'Beschreibung / Einsatzauftrag', wert: 'Rauch' }], 'Freie Felder sind im Einsatz gespeichert');
const anzahl = stand.einsaetze.length;
ok((await neuerEinsatz({ stichwort: 'X', art: HILFE }, { einheiten: [1, 2] })).data.fehler, 'Sani 2 ist nicht einsatzbereit', 'Belegte Einheit wird gemeldet');
ok((await neuerEinsatz({ stichwort: 'X' })).data.fehler, '«Art des Notfalls» fehlt', 'Pflichtfeld wird verlangt');
ok((await neuerEinsatz({ stichwort: 'X', art: 'quatsch' })).status, 400, 'Unbekannte Art abgelehnt');
stand = await lageEz();
ok([stand.einsaetze.length, stand.einheiten.find((x) => x.id === 1).einsatz_id], [anzahl, null], 'Abgelehnte Eingaben hinterlassen nichts');
const zweiter = (await neuerEinsatz({ stichwort: 'Parallel', art: arten.Security })).data.id;
await call('ez/journal', { cookie: ez, body: { einsatzId: zweiter, text: 'Nur für den zweiten' } });
ok((await lageEz()).journal.find((j) => j.text === 'Nur für den zweiten').einsatz_id, zweiter, 'Journaleintrag geht an den gewählten Einsatz');

// Felder im Admin-Bereich
ok(await verwalte('feldSpeichern', { bezeichnung: 'Zugang', typ: 'auswahl', optionen: 'Nord\n Süd \n', pflicht: 'on', aktiv: 'on' }), 200, 'Eigenes Pflichtfeld angelegt');
const zugang = (await stamm()).felder.find((f) => f.bezeichnung === 'Zugang');
ok(zugang.optionen, ['Nord', 'Süd'], 'Auswahlmöglichkeiten übernommen');
ok((await neuerEinsatz({ stichwort: 'X', art: HILFE })).data.fehler, '«Zugang» fehlt', 'Eigenes Pflichtfeld wird verlangt');
ok((await neuerEinsatz({ stichwort: 'X', art: HILFE, [zugang.id]: 'West' })).status, 400, 'Wert ausserhalb der Auswahl abgelehnt');
const mitZugang = (await neuerEinsatz({ stichwort: 'X', art: HILFE, [zugang.id]: 'Süd' })).data.id;
ok(await verwalte('feldLoeschen', { id: zugang.id }), 200, 'Eigenes Feld gelöscht');
ok((await lageEz()).einsaetze.find((x) => x.id === mitZugang).angaben, [{ bezeichnung: 'Zugang', wert: 'Süd' }], 'Alte Einsätze behalten gelöschte Felder');
ok((await neuerEinsatz({ stichwort: 'X', art: HILFE, [zugang.id]: 'Süd' })).status, 409, 'Eingabe in inzwischen gelöschtes Feld geht nicht still verloren');
ok(await verwalte('feldLoeschen', { id: felder.ort }), 409, 'Standardfeld ist nicht löschbar');
await verwalte('feldSpeichern', { id: felder.stichwort, bezeichnung: 'Einsatzstichwort' });
ok((await stamm()).felder.filter((f) => f.schluessel === 'stichwort').map((f) => [f.pflicht, f.aktiv]), [[true, true]], 'Stichwort bleibt immer Pflicht');

// Reihenfolge
const ids = (await stamm()).status.map((s) => s.id);
ok(await verwalte('statusOrdnen', { ids: [...ids].reverse() }), 200, 'Status geordnet');
ok((await lageEz()).status.map((s) => s.id), [...ids].reverse(), 'EZ sieht die neue Reihenfolge');
ok(await verwalte('statusOrdnen', { ids: ids.slice(1) }), 409, 'Unvollständige Reihenfolge abgelehnt');
await verwalte('statusOrdnen', { ids });

// Notfallarten, Abschlussarten, Stichwörter
const verboten = await Promise.all(['artSpeichern', 'abschlussSpeichern', 'stichwortSpeichern'].map((x) => verwalte(x, { name: 'X' }, ez)));
ok(verboten, [403, 403, 403], 'EZ ändert keine Listen');
const wasser = { name: 'Wasser', icon: 'waves', farbe: '#0088AA', aktiv: 'on' };
ok([await verwalte('artSpeichern', { ...wasser, farbe: 'blau' }), await verwalte('artSpeichern', wasser), await verwalte('artSpeichern', wasser)], [400, 200, 409], 'Notfallart angelegt, ungültige Farbe und Doppel abgelehnt');
const neueArt = (await lageEz()).arten.find((a) => a.name === 'Wasser');
const imWasser = (await neuerEinsatz({ stichwort: 'Boot gekentert', art: String(neueArt.id) })).data.id;
ok((await lageEz()).einsaetze.find((x) => x.id === imWasser).art_id, neueArt.id, 'Einsatz mit neuer Notfallart');
ok(await verwalte('artLoeschen', { id: neueArt.id }), 409, 'Verwendete Notfallart ist nicht löschbar');
ok(await verwalte('artSpeichern', { ...wasser, id: neueArt.id, aktiv: undefined }), 200, 'Notfallart ausgeblendet');
ok((await neuerEinsatz({ stichwort: 'X', art: String(neueArt.id) })).status, 400, 'Ausgeblendete Notfallart ist nicht wählbar');
ok((await lageEz()).arten.some((a) => a.id === neueArt.id), true, 'Frühere Einsätze zeigen ausgeblendete Notfallarten weiterhin');
const artIds = (await stamm()).arten.map((a) => a.id);
ok([await verwalte('artOrdnen', { ids: [...artIds].reverse() }), (await lageEz()).arten.map((a) => a.id)], [200, [...artIds].reverse()], 'Notfallarten geordnet');
ok(await verwalte('abschlussLoeschen', { id: abschluss['Auftrag erledigt'] }), 409, 'Verwendete Abschlussart ist nicht löschbar');
ok(await verwalte('abschlussSpeichern', { name: 'Übung', aktiv: 'on' }), 200, 'Abschlussart angelegt');
const liste = (await stamm()).abschlussarten;
const codes = [];
for (const a of liste) codes.push(await verwalte('abschlussSpeichern', { id: a.id, name: a.name }));
ok(codes, [...liste.slice(1).map(() => 200), 409], 'Die letzte sichtbare Abschlussart bleibt');
const ausgeblendet = (await stamm()).abschlussarten.find((a) => !a.aktiv);
ok((await call('ez/abschliessen', { cookie: ez, body: { einsatzId: imWasser, abschlussartId: ausgeblendet.id } })).status, 409, 'Ausgeblendete Abschlussart ist nicht wählbar');
for (const a of liste) await verwalte('abschlussSpeichern', { id: a.id, name: a.name, aktiv: 'on' });
ok(await verwalte('stichwortSpeichern', { name: 'Kreislaufkollaps', artId: arten['Sanität'], prio: '1' }), 200, 'Stichwort angelegt');
const kollaps = (await lageEz()).stichwoerter.find((s) => s.name === 'Kreislaufkollaps');
ok([kollaps.art_id, kollaps.prio], [Number(arten['Sanität']), 1], 'EZ erhält Stichwort mit Art und Priorität');
ok(await verwalte('stichwortSpeichern', { name: 'Y', prio: '9' }), 400, 'Ungültige Priorität abgelehnt');
ok(await verwalte('stichwortLoeschen', { id: kollaps.id }), 200, 'Stichwort gelöscht');

// Rollen und Logo
const gruppe = { rolle: 'ez', gruppeId: '113', gruppeName: 'Testgruppe', cevidbRolle: '' };
ok([await verwalte('zuordnungSpeichern', gruppe), await verwalte('zuordnungSpeichern', gruppe)], [200, 409], 'Cevi.DB-Gruppe einmal pro Rolle zuordenbar');
ok(await verwalte('zuordnungSpeichern', { ...gruppe, rolle: 'chef' }), 400, 'Unbekannte Rolle abgelehnt');
const [zuordnung] = (await stamm()).zuordnungen;
ok([zuordnung.gruppe_id, await verwalte('zuordnungLoeschen', { id: zuordnung.id })], [113, 200], 'Zuordnung gespeichert und gelöscht');
// Bereiche der Administration
const journalText = async () => (await call('ez/journal?anzahl=1&admin=1', { cookie: ez })).data.eintraege.at(-1).text, admingruppe = { ...gruppe, rolle: 'admin' };
ok([await verwalte('zuordnungSpeichern', admingruppe), await verwalte('zuordnungSpeichern', { ...admingruppe, unsinn: 'on' })], [400, 400], 'Administration braucht mindestens einen Bereich');
ok([await verwalte('zuordnungSpeichern', { ...admingruppe, einsatzmittel: 'on', notfallzentrum: 'on' }), (await stamm()).zuordnungen[0].bereiche, await journalText()],
  [200, ['einsatzmittel', 'notfallzentrum'], 'Administration: Rolle Administration (Einsatzmittel, Notfallzentrum) für Cevi.DB-Gruppe 113 Testgruppe gespeichert'], 'Zuordnung nennt die Bereiche, das Journal auch');
const adminzuordnung = (await stamm()).zuordnungen[0].id;
ok([await verwalte('zuordnungSpeichern', { ...admingruppe, id: adminzuordnung, einsatzmittel: 'on', system: 'on' }), (await stamm()).zuordnungen[0].bereiche], [200, ['system']], '«System» umfasst die anderen Bereiche');
ok([await verwalte('zuordnungSpeichern', { ...gruppe, id: adminzuordnung, einsatzmittel: 'on' }), (await stamm()).zuordnungen[0].bereiche, await verwalte('zuordnungLoeschen', { id: adminzuordnung })], [200, [], 200], 'Andere Rollen haben keine Bereiche');
ok([Object.keys(aktionen).filter((a) => !ZUGEORDNET.includes(a)), ZUGEORDNET.filter((a) => !aktionen[a]), bereichVon('nochNeu')], [[], [], 'system'], 'Jede Aktion der Administration gehört zu einem Bereich, neue verlangen Vollzugriff');
const nurBereich = async (...bereiche) => (await call('login', { body: { name: 'Teil Admin', rolle: 'admin', ...Object.fromEntries(bereiche.map((b) => [b, 'on'])) } })).cookie;
const EIGENE = { einsatzmittel: ['einheiten', 'einstellung', 'status', 'typen'], einsatzfuehrung: ['abschlussarten', 'arten', 'einstellung', 'felder', 'messstationen', 'stichwoerter'], notfallzentrum: ['entlassungsgruende', 'raeume', 'raumeinstellung', 'raumstatus', 'raumtypen', 'sichtungsstufen', 'vitalfelder'] };
for (const [b, felder] of Object.entries(EIGENE)) {
  const cookie = await nurBereich(b), { data } = await call('admin/stammdaten', { cookie }), fremde = Object.keys(aktionen).filter((a) => bereichVon(a) !== b);
  ok([data.bereiche, Object.keys(data).filter((k) => k !== 'bereiche').sort(), (await Promise.all(fremde.map((a) => verwalte(a, {}, cookie)))).filter((s) => s !== 403), fremde.length > 15], [[b], felder, [], true], `Administration nur «${b}»: sieht und ändert nichts anderes`);
}
const teilAdmin = await nurBereich('einsatzmittel', 'einsatzfuehrung');
ok([await verwalte('typSpeichern', { name: 'Teiltyp', icon: 'users' }, teilAdmin), await verwalte('stichwortSpeichern', { name: 'Teilstichwort' }, teilAdmin), await verwalte('raumtypSpeichern', { name: 'Teilraum', icon: 'users' }, teilAdmin), await verwalte('zuordnungSpeichern', { ...admingruppe, system: 'on' }, teilAdmin), await verwalte('telefonSpeichern', { name: 'Teilplatz' }, teilAdmin)], [200, 200, 403, 403, 403], 'Mehrere Bereiche zusammen, ohne Vollzugriff keine Rollenvergabe und keine Telefone');
const teilStamm = await stamm();
await verwalte('typLoeschen', { id: teilStamm.typen.find((t) => t.name === 'Teiltyp').id }); await verwalte('stichwortLoeschen', { id: teilStamm.stichwoerter.find((s) => s.name === 'Teilstichwort').id });
const signiert = (inhalt) => `els=${signieren('sitzung', inhalt, 600)}`;
ok([(await call('admin/stammdaten', { cookie: signiert({ name: 'Alt', rolle: 'admin', rollen: ['admin'] }) })).status, (await call('admin/stammdaten', { cookie: signiert({ name: 'Ohne', rolle: 'admin', rollen: ['admin'], bereiche: [] }) })).data.bereiche, (await call('ez/lage', { cookie: signiert({ name: 'Alt', rolle: 'ez', rollen: ['ez'] }) })).status], [401, [], 200], 'Anmeldung ohne Bereiche gibt keinen Zugriff auf die Administration');
const logo = async (variante = 'hell') => { const r = await fetch(`${BASE}/api/logo/${variante}`); return [r.status, r.headers.get('content-type'), r.headers.get('content-security-policy')?.includes('sandbox')]; };
ok(await logo(), [200, 'image/svg+xml', true], 'Standardlogo ohne Anmeldung sichtbar');
ok(await verwalte('logoSpeichern', { variante: 'hell', datei: 'data:text/html;base64,PGI+' }), 400, 'Andere Dateitypen als Logo abgelehnt');
ok(await verwalte('logoSpeichern', { variante: 'hell', datei: `data:image/png;base64,${Buffer.alloc(512001).toString('base64')}` }), 400, 'Zu grosses Logo abgelehnt');
ok([await verwalte('logoSpeichern', { variante: 'hell', datei: 'data:image/png;base64,iVBORw0KGgo=' }), (await logo())[1]], [200, 'image/png'], 'Logo ersetzt');
ok((await logo('dunkel'))[1], 'image/svg+xml', 'Dunkles Logo bleibt davon unberührt');
ok([(await fetch(`${BASE}/api/logo/bunt`)).status, await verwalte('logoLoeschen', { variante: 'bunt' })], [404, 400], 'Unbekannte Logovariante abgelehnt');
ok([await verwalte('logoLoeschen', { variante: 'hell' }), (await logo())[1]], [200, 'image/svg+xml'], 'Standardlogo wiederhergestellt');

// Auch an der Anwendung vorbei halten die Datenbankrechte
const db = async (user, pw, sql) => {
  const c = new pg.Client(`postgres://${user}:${pw}@localhost:5432/els`);
  await c.connect();
  try { await c.query(sql); return 'erlaubt'; } catch (x) { return x.code; } finally { await c.end(); }
};
ok(await db('els_ez', 'ez_dev', 'SELECT * FROM medizin.protokoll'), '42501', 'DB: EZ liest keine Protokolle');
ok(await db('els_nfz', 'nfz_dev', 'SELECT * FROM einsatz.journal'), '42501', 'DB: NFZ liest kein Journal');
ok(await db('els_ez', 'ez_dev', "UPDATE einsatz.journal SET text='x'"), '42501', 'DB: Journal nicht änderbar');
ok(await db('els_nfz', 'nfz_dev', 'DELETE FROM medizin.protokoll'), '42501', 'DB: Protokoll nicht löschbar');

ok(await db('els_admin', 'stamm_dev', 'SELECT * FROM einsatz.notruf'), '42501', 'DB: Administration liest keine Notrufe');
ok(await db('els_admin', 'stamm_dev', 'SELECT * FROM medizin.patient'), '42501', 'DB: Administration liest keine Patienten');
ok(await db('els_ez', 'ez_dev', "UPDATE einsatz.einheit SET name='x'"), '42501', 'DB: EZ ändert keine Stammdaten');
ok(await db('els_ez', 'ez_dev', 'SELECT * FROM einsatz.rollenzuordnung'), '42501', 'DB: EZ liest keine Rollenzuordnung');
ok([await db('els_admin', 'stamm_dev', "INSERT INTO einsatz.rollenzuordnung (rolle, gruppe_id, gruppe_name) VALUES ('admin', 5, 'x')"), await db('els_admin', 'stamm_dev', "INSERT INTO einsatz.rollenzuordnung (rolle, gruppe_id, gruppe_name, bereiche) VALUES ('ez', 5, 'x', '{einsatzmittel}')"), await db('els_admin', 'stamm_dev', "INSERT INTO einsatz.rollenzuordnung (rolle, gruppe_id, gruppe_name, bereiche) VALUES ('admin', 5, 'x', '{alles}')")], ['23514', '23514', '23514'], 'DB: unstimmige Bereiche sind unmöglich');
ok(await db('els_leitung', 'leitung_dev', "INSERT INTO einsatz.journal (autor, automatisch, text) VALUES ('x', false, 'x')"), '42501', 'DB: Leitung schreibt kein Journal');
ok(await db('els_leitung', 'leitung_dev', "UPDATE einsatz.einsatz SET stichwort='x'"), '42501', 'DB: Leitung ändert keine Einsätze');
ok(await db('els_leitung', 'leitung_dev', 'SELECT * FROM medizin.patient'), '42501', 'DB: Leitung liest keine Patienten');
ok(await db('els_ez', 'ez_dev', 'SELECT einsatz.daten_loeschen(false)'), '42501', 'DB: EZ kann keine Daten löschen');
ok(await db('els_leitung', 'leitung_dev', 'SELECT einsatz.daten_loeschen(false)'), '42501', 'DB: Leitung kann keine Daten löschen');

// Leitung: liest dieselbe Lage, sonst nichts
const lageLeitung = (await call('ez/lage', { cookie: leitung })).data;
ok([lageLeitung.rolle, (await journalVon(leitung)).length], ['leitung', (await lageEz()).journal.length], 'Leitung liest Lage und Journal');
const versuche = [];
for (const aktion of ['einsatzNeu', 'journal', 'status', 'disponieren', 'abschliessen', 'standort', 'patientAnmelden', 'notrufZuordnen', 'notrufLoesen', 'anrufZuordnen', 'anrufLoesen', 'anrufErledigen'])
  versuche.push((await call(`ez/${aktion}`, { cookie: leitung, body: { text: 'x', einsatzId: 1 } })).status);
ok(versuche, versuche.map(() => 403), 'Leitung kann nichts ändern');
ok([(await call('nfz/uebersicht', { cookie: leitung })).status, (await call('admin/stammdaten', { cookie: leitung })).status], [403, 403], 'Leitung sieht weder Notfallzentrum noch Administration');

// Anrufe auf die Notfallnummer
{
ok(['+41 79 123 45 67', 'sip:0791234567@sip.example;user=phone', '"Anna" <sip:+41791234567@x>', '0041791234567', '41791234567', '+41 (0)79 123 45 67', '079/123 45 67', '+49 30 1234', '214', 'anonymous', '', null].map(rufnummer),
  [...Array(7).fill('0791234567'), '0049301234', '214', '', '', ''], 'Dieselbe Nummer in jeder Schreibweise erkannt');
ok(['0791234567', '0049301234', '214', ''].map(anzeige), ['079 123 45 67', '+49301234', '214', 'Unterdrückte Nummer'], 'Nummer lesbar angezeigt');
for (const name of ['Platz 1', 'Platz 2']) await verwalte('telefonSpeichern', { name });
const telefone = async () => (await stamm()).telefone, [platz1, platz2] = await telefone();
ok([platz1.schluessel.length, platz1.schluessel !== platz2.schluessel, platz1.zuletzt, meldeadresse('https://els', 'klingelt', 'x')], [24, true, null, 'https://els/api/v1/anrufe/klingelt?k=x&n=$remote&c=$call-id'], 'Jedes Telefon hat einen eigenen Schlüssel');
const melden = async (t, ereignis, kennung, n = '') => (await call(`v1/anrufe/${ereignis}?k=${t.schluessel}&n=${n}&c=${kennung}`)).status;
const anrufe = async () => (await lageEz()).anrufe, anrufTue = async (aktion, body) => (await call(`ez/anruf${aktion}`, { cookie: ez, body })).status;
const zumEinsatz = async (id, muster = /Anruf/) => (await lageEz()).journal.filter((j) => j.einsatz_id === id && muster.test(j.text)).map((j) => j.text.replace(/\d\d:\d\d/, 'ZEIT'));
const kurz = (l) => l.map((a) => [a.nummer, a.stand, a.platz, a.einsatz_id, a.automatisch]);
ok([await melden({ schluessel: 'falsch' }, 'klingelt', 'x', '079'), await melden({ schluessel: '' }, 'klingelt', 'x', '079'), await melden(platz1, 'constructor', 'x'), (await call('v1/anrufe/klingelt', { body: { k: platz1.schluessel } })).status, (await anrufe()).length], [401, 401, 404, 404, 0], 'Nur mit gültigem Schlüssel und bekanntem Ereignis');
ok([(await call('ez/lage', { cookie: `els=${platz1.schluessel}` })).status, JSON.stringify(await lageEz()).includes(platz1.schluessel)], [401, false], 'Der Schlüssel öffnet sonst nichts, die Einsatzzentrale sieht ihn nicht');
await Promise.all([melden(platz1, 'klingelt', 'a1', 'sip:%2B41791110001@x;user=phone'), melden(platz2, 'klingelt', 'a2', 'sip:0791110001@x')]);
ok(kurz(await anrufe()), [['0791110001', 'klingelt', null, null, false]], 'Zwei klingelnde Telefone ergeben einen Anruf');
await melden(platz2, 'verpasst', 'a2'); await melden(platz1, 'verbunden', 'a1');
ok(kurz(await anrufe()), [['0791110001', 'verbunden', 'Platz 1', null, false]], 'Hört das zweite auf zu klingeln, läuft das Gespräch weiter');
await melden(platz1, 'klingelt', 'a1', '0791110001'); await melden(platz1, 'verbunden', 'nach-aussen');
ok([(await anrufe()).length, Boolean((await telefone())[0].zuletzt)], [1, true], 'Doppelte Meldungen und eigene Anrufe ändern nichts');
const vomTelefon = (await neuerEinsatz({ stichwort: 'Vom Telefon', art: HILFE }, { anrufId: (await anrufe())[0].id })).data.id;
await melden(platz1, 'beendet', 'a1');
ok([kurz(await anrufe()), await zumEinsatz(vomTelefon), (await neuerEinsatz({ stichwort: 'Nochmals', art: HILFE }, { anrufId: (await anrufe())[0].id })).status],
  [[['0791110001', 'beendet', 'Platz 1', vomTelefon, false]], ['Anruf von 079 111 00 01 um ZEIT (angenommen, Platz 1) zugeordnet'], 409], 'Einsatz aus dem Anruf eröffnet, nur einmal');
await melden(platz1, 'klingelt', 'b1', '+41791110001'); await melden(platz1, 'verpasst', 'b1');
ok([kurz(await anrufe())[0], (await zumEinsatz(vomTelefon)).slice(1)], [['0791110001', 'verpasst', null, vomTelefon, true], ['Anruf von 079 111 00 01 um ZEIT (klingelt), gleiche Nummer, automatisch zugeordnet', 'Anruf von 079 111 00 01 nicht angenommen']], 'Ruft dieselbe Nummer nochmals an, gehört der Anruf zum laufenden Einsatz');
const verpasst = (await anrufe())[0].id;
ok([await anrufTue('Erledigen', { anrufId: verpasst }), await anrufTue('Erledigen', { anrufId: verpasst }), (await anrufe())[0].erledigt], [200, 409, true], 'Verpasster Anruf erledigt');

const appNotruf = async (externalId, telefon) => (await call('v1/notrufe', { body: { externalId, fallnummer: externalId, name: 'App-Person', telefon }, token: 'dev-token' })).data.id;
const app1 = await appNotruf('anruf-1', '+41 79 222 00 02');
await melden(platz1, 'klingelt', 'c1', '0792220002'); await melden(platz1, 'verbunden', 'c1');
ok(kurz(await anrufe())[0], ['0792220002', 'verbunden', 'Platz 1', null, false], 'Der App-Notruf wartet noch: Der Anruf bleibt bei ihm');
const vonApp = (await neuerEinsatz({ stichwort: 'Aus der App', art: HILFE }, { notrufId: app1 })).data.id;
ok([kurz(await anrufe())[0], await zumEinsatz(vonApp, /Anruf/)], [['0792220002', 'verbunden', 'Platz 1', vonApp, true], ['Anruf von 079 222 00 02 um ZEIT (angenommen, Platz 1), gleiche Nummer, automatisch zugeordnet']], 'Er kommt mit dem Notruf zum Einsatz');
await melden(platz1, 'beendet', 'c1'); await melden(platz2, 'klingelt', 'c2', '0041792220002'); await melden(platz2, 'verbunden', 'c2');
ok([kurz(await anrufe())[0], (await zumEinsatz(vonApp)).slice(1)], [['0792220002', 'verbunden', 'Platz 2', vonApp, true], ['Anruf von 079 222 00 02 um ZEIT (klingelt), gleiche Nummer, automatisch zugeordnet', 'Anruf von 079 222 00 02 angenommen']], 'Späterer Anruf zum App-Notruf steht von selbst im Journal');
const anderes = (await anrufe())[0].id;
ok([await anrufTue('Loesen', { anrufId: anderes, einsatzId: vomTelefon }), await anrufTue('Loesen', { anrufId: anderes, einsatzId: vonApp }), kurz(await anrufe())[0]], [409, 200, ['0792220002', 'verbunden', 'Platz 2', null, false]], 'Meldet die Person etwas anderes, lässt sich der Anruf lösen');
const zweiter = (await neuerEinsatz({ stichwort: 'Etwas anderes', art: HILFE }, { anrufId: anderes })).data.id;
await db('els_ez', 'ez_dev', `UPDATE einsatz.anruf SET angenommen = angenommen - interval '4 seconds' WHERE id = ${anderes}`); // das erste Gespräch läuft schon eine Weile
await melden(platz1, 'klingelt', 'c3', '0792220002');
ok(kurz(await anrufe())[0], ['0792220002', 'klingelt', null, null, false], 'Zwei laufende Einsätze mit derselben Nummer: Die Einsatzzentrale entscheidet');
ok([await anrufTue('Zuordnen', { anrufId: (await anrufe())[0].id, einsatzId: zweiter }), kurz(await anrufe())[0][3]], [200, zweiter], 'Anruf von Hand zugeordnet');

// Ein zugeordneter Notruf nimmt seine Anrufe wieder mit
const app2 = await appNotruf('anruf-2', '079 333 00 03');
await call('ez/notrufZuordnen', { cookie: ez, body: { notrufId: app2, einsatzId: zweiter } });
await melden(platz1, 'klingelt', 'd1', '0793330003');
const mitNotruf = (await anrufe())[0].einsatz_id;
await call('ez/notrufLoesen', { cookie: ez, body: { notrufId: app2, einsatzId: zweiter } });
ok([mitNotruf, kurz(await anrufe())[0]], [zweiter, ['0793330003', 'klingelt', null, null, false]], 'Wird der Notruf gelöst, geht sein Anruf mit');
await call('ez/notrufZuordnen', { cookie: ez, body: { notrufId: app2, einsatzId: zweiter } });

const irgendeine = (await lageEz()).abschlussarten[0].id;
for (const einsatzId of [vomTelefon, vonApp, zweiter]) await call('ez/abschliessen', { cookie: ez, body: { einsatzId, abschlussartId: irgendeine } });
await melden(platz1, 'klingelt', 'e1', '0791110001');
ok(kurz(await anrufe())[0], ['0791110001', 'klingelt', null, null, false], 'Ist der Einsatz abgeschlossen, ist es ein neuer Anruf');
for (let i = 0; i < 2; i++) await melden(platz1, 'klingelt', `f${i}`, 'anonymous');
ok(kurz(await anrufe()).slice(0, 2).map((a) => a[0]), ['', ''], 'Unterdrückte Nummern am selben Telefon bleiben getrennte Anrufe');
await melden(platz1, 'verbunden', 'e1'); await melden(platz1, 'beendet', 'e1');
await melden(platz1, 'klingelt', 'e2', '0791110001');
const offeneAnrufe = async () => (await anrufe()).filter((a) => !a.einsatz_id);
ok([(await offeneAnrufe()).length, await anrufTue('Erledigen', { anrufId: (await anrufe())[0].id }), (await offeneAnrufe()).map((a) => a.nummer)], [4, 200, ['', '']], '«Kein Einsatz» erledigt alle offenen Anrufe dieser Nummer');
for (const a of await offeneAnrufe()) await anrufTue('Erledigen', { anrufId: a.id });
ok([(await offeneAnrufe()).length, (await lageEz()).journal.at(-1).text.replace(/\d\d:\d\d/, 'ZEIT')], [0, 'Anruf von Unterdrückte Nummer um ZEIT (klingelt): kein Einsatz'], 'Das Journal hält auch Irrläufer fest');
// Warteschlaufe: Beide Telefone klingeln gleichzeitig, nimmt niemand ab, nach einer Pause nochmals mit neuer Kennung
const beide = (ereignis, runde, n) => Promise.all([platz1, platz2].map((t, i) => melden(t, ereignis, `${runde}-${i}`, n)));
for (const [n, name] of [['0794440004', 'mit Nummer'], ['anonymous', 'ohne Nummer']]) {
  for (const r of ['r1', 'r2', 'r3']) { await beide('klingelt', n + r, n); await beide('verpasst', n + r, n); }
  await beide('klingelt', `${n}r4`, n); await melden(platz2, 'verbunden', `${n}r4-1`); await melden(platz1, 'verpasst', `${n}r4-0`);
  ok(kurz(await offeneAnrufe()), [[rufnummer(n), 'verbunden', 'Platz 2', null, false]], `Warteschlaufe ${name}: Vier Runden an zwei Telefonen sind ein Anruf`);
  await melden(platz1, 'klingelt', `${n}s1`, n === 'anonymous' ? n : '0795550005');
  ok((await offeneAnrufe()).map((a) => a.stand), ['klingelt', 'verbunden'], `Warteschlaufe ${name}: Rückt sofort die nächste Person nach, ist es ein weiterer Anruf`);
  await melden(platz1, 'verpasst', `${n}s1`); await melden(platz2, 'beendet', `${n}r4-1`);
  while ((await offeneAnrufe()).length) await anrufTue('Erledigen', { anrufId: (await offeneAnrufe())[0].id });
}
await beide('klingelt', 'k1', '0796660006'); await beide('verpasst', 'k1'); await anrufTue('Erledigen', { anrufId: (await offeneAnrufe())[0].id }); await beide('klingelt', 'k2', '0796660006');
ok(kurz(await offeneAnrufe()), [['0796660006', 'klingelt', null, null, false]], 'Klingelt es nach «Kein Einsatz» wieder, erscheint der Anruf wieder, einmal');
const schlaufe = (await neuerEinsatz({ stichwort: 'Schlaufe', art: HILFE }, { anrufId: (await offeneAnrufe())[0].id })).data.id;
for (const r of ['k2', 'k3', 'k4']) { if (r !== 'k2') await beide('klingelt', r, '0796660006'); await beide('verpasst', r); }
await beide('klingelt', 'k5', '0796660006'); await melden(platz1, 'verbunden', 'k5-0');
ok(await zumEinsatz(schlaufe), ['Anruf von 079 666 00 06 um ZEIT (klingelt) zugeordnet', 'Anruf von 079 666 00 06 nicht angenommen', 'Anruf von 079 666 00 06 angenommen'], 'Das Journal wiederholt die Runden nicht');
await call('ez/abschliessen', { cookie: ez, body: { einsatzId: schlaufe, abschlussartId: irgendeine } });
const ablauf = (nummer, ereignisse) => { const l = [];
  for (const [s, telefon, ereignis, kennung] of ereignisse) { const zeit = new Date(s * 1000), m = { telefon, name: `Platz ${telefon}`, ereignis, nummer, kennung: kennungAus(kennung) }, alt = findeAnruf(l, m, zeit);
    if (alt) l[l.indexOf(alt)] = melde(alt, m, zeit); else if (ereignis === 'klingelt') l.unshift(melde(undefined, m, zeit)); }
  return l.map((a) => anrufstand(a, new Date(ereignisse.at(-1)[0] * 1000))); };
ok([
  ablauf('079', [[0, 1, 'klingelt', 'a'], [0, 2, 'klingelt', 'b'], [30, 1, 'klingelt', 'c'], [30, 2, 'klingelt', 'd'], [35, 1, 'verbunden', 'c']]),
  ablauf('079', [[0, 1, 'klingelt', 'a'], [70, 2, 'klingelt', 'b'], [150, 2, 'klingelt', 'b']]),
  ablauf('079', [[0, 1, 'klingelt', 'a'], [0, 2, 'klingelt', 'b'], [20, 1, 'verpasst', 'a'], [21, 1, 'klingelt', 'c'], [22, 2, 'verpasst', 'b']]),
  ablauf('079', [[0, 1, 'klingelt', '$call-id'], [0, 2, 'klingelt', '$call-id'], [5, 1, 'verbunden', '$call-id'], [5, 2, 'verpasst', '$call-id'], [60, 1, 'beendet', '$call-id']]),
  ablauf('079', [[0, 1, 'klingelt', 'a'], [20, 1, 'verpasst', 'a'], [51, 1, 'klingelt', 'b']]),
  ablauf('', [[0, 1, 'klingelt', 'a'], [6, 2, 'klingelt', 'b']]),
  ablauf('079', [[0, 1, 'klingelt', 'a'], [0, 2, 'klingelt', 'b'], [130, 1, 'klingelt', 'a']]),
], [['verbunden'], ['klingelt'], ['klingelt'], ['beendet'], ['klingelt', 'verpasst'], ['klingelt', 'klingelt'], ['verpasst']], 'Fehlende, verspätete und unvollständige Meldungen der Warteschlaufe');
ok([await verwalte('telefonSchluessel', { id: platz1.id }), await melden(platz1, 'klingelt', 'g', '079'), (await telefone())[0].zuletzt], [200, 401, null], 'Neuer Schlüssel sperrt den alten');
ok([await db('els_ez', 'ez_dev', "UPDATE einsatz.telefon SET schluessel='x'"), await db('els_admin', 'stamm_dev', 'SELECT * FROM einsatz.anruf'), await db('els_nfz', 'nfz_dev', 'SELECT * FROM einsatz.anruf'), await db('els_leitung', 'leitung_dev', 'SELECT * FROM einsatz.telefon'), await db('els_leitung', 'leitung_dev', 'SELECT * FROM einsatz.anruf')], ['42501', '42501', '42501', '42501', 'erlaubt'], 'DB: Anrufe sehen nur Einsatzzentrale und Leitung, Schlüssel nur die Administration');
}

// Räume im Notfallzentrum
const nfzTue = async (aktion, body, cookie = nfz) => { const r = await call(`nfz/${aktion}`, { cookie, body }); return r.status === 200 ? 200 : [r.status, r.data.fehler]; };
const saal = async () => (await call('nfz/uebersicht', { cookie: nfz })).data;
const gruende = Object.fromEntries((await saal()).entlassungsgruende.map((g) => [g.name, g.id]));
const HEIM = gruende['Behandelt / entlassen'];
const typId = (await stamm()).raumtypen.find((t) => t.name === 'Behandlung').id;
ok([await verwalte('raumSpeichern', { name: 'Beh 1', typId, plaetze: 1 }), await verwalte('raumSpeichern', { name: 'Beh 2', typId, plaetze: 1 }), await verwalte('raumSpeichern', { name: 'Beh 1', typId, plaetze: 1 }), await verwalte('raumSpeichern', { name: 'X', typId, plaetze: 1 }, nfz)],
  [200, 200, 409, 403], 'Räume angelegt, Doppel und andere Rollen abgelehnt');
const [beh1, beh2] = (await saal()).raeume;
const raum = async (id) => (await saal()).raeume.find((r) => r.id === id).status;
const kranker = async (id) => (await saal()).patienten.find((x) => x.id === id);
const rs = Object.fromEntries((await saal()).raumstatus.map((x) => [x.name, x.id]));
ok([beh1.status, beh1.typ, (await kranker(p)).raum_id], ['Frei', 'Behandlung', null], 'Neuer Raum ist frei, Patient wartet im Wartezimmer');
ok([await nfzTue('verlegen', { patientId: p, raumId: beh1.id }), await raum(beh1.id), (await kranker(p)).raum_id], [200, 'Belegt', beh1.id], 'Zuordnung belegt den Raum');
const q2 = (await call('nfz/patientNeu', { cookie: nfz, body: { ohneBand: true, name: 'Zweite Person', anliegen: 'Kopfweh' } })).data.id;
ok(await nfzTue('verlegen', { patientId: q2, raumId: beh1.id }), [409, 'Beh 1 ist nicht frei (Belegt)'], 'Belegter Raum nimmt niemanden auf');
ok((await nfzTue('raumstatus', { raumId: beh1.id, statusId: rs.Frei }))[0], 409, 'Belegter Raum lässt sich nicht von Hand freigeben');
ok((await nfzTue('raumstatus', { raumId: beh2.id, statusId: rs.Belegt }))[0], 409, 'Leerer Raum lässt sich nicht von Hand belegen');
ok([await verwalte('raumLoeschen', { id: beh1.id }), await verwalte('raumtypLoeschen', { id: typId, plaetze: 1 }), await verwalte('raumstatusLoeschen', { id: rs.Frei })], [409, 409, 409], 'Belegter Raum, verwendeter Typ und Status sind nicht löschbar');
ok([await nfzTue('verlegen', { patientId: p, raumId: beh2.id }), await raum(beh1.id), await raum(beh2.id)], [200, 'Desinfizierung', 'Belegt'], 'Verlegen setzt beide Räume');
ok((await nfzTue('verlegen', { patientId: q2, raumId: beh1.id }))[0], 409, 'Raum in Desinfizierung nimmt niemanden auf');
ok([await nfzTue('raumstatus', { raumId: beh1.id, statusId: rs.Frei }), await raum(beh1.id)], [200, 'Frei'], 'Raum von Hand freigegeben');
const gleichzeitig = await Promise.all([p, q2].map((id) => nfzTue('verlegen', { patientId: id, raumId: beh1.id })));
ok(gleichzeitig.filter((x) => x === 200).length, 1, 'Gleichzeitige Zuordnung: nur eine Person erhält den Raum');
for (const id of [p, q2]) if ((await kranker(id)).raum_id) await nfzTue('verlegen', { patientId: id });
ok([(await kranker(p)).raum_id, (await kranker(q2)).raum_id, await raum(beh1.id), await raum(beh2.id)], [null, null, 'Desinfizierung', 'Desinfizierung'], 'Zurück ins Wartezimmer gibt den Raum ab');
ok(await verwalte('raumeinstellungSpeichern', { statusBelegung: rs.Frei, statusVerlassen: rs.Frei }), 400, 'Unpassender automatischer Raumstatus abgelehnt');
ok(await verwalte('raumeinstellungSpeichern', { statusBelegung: rs.Belegt, statusVerlassen: rs.Frei }), 200, 'Automatischer Raumstatus geändert');
await nfzTue('raumstatus', { raumId: beh1.id, statusId: rs.Frei });
await nfzTue('verlegen', { patientId: p, raumId: beh1.id });
await nfzTue('sichtung', { patientId: p, sichtung: 1 });
ok([await nfzTue('entlassen', { grundId: HEIM, patientId: p, text: 'Entlassen nach Hause' }), await raum(beh1.id), (await kranker(p)).raum_id], [200, 'Frei', null], 'Entlassung gibt den Raum ab');

// Raum mit mehreren Plätzen
const kurz = (await stamm()).raumtypen.find((t) => t.name === 'Kurzbehandlung');
const kurzRaum = (plaetze, id) => verwalte('raumSpeichern', { id, name: 'Kurz 1', typId: kurz.id, plaetze });
ok([await kurzRaum(0), await kurzRaum(2), (await saal()).raeume.find((r) => r.name === 'Kurz 1').plaetze], [400, 200, 2], 'Plätze pro Raum einstellbar');
const k1 = (await saal()).raeume.find((r) => r.name === 'Kurz 1').id;
const kleine = [];
for (const name of ['K1', 'K2', 'K3']) kleine.push((await call('nfz/patientNeu', { cookie: nfz, body: { ohneBand: true, name, anliegen: 'Pflaster' } })).data.id);
ok([await nfzTue('verlegen', { patientId: kleine[0], raumId: k1 }), await raum(k1)], [200, 'Frei'], 'Mit freiem Platz bleibt der Raum frei');
ok([(await nfzTue('raumstatus', { raumId: k1, statusId: rs.Desinfizierung }))[0], await verwalte('raumLoeschen', { id: k1 })], [409, 409], 'Raum mit Patient ist weder sperrbar noch löschbar');
const andrang = await Promise.all(kleine.slice(1).map((id) => nfzTue('verlegen', { patientId: id, raumId: k1 })));
ok([andrang.filter((x) => x === 200).length, await raum(k1)], [1, 'Belegt'], 'Letzter Platz geht nur an eine Person, dann ist der Raum belegt');
ok((await nfzTue('raumstatus', { raumId: k1, statusId: rs.Frei }))[0], 409, 'Voller Raum lässt sich nicht von Hand freigeben');
ok([await kurzRaum(1, k1), await raum(k1)], [409, 'Belegt'], 'Plätze nicht unter die Anzahl Patienten senkbar');
ok([await kurzRaum(3, k1), await raum(k1), await kurzRaum(2, k1), await raum(k1)], [200, 'Frei', 200, 'Belegt'], 'Status folgt der geänderten Anzahl Plätze');
await nfzTue('entlassen', { grundId: HEIM, patientId: kleine[0], text: 'Pflaster' });
ok(await raum(k1), 'Frei', 'Nach einer Entlassung ist wieder ein Platz frei');
ok([await nfzTue('raumstatus', { raumId: k1, statusId: rs.Belegt }), (await nfzTue('verlegen', { patientId: q2, raumId: k1 }))[0]], [200, 409], 'Von Hand auf Belegt gesetzt nimmt der Raum niemanden mehr auf');
for (const id of kleine.slice(1)) await nfzTue('entlassen', { grundId: HEIM, patientId: id, text: 'Pflaster' });
ok([await raum(k1), await verwalte('raumLoeschen', { id: k1 })], ['Frei', 200], 'Leerer Raum mit mehreren Plätzen ist frei und löschbar');

// Sichtung nach dem Manchester Triage System
ok((await saal()).sichtungsstufen.map((s) => [s.id, s.name, s.wartezeit, s.reevaluation]), [[1, 'Sofort', 0, null], [2, 'Sehr dringend', 10, 10], [3, 'Dringend', 30, 30], [4, 'Normal', 90, 90], [5, 'Nicht dringend', 120, 120]], 'Fünf Stufen mit Wartezeit und Reevaluation');
const triage = (await call('nfz/patientNeu', { cookie: nfz, body: { ohneBand: true, name: 'Triage', anliegen: 'Atemnot' } })).data.id;
const vorSichtung = await kranker(triage);
for (const s of [3, 2, 2]) await nfzTue('sichtung', { patientId: triage, sichtung: s });
ok([vorSichtung.sichtung, (await kranker(triage)).sichtung, (await kranker(triage)).seit], [null, 2, vorSichtung.seit], 'Sichtung ändern setzt die Wartezeit nicht zurück');
ok((await call(`nfz/akte/${triage}`, { cookie: nfz })).data.protokoll.slice(-3).map((l) => l.text), ['Sichtung: noch keine → 3 Dringend', 'Sichtung: 3 Dringend → 2 Sehr dringend', 'Sichtung bestätigt: 2 Sehr dringend'], 'Protokoll nennt Stufen und Reevaluation');
const falscheStufen = []; for (const s of [6, 0, 'rot', null]) falscheStufen.push((await nfzTue('sichtung', { patientId: triage, sichtung: s }))[0]);
ok(falscheStufen, [400, 400, 400, 400], 'Unbekannte Stufen abgelehnt');
const stufe3 = { id: 3, name: 'Dringend', farbe: '#FFEE00', wartezeit: '25', reevaluation: '', beschreibung: 'Eigener Text' };
ok([await verwalte('sichtungsstufeSpeichern', stufe3), (await saal()).sichtungsstufen[2]], [200, { ...stufe3, farbe: '#ffee00', wartezeit: 25, reevaluation: null }], 'Farbe, Zeiten und Beschreibung einstellbar');
ok([await verwalte('sichtungsstufeSpeichern', { ...stufe3, wartezeit: '' }), await verwalte('sichtungsstufeSpeichern', { ...stufe3, wartezeit: '1.5' }), await verwalte('sichtungsstufeSpeichern', { ...stufe3, farbe: 'rot' }), await verwalte('sichtungsstufeSpeichern', { ...stufe3, name: 'Normal' }),
  await verwalte('sichtungsstufeSpeichern', { ...stufe3, id: 6 }), await verwalte('sichtungsstufeSpeichern', stufe3, nfz)], [400, 400, 400, 409, 404, 403], 'Ungültige Stufen abgelehnt, nur die Administration ändert sie');
ok([await verwalte('wartezeitWarnungSpeichern', { prozent: '100' }), await verwalte('wartezeitWarnungSpeichern', { prozent: '60' }), (await saal()).wartezeitWarnung], [400, 200, 60], 'Warnschwelle einstellbar');
await nfzTue('entlassen', { grundId: HEIM, patientId: triage });

// Akte wieder öffnen
ok((await nfzTue('eintrag', { patientId: p, art: 'befund', text: 'x' }))[0], 409, 'Geschlossene Akte nimmt keine Einträge an');
const scan = async (body) => (await call('nfz/patientNeu', { cookie: nfz, body: { uid: '04A1B2C3D4E5F6', ...body } })).data;
const nochmals = await scan();
ok([nochmals.name, nochmals.auswahl.map((f) => [f.id, f.entlassungsgrund_id])], ['Anna Muster', [[p, HEIM]]], 'Bekanntes Armband bietet den früheren Fall zur Auswahl an');
await call('ez/patientAnmelden', { cookie: ez, body: { einsatzId: brand, einschaetzung: 'Wunde nässt' } });
const [zweite] = (await saal()).angemeldet;
ok((await nfzTue('wiederoeffnen', { patientId: p }))[0], 400, 'Wieder öffnen verlangt einen Grund');
ok(await nfzTue('wiederoeffnen', { patientId: p, anliegen: 'Verbandswechsel', anmeldungId: zweite.id }), 200, 'Akte wieder geöffnet');
ok((await nfzTue('wiederoeffnen', { patientId: p, anliegen: 'x' }))[0], 409, 'Offene Akte lässt sich nicht nochmals öffnen');
const wieder = await kranker(p);
ok([wieder.geschlossen, wieder.sichtung, wieder.anliegen, wieder.raum_id, (await saal()).angemeldet.length], [null, null, 'Verbandswechsel', null, 0], 'Neuer Besuch wartet mit neuer Sichtung, Anmeldung ist erledigt');
await nfzTue('eintrag', { patientId: p, art: 'massnahme', text: 'Verband gewechselt' });
const verlauf = (await call(`nfz/akte/${p}`, { cookie: nfz })).data.protokoll.map((l) => l.text);
ok(['Testbefund', 'Behandelt / entlassen: Entlassen nach Hause', 'Fall wieder geöffnet: Verbandswechsel', 'Wunde nässt', 'Verband gewechselt'].map((t) => verlauf.indexOf(t)).every((x, i, l) => x > (l[i - 1] ?? -1)), true, 'Protokoll beider Besuche steht in einer Akte');
ok((await call('nfz/patientNeu', { cookie: nfz, body: { uid: '04A1B2C3D4E5F6' } })).data, { id: p, vorhanden: true }, 'Offener Fall wird nicht doppelt angelegt');
await nfzTue('verlegen', { patientId: p, raumId: beh1.id });
ok(await db('els_ez', 'ez_dev', 'SELECT einschaetzung FROM core.anmeldung'), '42501', 'DB: EZ liest keine Einschätzungen');
ok(await db('els_leitung', 'leitung_dev', 'SELECT * FROM core.anmeldung'), '42501', 'DB: Leitung liest keine Anmeldungen');
ok(await db('els_admin', 'stamm_dev', 'SELECT * FROM medizin.aufnahme'), '42501', 'DB: Administration liest keine Aufnahmen');
ok(await db('els_nfz', 'nfz_dev', "UPDATE medizin.raum SET name='x'"), '42501', 'DB: Notfallzentrum ändert nur den Raumstatus');

// Fälle und Armband
ok((await call('nfz/patientNeu', { cookie: nfz, body: { name: 'X' } })).status, 400, 'Aufnahme verlangt das Armband');
const ohne = (await call('nfz/patientNeu', { cookie: nfz, body: { ohneBand: true } })).data.id;
ok([(await kranker(ohne)).name, (await nfzTue('armband', { patientId: ohne, uid: '04A1B2C3D4E5F6' }))[0]], ['Unbekannt', 409], 'Ohne Armband geht nur ausdrücklich, Band mit offenem Fall lässt sich nicht nachtragen');
ok([await nfzTue('armband', { patientId: ohne, uid: '04:11:22:33:44:55:66' }), (await kranker(ohne)).uid, (await kranker(ohne)).name === 'Unbekannt'], [200, '04112233445566', false], 'Armband nachgetragen, Person erkannt');
ok([await nfzTue('anliegen', { patientId: ohne, anliegen: 'Schwindel' }), (await kranker(ohne)).anlass], [200, 'Schwindel'], 'Grund des Besuchs nachgetragen');
await nfzTue('entlassen', { grundId: HEIM, patientId: p, text: '' });
const mehrere = (await scan()).auswahl;
ok(mehrere.map((f) => [f.id, f.anlass, f.zuletzt]), [[p, (await kranker(p)).anlass, 'Verbandswechsel']], 'Auswahl nennt Anlass und letzten Besuch');
ok(mehrere[0].anlass !== 'Verbandswechsel', true, 'Anlass bleibt der Grund des ersten Besuchs');
const doppelt = await Promise.all([scan({ neuerFall: true, anliegen: 'Zecke' }), scan({ neuerFall: true, anliegen: 'Zecke' })]);
ok([doppelt[0].id === doppelt[1].id, doppelt[0].id !== p], [true, true], 'Neuer Fall trotz früherem, zweimal gesendet ergibt nur einen');
const p2 = doppelt[0].id;
ok((await nfzTue('wiederoeffnen', { patientId: p, anliegen: 'x' }))[0], 409, 'Zweiter Fall derselben Person lässt sich nicht gleichzeitig öffnen');
ok([(await nfzTue('entlassen', { patientId: p2 }))[0], (await nfzTue('entlassen', { patientId: p2, grundId: 9999 }))[0]], [400, 409], 'Entlassung verlangt einen gültigen Grund');
await nfzTue('entlassen', { patientId: p2, grundId: gruende.Verstorben });
ok((await scan()).auswahl.map((f) => f.id), [p2, p], 'Auswahl zeigt alle Fälle, neuste zuerst');
const band = { uid: '04FFFFFFFFFF01' };
const fremd = (await scan({ ...band, name: 'Gast', anliegen: 'Blase' })).id;
await nfzTue('entlassen', { grundId: HEIM, patientId: fremd });
ok((await scan(band)).name, 'Gast', 'Band ohne Personeneintrag wird am früheren Fall erkannt');

// Entlassungsgrund korrigieren und verwalten
ok([(await nfzTue('grundKorrigieren', { patientId: p2, grundId: HEIM }))[0], (await nfzTue('grundKorrigieren', { patientId: p2, grundId: gruende.Verstorben, begruendung: 'x' }))[0], (await nfzTue('grundKorrigieren', { patientId: ohne, grundId: HEIM, begruendung: 'x' }))[0]], [400, 409, 409], 'Korrektur verlangt Begründung, anderen Grund und geschlossenen Fall');
ok([await nfzTue('grundKorrigieren', { patientId: p2, grundId: HEIM, begruendung: 'Falsch angetippt' }), (await kranker(p2)).entlassungsgrund_id], [200, HEIM], 'Entlassungsgrund korrigiert');
ok((await call(`nfz/akte/${p2}`, { cookie: nfz })).data.protokoll.slice(-2).map((l) => l.text), ['Verstorben', 'Grund korrigiert: Verstorben → Behandelt / entlassen (Falsch angetippt)'], 'Protokoll behält den falschen Grund und die Korrektur');
const gs = (await stamm()).entlassungsgruende;
ok([gs.length, await verwalte('entlassungsgrundLoeschen', { id: HEIM }), await verwalte('entlassungsgrundSpeichern', { id: HEIM, name: 'x', icon: 'heart' }, nfz)], [10, 409, 403], 'Verwendeter Grund ist nicht löschbar, nur die Administration ändert');
const weg = gs.find((g) => g.name === 'Verschwunden');
await verwalte('entlassungsgrundSpeichern', { id: weg.id, name: weg.name, icon: weg.icon });
ok((await nfzTue('entlassen', { patientId: ohne, grundId: weg.id }))[0], 409, 'Ausgeblendeter Grund ist nicht wählbar');
ok([await verwalte('entlassungsgrundOrdnen', { ids: gs.map((g) => g.id).reverse() }), (await saal()).entlassungsgruende[0].name], [200, 'Irrtümlich erfasst'], 'Gründe lassen sich ordnen');
ok([await verwalte('entlassungsgrundLoeschen', { id: weg.id }), (await stamm()).entlassungsgruende.length], [200, 9], 'Unbenutzter Grund gelöscht');

// Unterwegs und Auslastung
for (let i = 0; i < 2; i++) await call('ez/patientAnmelden', { cookie: ez, body: { einsatzId: brand } });
const [weg1, weg2] = (await saal()).angemeldet;
ok([await nfzTue('kommtNicht', { anmeldungId: weg1.id }), (await saal()).angemeldet.map((a) => a.id)], [200, [weg2.id]], '«Kommt nicht» nimmt nur diese Anmeldung weg');
ok([(await nfzTue('kommtNicht', { anmeldungId: weg1.id }))[0], (await call('nfz/patientNeu', { cookie: nfz, body: { ohneBand: true, anmeldungId: weg1.id } })).status], [409, 409], 'Erledigte Anmeldung ist nicht mehr verwendbar');
ok((await saal()).auslastung, { gelb: 70, rot: 90 }, 'Startwerte der Auslastung');
ok([await verwalte('auslastungSpeichern', { gelb: 80, rot: 60 }), await verwalte('auslastungSpeichern', { gelb: 50, rot: 101 }), await verwalte('auslastungSpeichern', { gelb: 50, rot: 75 }), (await saal()).auslastung], [400, 400, 200, { gelb: 50, rot: 75 }], 'Schwellwerte einstellbar und geprüft');
ok(await db('els_nfz', 'nfz_dev', "UPDATE core.anmeldung SET einschaetzung='x'"), '42501', 'DB: Notfallzentrum ändert keine Einschätzung');
ok(await db('els_nfz', 'nfz_dev', "UPDATE medizin.entlassungsgrund SET name='x'"), '42501', 'DB: Notfallzentrum ändert keine Entlassungsgründe');
await nfzTue('entlassen', { grundId: HEIM, patientId: ohne });
const inRaum = (await call('nfz/patientNeu', { cookie: nfz, body: { ohneBand: true, name: 'Im Raum' } })).data.id;
await nfzTue('raumstatus', { raumId: beh1.id, statusId: rs.Frei });
await nfzTue('verlegen', { patientId: inRaum, raumId: beh1.id });

// Vitalwerte mit Feldern aus dem Admin-Bereich
const messung = (await call('nfz/patientNeu', { cookie: nfz, body: { ohneBand: true, name: 'Vera Vital', anliegen: 'Schwindel' } })).data.id;
const vf = Object.fromEntries((await saal()).vitalfelder.map((f) => [f.name, f.id]));
ok(Object.keys(vf), ['Blutdruck', 'Atemfrequenz', 'Temperatur', 'Herzfrequenz', 'Sauerstoffsättigung', 'Bemerkung'], 'Startwerte der Vitalwerte');
const miss = async (werte) => nfzTue('eintrag', { patientId: messung, art: 'vitalwerte', werte });
const protokollVon = async (id) => (await call(`nfz/akte/${id}`, { cookie: nfz })).data.protokoll;
ok(await miss({ [vf.Blutdruck]: '120 / 80', [vf.Temperatur]: '37,5', [vf.Herzfrequenz]: '0', [vf.Atemfrequenz]: '', [vf.Bemerkung]: 'liegend' }), 200, 'Vitalwerte erfasst');
const eintragV = (await protokollVon(messung)).at(-1);
ok([eintragV.text, eintragV.werte.length], ['Blutdruck 120/80 mmHg · Temperatur 37.5 °C · Herzfrequenz 0 /min · Bemerkung liegend', 4], 'Eintrag nennt nur die gemessenen Werte samt Einheit');
ok([(await miss({ [vf.Temperatur]: '375' }))[1], (await miss({ [vf.Blutdruck]: '120/' }))[1], (await miss({ [vf.Blutdruck]: '80/120' }))[1], (await miss({ [vf.Herzfrequenz]: 'viel' }))[1]],
  ['Temperatur: 375 ist nicht möglich (15 bis 45), bitte prüfen', 'Blutdruck: bitte beide Werte erfassen, z.B. 120 / 80', 'Blutdruck: der erste Wert muss der höhere sein', 'Herzfrequenz: «viel» ist keine gültige Zahl'], 'Tippfehler werden erklärt');
ok([(await miss({}))[0], (await nfzTue('eintrag', { patientId: messung, art: 'system', text: 'x' }))[0], (await nfzTue('eintrag', { patientId: messung, art: 'anamnese', text: 'x' }))[0], (await nfzTue('eintrag', { patientId: messung, art: 'foto', text: 'x' }))[0]], [400, 400, 400, 400], 'Leere Messung und fremde Arten abgelehnt');
ok([await verwalte('vitalfeldSpeichern', { name: 'Blutzucker', typ: 'zahl', einheit: 'mmol/l', min: '0', max: '60', aktiv: 'on' }), await verwalte('vitalfeldSpeichern', { name: 'Falsch', typ: 'zahl', min: '9', max: '3', aktiv: 'on' }),
  await verwalte('vitalfeldSpeichern', { name: 'Falsch', typ: 'bunt', aktiv: 'on' }), await verwalte('vitalfeldSpeichern', { name: 'X', typ: 'text', aktiv: 'on' }, nfz)], [200, 400, 400, 403], 'Nur die Administration legt gültige Felder an');
await verwalte('vitalfeldSpeichern', { id: vf.Temperatur, name: 'Temperatur', typ: 'zahl', einheit: '°C', min: 15, max: 45 });
ok([(await saal()).vitalfelder.map((f) => f.name).includes('Temperatur'), (await miss({ [vf.Temperatur]: '37' }))[0]], [false, 409], 'Ausgeblendetes Feld geht nicht still verloren');
ok([await verwalte('vitalfeldLoeschen', { id: vf.Blutdruck }), (await protokollVon(messung)).at(-1).werte[0]], [200, { name: 'Blutdruck', typ: 'blutdruck', einheit: 'mmHg', wert: '120/80' }], 'Gelöschtes Feld ändert frühere Messungen nicht');
const vs = (await stamm()).vitalfelder.map((f) => f.id).reverse();
ok([await verwalte('vitalfeldOrdnen', { ids: vs }), (await stamm()).vitalfelder.map((f) => f.id)], [200, vs], 'Vitalwerte lassen sich ordnen');

// Arzneimittelverzeichnis: eine kleine Datei im Format von Swissmedic
const zipAus = (dateien) => {
  const teile = [], liste = []; let ort = 0;
  for (const [name, text] of Object.entries(dateien)) {
    const daten = deflateRawSync(Buffer.from(text)), n = Buffer.from(name), kopf = Buffer.alloc(30), eintrag = Buffer.alloc(46);
    kopf.writeUInt32LE(0x04034b50); kopf.writeUInt16LE(8, 8); kopf.writeUInt16LE(n.length, 26);
    eintrag.writeUInt32LE(0x02014b50); eintrag.writeUInt16LE(8, 10); eintrag.writeUInt32LE(daten.length, 20); eintrag.writeUInt16LE(n.length, 28); eintrag.writeUInt32LE(ort, 42);
    teile.push(kopf, n, daten); liste.push(eintrag, n); ort += 30 + n.length + daten.length;
  }
  const ende = Buffer.alloc(22); ende.writeUInt32LE(0x06054b50); ende.writeUInt16LE(liste.length / 2, 10); ende.writeUInt32LE(ort, 16);
  return Buffer.concat([...teile, ...liste, ende]);
};
const xml = (element, zeilen) => `<?xml version="1.0"?><n0:X xmlns:n0="x">${zeilen.map((z) => `<${element}>${Object.entries(z).map(([k, v]) => (v === '' ? `<${k}/>` : `<${k}>${v}</${k}>`)).join('')}</${element}>`).join('')}</n0:X>`;
const Z = (nr, seq, rest) => ({ ZULASSUNGSNUMMER: nr, SEQUENZNUMMER: seq, ZULASSUNGSSTATUS: 'Z', ...rest });
const ogd = (stand, fuellung = 0) => { const viele = Array.from({ length: fuellung }, (_, i) => 90000 + i); return zipAus({
  'OGD-Export-Datum.XML': xml('DATUM', [{ EXPORT_DATUM: stand }]),
  'OGD-Praeparate.XML': xml('PRAEPARAT', [...[100, 200, 300, 400, ...viele].map((n) => ({ VERWENDUNG: 'HAM', ZULASSUNGSNUMMER: n, ATC_CODE: n === 200 ? 'C01CA24' : '' })), { VERWENDUNG: 'TAM', ZULASSUNGSNUMMER: 500 }]),
  'OGD-Sequenzen.XML': xml('SEQUENZ', [Z(100, 1, { SEQUENZNAME: 'Schmerzfrei 500 mg, Tabletten' }), Z(100, 2, { SEQUENZNAME: 'Schmerzfrei &amp; Schlaf, Dragées' }), Z(200, 1, { SEQUENZNAME: 'Notpen, Injektionslösung' }), Z(300, 1, { SEQUENZNAME: 'Altmittel, Tabletten', ZULASSUNGSSTATUS: 'D' }),
    Z(400, 1, { SEQUENZNAME: 'Morphium 10 mg/ml, Lösung' }), Z(500, 1, { SEQUENZNAME: 'Kuhtrank, Pulver' }), Z(100, 3, { SEQUENZNAME: 'Schmerzfrei ohne Packung' }), ...viele.map((n) => Z(n, 1, { SEQUENZNAME: `Füllmittel ${n}` }))]),
  'OGD-Packungen.XML': xml('PACKUNG', [Z(100, 1, { PACKUNGSGROESSE: 10, PACKUNGSEINHEIT: 'TABL', ABGABEKATEGORIE: 'D', BTM_CODE: '' }), Z(100, 1, { PACKUNGSGROESSE: 100, PACKUNGSEINHEIT: 'TABL', ABGABEKATEGORIE: 'B' }), Z(100, 1, { PACKUNGSGROESSE: 999, PACKUNGSEINHEIT: 'TABL', ABGABEKATEGORIE: 'A', ZULASSUNGSSTATUS: 'D' }), Z(100, 2, { PACKUNGSGROESSE: 5, PACKUNGSEINHEIT: 'TABL', ABGABEKATEGORIE: 'D' }),
    Z(200, 1, { PACKUNGSGROESSE: '2 x 0,3 mg', PACKUNGSEINHEIT: 'INJ', ABGABEKATEGORIE: 'B' }), Z(300, 1, { PACKUNGSGROESSE: 1 }), Z(400, 1, { PACKUNGSGROESSE: 10, PACKUNGSEINHEIT: 'AMP', ABGABEKATEGORIE: 'A+', BTM_CODE: 'A' }), Z(500, 1, { PACKUNGSGROESSE: 1 }), ...viele.map((n) => Z(n, 1, { PACKUNGSGROESSE: 1, PACKUNGSEINHEIT: 'AMP' }))]),
  'OGD-Stoff-Synonyme.XML': xml('SYNONYME', [{ STOFF_ID: 'P', STOFFSYNONYM: 'paracetamolum' }, { STOFF_ID: 'A', STOFFSYNONYM: 'adrenalinum' }, { STOFF_ID: 'T', STOFFSYNONYM: 'talcum' }, { STOFF_ID: 'D', STOFFSYNONYM: 'diphenhydramini hydrochloridum' }, { STOFF_ID: 'M', STOFFSYNONYM: 'morphinum' }]),
  'OGD-Deklarationen.XML': xml('DEKLARATION', [[100, 1, 'P', 'WIRKS'], [100, 1, 'T', 'HNIDK'], [100, 2, 'D', 'WIRKS', 2], [100, 2, 'P', 'WIRKS', 1], [200, 1, 'A', 'WIRKS'], [400, 1, 'M', 'WIRKS']].map(([n, q, s, k, o = 1]) => ({ ZULASSUNGSNUMMER: n, SEQUENZNUMMER: q, KOMPONENTENNUMMER: 1, SORTIERUNG_ZEILENNUMMER: o, STOFF_ID: s, STOFFKATEGORIE: k, MENGE: 7.5 }))),
  'OGD-ATC-Codes.XML': xml('ATC', [{ ATC_CODE: 'C01CA24', ATC_INDIKATIONS_BESCHREIBUNG: 'EPINEPHRINE' }]),
  'OGD-User-Defined-Codes.XML': xml('UDC', [['TABL', 'Tablette(n)'], ['INJ', 'Pen'], ['AMP', 'Ampulle(n)']].map(([c, t]) => ({ USER_DEFINED_CODE: 'PACKAGE_UNIT', CODE_VALUE: c, SPRACH_CODE: 'D', BESCHREIBUNG_1: t }))) }); };
ok(lies(ogd('2027-01-31')).liste.map(({ suche, ...a }) => Object.values(a)), [['100-1', 'Schmerzfrei 500 mg, Tabletten', 'paracetamolum', '10 / 100 Tablette(n)', 'B, D', false], ['100-2', 'Schmerzfrei & Schlaf, Dragées', 'paracetamolum, diphenhydramini hydrochloridum', '5 Tablette(n)', 'D', false],
  ['200-1', 'Notpen, Injektionslösung', 'adrenalinum', '2 x 0,3 mg Pen', 'B', false], ['400-1', 'Morphium 10 mg/ml, Lösung', 'morphinum', '10 Ampulle(n)', 'A+', true]], 'Verzeichnis: nur zugelassene Humanarzneimittel mit Packung, ohne Mengenangabe zum Wirkstoff');
let lieferung = ogd('2027-01-31', 5000), marke = '"eins"', anfragen = [];
const swissmedic = http.createServer((req, res) => {
  anfragen.push([req.url, req.headers['if-none-match'] ?? null]);
  if (!lieferung) return res.writeHead(503).end();
  if (req.headers['if-none-match'] === marke) return res.writeHead(304).end();
  res.writeHead(200, { etag: marke }).end(lieferung);
});
await new Promise((r) => swissmedic.listen(0, '127.0.0.1', r));
const hole = () => aktualisiere(`http://127.0.0.1:${swissmedic.address().port}/OGD.zip`).catch((e) => `Fehler: ${e.message}`);
const apotheke = async () => (await call('nfz/lagerapotheke', { cookie: nfz })).data;
const mittel = async (suche, cookie = nfz) => { const { status, data } = await call(`nfz/arzneimittel?suche=${encodeURIComponent(suche)}`, { cookie }); return status === 200 ? data : status; };
const namen = async (suche) => { const m = await mittel(suche); return [m.lager.map((x) => x.name), m.verzeichnis.map((x) => x.name)]; };
ok([(await apotheke()).verzeichnis, await namen('schmerz')], [{ stand: null, geprueft: null, fehler: null, anzahl: 0 }, [[], []]], 'Ohne Verzeichnis läuft alles weiter');
ok([await hole(), await hole(), anfragen], ['5004 Arzneimittel, Stand 2027-01-31', 'unverändert', [['/OGD.zip', null], ['/OGD.zip', '"eins"']]], 'Verzeichnis wird geladen, danach nur noch auf Neues geprüft');
ok([(await apotheke()).verzeichnis.stand, (await apotheke()).verzeichnis.anzahl], ['2027-01-31', 5004], 'Stand und Anzahl sind sichtbar');
ok([await namen('paracetamol'), await namen('SCHMERZFREI 500'), await namen('Dragees schlaf'), await namen('Epinephrin'), await namen('diphenhydramin')],
  [[[], ['Schmerzfrei 500 mg, Tabletten', 'Schmerzfrei & Schlaf, Dragées']], [[], ['Schmerzfrei 500 mg, Tabletten']], [[], ['Schmerzfrei & Schlaf, Dragées']], [[], ['Notpen, Injektionslösung']], [[], ['Schmerzfrei & Schlaf, Dragées']]], 'Suche nach Name, Wirkstoff und englischem Namen, ohne Akzente');
const viel = await mittel('füllmittel');
ok([viel.verzeichnis.length, viel.total, (await mittel('f')).total, (await mittel('%')).total, (await mittel('_ü')).total, (await mittel('altmittel')).total], [30, 5000, 0, 0, 0, 0], 'Lange Trefferlisten sind begrenzt, Sonderzeichen sind keine Platzhalter');
ok([await mittel('schmerz', ez), await mittel('schmerz', admin), await mittel('schmerz', leitung), (await call('nfz/lagerapotheke', { cookie: admin })).status], [403, 403, 403, 403], 'Nur das Notfallzentrum sucht Medikamente und sieht die Lagerapotheke');

const lagerNeu = async (body, cookie = nfz) => (await call('nfz/lagerNeu', { cookie, body }));
const schmerz = (await lagerNeu({ arzneimittelId: '100-1' })).data.id, pen = (await lagerNeu({ arzneimittelId: '200-1' })).data.id, eigen = (await lagerNeu({ name: ' Elektrolyte ', wirkstoff: 'Salze', staerke: '5 g' })).data.id;
ok([(await lagerNeu({ arzneimittelId: '100-1' })).status, (await lagerNeu({ name: 'elektrolyte', staerke: '5 G' })).status, (await lagerNeu({ arzneimittelId: '1-1' })).status, (await lagerNeu({ name: ' ' })).status, (await lagerNeu({ name: 'x'.repeat(201) })).status, (await lagerNeu({ name: 'x' }, admin)).status], [409, 409, 409, 400, 400, 403], 'Lagerapotheke ohne Doppelte, nur für das Notfallzentrum');
ok([await nfzTue('lagerSpeichern', { id: pen, staerke: '0.3 mg', bemerkung: 'Schrank 2', vorraetig: 'on' }), await nfzTue('lagerSpeichern', { id: schmerz, staerke: '', bemerkung: '' }), (await apotheke()).lager.map((l) => [l.name, l.staerke, l.bemerkung, l.vorraetig, l.geaendert_von, l.zugelassen])],
  [200, 200, [['Elektrolyte', '5 g', '', true, 'Nils NFZ', true], ['Notpen, Injektionslösung', '0.3 mg', 'Schrank 2', true, 'Nils NFZ', true], ['Schmerzfrei 500 mg, Tabletten', '', '', false, 'Nils NFZ', true]]], 'Stärke, Lagerort und Vorrat erfassen');
ok([await namen(''), await namen('paracetamol'), await namen('epinephrine')], [[['Elektrolyte', 'Notpen, Injektionslösung', 'Schmerzfrei 500 mg, Tabletten'], []], [['Schmerzfrei 500 mg, Tabletten'], ['Schmerzfrei & Schlaf, Dragées']], [['Notpen, Injektionslösung'], []]], 'Lagerapotheke steht zuoberst, Vorrätiges zuerst, nichts doppelt');

const gib = async (body) => nfzTue('eintrag', { patientId: messung, art: 'medikament', menge: '1', einheit: 'Tablette', weg: 'oral', ...body }), letzterEintrag = async () => (await protokollVon(messung)).at(-1);
ok([await gib({ lagerId: schmerz, menge: '2', name: 'Gift', wirkstoff: 'Gift' }), (await letzterEintrag()).text, (await letzterEintrag()).medikament],
  [200, 'Schmerzfrei 500 mg, Tabletten: 2 Tabletten, oral', { gabe: '2 Tabletten', name: 'Schmerzfrei 500 mg, Tabletten', weg: 'oral', wirkstoff: 'paracetamolum', betaeubungsmittel: false }], 'Abgabe nennt Medikament, Menge und Weg; der Name kommt nicht aus der Eingabe');
ok([await gib({ lagerId: pen, einheit: 'Fertigspritze / Pen', weg: 'intramuskulär', text: 'Oberschenkel rechts' }), (await letzterEintrag()).text], [200, 'Notpen, Injektionslösung (0.3 mg): 1 Fertigspritze / Pen, intramuskulär. Oberschenkel rechts'], 'Ergänzte Stärke steht im Eintrag');
ok([await gib({ arzneimittelId: '400-1', menge: '0,5', einheit: 'ml', weg: 'intravenös' }), (await letzterEintrag()).text, (await letzterEintrag()).medikament.betaeubungsmittel], [200, 'Morphium 10 mg/ml, Lösung: 0.5 ml, intravenös', true], 'Auch Medikamente ausserhalb der Lagerapotheke, Betäubungsmittel gekennzeichnet');
ok([await gib({ text: 'Tee mit Honig' }), (await letzterEintrag()).text, (await letzterEintrag()).medikament], [200, 'Tee mit Honig', null], 'Freier Text bleibt möglich');
const vorFalsch = (await protokollVon(messung)).length;
ok([(await gib({ lagerId: pen, menge: '' }))[1], (await gib({ lagerId: pen, menge: '0' }))[1], (await gib({ lagerId: pen, menge: '1-2' }))[1], (await gib({ lagerId: pen, einheit: '' }))[1], (await gib({ lagerId: pen, weg: 'egal' }))[1], (await gib({ lagerId: 999 }))[0], (await gib({ arzneimittelId: '300-1' }))[0], (await gib({}))[0], (await protokollVon(messung)).length],
  ['Menge: bitte erfassen', 'Menge: «0» ist keine gültige Zahl', 'Menge: «1-2» ist keine gültige Zahl', 'Bitte die Einheit wählen', 'Bitte die Art der Verabreichung wählen', 409, 409, 400, vorFalsch], 'Unvollständige Abgaben werden abgelehnt');

lieferung = ogd('2027-02-28', 100); marke = '"zwei"';
ok([await hole(), (await apotheke()).verzeichnis], ['Fehler: Nur 104 Arzneimittel in der Datei', { ...(await apotheke()).verzeichnis, stand: '2027-01-31', fehler: 'Nur 104 Arzneimittel in der Datei', anzahl: 5004 }], 'Eine unvollständige Datei ersetzt das Verzeichnis nicht');
lieferung = Buffer.from('<html>Wartung</html>'); const kaputt = await hole(); lieferung = null;
ok([kaputt, await hole(), (await apotheke()).verzeichnis.anzahl], ['Fehler: Keine ZIP-Datei', 'Fehler: Swissmedic antwortet mit 503', 5004], 'Bei Störungen gilt der bisherige Stand');
const ohneNotpen = Object.assign(lies(ogd('2027-03-31', 5000))); ohneNotpen.liste = ohneNotpen.liste.filter((a) => a.id !== '200-1').map((a) => (a.id === '100-1' ? { ...a, name: 'Schmerzfrei N 500 mg, Tabletten' } : a));
await (await import('../lib/arzneimittel.js')).speichere(ohneNotpen);
ok([(await apotheke()).lager.map((l) => [l.name, l.zugelassen, l.staerke]), (await apotheke()).verzeichnis.fehler, (await protokollVon(messung)).filter((l) => l.medikament).map((l) => l.medikament.name)],
  [[['Elektrolyte', true, '5 g'], ['Notpen, Injektionslösung', false, '0.3 mg'], ['Schmerzfrei N 500 mg, Tabletten', true, '']], null, ['Schmerzfrei 500 mg, Tabletten', 'Notpen, Injektionslösung (0.3 mg)', 'Morphium 10 mg/ml, Lösung']], 'Neues Verzeichnis: Lagerapotheke bleibt, Widerrufenes ist markiert, frühere Abgaben unverändert');
swissmedic.close();
ok([await nfzTue('lagerEntfernen', { id: eigen }), (await nfzTue('lagerEntfernen', { id: eigen }))[0], (await nfzTue('lagerSpeichern', { id: eigen }))[0], (await apotheke()).lager.length], [200, 409, 409, 2], 'Eintrag entfernen');
ok([await db('els_admin', 'stamm_dev', 'SELECT * FROM medizin.lagerapotheke'), await db('els_ez', 'ez_dev', 'SELECT * FROM medizin.arzneimittel'), await db('els_nfz', 'nfz_dev', "UPDATE medizin.arzneimittel SET name='x'")], ['42501', '42501', '42501'], 'DB: Lagerapotheke und Verzeichnis nur für das Notfallzentrum');

// Allergien
const allergie = (patientId, allergien) => nfzTue('allergien', { patientId, allergien });
ok([(await kranker(messung)).allergien, await allergie(messung, ''), (await kranker(messung)).allergien, (await letzterEintrag()).text], [null, 200, '', 'Allergien: noch nicht erfasst → keine bekannt'], '«Nicht gefragt» und «keine bekannt» sind zweierlei');
ok([await allergie(messung, ' Penicillin '), (await letzterEintrag()).text, await allergie(messung, 'Penicillin'), (await letzterEintrag()).text, (await allergie(messung))[0], (await allergie(messung, 'x'.repeat(501)))[0]], [200, 'Allergien: keine bekannt → Penicillin', 200, 'Allergien bestätigt: Penicillin', 400, 400], 'Allergien ändern und bestätigen, das Protokoll behält beides');
await nfzTue('armband', { patientId: messung, uid: '04ABAB00000001' }); await nfzTue('entlassen', { grundId: HEIM, patientId: messung });
ok((await allergie(messung, 'x'))[0], 409, 'Nach der Entlassung bleiben die Allergien stehen');
const folgefall = (await call('nfz/patientNeu', { cookie: nfz, body: { uid: '04ABAB00000001', neuerFall: true, anliegen: 'Husten' } })).data.id;
ok([(await kranker(folgefall)).allergien, (await protokollVon(folgefall)).at(-1).text], ['Penicillin', 'Allergien aus früherem Fall übernommen: Penicillin'], 'Bekannte Allergien kommen in den nächsten Fall');
await allergie(folgefall, ''); await nfzTue('entlassen', { grundId: HEIM, patientId: folgefall });
const dritter = (await call('nfz/patientNeu', { cookie: nfz, body: { uid: '04ABAB00000001', neuerFall: true } })).data.id;
ok((await kranker(dritter)).allergien, 'Penicillin', 'Eine früher genannte Allergie geht nicht durch «keine bekannt» in einem späteren Fall verloren');
await nfzTue('entlassen', { grundId: HEIM, patientId: dritter }); await nfzTue('wiederoeffnen', { patientId: messung, anliegen: 'Schwindel' });

// Fotos
const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64')}`;
const foto = async (datei, id = messung, cookie = nfz) => call('nfz/foto', { cookie, body: { patientId: id, datei, text: 'Schnitt linker Unterarm' } });
const standVorher = (await kranker(messung)).letzter_eintrag;
const bildId = (await foto(JPEG)).data.id;
const holeBild = async (cookie, id = bildId) => { const r = await fetch(`${BASE}/api/nfz/bild/${id}`, { headers: { cookie: cookie ?? '' } }); return [r.status, r.headers.get('content-type'), r.headers.get('cache-control')]; };
ok(await holeBild(nfz), [200, 'image/jpeg', 'no-store'], 'Foto gespeichert und nicht zwischengespeichert');
ok([(await holeBild(ez))[0], (await holeBild(leitung))[0], (await holeBild(admin))[0], (await holeBild())[0], (await foto(JPEG, messung, ez)).status], [403, 403, 403, 401, 403], 'Fotos sieht und erfasst nur das Notfallzentrum');
ok([(await protokollVon(messung)).at(-1).bild_id, (await kranker(messung)).letzter_eintrag > standVorher], [bildId, true], 'Foto steht im Protokoll, andere Fenster laden den Fall neu');
ok([(await foto('data:image/png;base64,iVBORw0KGgo=')).status, (await foto('data:image/jpeg;base64,PGh0bWw+')).status, (await foto(`data:image/jpeg;base64,${Buffer.concat([Buffer.from([255, 216, 255]), Buffer.alloc(4_000_000)]).toString('base64')}`)).status], [400, 400, 400], 'Andere und zu grosse Dateien abgelehnt');
ok([await db('els_ez', 'ez_dev', 'SELECT * FROM medizin.bild'), await db('els_leitung', 'leitung_dev', 'SELECT * FROM medizin.bild'), await db('els_admin', 'stamm_dev', 'SELECT * FROM medizin.bild')], ['42501', '42501', '42501'], 'DB: Andere Rollen lesen keine Fotos');
ok([await db('els_nfz', 'nfz_dev', "UPDATE medizin.bild SET daten='x'"), await db('els_nfz', 'nfz_dev', 'DELETE FROM medizin.bild')], ['P0001', '42501'], 'DB: Foto lässt sich nicht austauschen oder spurlos löschen');
ok([(await nfzTue('fotoEntfernen', { patientId: messung, bildId, begruendung: ' ' }))[0], (await nfzTue('fotoEntfernen', { patientId: p, bildId, begruendung: 'x' }))[0]], [400, 409], 'Entfernen verlangt Begründung und den richtigen Fall');
await nfzTue('entlassen', { patientId: messung, grundId: gruende['Behandelt / entlassen'] });
ok([(await foto(JPEG)).status, await nfzTue('fotoEntfernen', { patientId: messung, bildId, begruendung: 'Falscher Patient' }), (await holeBild(nfz))[0], (await protokollVon(messung)).at(-1).text], [409, 200, 404, 'Foto entfernt: Falscher Patient'], 'Entfernen geht auch nach der Entlassung, der Vermerk bleibt');
ok((await nfzTue('fotoEntfernen', { patientId: messung, bildId, begruendung: 'x' }))[0], 409, 'Foto lässt sich nur einmal entfernen');

// Nachtraege: Zeitpunkt des Geschehens neben dem Zeitpunkt des Eintragens
const akten = (await call('nfz/patientNeu', { cookie: nfz, body: { ohneBand: true, name: 'Nora Nachtrag', anliegen: 'Atemnot' } })).data.id;
const vor = (min) => feldzeit(Date.now() - min * 60_000), inAkte = (aktion, body) => nfzTue(aktion, { patientId: akten, ...body }), dieAkte = async () => (await call(`nfz/akte/${akten}`, { cookie: nfz })).data;
const v20 = vor(20);
ok([await inAkte('eintrag', { art: 'befund', text: 'jetzt', zeitpunkt: '' }), await inAkte('eintrag', { art: 'befund', text: 'früher', zeitpunkt: v20 }), await inAkte('eintrag', { art: 'befund', text: 'diese Minute', zeitpunkt: vor(0) })], [200, 200, 200], 'Einträge mit und ohne Zeitpunkt');
const nachtraege = (await dieAkte()).protokoll;
ok([nachtraege.map((l) => l.text), nachtraege.map((l) => l.geschehen && feldzeit(l.geschehen)), Date.now() - new Date(nachtraege[0].zeit) < 60_000], [['früher', 'Aufnahme zu Fuss, ohne Armband', 'jetzt', 'diese Minute'], [v20, null, null, null], true], 'Nachtrag steht am richtigen Ort und behält die Zeit des Eintragens');
ok([await inAkte('eintrag', { art: 'befund', text: 'x', zeitpunkt: vor(-10) }), await inAkte('eintrag', { art: 'befund', text: 'x', zeitpunkt: vor(60 * 24 * 3) }), await inAkte('eintrag', { art: 'befund', text: 'x', zeitpunkt: '2027-02-31T10:00' }), await inAkte('eintrag', { art: 'befund', text: 'x', zeitpunkt: 5 })].map((x) => [x[0], /Zukunft|vor der Aufnahme|Datum und Uhrzeit/.exec(x[1])?.[0]]),
  [[400, 'Zukunft'], [400, 'vor der Aufnahme'], [400, 'Datum und Uhrzeit'], [400, 'Datum und Uhrzeit']], 'Unmögliche Zeitpunkte abgelehnt');
ok([await inAkte('eintrag', { art: 'vitalwerte', werte: { [vf.Herzfrequenz]: '88' }, zeitpunkt: vor(15) }), await inAkte('eintrag', { art: 'medikament', text: 'Tee', zeitpunkt: vor(14) }), (await call('nfz/foto', { cookie: nfz, body: { patientId: akten, datei: JPEG, zeitpunkt: vor(13) } })).status, (await dieAkte()).protokoll.filter((l) => l.geschehen).map((l) => l.art)],
  [200, 200, 200, ['befund', 'vitalwerte', 'medikament', 'foto']], 'Auch Vitalwerte, Medikamente und Fotos lassen sich nachtragen');

// Dokumente
const pdf = (inhalt = '%PDF-1.4 Test', typ = 'application/pdf') => `data:${typ};base64,${Buffer.from(inhalt).toString('base64')}`;
const lege = (datei, cookie = nfz) => call('nfz/dokument', { cookie, body: { patientId: akten, datei, text: 'Bericht' } });
const dok = (await lege(pdf())).data.id;
ok([await holeBild(nfz, dok), (await holeBild(ez, dok))[0], (await lege(pdf(), ez)).status, (await dieAkte()).protokoll.filter((l) => l.art === 'dokument').map((l) => [l.text, l.bild_id])], [[200, 'application/pdf', 'no-store'], 403, 403, [['Bericht', dok]]], 'PDF abgelegt, nur für das Notfallzentrum');
ok([(await lege(pdf('<html>'))).status, (await lege(pdf('%PDF-', 'text/html'))).status, (await lege(null)).status, (await lege(pdf('%PDF-' + 'x'.repeat(10_000_000)))).status, (await foto(pdf('%PDF-1.4'), akten)).status], [400, 400, 400, 400, 400], 'Andere und zu grosse Dokumente abgelehnt');
ok([await inAkte('fotoEntfernen', { bildId: dok, begruendung: 'Falsche Person' }), (await holeBild(nfz, dok))[0], (await dieAkte()).protokoll.at(-1).text], [200, 404, 'Dokument entfernt: Falsche Person'], 'Dokument lässt sich mit Begründung entfernen');

// SAMPLER
ok([await inAkte('sampler', { antworten: { S: 'Atemnot', A: '', E: 'Geländespiel' } }), (await kranker(akten)).allergien, (await dieAkte()).protokoll.at(-1).text], [200, '', 'S Symptome: Atemnot\nA Allergien: keine bekannt\nE Ereignis: Geländespiel'], 'SAMPLER erfasst, «A» setzt die Allergien des Falls');
ok([await inAkte('sampler', { antworten: { S: 'Atemnot', A: 'Pollen', E: '' } }), (await kranker(akten)).allergien, (await dieAkte()).protokoll.at(-1).text], [200, 'Pollen', 'A Allergien: keine bekannt → Pollen\nE Ereignis: Angabe entfernt'], 'Nur Geändertes kommt ins Protokoll');
ok([(await inAkte('sampler', { antworten: { S: 'Atemnot' } }))[0], (await inAkte('sampler', { antworten: { X: 'y' } }))[0], (await inAkte('sampler', { antworten: { S: 5 } }))[0], (await inAkte('sampler', { antworten: { S: 'x'.repeat(2001) } }))[0], (await inAkte('sampler', {}))[0]], [400, 400, 400, 400, 400], 'SAMPLER ohne Änderung oder mit falschen Angaben abgelehnt');

// Sauerstoff
const o2 = async () => (await dieAkte()).sauerstoff, o2Text = async () => (await dieAkte()).protokoll.filter((l) => l.art === 'sauerstoff').sort((a, b) => a.id - b.id).map((l) => l.text);
const MASKE = { art: 'Maske mit Reservoir', liter: '10' }, b30 = vor(30);
ok([await inAkte('sauerstoffNeu', { ...MASKE, beginn: b30 }), (await o2()).map((g) => [g.art, g.liter, feldzeit(g.beginn), g.ende])], [200, [['Maske mit Reservoir', 10, b30, null]]], 'Sauerstoff mit früherem Beginn läuft');
const [gabe] = await o2(), aendere = (body) => inAkte('sauerstoffAendern', { id: gabe.id, version: 1, ...MASKE, beginn: b30, ...body });
ok([(await aendere({}))[0], (await aendere({ liter: '0' }))[0], (await aendere({ liter: '150' }))[0], (await aendere({ art: 'Zelt' }))[0], (await aendere({ beginn: '' }))[0], (await aendere({ ende: vor(40) }))[1], (await aendere({ liter: '4', zeitpunkt: vor(40) }))[1]], [400, 400, 400, 400, 400, 'Ende liegt vor dem Beginn', 'Die Änderung liegt vor dem Beginn'], 'Ungültige Änderungen am Sauerstoff abgelehnt');
ok([await aendere({ liter: '6,5', zeitpunkt: vor(12) }), (await aendere({ liter: '8' }))[0], await o2Text()], [200, 409, ['Beginn: Maske mit Reservoir, 10 l/min', 'Geändert: 10 → 6.5 l/min']], 'Menge geändert, eine veraltete Eingabe überschreibt nichts');
ok([await aendere({ version: 2, liter: '6.5', ende: vor(5) }), (await o2Text()).at(-1), (await inAkte('sauerstoffBeenden', { id: gabe.id }))[0]], [200, 'Ende: Maske mit Reservoir, 6.5 l/min, nach 25 min', 409], 'Ende nachgetragen');

// Infusion
const infusion = async () => (await dieAkte()).infusion, ZUGANG = { zugang: 'i.v.', ort: 'Unterarm', seite: 'links', loesung: 'nichts' };
ok([await inAkte('infusionNeu', { ...ZUGANG, beginn: b30 }), (await dieAkte()).protokoll.filter((l) => l.art === 'infusion').map((l) => [l.text, feldzeit(l.geschehen)])], [200, [['Beginn: i.v. Unterarm links, nichts angeschlossen', b30]]], 'Zugang mit früherem Beginn erfasst');
const [venflon] = await infusion();
ok([await inAkte('infusionAendern', { id: venflon.id, version: 1, ...ZUGANG, loesung: 'Ringerfundin', beginn: b30, ende: vor(5), zeitpunkt: vor(20) }), (await dieAkte()).protokoll.filter((l) => l.art === 'infusion').map((l) => l.text).slice(1)], [200, ['Geändert: Angeschlossen: nichts → Ringerfundin', 'Stopp: i.v. Unterarm links, Ringerfundin, nach 25 min']], 'Infusion angeschlossen und Stopp nachgetragen');
ok([(await inAkte('infusionNeu', { ...ZUGANG, seite: '' }))[0], (await inAkte('infusionNeu', { ...ZUGANG, ort: 'Sonstiges' }))[0], (await inAkte('infusionNeu', { ...ZUGANG, zugang: 'x' }))[0], (await inAkte('infusionNeu', { ...ZUGANG, loesung: 'Bier' }))[0], (await inAkte('infusionBeenden', { id: venflon.id }))[0]], [400, 400, 400, 400, 409], 'Unvollständige Infusionen abgelehnt');
ok([await inAkte('infusionNeu', { zugang: 'i.o.', ort: 'Tibia', seite: 'links', loesung: 'NaCl 0.9%' }), await inAkte('infusionNeu', { zugang: 'i.o.', ort: 'Sonstiges', ort_text: 'Brustbein', loesung: 'Glucose 5%', beginn: vor(3), ende: vor(2) }), (await infusion()).map((g) => g.seite).includes('')], [200, 200, true], 'Sonstiger Ort braucht keine Seite');
ok([await inAkte('allergien', { allergien: 'Keine.' }), (await kranker(akten)).allergien, await inAkte('allergien', { allergien: 'Keine Milch' }), (await kranker(akten)).allergien], [200, '', 200, 'Keine Milch'], '«keine» gilt als keine bekannt und nicht als Allergie');

ok([await inAkte('sauerstoffNeu', { art: 'Nasenbrille', liter: '2' }), (await nfzTue('sauerstoffBeenden', { patientId: messung, id: (await o2())[0].id }))[0], await inAkte('entlassen', { grundId: HEIM }), (await dieAkte()).patient.geschlossen === (await o2()).find((g) => g.art === 'Nasenbrille').ende, (await dieAkte()).protokoll.slice(-3).map((l) => l.text), (await inAkte('sauerstoffNeu', MASKE))[0]],
  [200, 409, 200, true, ['Bei der Entlassung noch vorhanden: Nasenbrille, 2 l/min', 'Bei der Entlassung noch vorhanden: i.o. Tibia links, NaCl 0.9%', 'Behandelt / entlassen'], 409], 'Entlassung hält fest, was noch läuft, danach ist nichts mehr änderbar');
ok([await inAkte('uebergabeprotokoll', { an: 'Rettung Test', ziel: '', text: 'stabil' }), (await dieAkte()).protokoll.at(-1).text, (await dieAkte()).besuche.map((b) => b.anliegen), (await call('nfz/uebergabeprotokoll', { cookie: ez, body: { patientId: akten } })).status, (await inAkte('uebergabeprotokoll', { an: 'x'.repeat(301) }))[0]],
  [200, 'Übergabeprotokoll erstellt für Rettung Test · stabil', ['Atemnot'], 403, 400], 'Übergabeprotokoll wird festgehalten, auch nach der Entlassung');
ok([await db('els_ez', 'ez_dev', 'SELECT * FROM medizin.infusion'), await db('els_nfz', 'nfz_dev', 'DELETE FROM medizin.infusion'), await db('els_ez', 'ez_dev', 'SELECT * FROM medizin.sauerstoff'), await db('els_admin', 'stamm_dev', 'SELECT * FROM medizin.sauerstoff'), await db('els_nfz', 'nfz_dev', 'DELETE FROM medizin.sauerstoff'), await db('els_nfz', 'nfz_dev', "UPDATE medizin.bild SET typ='application/pdf'")], ['42501', '42501', '42501', '42501', '42501', '42501'], 'DB: Sauerstoff und Infusion nur für das Notfallzentrum und nicht löschbar');

// Armband: was USB-Leser je nach Einstellung und Tastaturbelegung liefern
ok(['04A1B2C3D4E5F6', '04a1b2c3d4e5f6\n', '04:A1:B2:C3:D4:E5:F6', '04éA1éB2éC3éD4éE5éF6', "04'A1'B2'C3'D4'E5'F6"].map((x) => liesBand(x).uid), Array(5).fill('04A1B2C3D4E5F6'), 'Bandnummer wird in allen Schreibweisen erkannt');
ok([['', 'zuerst'], ['04A1B2C3', 'kurze'], ['1304579823465718', 'Dezimalzahl'], ['F6E5D4C3B2A104', 'rückwärts'], ['04A1B2C3D4E5F604A1', 'wurden 18'], ['Hallo', 'keine Armbandnummer']].map(([x, wort]) => !liesBand(x).uid && liesBand(x).fehler.includes(wort)), Array(6).fill(true), 'Falsches Format wird benannt');

// Lagerplan (WMTS in LV95): Umrechnung gegen den Dienst REFRAME von swisstopo
const [ost, nord] = nachLV95([8.301211, 46.502822]);
ok(Math.hypot(ost - 2666210.936, nord - 1150531.392) < 1.5, true, 'Lagerplatz liegt in LV95 am richtigen Ort');
const stufe = (id, spalteVon, spalteBis, zeileVon, zeileBis) => ({ id: String(id), meter: id, links: 2420000, oben: 1350000, pixel: 256, grenzen: { spalteVon, spalteBis, zeileVon, zeileBis } });
const stufen = [stufe(10, 95, 96, 77, 78), stufe(1, 953, 969, 771, 787), stufe(0.5, 1907, 1939, 1543, 1575)];
const kachelZu = (z, lng, lat) => { const b = (lat * Math.PI) / 180; return [2 ** z * (lng + 180) / 360, 2 ** z * (1 - Math.asinh(Math.tan(b)) / Math.PI) / 2]; };
const abweichung = (z, punkt) => {
  const [fx, fy] = kachelZu(z, ...punkt), plan = plane({ z, x: Math.floor(fx), y: Math.floor(fy) }, stufen), [e, n] = nachLV95(punkt), { meter } = plan.stufe;
  const px = (e - 2420000) / meter - plan.spalteVon * 256, py = (1350000 - n) / meter - plan.zeileVon * 256, [a, b, c, d, tx, ty] = plan.matrix;
  return [plan.stufe.id, Math.hypot(a * px + c * py + tx - (fx % 1) * 512, b * px + d * py + ty - (fy % 1) * 512) < 1];
};
ok([abweichung(17, [8.301211, 46.502822]), abweichung(18, [8.3055, 46.4990]), abweichung(13, [8.29, 46.51])], [['1', true], ['0.5', true], ['10', true]], 'Kacheln des Lagerplans landen auf den Pixel genau');
ok(plane({ z: 17, x: 0, y: 0 }, stufen).kacheln, [], 'Ausserhalb des Lagerplatzes wird nichts geladen');

// Cevi.DB-Login: Rollen aus den Gruppen, sichere Ruecksprungadressen
const zuordnungen = [{ rolle: 'nfz', gruppe_id: 7, cevidb_rolle: '' }, { rolle: 'ez', gruppe_id: 8, cevidb_rolle: 'Leitung' }, { rolle: 'leitung', gruppe_id: 8, cevidb_rolle: '' }];
const rolle = (group_id, role_name) => ({ group_id, role_name });
ok(rollenAus([rolle(7, 'Mitglied')], zuordnungen), ['nfz'], 'Zuordnung ohne Cevi.DB-Rolle gilt für alle in der Gruppe');
ok(rollenAus([rolle(8, 'Mitglied')], zuordnungen), ['leitung'], 'Zuordnung mit Cevi.DB-Rolle nur für diese Rolle');
ok(rollenAus([rolle(8, 'Leitung'), rolle(7, 'Mitglied')], zuordnungen), ['ez', 'leitung', 'nfz'], 'Mehrere Rollen zur Wahl');
ok(rollenAus([rolle(9, 'Mitglied')], zuordnungen, [9]), ['admin'], 'Gruppe aus CEVIDB_GROUP_ADMIN wird Administration');
ok(rollenAus(undefined, zuordnungen), [], 'Profil ohne Rollen gibt keinen Zugang');
const adminzuordnungen = [{ rolle: 'admin', gruppe_id: 7, cevidb_rolle: '', bereiche: ['notfallzentrum'] }, { rolle: 'admin', gruppe_id: 8, cevidb_rolle: 'Leitung', bereiche: ['einsatzmittel'] }, { rolle: 'admin', gruppe_id: 9, cevidb_rolle: '', bereiche: ['system'] }, { rolle: 'ez', gruppe_id: 10, cevidb_rolle: '', bereiche: [] }];
const ALLE_BEREICHE = ['einsatzmittel', 'einsatzfuehrung', 'notfallzentrum', 'system'];
ok([[rolle(7, 'x')], [rolle(7, 'x'), rolle(8, 'Leitung')], [rolle(8, 'Mitglied')], [rolle(9, 'x')], [rolle(10, 'x')], undefined].map((r) => bereicheAus(r, adminzuordnungen)), [['notfallzentrum'], ['einsatzmittel', 'notfallzentrum'], [], ALLE_BEREICHE, [], []], 'Bereiche aller Gruppen einer Person zählen zusammen');
ok(bereicheAus([rolle(7, 'x')], adminzuordnungen, [7]), ALLE_BEREICHE, 'Gruppe aus CEVIDB_GROUP_ADMIN hat Vollzugriff');
ok(['/foto', '//boese.ch', '/\\boese.ch', 'https://boese.ch', undefined].map(ziel), ['/foto', '/', '/', '/', '/'], 'Nach dem Login nur auf Seiten des ELS');
ok(['/\t/boese.ch', '/.//boese.ch', '/\n//boese.ch', '/a/..//boese.ch', '/behandlung/12', '/rapport?tag=2027-07-20'].map(ziel), ['/', '/', '/', '/', '/behandlung/12', '/rapport?tag=2027-07-20'], 'Auch versteckte fremde Adressen abgelehnt, Unterseiten bleiben erhalten');
ok([gescheitert('/behandlung/12', 'fehler'), gescheitert('/rapport?tag=2027-07-20', 'abgebrochen'), gescheitert(undefined, 'abgebrochen')], ['/behandlung/12?anmeldung=fehler', '/rapport?tag=2027-07-20&anmeldung=abgebrochen', '/?anmeldung=abgebrochen'], 'Missglückte Anmeldung führt zur geöffneten Seite zurück');

// Adressen der Module
ok(['#aufnahme', '#behandlung', '#behandlung/12', '#behandlung/x', '#lagerapotheke', '#raeume', '#', '', '#constructor', '#//boese.ch'].map(vonFrueher), ['/notfallzentrum', '/behandlung', '/behandlung/12', '/behandlung', '/lagerapotheke', '/admin/raeume', null, null, null, null], 'Alte Lesezeichen führen auf die neue Adresse');
ok(['/behandlung/12', '/behandlung', '/behandlung/0', '/behandlung/-1', '/behandlung/12x', '/behandlung/99999999999'].map(nummer), [12, null, null, null, null, null], 'Nummer aus der Adresse');
ok([passt('/behandlung/12', 'nfz'), passt('/behandlung/12', 'ez'), passt('/einsatzzentrale', 'leitung'), passt('/admin', 'nfz'), passt('/', 'nfz')], [true, false, true, false, true], 'Welche Rolle zu welcher Adresse gehört');
const seite = async (pfad) => (await fetch(`${BASE}${pfad}`)).status;
ok(await Promise.all(['/', '/einsatzzentrale', '/einsatzzentrale/12', '/karte', '/wallboard', '/rapport', '/rapport/gesamt', '/notfallzentrum', '/behandlung', '/behandlung/12', '/lagerapotheke', '/uebergabe', '/uebergabe/12', '/foto', '/admin', '/admin/raeume', '/anleitung'].map(seite)), Array(17).fill(200), 'Jede Adresse lässt sich direkt öffnen');
ok(await Promise.all(['/gibtesnicht', '/notfallzentrum/12', '/behandlung/12/x'].map(seite)), [404, 404, 404], 'Unbekannte Adressen gibt es nicht');

// Rolle wechseln: nur unter den eigenen Rollen, ohne die Anmeldung zu verlaengern
const wechsel = (cookie, rolle) => call('login/rolle', { cookie, body: { rolle } });
const ich = async (cookie) => (await call('me', { cookie })).data;
const sitzung = (person, sekunden) => `els=${createSession(person, sekunden)}`;
const beideRollen = sitzung({ name: 'Bea Beide', rolle: 'ez', rollen: ['ez', 'nfz'] }, 600), nachher = sitzungAus(await fetch(`${BASE}/api/login/rolle`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: beideRollen }, body: '{"rolle":"nfz"}' }));
ok([(await call('ez/lage', { cookie: beideRollen })).status, (await call('nfz/uebersicht', { cookie: beideRollen })).status], [200, 403], 'Mehrere Rollen: es gilt nur die aktive');
ok([(await call('ez/lage', { cookie: nachher })).status, (await call('nfz/uebersicht', { cookie: nachher })).status, (await ich(nachher)).name], [403, 200, 'Bea Beide'], 'Nach dem Wechsel gilt nur die neue Rolle');
ok((await ich(nachher)).bis <= (await ich(beideRollen)).bis, true, 'Ein Wechsel verlängert die Anmeldung nicht');
ok([(await wechsel(beideRollen, 'admin')).status, (await wechsel(nachher, 'leitung')).status, (await wechsel(beideRollen, 'constructor')).status, (await wechsel(undefined, 'ez')).status], [403, 403, 403, 401], 'Kein Wechsel zu einer fremden Rolle und nicht ohne Anmeldung');
ok([(await ich(sitzung({ name: 'Nur EZ', rolle: 'ez' }))).rollen, (await wechsel(sitzung({ name: 'Nur EZ', rolle: 'ez' }), 'nfz')).status], [['ez'], 403], 'Wer nur eine Rolle hat, kann nicht wechseln');
ok((await call('me', { cookie: `${beideRollen}x` })).data.rolle, undefined, 'Veränderte Sitzung gilt nicht');
ok((await call('status')).data, { status: 'ok' }, 'Status meldet die Datenbank');

// Journal: Seiten und Administration
const blatt = async (rest, cookie = ez) => (await call(`ez/journal?${rest}`, { cookie })).data;
for (let i = 1; i <= 25; i++) await call('ez/journal', { cookie: ez, body: { text: `Meldung ${i}` } });
const alles = await journalVon(ez), ohneAdmin = await journalVon(ez, '');
ok([ohneAdmin.length < alles.length, ohneAdmin.some((j) => j.text.startsWith('Administration:')), alles.filter((j) => j.administration).every((j) => j.text.startsWith('Administration:'))], [true, false, true], 'Einträge der Administration erscheinen nur auf Wunsch');
const s1 = await blatt('anzahl=20'), s2 = await blatt(`anzahl=20&seite=2&bis=${s1.letzter}`);
ok([s1.eintraege.length, s1.total, s1.eintraege.at(-1).id > s2.eintraege[0].id], [20, ohneAdmin.length, true], 'Journal kommt seitenweise, neuste zuerst');
await call('ez/journal', { cookie: ez, body: { text: 'Administration: von Hand' } });
const s2neu = await blatt(`anzahl=20&seite=2&bis=${s1.letzter}`);
ok([s2neu.eintraege.map((j) => j.id), s2neu.neue], [s2.eintraege.map((j) => j.id), 1], 'Neue Einträge verschieben die Seite nicht, werden aber gemeldet');
ok((await blatt('anzahl=20')).eintraege[0].text, 'Administration: von Hand', 'Freitext gilt nie als Administration und bleibt sichtbar');
ok((await blatt(`einsatz=${zweiter}`)).eintraege.every((j) => j.einsatz_id === zweiter), true, 'Journal eines Einsatzes');
ok([(await call('ez/journal?seite=x', { cookie: ez })).status, (await call('ez/journal', { cookie: nfz })).status, (await call('ez/journal', { cookie: admin })).status], [400, 403, 403], 'Ungültige Seite und andere Rollen abgelehnt');

// Statistik
const stat = async (tag, cookie = leitung) => (await call(`ez/statistik${tag ? `?tag=${tag}` : ''}`, { cookie })).data;
const st = await stat(), lageJetzt = await lageEz();
const zaehle = (l) => l.reduce((x, y) => x + y.anzahl, 0);
ok([st.zahlen.eroeffnet, st.stunden.reduce((x, y) => x + y), zaehle(st.arten), zaehle(st.prios), st.verlauf.at(-1).anzahl, st.einsaetze.length], Array(6).fill(lageJetzt.einsaetze.length), 'Alle Aufteilungen ergeben die Anzahl Einsätze');
ok([st.zahlen.offen, st.notrufe.offen, st.stunden.length, st.verlauf.length], [lageJetzt.einsaetze.filter((x) => !x.geschlossen).length, lageJetzt.notrufe.length, 24, 14], 'Laufende Einsätze und offene Notrufe stimmen mit der Lage überein');
ok(st.zahlen.abgeschlossen, zaehle(st.abschluesse), 'Abschlussarten ergeben die abgeschlossenen Einsätze');
const saalJetzt = await saal();
ok([st.notfallzentrum.wartend + st.notfallzentrum.behandlung, st.notfallzentrum.unterwegs, st.notfallzentrum.plaetze], [saalJetzt.patienten.filter((x) => !x.geschlossen).length, saalJetzt.angemeldet.length, saalJetzt.raeume.reduce((x, r) => x + r.plaetze, 0)], 'Zahlen des Notfallzentrums stimmen');
ok(/Anna|Gast|Handgelenk|Verstorben/.test(JSON.stringify(st)), false, 'Statistik enthält weder Patienten noch Diagnosen');
// eine Einheit eines eigenen Typs faehrt, danach verschwinden Einheit und Typ
await verwalte('typSpeichern', { name: 'Drohne', icon: 'heart' });
await verwalte('einheitSpeichern', { name: 'Drohne 1', typId: (await stamm()).typen.find((t) => t.name === 'Drohne').id });
const drohne = (await lageEz()).einheiten.find((x) => x.name === 'Drohne 1');
const flug = (await neuerEinsatz({ stichwort: 'Suche', art: HILFE, prio: '3' }, { einheiten: [drohne.id] })).data.id;
const typZahl = async () => { const t = (await stat()).typen.find((x) => x.name === 'Drohne'); return [t.einsaetze, t.einheiten, t.im_einsatz]; };
ok(await typZahl(), [1, 1, 1], 'Einsatz zählt beim Einheitstyp');
await call('ez/abschliessen', { cookie: ez, body: { einsatzId: flug, abschlussartId: (await lageEz()).abschlussarten.find((x) => x.aktiv).id } });
const erledigt = (await lageEz()).einsaetze.filter((x) => x.geschlossen), zeiten = erledigt.map((x) => +new Date(x.eroeffnet));
ok([zeiten, erledigt.some((x, i) => i && x.prio < erledigt[i - 1].prio)], [[...zeiten].sort((a, b) => b - a), true], 'Abgeschlossene Einsätze stehen nach Zeit, nicht nach Priorität');
ok([await verwalte('einheitLoeschen', { id: drohne.id }), await verwalte('typLoeschen', { id: drohne.typ_id ?? (await stamm()).typen.find((t) => t.name === 'Drohne').id }), await typZahl()], [200, 200, [1, 0, 0]], 'Gelöschte Einheit und gelöschter Typ bleiben in der Statistik');
const gestern = new Date(Date.parse(`${st.tag}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
const alt = await stat(gestern);
ok([alt.tag, alt.zahlen.eroeffnet, alt.einsaetze.length, alt.notfallzentrum.patienten], [gestern, 0, 0, 0], 'Vortag ist leer');
ok([(await call('ez/statistik?tag=2027-02-31', { cookie: ez })).status, (await call('ez/statistik?tag=x', { cookie: ez })).status, (await call('ez/statistik', { cookie: nfz })).status, (await call('ez/statistik', { cookie: admin })).status, (await call('ez/statistik')).status], [400, 400, 403, 403, 401], 'Ungültiger Tag und andere Rollen abgelehnt');
ok(await db('els_nfz', 'nfz_dev', 'SELECT core.notfallzentrum_zahlen(now(), now())'), '42501', 'DB: Nur Einsatzzentrale und Leitung rufen die Zahlen ab');

// Daten löschen
const code = async (umfang, cookie = admin) => (await call('admin/loeschcode', { cookie, body: { umfang } })).data;
const loesche = (c, rest, cookie = admin) => call('admin/datenLoeschen', { cookie, body: { codeId: c.id, code: c.code, verstanden: 'on', ...rest } });
ok([(await call('admin/loeschcode', { cookie: ez, body: { umfang: 'alles' } })).status, (await loesche({ id: 'x', code: 'x' }, {}, ez)).status], [403, 403], 'EZ kann keine Daten löschen');
const vorher = (await lageEz()).einsaetze.length;
let c = await code('einsatzdaten');
ok([c.bestand.einsaetze, c.bestand.patienten, c.bestand.raeume], [vorher, 14, 2], 'Umfang wird vor dem Löschen angezeigt');
ok([(await loesche(c, { code: 'FALSCH' })).status, (await loesche(c)).status], [400, 409], 'Falscher Code löscht nichts und verbraucht den Code');
ok((await loesche(await code('einsatzdaten'), { verstanden: undefined })).status, 400, 'Ohne Bestätigung wird nichts gelöscht');
const andere = (await call('login', { body: { name: 'Andere Admin', rolle: 'admin' } })).cookie;
ok((await loesche(await code('einsatzdaten'), {}, andere)).status, 409, 'Code gilt nur für die Person, die ihn angefordert hat');
ok((await lageEz()).einsaetze.length, vorher, 'Bis hier ist nichts gelöscht');
const einheitenVorher = (await lageEz()).einheiten.map((x) => x.name);
c = await code('einsatzdaten');
ok([(await loesche(c)).status, (await loesche(c)).status], [200, 409], 'Einsatzdaten gelöscht, Code gilt nur einmal');
let leer = await lageEz();
ok([leer.einsaetze.length, leer.notrufe.length, leer.journal.map((j) => j.text)], [0, 0, ['Administration: Alle Einsatz- und Patientendaten gelöscht']], 'Übrig bleibt nur der Eintrag über das Löschen');
ok([leer.einheiten.map((x) => x.name), leer.einheiten.every((x) => x.kategorie !== 'im_einsatz' && !x.einsatz_id)], [einheitenVorher, true], 'Einheiten bleiben und sind frei');
const nachLoeschen = (await call('nfz/uebersicht', { cookie: nfz })).data;
ok([nachLoeschen.angemeldet, nachLoeschen.patienten, (await apotheke()).lager.length], [[], [], 2], 'Patienten sind gelöscht, die Lagerapotheke bleibt');
ok([nachLoeschen.raeume.length > 0, nachLoeschen.raeume.some((r) => r.kategorie === 'belegt')], [true, false], 'Räume bleiben, keiner ist mehr belegt');

ok((await call('nfz/patientNeu', { cookie: nfz, body: { uid: '04A1B2C3D4E5F6' } })).status, 200, 'Personenliste zu den Armbändern bleibt');
ok((await neuerEinsatz({ stichwort: 'Neu', art: HILFE })).data.id, 1, 'Einsatznummern beginnen wieder bei 1');

// Notfallzentrum im Tagesrapport. Anna ist schon da, zu Fuss gekommen
const rapport = async (tag, cookie = leitung) => (await call(`ez/rapport${tag ? `?tag=${tag}` : ''}`, { cookie })).data;
const nimmAuf = async (body = { ohneBand: true }) => (await call('nfz/patientNeu', { cookie: nfz, body })).data.id;
for (let i = 0; i < 2; i++) await call('ez/patientAnmelden', { cookie: ez, body: { einsatzId: 1, einschaetzung: '' } });
const [melde1, melde2] = (await saal()).angemeldet, tagesraum = (await saal()).raeume[0];
await nimmAuf({ uid: '04A1B2C3D4E5F6', anmeldungId: melde1.id });
const verletzt = await nimmAuf({ ohneBand: true, anmeldungId: melde2.id }), zuFuss = await nimmAuf(), ungeduldig = await nimmAuf();
const behandle = async (id) => {
  await nfzTue('raumstatus', { raumId: tagesraum.id, statusId: rs.Frei }); await nfzTue('verlegen', { patientId: id, raumId: tagesraum.id });
};
// Zeiten in Minuten ab der Aufnahme, erst nach dem Entlassen gesetzt
const setzeZeiten = (id, gesichtet, von, bis) => db('els_nfz', 'nfz_dev', `UPDATE medizin.aufnahme SET gesichtet = zeit + interval '${gesichtet} min', beendet = zeit + interval '${bis} min',
  belegt = tstzmultirange(tstzrange(zeit + interval '${von} min', zeit + interval '${bis} min')) WHERE patient_id = ${id}`);

for (const s of [3, 2]) await nfzTue('sichtung', { patientId: verletzt, sichtung: s });
await behandle(verletzt); await nfzTue('sichtung', { patientId: verletzt, sichtung: 5 });
await nfzTue('entlassen', { patientId: verletzt, grundId: HEIM }); await nfzTue('grundKorrigieren', { patientId: verletzt, grundId: gruende['An Rettungsdienst abgegeben'], begruendung: 'Vertippt' });
await nfzTue('sichtung', { patientId: zuFuss, sichtung: 4 }); await behandle(zuFuss); await nfzTue('entlassen', { patientId: zuFuss, grundId: HEIM }); await nfzTue('entlassen', { patientId: ungeduldig, grundId: gruende['In Begleitung entlassen'] });
await setzeZeiten(verletzt, 2, 12, 35); await setzeZeiten(zuFuss, 4, 30, 40);
await nfzTue('wiederoeffnen', { patientId: verletzt, anliegen: 'Nachkontrolle' });
const { nfz: heutige, ...restlich } = await rapport();
ok((({ stufen: _, gruende: __, stunden, verlauf, spitze, ...x }) => ({ ...x, aufenthalt: Math.round(x.aufenthalt / 60) }))(heutige), { patienten: 4, besuche: 5, aus_einsaetzen: 2, einsaetze: 1, wartezeit: 1260, laengste: 1800, bis_sichtung: 180, aufenthalt: 35, entlassen: 3, ohne_behandlung: 1, noch_da: 2, ohne_platz: 2 }, 'Rapport zählt Patienten, Besuche, Herkunft und Wartezeit');
ok(heutige.stufen.map((x) => [x.id, x.anzahl, x.median, x.im_ziel, x.gemessen]), [[1, 0, null, 0, 0], [2, 1, 720, 0, 1], [3, 0, null, 0, 0], [4, 1, 1800, 1, 1], [5, 0, null, 0, 0], [null, 3, null, 0, 0]], 'Sichtung gilt vom Beginn der Behandlung, das Ziel der Stufe wird verglichen');
ok(heutige.gruende.map((x) => [x.name, x.anzahl]), [['An Rettungsdienst abgegeben', 1], ['Behandelt / entlassen', 1], ['In Begleitung entlassen', 1]], 'Entlassungen bleiben gezählt, auch wenn der Fall wieder aufgeht');
ok([(await rapport(gestern)).nfz.patienten, (await rapport(gestern)).nfz.noch_da, 'nfz' in (await stat()), restlich.zahlen.eroeffnet], [0, 0, false, 1], 'Vortag ist leer, das Wallboard erhält Sichtung und Entlassungen nicht');
ok(JSON.stringify(heutige).match(/Muster|Nachkontrolle|Neu"/), null, 'Rapport enthält weder Namen noch Gründe des Besuchs');
ok((await Promise.all([nfz, admin, undefined].map((cookie) => call('ez/rapport', { cookie })))).map((x) => x.status), [403, 403, 401], 'Rapport nur für Einsatzzentrale und Leitung');
ok([await db('els_nfz', 'nfz_dev', 'SELECT core.notfallzentrum_bericht(now(), now(), current_date)'), await db('els_leitung', 'leitung_dev', 'SELECT * FROM medizin.aufnahme')], ['42501', '42501'], 'DB: Leitung ruft nur die Zahlen ab, keine Besuche');
const summe = (l) => l.reduce((a, b) => a + b, 0);
ok([heutige.spitze.anzahl, summe(heutige.stunden), heutige.verlauf.length, heutige.verlauf.at(-1).anzahl, summe(heutige.verlauf.map((v) => v.anzahl))], [2, 5, 14, 4, 4], 'Höchste Belegung, Aufnahmen nach Stunde und Verlauf über 14 Tage');
// Zeitraum der Veranstaltung und Gesamtstatistik
const gesamt = async (cookie = leitung) => (await call('ez/gesamtstatistik', { cookie })).data, tagAb = (n) => new Date(Date.parse(`${restlich.tag}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
ok([(await gesamt()).erster, 'zahlen' in (await gesamt())], [null, false], 'Ohne Zeitraum keine Gesamtstatistik');
const lager = (beginn, ende, cookie) => verwalte('veranstaltungSpeichern', { beginn, ende }, cookie);
ok([await lager(tagAb(0), ''), await lager(tagAb(1), tagAb(0)), await lager('2027-02-30', '2027-03-02'), await lager(tagAb(0), tagAb(60)), await lager(tagAb(0), tagAb(1), leitung)], [400, 400, 400, 400, 403], 'Ungültiger Zeitraum abgelehnt, nur die Administration legt ihn fest');
ok([await lager(tagAb(1), tagAb(2)), (await gesamt()).erster, 'zahlen' in (await gesamt())], [200, tagAb(1), false], 'Vor dem Beginn nur der Zeitraum');
ok(await lager(tagAb(-1), tagAb(1)), 200, 'Zeitraum lässt sich ändern');
const ganz = await gesamt(ez);
ok([ganz.tage, ganz.bisher, ganz.verlauf.map((v) => v.tag), ganz.zahlen.eroeffnet, ganz.einsaetze, ganz.nfz.verlauf.map((v) => v.anzahl)], [3, 2, [-1, 0, 1].map(tagAb), restlich.zahlen.eroeffnet, [], [0, 4, 0]], 'Gesamtstatistik umfasst genau die Tage der Veranstaltung');
ok((({ verlauf, ...x }) => x)(ganz.nfz), (({ verlauf, ...x }) => x)(heutige), 'Notfallzentrum rechnet über die Veranstaltung gleich wie am einzelnen Tag');
ok([await lager(tagAb(-3), tagAb(-1)), (await gesamt()).nfz.patienten, (await gesamt()).zahlen.eroeffnet], [200, 0, 0], 'Was nach dem Ende geschieht, zählt nicht mit');
ok((await Promise.all([nfz, admin, undefined].map((cookie) => call('ez/gesamtstatistik', { cookie })))).map((x) => x.status), [403, 403, 401], 'Gesamtstatistik nur für Einsatzzentrale und Leitung');

// Wind: ein eigener Server spielt MeteoSchweiz
ok([0, 69.9, 70, 89.9, 90, 110, 139.9, 140, null].map((x) => windstufe(x, [70, 90, 110, 140])), [1, 1, 2, 2, 3, 4, 4, 5, 0], 'Gefahrenstufen: ab dem Grenzwert, ohne Messwert keine Stufe');
ok([0, 11, 12, 348, 349, 360, 240].map(himmelsrichtung).concat(beaufort(0.5), beaufort(29.2), beaufort(130)), ['N', 'N', 'NNO', 'NNW', 'N', 'N', 'WSW', '0 Beaufort, Windstille', '5 Beaufort, frische Brise', '12 Beaufort, Orkan'], 'Himmelsrichtung und Beaufort');
const windLage = async (cookie = ez) => (await call('ez/wind', { cookie })).data, stempel = (t, trenner) => { const s = new Date(t).toISOString(); return trenner ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)} ${s.slice(11, 16)}` : s.slice(0, 16).replace(/\D/g, ''); };
ok([(({ aktuell, hoechste, verlauf, prognose: p, grenzen, geprueft }) => [aktuell, hoechste, verlauf, p, grenzen, geprueft])(await windLage()), (await Promise.all([leitung, nfz, admin, undefined].map((cookie) => call('ez/wind', { cookie })))).map((x) => x.status)],
  [[null, null, [], [], [70, 90, 110, 140], null], [200, 403, 403, 401]], 'Wind ist anfangs leer, nur für Einsatzzentrale und Leitung');
const zehner = Math.floor(Date.now() / 600_000) * 600_000, volle = Math.floor(Date.now() / 3_600_000) * 3_600_000;
const messdatei = (werte, kopf = 'station_abbr;reference_timestamp;tre200s0;dkl010z0;fu3010z0;fu3010z1') => [kopf, ...werte.map(([min, richtung, mittel, boe]) => `ULR;${stempel(zehner - min * 60_000, true)};1.5;${richtung};${mittel};${boe}`)].join('\r\n');
const wetterlage = { status: 200, csv: '', fragen: [], assets: {}, prognose: {} };
const meteoschweiz = http.createServer((req, res) => {
  wetterlage.fragen.push(req.url);
  if (wetterlage.status !== 200) { res.writeHead(wetterlage.status).end(); return; }
  if (req.url.endsWith('_t_now.csv')) { const marke = `"${wetterlage.csv.length}"`; if (req.headers['if-none-match'] === marke) res.writeHead(304).end(); else res.writeHead(200, { etag: marke }).end(wetterlage.csv); return; }
  if (req.url.includes('/items/')) { res.writeHead(200).end(JSON.stringify({ assets: wetterlage.assets })); return; }
  const inhalt = wetterlage.prognose[req.url.slice(1)];
  res.writeHead(inhalt ? 200 : 404).end(inhalt);
});
await new Promise((r) => meteoschweiz.listen(0, '127.0.0.1', r));
const ULRICHEN = { kuerzel: 'ULR', punkt: 45 };
const wetterquelle = `http://127.0.0.1:${meteoschweiz.address().port}`, sicher = (p) => p.catch((e) => `Fehler: ${e.message}`);
wetterlage.csv = messdatei([[250, 200, 60, 99.9], [200, 210, 20, 88.8], [40, 220, 21.5, 61.2], [20, 257, 27.7, 43.2], [10, 240, 29.2, 50.4], [0, '', '', ''], [-120, 1, 1, 200]]);
ok(liesMesswerte('station_abbr;reference_timestamp;dkl010z0;fu3010z0;fu3010z1\nULR;31.12.2026 13:50;240;29.2;50.4\nULR;31.12.2026 14:00;361;-1;x\nULR;kaputt;1;1;1\nULR;01.01.2027 00:00;0;0;-\n').map((w) => [w.zeit.toISOString(), w.mittel, w.boe, w.richtung]),
  [['2026-12-31T13:50:00.000Z', 29.2, 50.4, 240], ['2027-01-01T00:00:00.000Z', 0, null, 0]], 'Messwerte: Zeit ist UTC, Unbrauchbares fällt weg');
const windmarke = await messwerte(ULRICHEN, wetterquelle);
let weht = await windLage();
ok([weht.aktuell.boe, weht.aktuell.mittel, weht.aktuell.richtung, new Date(weht.aktuell.zeit) - zehner, weht.hoechste.boe, weht.verlauf.map((w) => w.boe), weht.fehler, Boolean(weht.geprueft)], [50.4, 29.2, 240, -600_000, 61.2, [61.2, 43.2, 50.4], null, true], 'Letzter Messwert, stärkste Böe der letzten Stunde und Verlauf über drei Stunden');
ok([await messwerte(ULRICHEN, wetterquelle, windmarke), (await windLage()).verlauf.length], [windmarke, 3], 'Unveränderte Daten werden nicht nochmals übertragen');
wetterlage.csv = messdatei([[10, 240, 29.2, 52], [0, 240, 40, 81]]);
await messwerte(ULRICHEN, wetterquelle); weht = await windLage(leitung);
ok([weht.aktuell.boe, weht.verlauf.map((w) => w.boe), windstufe(weht.aktuell.boe, weht.grenzen)], [81, [61.2, 43.2, 52, 81], 2], 'Neue Werte kommen dazu, berichtigte ersetzen die alten');
// Prognose: neuster Lauf, der alle vier Groessen hat, und nur die eigene Station
const legeLauf = (lauf, parameter, faktor) => { const name = `vnut12.lssw.${stempel(lauf)}.${parameter}.csv`; wetterlage.assets[name] = { href: `${wetterquelle}/${name}` };
  wetterlage.prognose[name] = [`point_id;point_type_id;Date;${parameter}`, `44;1;${stempel(volle)};999`, ...Array.from({ length: 20 }, (_, i) => `45;1;${stempel(volle + (i - 2) * 3_600_000)};${(i + 1) * faktor}`), `45;2;${stempel(volle)};999`, `46;1;${stempel(volle + 3_600_000)};33`, `145;1;${stempel(volle)};999`].join('\n'); };
for (const [p, f] of [['fu3010h0', 1], ['fu3010h1', 2], ['fu3q90h1', 3], ['dkl010h0', 10]]) { legeLauf(volle - 7_200_000, p, f * 0.5); legeLauf(volle - 3_600_000, p, f); }
legeLauf(volle, 'fu3010h1', 9);
const windlauf = await prognose(ULRICHEN, wetterquelle); weht = await windLage();
ok([+windlauf === volle - 3_600_000, +new Date(weht.lauf) === +windlauf, weht.prognose.length, (({ zeit, ...w }) => [new Date(zeit) - volle, w])(weht.prognose[0])], [true, true, 12, [3_600_000, { mittel: 4, boe: 8, hoch: 12, richtung: 40 }]], 'Prognose: neuster vollständiger Lauf, zwölf Stunden ab jetzt, nur Ulrichen');
wetterlage.fragen = [];
ok([await prognose(ULRICHEN, wetterquelle, windlauf), wetterlage.fragen.length], [false, 1], 'Derselbe Lauf wird nicht nochmals geladen');
wetterlage.csv = 'station_abbr;zeit\nULR;1'; const umbau = await sicher(messwerte(ULRICHEN, wetterquelle)); wetterlage.status = 503;
ok([umbau, await sicher(messwerte(ULRICHEN, wetterquelle)), await sicher(prognose(ULRICHEN, wetterquelle)), await sicher(messwerte(ULRICHEN, 'http://127.0.0.1:1'))], ['Fehler: Unerwarteter Aufbau der Messwerte', 'Fehler: MeteoSchweiz antwortet mit 503', 'Fehler: MeteoSchweiz antwortet mit 503', 'Fehler: MeteoSchweiz ist nicht erreichbar'], 'Ausfall und geändertes Format werden gemeldet');
weht = await windLage();
ok([weht.aktuell.boe, weht.prognose.length, weht.fehler, weht.prognose_fehler], [81, 12, 'MeteoSchweiz ist nicht erreichbar', 'MeteoSchweiz antwortet mit 503'], 'Bei einem Ausfall bleiben die letzten Werte samt Grund sichtbar');
const windTagVon = (min) => new Date(zehner - min * 60_000 - 1).toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' });
ok((({ boe, grenzen }) => [boe.boe, grenzen])((await rapport(windTagVon(0), ez)).wind), [Math.max(...[[250, 99.9], [200, 88.8], [0, 81]].filter(([min]) => windTagVon(min) === windTagVon(0)).map(([, b]) => b)), [70, 90, 110, 140]], 'Tagesrapport nennt die stärkste Böe des Tages');
const windgrenzen = (ab2, ab3, ab4, ab5, cookie) => verwalte('windSpeichern', { ab2, ab3, ab4, ab5 }, cookie);
ok([await windgrenzen(60, 60, 80, 90), await windgrenzen(30, 90, 80, 95), await windgrenzen(30, 60, 80, 80), await windgrenzen(0, 60, 80, 90), await windgrenzen(30, 60, 80, 251), await windgrenzen(30, '', 80, 90), await windgrenzen(30, 60.5, 80, 90), await windgrenzen(25, 55, 75, 95, ez)], [400, 400, 400, 400, 400, 400, 400, 403], 'Grenzwerte müssen steigen, nur die Administration legt sie fest');
ok([await windgrenzen('25', '55', '75', '95'), (await windLage()).grenzen, (await journalVon(ez)).at(-1).text], [200, [25, 55, 75, 95], 'Administration: Gefahrenstufen Wind: Stufe 2 ab 25, Stufe 3 ab 55, Stufe 4 ab 75, Stufe 5 ab 95 km/h'], 'Neue Grenzwerte gelten sofort und stehen im Journal');
ok([await db('els_leitung', 'leitung_dev', "UPDATE einsatz.wind SET boe=0"), await db('els_nfz', 'nfz_dev', 'SELECT * FROM einsatz.wind'), await db('els_admin', 'stamm_dev', 'UPDATE einsatz.einstellung SET wind_ab2=95')], ['42501', '42501', '23514'], 'DB: Leitung liest den Wind nur, falsche Grenzwerte sind unmöglich');
// Messstation: Liste nachfuehren, waehlen, wechseln
const stationsliste = ['station_abbr;station_name;station_canton;station_height_masl;station_exposition_de;station_coordinates_lv95_east;station_coordinates_lv95_north',
  'ULR;Ulrichen;VS;1346.0;Ebene;2666748.0;1150767.0', 'DAV;Davos;GR;1594.0;Südosthang;2783519.0;1187459.0', 'ALT;Stillgelegt;UR;400.0;Ebene;1.0;1.0', 'REG;Nur Regen;ZH;400.0;Ebene;1.0;1.0'].join('\r\n');
const verzeichnis = ['station_abbr;parameter_shortname;meas_cat_nr;data_since;data_till;owner', ...['ULR', 'DAV', 'ALT', 'REG'].flatMap((s) => (s === 'REG' ? ['rre150z0'] : ['fu3010z0', 'fu3010z1', 'dkl010z0']).map((p) => `${s};${p};1;x;${s === 'ALT' ? '01.01.2020' : ''};MeteoSchweiz`))].join('\n');
const punkte = 'point_id;point_type_id;station_abbr\n45;1;ULR\n46;1;DAV\n7270;2;';
const davos = { kuerzel: 'DAV', name: 'Davos', kanton: 'GR', hoehe: 1594, lage: 'Südosthang', ost: 2783519, nord: 1187459, punkt: 46 };
ok([liesStationen(stationsliste, verzeichnis, punkte).map((s) => [s.kuerzel, s.punkt]), liesStationen(stationsliste, verzeichnis, punkte)[1], liesStationen(stationsliste, verzeichnis, 'point_id;point_type_id;station_abbr\n45;1;ULR')[1].punkt], [[['ULR', 45], ['DAV', 46]], davos, null], 'Messstationen: nur solche, die den Wind laufend messen');
const smn = 'ch.meteoschweiz.ogd-smn/ogd-smn_meta_';
Object.assign(wetterlage, { status: 200, prognose: { ...wetterlage.prognose, [`${smn}stations.csv`]: Buffer.from(stationsliste, 'latin1'), [`${smn}datainventory.csv`]: verzeichnis, 'ch.meteoschweiz.ogd-local-forecasting/ogd-local-forecasting_meta_point.csv': punkte } });
const waehlbar = async () => (await call('admin/stammdaten', { cookie: admin })).data.messstationen;
ok([await stationen(wetterquelle), (await waehlbar()).map((s) => s.kuerzel), (await waehlbar())[0]], [2, ['DAV', 'ULR'], davos], 'Liste der Messstationen wird nachgeführt');
wetterlage.prognose[`${smn}stations.csv`] = 'anders;aufgebaut\n1;2';
ok([await sicher(stationen(wetterquelle)), (await waehlbar()).length], ['Fehler: Unerwarteter Aufbau: Stationsliste', 2], 'Eine unbrauchbare Liste ändert nichts');
const waehleStation = (kuerzel, cookie) => verwalte('messstationSpeichern', { kuerzel }, cookie), ulrichen = await windLage();
ok([await waehleStation('XYZ'), await waehleStation(''), await waehleStation('DAV', ez), await waehleStation('DAV'), (await journalVon(ez)).at(-1).text], [400, 400, 403, 200, 'Administration: Messstation für den Wind: Davos (GR, 1594 m ü. M.)'], 'Nur die Administration wählt die Messstation');
weht = await windLage();
ok([weht.station, weht.aktuell, weht.hoechste, weht.verlauf, weht.prognose, weht.geprueft, weht.fehler, (await rapport(windTagVon(0), ez)).wind.boe], [{ kuerzel: 'DAV', name: 'Davos', kanton: 'GR', hoehe: 1594 }, null, null, [], [], null, null, null], 'Nach dem Wechsel gilt nichts von der alten Station');
const gewaehlt = await station(); wetterlage.fragen = []; wetterlage.csv = messdatei([[0, 90, 10, 22]]);
await messwerte(gewaehlt, wetterquelle); await prognose(gewaehlt, wetterquelle, gewaehlt.lauf); weht = await windLage();
ok([gewaehlt, wetterlage.fragen[0], weht.aktuell.boe, weht.prognose.map((p) => p.boe), (({ station: s, boe }) => [s, boe.boe])((await rapport(windTagVon(0), ez)).wind)], [{ kuerzel: 'DAV', punkt: 46, lauf: null }, '/ch.meteoschweiz.ogd-smn/dav/ogd-smn_dav_t_now.csv', 22, [33], ['Davos', 22]], 'Messwerte, Prognose und Rapport stammen von der neuen Station');
wetterlage.prognose[`${smn}stations.csv`] = Buffer.from(stationsliste.replace('DAV;', 'NEU;'), 'latin1'); wetterlage.prognose[`${smn}datainventory.csv`] = verzeichnis.replaceAll('DAV;', 'NEU;');
await stationen(wetterquelle); const mitNeu = (await waehlbar()).map((s) => s.kuerzel);
await waehleStation('ULR'); await station(); await stationen(wetterquelle); weht = await windLage();
ok([mitNeu.sort(), (await waehlbar()).map((s) => s.kuerzel).sort(), weht.verlauf.map((w) => w.boe), weht.prognose, ulrichen.prognose.length, await sicher(prognose({ punkt: null }, wetterquelle))], [['DAV', 'NEU', 'ULR'], ['NEU', 'ULR'], ulrichen.verlauf.map((w) => w.boe), [], 12, 'Fehler: Für diese Station gibt es keine Prognose'], 'Die gewählte Station bleibt in der Liste, frühere Messwerte bleiben erhalten');
await waehleStation('NEU'); meteoschweiz.close(); // «Saemtliche Daten loeschen» setzt sie zurueck

{ // Instanz der Cevi.DB, mit einer nachgebauten
  const anfragen = [], nachbau = http.createServer((req, res) => { let text = '';
    req.on('data', (x) => { text += x; }).on('end', () => {
      const b = new URLSearchParams(text), antworte = (status, x) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(x));
      anfragen.push([req.url, b.get('client_id'), b.get('client_secret')]);
      if (req.url === '/oauth/profile') return antworte(200, { id: 1, first_name: 'Test', last_name: 'Person', roles: [{ group_id: 4711, role_name: 'Mitglied' }] });
      if (b.get('client_id') !== 'els' || b.get('client_secret') !== 'geheim') return antworte(401, { error: 'invalid_client' });
      return b.get('code') === 'echt' ? antworte(200, { access_token: 't' }) : antworte(400, { error: 'invalid_grant' });
    }); });
  await new Promise((r) => { nachbau.listen(0, r); });
  const port = nachbau.address().port, adresse = `http://db:${port}`, zugang = { adresse: `${adresse}/groups/5`, clientId: 'els', clientSecret: 'geheim' };
  const stelle = async (b, cookie = admin) => { const r = await call('admin/cevidbSpeichern', { cookie, body: b }); return r.status === 200 ? 200 : [r.status, r.data.fehler]; }, stand = async () => (await stamm()).cevidb;
  const anfang = { adresse: 'https://db.cevi.ch', clientId: '', eigene: false, server: '', aktiv: false, rueckruf: 'http://localhost:3000/api/auth/callback/cevi-db' };
  ok([await stand(), await stelle({ adresse: 'cevi.puzzle.ch/de/groups/1' }), await stand(), await journalText()], [anfang, 200, { ...anfang, adresse: 'https://cevi.puzzle.ch', eigene: true }, 'Administration: Cevi.DB ist https://cevi.puzzle.ch'], 'Adresse der Cevi.DB eingetragen, das Login ist noch nicht eingerichtet');
  ok([await stelle({ adresse: 'ftp://x.ch' }), await stelle({ adresse: 'https://a:b@x.ch' }), await stelle({ adresse, clientId: 'els' }), await stelle(zugang, await nurBereich('einsatzmittel', 'einsatzfuehrung', 'notfallzentrum'))].map(([s]) => s), [400, 400, 400, 403], 'Ungültige Adresse, fehlendes Secret und fremder Bereich abgelehnt');
  ok([await stelle({ ...zugang, clientSecret: 'falsch' }), await stelle({ ...zugang, adresse: 'http://db:1' }), (await stand()).adresse],
    [[409, 'Diese Cevi.DB kennt die Client-ID oder das Client Secret nicht. Es wurde nichts geändert'], [409, 'Unter http://db:1 antwortet keine Cevi.DB. Es wurde nichts geändert'], 'https://cevi.puzzle.ch'], 'Falsche Zugangsdaten und fremde Server werden nicht gespeichert');
  ok([(await stelle(zugang))[0], (await stand()).aktiv], [409, false], 'Wechsel erst, wenn eine Gruppe die Administration mit «System» hat');
  await verwalte('zuordnungSpeichern', { ...admingruppe, gruppeId: 4711, system: 'on' }); await verwalte('zuordnungSpeichern', { ...gruppe, rolle: 'nfz', gruppeId: 4711 });
  ok([await stelle(zugang), await stand(), JSON.stringify(await stamm()).includes('geheim')], [200, { ...anfang, adresse, clientId: 'els', eigene: true, aktiv: true }, false], 'Mit gültigen Zugangsdaten gespeichert, das Secret verlässt den Server nicht');
  const hin = await fetch(`${BASE}/api/auth/signin/cevi-db?zurueck=/behandlung`, { redirect: 'manual' }), ort = new URL(hin.headers.get('location'));
  const zurueck = await fetch(`${BASE}/api/auth/callback/cevi-db?code=echt&state=${ort.searchParams.get('state')}`, { redirect: 'manual', headers: { cookie: hin.headers.getSetCookie()[0].split(';')[0] } });
  const wahl = zurueck.headers.getSetCookie().find((c) => c.startsWith('els_wahl=')).split(';')[0];
  ok([ort.origin, ort.searchParams.get('client_id'), (await call('me', { cookie: wahl })).data], [adresse, 'els', { devLogin: true, cevidb: true, wahl: { name: 'Test Person', rollen: ['nfz', 'admin'] } }], 'Das Login läuft über die eingetragene Cevi.DB');
  const vorher = anfragen.length;
  ok([(await stelle({ adresse: `http://localhost:${port}`, clientId: 'els' }))[0], anfragen.length - vorher, await stelle({ adresse, clientId: 'els', clientSecret: '' }), anfragen.at(-1)], [400, 0, 200, ['/oauth/token', 'els', 'geheim']], 'Das Secret geht nie an eine andere Adresse, bei derselben bleibt es');
  ok([await stelle({ adresse: '' }), (await stand()).adresse], [[409, 'Auf dem Server ist keine Cevi.DB eingerichtet, das Login ginge verloren'], adresse], 'Zurück zum Server nur, wenn dort eine Cevi.DB eingerichtet ist');
  process.env.CEVIDB_GROUP_ADMIN = '9'; process.env.HITOBITO_BASE_URL = 'https://cevi.puzzle.ch/';
  ok([adminGruppenVon('https://cevi.puzzle.ch'), adminGruppenVon('https://db.cevi.ch')], [[9], []], 'CEVIDB_GROUP_ADMIN gilt nur für die Cevi.DB des Servers');
  for (const z of (await stamm()).zuordnungen) await verwalte('zuordnungLoeschen', { id: z.id });
  nachbau.close();
}
{ // Kompetenzen: Medikamente und Zugaenge
  const schalte = async (...an) => [await verwalte('kompetenzenSpeichern', Object.fromEntries(an.map((k) => [k, 'on']))), (await saal()).kompetenzen];
  const pid = (await call('nfz/patientNeu', { cookie: nfz, body: { ohneBand: true, name: 'Kompetenz' } })).data.id, akte = async () => (await call(`nfz/akte/${pid}`, { cookie: nfz })).data;
  const medikament = () => nfzTue('eintrag', { patientId: pid, art: 'medikament', text: 'Tee' }), zugang = { zugang: 'i.v.', ort: 'Hand', seite: 'links', loesung: 'Ringerfundin' };
  const infusion = () => nfzTue('infusionNeu', { patientId: pid, ...zugang });
  ok([(await saal()).kompetenzen, await medikament(), await infusion()], [{ medikamente: true, zugaenge: true }, 200, 200], 'Medikamente und Zugänge sind am Anfang erlaubt');
  ok([await schalte('zugaenge'), await medikament(), await infusion()], [[200, { medikamente: false, zugaenge: true }], [409, 'Medikamente sind in der Administration ausgeschaltet'], 200], 'Medikamente ausgeschaltet, Zugänge nicht');
  ok([await schalte('medikamente'), await medikament(), await infusion()], [[200, { medikamente: true, zugaenge: false }], 200, [409, 'Zugänge sind in der Administration ausgeschaltet']], 'Zugänge ausgeschaltet, Medikamente nicht');
  const [zweite, erste] = (await akte()).infusion;
  ok([await schalte(), await nfzTue('infusionAendern', { patientId: pid, id: erste.id, version: erste.version, ...zugang, loesung: 'nichts', beginn: feldzeit(erste.beginn) }), await nfzTue('infusionBeenden', { patientId: pid, id: zweite.id }), await nfzTue('sauerstoffNeu', { patientId: pid, art: 'Nasenbrille', liter: '2' }), await nfzTue('eintrag', { patientId: pid, art: 'befund', text: 'x' })],
    [[200, { medikamente: false, zugaenge: false }], 200, 200, 200, 200], 'Laufende Infusionen lassen sich ändern und beenden, Sauerstoff und Befund gehen weiter');
  ok([(await akte()).protokoll.filter((l) => l.art === 'medikament').length, (await call('ez/journal?anzahl=1&admin=1', { cookie: ez })).data.eintraege.at(-1).text, await verwalte('kompetenzenSpeichern', { medikamente: 'on' }, nfz)],
    [2, 'Administration: Kompetenzen im Notfallzentrum: Medikamente aus, Zugänge aus', 403], 'Frühere Einträge bleiben, das Journal hält es fest, nur die Administration schaltet');
}
{ // Raumtyp, der nicht zur Auslastung zaehlt
  const zahlen = async () => { const { plaetze, frei, behandlung } = (await stat()).notfallzentrum; return [plaetze, frei, behandlung]; };
  const isolation = async (felder) => [await verwalte('raumtypSpeichern', { id: (await stamm()).raumtypen.find((t) => t.name === 'Isolation')?.id, name: 'Isolation', icon: 'virus', ...felder }), (await stamm()).raumtypen.find((t) => t.name === 'Isolation').zaehlt];
  const [p, f, b] = await zahlen();
  ok(await isolation({}), [200, false], 'Raumtyp ohne Häkchen zählt nicht zur Auslastung');
  await verwalte('raumSpeichern', { name: 'Iso', typId: (await stamm()).raumtypen.find((t) => t.name === 'Isolation').id, plaetze: 30 });
  const iso = (await saal()).raeume.find((r) => r.name === 'Iso');
  ok([iso.zaehlt, await zahlen()], [false, [p, f, b]], 'Seine Plätze fehlen auf dem Wallboard');
  const pid = (await call('nfz/patientNeu', { cookie: nfz, body: { ohneBand: true, name: 'Iso-Patient' } })).data.id;
  ok([await nfzTue('verlegen', { patientId: pid, raumId: iso.id }), await zahlen()], [200, [p, f, b + 1]], 'Patienten lassen sich zuordnen und zählen als in Behandlung');
  ok([await isolation({ zaehlt: 'on' }), await zahlen()], [[200, true], [p + 30, f + 29, b + 1]], 'Mit Häkchen zählen die Plätze wieder');
  await isolation({});
}
await verwalte('zuordnungSpeichern', gruppe);
await verwalte('statusSpeichern', { nummer: 9, name: 'Eigener Status', farbe: '#123456', kategorie: 'bereit' });
await verwalte('entlassungsgrundSpeichern', { name: 'Eigener Grund', icon: 'heart', aktiv: 'on' });
// Einstellungen uebertragen
const exportiere = async (cookie = admin) => { const r = await call('admin/einstellungen', { cookie }); if (r.status !== 200) return r.status; const { erstellt, ...d } = r.data; return d; };
const pruefeDatei = async (datei, mehr = {}, cookie = admin) => { const r = await call('admin/einstellungenPruefen', { cookie, body: { datei, ...mehr } }); return r.status === 200 ? r.data : [r.status, r.data.fehler]; };
const liesEin = async (datei, mehr = {}) => { const v = await pruefeDatei(datei, mehr); if (Array.isArray(v)) return v; const r = await call('admin/einstellungenEinlesen', { cookie: admin, body: { datei, ...mehr, kennung: v.kennung } }); return r.status === 200 ? 200 : [r.status, r.data.fehler]; };
const teil = (v, k) => { const { neu, geaendert, fehlt, geloescht, bleibt, reihenfolge } = v.teile.find((t) => t.teil === k); return { ...(neu.length && { neu }), ...(geaendert.length && { geaendert: geaendert.map((g) => [g.name, ...g.was]) }), ...(fehlt.length && { fehlt }), ...(geloescht.length && { geloescht }), ...(bleibt.length && { bleibt }), ...(reihenfolge && { reihenfolge }) }; };
const aenderungen = (v) => Object.fromEntries(v.teile.map((t) => [t.teil, teil(v, t.teil)]).filter(([, x]) => Object.keys(x).length));
{ // Jede Spalte ist enthalten oder bewusst nicht: faellt auf, wenn eine Einstellung dazukommt
  const c = new pg.Client('postgres://els_admin:stamm_dev@localhost:5432/els'); await c.connect();
  const alle = [...LISTEN, ...WERTE], fehlt = [];
  for (const tabelle of new Set(alle.map((t) => t.tabelle))) {
    const kennt = new Set([...alle.filter((t) => t.tabelle === tabelle).flatMap((t) => t.felder.map((f) => f.spalte)), 'id', 'position', ...(['einsatz.einheit', 'medizin.raum'].includes(tabelle) ? ['status_id', 'geloescht'] : [])]);
    const { rows } = await c.query('SELECT attname FROM pg_attribute WHERE attrelid=$1::regclass AND attnum > 0 AND NOT attisdropped', [tabelle]);
    fehlt.push(...rows.map((r) => r.attname).filter((n) => !kennt.has(n)).map((n) => `${tabelle}.${n}`));
  }
  await c.end();
  ok(fehlt, [], 'Der Export kennt jede Spalte der Einstellungen');
}
const umzug = await exportiere();
ok([umzug.art, umzug.einheiten.length > 0, umzug.raeume.length > 0, 'lagerapotheke' in umzug, /rollen|telefon|schluessel":"[A-Za-z0-9_-]{20}|patient|geaendert_von|status_id/i.test(JSON.stringify({ ...umzug, einsatzmaske: [], stichwoerter: [], sichtung: [], logos: {} }))], ['els-einstellungen', true, true, false, false], 'Export enthält die Einstellungen, aber keine Rollen, Schlüssel und Patienten');
ok([await exportiere(ez), await exportiere(await nurBereich('einsatzmittel', 'notfallzentrum')), (await pruefeDatei(umzug, {}, await nurBereich('einsatzmittel')))[0]], [403, 403, 403], 'Übertragen darf nur, wer «System» hat');
ok(aenderungen(await pruefeDatei(umzug, { loeschen: true })), {}, 'Dieselbe Datei ändert nichts');
{
  const d = structuredClone(umzug), typ = d.einheitstypen[0].name, [s1, s2] = d.status, letzter = (await call('ez/journal?anzahl=1&admin=1', { cookie: ez })).data.eintraege.at(-1).id;
  d.einheitstypen.push({ name: 'Importtyp', icon: 'truck' }); d.einheiten.push({ name: 'Import 1', typ: 'Importtyp' });
  [s1.name, s2.name] = [s2.name, s1.name]; d.grenzwerte.auslastung_gelb = 55; d.raeume.reverse(); delete d.wind; delete d.raumtypen[0].icon;
  const erwartet = { einheitstypen: { neu: ['Importtyp'] }, status: { geaendert: [[s2.name, `Name: ${s2.name} → ${s1.name}`], [s1.name, `Name: ${s1.name} → ${s2.name}`]] }, einheiten: { neu: ['Import 1'] }, raeume: { reihenfolge: true }, grenzwerte: { geaendert: [['Gelb ab', `${umzug.grenzwerte.auslastung_gelb} → 55`]] } };
  const vorschau = await pruefeDatei(d);
  ok([aenderungen(vorschau), vorschau.alle.some((t) => t.teil === 'wind'), await exportiere(), (await call('ez/journal?anzahl=1&admin=1', { cookie: ez })).data.eintraege.at(-1).id], [erwartet, false, umzug, letzter], 'Die Vorschau nennt alle Änderungen und ändert nichts');
  ok([(await call('admin/einstellungenEinlesen', { cookie: admin, body: { datei: d, kennung: 'alt' } })).status, await exportiere()], [409, umzug], 'Ohne aktuelle Vorschau wird nichts eingelesen');
  ok([await liesEin(d, { teile: ['grenzwerte'] }), (await exportiere()).grenzwerte.auslastung_gelb, (await exportiere()).einheiten.length, await journalText()], [200, 55, umzug.einheiten.length, 'Administration: Einstellungen aus Datei eingelesen: Auslastung, Wartezeit und Kompetenzen (1 geändert)'], 'Nur gewählte Teile werden übernommen');
  ok([await liesEin(d), (await exportiere()).status.slice(0, 2).map((x) => x.name), (await exportiere()).raeume], [200, [s1.name, s2.name], d.raeume], 'Alles übernommen, auch getauschte Namen und die Reihenfolge');
  const zurueck = await pruefeDatei(umzug, { loeschen: true });
  ok([teil(zurueck, 'einheiten'), teil(zurueck, 'einheitstypen'), teil(await pruefeDatei(umzug), 'einheiten')], [{ geloescht: ['Import 1'] }, { geloescht: ['Importtyp'] }, { fehlt: ['Import 1'] }], 'Gelöscht wird nur auf Wunsch');
  const ohneTypen = structuredClone(umzug); ohneTypen.einheitstypen = ohneTypen.einheitstypen.filter((t) => t.name !== typ);
  const benutzt = umzug.einheiten.some((u) => u.typ === typ);
  ok(teil(await pruefeDatei(ohneTypen, { loeschen: true, teile: ['einheitstypen'] }), 'einheitstypen'), { geloescht: benutzt ? [] : [typ], bleibt: [`Importtyp (wird noch verwendet)`] }.geloescht.length ? { geloescht: [typ], bleibt: ['Importtyp (wird noch verwendet)'] } : { bleibt: [typ, 'Importtyp'].sort((a, b) => a.localeCompare(b)).map((x) => `${x} (wird noch verwendet)`) }, 'Was noch verwendet wird, bleibt');
  ok([await liesEin(umzug, { loeschen: true }), await exportiere()], [200, umzug], 'Mit Löschen entspricht das System wieder genau der Datei');
  const kaputt = async (aendere) => { const x = structuredClone(umzug); aendere(x); const r = await pruefeDatei(x); return Array.isArray(r) ? r : ['durchgelassen', aenderungen(r)]; };
  ok([await kaputt((x) => { x.art = 'x'; }), await kaputt((x) => { x.version = 2; }), await kaputt((x) => { x.raeume = {}; }), await kaputt((x) => { x.einheiten[0] = null; })].map(([s]) => s), [400, 400, 400, 400], 'Fremde und beschädigte Dateien abgelehnt');
  ok([await kaputt((x) => { x.einheitstypen[0].icon = '../x'; }), await kaputt((x) => { x.raeume[0].typ = 'Fehlt'; }), await kaputt((x) => { x.raeume[0].plaetze = 500; }), await kaputt((x) => { x.raeume.push(x.raeume[0]); }), await kaputt((x) => { x.arten.forEach((a) => { a.aktiv = false; }); }), await kaputt((x) => { x.statusautomatik.status_abschluss = x.statusautomatik.status_disposition; }), await kaputt((x) => { x.logos.hell = 'data:text/html;base64,QQ=='; })],
    [[400, `Einheitstypen «${typ}»: Ungültiger Wert bei «Icon»`], [409, 'Räume: «Fehlt» gibt es hier nicht. Bitte auch Raumtypen einlesen'], [400, 'Räume: Die Werte passen nicht zusammen oder sind ungültig'], [400, `Räume: «${umzug.raeume[0].name}» kommt in der Datei doppelt vor`], [409, 'Arten des Notfalls: Mindestens ein Eintrag muss sichtbar bleiben'], [409, 'Automatische Status der Einheiten: Die Kategorien der gewählten Status passen nicht'], [400, 'Das Logo muss SVG, PNG, JPEG oder WebP sein']], 'Ungültige Werte nennen den Teil, nichts davon wird übernommen');
}
ok((await loesche(await code('alles'))).status, 200, 'Sämtliche Daten gelöscht');
leer = await lageEz();
ok([leer.einsaetze.length, leer.einheiten.length, leer.journal.length, (await stamm()).raeume.length], [0, 0, 1, 0], 'Keine Einsätze, Einheiten und Räume mehr');
ok(await startwerte(), frisch, 'Einstellungen entsprechen einer frischen Installation');
ok((await stamm()).zuordnungen.length, 1, 'Rollenzuordnung bleibt');
ok([(await apotheke()).lager, (await apotheke()).verzeichnis.anzahl], [[], 5003], 'Lagerapotheke ist leer, das Verzeichnis von Swissmedic bleibt');
ok((await call('nfz/patientNeu', { cookie: nfz, body: { uid: '04A1B2C3D4E5F6' } })).data, { unbekannt: true }, 'Personenliste ist gelöscht');

ok([await liesEin(umzug, { loeschen: true }), await exportiere()], [200, umzug], 'Umzug in ein leeres System: danach ist der Export derselbe');
ok([(await lageEz()).einheiten.every((u) => u.status_id), (await saal()).raeume.length], [true, umzug.raeume.length], 'Übertragene Einheiten und Räume sind sofort einsatzbereit');
ok([(await loesche(await code('alles'))).status, await startwerte()], [200, frisch], 'Danach wieder leer');
// Testdaten zur Demonstration. Das System ist jetzt leer
const testdaten = (aktion, cookie) => call(`admin/testdaten${aktion}`, { cookie: cookie ?? admin, body: {} });
const nurStatus = async (...antworten) => (await Promise.all(antworten)).map((x) => x.status);
ok([(await testdaten('Aktivieren')).data.fehler.slice(0, 32), ...await nurStatus(testdaten('Aktivieren', ez), testdaten('Entfernen', leitung), testdaten('Entfernen'))], ['Zuerst unter «Veranstaltung» den', 403, 403, 409], 'Testdaten brauchen einen Beginn und die Administration');
await lager(tagAb(0), tagAb(3));
ok([(await testdaten('Aktivieren')).data.fehler, await db('els_admin', 'stamm_dev', "SELECT core.testdaten_anlegen('{}')"), await db('els_ez', 'ez_dev', "SELECT core.testdaten_anlegen('{}')")], ['Die Veranstaltung hat begonnen. Testdaten sind nicht mehr möglich', 'P0001', '42501'], 'Ab dem Beginn sperrt auch die Datenbank');
await lager(tagAb(5), tagAb(18));
const echt = (await call('ez/einsatzNeu', { cookie: ez, body: { felder: { [(await lageEz()).formular.find((f) => f.schluessel === 'stichwort').id]: 'Echt', [(await lageEz()).formular.find((f) => f.schluessel === 'art').id]: String((await lageEz()).arten[0].id) } } })).status;
ok([echt, (await testdaten('Aktivieren')).data.fehler.slice(0, 13), (await lageEz()).einsaetze.length], [200, 'Es gibt schon', 1], 'Neben echten Einsätzen gibt es keine Testdaten');
await loesche(await code('einsatzdaten'));
await verwalte('einheitSpeichern', { name: 'Sani 7', typId: (await stamm()).typen.find((t) => t.name === 'Sanität').id });
await verwalte('raumSpeichern', { name: 'Eigener Raum', typId: (await stamm()).raumtypen[0].id, plaetze: 1 });
const notiz = await call('ez/journal', { cookie: ez, body: { text: 'Notiz von vorher' } });
const eigener = (await stamm()).raeume[0].id;
ok([notiz.status, (await testdaten('Aktivieren')).status], [200, 200], 'Testdaten aktiviert');
const zeigt = await lageEz(), zeigtSaal = await saal(), demoRapport = await rapport(), demoGesamt = await gesamt();
ok([zeigt.einsaetze.length > 80, zeigt.einsaetze.filter((e) => !e.geschlossen).length, zeigt.notrufe.length, zeigtSaal.patienten.length > 350, zeigtSaal.patienten.filter((p) => !p.geschlossen).length, zeigtSaal.angemeldet.length], [true, 3, 2, true, 9, 1], 'Zwei Wochen Betrieb, ein Teil davon läuft gerade');
ok(zeigt.einheiten.filter((u) => (u.kategorie === 'im_einsatz') !== Boolean(u.einsatz_id)).length + zeigtSaal.raeume.filter((r) => zeigtSaal.patienten.filter((p) => p.raum_id === r.id).length > r.plaetze).length, 0, 'Einheiten und Räume passen zu Einsätzen und Patienten');
ok([demoGesamt.tage, demoGesamt.bisher, demoGesamt.verlauf.every((v) => v.anzahl > 0), demoGesamt.nfz.verlauf.slice(0, 13).every((v) => v.anzahl > 10), demoRapport.nfz.noch_da], [14, 14, true, true, 9], 'Rapport und Gesamtstatistik zeigen die Testdaten');
ok([(await call('version')).data.testdaten, (await stamm()).testdaten.beginn], [tagAb(5), tagAb(5)], 'Jede Seite erfährt, dass Testdaten aktiv sind');
const jemand = zeigtSaal.patienten.find((p) => p.anliegen === 'Allergische Reaktion'), jemandAkte = (await call(`nfz/akte/${jemand.id}`, { cookie: nfz })).data;
ok([jemand.allergien, jemandAkte.sauerstoff.length, jemandAkte.infusion.length, ['einschaetzung', 'sampler', 'vitalwerte', 'medikament', 'uebergabe'].every((a) => jemandAkte.protokoll.some((l) => l.art === a))], ['Wespengift', 1, 1, true], 'Patientenakten sind vollständig');
const laufend = zeigt.einsaetze.find((e) => !e.geschlossen);
ok([(await call('ez/journal', { cookie: ez, body: { einsatzId: laufend.id, text: 'Während der Vorführung' } })).status, (await call('nfz/entlassen', { cookie: nfz, body: { patientId: zeigtSaal.patienten.find((p) => p.raum_id).id, grundId: zeigtSaal.entlassungsgruende[0].id } })).status,
  (await call('nfz/patientNeu', { cookie: nfz, body: { ohneBand: true } })).status], [200, 200, 200], 'Mit Testdaten lässt sich normal arbeiten');
ok([(await testdaten('Aktivieren')).status, (await saal()).patienten.filter((p) => !p.geschlossen).length, (await lageEz()).journal.filter((j) => j.text === 'Notiz von vorher').length], [200, 9, 1], 'Auffrischen ersetzt nur die Testdaten');
ok(await lager('', ''), 409, 'Ohne Beginn blieben sie für immer, darum abgelehnt');
ok(await lager(tagAb(0), tagAb(13)), 200, 'Beginn erreicht');
const [danach] = await Promise.all([lageEz(), saal(), lageEz(), saal()]), leerer = await stamm();
ok([danach.einsaetze.length, danach.notrufe.length, (await saal()).patienten.length, danach.einheiten.map((u) => [u.name, u.kategorie]), leerer.raeume.map((r) => r.id), (await apotheke()).lager.length], [0, 0, 0, [['Sani 7', 'bereit']], [eigener], 0], 'Ab dem Beginn sind alle Testdaten weg, Eigenes bleibt');
ok([danach.journal.filter((j) => j.text === 'Notiz von vorher').length, danach.journal.filter((j) => /automatisch gelöscht/.test(j.text)).length, danach.journal.filter((j) => j.einsatz_id).length], [1, 1, 0], 'Journal von vorher bleibt, das Löschen steht einmal darin');
ok([(await testdaten('Aktivieren')).status, (await call('version')).data.testdaten, (await call('nfz/patientNeu', { cookie: nfz, body: { ohneBand: true } })).data.id], [409, null, 1], 'Danach keine Testdaten mehr, die Nummern beginnen bei 1');
await lager(tagAb(2), tagAb(3)); await lager(tagAb(0), tagAb(3)); await call('version');
ok((await saal()).patienten.length, 1, 'Echte Daten bleiben, auch wenn der Beginn erreicht ist');
