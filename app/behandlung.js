'use client';
import { useEffect, useState } from 'react';
import { EINTRAGSARTEN, PROTOKOLLART } from '../lib/konstanten.js';
import { GABEN } from '../lib/gaben.js';
import { keineAllergien } from '../lib/sampler.js';
import { EINHEITEN, WEGE } from '../lib/medikament.js';
import { uhrKurz } from '../lib/zeit.js';
import { Link } from './adresse.js';
import { Mittel, Mittelsuche } from './arzneimittel.js';
import { Armband } from './armband.js';
import { FotoErfassen } from './bildwahl.js';
import { api, felder, uhr } from './daten.js';
import { GabeForm, Gabenliste } from './gaben.js';
import { Icon } from './lucide.js';
import { Grund, Ortswahl, Sichtung, Sichtungszeichen, Wartezeit, besuch, drin, fallZu, patientId, person, wartende } from './nfz-teile.js';
import { Personenfrage } from './personenfrage.js';
import { SamplerForm, SamplerKnopf, Samplerstand } from './sampler.js';
import { Zeitpunkt } from './zeitpunkt.js';

/** Wann etwas geschah, nicht wann es eingetragen wurde. */
const wann = (l) => l.geschehen ?? l.zeit;

export default function Behandlung({ d, tue, oeffnen, fallId, anmeldung, setAnmeldung }) {
  const [suche, setSuche] = useState('');
  const [band, setBand] = useState({ nummer: 0, unbekannt: false });
  const lies = (uid) => {
    const fall = fallZu(d, uid);
    setBand({ nummer: band.nummer + 1, unbekannt: !fall });
    if (fall) oeffnen(fall.id);
  };
  const s = suche.trim().toLowerCase();
  const alle = d.patienten.filter((x) => x.geschlossen);
  const entlassen = alle.filter((x) => `${patientId(x.id)} ${x.name} ${x.hof ?? ''} ${x.anlass} ${x.anliegen}`.toLowerCase().includes(s));
  const zeile = (x) => <button key={x.id} className="patient listenzeile" aria-current={x.id === fallId || undefined} onClick={() => oeffnen(x.id)}>
    <Sichtungszeichen x={x} d={d} /><span><b>{x.name}</b><br />{besuch(x) || 'Ohne Angabe'}</span><Wartezeit x={x} d={d} /></button>;
  const gruppen = [...d.raeume.map((r) => [r.id, r.name, drin(d, r)]), ['warten', 'Wartezimmer', wartende(d)]].filter(([, , leute]) => leute.length);

  return <main className={`behandlung ${fallId ? 'mit-fall' : ''}`}>
    <aside>
      <section><h2>Patienten</h2>
        <Armband key={band.nummer} className="aufnahme" label="Fall über Armband öffnen" autoFocus={!fallId || band.nummer > 0} onBand={lies} />
        {band.unbekannt && <p className="hinweis" role="alert">Zu diesem Armband gibt es keinen Fall. Bitte zuerst <Link zu="/notfallzentrum">aufnehmen</Link>.</p>}
        {!gruppen.length && <p>Niemand da.</p>}
        {gruppen.map(([id, name, leute]) => <div key={id} className="gruppe"><h3>{name}</h3>{leute.map(zeile)}</div>)}
      </section>
      <section><h2>Entlassen ({alle.length})</h2>
        <input className="suche" type="search" value={suche} onChange={(ev) => setSuche(ev.target.value)} placeholder="Name, Hof oder Nummer suchen" aria-label="Entlassene suchen" />
        {entlassen.slice(0, 10).map((x) => <button key={x.id} className="karte entlassen" aria-current={x.id === fallId || undefined} onClick={() => oeffnen(x.id)}>
          <b>{x.name}</b> <small>{patientId(x.id)}</small><br />{[besuch(x), d.entlassungsgruende.find((g) => g.id === x.entlassungsgrund_id)?.name, uhr(x.geschlossen)].filter(Boolean).join(' · ')}</button>)}
        {entlassen.length > 10 && <small>10 von {entlassen.length}, Suche eingrenzen</small>}
      </section>
    </aside>
    {/* key: angefangener Text darf nicht in die Akte des naechsten Patienten rutschen */}
    {fallId ? <Akte key={fallId} id={fallId} {...{ d, tue, oeffnen, anmeldung, setAnmeldung }} />
      : <section className="leer"><p>Patient links wählen oder das Armband auslesen.</p></section>}
  </main>;
}

