'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export async function api(pfad, body) {
  const res = await fetch(`/api/${pfad}`, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.fehler), { status: res.status });
  return data;
}

export const felder = (e) => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };

/** Laedt im Takt neu (Millisekunden) und meldet, wenn der Server nicht erreichbar ist. */
export function useDaten(pfad, takt = 3000) {
  const [daten, setDaten] = useState(null);
  const [fehler, setFehler] = useState('');
  const [verbunden, setVerbunden] = useState(true);
  const [abgewiesen, setAbgewiesen] = useState(false);
  const aktuell = useRef();
  aktuell.current = pfad; // eine spaete Antwort zum vorherigen Pfad darf den neuen nicht ueberschreiben
  const laden = useCallback(() => api(pfad).then((d) => { if (aktuell.current === pfad) setDaten(d); setVerbunden(true); setAbgewiesen(false); })
    .catch((e) => { const nein = [401, 403].includes(e.status); setAbgewiesen(nein); setVerbunden(nein); }), [pfad]);
  useEffect(() => {
    laden();
    // Takt aus einem Worker: in verdeckten Fenstern bremst der Browser Timer bis auf einmal pro Minute, ein Notruf kaeme zu spaet
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${takt})`]));
    const uhrwerk = new Worker(url);
    uhrwerk.onmessage = laden;
    return () => { uhrwerk.terminate(); URL.revokeObjectURL(url); };
  }, [laden, takt]);

  const tue = async (aktion, body) => {
    try { const r = await api(aktion, body); setFehler(''); await laden(); return r; }
    catch (e) { setFehler(e.message); return null; }
  };
  const meldung = !verbunden ? 'Keine Verbindung zum Server. Anzeige ist veraltet, über Papier weiterarbeiten.' : abgewiesen ? 'Abgemeldet oder ohne Berechtigung. Bitte im Hauptfenster anmelden.' : fehler;
  return [daten, tue, meldung, laden];
}

export const uhr = (t) => new Date(t).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
