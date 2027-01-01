import { readFile } from 'node:fs/promises';
import * as admin from '../../../lib/admin.js';
import { cookie, createSession, devLogin, pruefen, readSession, same, signieren, SITZUNG } from '../../../lib/auth.js';
import { tx } from '../../../lib/db.js';
import * as einsatz from '../../../lib/einsatz.js';
import { Fehler, pflicht } from '../../../lib/fehler.js';
import { ADMINBEREICHE, ROLLEN, alleBereiche } from '../../../lib/konstanten.js';
import * as medizin from '../../../lib/medizin.js';
import * as oauth from '../../../lib/oauth.js';
import { statistik } from '../../../lib/statistik.js';
import * as testdaten from '../../../lib/testdaten.js';
import { wind } from '../../../lib/wetter.js';

export const dynamic = 'force-dynamic';

// Kennung des Builds: offene Fenster merken daran, dass sie veraltet sind
const version = readFile('.next/BUILD_ID', 'utf8').catch(() => 'entwicklung');

const session = (req) => readSession(req.cookies.get('els')?.value);
const anmelden = (req, person, sekunden = SITZUNG) => cookie(req, 'els', createSession(person, sekunden), { sekunden });
const weiter = (pfad, ...cookies) => new Response(null, { status: 303, headers: [['location', pfad], ...cookies.map((c) => ['set-cookie', c])] });

/** Jeder Aufruf nennt die Rollen, die ihn duerfen. */
function verlange(req, ...rollen) {
  const s = session(req);
  if (!s) throw new Fehler(401, 'Nicht angemeldet');
  if (!rollen.includes(s.rolle)) throw new Fehler(403, 'Keine Berechtigung');
  return s;
}