function Akte({ id, d, tue, oeffnen, anmeldung, setAnmeldung }) {
  const [akte, setAkte] = useState(null);
  const [fehler, setFehler] = useState('');
  const [sampler, setSampler] = useState(false);
  const [frage, setFrage] = useState(null); // nachgetragenes Armband, zu dem es schon Faelle gibt
  const p = d.patienten.find((x) => x.id === id); // Status und Raum aus der laufenden Uebersicht
  // Neu laden, sobald jemand etwas eintraegt, z.B. ein Foto vom Smartphone
  const letzter = p?.letzter_eintrag;
  useEffect(() => {
    let gilt = true;
    api(`nfz/akte/${id}`).then((a) => { if (gilt) { setAkte(a); setFehler(''); } }).catch((e) => { if (gilt) setFehler(e.message); });
    return () => { gilt = false; };
  }, [id, letzter]);
  const schreibe = (aktion, body) => tue(`nfz/${aktion}`, { ...body, patientId: id });
  const nachtragen = async (body) => { const r = await schreibe('armband', body); if (r) setFrage(r.pruefen ? { uid: body.uid, ...r.pruefen } : null); };
  if (!p || !akte) return <section className="leer"><p>{fehler || (p ? 'Lade …' : 'Diesen Fall gibt es nicht.')}</p></section>;
  const grund = d.entlassungsgruende.find((g) => g.id === p.entlassungsgrund_id);

  return <div className="akte">
    <section className="aktenkopf">
      <div className="einsatzkopf"><h2>{!p.geschlossen && <Sichtungszeichen x={p} d={d} />} {p.name} <small>{patientId(p.id)}</small></h2>
        <div className="zeile"><button onClick={() => window.open(`/uebergabe/${id}`, '_blank')} title="Für den Rettungsdienst, zum Ausdrucken"><Icon name="printer" /> Übergabeprotokoll …</button><button onClick={() => oeffnen(null)}>Schliessen</button></div></div>
      <p>{[person(p), besuch(p)].filter(Boolean).join(' · ')}</p>
      <Allergien key={`${p.allergien}`} x={p} schreibe={schreibe} />
      {!p.geschlossen && <div className="aktenort"><Sichtung x={p} d={d} tue={tue} />
        <div className="zeile"><Icon name="door-open" /> <b>{d.raeume.find((r) => r.id === p.raum_id)?.name ?? 'Wartezimmer'}</b> <Ortswahl x={p} d={d} tue={tue} /></div>
        <SamplerKnopf protokoll={akte.protokoll} x={p} offen={sampler} setOffen={setSampler} /></div>}
      {!p.geschlossen && sampler && <SamplerForm protokoll={akte.protokoll} x={p} schreibe={schreibe} fertig={() => setSampler(false)} />}
    </section>
    <div className="aktenspalten">
      <div>
        {p.geschlossen ? <section><h2>Entlassen</h2>
          <p>Am {uhr(p.geschlossen)}: <b>{grund?.name ?? 'Grund nicht erfasst'}</b></p>
          <details key={p.entlassungsgrund_id}><summary>Entlassungsgrund korrigieren</summary>
            <form onSubmit={(ev) => schreibe('grundKorrigieren', felder(ev))}>
              <Gruende d={d} ohne={p.entlassungsgrund_id} />
              <input name="begruendung" className="breit" placeholder="Weshalb korrigiert? z.B. falsch angetippt" aria-label="Begründung der Korrektur" required />
              <button className="haupt">Korrigieren</button></form></details>
          <form key={anmeldung?.id} onSubmit={async (ev) => { if (await schreibe('wiederoeffnen', { ...felder(ev), anmeldungId: anmeldung?.id })) setAnmeldung(null); }}>
            <input name="anliegen" className="breit" placeholder="Grund des neuen Besuchs, z.B. Verbandswechsel" aria-label="Grund des neuen Besuchs" defaultValue={anmeldung?.stichwort} required />
            <button className="haupt">Fall weiterführen</button></form>
          <small>Nur für {p.name}. Trägt jetzt jemand anderes das Armband, die Person unter «Aufnahme und Räume» aufnehmen.</small>
          {anmeldung && <small>Übernimmt die Anmeldung «{anmeldung.stichwort}» der EZ.</small>}
        </section> : <>
          <section><h2>Neuer Eintrag</h2><Eintrag d={d} x={p} schreibe={schreibe} /></section>
          <section><h2>Fotos und Dokumente</h2><FotoErfassen speichern={(body) => schreibe('foto', body)} dokument={(body) => schreibe('dokument', body)} /></section>
          <section><h2>Besuch</h2>
            <Grund key={p.anliegen} x={p} tue={tue} />
            {!p.uid && frage && <Personenfrage frage={frage} ja={() => nachtragen({ uid: frage.uid, dieselbe: frage.id })} nein={() => nachtragen({ uid: frage.uid, andere: frage.id })} abbrechen={() => setFrage(null)} />}
            {!p.uid && !frage && <Armband breit label="Armband nachtragen" placeholder="Armband nachtragen: an Leser halten" onBand={(uid) => nachtragen({ uid })}><button>Zuordnen</button></Armband>}
            <details><summary>Entlassen …</summary>
              <form onSubmit={(ev) => schreibe('entlassen', felder(ev))}>
                <Gruende d={d} />
                <input name="text" className="breit" placeholder="Bemerkung, z.B. Kontrolle morgen (freiwillig)" aria-label="Bemerkung zur Entlassung" />
                <button className="haupt">Entlassen und Fall schliessen</button></form></details>
          </section></>}
      </div>
      <div>
        <Samplerstand protokoll={akte.protokoll} x={p} />
        {Object.keys(GABEN).map((typ) => <Gabenliste key={typ} typ={typ} gaben={akte[typ]} schreibe={schreibe} geschlossen={p.geschlossen} />)}
        <Medikamente protokoll={akte.protokoll} />
        <Verlauf protokoll={akte.protokoll} />
        <section><h2>Behandlungsprotokoll</h2>
          {akte.protokoll.map((l) => <div key={l.id} className={`log ${l.art === 'system' ? 'auto' : ''} ${l.art === 'einschaetzung' ? 'einschaetzung' : ''}`}>
            <time>{l.geschehen ? uhrKurz(l.geschehen) : uhr(l.zeit)}</time>{l.art !== 'system' && <b>{PROTOKOLLART[l.art]}: </b>}<span className="text">{l.text}</span> <small>({l.autor}{l.geschehen && `, nachgetragen ${uhrKurz(l.zeit)}`})</small>
            {l.bild_id && <Datei l={l} schreibe={schreibe} />}</div>)}
        </section>
      </div>
    </div>
  </div>;
}

