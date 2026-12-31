'use client';
import { useEffect, useState } from 'react';
import { ROLLEN } from '../lib/konstanten.js';
import { Bereichswahl } from './bereiche.js';
import { api, felder } from './daten.js';

/** Wer ist angemeldet? `me` ist null, solange das noch offen ist. */
export function useMe() {
  const [me, setMe] = useState(null);
  const laden = () => api('me').then(setMe);
  // Ist der Server beim Oeffnen gerade nicht da, soll z.B. das Wallboard nicht leer bleiben
  useEffect(() => {
    let t;
    const versuche = () => laden().catch(() => { t = setTimeout(versuche, 3000); });
    versuche();
    return () => clearTimeout(t);
  }, []);
  return [me, laden];
}

const HINWEIS = {
  'keine-rolle': 'Deine Rollen in der Cevi.DB geben keinen Zugang zum Einsatzleitsystem. Die Administration ordnet Gruppen den Rollen zu.',
  abgebrochen: 'Die Anmeldung wurde abgebrochen oder ist abgelaufen.',
  fehler: 'Die Cevi.DB hat die Anmeldung nicht bestätigt. Bitte nochmals versuchen.',
};

/** `rollen`: was die geoeffnete Seite braucht, das wird vorgeschlagen. `laden` erhaelt die gewaehlte Rolle. */
export function Anmeldung({ me, laden, rollen = [] }) {
  const [hinweis, setHinweis] = useState('');
  const [fehler, setFehler] = useState('');
  const [rolle, setRolle] = useState(rollen[0] ?? Object.keys(ROLLEN)[0]); // nur im Entwicklungs-Login
  useEffect(() => {
    const url = new URL(location.href);
    setHinweis(HINWEIS[url.searchParams.get('anmeldung')] ?? '');
    if (url.searchParams.has('anmeldung')) { url.searchParams.delete('anmeldung'); history.replaceState(null, '', url); }
  }, []);
  const waehle = (r) => api('login/rolle', { rolle: r }).then(() => laden(r), (e) => setFehler(e.message));

  if (me.wahl) return <main className="zwei"><section><h2>Rolle wählen</h2>
    <p>Angemeldet als {me.wahl.name}. Mit welcher Rolle arbeitest du?</p>
    {me.wahl.rollen.toSorted((a, b) => rollen.includes(b) - rollen.includes(a)).map((r) => <button key={r} className={!me.wahl.rollen.some((x) => rollen.includes(x)) || rollen.includes(r) ? 'haupt' : ''} onClick={() => waehle(r)}>{ROLLEN[r]}</button>)}
    {fehler && <p className="fehler">{fehler}</p>}
  </section></main>;

  return <main className="zwei"><section><h2>Anmeldung</h2>
    {hinweis && <p className="fehler">{hinweis}</p>}
    {me.cevidb && <p><button className="haupt" onClick={() => { location.href = `/api/auth/signin/cevi-db?zurueck=${encodeURIComponent(location.pathname + location.search)}`; }}>Mit Cevi.DB anmelden</button></p>}
    {me.devLogin && <form onSubmit={async (e) => { const f = felder(e); await api('login', f); laden(f.rolle); }}>
      <h3>Entwicklung</h3>
      <input name="name" placeholder="Name" aria-label="Name" required />
      <select name="rolle" aria-label="Rolle" value={rolle} onChange={(ev) => setRolle(ev.target.value)}>{Object.entries(ROLLEN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      {rolle === 'admin' && <Bereichswahl start={['system']} />}
      <button className="haupt">Anmelden</button>
    </form>}
    {!me.cevidb && !me.devLogin && <p>Die Anmeldung über die Cevi.DB ist auf diesem Server nicht eingerichtet.</p>}
  </section></main>;
}
