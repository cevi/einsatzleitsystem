'use client';
import { useEffect, useState } from 'react';
import { GABEN, liefNoch } from '../../lib/gaben.js';
import { PROTOKOLLART } from '../../lib/konstanten.js';
import { keineAllergien } from '../../lib/sampler.js';
import { uhrKurz } from '../../lib/zeit.js';
import { Anmeldung, useMe } from '../anmeldung.js';
import { Medikamente, Verlauf } from '../behandlung.js';
import { api, felder } from '../daten.js';
import { zeitraum } from '../gaben.js';
import { Kopf } from '../kopf.js';
import { Icon } from '../lucide.js';
import { patientId } from '../nfz-teile.js';
import { Samplerstand } from '../sampler.js';
import { Zeitpunkt } from '../zeitpunkt.js';

/** Fuer den professionellen Rettungsdienst: alles zum Fall auf Papier. Der Fall steht in der Adresse, z.B. /uebergabe#12. */
export default function Uebergabe() {
  const [me, laden] = useMe();
  const [id, setId] = useState(null);
  useEffect(() => {
    const lies = () => setId(Number(location.hash.slice(1)) || null);
    lies();
    addEventListener('hashchange', lies);
    return () => removeEventListener('hashchange', lies);
  }, []);
  if (!me) return null;
  return !me.rolle ? <><Kopf titel="Übergabeprotokoll" hilfe="nfz/uebergabe" /><Anmeldung me={me} laden={laden} rolle="nfz" /></>
    : me.rolle !== 'nfz' || !id ? <><Kopf titel="Übergabeprotokoll" hilfe="nfz/uebergabe" /><main className="blatt"><section><p>{id ? 'Übergabeprotokolle erstellt nur das Notfallzentrum.' : 'Bitte im Fall auf «Übergabeprotokoll …» klicken.'}</p></section></main></>
      : <Protokoll key={id} id={id} me={me} />;
}

const bilderBereit = () => Promise.all([...document.querySelectorAll('.bogen img')].map((b) => b.decode().catch(() => {})));

function Protokoll({ id, me }) {
  const [d, setD] = useState(null);
  const [fehler, setFehler] = useState('');
  const [angaben, setAngaben] = useState({ an: '', ziel: '', text: '' });
  const lade = async () => { const [uebersicht, akte] = await Promise.all([api('nfz/uebersicht'), api(`nfz/akte/${id}`)]); setD({ ...uebersicht, akte, stand: uebersicht.jetzt }); };
  useEffect(() => { lade().catch((e) => setFehler(e.message)); }, []);
  const drucke = async (ev) => {
    const f = felder(ev);
    try {
      await api('nfz/uebergabeprotokoll', { ...f, patientId: id }); // zuerst festhalten, dann mit dem neusten Stand drucken
      await lade();
      setFehler('');
      await new Promise((r) => setTimeout(r, 100));
      await bilderBereit();
      print();
    } catch (e) { setFehler(e.message); }
  };
  const feld = (name, platz, label) => <input name={name} className="breit" maxLength="300" placeholder={platz} aria-label={label} value={angaben[name]} onChange={(ev) => setAngaben({ ...angaben, [name]: ev.target.value })} />;
  return <div className="uebergabe">
    <Kopf titel="Übergabeprotokoll" hilfe="nfz/uebergabe" />
    {fehler && <div className="fehler" role="alert">{fehler}</div>}
    {!d ? !fehler && <p>Lade …</p> : <main className="blatt">
      <form className="angaben" onSubmit={drucke}>
        {feld('an', 'Rettungsdienst, Name der übernehmenden Person', 'Übergeben an')}{feld('ziel', 'z.B. Spital Visp', 'Zielspital')}{feld('text', 'Bemerkung zur Übergabe', 'Bemerkung zur Übergabe')}
        <Zeitpunkt label="Übergabe" />
        <button className="haupt"><Icon name="printer" /> Festhalten und drucken / PDF</button>
        <small>Alles freiwillig. Was leer bleibt, lässt sich auf dem Papier ergänzen.</small></form>
      <Bogen d={d} me={me} angaben={angaben} /></main>}</div>;
}

const alter = (geb, am) => { const g = new Date(geb), a = new Date(am); return a.getFullYear() - g.getFullYear() - (a < new Date(a.getFullYear(), g.getMonth(), g.getDate()) ? 1 : 0); };
const Zeile = ({ name, children }) => <div><dt>{name}</dt><dd>{children || '–'}</dd></div>;
const Linie = ({ name, wert }) => <div><dt>{name}</dt><dd className={wert ? '' : 'schreiblinie'}>{wert}</dd></div>;

