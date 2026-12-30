'use client';
import { useEffect, useRef, useState } from 'react';
import { einsatzId } from '../lib/konstanten.js';
import { api, uhr } from './daten.js';

const GROESSEN = [20, 30, 50];

/** Knoepfe zum Blaettern, unsichtbar solange alles auf eine Seite passt. */
export function Blaettern({ seite, seiten, onSeite, name }) {
  if (seiten < 2) return null;
  const knopf = (ziel, text, label) => <button type="button" aria-label={label} title={label} disabled={ziel < 1 || ziel > seiten || ziel === seite} onClick={() => onSeite(ziel)}>{text}</button>;
  return <nav className="blaettern" aria-label={name}>
    {knopf(1, '«', 'Neuste')}{knopf(seite - 1, '‹', 'Neuere')}<span>Seite {seite} von {seiten}</span>{knopf(seite + 1, '›', 'Ältere')}{knopf(seiten, '»', 'Älteste')}</nav>;
}

/** Laedt nur die sichtbare Seite. `stand` wechselt mit jeder Aktualisierung der Lage. */
export function Journal({ einsatz, stand, waehle }) {
  const [anzahl, setAnzahl] = useState(() => { const n = Number(localStorage.getItem('journal-anzahl')); return GROESSEN.includes(n) ? n : GROESSEN[0]; });
  const [admin, setAdmin] = useState(() => localStorage.getItem('journal-admin') === '1');
  const [ort, setOrt] = useState({ seite: 1 }); // ab Seite 2 mit `bis`, damit neue Eintraege nichts verschieben
  const [j, setJ] = useState(null);
  const anfrage = new URLSearchParams({ anzahl, seite: ort.seite, ...(ort.bis && { bis: ort.bis }), ...(einsatz ? { einsatz } : admin && { admin: 1 }) }).toString();
  const aktuell = useRef();
  aktuell.current = anfrage;
  useEffect(() => { api(`ez/journal?${anfrage}`).then((r) => { if (aktuell.current === anfrage) setJ(r); }).catch(() => {}); }, [anfrage, stand]);
  if (!j) return <p>Lade …</p>;
  const seiten = Math.max(1, Math.ceil(j.total / anzahl));
  const blaettere = (seite) => setOrt(seite === 1 ? { seite } : { seite, bis: ort.bis ?? j.letzter });
  const merke = (name, wert) => { localStorage.setItem(name, wert); setOrt({ seite: 1 }); };
  return <>
    <div className="journalleiste">
      <label>Einträge pro Seite <select value={anzahl} onChange={(ev) => { setAnzahl(Number(ev.target.value)); merke('journal-anzahl', ev.target.value); }}>
        {GROESSEN.map((n) => <option key={n}>{n}</option>)}</select></label>
      {!einsatz && <label><input type="checkbox" checked={admin} onChange={(ev) => { setAdmin(ev.target.checked); merke('journal-admin', ev.target.checked ? '1' : '0'); }} /> Administration anzeigen</label>}
      <Blaettern name="Journal blättern" seite={ort.seite} seiten={seiten} onSeite={blaettere} />
    </div>
    {j.neue > 0 && <button className="hinweis neue" onClick={() => blaettere(1)}>{j.neue === 1 ? '1 neuer Eintrag' : `${j.neue} neue Einträge`}, zur ersten Seite</button>}
    {!j.eintraege.length && <p>Keine Einträge.</p>}
    {j.eintraege.map((x) => <div key={x.id} className={`log ${x.automatisch ? 'auto' : ''}`}><time>{uhr(x.zeit)}</time>
      {!einsatz && x.einsatz_id && <button className="eid" onClick={() => waehle(x.einsatz_id)}>{einsatzId(x.einsatz_id)}</button>} {x.text} <small>({x.autor})</small></div>)}
    {j.eintraege.length > 10 && <Blaettern name="Journal blättern, unten" seite={ort.seite} seiten={seiten} onSeite={blaettere} />}
  </>;
}
