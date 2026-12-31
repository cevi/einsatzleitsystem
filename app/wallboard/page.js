'use client';
import { useEffect, useState } from 'react';
import { PRIOS, einsatzId } from '../../lib/konstanten.js';
import { useDaten } from '../daten.js';
import { Kopf } from '../kopf.js';
import { Icon } from '../lucide.js';
import { Saeulen, ZONE, ampel, dauer, seit, stundenwerte } from '../statistik.js';
import { Windkachel } from '../wind.js';
import { Zugang } from '../zugang.js';

export default function Seite() {
  return <Zugang titel="Lageübersicht" hilfe="ez/wallboard" rollen={['ez', 'leitung']}><Wallboard /></Zugang>;
}

/** Fuer einen Bildschirm an der Wand: keine Bedienung noetig, keine Namen von Meldenden oder Patienten. */
function Wallboard() {
  const [d, , meldung] = useDaten('ez/statistik', 5000);
  // Bildschirm anlassen, solange das Wallboard sichtbar ist (nur mit HTTPS oder auf localhost verfuegbar)
  useEffect(() => {
    let sperre;
    const wach = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then((s) => { sperre = s; }).catch(() => {}); };
    wach();
    document.addEventListener('visibilitychange', wach);
    return () => { document.removeEventListener('visibilitychange', wach); sperre?.release(); };
  }, []);
  const vollbild = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
  const offen = d?.einsaetze.filter((e) => !e.geschlossen).sort((a, b) => a.prio - b.prio || new Date(a.eroeffnet) - new Date(b.eroeffnet)) ?? [];
  const n = d?.notfallzentrum;
  return <div className="wallboard">
    <Kopf titel="Lageübersicht" selbstNeuLaden hilfe="ez/wallboard"><button onClick={vollbild}><Icon name="maximize" /> Vollbild</button></Kopf>
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    {d && <div className="wand">
      <div className="kacheln">
        <Uhr jetzt={d.jetzt} />
        <Zahl name="Einsätze heute" wert={d.zahlen.eroeffnet} zusatz={`gestern um diese Zeit ${d.zahlen.vortag}`} gross />
        <Zahl name="Laufend" wert={offen.length} zusatz={`${d.zahlen.abgeschlossen} heute abgeschlossen`} />
        <Zahl name="Offene Notrufe" wert={d.notrufe.offen} zusatz={`${d.notrufe.eingegangen} heute aus der App`} alarm={d.notrufe.offen > 0} />
        <Zahl name="Bis zur Disposition" wert={dauer(d.zahlen.bis_disposition)} zusatz="Median heute" />
        <Windkachel />
      </div>
      <div className="kacheln">
        {d.typen.map((t) => <section key={t.name} className="typ"><h2>{t.icon && <Icon name={t.icon} />} {t.name}</h2>
          <b className="zahl">{t.einsaetze}</b> <span>{t.einsaetze === 1 ? 'Einsatz' : 'Einsätze'} heute</span>
          <p>{t.einheiten ? `${t.bereit} von ${t.einheiten} bereit${t.im_einsatz ? `, ${t.im_einsatz} im Einsatz` : ''}` : 'Keine Einheiten'}</p></section>)}
        <section className="typ"><h2><Icon name="hospital" /> Notfallzentrum</h2>
          <span className={`auslastung ${ampel(n)}`}><b className="zahl">{n.frei}</b> von {n.plaetze} Plätzen frei</span>
          <p>{n.unterwegs} unterwegs, {n.wartend} wartend, {n.behandlung} in Behandlung</p></section>
      </div>
      <div className="haupt-teil">
        <section><h2>Einsätze heute nach Stunde</h2><Saeulen titel="Einsätze heute nach Stunde" werte={stundenwerte(d.stunden)} /></section>
        <section><h2>Laufende Einsätze ({offen.length})</h2>
          {!offen.length && <p>Keine laufenden Einsätze.</p>}
          {offen.slice(0, 8).map((e) => <div key={e.id} className={`karte p${e.prio}`}>
            <div className="kartenkopf"><span className="eid">{einsatzId(e.id)}</span> {e.icon && <Icon name={e.icon} farbe={e.farbe} />} <b>{e.stichwort}</b> <span className="zeit"><Icon name="timer" /> {seit(e.eroeffnet, d.jetzt)}</span></div>
            <small>{[PRIOS[e.prio], e.ort, e.einheiten ?? 'Noch keine Einheit'].filter(Boolean).join(' · ')}</small></div>)}
          {offen.length > 8 && <p>und {offen.length - 8} weitere</p>}</section>
      </div>
    </div>}
  </div>;
}

/** Laeuft nach der Uhr des Servers, damit alle Bildschirme und das Journal dieselbe Zeit zeigen. */
function Uhr({ jetzt }) {
  const [zeit, setZeit] = useState(() => new Date(jetzt));
  useEffect(() => {
    const versatz = new Date(jetzt) - Date.now();
    const stelle = () => setZeit(new Date(Date.now() + versatz));
    stelle();
    const t = setInterval(stelle, 500);
    return () => clearInterval(t);
  }, [jetzt]);
  return <section className="uhr"><b>{zeit.toLocaleTimeString('de-CH', { timeZone: ZONE })}</b>
    <span>{zeit.toLocaleDateString('de-CH', { timeZone: ZONE, weekday: 'long', day: 'numeric', month: 'long' })}</span></section>;
}

const Zahl = ({ name, wert, zusatz, gross, alarm }) => <section className={`kennzahl ${gross ? 'gross' : ''} ${alarm ? 'alarm' : ''}`}>
  <h2>{alarm && <Icon name="siren" />} {name}</h2><b className="zahl">{wert}</b><p>{zusatz}</p></section>;
