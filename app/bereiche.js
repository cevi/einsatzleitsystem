'use client';
import { useState } from 'react';
import { ADMINBEREICHE } from '../lib/konstanten.js';

/** Haekchen fuer die Bereiche der Administration, im Formular unter ihrem Schluessel. «System» umfasst alle anderen. */
export function Bereichswahl({ start = [] }) {
  const [wahl, setWahl] = useState(start), alle = wahl.includes('system');
  return <fieldset className="bereiche"><legend>Bereiche</legend>{Object.entries(ADMINBEREICHE).map(([k, name], i) => <label key={k}>
    <input ref={i ? undefined : (el) => el?.setCustomValidity(wahl.length ? '' : 'Mindestens einen Bereich ankreuzen')} type="checkbox" name={k} checked={alle || wahl.includes(k)} disabled={alle && k !== 'system'} onChange={(ev) => setWahl(ev.target.checked ? [...wahl, k] : wahl.filter((x) => x !== k))} /> {name}{k === 'system' && ' (Vollzugriff)'}</label>)}</fieldset>;
}
