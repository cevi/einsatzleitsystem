'use client';
import { useState } from 'react';
import { felder } from './daten.js';
import { Icon } from './lucide.js';

const KANTE = 2000; // Pixel, genug um eine Wunde zu beurteilen

/** Verkleinert im Browser. Neu gezeichnet enthaelt das Bild weder Aufnahmeort noch Geraetedaten. */
async function verkleinere(datei) {
  const bild = await createImageBitmap(datei, { imageOrientation: 'from-image' });
  const faktor = Math.min(1, KANTE / Math.max(bild.width, bild.height));
  const flaeche = Object.assign(document.createElement('canvas'), { width: Math.round(bild.width * faktor), height: Math.round(bild.height * faktor) });
  const stift = flaeche.getContext('2d');
  stift.fillStyle = '#fff';
  stift.fillRect(0, 0, flaeche.width, flaeche.height);
  stift.drawImage(bild, 0, 0, flaeche.width, flaeche.height);
  bild.close();
  return flaeche.toDataURL('image/jpeg', 0.85);
}

/** Aufnehmen oder waehlen, ansehen, beschreiben, speichern. `speichern` liefert null, wenn es nicht geklappt hat. */
export function FotoErfassen({ speichern, gross }) {
  const [bild, setBild] = useState(null);
  const [stand, setStand] = useState('');
  const waehle = async (ev) => {
    const [datei] = ev.target.files;
    ev.target.value = '';
    if (!datei) return;
    setStand('Bild wird vorbereitet …');
    try { setBild(await verkleinere(datei)); setStand(''); }
    catch { setStand('Dieses Bildformat kann der Browser nicht lesen. Bitte ein JPEG oder PNG wählen.'); }
  };
  const sende = async (ev) => {
    const { text } = felder(ev);
    setStand('Wird gespeichert …');
    if (await speichern({ text, datei: bild })) { setBild(null); setStand('Foto gespeichert.'); } else setStand('Nicht gespeichert, bitte nochmals versuchen.');
  };
  if (bild) return <form className="fotoform" onSubmit={sende}>
    <img src={bild} alt="Vorschau" />
    <input name="text" className="breit" placeholder="Was ist zu sehen? z.B. Schnitt linker Unterarm" aria-label="Beschreibung" />
    <div className="zeile"><button className="haupt" disabled={stand.startsWith('Wird')}>Speichern</button><button type="button" onClick={() => { setBild(null); setStand(''); }}>Verwerfen</button></div>
    {stand && <p role="status">{stand}</p>}</form>;
  return <div className={`fotowahl ${gross ? 'gross' : ''}`}>
    <label className="knopf haupt"><Icon name="camera" /> Foto aufnehmen<input type="file" accept="image/*" capture="environment" onChange={waehle} /></label>
    <label className="knopf neben">Bild wählen …<input type="file" accept="image/*" onChange={waehle} /></label>
    {stand && <p role="status">{stand}</p>}</div>;
}
