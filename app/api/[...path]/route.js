import { readFile } from 'node:fs/promises';
import * as admin from '../../../lib/admin.js';
import { createSession, devLogin, readSession, same } from '../../../lib/auth.js';
import * as einsatz from '../../../lib/einsatz.js';
import { Fehler, pflicht } from '../../../lib/fehler.js';
import { ROLLEN } from '../../../lib/konstanten.js';
import * as medizin from '../../../lib/medizin.js';
import { statistik } from '../../../lib/statistik.js';

export const dynamic = 'force-dynamic';

// Kennung des Builds: offene Fenster merken daran, dass sie veraltet sind
const version = readFile('.next/BUILD_ID', 'utf8').catch(() => 'entwicklung');

const session = (req) => readSession(req.cookies.get('els')?.value);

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
    let body = {};
    if (post) {
      // erzwingt bei fremden Webseiten einen Preflight, den wir nicht beantworten
      if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Fehler(415, 'JSON erwartet');
      body = await req.json().catch(() => { throw new Fehler(400, 'Ungültiges JSON'); });
    }

    if (bereich === 'version' && !post) return Response.json({ version: await version }, { headers: { 'cache-control': 'no-store' } });
    if (bereich === 'me') { const s = session(req); return Response.json(s ?? { devLogin: devLogin() }); }
    if (bereich === 'logo' && !post) {
      const { typ, daten } = await admin.logo(name);
      // Ein SVG kann Skripte enthalten: direkt aufgerufen darf es nichts ausfuehren
      return new Response(daten, { headers: { 'content-type': typ, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox" } });
    }
    if (bereich === 'login' && post) {
      if (!devLogin()) throw new Fehler(404, 'Nicht verfügbar');
      if (!Object.hasOwn(ROLLEN, body.rolle)) throw new Fehler(400, 'Unbekannte Rolle');
      const token = createSession(pflicht(body.name), body.rolle);
      return Response.json({}, { headers: { 'set-cookie': `els=${token}; Path=/; HttpOnly; SameSite=Strict` } });
    }
    if (bereich === 'logout' && post) return Response.json({}, { headers: { 'set-cookie': 'els=; Path=/; Max-Age=0' } });

    if (bereich === 'v1' && post) {
      const token = process.env.NOTRUF_API_TOKEN || (devLogin() ? 'dev-token' : '');
      // Im echten Betrieb kein kurzes oder bekanntes Token. 503 statt 401: conveniat versucht es weiter, bis es eingerichtet ist
      if (!devLogin() && token.length < 32) throw new Fehler(503, 'NOTRUF_API_TOKEN fehlt oder ist kürzer als 32 Zeichen');
      if (!same(req.headers.get('authorization') ?? '', `Bearer ${token}`)) throw new Fehler(401, 'Token ungültig');
      if (name === 'notrufe') return Response.json(await einsatz.notrufEmpfangen(body));
      if (name === 'verbindung') return Response.json(await einsatz.lebenszeichen());
    }

    if (bereich === 'ez') {
      if (!post && name === 'lage') return Response.json(await einsatz.lage(verlange(req, 'ez', 'leitung').rolle));
      if (!post && name === 'journal') return Response.json(await einsatz.journalSeite(verlange(req, 'ez', 'leitung').rolle, req.nextUrl.searchParams));
      if (!post && name === 'statistik') return Response.json(await statistik(verlange(req, 'ez', 'leitung').rolle, req.nextUrl.searchParams.get('tag')));
      const s = verlange(req, 'ez');
      if (post && Object.hasOwn(einsatz.aktionen, name)) return Response.json((await einsatz.aktionen[name](s.name, body)) ?? {});
    }
    if (bereich === 'nfz') {
      const s = verlange(req, 'nfz');
      if (!post && name === 'uebersicht') return Response.json(await medizin.uebersicht());
      if (!post && name === 'lagerapotheke') return Response.json(await medizin.lagerapotheke());
      if (!post && name === 'arzneimittel') return Response.json(await medizin.arzneimittel(req.nextUrl.searchParams.get('suche')));
      if (!post && name === 'akte') return Response.json(await medizin.akte(s.name, id));
      if (!post && name === 'bild') return new Response(await medizin.bild(s.name, id), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
      if (post && Object.hasOwn(medizin.aktionen, name)) return Response.json((await medizin.aktionen[name](s.name, body)) ?? {});
    }
    if (bereich === 'admin') {
      const s = verlange(req, 'admin');
      if (!post && name === 'stammdaten') return Response.json(await admin.stammdaten());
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
