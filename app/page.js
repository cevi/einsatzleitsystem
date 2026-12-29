'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

async function api(pfad, body) {
  const res = await fetch(`/api/${pfad}`, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.fehler);
  return data;
}
const uhr = (t) => new Date(t).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const felder = (e) => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };
const STATUS = { frei: 'frei', disponiert: 'disponiert', unterwegs: 'unterwegs', vor_ort: 'vor Ort', transport: 'Transport', am_ziel: 'am Ziel', nicht_verfuegbar: 'nicht verfügbar' };
const ABSCHLUSS = { erledigt: 'Auftrag erledigt', intern_abgegeben: 'intern abgegeben', extern_abgegeben: 'an Extern abgegeben', abgebrochen: 'abgebrochen', fehlalarm: 'Fehlalarm' };

/** Laedt alle 3 Sekunden neu und meldet, wenn der Server nicht erreichbar ist. */
function useDaten(pfad) {
  const [daten, setDaten] = useState(null);
  const [fehler, setFehler] = useState('');
  const [verbunden, setVerbunden] = useState(true);
  const laden = useCallback(() => api(pfad).then((d) => { setDaten(d); setVerbunden(true); }).catch(() => setVerbunden(false)), [pfad]);
  useEffect(() => { laden(); const t = setInterval(laden, 3000); return () => clearInterval(t); }, [laden]);
  const tue = async (aktion, body) => {
    try { const r = await api(aktion, body); setFehler(''); await laden(); return r; }
    catch (e) { setFehler(e.message); return null; }
  };
  const meldung = !verbunden ? 'Keine Verbindung zum Server. Anzeige ist veraltet, über Papier weiterarbeiten.' : fehler;
  return [daten, tue, meldung];
}

export default function Seite() {
  const [me, setMe] = useState(null);
  const laden = () => api('me').then(setMe);
  useEffect(() => { laden(); }, []);
  if (!me) return null;
  if (!me.rolle) return (
    <main className="zwei"><section><h2>Anmeldung (Entwicklung)</h2>
      {me.devLogin ? <form onSubmit={async (e) => { await api('login', felder(e)); laden(); }}>
        <input name="name" placeholder="Name" required />
        <select name="rolle"><option value="ez">Einsatzzentrale</option><option value="nfz">Notfallzentrum</option></select>
        <button className="haupt">Anmelden</button>
      </form> : <p>Cevi.DB-Login ist noch nicht eingerichtet.</p>}
    </section></main>
  );
  return (<>
    <header><strong>{me.rolle === 'ez' ? 'Einsatzzentrale' : 'Notfallzentrum'}</strong>
      <span>{me.rolle === 'ez' && <button onClick={() => window.open('/karte', 'els-karte', 'width=1100,height=800')}>Karte öffnen</button>} {me.name} <button onClick={async () => { await api('logout', {}); laden(); }}>Abmelden</button></span></header>
    {me.rolle === 'ez' ? <EZ /> : <NFZ />}
  </>);
}

