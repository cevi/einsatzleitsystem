'use client';
import { useEffect, useState } from 'react';
import { EINTRAGSARTEN, PROTOKOLLART } from '../lib/konstanten.js';
import { FotoErfassen } from './bildwahl.js';
import { api, felder, uhr } from './daten.js';
import { Icon } from './lucide.js';
import { Grund, Ortswahl, Sichtung, Sichtungszeichen, Wartezeit, besuch, drin, fallZu, patientId, person, wartende } from './nfz-teile.js';

export default function Behandlung({ d, tue, oeffnen, fallId, anmeldung, setAnmeldung }) {
  const [suche, setSuche] = useState('');
  const [band, setBand] = useState({ nummer: 0, unbekannt: false });
  const lies = (ev) => {
    const fall = fallZu(d, felder(ev).uid);
    setBand({ nummer: band.nummer + 1, unbekannt: !fall });
    if (fall) oeffnen(fall.id);
  };
  const s = suche.trim().toLowerCase();
  const alle = d.patienten.filter((x) => x.geschlossen);
  const entlassen = alle.filter((x) => `${patientId(x.id)} ${x.name} ${x.hof ?? ''} ${x.anlass} ${x.anliegen}`.toLowerCase().includes(s));
  const zeile = (x) => <button key={x.id} className={`patient listenzeile ${x.sichtung}`} aria-current={x.id === fallId || undefined} onClick={() => oeffnen(x.id)}>
    <Sichtungszeichen x={x} /><span><b>{x.name}</b><br />{besuch(x) || 'Ohne Angabe'}</span><Wartezeit x={x} d={d} /></button>;
  const gruppen = [...d.raeume.map((r) => [r.id, r.name, drin(d, r)]), ['warten', 'Wartezimmer', wartende(d)]].filter(([, , leute]) => leute.length);

  return <main className={`behandlung ${fallId ? 'mit-fall' : ''}`}>
    <aside>
      <section><h2>Patienten</h2>
        <form key={band.nummer} className="aufnahme" onSubmit={lies}>
          <input name="uid" placeholder="Armband an Leser halten" aria-label="Fall über Armband öffnen" autoComplete="off" autoFocus={!fallId} required /></form>
        {band.unbekannt && <p className="hinweis" role="alert">Zu diesem Armband gibt es keinen Fall. Bitte zuerst <a href="#aufnahme">aufnehmen</a>.</p>}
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
  const p = d.patienten.find((x) => x.id === id); // Status und Raum aus der laufenden Uebersicht
  // Neu laden, sobald jemand etwas eintraegt, z.B. ein Foto vom Smartphone
  const letzter = p?.letzter_eintrag;
  useEffect(() => {
    let gilt = true;
    api(`nfz/akte/${id}`).then((a) => { if (gilt) { setAkte(a); setFehler(''); } }).catch((e) => { if (gilt) setFehler(e.message); });
    return () => { gilt = false; };
  }, [id, letzter]);
  const schreibe = (aktion, body) => tue(`nfz/${aktion}`, { ...body, patientId: id });
  if (!p || !akte) return <section className="leer"><p>{fehler || (p ? 'Lade …' : 'Diesen Fall gibt es nicht.')}</p></section>;
  const grund = d.entlassungsgruende.find((g) => g.id === p.entlassungsgrund_id);

  return <div className="akte">
    <section className="aktenkopf">
      <div className="einsatzkopf"><h2>{!p.geschlossen && <span className={p.sichtung}><Sichtungszeichen x={p} /></span>} {p.name} <small>{patientId(p.id)}</small></h2><button onClick={() => oeffnen(null)}>Schliessen</button></div>
      <p>{[person(p), besuch(p)].filter(Boolean).join(' · ')}</p>
      {!p.geschlossen && <div className="aktenort"><Sichtung x={p} tue={tue} />
        <div className="zeile"><Icon name="door-open" /> <b>{d.raeume.find((r) => r.id === p.raum_id)?.name ?? 'Wartezimmer'}</b> <Ortswahl x={p} d={d} tue={tue} /></div></div>}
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
          {anmeldung && <small>Übernimmt die Anmeldung «{anmeldung.stichwort}» der EZ.</small>}
        </section> : <>
          <section><h2>Neuer Eintrag</h2><Eintrag d={d} schreibe={schreibe} /></section>
          <section><h2>Foto</h2><FotoErfassen speichern={(body) => schreibe('foto', body)} /></section>
          <section><h2>Besuch</h2>
            <Grund key={p.anliegen} x={p} tue={tue} />
            {!p.uid && <form onSubmit={(ev) => schreibe('armband', felder(ev))}>
              <input name="uid" className="breit" placeholder="Armband nachtragen: an Leser halten" aria-label="Armband nachtragen" autoComplete="off" required /><button>Zuordnen</button></form>}
            <details><summary>Entlassen …</summary>
              <form onSubmit={(ev) => schreibe('entlassen', felder(ev))}>
                <Gruende d={d} />
                <input name="text" className="breit" placeholder="Bemerkung, z.B. Kontrolle morgen (freiwillig)" aria-label="Bemerkung zur Entlassung" />
                <button className="haupt">Entlassen und Fall schliessen</button></form></details>
          </section></>}
      </div>
      <div>
        <Verlauf protokoll={akte.protokoll} />
        <section><h2>Behandlungsprotokoll</h2>
          {akte.protokoll.map((l) => <div key={l.id} className={`log ${l.art === 'system' ? 'auto' : ''} ${l.art === 'einschaetzung' ? 'einschaetzung' : ''}`}>
            <time>{uhr(l.zeit)}</time>{l.art !== 'system' && <b>{PROTOKOLLART[l.art]}: </b>}<span className="text">{l.text}</span> <small>({l.autor})</small>
            {l.bild_id && <Foto l={l} schreibe={schreibe} />}</div>)}
        </section>
      </div>
    </div>
  </div>;
}

