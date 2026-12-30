'use client';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './lucide.js';

const Anleitung = dynamic(() => import('./anleitung/anleitung.js').then((m) => m.Anleitung), { ssr: false, loading: () => <p>Lade …</p> });

/** Info-Symbol in der Kopfzeile. `bereich` wie «nfz» oder genauer «ez/karte»; die Seite aus der Adresse (#raeume) bestimmt sonst das Thema. */
export function Hilfe({ bereich }) {
  const dialog = useRef(null);
  const [pfad, setPfad] = useState(null); // offenes Thema
  useEffect(() => { if (pfad && !dialog.current.open) dialog.current.showModal(); }, [pfad]);
  const oeffne = () => setPfad(bereich.includes('/') ? bereich : `${bereich}/${location.hash.slice(1).split('/')[0]}`);
  return <>
    <button title="Anleitung" aria-label="Anleitung" onClick={oeffne}><Icon name="info" /></button>
    {pfad && <dialog ref={dialog} className="hilfe" aria-label="Anleitung" onClose={() => setPfad(null)} onClick={(ev) => ev.target === dialog.current && dialog.current.close()}>
      <div className="hilfekopf"><h2>Anleitung</h2>
        <a href={`/anleitung?thema=${pfad}`} target="_blank" rel="noreferrer"><Icon name="external-link" /> In eigenem Fenster</a>
        <button aria-label="Anleitung schliessen" title="Schliessen" onClick={() => dialog.current.close()}><Icon name="x" /></button></div>
      <p className="fehler notruf-wartet" role="alert"><b>Ein neuer Notruf wartet.</b> Anleitung schliessen, um ihn zu übernehmen.</p>
      <Anleitung pfad={pfad} onThema={setPfad} />
    </dialog>}
  </>;
}