/** Nicht gefragt und keine bekannt sind zweierlei. */
function Allergiezeichen({ x }) {
  return keineAllergien(x.allergien) ? <span className="allergie keine">Allergien: keine bekannt</span>
    : x.allergien ? <span className="allergie ja"><Icon name="triangle-alert" /> <b>Allergien:</b> {x.allergien}</span>
    : <span className="allergie offen"><Icon name="circle-question-mark" /> Allergien: noch nicht erfasst</span>;
}
function Allergien({ x, schreibe }) {
  if (x.geschlossen) return <p><Allergiezeichen x={x} /></p>;
  const keine = () => (!x.allergien || keineAllergien(x.allergien) || confirm(`«${x.allergien}» ersetzen durch «keine bekannt»?`)) && schreibe('allergien', { allergien: '' });
  return <div className="zeile"><Allergiezeichen x={x} />
    <details className="schlicht"><summary>{x.allergien == null ? 'Erfassen …' : 'Ändern …'}</summary><form onSubmit={(ev) => schreibe('allergien', felder(ev))}>
      <input name="allergien" className="breit" placeholder="z.B. Penicillin, Bienenstich" aria-label="Allergien" defaultValue={x.allergien ?? ''} maxLength="500" required />
      <button className="haupt">Speichern</button><button type="button" onClick={keine}>Keine bekannt</button></form></details></div>;
}

