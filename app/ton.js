'use client';
import { useEffect, useRef, useState } from 'react';

// Klang aus conveniat-webpage (MIT, Cevi Schweiz), src/features/chat/utils/notification-sounds.ts:
// im Browser erzeugt, braucht also keine Audiodatei und kein Internet.
let kontext;
const audio = () => (kontext ??= new AudioContext());

function toene(liste) {
  const c = audio();
  for (const [frequenz, ab] of liste) {
    const o = c.createOscillator(), g = c.createGain(), start = c.currentTime + ab;
    o.type = 'square';
    o.frequency.setValueAtTime(frequenz, start);
    // weich ein- und ausblenden, sonst knackt es
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(0.25, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
    o.connect(g).connect(c.destination);
    o.start(start);
    o.stop(start + 0.27);
  }
}
const alarm = () => toene([0, 0.55, 1.1].flatMap((ab) => [[988, ab], [659, ab + 0.24]]));

const WIEDERHOLUNG = 8_000; // geprueft wird alle 3 Sekunden, ergibt 9

/** Klingelt bei jedem neuen Notruf und danach alle 9 Sekunden, bis er zugeordnet oder stumm geschaltet ist. */
export function useAlarm(notrufe, aktiv) {
  const [gesperrt, setGesperrt] = useState(false);
  const [stumm, setStumm] = useState([]);
  const bekannt = useRef(new Set());
  const zuletzt = useRef(0);

  // Browser geben Ton erst nach einem Klick oder Tastendruck frei
  useEffect(() => {
    if (!aktiv) return;
    const c = audio();
    const pruefe = () => setGesperrt(c.state !== 'running');
    const entsperre = () => { if (c.state !== 'running') c.resume().then(pruefe, pruefe); };
    c.addEventListener('statechange', pruefe);
    addEventListener('pointerdown', entsperre); addEventListener('keydown', entsperre);
    entsperre(); pruefe();
    return () => { c.removeEventListener('statechange', pruefe); removeEventListener('pointerdown', entsperre); removeEventListener('keydown', entsperre); };
  }, [aktiv]);

  // Kommt ein Notruf zurueck in die Liste, weil er doch nicht zum Einsatz gehoerte, klingelt er wieder
  useEffect(() => {
    if (!notrufe) return;
    const da = new Set(notrufe.map((n) => n.external_id));
    bekannt.current = new Set([...bekannt.current].filter((id) => da.has(id)));
    setStumm((alt) => (alt.every((id) => da.has(id)) ? alt : alt.filter((id) => da.has(id))));
  }, [notrufe]);

  const laut = (notrufe ?? []).filter((n) => !stumm.includes(n.external_id));
  // Laeuft bei jedem Abruf der Lage, also alle 3 Sekunden
  useEffect(() => {
    if (!aktiv || !laut.length || audio().state !== 'running') return;
    const neu = laut.some((n) => !bekannt.current.has(n.external_id));
    if (!neu && Date.now() - zuletzt.current < WIEDERHOLUNG) return;
    laut.forEach((n) => bekannt.current.add(n.external_id));
    zuletzt.current = Date.now();
    alarm();
  }, [notrufe, stumm, gesperrt]);

  return { gesperrt, klingelt: laut.length > 0, stummschalten: () => setStumm(notrufe.map((n) => n.external_id)), testen: () => audio().resume().then(alarm) };
}
