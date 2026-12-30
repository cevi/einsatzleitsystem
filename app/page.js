'use client';
import { ROLLEN } from '../lib/konstanten.js';
import Admin from './admin.js';
import { Anmeldung, useMe } from './anmeldung.js';
import { api } from './daten.js';
import EZ from './ez.js';
import { Kopf } from './kopf.js';
import NFZ from './nfz.js';

export default function Seite() {
  const [me, laden] = useMe();
  if (!me) return null;
  if (!me.rolle) return (<>
    <Kopf titel="Einsatzleitsystem" />
    <Anmeldung me={me} laden={laden} />
  </>);
  return (<>
    <Kopf titel={ROLLEN[me.rolle]} hilfe={me.rolle}>
      {['ez', 'leitung'].includes(me.rolle) && <><button onClick={() => window.open('/karte', 'els-karte', 'width=1100,height=800')}>Karte öffnen</button>
        <button onClick={() => window.open('/wallboard', 'els-wallboard', 'width=1400,height=850')}>Wallboard</button> <button onClick={() => window.open('/rapport', 'els-rapport', 'width=1200,height=900')}>Tagesrapport</button></>}
      {me.rolle === 'nfz' && <a href="/foto" target="_blank" rel="noreferrer">Foto-Seite für Smartphones</a>} {me.name} <button onClick={async () => { await api('logout', {}); laden(); }}>Abmelden</button></Kopf>
    {['ez', 'leitung'].includes(me.rolle) ? <EZ key={me.rolle} nurLesen={me.rolle === 'leitung'} /> : me.rolle === 'nfz' ? <NFZ /> : <Admin />}
  </>);
}
