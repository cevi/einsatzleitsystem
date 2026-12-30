'use client';
import { useEffect, useRef, useState } from 'react';
import { ANLEITUNGEN, thema } from '../../lib/anleitungen.js';
import { Icon } from '../lucide.js';

/** Bezeichnungen aus der Oberflaeche stehen in «» und werden hervorgehoben. */
const Text = ({ children }) => children.split(/«(.+?)»/).map((t, i) => (i % 2 ? <b key={i}>{t}</b> : t));

export function Anleitung({ pfad, onThema }) {
  const t = thema(pfad);
  const inhalt = useRef(null);
  useEffect(() => { inhalt.current.scrollTop = 0; }, [t.pfad]);
  return <div className="anleitung">
    <nav aria-label="Themen">
      {ANLEITUNGEN.map((b) => <details key={b.id} open={b.id === t.bereich} name="anleitung"><summary>{b.titel}</summary>
        {b.themen.map((x) => <button key={x.id} aria-current={t.pfad === `${b.id}/${x.id}` ? 'page' : undefined} onClick={() => onThema(`${b.id}/${x.id}`)}><Icon name={x.icon} /> <span>{x.titel}</span></button>)}</details>)}
    </nav>
    <select className="themenwahl" aria-label="Thema" value={t.pfad} onChange={(ev) => onThema(ev.target.value)}>
      {ANLEITUNGEN.map((b) => <optgroup key={b.id} label={b.titel}>{b.themen.map((x) => <option key={x.id} value={`${b.id}/${x.id}`}>{x.titel}</option>)}</optgroup>)}</select>
    <article ref={inhalt} key={t.pfad}>
      <h3><Icon name={t.icon} /> {t.titel}</h3>
      <p><Text>{t.text}</Text></p>
      {t.film ? <Film t={t} /> : <ol className="schritte">{t.schritte.map((s, i) => <li key={i}><span><Text>{s.text}</Text></span></li>)}</ol>}
      {t.gut && <div className="gut"><h4>Gut zu wissen</h4><ul>{t.gut.map((g) => <li key={g}><Text>{g}</Text></li>)}</ul></div>}
    </article>
  </div>;
}

/** Zeigt die Schritte und spielt sie daneben in der echten Oberflaeche vor. Ein Klick auf einen Schritt springt dorthin. */
function Film({ t }) {
  const [start, setStart] = useState(() => ({ ab: 0, runde: 0, steht: matchMedia('(prefers-reduced-motion: reduce)').matches }));
  const [steht, setSteht] = useState(start.steht);
  const [stand, setStand] = useState({ schritt: 0 });
  const [faktor, setFaktor] = useState(0);
  const rahmen = useRef(null), fenster = useRef(null);
  const [breite, hoehe] = t.film.schmal ? [400, 660] : [1080, 680];
  useEffect(() => {
    const hoere = (ev) => { if (ev.source === fenster.current?.contentWindow && ev.data?.film) setStand((alt) => ({ ...alt, ...ev.data.film })); };
    addEventListener('message', hoere);
    // so gross wie moeglich, aber Film, Untertitel und Knoepfe sollen miteinander Platz haben
    const flaeche = rahmen.current.closest('article');
    const messe = new ResizeObserver(() => setFaktor(Math.min(1, (rahmen.current.clientWidth - 2) / breite, Math.max(300, flaeche.clientHeight - 215) / hoehe)));
    messe.observe(flaeche);
    return () => { removeEventListener('message', hoere); messe.disconnect(); };
  }, [breite, hoehe]);
  const spiele = (ab) => { setStand({ schritt: ab }); setSteht(false); setStart({ ab, runde: start.runde + 1 }); };
  const wechsle = () => {
    if (stand.ende || stand.fehler) return spiele(0);
    fenster.current.contentWindow.postMessage({ pause: !steht }, location.origin);
    setSteht(!steht);
  };
  const [icon, text] = stand.ende ? ['rotate-ccw', 'Nochmals'] : steht ? ['play', 'Abspielen'] : ['pause', 'Anhalten'];
  return <>
    <div ref={rahmen} className={`film ${t.film.schmal ? 'schmal' : ''}`}>
      <p className="untertitel" aria-live="polite"><b>{stand.schritt + 1}</b> <span><Text>{t.schritte[stand.schritt].text}</Text></span></p>
      <div className="filmbild" style={{ width: breite * faktor, height: hoehe * faktor }}>
        {/* inert: der Film nimmt weder Klicks noch den Cursor an */}
        <iframe key={start.runde} ref={fenster} inert title={`Film: ${t.titel}`} width={breite} height={hoehe} style={{ transform: `scale(${faktor})` }}
          src={`/anleitung/film?thema=${t.pfad}&ab=${start.ab}${start.steht ? '&steht=1' : ''}`} />
        {(steht || stand.ende) && <button className="filmstart" aria-label={text} onClick={wechsle}><Icon name={icon} /></button>}</div>
      <div className="filmleiste"><button onClick={wechsle}><Icon name={icon} /> {text}</button>
        <progress max={t.schritte.length} value={stand.ende ? t.schritte.length : stand.schritt} aria-label="Fortschritt" />
        <small>{stand.fehler ? 'Der Film passt nicht mehr zur Oberfläche. Bitte der Administration melden.' : 'Beispiel mit erfundenen Daten. Ein Klick auf einen Schritt spielt ab dort.'}</small></div>
    </div>
    <ol className="schritte">{t.schritte.map((s, i) => <li key={i} aria-current={!stand.ende && stand.schritt === i ? 'step' : undefined}>
      <button onClick={() => spiele(i)}><Text>{s.text}</Text></button></li>)}</ol>
  </>;
}
