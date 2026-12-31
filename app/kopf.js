'use client';
import { useEffect, useState } from 'react';
import { Hilfe } from './hilfe.js';
import { Icon } from './lucide.js';

/** Kopfzeile jeder Seite: Logo aus dem Admin-Bereich, daneben der Titel, rechts die Anleitung und der Umschalter fuer die Ansicht. */
export function Kopf({ titel, fenster = titel, children, selbstNeuLaden, hilfe = 'grundlagen' }) {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const logo = () => setVersion((v) => v + 1);
    // andere Fenster (z.B. die Karte) ziehen mit
    const ansicht = (ev) => { if (ev.key === 'ansicht' && ev.newValue) document.documentElement.dataset.ansicht = ev.newValue; };
    addEventListener('logo', logo); addEventListener('storage', ansicht);
    return () => { removeEventListener('logo', logo); removeEventListener('storage', ansicht); };
  }, []);
  // Nach einem Update liefe ein offenes Fenster sonst unbemerkt mit der alten Oberflaeche weiter.
  // Kein automatisches Neuladen: angefangene Eingaben gingen verloren. Ausnahme ist das Wallboard, dort gibt es keine.
  const [veraltet, setVeraltet] = useState(false), [testdaten, setTestdaten] = useState(null); // Beginn der Veranstaltung, an dem sie geloescht werden
  useEffect(() => {
    let start;
    const pruefe = async () => {
      try {
        const { version, testdaten: beginn } = await (await fetch('/api/version')).json();
        setTestdaten(beginn ?? null);
        start ??= version;
        if (version && version !== start) { if (selbstNeuLaden) location.reload(); else setVeraltet(true); }
      } catch { /* Server nicht erreichbar, das meldet die Seite selbst */ }
    };
    pruefe();
    const t = setInterval(pruefe, 15_000);
    return () => clearInterval(t);
  }, []);
  const wechsle = (ansicht) => { localStorage.setItem('ansicht', ansicht); document.documentElement.dataset.ansicht = ansicht; };
  // <title>: Name des Tabs und des Lesezeichens, React setzt ihn in den Kopf des Dokuments
  return <><title>{[...new Set([fenster, 'Einsatzleitsystem'])].join(' · ')}</title><header>
    <img className="nur-hell" src={`/api/logo/hell?v=${version}`} alt="Logo" /><img className="nur-dunkel" src={`/api/logo/dunkel?v=${version}`} alt="Logo" />
    <h1>{titel}</h1>
    <div className="kopf-rechts">{children}
      {hilfe && <Hilfe bereich={hilfe} />}
      <button className="nur-hell" title="Dunkle Ansicht einschalten" aria-label="Dunkle Ansicht einschalten" onClick={() => wechsle('dunkel')}><Icon name="moon" /></button>
      <button className="nur-dunkel" title="Helle Ansicht einschalten" aria-label="Helle Ansicht einschalten" onClick={() => wechsle('hell')}><Icon name="sun" /></button></div>
  </header>
    {testdaten && <div className="hinweis testdaten" role="note"><Icon name="flask-conical" /> <span><b>Testdaten:</b> Alle Einsätze und Personen sind erfunden. Auch was jetzt erfasst wird, wird spätestens am {new Date(`${testdaten}T12:00:00Z`).toLocaleDateString('de-CH', { day: 'numeric', month: 'long', year: 'numeric' })} gelöscht.</span></div>}
    {veraltet && <div className="hinweis neue-version" role="alert"><b>Das System wurde aktualisiert.</b> Dieses Fenster zeigt noch die alte Version. <button className="haupt" onClick={() => location.reload()}>Neu laden</button></div>}</>;
}
