export class Fehler extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const pflicht = (v) => {
  if (typeof v !== 'string' || !v.trim()) throw new Fehler(400, 'Pflichtfeld fehlt');
  return v.trim();
};
export const zahl = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new Fehler(400, 'Ungültige Zahl');
  return n;
};
