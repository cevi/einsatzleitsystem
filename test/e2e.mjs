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

const notruf = { externalId: 'chat-1', fallnummer: 'TEST-001', name: 'Testperson', lat: 47.1, lng: 8.1 };
ok((await call('v1/notrufe', { body: notruf, token: 'falsch' })).status, 401, 'Notruf ohne gültiges Token abgelehnt');
const a = await call('v1/notrufe', { body: notruf, token: 'dev-token' });
const b = await call('v1/notrufe', { body: { ...notruf, genauigkeit: 12 }, token: 'dev-token' });
ok(a.data.id, b.data.id, 'Doppelt gesendeter Notruf ergibt nur einen');

const e = (await call('ez/einsatzNeu', { cookie: ez, body: { notrufId: a.data.id, stichwort: 'Sturz', art: 'sanitaet', prio: 2 } })).data.id;
ok((await call('ez/disponieren', { cookie: ez, body: { einsatzId: e, einheitId: 1 } })).status, 200, 'Einheit disponiert');
ok((await call('ez/disponieren', { cookie: ez, body: { einsatzId: e, einheitId: 1 } })).status, 409, 'Keine Doppeldisposition');
await call('ez/status', { cookie: ez, body: { einheitId: 1, status: 'vor_ort' } });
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
ok(lage.einheiten.find((x) => x.id === 1).status, 'frei', 'Abschluss gibt Einheiten frei');
ok(lage.journal.length >= 7, true, 'Handlungen stehen im Journal');
ok(JSON.stringify(lage).includes('Testbefund') || JSON.stringify(lage).includes('Anna Muster'), false, 'Keine Patientendaten in der Lage');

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
