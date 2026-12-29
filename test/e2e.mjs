// Gegen einen laufenden Server mit frischer Datenbank: npm test
import assert from 'node:assert/strict';
import pg from 'pg';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
async function call(pfad, { cookie, body, token } = {}) {
  const res = await fetch(`${BASE}/api/${pfad}`, {
    method: body ? 'POST' : 'GET',
    headers: { ...(body && { 'content-type': 'application/json' }), ...(cookie && { cookie }), ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
let n = 0;
const ok = (wert, soll, was) => { assert.deepEqual(wert, soll, was); console.log(`ok ${++n} ${was}`); };

const ez = (await call('login', { body: { name: 'Eva EZ', rolle: 'ez' } })).cookie;
const nfz = (await call('login', { body: { name: 'Nils NFZ', rolle: 'nfz' } })).cookie;
const admin = (await call('login', { body: { name: 'Ada Admin', rolle: 'admin' } })).cookie;
const lageEz = async () => (await call('ez/lage', { cookie: ez })).data;
const statusId = Object.fromEntries((await lageEz()).status.map((s) => [s.nummer, s.id]));
const felder = Object.fromEntries((await lageEz()).formular.map((f) => [f.schluessel, f.id]));
const neuerEinsatz = (werte, rest) => call('ez/einsatzNeu', { cookie: ez, body: { felder: Object.fromEntries(Object.entries(werte).map(([k, w]) => [felder[k] ?? k, w])), ...rest } });

const notruf = { externalId: 'chat-1', fallnummer: 'TEST-001', name: 'Testperson', lat: 47.1, lng: 8.1 };
ok((await call('v1/notrufe', { body: notruf, token: 'falsch' })).status, 401, 'Notruf ohne gültiges Token abgelehnt');
const a = await call('v1/notrufe', { body: notruf, token: 'dev-token' });
const b = await call('v1/notrufe', { body: { ...notruf, genauigkeit: 12 }, token: 'dev-token' });
ok(a.data.id, b.data.id, 'Doppelt gesendeter Notruf ergibt nur einen');

const e = (await neuerEinsatz({ stichwort: 'Sturz', art: 'sanitaet', prio: '2', melder: 'Testperson' }, { notrufId: a.data.id })).data.id;
ok((await call('ez/disponieren', { cookie: ez, body: { einsatzId: e, einheitId: 1 } })).status, 200, 'Einheit disponiert');
ok((await call('ez/disponieren', { cookie: ez, body: { einsatzId: e, einheitId: 1 } })).status, 409, 'Keine Doppeldisposition');
ok((await lageEz()).einheiten.find((x) => x.id === 1).status_id, statusId[3], 'Disposition setzt Status 3');
ok((await call('ez/status', { cookie: ez, body: { einheitId: 1, statusId: statusId[4] } })).status, 200, 'Status 4 mit Einsatz erlaubt');
ok((await call('ez/status', { cookie: ez, body: { einheitId: 2, statusId: statusId[4] } })).status, 409, 'Status 4 ohne Einsatz abgelehnt');
ok((await call('admin/einheitLoeschen', { cookie: admin, body: { id: 1 } })).status, 409, 'Einheit im Einsatz ist nicht löschbar');

await call('ez/journal', { cookie: ez, body: { einsatzId: e, text: 'Person ansprechbar' } });
await call('ez/patientAnmelden', { cookie: ez, body: { einsatzId: e } });

ok((await call('nfz/uebersicht', { cookie: ez })).status, 403, 'EZ sieht das Notfallzentrum nicht');
ok((await call('ez/lage', { cookie: nfz })).status, 403, 'NFZ sieht die Einsatzleitung nicht');
ok((await call('ez/lage')).status, 401, 'Ohne Anmeldung kein Zugriff');

const u = (await call('nfz/uebersicht', { cookie: nfz })).data;
const p = (await call('nfz/patientNeu', { cookie: nfz, body: { uid: '04:a1:b2:c3:d4:e5:f6', anmeldungId: u.angemeldet[0].id } })).data.id;
await call('nfz/eintrag', { cookie: nfz, body: { patientId: p, art: 'befund', text: 'Testbefund' } });
ok((await call(`nfz/akte/${p}`, { cookie: nfz })).data.patient.name, 'Anna Muster', 'Person über Armband erkannt');
ok((await call('nfz/patientNeu', { cookie: nfz, body: { uid: '04000000000000' } })).status, 404, 'Unbekanntes Band verlangt Namen');

ok((await call('ez/standort', { cookie: ez, body: { einsatzId: e, lat: 46.5028, lng: 8.3012 } })).status, 200, 'Standort auf der Karte gesetzt');
ok((await call('ez/standort', { cookie: nfz, body: { einsatzId: e, lat: 46.5, lng: 8.3 } })).status, 403, 'NFZ kann keinen Standort setzen');

await call('ez/abschliessen', { cookie: ez, body: { einsatzId: e, abschlussart: 'erledigt' } });
const lage = (await call('ez/lage', { cookie: ez })).data;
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
const maske = await neuerEinsatz({ stichwort: 'Brand', art: 'feuer', ort: 'Küche', auftrag: 'Rauch' }, { einheiten: [2, 5] });
const brand = maske.data.id;
let stand = await lageEz();
ok(stand.einheiten.filter((x) => x.einsatz_id === brand).map((x) => x.id).sort(), [2, 5], 'Einheiten direkt beim Eröffnen disponiert');
ok(stand.einsaetze.find((x) => x.id === brand).angaben, [{ bezeichnung: 'Beschreibung / Einsatzauftrag', wert: 'Rauch' }], 'Freie Felder sind im Einsatz gespeichert');
const anzahl = stand.einsaetze.length;
ok((await neuerEinsatz({ stichwort: 'X', art: 'hilfe' }, { einheiten: [1, 2] })).data.fehler, 'Sani 2 ist nicht einsatzbereit', 'Belegte Einheit wird gemeldet');
ok((await neuerEinsatz({ stichwort: 'X' })).data.fehler, '«Art des Notfalls» fehlt', 'Pflichtfeld wird verlangt');
ok((await neuerEinsatz({ stichwort: 'X', art: 'quatsch' })).status, 400, 'Unbekannte Art abgelehnt');
stand = await lageEz();
ok([stand.einsaetze.length, stand.einheiten.find((x) => x.id === 1).einsatz_id], [anzahl, null], 'Abgelehnte Eingaben hinterlassen nichts');
const zweiter = (await neuerEinsatz({ stichwort: 'Parallel', art: 'security' })).data.id;
await call('ez/journal', { cookie: ez, body: { einsatzId: zweiter, text: 'Nur für den zweiten' } });
ok((await lageEz()).journal.find((j) => j.text === 'Nur für den zweiten').einsatz_id, zweiter, 'Journaleintrag geht an den gewählten Einsatz');

// Felder im Admin-Bereich
ok(await verwalte('feldSpeichern', { bezeichnung: 'Zugang', typ: 'auswahl', optionen: 'Nord\n Süd \n', pflicht: 'on', aktiv: 'on' }), 200, 'Eigenes Pflichtfeld angelegt');
const zugang = (await stamm()).felder.find((f) => f.bezeichnung === 'Zugang');
ok(zugang.optionen, ['Nord', 'Süd'], 'Auswahlmöglichkeiten übernommen');
ok((await neuerEinsatz({ stichwort: 'X', art: 'hilfe' })).data.fehler, '«Zugang» fehlt', 'Eigenes Pflichtfeld wird verlangt');
ok((await neuerEinsatz({ stichwort: 'X', art: 'hilfe', [zugang.id]: 'West' })).status, 400, 'Wert ausserhalb der Auswahl abgelehnt');
const mitZugang = (await neuerEinsatz({ stichwort: 'X', art: 'hilfe', [zugang.id]: 'Süd' })).data.id;
ok(await verwalte('feldLoeschen', { id: zugang.id }), 200, 'Eigenes Feld gelöscht');
ok((await lageEz()).einsaetze.find((x) => x.id === mitZugang).angaben, [{ bezeichnung: 'Zugang', wert: 'Süd' }], 'Alte Einsätze behalten gelöschte Felder');
ok((await neuerEinsatz({ stichwort: 'X', art: 'hilfe', [zugang.id]: 'Süd' })).status, 409, 'Eingabe in inzwischen gelöschtes Feld geht nicht still verloren');
ok(await verwalte('feldLoeschen', { id: felder.ort }), 409, 'Standardfeld ist nicht löschbar');
await verwalte('feldSpeichern', { id: felder.stichwort, bezeichnung: 'Einsatzstichwort' });
ok((await stamm()).felder.filter((f) => f.schluessel === 'stichwort').map((f) => [f.pflicht, f.aktiv]), [[true, true]], 'Stichwort bleibt immer Pflicht');

// Reihenfolge
const ids = (await stamm()).status.map((s) => s.id);
ok(await verwalte('statusOrdnen', { ids: [...ids].reverse() }), 200, 'Status geordnet');
ok((await lageEz()).status.map((s) => s.id), [...ids].reverse(), 'EZ sieht die neue Reihenfolge');
ok(await verwalte('statusOrdnen', { ids: ids.slice(1) }), 409, 'Unvollständige Reihenfolge abgelehnt');
await verwalte('statusOrdnen', { ids });

// Rollen und Logo
const gruppe = { rolle: 'ez', gruppeId: '113', gruppeName: 'Testgruppe', cevidbRolle: '' };
ok([await verwalte('zuordnungSpeichern', gruppe), await verwalte('zuordnungSpeichern', gruppe)], [200, 409], 'Cevi.DB-Gruppe einmal pro Rolle zuordenbar');
ok(await verwalte('zuordnungSpeichern', { ...gruppe, rolle: 'chef' }), 400, 'Unbekannte Rolle abgelehnt');
const [zuordnung] = (await stamm()).zuordnungen;
ok([zuordnung.gruppe_id, await verwalte('zuordnungLoeschen', { id: zuordnung.id })], [113, 200], 'Zuordnung gespeichert und gelöscht');
const logo = async () => { const r = await fetch(`${BASE}/api/logo`); return [r.status, r.headers.get('content-type'), r.headers.get('content-security-policy')?.includes('sandbox')]; };
ok(await logo(), [200, 'image/svg+xml', true], 'Standardlogo ohne Anmeldung sichtbar');
ok(await verwalte('logoSpeichern', { datei: 'data:text/html;base64,PGI+' }), 400, 'Andere Dateitypen als Logo abgelehnt');
ok(await verwalte('logoSpeichern', { datei: `data:image/png;base64,${Buffer.alloc(512001).toString('base64')}` }), 400, 'Zu grosses Logo abgelehnt');
ok([await verwalte('logoSpeichern', { datei: 'data:image/png;base64,iVBORw0KGgo=' }), (await logo())[1]], [200, 'image/png'], 'Logo ersetzt');
ok([await verwalte('logoLoeschen', {}), (await logo())[1]], [200, 'image/svg+xml'], 'Standardlogo wiederhergestellt');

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
