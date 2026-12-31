import { createHash, randomBytes } from 'node:crypto';
import { tx } from './db.js';
import { Fehler } from './fehler.js';
import { ROLLEN, alleBereiche } from './konstanten.js';

// Login ueber die Cevi.DB (Hitobito, OAuth 2 mit PKCE). Die Rolle im ELS ergibt sich aus den Gruppen der Person.
const basis = () => process.env.HITOBITO_BASE_URL?.replace(/\/$/, '');
const app = () => process.env.APP_URL?.replace(/\/$/, '');
export const oauthAktiv = () => Boolean(basis() && app() && process.env.CEVI_DB_CLIENT_ID && process.env.CEVI_DB_CLIENT_SECRET);
// Muss genau so in der OAuth-Applikation der Cevi.DB stehen
const rueckruf = () => `${app()}/api/auth/callback/cevi-db`;
// Unter diesem Namen findet die Verwaltung der Cevi.DB unsere Aufrufe in ihren Logs
const KOPF = { 'user-agent': 'Mozilla/5.0 (compatible; conveniat27-Einsatzleitsystem)' };

const b64 = (buf) => buf.toString('base64url');
/** Nur Pfade dieser Seite, keine fremden Adressen nach dem Login. */
export function ziel(pfad) {
  if (typeof pfad !== 'string' || !pfad.startsWith('/') || !URL.canParse(pfad, 'http://els')) return '/';
  // Erst nach dem Auswerten pruefen: ein Tabulator oder «/./» kann eine fremde Adresse verstecken
  const url = new URL(pfad, 'http://els');
  return url.origin === 'http://els' && !url.pathname.startsWith('//') ? url.pathname + url.search : '/';
}
/** Zurueck auf die geoeffnete Seite, mit dem Grund, weshalb die Anmeldung nicht klappte. */
export const gescheitert = (pfad, grund) => { const url = new URL(ziel(pfad), 'http://els'); url.searchParams.set('anmeldung', grund); return url.pathname + url.search; };

/** Adresse der Anmeldeseite der Cevi.DB und was bis zur Rueckkehr im Cookie liegen muss. */
export function anmeldung(zurueck) {
  const state = b64(randomBytes(24));
  const verifier = b64(randomBytes(32));
  const url = new URL(`${basis()}/oauth/authorize`);
  url.search = new URLSearchParams({
    response_type: 'code', client_id: process.env.CEVI_DB_CLIENT_ID, redirect_uri: rueckruf(), scope: 'with_roles', state,
    code_challenge: b64(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256',
  });
  return { url: url.href, merken: { state, verifier, zurueck: ziel(zurueck) } };
}

/** Tauscht den Code gegen ein Token und liest damit das Profil samt Rollen. */
export async function profil(code, verifier) {
  const token = await fetch(`${basis()}/oauth/token`, {
    method: 'POST', headers: { ...KOPF, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: rueckruf(), code_verifier: verifier,
      client_id: process.env.CEVI_DB_CLIENT_ID, client_secret: process.env.CEVI_DB_CLIENT_SECRET }),
  });
  if (!token.ok) throw new Error(`Cevi.DB-Token: HTTP ${token.status}`);
  const { access_token } = await token.json();
  // Hitobito waehlt den Umfang des Profils ueber diesen Kopf, nicht ueber den Parameter scope
  const res = await fetch(`${basis()}/oauth/profile`, { headers: { ...KOPF, authorization: `Bearer ${access_token}`, 'x-scope': 'with_roles' } });
  if (!res.ok) throw new Error(`Cevi.DB-Profil: HTTP ${res.status}`);
  return res.json();
}

/**
 * Rollen im ELS aus den Rollen in der Cevi.DB, in der Reihenfolge von ROLLEN.
 * Eine Zuordnung ohne cevidb_rolle gilt fuer alle Mitglieder der Gruppe.
 * Die Gruppen in adminGruppen erhalten immer die ganze Administration, damit sich eine neue Instanz einrichten laesst.
 */
export const rollenAus = (rollen, zuordnungen, adminGruppen) => {
  const treffer = passende(rollen, zuordnungen, adminGruppen).map((z) => z.rolle);
  return Object.keys(ROLLEN).filter((k) => treffer.includes(k));
};
/** Bereiche der Administration, aus allen Zuordnungen der Person zusammen. */
export const bereicheAus = (rollen, zuordnungen, adminGruppen) => alleBereiche(passende(rollen, zuordnungen, adminGruppen).flatMap((z) => (z.rolle === 'admin' ? z.bereiche : [])));

const passende = (rollen, zuordnungen, adminGruppen = []) => (rollen ?? []).flatMap((r) => [
  ...(adminGruppen.includes(r.group_id) ? [{ rolle: 'admin', bereiche: ['system'] }] : []),
  ...zuordnungen.filter((z) => z.gruppe_id === r.group_id && (!z.cevidb_rolle || z.cevidb_rolle === r.role_name))]);

const adminGruppen = () => (process.env.CEVIDB_GROUP_ADMIN ?? '').split(',').map((s) => Number(s.trim())).filter((n) => n > 0);

/** Name und moegliche Rollen der angemeldeten Person. */
export async function person(p) {
  const zuordnungen = await tx('admin', (q) => q('SELECT rolle, gruppe_id, cevidb_rolle, bereiche FROM einsatz.rollenzuordnung'));
  const name = [p.first_name, p.last_name].filter(Boolean).join(' ') + (p.nickname ? ` / ${p.nickname}` : '');
  if (!name.trim()) throw new Fehler(400, 'Profil ohne Namen');
  return { name, cevidb: p.id, rollen: rollenAus(p.roles, zuordnungen, adminGruppen()), bereiche: bereicheAus(p.roles, zuordnungen, adminGruppen()) };
}
