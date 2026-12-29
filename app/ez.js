'use client';
import { useEffect, useRef, useState } from 'react';
import { ARTEN, PRIOS, einsatzId } from '../lib/konstanten.js';
import { felder, uhr, useDaten } from './daten.js';
import { Icon } from './lucide.js';
import { Einsatzmaske } from './maske.js';

const ABSCHLUSS = { erledigt: 'Auftrag erledigt', intern_abgegeben: 'intern abgegeben', extern_abgegeben: 'an Extern abgegeben', abgebrochen: 'abgebrochen', fehlalarm: 'Fehlalarm' };

export default function EZ() {
  const [d, tue, meldung, laden] = useDaten('ez/lage');
  const [wahl, setWahl] = useState(null);
  const [maske, setMaske] = useState(null); // { notruf } solange die Maske offen ist
  const kanal = useRef(null);
  const aktuell = useRef(wahl);
  useEffect(() => {
    const c = new BroadcastChannel('els');
    c.onmessage = (ev) => (ev.data.frage ? c.postMessage({ wahl: aktuell.current }) : setWahl(ev.data.wahl));
    kanal.current = c;
    return () => c.close();
  }, []);
  useEffect(() => { aktuell.current = wahl; }, [wahl]);
  useEffect(() => {
    // N ausserhalb von Eingabefeldern, Alt+N ueberall
    const taste = (ev) => {
      const tippt = ev.target.closest?.('input, textarea, select, dialog');
      if (ev.code !== 'KeyN' || ev.ctrlKey || ev.metaKey || ev.repeat || (tippt && !ev.altKey)) return;
      ev.preventDefault();
      setMaske((m) => m ?? {});
    };
    addEventListener('keydown', taste);
    return () => removeEventListener('keydown', taste);
  }, []);
  const waehle = (id) => { setWahl(id); kanal.current.postMessage({ wahl: id }); };
  if (!d) return <p>{meldung || 'Lade …'}</p>;
  const e = d.einsaetze.find((x) => x.id === wahl);
  const offen = e && !e.geschlossen;
  const laufend = d.einsaetze.filter((x) => !x.geschlossen), zu = d.einsaetze.filter((x) => x.geschlossen);
  const karte = (x) => <div key={x.id} className={`karte klick p${x.prio} ${x.geschlossen ? 'zu' : ''} ${x.id === wahl ? 'wahl' : ''}`} onClick={() => waehle(x.id)}>
    <button className="eid" aria-pressed={x.id === wahl}>{einsatzId(x.id)}</button> <b>{x.stichwort}</b><br />{[ARTEN[x.art], x.ort, uhr(x.eroeffnet)].filter(Boolean).join(' · ')}
    <div className="zugeteilt">{d.einheiten.filter((u) => u.einsatz_id === x.id).map((u) => <span key={u.id}><Icon name={u.icon} farbe={u.farbe} /> {u.name}</span>)}</div>
  </div>;
  return (<>
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    {maske && <Einsatzmaske d={d} notruf={maske.notruf} onZu={() => setMaske(null)} onFertig={(id) => { setMaske(null); waehle(id); laden(); }} />}
    <main>
      <div>
        <button className="neuer-einsatz" onClick={() => setMaske({})}><Icon name="plus" /> Neuer Einsatz <kbd>N</kbd></button>
        <section><h2>Neue Notrufe ({d.notrufe.length})</h2>
          {d.notrufe.map((n) => <div key={n.id} className="karte notruf">
            <b>{n.name}</b> · {uhr(n.eingang)}<br />{n.fallnummer} {n.telefon}<br />{n.text}
            {n.lat != null && <div><a href={`https://www.openstreetmap.org/?mlat=${n.lat}&mlon=${n.lng}#map=18/${n.lat}/${n.lng}`} target="_blank" rel="noreferrer">Standort</a> {n.genauigkeit_m ? `±${Math.round(n.genauigkeit_m)} m` : '(Genauigkeit unbekannt)'}</div>}
            <div className="zeile"><button className="haupt" onClick={() => setMaske({ notruf: n })}>Einsatz eröffnen</button>
              {offen && <button onClick={() => tue('ez/notrufZuordnen', { notrufId: n.id, einsatzId: e.id })}>zu {einsatzId(e.id)}</button>}</div>
          </div>)}
        </section>
        <section><h2>Laufende Einsätze ({laufend.length})</h2>{laufend.map(karte)}</section>
        {zu.length > 0 && <section><details><summary>Abgeschlossene Einsätze ({zu.length})</summary>{zu.map(karte)}</details></section>}
      </div>
      <div>
        {e && <section>
          <div className="einsatzkopf"><h2><span className="eid">{einsatzId(e.id)}</span> {e.stichwort}</h2><button onClick={() => waehle(null)}>Schliessen</button></div>
          {e.geschlossen && <p>Abgeschlossen {uhr(e.geschlossen)}: {ABSCHLUSS[e.abschlussart]}</p>}
          <dl><dt>Art</dt><dd>{ARTEN[e.art]}, {PRIOS[e.prio]}</dd>{e.ort && <><dt>Ort</dt><dd>{e.ort}</dd></>}
            {e.angaben.map((a, i) => <div key={i}><dt>{a.bezeichnung}</dt><dd>{a.wert}</dd></div>)}</dl>
          {offen && <div className="zeile">
            <button onClick={() => tue('ez/patientAnmelden', { einsatzId: e.id })}>Patient beim Notfallzentrum anmelden</button>
            <form onSubmit={(ev) => tue('ez/abschliessen', { ...felder(ev), einsatzId: e.id })}>
              <select name="abschlussart" aria-label="Abschlussart">{Object.entries(ABSCHLUSS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <button>Einsatz abschliessen</button></form>
          </div>}
        </section>}
        <section><h2>{e ? `Journal ${einsatzId(e.id)}` : 'Journal aller Einsätze'}</h2>
          <JournalEingabe d={d} start={wahl} laufend={laufend} tue={tue} />
          {d.journal.filter((j) => !e || j.einsatz_id === e.id).reverse().map((j) =>
            <div key={j.id} className={`log ${j.automatisch ? 'auto' : ''}`}><time>{uhr(j.zeit)}</time>
              {!e && j.einsatz_id && <button className="eid" onClick={() => waehle(j.einsatz_id)}>{einsatzId(j.einsatz_id)}</button>} {j.text} <small>({j.autor})</small></div>)}
        </section>
      </div>
      <section><h2>Einheiten</h2>
        {d.einheiten.map((u) => <div key={u.id} className="karte" style={{ borderLeftColor: u.farbe }}>
          <div className="einheit" title={u.typ}><Icon name={u.icon} farbe={u.farbe} /><b>{u.name}</b> {u.einsatz_id && <button className="eid" onClick={() => waehle(u.einsatz_id)}>{einsatzId(u.einsatz_id)}</button>}</div>
          <div className="zeile">
            <select aria-label={`Status ${u.name}`} value={u.status_id} onChange={(ev) => tue('ez/status', { einheitId: u.id, statusId: ev.target.value })}>
              {d.status.map((s) => <option key={s.id} value={s.id} disabled={s.kategorie === 'im_einsatz' && !u.einsatz_id}>{s.nummer} {s.name}</option>)}</select>
            {offen && u.kategorie === 'bereit' && <button className="haupt" onClick={() => tue('ez/disponieren', { einheitId: u.id, einsatzId: e.id })}>→ {einsatzId(e.id)}</button>}
          </div>
        </div>)}
      </section>
    </main>
  </>);
}

/** Der gewaehlte Einsatz ist vorgeschlagen. Er bleibt waehlbar, auch wenn er inzwischen abgeschlossen wurde (Nachtrag). */
function JournalEingabe({ d, start, laufend, tue }) {
  const [ziel, setZiel] = useState(start ?? '');
  const [text, setText] = useState('');
  // Eine angefangene Meldung behaelt ihren Einsatz, auch wenn man inzwischen einen anderen ansieht
  useEffect(() => { if (!text) setZiel(start ?? ''); }, [start]);
  const auswahl = d.einsaetze.filter((x) => laufend.includes(x) || x.id === Number(ziel));
  return <form className="journaleingabe" onSubmit={async (ev) => { ev.preventDefault(); if (await tue('ez/journal', { text, einsatzId: ziel || null })) setText(''); }}>
    <select aria-label="Eintrag für Einsatz" value={ziel} onChange={(ev) => setZiel(ev.target.value)}>
      <option value="">Allgemein (kein Einsatz)</option>
      {auswahl.map((x) => <option key={x.id} value={x.id}>{einsatzId(x.id)} {x.stichwort}{x.geschlossen && ' (abgeschlossen)'}</option>)}</select>
    <input value={text} onChange={(ev) => setText(ev.target.value)} placeholder="Rückmeldung / Journaleintrag" aria-label="Journaleintrag" required /><button className="haupt">Eintragen</button></form>;
}
