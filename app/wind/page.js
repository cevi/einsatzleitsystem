'use client';
import { ERLAEUTERUNG, GEFAHRENSTUFEN, beaufort, himmelsrichtung, richtungGilt, windstufe } from '../../lib/wind.js';
import { Kopf } from '../kopf.js';
import { Stufenliste, Stufennummer, Windsaeulen, kmh, uhrzeit, useWind } from '../wind.js';
import { seit } from '../statistik.js';
import { Zugang } from '../zugang.js';

export default function Seite() {
  return <Zugang titel="Wind" hilfe="ez/wind" rollen={['ez', 'leitung']}><Wind /></Zugang>;
}

const umgerechnet = (x) => (x == null ? '' : `${(x / 3.6).toFixed(1)} m/s, ${(x / 1.852).toFixed(0)} Knoten`);

function Wind() {
  const { d, meldung, frisch, stufe } = useWind(), w = d?.aktuell;
  return <div className="windseite">
    <Kopf titel="Wind" hilfe="ez/wind" />
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    {d && <main className="blatt">
      {!frisch && <div className="hinweis" role="alert"><b>Keine aktuellen Messwerte.</b> {w ? `Der letzte ist ${seit(w.zeit, d.jetzt)} alt.` : d.geprueft || d.fehler ? 'Es sind noch keine eingetroffen.' : 'Sie werden gerade geladen.'} {d.fehler && `${d.fehler}. `}Den Wind vor Ort beurteilen und bei <a href="https://www.meteoschweiz.admin.ch" target="_blank" rel="noreferrer">MeteoSchweiz</a> nachsehen.</div>}
      <div className="windoben">
        <section className={`windjetzt stufe-${stufe}`}><h2>{frisch ? `${d.station.name}, gemessen um ${uhrzeit(w.zeit)}` : 'Gefahrenstufe unbekannt'}</h2>
          {frisch && <><p className="windstufe"><Stufennummer nr={stufe} /> {stufe ? GEFAHRENSTUFEN[stufe - 1] : 'Kein Wert für die Böen'}</p>
            <p className="windwert"><b>{kmh(w.boe)}</b> km/h Böen</p><p>{umgerechnet(w.boe)}</p>
            <p className="windwert klein"><b>{kmh(w.mittel)}</b> km/h Mittelwind</p><p>{umgerechnet(w.mittel)}{w.mittel != null && ` · ${beaufort(w.mittel)}`}</p></>}
          <p className="stark">Stärkste Böe der letzten Stunde: {d.hoechste ? <><b>{kmh(d.hoechste.boe)} km/h</b> um {uhrzeit(d.hoechste.zeit)}, Stufe {windstufe(d.hoechste.boe, d.grenzen)}</> : 'keine Messwerte'}</p></section>
        <section><h2>Windrichtung</h2><Kompass w={frisch ? w : null} /></section>
        <section><h2>Gefahrenstufen</h2><Stufenliste grenzen={d.grenzen} aktuell={stufe} />
          <small>Stufen und Farben von MeteoSchweiz, <a href={ERLAEUTERUNG} target="_blank" rel="noreferrer">was sie bedeuten</a>. Es zählen die Böen des letzten Messwerts. Er kann bis zu 20 Minuten alt sein: Eine Gewitterböe trifft das Lager unter Umständen, bevor sie hier erscheint.</small></section>
      </div>
      <section><h2>Verlauf der letzten drei Stunden</h2>
        {d.verlauf.length ? <Windsaeulen titel="Verlauf" werte={d.verlauf} grenzen={d.grenzen} beschriftet={(x) => new Date(x.zeit).getUTCMinutes() % 30 === 0} /> : <p>Keine Messwerte in dieser Zeit.</p>}
        <Legende /></section>
      <section><h2>Prognose für die nächsten zwölf Stunden</h2>
        {d.prognose.length ? <><Windsaeulen titel="Prognose" werte={d.prognose} grenzen={d.grenzen} /><Legende prognose /></> : <p>Keine Prognose vorhanden.</p>}
        <p><small>{d.lauf && `Gerechnet um ${uhrzeit(d.lauf)}, gültig für die Stunde bis zur angegebenen Zeit. `}{d.prognose_fehler && `Letzter Abruf misslungen: ${d.prognose_fehler}. `}Die Prognose kann im Tal deutlich danebenliegen. Entscheide auf die Messung und die offiziellen Unwetterwarnungen stützen.</small></p></section>
      <p className="quelle"><small>Quelle: MeteoSchweiz, Messstation {d.station.name} ({d.station.kanton}, {d.station.hoehe} m ü. M.).</small></p>
    </main>}
  </div>;
}

const Legende = ({ prognose }) => <p className="windlegende"><span><i className="muster boe" /> Böen, Farbe nach Gefahrenstufe</span> <span><i className="muster mittel" /> Mittelwind</span>
  {prognose && <span><i className="muster fuehler" /> Oberer Wert: stärkere Böen sind zu etwa 10 % möglich</span>}<span>Die Pfeile zeigen, wohin der Wind weht.</span></p>;

/** Norden ist oben. Die Nadel zeigt, wohin der Wind weht, die Schrift nennt wie ueblich, woher er kommt. */
function Kompass({ w }) {
  const gilt = w && richtungGilt(w), punkt = (grad, r) => [100 + r * Math.sin((grad * Math.PI) / 180), 100 - r * Math.cos((grad * Math.PI) / 180)];
  return <figure className="kompass"><svg viewBox="0 0 200 200" role="img" aria-label={gilt ? `Wind aus ${himmelsrichtung(w.richtung)}, ${w.richtung} Grad` : 'Keine Windrichtung'}>
    <circle cx="100" cy="100" r="96" className="rand" />
    {Array.from({ length: 36 }, (_, i) => i * 10).map((g) => { const [x1, y1] = punkt(g, 96), [x2, y2] = punkt(g, g % 90 ? 91 : 87); return <line key={g} {...{ x1, y1, x2, y2 }} />; })}
    {['N', 'O', 'S', 'W'].map((t, i) => { const [x, y] = punkt(i * 90, 77); return <text key={t} x={x} y={y + 5} textAnchor="middle">{t}</text>; })}
    {gilt && <g className="nadel" style={{ rotate: `${(w.richtung + 180) % 360}deg` }}><path d="M100 18 L89 46 L97 42 L97 158 L103 158 L103 42 L111 46 Z" /></g>}
    <circle cx="100" cy="100" r="34" className="mitte" />
    <text x="100" y={gilt ? 98 : 105} textAnchor="middle" className="gross">{gilt ? `${w.richtung}°` : '–'}</text>
    {gilt && <text x="100" y="115" textAnchor="middle">aus {himmelsrichtung(w.richtung)}</text>}</svg>
  </figure>;
}
