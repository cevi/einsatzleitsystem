'use client';
import { useState } from 'react';
import { feldzeit } from '../lib/zeit.js';

/** `form` = id des Formulars, falls das Feld ausserhalb davon steht. Standard ist jetzt. Erst «Andere Zeit …» zeigt Datum und Uhrzeit, so traegt niemand aus Versehen eine veraltete Zeit ein. */
export function Zeitpunkt({ name = 'zeitpunkt', label = 'Zeitpunkt', leer = 'jetzt', waehlen = 'Andere Zeit …', zurueck = 'Jetzt', wert = '', form }) {
  const [wann, setWann] = useState(wert || null);
  return <div className="zeitpunkt" role="group" aria-label={label}><span>{label}</span>
    {wann == null ? <><b>{leer}</b><button type="button" onClick={() => setWann(feldzeit(new Date()))}>{waehlen}</button></>
      : <><input type="datetime-local" name={name} form={form} aria-label={`${label}: Datum und Uhrzeit`} value={wann} max={feldzeit(new Date())} onChange={(ev) => setWann(ev.target.value)} required />
        <button type="button" onClick={() => setWann(null)}>{zurueck}</button></>}</div>;
}
