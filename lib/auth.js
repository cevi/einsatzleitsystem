import { createHmac, timingSafeEqual } from 'node:crypto';

// Entwicklungs-Login. Wird durch Cevi.DB-OAuth ersetzt; die Rolle kommt dann aus den Gruppen.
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

export function createSession(name, rolle) {
  const data = Buffer.from(JSON.stringify({ name, rolle, bis: Date.now() + 12 * 3600e3 })).toString('base64url');
  return `${data}.${sign(data)}`;
}

export function readSession(token) {
  const [data, mac] = (token ?? '').split('.');
  if (!data || !mac || !same(mac, sign(data))) return null;
  const s = JSON.parse(Buffer.from(data, 'base64url').toString());
  return s.bis > Date.now() ? s : null;
}
