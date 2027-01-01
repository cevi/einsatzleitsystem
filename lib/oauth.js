import { createHash, randomBytes } from 'node:crypto';
import { devLogin } from './auth.js';
import { tx } from './db.js';
import { Fehler } from './fehler.js';
import { ROLLEN, alleBereiche } from './konstanten.js';

// Login ueber die Cevi.DB (Hitobito, OAuth 2 mit PKCE). Die Rolle im ELS ergibt sich aus den Gruppen der Person.
const app = () => process.env.APP_URL?.replace(/\/$/, '');
/** Werte des Servers. Sie gelten, solange in der Administration keine andere Instanz eingetragen ist. */
const vomServer = () => ({ adresse: process.env.HITOBITO_BASE_URL?.replace(/\/$/, '') ?? '', clientId: process.env.CEVI_DB_CLIENT_ID ?? '', secret: process.env.CEVI_DB_CLIENT_SECRET ?? '', eigene: false });
async function gilt(q) {
  const [e] = await q('SELECT adresse, client_id, client_secret FROM einsatz.cevidb');
  return e ? { adresse: e.adresse, clientId: e.client_id, secret: e.client_secret, eigene: true } : vomServer();
}
/** Die Cevi.DB, mit der gerade gearbeitet wird: { adresse, clientId, secret, eigene }. Das Secret nie an den Browser geben. */
export const instanz = () => tx('admin', gilt);
export const aktiv = (i) => Boolean(i.adresse && app() && i.clientId && i.secret);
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

/** Was die Administration sieht, ohne das Secret. */
export async function fuerAdmin(q) {
  const i = await gilt(q);
  return { adresse: i.adresse || 'https://db.cevi.ch', clientId: i.clientId, eigene: i.eigene, server: vomServer().adresse, aktiv: aktiv(i), rueckruf: app() ? rueckruf() : '' };
}

/** Nur der Ursprung zaehlt, so darf man auch die Adresse einer Gruppe einfuegen. */
function ursprung(text) {
  const roh = /^[a-z]+:\/\//i.test(text) ? text : `https://${text}`, url = URL.canParse(roh) && new URL(roh);
  if (!url || !(url.protocol === 'https:' || (devLogin() && url.protocol === 'http:')) || !url.host || url.username) throw new Fehler(400, 'Ungültige Adresse. Sie muss mit https:// beginnen');
  return url.origin;
}

/** Ein erfundener Code genuegt: Stimmen die Zugangsdaten nicht, meldet Hitobito «invalid_client», sonst beanstandet es den Code. */
async function pruefeZugang({ adresse, clientId, secret }) {
  const res = await fetch(`${adresse}/oauth/token`, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { ...KOPF, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: 'pruefung', redirect_uri: rueckruf(), client_id: clientId, client_secret: secret }) }).catch(() => null);
  const { error } = (await res?.json().catch(() => null)) ?? {};
  if (error === 'invalid_client') throw new Fehler(409, 'Diese Cevi.DB kennt die Client-ID oder das Client Secret nicht. Es wurde nichts geändert');
  if (error !== 'invalid_grant') throw new Fehler(409, `Unter ${adresse} antwortet keine Cevi.DB. Es wurde nichts geändert`);
}

/**
 * Prueft eine neue Instanz, null = wieder die des Servers. Falsche Werte wuerden alle aussperren, darum erst pruefen, dann speichern.
 * Ein gespeichertes Secret gilt nur fuer seine Adresse und geht nie an eine andere.
 */
export async function neueInstanz(b) {
  const alt = await instanz(), server = vomServer(), text = (w) => String(w ?? '').trim();
  const adresse = text(b.adresse) && ursprung(text(b.adresse)), gleich = adresse === alt.adresse, eingegeben = text(b.clientSecret);
  if (!adresse || (adresse === server.adresse && !eingegeben && !(gleich && alt.eigene))) {
    if (aktiv(alt) && !aktiv(server)) throw new Fehler(409, 'Auf dem Server ist keine Cevi.DB eingerichtet, das Login ginge verloren');
    return null;
  }
  const clientId = text(b.clientId) || (gleich ? alt.clientId : ''), secret = eingegeben || (gleich && clientId === alt.clientId ? alt.secret : '');
  if (!clientId && !secret && !aktiv(alt)) return { adresse, clientId, secret }; // noch kein Login eingerichtet, nur die Links
  if (!clientId || !secret) throw new Fehler(400, 'Jede Cevi.DB hat eigene Zugangsdaten: bitte Client-ID und Client Secret dieser Instanz eintragen');
  if (!app()) throw new Fehler(409, 'Auf dem Server fehlt APP_URL');
  await pruefeZugang({ adresse, clientId, secret });
  return { adresse, clientId, secret };
}
/** In CEVIDB_GROUP_ADMIN stehen Gruppen der Instanz des Servers. In einer anderen kann dieselbe Nummer irgendwem gehoeren. */
export const adminGruppenVon = (adresse) => (adresse === vomServer().adresse ? adminGruppen() : []);

/** Adresse der Anmeldeseite der Cevi.DB und was bis zur Rueckkehr im Cookie liegen muss. */
export function anmeldung(i, zurueck) {
  const state = b64(randomBytes(24));
  const verifier = b64(randomBytes(32));
  const url = new URL(`${i.adresse}/oauth/authorize`);
  url.search = new URLSearchParams({
    response_type: 'code', client_id: i.clientId, redirect_uri: rueckruf(), scope: 'with_roles', state,
    code_challenge: b64(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256',
  });
  return { url: url.href, merken: { state, verifier, zurueck: ziel(zurueck) } };
}

/** Tauscht den Code gegen ein Token und liest damit das Profil samt Rollen. */
export async function profil(i, code, verifier) {
  const token = await fetch(`${i.adresse}/oauth/token`, {
    method: 'POST', headers: { ...KOPF, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: rueckruf(), code_verifier: verifier,
      client_id: i.clientId, client_secret: i.secret }),
  });
  if (!token.ok) throw new Error(`Cevi.DB-Token: HTTP ${token.status}`);
  const { access_token } = await token.json();
  // Hitobito waehlt den Umfang des Profils ueber diesen Kopf, nicht ueber den Parameter scope
  const res = await fetch(`${i.adresse}/oauth/profile`, { headers: { ...KOPF, authorization: `Bearer ${access_token}`, 'x-scope': 'with_roles' } });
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
export async function person(i, p) {
  const gruppen = adminGruppenVon(i.adresse);
  const zuordnungen = await tx('admin', (q) => q('SELECT rolle, gruppe_id, cevidb_rolle, bereiche FROM einsatz.rollenzuordnung'));
  const name = [p.first_name, p.last_name].filter(Boolean).join(' ') + (p.nickname ? ` / ${p.nickname}` : '');
  if (!name.trim()) throw new Fehler(400, 'Profil ohne Namen');
  return { name, cevidb: p.id, rollen: rollenAus(p.roles, zuordnungen, gruppen), bereiche: bereicheAus(p.roles, zuordnungen, gruppen) };
}
