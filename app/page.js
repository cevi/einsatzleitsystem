'use client';
import { useEffect, useState } from 'react';
import { ROLLEN } from '../lib/konstanten.js';
import Admin from './admin.js';
import { api, felder } from './daten.js';
import EZ from './ez.js';
import { Kopf } from './kopf.js';
import NFZ from './nfz.js';

export default function Seite() {
  const [me, setMe] = useState(null);
  const laden = () => api('me').then(setMe);
  useEffect(() => { laden(); }, []);
  if (!me) return null;
  if (!me.rolle) return (<>
    <Kopf titel="Einsatzleitsystem" />
    <main className="zwei"><section><h2>Anmeldung (Entwicklung)</h2>
      {me.devLogin ? <form onSubmit={async (e) => { await api('login', felder(e)); laden(); }}>
        <input name="name" placeholder="Name" required />
        <select name="rolle">{Object.entries(ROLLEN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button className="haupt">Anmelden</button>
      </form> : <p>Cevi.DB-Login ist noch nicht eingerichtet.</p>}
    </section></main>
  </>);
  return (<>
    <Kopf titel={ROLLEN[me.rolle]}>
      {['ez', 'leitung'].includes(me.rolle) && <><button onClick={() => window.open('/karte', 'els-karte', 'width=1100,height=800')}>Karte öffnen</button>
        <button onClick={() => window.open('/wallboard', 'els-wallboard', 'width=1400,height=850')}>Wallboard</button> <button onClick={() => window.open('/rapport', 'els-rapport', 'width=1200,height=900')}>Tagesrapport</button></>} {me.name} <button onClick={async () => { await api('logout', {}); laden(); }}>Abmelden</button></Kopf>
    {['ez', 'leitung'].includes(me.rolle) ? <EZ key={me.rolle} nurLesen={me.rolle === 'leitung'} /> : me.rolle === 'nfz' ? <NFZ /> : <Admin />}
  </>);
}