function EZ() {
  const [d, tue, meldung] = useDaten('ez/lage');
  const [wahl, setWahl] = useState(null);
  const [vorlage, setVorlage] = useState(null);
  const kanal = useRef(null);
  const aktuell = useRef(wahl);
  useEffect(() => {
    const c = new BroadcastChannel('els');
    c.onmessage = (ev) => (ev.data.frage ? c.postMessage({ wahl: aktuell.current }) : setWahl(ev.data.wahl));
    kanal.current = c;
    return () => c.close();
  }, []);
  useEffect(() => { aktuell.current = wahl; }, [wahl]);
  const waehle = (id) => { setWahl(id); kanal.current.postMessage({ wahl: id }); };
  if (!d) return <p>{meldung || 'Lade …'}</p>;
  const e = d.einsaetze.find((x) => x.id === wahl);
  const nr = (id) => `E-${String(id).padStart(4, '0')}`;
  const offen = e && !e.geschlossen;
  return (<>
    {meldung && <div className="fehler">{meldung}</div>}
    <main>
      <div>
        <section><h2>Neue Notrufe ({d.notrufe.length})</h2>
          {d.notrufe.map((n) => <div key={n.id} className="karte notruf">
            <b>{n.name}</b> · {uhr(n.eingang)}<br />{n.fallnummer} {n.telefon}<br />{n.text}
            {n.lat != null && <div><a href={`https://www.openstreetmap.org/?mlat=${n.lat}&mlon=${n.lng}#map=18/${n.lat}/${n.lng}`} target="_blank" rel="noreferrer">Standort</a> {n.genauigkeit_m ? `±${Math.round(n.genauigkeit_m)} m` : '(Genauigkeit unbekannt)'}</div>}
            <div className="zeile"><button className="haupt" onClick={() => setVorlage(n)}>Neuer Einsatz</button>
              {offen && <button onClick={() => tue('ez/notrufZuordnen', { notrufId: n.id, einsatzId: e.id })}>zu {nr(e.id)}</button>}</div>
          </div>)}
        </section>
        <section><h2>Einsatz erfassen{vorlage && `: Notruf ${vorlage.name}`}</h2>
          <form onSubmit={async (ev) => { const form = ev.target; const r = await tue('ez/einsatzNeu', { ...felder(ev), notrufId: vorlage?.id }); if (r) { waehle(r.id); setVorlage(null); form.reset(); } }}>
            <input name="stichwort" placeholder="Stichwort" required />
            <input name="ort" placeholder="Ort (z.B. Sektor, Zelt)" />
            <select name="art"><option value="sanitaet">Sanität</option><option value="security">Security</option><option value="feuer">Feuer</option><option value="diverses">Diverses</option></select>
            <select name="prio" defaultValue="2"><option value="1">Prio 1</option><option value="2">Prio 2</option><option value="3">Prio 3</option></select>
            <button className="haupt">Eröffnen</button>
            {vorlage && <button type="button" onClick={() => setVorlage(null)}>ohne Notruf</button>}
          </form>
        </section>
        <section><h2>Einsätze</h2>
          {d.einsaetze.map((x) => <div key={x.id} className={`karte klick p${x.prio} ${x.geschlossen ? 'zu' : ''} ${x.id === wahl ? 'wahl' : ''}`} onClick={() => waehle(x.id)}>
            <b>{nr(x.id)} {x.stichwort}</b><br />{x.ort} · {uhr(x.eroeffnet)}
          </div>)}
        </section>
      </div>
      <div>
        <section><h2>{e ? `${nr(e.id)} ${e.stichwort}` : 'Allgemeines Journal'}</h2>
          {e && <p>{e.ort} {e.geschlossen && `· abgeschlossen: ${ABSCHLUSS[e.abschlussart]}`}</p>}
          {e && d.notrufe && offen && <div className="zeile">
            <button onClick={() => tue('ez/patientAnmelden', { einsatzId: e.id })}>Patient beim Notfallzentrum anmelden</button>
            <form onSubmit={(ev) => tue('ez/abschliessen', { ...felder(ev), einsatzId: e.id })}>
              <select name="abschlussart">{Object.entries(ABSCHLUSS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <button>Einsatz abschliessen</button></form>
          </div>}
          <form onSubmit={async (ev) => { const form = ev.target; if (await tue('ez/journal', { ...felder(ev), einsatzId: e?.id })) form.reset(); }}>
            <input name="text" placeholder="Rückmeldung / Journaleintrag" required style={{ flex: 1 }} /><button className="haupt">Eintragen</button></form>
          {d.journal.filter((j) => j.einsatz_id === (e?.id ?? null)).reverse().map((j) =>
            <div key={j.id} className={`log ${j.automatisch ? 'auto' : ''}`}><time>{uhr(j.zeit)}</time>{j.text} <small>({j.autor})</small></div>)}
          {e && <button onClick={() => waehle(null)}>zum allgemeinen Journal</button>}
        </section>
      </div>
      <section><h2>Einheiten</h2>
        {d.einheiten.map((u) => <div key={u.id} className={`karte ${u.status === 'frei' ? 'gruen' : u.status === 'nicht_verfuegbar' ? 'zu' : 'gelb'}`}>
          <b>{u.name}</b> {u.einsatz_id && `· ${nr(u.einsatz_id)}`} {u.sprechwunsch && <b>📻 Sprechwunsch</b>}
          <div className="zeile">
            <select aria-label={`Status ${u.name}`} value={u.status} onChange={(ev) => tue('ez/status', { einheitId: u.id, status: ev.target.value })}>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <button title="Sprechwunsch" onClick={() => tue('ez/sprechwunsch', { einheitId: u.id })}>📻</button>
            {offen && u.status === 'frei' && <button className="haupt" onClick={() => tue('ez/disponieren', { einheitId: u.id, einsatzId: e.id })}>→ {nr(e.id)}</button>}
          </div>
        </div>)}
      </section>
    </main>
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
