'use client';
import { useEffect, useRef, useState } from 'react';
import { auswahl } from '../lib/konstanten.js';
import { anzeige } from '../lib/telefon.js';
import { api, felder } from './daten.js';
import { Icon } from './lucide.js';

/** Neuer Einsatz: Felder aus dem Admin-Bereich, Einheiten direkt disponierbar. */
export function Einsatzmaske({ d, notruf, anruf, onFertig, onZu }) {
  const dialog = useRef(null);
  const [gewaehlt, setGewaehlt] = useState([]);
  const [fehler, setFehler] = useState('');
  const [sendet, setSendet] = useState(false);
  const [jetzt, setJetzt] = useState(new Date());
  useEffect(() => {
    dialog.current.showModal();
    const t = setInterval(() => setJetzt(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Ein bekanntes Stichwort bringt Art und Prioritaet mit, ausser jemand hat sie schon selbst gewaehlt
  const selbst = useRef(new Set());
  const uebernimm = (ev) => {
    const text = ev.target.value.trim().toLowerCase();
    const s = d.stichwoerter.find((x) => x.name.toLowerCase() === text);
    if (!s) return;
    for (const [schluessel, wert] of [['art', s.art_id], ['prio', s.prio]]) {
      const feld = d.formular.find((f) => f.schluessel === schluessel);
      if (feld && wert && !selbst.current.has(schluessel)) dialog.current.querySelector(`select[name="${feld.id}"]`).value = wert;
    }
  };

  const vorgabe = { prio: '2', auftrag: notruf?.text, melder: notruf?.name, kontakt: notruf?.telefon ?? (anruf?.nummer ? anzeige(anruf.nummer) : undefined) };
  const abbrechen = (ev) => {
    ev.preventDefault();
    const erfasst = [...dialog.current.querySelectorAll('input:not([type=checkbox]), textarea')].some((e) => e.value !== e.defaultValue);
    if (!(erfasst || gewaehlt.length) || confirm('Angaben verwerfen?')) onZu();
  };
  const erstellen = async (ev) => {
    const werte = felder(ev);
    if (sendet) return;
    setSendet(true); setFehler('');
    try { onFertig((await api('ez/einsatzNeu', { felder: werte, einheiten: gewaehlt, notrufId: notruf?.id, anrufId: anruf?.id })).id); }
    catch (e) { setFehler(e.message); setSendet(false); }
  };
  const status = (u) => d.status.find((s) => s.id === u.status_id);
  const bereit = (u) => u.kategorie === 'bereit';
  return <dialog ref={dialog} className="maske" aria-labelledby="maske-titel" onCancel={abbrechen}>
    <form onSubmit={erstellen} onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) e.currentTarget.requestSubmit(); }}>
      <div className="maskenkopf"><h2 id="maske-titel">Neuer Einsatz{notruf && ` aus Notruf von ${notruf.name}`}{anruf && ` aus Anruf: ${anzeige(anruf.nummer)}`}</h2>
        <time suppressHydrationWarning>{jetzt.toLocaleString('de-CH', { timeZone: 'Europe/Zurich', dateStyle: 'medium', timeStyle: 'short' })}</time></div>
      {fehler && <div className="fehler" role="alert">{fehler}</div>}
      <div className="maskeninhalt">
        <div className="felder">{d.formular.map((f) => {
          const attribute = { name: f.id, required: f.pflicht, defaultValue: vorgabe[f.schluessel] ?? '' };
          const optionen = auswahl(f, d.arten);
          return <label key={f.id} className={`feld ${f.schluessel ?? ''} ${f.typ}`}><span>{f.bezeichnung}{f.pflicht && ' *'}</span>
            {optionen ? <select {...attribute} onChange={() => selbst.current.add(f.schluessel)}><option value="">Bitte wählen</option>{optionen.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              : f.typ === 'mehrzeilig' ? <textarea rows="4" maxLength="5000" {...attribute} /> : <input maxLength="300" autoComplete="off" {...attribute} {...(f.schluessel === 'stichwort' && { list: 'stichwoerter', onChange: uebernimm })} />}</label>;
        })}</div>
        <fieldset><legend>Einheiten disponieren{gewaehlt.length > 0 && ` (${gewaehlt.length})`}</legend>
          {[...d.einheiten].sort((a, b) => bereit(b) - bereit(a)).map((u) => {
            const an = gewaehlt.includes(u.id);
            return <label key={u.id} className={`einheitwahl ${an ? 'an' : ''} ${bereit(u) ? '' : 'weg'}`}>
              <input type="checkbox" checked={an} disabled={!bereit(u) && !an} onChange={() => setGewaehlt(an ? gewaehlt.filter((x) => x !== u.id) : [...gewaehlt, u.id])} />
              <Icon name={u.icon} farbe={u.farbe} /><span><b>{u.name}</b><br /><small>{status(u)?.nummer} {status(u)?.name}</small></span></label>;
          })}
        </fieldset>
      </div>
      <datalist id="stichwoerter">{d.stichwoerter.map((s) => <option key={s.id} value={s.name} />)}</datalist>
      <div className="maskenfuss"><small>* Pflichtfeld</small>
        <button type="button" onClick={abbrechen}>Abbrechen <kbd>Esc</kbd></button>
        <button className="gruen-knopf" disabled={sendet}>Einsatz erstellen <kbd>Ctrl + Enter</kbd></button></div>
    </form>
  </dialog>;
}