function Eintrag({ d, x, schreibe }) {
  const [art, setArt] = useState(EINTRAGSARTEN[0]);
  const [runde, setRunde] = useState(0); // leert die Felder nach dem Speichern
  const eintragen = async (ev) => {
    const f = felder(ev);
    const werte = Object.fromEntries(d.vitalfelder.map((v) => [v.id, v.typ !== 'blutdruck' ? f[`v${v.id}`] : f[`v${v.id}`] || f[`v${v.id}b`] ? `${f[`v${v.id}`]}/${f[`v${v.id}b`]}` : '']));
    if (await schreibe('eintrag', art === 'vitalwerte' ? { art, werte, zeitpunkt: f.zeitpunkt } : { art, text: f.text, zeitpunkt: f.zeitpunkt })) setRunde(runde + 1);
  };
  return <div className="eintrag">
    <div className="arten" role="radiogroup" aria-label="Art des Eintrags">{[...EINTRAGSARTEN, ...Object.keys(GABEN)].map((k) => <label key={k}><input type="radio" name="art" checked={art === k} onChange={() => setArt(k)} />{PROTOKOLLART[k]}</label>)}</div>
    {art === 'medikament' ? <Medikament x={x} schreibe={schreibe} /> : GABEN[art] ? <GabeForm key={art} typ={art} schreibe={schreibe} /> : <form onSubmit={eintragen}>{art !== 'vitalwerte' ? <textarea key={`${art}-${runde}`} name="text" rows="4" aria-label="Eintrag" required />
      : <div key={`v-${runde}`} className="vitalfelder">{d.vitalfelder.map((v) => v.typ === 'text'
        ? <label key={v.id} className="ganz"><span>{v.name}</span><textarea name={`v${v.id}`} rows="2" /></label>
        : <div key={v.id} className="vitalfeld"><span>{v.name}</span><div>
          <input name={`v${v.id}`} inputMode="decimal" autoComplete="off" size="4" maxLength="6" aria-label={v.typ === 'blutdruck' ? `${v.name} systolisch` : v.name} />
          {v.typ === 'blutdruck' && <> / <input name={`v${v.id}b`} inputMode="decimal" autoComplete="off" size="4" maxLength="6" aria-label={`${v.name} diastolisch`} /></>} <small>{v.einheit}</small></div></div>)}</div>}
    <Zeitpunkt key={`z-${runde}`} /><button className="haupt">Eintragen</button>{art === 'vitalwerte' && <small>Nur ausfüllen, was gemessen wurde.</small>}</form>}</div>;
}

/** Hilft beim Erfassen, beurteilt aber nichts: weder Dosis noch Wechselwirkungen noch Allergien. */
function Medikament({ x, schreibe }) {
  const [mittel, setMittel] = useState(null); // gewaehltes Medikament, «frei» = ohne Verzeichnis
  const [runde, setRunde] = useState(0);
  const eintragen = async (ev) => {
    if (await schreibe('eintrag', { art: 'medikament', ...felder(ev), ...(mittel !== 'frei' && (mittel.lager ? { lagerId: mittel.id } : { arzneimittelId: mittel.id })) })) { setMittel(null); setRunde(runde + 1); }
  };
  return <div className="medikament">
    <Allergiezeichen x={x} />
    <Zeitpunkt key={runde} label="Zeitpunkt der Abgabe" form="medikamentform" />
    {!mittel ? <><Mittelsuche waehle={setMittel} autoFocus /><button type="button" onClick={() => setMittel('frei')}>Als freien Text erfassen …</button></>
      : <form id="medikamentform" onSubmit={eintragen}>
        {mittel === 'frei' ? <textarea name="text" rows="3" placeholder="Name, Stärke, Menge und Verabreichung" aria-label="Medikament als Text" autoFocus required /> : <>
          <div className="gewaehlt"><Mittel m={mittel} />{!/\d/.test(`${mittel.name}${mittel.staerke ?? ''}`) && <p className="hinweis">Die Stärke steht nicht im Namen. Bitte auf der Packung prüfen und bei Bedarf unter «Bemerkung» festhalten.</p>}</div>
          <label className="feldchen"><span>Menge</span><input name="menge" inputMode="decimal" autoComplete="off" size="5" maxLength="9" autoFocus required /></label>
          <label className="feldchen"><span>Einheit</span><select name="einheit" defaultValue="" required><option value="" disabled>wählen …</option>{EINHEITEN.map(([k, mehr]) => <option key={k} value={k}>{mehr}</option>)}</select></label>
          <label className="feldchen"><span>Verabreichung</span><select name="weg" defaultValue="" required><option value="" disabled>wählen …</option>{WEGE.map((w) => <option key={w}>{w}</option>)}</select></label>
          <label className="feldchen ganz"><span>Bemerkung (freiwillig)</span><input name="text" autoComplete="off" /></label></>}
        <button className="haupt">Eintragen</button><button type="button" onClick={() => setMittel(null)}>Andere Wahl</button></form>}
  </div>;
}

