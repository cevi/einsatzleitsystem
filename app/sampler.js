'use client';
import { useState } from 'react';
import { SAMPLER, samplerstand } from '../lib/sampler.js';
import { uhrKurz } from '../lib/zeit.js';
import { felder } from './daten.js';
import { Zeitpunkt } from './zeitpunkt.js';

const antwortA = (x) => (x.allergien == null ? null : x.allergien || 'keine bekannt');
const erfasst = (stand, x) => SAMPLER.filter(([k]) => (k === 'A' ? x.allergien != null : stand[k])).length;

export function SamplerKnopf({ protokoll, x, offen, setOffen }) {
  const n = erfasst(samplerstand(protokoll), x);
  return <div className="zeile"><button type="button" aria-expanded={offen} onClick={() => setOffen(!offen)}><b>SAMPLER</b> {offen ? 'schliessen' : 'abfragen …'}</button><small>{n} von {SAMPLER.length} erfasst</small></div>;
}

/** Schickt nur, was hier geaendert wurde. So ueberschreibt niemand, was inzwischen jemand anderes ergaenzt hat. */
export function SamplerForm({ protokoll, x, schreibe, fertig }) {
  const [anfang] = useState(() => Object.fromEntries(SAMPLER.map(([k]) => [k, k === 'A' ? x.allergien : samplerstand(protokoll)[k]?.wert ?? ''])));
  const [keine, setKeine] = useState(anfang.A === '');
  const speichern = async (ev) => {
    const f = felder(ev), a = keine ? '' : f.A?.trim() || null;
    if (keine && anfang.A && !confirm(`«${anfang.A}» ersetzen durch «keine bekannt»?`)) return;
    const antworten = Object.fromEntries(SAMPLER.filter(([k]) => k !== 'A' && f[k].trim() !== anfang[k]).map(([k]) => [k, f[k]]));
    if (a !== null && a !== anfang.A) antworten.A = a;
    if (await schreibe('sampler', { antworten, zeitpunkt: f.zeitpunkt })) fertig();
  };
  return <form className="samplerform" aria-label="SAMPLER" onSubmit={speichern}>
    <p><small>Leer heisst nicht gefragt. Verneintes ausschreiben, z.B. «keine». Bei den Allergien «keine bekannt» ankreuzen.</small></p>
    {SAMPLER.map(([k, name, frage]) => <div key={k} className="samplerfeld"><b aria-hidden="true">{k}</b><div>
      <label><span>{name}</span>{k === 'A' ? <input name="A" defaultValue={anfang.A ?? ''} placeholder={frage} maxLength="500" disabled={keine} required={Boolean(anfang.A) && !keine} />
        : <textarea name={k} rows="2" defaultValue={anfang[k]} placeholder={frage} maxLength="2000" />}</label>
      {k === 'A' && <label className="haken"><input type="checkbox" checked={keine} onChange={(ev) => setKeine(ev.target.checked)} /> keine bekannt</label>}</div></div>)}
    <div className="zeile ganz"><Zeitpunkt /><button className="haupt">SAMPLER speichern</button><button type="button" onClick={fertig}>Abbrechen</button></div></form>;
}

/** Letzter Stand jeder Angabe. Fruehere stehen im Protokoll. */
export function Samplerstand({ protokoll, x }) {
  const stand = samplerstand(protokoll);
  if (!protokoll.some((l) => l.art === 'sampler')) return null;
  return <section className="liste"><h2>SAMPLER</h2><table><tbody>{SAMPLER.map(([k, name]) => { const wert = k === 'A' ? antwortA(x) : stand[k]?.wert;
    return <tr key={k}><th scope="row" className="ohne-umbruch"><b>{k}</b> {name}</th><td className="text">{wert ?? <small>nicht erfasst</small>}</td><td className="ohne-umbruch"><small>{stand[k] && uhrKurz(stand[k].zeit)}</small></td></tr>; })}</tbody></table></section>;
}