function Eintrag({ d, schreibe }) {
  const [art, setArt] = useState(EINTRAGSARTEN[0]);
  const [runde, setRunde] = useState(0); // leert die Felder nach dem Speichern
  const eintragen = async (ev) => {
    const f = felder(ev);
    const werte = Object.fromEntries(d.vitalfelder.map((v) => [v.id, v.typ !== 'blutdruck' ? f[`v${v.id}`] : f[`v${v.id}`] || f[`v${v.id}b`] ? `${f[`v${v.id}`]}/${f[`v${v.id}b`]}` : '']));
    if (await schreibe('eintrag', art === 'vitalwerte' ? { art, werte } : { art, text: f.text })) setRunde(runde + 1);
  };
  return <form className="eintrag" onSubmit={eintragen}>
    <div className="arten" role="radiogroup" aria-label="Art des Eintrags">{EINTRAGSARTEN.map((k) => <label key={k}><input type="radio" name="art" checked={art === k} onChange={() => setArt(k)} />{PROTOKOLLART[k]}</label>)}</div>
    {art !== 'vitalwerte' ? <textarea key={`${art}-${runde}`} name="text" rows="4" aria-label="Eintrag" required />
      : <div key={`v-${runde}`} className="vitalfelder">{d.vitalfelder.map((v) => v.typ === 'text'
        ? <label key={v.id} className="ganz"><span>{v.name}</span><textarea name={`v${v.id}`} rows="2" /></label>
        : <div key={v.id} className="vitalfeld"><span>{v.name}</span><div>
          <input name={`v${v.id}`} inputMode="decimal" autoComplete="off" size="4" maxLength="6" aria-label={v.typ === 'blutdruck' ? `${v.name} systolisch` : v.name} />
          {v.typ === 'blutdruck' && <> / <input name={`v${v.id}b`} inputMode="decimal" autoComplete="off" size="4" maxLength="6" aria-label={`${v.name} diastolisch`} /></>} <small>{v.einheit}</small></div></div>)}</div>}
    <button className="haupt">Eintragen</button>{art === 'vitalwerte' && <small>Nur ausfüllen, was gemessen wurde.</small>}</form>;
}

/** Alle Messungen nebeneinander, neuste zuerst. Text steht nur im Protokoll. */
function Verlauf({ protokoll }) {
  const messungen = protokoll.filter((l) => l.werte?.some((w) => w.typ !== 'text')).reverse();
  if (!messungen.length) return null;
  const spalten = [...new Map(messungen.flatMap((l) => l.werte.filter((w) => w.typ !== 'text').map((w) => [`${w.name} ${w.einheit}`, w]))).entries()];
  return <section className="liste"><h2>Vitalwerte</h2><table><thead><tr><th>Zeit</th>{spalten.map(([k, w]) => <th key={k} className="zahlspalte">{w.name}<br />{w.einheit}</th>)}</tr></thead>
    <tbody>{messungen.map((l) => <tr key={l.id}><td>{uhr(l.zeit).slice(0, -3)}</td>{spalten.map(([k]) => <td key={k} className="zahlspalte">{l.werte.find((w) => `${w.name} ${w.einheit}` === k)?.wert ?? '–'}</td>)}</tr>)}</tbody></table></section>;
}

function Foto({ l, schreibe }) {
  if (l.entfernt) return <p><small>Foto entfernt am {uhr(l.entfernt)}</small></p>;
  const src = `/api/nfz/bild/${l.bild_id}`;
  return <div className="foto"><a href={src} target="_blank" rel="noreferrer" title="Gross anzeigen"><img src={src} alt={`Foto: ${l.text}`} /></a>
    <details><summary>Entfernen …</summary><form onSubmit={(ev) => schreibe('fotoEntfernen', { ...felder(ev), bildId: l.bild_id })}>
      <input name="begruendung" className="breit" placeholder="Weshalb? z.B. falscher Patient" aria-label="Begründung" required /><button className="gefahr">Endgültig entfernen</button></form></details></div>;
}

/** Kacheln statt Liste: am Tablet gut zu treffen. Entlassen wird erst mit dem Knopf darunter, nicht schon beim Antippen. */
const Gruende = ({ d, ohne }) => <div className="gruende" role="radiogroup" aria-label="Entlassungsgrund">
  {d.entlassungsgruende.filter((g) => g.aktiv && g.id !== ohne).map((g) => <label key={g.id}>
    <input type="radio" name="grundId" value={g.id} required /><Icon name={g.icon} /><span>{g.name}</span></label>)}</div>;