/** Was schon gegeben wurde, neuste zuerst, damit nichts versehentlich doppelt gegeben wird. */
export function Medikamente({ protokoll }) {
  const gaben = protokoll.filter((l) => l.art === 'medikament').reverse();
  if (!gaben.length) return null;
  return <section className="liste"><h2>Medikamente</h2><table><thead><tr><th>Zeit</th><th>Medikament</th><th>Menge</th><th>Verabreichung</th></tr></thead>
    <tbody>{gaben.map((l) => <tr key={l.id}><td className="ohne-umbruch">{uhrKurz(wann(l))}</td>{l.medikament
      ? <><td>{l.medikament.name}<small className="wirkstoff">{l.medikament.wirkstoff}</small></td><td>{l.medikament.gabe}</td><td>{l.medikament.weg}</td></> : <td colSpan="3">{l.text}</td>}</tr>)}</tbody></table></section>;
}

/** Alle Messungen nebeneinander, neuste zuerst. Text steht nur im Protokoll. */
export function Verlauf({ protokoll }) {
  const messungen = protokoll.filter((l) => l.werte?.some((w) => w.typ !== 'text')).reverse();
  if (!messungen.length) return null;
  const spalten = [...new Map(messungen.flatMap((l) => l.werte.filter((w) => w.typ !== 'text').map((w) => [`${w.name} ${w.einheit}`, w]))).entries()];
  return <section className="liste"><h2>Vitalwerte</h2><table><thead><tr><th>Zeit</th>{spalten.map(([k, w]) => <th key={k} className="zahlspalte">{w.name}<br />{w.einheit}</th>)}</tr></thead>
    <tbody>{messungen.map((l) => <tr key={l.id}><td>{uhrKurz(wann(l))}</td>{spalten.map(([k]) => <td key={k} className="zahlspalte">{l.werte.find((w) => `${w.name} ${w.einheit}` === k)?.wert ?? '–'}</td>)}</tr>)}</tbody></table></section>;
}

function Datei({ l, schreibe }) {
  if (l.entfernt) return <p><small>{PROTOKOLLART[l.art]} entfernt am {uhr(l.entfernt)}</small></p>;
  const src = `/api/nfz/bild/${l.bild_id}`;
  return <div className="foto">{l.art === 'dokument' ? <a href={src} target="_blank" rel="noreferrer"><Icon name="file-text" /> PDF öffnen</a>
    : <a href={src} target="_blank" rel="noreferrer" title="Gross anzeigen"><img src={src} alt={`Foto: ${l.text}`} /></a>}
    <details><summary>Entfernen …</summary><form onSubmit={(ev) => schreibe('fotoEntfernen', { ...felder(ev), bildId: l.bild_id })}>
      <input name="begruendung" className="breit" placeholder="Weshalb? z.B. falscher Patient" aria-label="Begründung" required /><button className="gefahr">Endgültig entfernen</button></form></details></div>;
}

/** Kacheln statt Liste: am Tablet gut zu treffen. Entlassen wird erst mit dem Knopf darunter, nicht schon beim Antippen. */
const Gruende = ({ d, ohne }) => <div className="gruende" role="radiogroup" aria-label="Entlassungsgrund">
  {d.entlassungsgruende.filter((g) => g.aktiv && g.id !== ohne).map((g) => <label key={g.id}>
    <input type="radio" name="grundId" value={g.id} required /><Icon name={g.icon} /><span>{g.name}</span></label>)}</div>;
