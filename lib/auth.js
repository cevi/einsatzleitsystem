import { createHmac, timingSafeEqual } from 'node:crypto';

// Entwicklungs-Login: Name und Rolle frei waehlbar. Auf einem erreichbaren Server nie einschalten.
export const devLogin = () => process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEV_LOGIN === '1';

const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET fehlt');
  return 'nur-fuer-entwicklung';
};
const sign = (data) => createHmac('sha256', secret()).update(data).digest('base64url');
export const same = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Signierter Inhalt mit Ablaufzeit, fuer Cookies. `art` trennt Sitzung, Login-Ablauf und Rollenwahl. */
export function signieren(art, inhalt, sekunden) {
  const data = Buffer.from(JSON.stringify({ ...inhalt, art, bis: Date.now() + sekunden * 1e3 })).toString('base64url');
  return `${data}.${sign(data)}`;
}

export function pruefen(art, token) {
  const [data, mac] = (token ?? '').split('.');
  if (!data || !mac || !same(mac, sign(data))) return null;
  const s = JSON.parse(Buffer.from(data, 'base64url').toString());
  return s.art === art && s.bis > Date.now() ? s : null;
}

export const SITZUNG = 12 * 3600;
/** `rollen`: alle, zwischen denen die Person wechseln darf, `rolle`: die aktive, `bereiche`: was sie in der Administration darf. */
export const createSession = ({ name, rolle, rollen = [rolle], bereiche, cevidb }, sekunden = SITZUNG) => signieren('sitzung', { name, rolle, rollen, ...(rollen.includes('admin') && { bereiche }), ...(cevidb && { cevidb }) }, sekunden);
export function readSession(token) {
  const s = pruefen('sitzung', token);
  if (!s) return null;
  const rollen = s.rollen ?? [s.rolle];
  // Anmeldungen aus der Zeit vor den Bereichen: neu anmelden statt raten
  if (rollen.includes('admin') && !s.bereiche) return null;
  return { name: s.name, rolle: s.rolle, rollen, bereiche: s.bereiche ?? [], cevidb: s.cevidb, bis: s.bis };
}

/**
 * Set-Cookie-Kopf. Hinter Traefik kommt die Anfrage per HTTPS, dann nur ueber HTTPS senden.
 * `lax` fuer Cookies, die beim Zurueckkommen von der Cevi.DB mitkommen muessen.
 */
export function cookie(req, name, wert, { sekunden, lax } = {}) {
  const https = req.headers.get('x-forwarded-proto') === 'https' || req.nextUrl.protocol === 'https:';
  return [`${name}=${wert}`, 'Path=/', 'HttpOnly', `SameSite=${lax ? 'Lax' : 'Strict'}`, sekunden != null && `Max-Age=${sekunden}`, https && 'Secure']
    .filter(Boolean).join('; ');
}
