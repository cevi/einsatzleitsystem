'use client';
import { useCallback, useEffect, useState } from 'react';

export async function api(pfad, body) {
  const res = await fetch(`/api/${pfad}`, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.fehler);
  return data;
}

export const felder = (e) => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };

/** Laedt alle 3 Sekunden neu und meldet, wenn der Server nicht erreichbar ist. */
export function useDaten(pfad) {
  const [daten, setDaten] = useState(null);
  const [fehler, setFehler] = useState('');
  const [verbunden, setVerbunden] = useState(true);
  const laden = useCallback(() => api(pfad).then((d) => { setDaten(d); setVerbunden(true); }).catch(() => setVerbunden(false)), [pfad]);
  useEffect(() => { laden(); const t = setInterval(laden, 3000); return () => clearInterval(t); }, [laden]);
  const tue = async (aktion, body) => {
    try { const r = await api(aktion, body); setFehler(''); await laden(); return r; }
    catch (e) { setFehler(e.message); return null; }
  };
  const meldung = !verbunden ? 'Keine Verbindung zum Server. Anzeige ist veraltet, über Papier weiterarbeiten.' : fehler;
  return [daten, tue, meldung, laden];
}

export const uhr = (t) => new Date(t).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
