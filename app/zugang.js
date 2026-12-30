'use client';
import { useRef, useState } from 'react';
import { START } from '../lib/adressen.js';
import { ROLLEN } from '../lib/konstanten.js';
import { Anmeldung, useMe } from './anmeldung.js';
import { api } from './daten.js';
import { Kopf } from './kopf.js';
import { Icon } from './lucide.js';

export const wechsle = (rolle) => api('login/rolle', { rolle });
const andere = (me) => (me.rollen ?? []).filter((r) => r !== me.rolle);

/** Eigene Seiten wie Karte und Wallboard: anmelden, wenn noetig, und nur mit einer der `rollen` weiter. */
export function Zugang({ titel, hilfe, rollen, children }) {
  const [me, laden] = useMe();
  if (!me) return null;
  if (me.rolle && rollen.includes(me.rolle)) return typeof children === 'function' ? children(me) : children;
  return <><Kopf titel={titel} hilfe={hilfe} />{me.rolle ? <FalscheRolle me={me} rollen={rollen} laden={laden} /> : <Anmeldung me={me} laden={laden} rollen={rollen} />}</>;
}

/** Angemeldet, aber mit einer Rolle, die diese Seite nicht sieht. */
export function FalscheRolle({ me, rollen, laden }) {
  const [fehler, setFehler] = useState('');
  const moeglich = andere(me).filter((r) => rollen.includes(r));
  return <main className="zwei"><section><h2>Andere Rolle nötig</h2>
    <p>Du bist als «{ROLLEN[me.rolle]}» angemeldet. Diese Seite ist für «{rollen.map((r) => ROLLEN[r]).join('» und «')}».</p>
    {moeglich.length > 0 && <p>{WECHSEL_GILT}</p>}
    {fehler && <p className="fehler" role="alert">{fehler}</p>}
    <div className="zeile">{moeglich.map((r) => <button key={r} className="haupt" onClick={() => wechsle(r).then(laden, (e) => setFehler(e.message))}>Zu «{ROLLEN[r]}» wechseln</button>)}
      <button onClick={() => { location.href = START[me.rolle]; }}>Zurück zu «{ROLLEN[me.rolle]}»</button></div>
  </section></main>;
}
const WECHSEL_GILT = 'Der Wechsel gilt für alle Fenster dieses Browsers. Angefangene Eingaben zuerst speichern.';

/** In der Kopfzeile, nur fuer Personen mit mehreren Rollen. */
export function Rollenwechsel({ me }) {
  const dialog = useRef(null);
  const [fehler, setFehler] = useState('');
  if (!andere(me).length) return null;
  return <><button onClick={() => { setFehler(''); dialog.current.showModal(); }}><Icon name="arrow-left-right" /> Rolle wechseln …</button>
    <dialog ref={dialog} className="rollenwahl" aria-label="Rolle wechseln" onClick={(ev) => ev.target === dialog.current && dialog.current.close()}><div>
      <h2>Rolle wechseln</h2><p>{WECHSEL_GILT}</p>
      {fehler && <p className="fehler" role="alert">{fehler}</p>}
      {andere(me).map((r) => <button key={r} className="haupt" onClick={() => wechsle(r).then(() => { location.href = START[r]; }, (e) => setFehler(e.message))}>{ROLLEN[r]}</button>)}
      <button onClick={() => dialog.current.close()}>Abbrechen</button></div></dialog></>;
}