async function handle(req, ctx) {
  try {
    const [bereich, name, id] = (await ctx.params).path;
    const post = req.method === 'POST';
    const demo = await testdaten.stand(); // loescht sie auch, sobald die Veranstaltung beginnt
    let body = {};
    if (post) {
      // erzwingt bei fremden Webseiten einen Preflight, den wir nicht beantworten
      if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Fehler(415, 'JSON erwartet');
      body = await req.json().catch(() => { throw new Fehler(400, 'Ungültiges JSON'); });
    }

    if (bereich === 'version' && !post) return Response.json({ version: await version, testdaten: demo && demo.beginn }, { headers: { 'cache-control': 'no-store' } });
    if (bereich === 'status' && !post) {
      await tx('ez', (q) => q('SELECT 1'));
      return Response.json({ status: 'ok' }, { headers: { 'cache-control': 'no-store' } });
    }
    if (bereich === 'me') {
      const s = session(req);
      if (s) return Response.json({ name: s.name, rolle: s.rolle, rollen: s.rollen, bis: s.bis });
      const wahl = pruefen('rollenwahl', req.cookies.get('els_wahl')?.value);
      return Response.json({ devLogin: devLogin(), cevidb: oauth.aktiv(await oauth.instanz()), ...(wahl && { wahl: { name: wahl.name, rollen: wahl.rollen } }) });
    }

    // Cevi.DB: hin zur Anmeldung, zurueck mit Code, bei mehreren Rollen noch die Wahl
    if (bereich === 'auth' && !post && id === 'cevi-db') {
      const cevidb = await oauth.instanz();
      if (!oauth.aktiv(cevidb)) throw new Fehler(404, 'Nicht verfügbar');
      if (name === 'signin') {
        const { url, merken } = oauth.anmeldung(cevidb, req.nextUrl.searchParams.get('zurueck'));
        return weiter(url, cookie(req, 'els_oauth', signieren('oauth', merken, 600), { sekunden: 600, lax: true }));
      }
      if (name === 'callback') {
        const p = req.nextUrl.searchParams;
        const m = pruefen('oauth', req.cookies.get('els_oauth')?.value);
        const fertig = cookie(req, 'els_oauth', '', { sekunden: 0, lax: true });
        if (!m || !p.get('code') || !same(p.get('state') ?? '', m.state)) return weiter(oauth.gescheitert(m?.zurueck, 'abgebrochen'), fertig);
        const person = await oauth.profil(cevidb, p.get('code'), m.verifier).then((x) => oauth.person(cevidb, x)).catch((e) => console.error('Cevi.DB-Login', e.message));
        if (!person) return weiter(oauth.gescheitert(m.zurueck, 'fehler'), fertig);
        if (!person.rollen.length) return weiter(oauth.gescheitert(m.zurueck, 'keine-rolle'), fertig);
        if (person.rollen.length === 1) return weiter(m.zurueck, fertig, anmelden(req, { ...person, rolle: person.rollen[0] }));
        return weiter(m.zurueck, fertig, cookie(req, 'els_wahl', signieren('rollenwahl', person, 600), { sekunden: 600 }));
      }
    }
    // Rolle waehlen beim Anmelden oder spaeter wechseln, immer nur unter den eigenen
    if (bereich === 'login' && name === 'rolle' && post) {
      const s = session(req), wahl = s ?? pruefen('rollenwahl', req.cookies.get('els_wahl')?.value);
      if (!wahl) throw new Fehler(401, 'Anmeldung abgelaufen, bitte neu anmelden');
      if (!wahl.rollen.includes(body.rolle)) throw new Fehler(403, 'Keine Berechtigung');
      // Ein Wechsel verlaengert die Anmeldung nicht: die Rollen aus der Cevi.DB gelten hoechstens 12 Stunden
      const sekunden = s ? Math.max(1, Math.floor((s.bis - Date.now()) / 1000)) : SITZUNG;
      return new Response('{}', { headers: [['content-type', 'application/json'], ['set-cookie', cookie(req, 'els_wahl', '', { sekunden: 0 })],
        ['set-cookie', anmelden(req, { ...wahl, rolle: body.rolle }, sekunden)]] });
    }
    if (bereich === 'logo' && !post) {
      const { typ, daten } = await admin.logo(name);
      // Ein SVG kann Skripte enthalten: direkt aufgerufen darf es nichts ausfuehren
      return new Response(daten, { headers: { 'content-type': typ, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox" } });
    }
    if (bereich === 'login' && !name && post) {
      if (!devLogin()) throw new Fehler(404, 'Nicht verfügbar');
      if (!Object.hasOwn(ROLLEN, body.rolle)) throw new Fehler(400, 'Unbekannte Rolle');
      const gewaehlt = Object.keys(ADMINBEREICHE).filter((b) => body[b]);
      return Response.json({}, { headers: { 'set-cookie': anmelden(req, { name: pflicht(body.name), rolle: body.rolle, rollen: Object.keys(ROLLEN), bereiche: alleBereiche(gewaehlt.length ? gewaehlt : ['system']) }) } });
    }
    if (bereich === 'logout' && post) return Response.json({}, { headers: { 'set-cookie': cookie(req, 'els', '', { sekunden: 0 }) } });

    if (bereich === 'v1' && name === 'notrufe' && post) {
      const token = process.env.NOTRUF_API_TOKEN ?? (process.env.NODE_ENV === 'production' ? '' : 'dev-token');
      if (!token || !same(req.headers.get('authorization') ?? '', `Bearer ${token}`)) throw new Fehler(401, 'Token ungültig');
      return Response.json(await einsatz.notrufEmpfangen(body));
    }

    // Tischtelefone koennen nur GET und keine eigenen Kopfzeilen, darum steht ihr Schluessel in der Adresse. Er erlaubt nichts anderes.
    if (bereich === 'v1' && name === 'anrufe' && !post) {
      const p = req.nextUrl.searchParams;
      await einsatz.anrufMelden(p.get('k') ?? '', id, p.get('n'), p.get('c'));
      return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
    }

    if (bereich === 'ez') {
      if (!post && name === 'lage') return Response.json(await einsatz.lage(verlange(req, 'ez', 'leitung').rolle));
      if (!post && name === 'journal') return Response.json(await einsatz.journalSeite(verlange(req, 'ez', 'leitung').rolle, req.nextUrl.searchParams));
      if (!post && ['statistik', 'rapport', 'gesamtstatistik'].includes(name)) return Response.json(await statistik(verlange(req, 'ez', 'leitung').rolle,
        { tag: req.nextUrl.searchParams.get('tag'), rapport: name === 'rapport', gesamt: name === 'gesamtstatistik' }));
      if (!post && name === 'wind') return Response.json(await wind(verlange(req, 'ez', 'leitung').rolle));
      const s = verlange(req, 'ez');
      if (post && Object.hasOwn(einsatz.aktionen, name)) return Response.json((await einsatz.aktionen[name](s.name, body)) ?? {});
    }
    if (bereich === 'nfz') {
      const s = verlange(req, 'nfz');
      if (!post && name === 'uebersicht') return Response.json(await medizin.uebersicht());
      if (!post && name === 'lagerapotheke') return Response.json(await medizin.lagerapotheke());
      if (!post && name === 'arzneimittel') return Response.json(await medizin.arzneimittel(req.nextUrl.searchParams.get('suche')));
      if (!post && name === 'akte') return Response.json(await medizin.akte(s.name, id));
      if (!post && name === 'bild') {
        const { typ, daten } = await medizin.bild(s.name, id);
        return new Response(daten, { headers: { 'content-type': typ, 'content-disposition': 'inline', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
      }
      if (post && Object.hasOwn(medizin.aktionen, name)) return Response.json((await medizin.aktionen[name](s.name, body)) ?? {});
    }
    if (bereich === 'admin') {
      const s = verlange(req, 'admin');
      if (!post && name === 'stammdaten') return Response.json(await admin.stammdaten(s.bereiche));
      if (post && Object.hasOwn(admin.aktionen, name) && !s.bereiche.includes(admin.bereichVon(name))) throw new Fehler(403, 'Keine Berechtigung für diesen Bereich');
      if (!post && name === 'einstellungen') {
        if (!s.bereiche.includes('system')) throw new Fehler(403, 'Keine Berechtigung für diesen Bereich');
        return new Response(JSON.stringify(await admin.einstellungen(), null, 1), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="els-einstellungen-${new Date().toISOString().slice(0, 10)}.json"` } });
      }
      if (post && Object.hasOwn(admin.aktionen, name)) return Response.json((await admin.aktionen[name](s.name, body)) ?? {});
    }
    throw new Fehler(404, 'Nicht gefunden');
  } catch (error) {
    if (error instanceof Fehler) return Response.json({ fehler: error.message }, { status: error.status });
    // Verletzte Datenbankregeln (z.B. unbekannte Art) sind Eingabefehler; Inhalte nicht loggen
    if (['23502', '23503', '23505', '23514', '22P02', '22003', '22008'].includes(error.code)) return Response.json({ fehler: 'Ungültige Eingabe' }, { status: 400 });
    console.error('API-Fehler', error.code ?? error.name);
    return Response.json({ fehler: 'Interner Fehler' }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
