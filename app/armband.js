'use client';
import { useEffect, useRef, useState } from 'react';
import { liesBand } from '../lib/band.js';

const RUHE = 150; // ms ohne weiteres Zeichen: der Leser ist fertig
const TIPPEN = 40; // ms pro Zeichen, schneller tippt nur ein Leser

/**
 * Formular fuer USB-Leser, die wie eine Tastatur arbeiten. Eine vollstaendige Nummer wird von selbst abgeschickt,
 * auch wenn der Leser kein Enter sendet. Sendet er eines, kommt es innerhalb der Wartezeit und loest nur einmal aus.
 */
export function Armband({ onBand, label, placeholder = 'Armband an Leser halten', className, breit, autoFocus, children }) {
  const [fehler, setFehler] = useState('');
  const folge = useRef({ zeichen: 0 }); // Zeichen, die ohne Pause aufeinander folgen
  useEffect(() => () => clearTimeout(folge.current.takt), []);

  const lies = (feld) => {
    clearTimeout(folge.current.takt);
    folge.current = { zeichen: 0 };
    const band = liesBand(feld.value);
    setFehler(band.fehler ?? '');
    if (document.activeElement === feld) feld.select(); // der naechste Scan ersetzt diesen
    if (band.uid) onBand(band.uid);
  };
  const tippt = ({ target: feld }) => {
    const jetzt = performance.now(), f = folge.current;
    clearTimeout(f.takt);
    if (!f.zeichen || jetzt - f.zuletzt > RUHE) Object.assign(f, { beginn: jetzt, zeichen: 0, vorher: f.laenge ?? 0 });
    Object.assign(f, { zuletzt: jetzt, zeichen: f.zeichen + 1, laenge: feld.value.length });
    f.takt = setTimeout(() => {
      const leser = feld.value.length - f.vorher >= 4 && (f.zuletzt - f.beginn) / f.zeichen < TIPPEN;
      if (leser || liesBand(feld.value).uid) lies(feld); // von Hand Getipptes erst melden, wenn es vollstaendig ist
    }, RUHE);
    if (fehler) setFehler('');
  };
  return <form className={className} noValidate onSubmit={(ev) => { ev.preventDefault(); lies(ev.target.elements.uid); }}>
    <input name="uid" className={breit ? 'breit' : undefined} placeholder={placeholder} aria-label={label} aria-invalid={Boolean(fehler)} autoComplete="off" spellCheck={false} autoFocus={autoFocus} onChange={tippt} />
    {children}
    {fehler && <p className="hinweis" role="alert">{fehler}</p>}
  </form>;
}
