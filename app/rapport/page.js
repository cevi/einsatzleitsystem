'use client';
import { useEffect, useState } from 'react';
import { PRIOS, einsatzId } from '../../lib/konstanten.js';
import { uhr, useDaten } from '../daten.js';
import { Kopf } from '../kopf.js';
import { Icon } from '../lucide.js';
import { Balken, Saeulen, ZONE, datum, dauer, seit, stundenwerte } from '../statistik.js';
import { Zugang } from '../zugang.js';

const verschiebe = (tag, um) => new Date(Date.parse(`${tag}T12:00:00Z`) + um * 86_400_000).toISOString().slice(0, 10);

export default function Seite() {
  return <Zugang titel="Tagesrapport" hilfe="ez/rapport" rollen={['ez', 'leitung']}><Rapport /></Zugang>;
}

function Rapport() {
  const [tag, setTag] = useState(''); // leer = heute
  useEffect(() => { setTag(new URLSearchParams(location.search).get('tag') ?? ''); }, []);
  const [d, , meldung] = useDaten(`ez/statistik${tag ? `?tag=${tag}` : ''}`, 15_000);
  const gehe = (t) => { const ziel = t && d && t < d.heute ? t : ''; setTag(ziel); history.replaceState(null, '', ziel ? `?tag=${ziel}` : location.pathname); };
  const heute = d?.tag === d?.heute;
  return <div className="rapport">
    <Kopf titel="Tagesrapport" hilfe="ez/rapport">{d && <>
      <button onClick={() => gehe(verschiebe(d.tag, -1))} aria-label="Vorheriger Tag" title="Vorheriger Tag">‹</button>
      <input type="date" aria-label="Tag" value={d.tag} max={d.heute} onChange={(ev) => ev.target.value && gehe(ev.target.value)} />
      <button disabled={heute} onClick={() => gehe(verschiebe(d.tag, 1))} aria-label="Nächster Tag" title="Nächster Tag">›</button>
      <button disabled={heute} onClick={() => gehe('')}>Heute</button>
      <button className="haupt" onClick={() => print()}><Icon name="printer" /> Drucken / PDF</button></>}</Kopf>
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    {d && <Blatt d={d} heute={heute} />}
  </div>;
}

function Blatt({ d, heute }) {
  const z = d.zahlen, n = d.notfallzentrum;
  const kennzahlen = [
    ['Einsätze', z.eroeffnet, `${heute ? 'gestern um diese Zeit' : 'Vortag'} ${z.vortag}`],
    ['Abgeschlossen', z.abgeschlossen, 'an diesem Tag'],
    ['Noch offen', z.offen, heute ? 'jetzt' : 'am Ende des Tages'],
    ['Notrufe aus der App', d.notrufe.eingegangen, 'eingegangen'],
    ['Bis zur Disposition', dauer(z.bis_disposition), 'Median ab Eröffnung'],
    ['Einsatzdauer', dauer(z.dauer), 'Median, abgeschlossene'],
    ['Notfallzentrum', n.patienten, n.patienten === 1 ? 'Patient aufgenommen' : 'Patienten aufgenommen']];
  return <main className="blatt">
    <div className="titel"><h2>{datum(d.tag)}</h2>
      <p>{heute ? `Laufender Tag, Stand ${new Date(d.jetzt).toLocaleTimeString('de-CH', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' })} Uhr` : '00:00 bis 24:00 Uhr'}</p></div>
    <div className="kacheln">{kennzahlen.map(([name, wert, zusatz]) => <section key={name} className="kennzahl"><h2>{name}</h2><b className="zahl">{wert}</b><p>{zusatz}</p></section>)}</div>
    <div className="paar">
      <section><h2>Einsätze nach Stunde</h2><Saeulen titel="Einsätze nach Stunde" werte={stundenwerte(d.stunden)} /></section>
      <section><h2>Einsätze der letzten 14 Tage</h2><Saeulen titel="Einsätze der letzten 14 Tage"
        werte={d.verlauf.map((v) => ({ wert: v.anzahl, kurz: String(Number(v.tag.slice(8))), lang: datum(v.tag, { weekday: 'short', day: 'numeric', month: 'numeric' }), betont: v.tag === d.tag }))} /></section>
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
    <section className="liste"><h2>Einsätze ({d.einsaetze.length})</h2>
      {d.einsaetze.length ? <table><thead><tr><th>Nr.</th><th>Eröffnet</th><th>Stichwort</th><th>Art</th><th>Prio</th><th>Ort</th><th>Einheiten</th><th className="zahlspalte">Dauer</th><th>Abschluss</th></tr></thead>
        <tbody>{d.einsaetze.map((e) => <tr key={e.id}><td>{einsatzId(e.id)}</td><td>{uhr(e.eroeffnet).slice(0, -3)}</td><td>{e.stichwort}</td><td>{e.art}</td><td>{e.prio}</td><td>{e.ort}</td><td>{e.einheiten}</td>
          <td className="zahlspalte">{seit(e.eroeffnet, e.geschlossen ?? d.jetzt)}</td><td>{e.geschlossen ? e.abschluss : 'läuft noch'}</td></tr>)}</tbody></table> : <p>Keine Einsätze an diesem Tag.</p>}
      <small>Auch Einsätze vom Vortag, die in diesen Tag hinein liefen.</small></section>
  </main>;
}
