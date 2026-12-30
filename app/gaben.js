'use client';
import { useState } from 'react';
import { GABEN, LOESUNGEN, ORTE, SAUERSTOFFARTEN, SEITEN, ZUGAENGE, fliesst, liefNoch } from '../lib/gaben.js';
import { dauer, feldzeit, uhrKurz } from '../lib/zeit.js';
import { felder } from './daten.js';
import { Zeitpunkt } from './zeitpunkt.js';

const Auswahl = ({ label, name, werte, wert, ...rest }) => <label className="feldchen"><span>{label}</span>
  <select name={name} defaultValue={wert ?? ''} required {...rest}><option value="" disabled>wählen …</option>{werte.map((w) => { const [k, text] = [w].flat(); return <option key={k} value={k}>{text ?? k}</option>; })}</select></label>;

const EINGABE = {
  sauerstoff: ({ g }) => <><Auswahl label="Verabreichung" name="art" werte={SAUERSTOFFARTEN} wert={g?.art} />
    <label className="feldchen"><span>Liter pro Minute</span><input name="liter" inputMode="decimal" autoComplete="off" size="5" maxLength="6" defaultValue={g?.liter} required /></label></>,
  infusion: function Infusion({ g }) {
    const [ort, setOrt] = useState(g?.ort ?? ''), sonst = ort === 'Sonstiges';
    return <><Auswahl label="Art" name="zugang" werte={ZUGAENGE} wert={g?.zugang} />
      <Auswahl label="Ort" name="ort" werte={ORTE} wert={ort} onChange={(ev) => setOrt(ev.target.value)} />
      {sonst && <label className="feldchen"><span>Wo genau?</span><input name="ort_text" autoComplete="off" maxLength="60" defaultValue={g?.ort_text} required /></label>}
      <Auswahl key={sonst} label={sonst ? 'Seite (falls es eine gibt)' : 'Seite'} name="seite" werte={SEITEN} wert={g?.seite} required={!sonst} />
      <Auswahl label="Angeschlossen" name="loesung" werte={LOESUNGEN} wert={g?.loesung} /></>;
  },
};

/** Ohne `gabe` eine neue, sonst bearbeiten. */
export function GabeForm({ typ, gabe: vorgabe, schreibe, fertig }) {
  const [gabe] = useState(vorgabe); // Stand beim Oeffnen: aendert inzwischen jemand anderes, meldet es der Server
  const [runde, setRunde] = useState(0);
  const Eingabe = EINGABE[typ], { ende } = GABEN[typ];
  const speichern = async (ev) => {
    if (!await schreibe(`${typ}${gabe ? 'Aendern' : 'Neu'}`, { ...felder(ev), ...(gabe && { id: gabe.id, version: gabe.version }) })) return;
    setRunde(runde + 1);
    fertig?.();
  };
  return <form key={runde} className="gabenform" onSubmit={speichern}>
    <Eingabe g={gabe} />
    {gabe ? <label className="feldchen"><span>Beginn</span><input type="datetime-local" name="beginn" defaultValue={feldzeit(gabe.beginn)} required /></label> : <Zeitpunkt name="beginn" label="Beginn" />}
    <Zeitpunkt name="ende" label={ende} leer="läuft noch" waehlen={`${ende} erfassen …`} zurueck="Läuft noch" wert={gabe?.ende ? feldzeit(gabe.ende) : ''} />
    {gabe && !gabe.ende && <Zeitpunkt label="Änderung gilt ab" />}
    <div className="zeile ganz"><button className="haupt">{gabe ? 'Änderung speichern' : 'Eintragen'}</button>{gabe && <button type="button" onClick={fertig}>Abbrechen</button>}</div></form>;
}

export const zeitraum = (g, geschlossen) => (!g.ende ? `${uhrKurz(g.beginn)} – läuft` : liefNoch(g, geschlossen) ? `ab ${uhrKurz(g.beginn)}, bei der Entlassung noch vorhanden` : `${uhrKurz(g.beginn)} bis ${uhrKurz(g.ende)} (${dauer(g.beginn, g.ende)})`);

/** Was laeuft, steht zuoberst. `geschlossen` ist der Zeitpunkt der Entlassung. */
export function Gabenliste({ typ, gaben, schreibe, geschlossen }) {
  const [offen, setOffen] = useState(null);
  if (!gaben.length) return null;
  const { name, text } = GABEN[typ];
  return <section><h2>{name}</h2>{gaben.toSorted((a, b) => Boolean(a.ende) - Boolean(b.ende)).map((g) => <div key={g.id} className={`gabe ${g.ende ? '' : 'laeuft'}`}>
    {fliesst(g) && <i className="kreisel" aria-hidden="true" />}
    <span><b>{text(g)}</b><small>{zeitraum(g, geschlossen)}</small></span>
    {!geschlossen && offen !== g.id && <>{!g.ende && <button onClick={() => confirm(`${name} jetzt beenden? (${text(g)})`) && schreibe(`${typ}Beenden`, { id: g.id })}>Beenden</button>}<button onClick={() => setOffen(g.id)}>Bearbeiten …</button></>}
    {!geschlossen && offen === g.id && <GabeForm typ={typ} gabe={g} schreibe={schreibe} fertig={() => setOffen(null)} />}</div>)}</section>;
}
