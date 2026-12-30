'use client';
import { useEffect, useState } from 'react';
import { vollerName } from '../lib/medikament.js';
import { api } from './daten.js';

/** Ein Medikament aus Lagerapotheke oder Verzeichnis. */
export const Mittel = ({ m }) => <span className="mittel"><b>{vollerName(m)}</b>
  {m.betaeubungsmittel && <span className="merkmal bm">Betäubungsmittel</span>}{m.lager && !m.vorraetig && <span className="merkmal">nicht vorrätig</span>}{m.zugelassen === false && <span className="merkmal">nicht mehr zugelassen</span>}
  <small>{[m.wirkstoff, m.packung, m.abgabe && `Abgabe ${m.abgabe}`, m.bemerkung].filter(Boolean).join(' · ')}</small></span>;

/** Sucht beim Tippen. Ohne Eingabe steht die Lagerapotheke da. `nurVerzeichnis` fuer das Aufnehmen in die Lagerapotheke. */
export function Mittelsuche({ waehle, nurVerzeichnis, autoFocus, stand }) {
  const [suche, setSuche] = useState('');
  const [treffer, setTreffer] = useState(null);
  const [fehler, setFehler] = useState('');
  useEffect(() => {
    let gilt = true; // eine spaete Antwort zum vorherigen Suchwort zaehlt nicht mehr
    const t = setTimeout(() => api(`nfz/arzneimittel?suche=${encodeURIComponent(suche)}`)
      .then((r) => { if (gilt) { setTreffer({ ...r, suche: suche.trim() }); setFehler(''); } }).catch((e) => { if (gilt) setFehler(e.message); }), suche ? 200 : 0);
    return () => { gilt = false; clearTimeout(t); };
  }, [suche, stand]);
  const lager = treffer?.lager.map((l) => ({ ...l, lager: true })) ?? [], verzeichnis = treffer?.verzeichnis ?? [];
  const zeile = (m) => <button key={`${m.lager}${m.id}`} type="button" className="treffer" onClick={() => waehle(m)}><Mittel m={m} /></button>;
  return <div className="mittelsuche">
    <input className="suche" type="search" value={suche} onChange={(ev) => setSuche(ev.target.value)} placeholder="Name oder Wirkstoff" aria-label="Medikament suchen" autoComplete="off" autoFocus={autoFocus} />
    {fehler && <p className="fehler" role="alert">{fehler}</p>}
    {treffer && <div className="trefferliste">
      {lager.length > 0 && (nurVerzeichnis ? treffer.suche && <><h3>Schon in der Lagerapotheke</h3>{lager.map((m) => <div key={m.id} className="treffer"><Mittel m={m} /></div>)}</>
        : <><h3>Lagerapotheke</h3>{lager.map(zeile)}</>)}
      {verzeichnis.length > 0 && <><h3>{nurVerzeichnis ? 'Zum Aufnehmen anklicken' : 'Nicht in der Lagerapotheke'}</h3>{verzeichnis.map(zeile)}</>}
      {treffer.total > verzeichnis.length && <small>{verzeichnis.length} von {treffer.total}, Suche eingrenzen</small>}
      {!lager.length && !verzeichnis.length && (treffer.suche.length > 1 ? <p>Nichts gefunden. Schreibweise prüfen oder nach dem Wirkstoff suchen.</p> : !nurVerzeichnis && <p>Die Lagerapotheke ist noch leer. Mindestens zwei Buchstaben eingeben.</p>)}</div>}
  </div>;
}
