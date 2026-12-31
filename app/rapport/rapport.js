'use client';
import { useEffect, useState } from 'react';
import { PRIOS, einsatzId } from '../../lib/konstanten.js';
import { uhr, useDaten } from '../daten.js';
import { Kopf } from '../kopf.js';
import { Icon } from '../lucide.js';
import { Sichtungszeichen } from '../nfz-teile.js';
import { Balken, Saeulen, ZONE, datum, dauer, seit, stundenwerte } from '../statistik.js';
import { kmh } from '../wind.js';
import { Zugang } from '../zugang.js';
import { windstufe } from '../../lib/wind.js';

const verschiebe = (tag, um) => new Date(Date.parse(`${tag}T12:00:00Z`) + um * 86_400_000).toISOString().slice(0, 10);

export const Tagesrapport = () => <Zugang titel="Tagesrapport" hilfe="ez/rapport" rollen={['ez', 'leitung']}><Rapport /></Zugang>;
export const Gesamtstatistik = () => <Zugang titel="Gesamtstatistik" hilfe="ez/gesamtstatistik" rollen={['ez', 'leitung']}><Gesamt /></Zugang>;
const Drucken = () => <button className="haupt" onClick={() => print()}><Icon name="printer" /> Drucken / PDF</button>;
const stand = (jetzt) => new Date(jetzt).toLocaleTimeString('de-CH', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' });
/** Zahlen pro Tag. Bei vielen Tagen ist nur ein Teil beschriftet, sonst liefen die Daten ineinander. */
const tageswerte = (verlauf, betont) => { const jeder = Math.ceil(verlauf.length / 20);
  return verlauf.map((v, i) => ({ wert: v.anzahl, kurz: i % jeder ? '' : String(Number(v.tag.slice(8))), lang: datum(v.tag, { weekday: 'short', day: 'numeric', month: 'numeric' }), betont: v.tag === betont })); };

/** Alle Tage der Veranstaltung zusammen. Den Zeitraum legt die Administration fest. */
function Gesamt() {
  const [d, , meldung] = useDaten('ez/gesamtstatistik', 60_000);
  return <div className="rapport">
    <Kopf titel="Gesamtstatistik" hilfe="ez/gesamtstatistik"><button onClick={() => location.assign('/rapport')}>Tagesrapport</button>{d?.zahlen && <Drucken />}</Kopf>
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    {d && (d.zahlen ? <Blatt d={d} heute={d.heute <= d.letzter} gesamt />
      : <main className="blatt"><section>{d.erster ? <p>Die Veranstaltung beginnt am {datum(d.erster)}. Ab dann erscheinen hier die Zahlen.</p>
        : <p>Noch kein Zeitraum festgelegt. Die Administration trägt Beginn und Ende unter «Veranstaltung» ein.</p>}</section></main>)}
  </div>;
}


function Rapport() {
  const [tag, setTag] = useState(''); // leer = heute
  useEffect(() => { setTag(new URLSearchParams(location.search).get('tag') ?? ''); }, []);
  const [d, , meldung] = useDaten(`ez/rapport${tag ? `?tag=${tag}` : ''}`, 15_000);
  const gehe = (t) => { const ziel = t && d && t < d.heute ? t : ''; setTag(ziel); history.replaceState(null, '', ziel ? `?tag=${ziel}` : location.pathname); };
  const heute = d?.tag === d?.heute;
  return <div className="rapport">
    <Kopf titel="Tagesrapport" hilfe="ez/rapport">{d && <>
      <button onClick={() => gehe(verschiebe(d.tag, -1))} aria-label="Vorheriger Tag" title="Vorheriger Tag">‹</button>
      <input type="date" aria-label="Tag" value={d.tag} max={d.heute} onChange={(ev) => ev.target.value && gehe(ev.target.value)} />
      <button disabled={heute} onClick={() => gehe(verschiebe(d.tag, 1))} aria-label="Nächster Tag" title="Nächster Tag">›</button>
      <button disabled={heute} onClick={() => gehe('')}>Heute</button>
      <button onClick={() => location.assign('/rapport/gesamt')}>Gesamtstatistik</button> <Drucken /></>}</Kopf>
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    {d && <Blatt d={d} heute={heute} />}
  </div>;
}

/** `heute`: der Tag oder die Veranstaltung laeuft noch. */
function Blatt({ d, heute, gesamt }) {
  const z = d.zahlen, wann = gesamt ? 'insgesamt' : 'an diesem Tag', schluss = heute ? 'jetzt' : gesamt ? 'am Ende der Veranstaltung' : 'am Ende des Tages';
  const verlauf = gesamt ? 'pro Tag' : 'der letzten 14 Tage';
  const kennzahlen = [
    ['Einsätze', z.eroeffnet, gesamt ? `${(z.eroeffnet / d.bisher).toFixed(1)} pro Tag` : `${heute ? 'gestern um diese Zeit' : 'Vortag'} ${z.vortag}`],
    ['Abgeschlossen', z.abgeschlossen, wann],
    ['Noch offen', z.offen, schluss],
    ['Notrufe aus der App', d.notrufe.eingegangen, 'eingegangen'],
    ['Bis zur Disposition', dauer(z.bis_disposition), 'Median ab Eröffnung'],
    ['Einsatzdauer', dauer(z.dauer), 'Median, abgeschlossene'],
    ['Stärkste Böe', d.wind.boe ? `${kmh(d.wind.boe.boe)} km/h` : '–', d.wind.boe ? `Stufe ${windstufe(d.wind.boe.boe, d.wind.grenzen)}, ${gesamt ? 'am' : 'um'} ${new Date(d.wind.boe.zeit).toLocaleString('de-CH', { timeZone: ZONE, ...(gesamt && { day: 'numeric', month: 'numeric' }), hour: '2-digit', minute: '2-digit' })}, ${d.wind.station}` : `keine Messwerte, ${d.wind.station}`]];
  return <main className="blatt">
    <div className="titel"><h2>{gesamt ? `${datum(d.erster, { day: 'numeric', month: 'long', year: 'numeric' })} bis ${datum(d.letzter, { day: 'numeric', month: 'long', year: 'numeric' })}` : datum(d.tag)}</h2>
      <p>{gesamt ? (heute ? `Tag ${d.bisher} von ${d.tage}, Stand ${stand(d.jetzt)} Uhr` : `Ganze Veranstaltung, ${d.tage} ${d.tage === 1 ? 'Tag' : 'Tage'}`) : heute ? `Laufender Tag, Stand ${stand(d.jetzt)} Uhr` : '00:00 bis 24:00 Uhr'}</p></div>

    <h2 className="teil">Einsatzzentrale</h2>
    <Kacheln werte={kennzahlen} />
    <div className="paar">
      <section><h2>Einsätze nach Stunde</h2><Saeulen titel="Einsätze nach Stunde" werte={stundenwerte(d.stunden)} /></section>
      <section><h2>Einsätze {verlauf}</h2><Saeulen titel={`Einsätze ${verlauf}`} werte={tageswerte(d.verlauf, d.tag)} /></section>
    </div>
    <div className="paar drei">
      <section><h2>Nach Einheitstyp</h2><Balken eintraege={d.typen.map((t) => ({ name: t.name, icon: t.icon, anzahl: t.einsaetze }))} leer="Keine Einheitstypen." />
        <small>Ein Einsatz mit mehreren Typen zählt bei jedem.</small></section>
      <section><h2>Nach Art</h2><Balken eintraege={d.arten} /></section>
      <section><h2>Nach Priorität</h2><Balken eintraege={d.prios.map((p) => ({ name: PRIOS[p.prio], anzahl: p.anzahl }))} /></section>
      <section><h2>Häufigste Stichwörter</h2><Balken eintraege={d.stichwoerter} /></section>
      <section><h2>Abschluss</h2><Balken eintraege={d.abschluesse} leer="Noch nichts abgeschlossen." /></section>
      <section><h2>Einheiten</h2>{d.einheiten.length ? <table><thead><tr><th>Einheit</th><th className="zahlspalte">Einsätze</th><th className="zahlspalte">Einsatzzeit</th></tr></thead>
        <tbody>{d.einheiten.map((u, i) => <tr key={i}><td>{u.name}</td><td className="zahlspalte">{u.einsaetze}</td><td className="zahlspalte">{dauer(u.sekunden)}</td></tr>)}</tbody></table> : <p>Keine Einheit im Einsatz.</p>}</section>
    </div>
    {!gesamt && <section className="liste"><h2>Einsätze ({d.einsaetze.length})</h2>
      {d.einsaetze.length ? <table><thead><tr><th>Nr.</th><th>Eröffnet</th><th>Stichwort</th><th>Art</th><th>Prio</th><th>Ort</th><th>Einheiten</th><th className="zahlspalte">Dauer</th><th>Abschluss</th></tr></thead>
        <tbody>{d.einsaetze.map((e) => <tr key={e.id}><td>{einsatzId(e.id)}</td><td>{uhr(e.eroeffnet).slice(0, -3)}</td><td>{e.stichwort}</td><td>{e.art}</td><td>{e.prio}</td><td>{e.ort}</td><td>{e.einheiten}</td>
          <td className="zahlspalte">{seit(e.eroeffnet, e.geschlossen ?? d.jetzt)}</td><td>{e.geschlossen ? e.abschluss : 'läuft noch'}</td></tr>)}</tbody></table> : <p>Keine Einsätze an diesem Tag.</p>}
      <small>Auch Einsätze vom Vortag, die in diesen Tag hinein liefen.</small></section>}
    <Notfallzentrum n={d.nfz} {...{ wann, schluss, verlauf }} tag={d.tag} />
    {gesamt && <section className="liste eng"><h2>Tag für Tag</h2><table><thead><tr><th>Tag</th><th className="zahlspalte">Einsätze</th><th className="zahlspalte">Patienten</th></tr></thead>
      <tbody>{d.verlauf.slice(0, d.bisher).map((v, i) => <tr key={v.tag}><td>{datum(v.tag)}</td><td className="zahlspalte">{v.anzahl}</td><td className="zahlspalte">{d.nfz.verlauf[i].anzahl}</td></tr>)}</tbody></table>
      <small>Wer an mehreren Tagen kommt, zählt an jedem davon. Die Summe kann deshalb höher sein als die Zahl der Patienten.</small></section>}
  </main>;
}

const Kacheln = ({ werte }) => <div className="kacheln">{werte.map(([name, wert, zusatz]) => <section key={name} className="kennzahl"><h2>{name}</h2><b className="zahl">{wert}</b><p>{zusatz}</p></section>)}</div>;

/** Nur Anzahlen und Zeiten: Namen und Gründe eines Besuchs sieht allein das Notfallzentrum. */
function Notfallzentrum({ n, wann, schluss, verlauf, tag }) {
  return <div className="nfz-teil"><h2 className="teil">Notfallzentrum</h2>
    <Kacheln werte={[
      ['Patienten empfangen', n.patienten, n.besuche > n.patienten ? `bei ${n.besuche} Besuchen` : wann],
      ['Aus Einsätzen', n.aus_einsaetzen, n.aus_einsaetzen ? `aus ${n.einsaetze} ${n.einsaetze === 1 ? 'Einsatz' : 'Einsätzen'}, übrige zu Fuss` : n.patienten ? 'alle zu Fuss gekommen' : wann],
      ['Bis zur Sichtung', dauer(n.bis_sichtung), 'Median ab Aufnahme'],
      ['Wartezeit', dauer(n.wartezeit), 'Median bis zum Behandlungsplatz'],
      ['Längste Wartezeit', dauer(n.laengste), 'bis zum Behandlungsplatz'],
      ['Höchste Belegung', n.spitze?.anzahl ?? 0, n.spitze ? `Plätze gleichzeitig, ${tag ? 'um' : 'am'} ${new Date(n.spitze.zeit).toLocaleString('de-CH', { timeZone: ZONE, ...(!tag && { day: 'numeric', month: 'numeric' }), hour: '2-digit', minute: '2-digit' })}` : 'kein Platz belegt'],
      ['Aufenthaltsdauer', dauer(n.aufenthalt), 'Median, Entlassene'],
      ['Entlassen', n.entlassen, wann],
      ['Ohne Behandlung gegangen', n.ohne_behandlung, n.entlassen ? `von ${n.entlassen} Entlassenen` : wann],
      ['Noch da', n.noch_da, `${schluss}, ${n.ohne_platz} noch ohne Behandlung`]]} />
    <div className="paar gleich">
      <section><h2>Aufnahmen nach Stunde</h2><Saeulen titel="Aufnahmen nach Stunde" werte={stundenwerte(n.stunden)} /></section>
      <section><h2>Patienten {verlauf}</h2><Saeulen titel={`Patienten ${verlauf}`} werte={tageswerte(n.verlauf, tag)} /></section>
    </div>
    <div className="paar">
      <section><h2>Sichtung</h2><table><thead><tr><th>Stufe</th><th className="zahlspalte">Besuche</th><th className="zahlspalte">Wartezeit</th><th className="zahlspalte">Längste</th><th className="zahlspalte">Ziel</th><th className="zahlspalte">Im Ziel</th></tr></thead>
        <tbody>{n.stufen.map((s) => <tr key={s.id}><td>{s.id ? <Sichtungszeichen x={{ sichtung: s.id }} d={{ sichtungsstufen: n.stufen }} /> : 'Ohne Sichtung'}</td><td className="zahlspalte">{s.anzahl}</td>
          <td className="zahlspalte">{dauer(s.median)}</td><td className="zahlspalte">{dauer(s.laengste)}</td><td className="zahlspalte">{!s.id ? '–' : s.wartezeit ? `${s.wartezeit} min` : 'sofort'}</td>
          <td className="zahlspalte">{s.id && s.gemessen ? `${s.im_ziel} von ${s.gemessen}` : '–'}</td></tr>)}</tbody></table>
        <small>Stufe bei Beginn der Behandlung, Wartezeit im Median. Wer noch wartet, zählt beim Ziel erst, wenn es verpasst ist.</small></section>
      <section><h2>Entlassungen</h2><Balken eintraege={n.gruende} leer="Noch niemand entlassen." /></section>
    </div></div>;
}
