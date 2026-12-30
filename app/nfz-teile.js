'use client';
import { liesBand } from '../lib/band.js';
import { uhr } from './daten.js';
import { Icon } from './lucide.js';

// Gemeinsam fuer Aufnahme, Behandlung und Foto-Seite
export const SICHTUNG = { rot: 'Rot', offen: 'Noch keine Sichtung', gelb: 'Gelb', gruen: 'Grün' }; // Reihenfolge im Wartezimmer
export const patientId = (id) => `P-${String(id).padStart(4, '0')}`;
export const dauer = (von, bis) => {
  const min = Math.max(0, Math.floor((new Date(bis) - new Date(von)) / 60_000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
};
/** Anlass des Falls und Grund des jetzigen Besuchs, falls verschieden. */
export const besuch = (x) => [...new Set([x.anlass, x.anliegen])].filter(Boolean).join(' → ');
export const person = (p) => [p.geburtsdatum && `geb. ${new Date(p.geburtsdatum).toLocaleDateString('de-CH')}`, p.hof].filter(Boolean).join(' · ');

export const anwesend = (d) => d.patienten.filter((x) => !x.geschlossen);
export const wartende = (d) => { const reihe = Object.keys(SICHTUNG);
  return anwesend(d).filter((x) => !x.raum_id).sort((a, b) => reihe.indexOf(a.sichtung) - reihe.indexOf(b.sichtung) || new Date(a.seit) - new Date(b.seit)); };
export const drin = (d, r) => anwesend(d).filter((x) => x.raum_id === r.id);
export const freiePlaetze = (d, r) => (r.kategorie === 'frei' ? Math.max(0, r.plaetze - drin(d, r).length) : 0);

/** Fall zu einem gelesenen Armband: der laufende, sonst der letzte. */
export function fallZu(d, band) {
  const { uid } = liesBand(band);
  const faelle = uid ? d.patienten.filter((x) => x.uid === uid) : [];
  return faelle.find((x) => !x.geschlossen) ?? faelle.sort((a, b) => b.id - a.id)[0];
}

export const Sichtungszeichen = ({ x }) => <span className="sichtung" title={`Sichtung: ${SICHTUNG[x.sichtung]}`}>{x.sichtung === 'offen' ? '?' : SICHTUNG[x.sichtung]}</span>;
export const Wartezeit = ({ x, d }) => <span className="zeit" title={`Seit ${uhr(x.seit)}`}><Icon name="timer" /> {dauer(x.seit, d.jetzt)}</span>;

export const Sichtung = ({ x, tue }) => <div className="zeile">Sichtung: {['gruen', 'gelb', 'rot'].map((s) =>
  <button key={s} type="button" className={`stufe ${s}`} aria-pressed={x.sichtung === s} onClick={() => tue('nfz/sichtung', { patientId: x.id, sichtung: s })}>{SICHTUNG[s]}</button>)}</div>;

export function Ortswahl({ x, d, tue }) {
  const ziele = d.raeume.filter((r) => r.id !== x.raum_id && freiePlaetze(d, r) > 0);
  return <select aria-label={`${x.name} verlegen`} value="" onChange={(ev) => tue('nfz/verlegen', { patientId: x.id, raumId: ev.target.value === 'warten' ? null : ev.target.value })}>
    <option value="" disabled>{x.raum_id ? 'Verlegen …' : ziele.length ? 'Raum zuordnen …' : 'Kein Raum frei'}</option>
    {x.raum_id && <option value="warten">Wartezimmer</option>}
    {ziele.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.typ}{r.plaetze > 1 && `, ${freiePlaetze(d, r)} von ${r.plaetze} Plätzen frei`})</option>)}</select>;
}

export const Grund = ({ x, tue }) => <form key={x.anliegen} onSubmit={(ev) => { ev.preventDefault(); tue('nfz/anliegen', { patientId: x.id, anliegen: ev.target.elements.anliegen.value }); }}>
  <input name="anliegen" className="breit" placeholder="Grund des Besuchs" aria-label="Grund des Besuchs" defaultValue={x.anliegen} required /><button>Grund speichern</button></form>;
