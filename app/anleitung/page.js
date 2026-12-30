'use client';
import { useEffect, useState } from 'react';
import { Kopf } from '../kopf.js';
import { Anleitung } from './anleitung.js';

/** Dieselbe Anleitung als eigenes Fenster, um sie neben der Arbeit offen zu haben. */
export default function Seite() {
  const [pfad, setPfad] = useState(null);
  useEffect(() => { setPfad(new URLSearchParams(location.search).get('thema') ?? ''); }, []);
  const waehle = (p) => { setPfad(p); history.replaceState(null, '', `?thema=${p}`); };
  return <div className="anleitungsseite"><Kopf titel="Anleitung" hilfe={null} />{pfad != null && <Anleitung pfad={pfad} onThema={waehle} />}</div>;
}
