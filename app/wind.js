'use client';
import { VERALTET_NACH, GEFAHRENSTUFEN, bereich, himmelsrichtung, richtungGilt, windstufe } from '../lib/wind.js';
import { useDaten } from './daten.js';
import { Icon } from './lucide.js';
import { ZONE } from './statistik.js';

export const uhrzeit = (t) => new Date(t).toLocaleTimeString('de-CH', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' });
/** Mit einer Stelle nach dem Komma: 69.9 km/h ist noch Stufe 1 und soll nicht als 70 erscheinen. */
export const kmh = (x) => (x == null ? '–' : x.toFixed(1));

/** Windwerte samt Gefahrenstufe. Ohne frischen Messwert ist die Stufe 0: unbekannt, nicht ungefaehrlich. */
export function useWind() {
  const [d, , meldung] = useDaten('ez/wind', 30_000);
  const frisch = Boolean(d?.aktuell) && !meldung && new Date(d.jetzt) - new Date(d.aktuell.zeit) <= VERALTET_NACH;
  return { d, meldung, frisch, stufe: frisch ? windstufe(d.aktuell.boe, d.grenzen) : 0 };
}

export const Stufennummer = ({ nr }) => <span className={`stufennummer stufe-${nr}`}>{nr || '?'}</span>;

/** Pfeil in die Richtung, in die der Wind weht. */
export const Windpfeil = ({ grad }) => <span className="windpfeil" style={{ rotate: `${(grad + 180) % 360}deg` }}><Icon name="arrow-up" /></span>;
export const Richtung = ({ w }) => (richtungGilt(w) ? <>aus {himmelsrichtung(w.richtung)} <Windpfeil grad={w.richtung} /></> : null);

/** Knopf in der Kopfzeile: oeffnet das Dashboard, die Farbe zeigt die Gefahrenstufe. */
export function Windknopf() {
  const { d, frisch, stufe } = useWind();
  const text = !d ? 'Wind' : stufe ? `Wind: Stufe ${stufe}, ${GEFAHRENSTUFEN[stufe - 1]}, Böen ${kmh(d.aktuell.boe)} km/h` : `Wind: ${frisch ? 'kein Wert für die Böen' : 'keine aktuellen Messwerte'}`;
  return <button className={`windknopf stufe-${stufe}`} title={text} aria-label={text} onClick={() => window.open('/wind', 'els-wind', 'width=1200,height=900')}><Icon name="wind" /></button>;
}

/** Kachel auf dem Wallboard, gefaerbt nach Gefahrenstufe. */
export function Windkachel() {
  const { d, frisch, stufe } = useWind(), w = d?.aktuell;
  return <section className={`windkachel stufe-${stufe}`}>
    <h2>Wind{d && ` ${d.station.name}`}</h2>
    {frisch ? <><p className="windwert">Böen <b>{kmh(w.boe)}</b> km/h</p>
      <p><b>{stufe ? `Stufe ${stufe}: ${GEFAHRENSTUFEN[stufe - 1]}` : 'Kein Wert für die Böen'}</b></p>
      <p>Mittel {kmh(w.mittel)} km/h <Richtung w={w} /> · {uhrzeit(w.zeit)}</p></>
      : <p>{!d ? 'Lade …' : w ? <><b>Keine aktuellen Messwerte.</b> Letzter Wert {new Date(w.zeit).toLocaleString('de-CH', { timeZone: ZONE, day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}: Böen {kmh(w.boe)} km/h</> : <b>Noch keine Messwerte.</b>}</p>}
  </section>;
}

/** Die fünf Gefahrenstufen. */
export const Stufenliste = ({ grenzen, aktuell }) => <ol className="stufenliste">{GEFAHRENSTUFEN.map((name, i) => <li key={name} className={aktuell === i + 1 ? 'aktuell' : ''} aria-current={aktuell === i + 1 || undefined}>
  <Stufennummer nr={i + 1} /> <span><b>{name}</b><small>{bereich(i + 1, grenzen)}</small></span>{aktuell === i + 1 && <b>aktuell</b>}</li>)}</ol>;

/** Boen als Saeulen in der Farbe ihrer Stufe, der Mittelwind als Querstrich. `hoch`: oberer Wert der Prognose als Fuehler darueber. */
export function Windsaeulen({ titel, werte, grenzen, beschriftet = () => true }) {
  const max = Math.max(grenzen[0], ...werte.map((w) => Math.max(w.boe ?? 0, w.mittel ?? 0, w.hoch ?? 0)));
  const schritt = [10, 20, 50].find((s) => max / s <= 5) ?? 100, oben = Math.ceil((max * 1.05) / schritt) * schritt, h = (x) => `${(x / oben) * 100}%`;
  const satz = (w) => `${uhrzeit(w.zeit)}: Böen ${kmh(w.boe)}${w.hoch != null ? `, höchstens etwa ${kmh(w.hoch)}` : ''}, Mittel ${kmh(w.mittel)} km/h${richtungGilt(w) ? ` aus ${himmelsrichtung(w.richtung)}` : ''}${w.boe == null ? '' : `, Stufe ${windstufe(w.boe, grenzen)}`}`;
  return <figure className="saeulen windsaeulen" role="img" aria-label={`${titel}: ${werte.map(satz).join('; ')}`}>
    <div className="plot">
      {Array.from({ length: oben / schritt + 1 }, (_, i) => i * schritt).map((t) => <div key={t} className="linie" style={{ bottom: h(t) }}><span>{t}</span></div>)}
      {grenzen.map((g, i) => g < oben && <div key={g} className={`grenze stufe-${i + 2}`} style={{ bottom: h(g) }}><span>ab Stufe {i + 2}</span></div>)}
      <div className="stangen">{werte.map((w) => <div key={w.zeit} className="band" data-tipp={satz(w)}>
        {w.hoch > w.boe && <i className="fuehler" style={{ bottom: h(w.boe), height: h(w.hoch - w.boe) }} />}
        <div className={`saeule stufe-${windstufe(w.boe, grenzen)}`} style={{ height: h(w.boe ?? 0) }} />
        {w.mittel != null && <i className="mittel" style={{ bottom: h(w.mittel) }} />}</div>)}</div>
    </div>
    <div className="achse">{werte.map((w) => <span key={w.zeit}>{beschriftet(w) && uhrzeit(w.zeit)}</span>)}</div>
    <div className="achse richtungen">{werte.map((w) => <span key={w.zeit}>{richtungGilt(w) && <><Windpfeil grad={w.richtung} /><br />{himmelsrichtung(w.richtung)}</>}</span>)}</div>
  </figure>;
}
