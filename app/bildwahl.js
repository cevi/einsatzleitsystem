'use client';
import { useState } from 'react';
import { felder } from './daten.js';
import { Icon } from './lucide.js';
import { Zeitpunkt } from './zeitpunkt.js';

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

const HOECHSTENS = 10_000_000; // Byte
const alsDatenUrl = (datei) => new Promise((gut, schlecht) => { const l = new FileReader(); l.onload = () => gut(l.result); l.onerror = schlecht; l.readAsDataURL(new Blob([datei], { type: 'application/pdf' })); });

/** Aufnehmen oder waehlen, ansehen, beschreiben, speichern. `speichern` liefert null, wenn es nicht geklappt hat, `dokument` nimmt zusaetzlich PDF an. */
export function FotoErfassen({ speichern, dokument, gross }) {
  const [bild, setBild] = useState(null);
  const [pdf, setPdf] = useState(null);
  const [stand, setStand] = useState('');
  const waehle = async (ev) => {
    const [datei] = ev.target.files;
    ev.target.value = '';
    if (!datei) return;
    setStand('Bild wird vorbereitet …');
    try { setBild(await verkleinere(datei)); setStand(''); }
    catch { setStand('Dieses Bildformat kann der Browser nicht lesen. Bitte ein JPEG oder PNG wählen.'); }
  };
  const waehlePdf = async (ev) => {
    const [datei] = ev.target.files;
    ev.target.value = '';
    if (!datei) return;
    if (await datei.slice(0, 5).text() !== '%PDF-') return setStand('Das ist kein PDF. Bitte zuerst als PDF speichern oder ein Foto davon machen.');
    if (datei.size > HOECHSTENS) return setStand('Das Dokument ist zu gross (höchstens 10 MB).');
    setPdf({ name: datei.name.replace(/\.pdf$/i, ''), daten: await alsDatenUrl(datei) });
    setStand('');
  };
  const weg = () => { setBild(null); setPdf(null); };
  const sende = async (ev) => {
    const f = felder(ev);
    setStand('Wird gespeichert …');
    if (await (pdf ? dokument({ ...f, datei: pdf.daten }) : speichern({ ...f, datei: bild }))) { weg(); setStand(pdf ? 'Dokument gespeichert.' : 'Foto gespeichert.'); } else setStand('Nicht gespeichert, bitte nochmals versuchen.');
  };
  if (bild || pdf) return <form className="fotoform" onSubmit={sende}>
    {pdf ? <Icon name="file-text" /> : <img src={bild} alt="Vorschau" />}
    {pdf ? <input name="text" className="breit" defaultValue={pdf.name} placeholder="z.B. Bericht der Hausärztin" aria-label="Bezeichnung des Dokuments" required />
      : <input name="text" className="breit" placeholder="Was ist zu sehen? z.B. Schnitt linker Unterarm" aria-label="Beschreibung" />}
    <Zeitpunkt />
    <div className="zeile"><button className="haupt" disabled={stand.startsWith('Wird')}>Speichern</button><button type="button" onClick={() => { weg(); setStand(''); }}>Verwerfen</button></div>
    {stand && <p role="status">{stand}</p>}</form>;
  return <div className={`fotowahl ${gross ? 'gross' : ''}`}>
    <label className="knopf haupt"><Icon name="camera" /> Foto aufnehmen<input type="file" accept="image/*" capture="environment" onChange={waehle} /></label>
    <label className="knopf neben">Bild wählen …<input type="file" accept="image/*" onChange={waehle} /></label>
    {dokument && <label className="knopf neben"><Icon name="file-text" /> Dokument (PDF) …<input type="file" accept="application/pdf" onChange={waehlePdf} /></label>}
    {stand && <p role="status">{stand}</p>}</div>;
}
