'use client';
import { Icon } from './lucide.js';

export const ZONE = 'Europe/Zurich';
export const datum = (tag, form = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Date(`${tag}T12:00:00Z`).toLocaleDateString('de-CH', { timeZone: ZONE, ...form });
/** Sekunden als lesbare Dauer. */
export const dauer = (s) => {
  if (s == null) return '–';
  const min = Math.round(s / 60);
  return s < 60 ? '< 1 min' : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
};
export const seit = (von, bis) => dauer(Math.max(0, (new Date(bis) - new Date(von)) / 1000));

/** Farbe der freien Plaetze, Schwellwerte aus dem Admin-Bereich. */
export function ampel({ plaetze, frei, gelb, rot }) {
  if (!plaetze) return '';
  const prozent = ((plaetze - frei) * 100) / plaetze;
  return !frei || prozent >= rot ? 'rot' : prozent >= gelb ? 'gelb' : 'gruen';
}

/** Saeulen mit gemeinsamer Achse. Beschriftet ist nur das Maximum, den Rest liefern Achse, Tooltip und Tabelle. */
export function Saeulen({ titel, werte }) {
  const max = Math.max(...werte.map((w) => w.wert));
  const schritt = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => max / s <= 4) ?? 5000;
  const oben = Math.max(4, Math.ceil(max / schritt)) * schritt;
  const spitze = max > 0 ? werte.findIndex((w) => w.wert === max) : -1;
  return <figure className="saeulen" role="img" aria-label={`${titel}: ${werte.filter((w) => w.wert).map((w) => `${w.lang} ${w.wert}`).join(', ') || 'keine'}`}>
    <div className="plot">
      {Array.from({ length: oben / schritt + 1 }, (_, i) => i * schritt).map((t) => <div key={t} className="linie" style={{ bottom: `${(t / oben) * 100}%` }}><span>{t}</span></div>)}
      <div className="stangen">{werte.map((w, i) => <div key={w.lang} className={`band ${w.betont ? 'betont' : ''}`} data-tipp={`${w.lang}: ${w.wert}`}>
        {i === spitze && <span className="wert" style={{ bottom: `${(w.wert / oben) * 100}%` }}>{w.wert}</span>}
        <div className="saeule" style={{ height: `${(w.wert / oben) * 100}%` }} /></div>)}</div>
    </div>
    <div className="achse">{werte.map((w) => <span key={w.lang} className={w.betont ? 'betont' : ''}>{w.kurz}</span>)}</div>
  </figure>;
}
export const stundenwerte = (stunden) => stunden.map((wert, h) => ({ wert, kurz: h % 3 ? '' : String(h), lang: `${h} bis ${h + 1} Uhr` }));

/** Waagrechte Balken, fuer Namen beliebiger Laenge. */
export function Balken({ eintraege, leer = 'Keine Einsätze.' }) {
  if (!eintraege.length) return <p>{leer}</p>;
  const max = Math.max(...eintraege.map((x) => x.anzahl));
  return <div className="balken">{eintraege.map((x) => <div key={x.name}><span className="name">{x.icon && <Icon name={x.icon} farbe={x.farbe} />} {x.name}</span>
    <span className="spur"><i style={{ width: `${(x.anzahl / max) * 100}%` }} /></span><b>{x.anzahl}</b></div>)}</div>;
}
