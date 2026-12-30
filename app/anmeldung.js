'use client';
import { useEffect, useState } from 'react';
import { ROLLEN } from '../lib/konstanten.js';
import { api, felder } from './daten.js';

/** Wer ist angemeldet? `me` ist null, solange das noch offen ist. */
export function useMe() {
  const [me, setMe] = useState(null);
  const laden = () => api('me').then(setMe);
  useEffect(() => { laden(); }, []);
  return [me, laden];
}

export const Anmeldung = ({ me, laden, rolle }) => <main className="zwei"><section><h2>Anmeldung (Entwicklung)</h2>
  {me.devLogin ? <form onSubmit={async (e) => { await api('login', felder(e)); laden(); }}>
    <input name="name" placeholder="Name" aria-label="Name" required />
    <select name="rolle" aria-label="Rolle" defaultValue={rolle}>{Object.entries(ROLLEN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    <button className="haupt">Anmelden</button>
  </form> : <p>Cevi.DB-Login ist noch nicht eingerichtet.</p>}
</section></main>;
