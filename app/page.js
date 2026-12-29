'use client';
import { useEffect, useState } from 'react';
import { ROLLEN } from '../lib/konstanten.js';
import Admin from './admin.js';
import { api, felder, uhr, useDaten } from './daten.js';
import EZ from './ez.js';
import { Kopf } from './kopf.js';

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
      {['ez', 'leitung'].includes(me.rolle) && <button onClick={() => window.open('/karte', 'els-karte', 'width=1100,height=800')}>Karte öffnen</button>} {me.name} <button onClick={async () => { await api('logout', {}); laden(); }}>Abmelden</button></Kopf>
    {['ez', 'leitung'].includes(me.rolle) ? <EZ key={me.rolle} nurLesen={me.rolle === 'leitung'} /> : me.rolle === 'nfz' ? <NFZ /> : <Admin />}
  </>);
}

function NFZ() {
  const [d, tue, meldung] = useDaten('nfz/uebersicht');
  const [akte, setAkte] = useState(null);
  const [anmeldung, setAnmeldung] = useState(null);
  const oeffnen = (id) => api(`nfz/akte/${id}`).then(setAkte);
  if (!d) return <p>{meldung || 'Lade …'}</p>;
  const p = akte?.patient;
  const schreibe = async (aktion, body) => { const r = await tue(aktion, { ...body, patientId: p.id }); if (r) await oeffnen(p.id); return r; };
  return (<>
    {meldung && <div className="fehler">{meldung}</div>}
    <main className="zwei">
      <div>
        <section><h2>Von der EZ angemeldet ({d.angemeldet.length})</h2>
          {d.angemeldet.map((a) => <div key={a.id} className="karte notruf">{a.stichwort} · {uhr(a.zeit)}
            <div><button onClick={() => setAnmeldung(a)}>Aufnehmen</button></div></div>)}
        </section>
        <section><h2>Aufnahme{anmeldung ? `: ${anmeldung.stichwort}` : ' zu Fuss'}</h2>
          <form onSubmit={async (ev) => { const form = ev.target; const r = await tue('nfz/patientNeu', { ...felder(ev), anmeldungId: anmeldung?.id }); if (r) { setAnmeldung(null); form.reset(); oeffnen(r.id); } }}>
            <input name="uid" placeholder="Armband an Leser halten (UID)" autoFocus />
            <input name="name" placeholder="Name, falls ohne Band" />
            <button className="haupt">Patient erfassen</button>
          </form>
        </section>
        <section><h2>Patienten</h2>
          {d.patienten.map((x) => <div key={x.id} className={`karte klick ${x.sichtung} ${x.geschlossen ? 'zu' : ''} ${x.id === p?.id ? 'wahl' : ''}`} onClick={() => oeffnen(x.id)}>
            <b>P-{String(x.id).padStart(4, '0')} {x.name}</b><br />{x.hof} · {uhr(x.eroeffnet)}</div>)}
        </section>
      </div>
      <section><h2>Behandlungsprotokoll</h2>
        {!akte ? <p>Patient wählen.</p> : <>
          <h3>{p.name}</h3>
          <p>{p.geburtsdatum && `geb. ${new Date(p.geburtsdatum).toLocaleDateString('de-CH')} · `}{p.hof}</p>
          {!p.geschlossen && <>
            <div className="zeile">Sichtung: {['gruen', 'gelb', 'rot'].map((s) => <button key={s} className={p.sichtung === s ? 'haupt' : ''} onClick={() => schreibe('nfz/sichtung', { sichtung: s })}>{s === 'gruen' ? 'grün' : s}</button>)}</div>
            <form onSubmit={async (ev) => { const form = ev.target; if (await schreibe('nfz/eintrag', felder(ev))) form.elements.text.value = ''; }}>
              <select name="art">{['anamnese', 'befund', 'vitalwerte', 'massnahme', 'medikament'].map((a) => <option key={a} value={a}>{a === 'massnahme' ? 'Massnahme' : a[0].toUpperCase() + a.slice(1)}</option>)}</select>
              <textarea name="text" rows="3" required /><button className="haupt">Eintragen</button></form>
            <form onSubmit={(ev) => schreibe('nfz/entlassen', felder(ev))}>
              <input name="text" placeholder="Entlassen / übergeben an …" required style={{ flex: 1 }} /><button>Akte abschliessen</button></form>
          </>}
          {akte.protokoll.map((l) => <div key={l.id} className={`log ${l.art === 'system' ? 'auto' : ''}`}><time>{uhr(l.zeit)}</time><b>{l.art}</b> {l.text} <small>({l.autor})</small></div>)}
        </>}
      </section>
    </main>
  </>);
}