function Bogen({ d, me, angaben }) {
  const { patient: p, protokoll, besuche } = d.akte;
  const stufe = d.sichtungsstufen.find((s) => s.id === p.sichtung), dateien = protokoll.filter((l) => l.bild_id && !l.entfernt);
  const fotos = dateien.filter((l) => l.art === 'foto'), dokumente = dateien.filter((l) => l.art === 'dokument');
  const keine = keineAllergien(p.allergien), geb = p.geburtsdatum && new Date(p.geburtsdatum).toLocaleDateString('de-CH');
  // Die Kopfzeile der Tabelle wiederholt der Browser auf jeder Seite: ein einzelnes Blatt bleibt zuordenbar
  return <table className="bogen"><thead><tr><td><b>{p.name}</b>{geb && ` · geb. ${geb}`} · {patientId(p.id)}<span>Notfallzentrum · Stand {new Date(d.stand).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', dateStyle: 'medium', timeStyle: 'short' })}</span></td></tr></thead>
    <tbody><tr><td>
      <section><h2>Personalien</h2><dl className="personalien">
        <Zeile name="Name">{p.name}</Zeile><Zeile name="Geburtsdatum">{geb && `${geb} (${alter(p.geburtsdatum, d.stand)} Jahre)`}</Zeile><Zeile name="Hof">{p.hof}</Zeile>
        <Zeile name="Fallnummer">{patientId(p.id)}</Zeile><Zeile name="Armband">{p.uid}</Zeile><Zeile name="Sichtung">{stufe && `${stufe.id} ${stufe.name}`}</Zeile>
        {p.geschlossen && <Zeile name="Entlassen">{uhrKurz(p.geschlossen)}, {d.entlassungsgruende.find((g) => g.id === p.entlassungsgrund_id)?.name}</Zeile>}</dl>
        <p className={`allergiezeile ${p.allergien && !keine ? 'ja' : ''}`}><b>Allergien:</b> {keine ? 'keine bekannt' : p.allergien ?? 'NICHT ERFRAGT'}</p></section>
      <section><h2>Grund des Besuchs</h2>{besuche.map((b) => <p key={b.id}>{uhrKurz(b.zeit)}: <b>{b.anliegen || 'ohne Angabe'}</b></p>)}</section>
      <section><h2>Übergabe</h2><dl className="personalien"><Linie name="Übergeben an" wert={angaben.an} /><Linie name="Zielspital" wert={angaben.ziel} /><Linie name="Bemerkung" wert={angaben.text} /></dl></section>
      <Samplerstand protokoll={protokoll} x={p} />
      {Object.entries(GABEN).map(([typ, { name, text }]) => d.akte[typ].length > 0 && <section key={typ} className="liste"><h2>{name}</h2><table><tbody>
        {d.akte[typ].map((g) => <tr key={g.id}><td>{liefNoch(g, p.geschlossen) ? <b>{text(g)}</b> : text(g)}</td><td>{zeitraum(g, p.geschlossen)}</td></tr>)}</tbody></table></section>)}
      <Medikamente protokoll={protokoll} />
      <Verlauf protokoll={protokoll} />
      <section className="liste"><h2>Behandlungsprotokoll</h2><table><thead><tr><th>Zeit</th><th>Eintrag</th><th className="ohne-umbruch">Erfasst von</th></tr></thead><tbody>
        {protokoll.map((l) => <tr key={l.id}><td className="ohne-umbruch">{uhrKurz(l.geschehen ?? l.zeit)}</td><td className="text">{l.art !== 'system' && <b>{PROTOKOLLART[l.art]}: </b>}{l.text}{l.entfernt && ' (entfernt)'}</td>
          <td className="ohne-umbruch">{l.autor}{l.geschehen && <small><br />nachgetragen {uhrKurz(l.zeit)}</small>}</td></tr>)}</tbody></table></section>
      {dokumente.length > 0 && <section><h2>Dokumente, separat ausdrucken</h2>{dokumente.map((l) => <p key={l.id}>{l.text} ({uhrKurz(l.geschehen ?? l.zeit)}) <a className="nur-bildschirm" href={`/api/nfz/bild/${l.bild_id}`} target="_blank" rel="noreferrer">PDF öffnen</a></p>)}</section>}
      {fotos.length > 0 && <section><h2>Fotos</h2><div className="fotobogen">{fotos.map((l) => <figure key={l.id}><img src={`/api/nfz/bild/${l.bild_id}`} alt={l.text} /><figcaption>{uhrKurz(l.geschehen ?? l.zeit)}: {l.text}</figcaption></figure>)}</div></section>}
      <section className="unterschriften"><div><h2>Übergeben durch</h2><dl><Linie name="Name" wert={me.name} /><Linie name="Zeit" /><Linie name="Unterschrift" /></dl></div>
        <div><h2>Übernommen durch</h2><dl><Linie name="Name" /><Linie name="Zeit" /><Linie name="Unterschrift" /></dl></div></section>
      <p><small>Vertraulich, enthält Gesundheitsdaten. Das Notfallzentrum hat nur erfasst, was hier steht. Leere Felder heissen «nicht erfasst», nicht «unauffällig».</small></p>
    </td></tr></tbody></table>;
}
