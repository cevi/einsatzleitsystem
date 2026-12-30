'use client';
import { liesBand } from '../lib/band.js';
import { uhr } from './daten.js';
import { Icon } from './lucide.js';

// Gemeinsam fuer Aufnahme, Behandlung und Foto-Seite
export const patientId = (id) => `P-${String(id).padStart(4, '0')}`;
export const dauer = (von, bis) => {
  const min = Math.max(0, Math.floor((new Date(bis) - new Date(von)) / 60_000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
};
/** Anlass des Falls und Grund des jetzigen Besuchs, falls verschieden. */
export const besuch = (x) => [...new Set([x.anlass, x.anliegen])].filter(Boolean).join(' → ');
export const person = (p) => [p.geburtsdatum && `geb. ${new Date(p.geburtsdatum).toLocaleDateString('de-CH')}`, p.hof].filter(Boolean).join(' · ');

export const anwesend = (d) => d.patienten.filter((x) => !x.geschlossen);
const rang = (x) => x.sichtung ?? 1.5; // ohne Sichtung gleich nach der dringendsten Stufe: es koennte eine sein
export const wartende = (d) => anwesend(d).filter((x) => !x.raum_id).sort((a, b) => rang(a) - rang(b) || new Date(a.seit) - new Date(b.seit));
export const drin = (d, r) => anwesend(d).filter((x) => x.raum_id === r.id);
export const freiePlaetze = (d, r) => (r.kategorie === 'frei' ? Math.max(0, r.plaetze - drin(d, r).length) : 0);

/** Fall zu einem gelesenen Armband: der laufende, sonst der letzte. */
export function fallZu(d, band) {
  const { uid } = liesBand(band);
  const faelle = uid ? d.patienten.filter((x) => x.uid === uid) : [];
  return faelle.find((x) => !x.geschlossen) ?? faelle.sort((a, b) => b.id - a.id)[0];
}

const stufeVon = (x, d) => d.sichtungsstufen.find((s) => s.id === x.sichtung);
/** Die Farbe ist frei waehlbar, die Schrift darauf muss lesbar bleiben. */
const toene = (farbe) => {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(farbe.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return { background: farbe, color: 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#1c1e21' : '#fff' };
};
const zeiten = (s) => `Arztkontakt ${s.wartezeit ? `innert ${s.wartezeit} min` : 'sofort'}${s.reevaluation ? `, Reevaluation alle ${s.reevaluation} min` : ''}`;

export function Sichtungszeichen({ x, d }) {
  const s = stufeVon(x, d);
  return s ? <span className="sichtung" style={toene(s.farbe)} title={`Sichtung ${s.id} ${s.name}: ${zeiten(s)}`}>{s.id} {s.name}</span>
    : <span className="sichtung" title="Noch keine Sichtung">?</span>;
}

/** Zaehlt hoch. Wer mit Sichtung im Wartezimmer sitzt, hat eine maximale Wartezeit: bald erreicht gelb, danach rot. */
export function Wartezeit({ x, d }) {
  const s = !x.raum_id && stufeVon(x, d), bisher = (new Date(d.jetzt) - new Date(x.seit)) / 60_000;
  const lage = !s ? '' : bisher >= s.wartezeit ? 'ueber' : bisher >= (s.wartezeit * d.wartezeitWarnung) / 100 ? 'bald' : '';
  return <span className={`zeit ${lage}`} title={[`Seit ${uhr(x.seit)}`, s && zeiten(s), { ueber: 'Maximale Wartezeit erreicht', bald: 'Maximale Wartezeit bald erreicht' }[lage]].filter(Boolean).join('. ')}>
    <Icon name={lage === 'ueber' ? 'triangle-alert' : 'timer'} /> {s ? `${Math.max(0, Math.floor(bisher))} / ${s.wartezeit} min` : dauer(x.seit, d.jetzt)}</span>;
}

export function Sichtung({ x, d, tue }) {
  const jetzt = stufeVon(x, d);
  return <div className="sichtungswahl"><div className="zeile">Sichtung: {d.sichtungsstufen.map((s) =>
    <button key={s.id} type="button" className="stufe" data-stufe={s.id} style={s === jetzt ? { ...toene(s.farbe), borderColor: s.farbe } : { borderColor: s.farbe }} aria-pressed={s === jetzt}
      title={[zeiten(s), s.beschreibung].filter(Boolean).join('. ')} onClick={() => tue('nfz/sichtung', { patientId: x.id, sichtung: s.id })}>{s.id} {s.name}</button>)}</div>
    {jetzt && <small>{zeiten(jetzt)}</small>}
    <details><summary>Stufen im Überblick</summary><dl className="stufen">{d.sichtungsstufen.map((s) => <div key={s.id}><dt><span className="sichtung" style={toene(s.farbe)}>{s.id} {s.name}</span></dt>
      <dd>{s.beschreibung}<small>{zeiten(s)}</small></dd></div>)}</dl></details></div>;
}

export function Ortswahl({ x, d, tue }) {
  const ziele = d.raeume.filter((r) => r.id !== x.raum_id && freiePlaetze(d, r) > 0);
  return <select aria-label={`${x.name} verlegen`} value="" onChange={(ev) => tue('nfz/verlegen', { patientId: x.id, raumId: ev.target.value === 'warten' ? null : ev.target.value })}>
    <option value="" disabled>{x.raum_id ? 'Verlegen …' : ziele.length ? 'Raum zuordnen …' : 'Kein Raum frei'}</option>
    {x.raum_id && <option value="warten">Wartezimmer</option>}
    {ziele.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.typ}{r.plaetze > 1 && `, ${freiePlaetze(d, r)} von ${r.plaetze} Plätzen frei`})</option>)}</select>;
}

export const Grund = ({ x, tue }) => <form key={x.anliegen} onSubmit={(ev) => { ev.preventDefault(); tue('nfz/anliegen', { patientId: x.id, anliegen: ev.target.elements.anliegen.value }); }}>
  <input name="anliegen" className="breit" placeholder="Grund des Besuchs" aria-label="Grund des Besuchs" defaultValue={x.anliegen} required /><button>Grund speichern</button></form>;
