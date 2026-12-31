'use client';
import { useState } from 'react';
import { Armband } from './armband.js';
import { felder, uhr } from './daten.js';
import { Icon } from './lucide.js';
import { Personenfrage } from './personenfrage.js';
import { Grund, Ortswahl, Sichtung, Sichtungszeichen, Wartezeit, besuch, dauer, drin, patientId, person, wartende } from './nfz-teile.js';

/** Empfang: wer kommt, wer wartet, wer liegt wo. Medizinische Eintraege gehoeren auf die Seite «Behandlung». */
export default function Aufnahme({ d, tue, oeffnen, anmeldung, setAnmeldung }) {
  const [scan, setScan] = useState(null); // gelesenes Armband, zu dem noch etwas zu klaeren ist
  const [nummer, setNummer] = useState(0); // leert das Armbandfeld und setzt den Cursor wieder hinein
  const [zuletzt, setZuletzt] = useState(null); // eben aufgenommen: Sichtung und Raum gleich hier waehlbar
  const neuerScan = () => { setScan(null); setNummer((n) => n + 1); };
  const waehle = (a) => { setAnmeldung(a); setZuletzt(null); neuerScan(); };
  const fertig = (id, text) => { waehle(null); setZuletzt({ id, text }); };
  /** Ein Schritt der Aufnahme. Bleibt etwas zu klaeren (dieselbe Person? frueherer Fall, unbekanntes Band), fragt das Formular nach. */
  const aufnehmen = async (body) => {
    const r = await tue('nfz/patientNeu', { ...body, anmeldungId: anmeldung?.id });
    if (!r) return;
    if (r.id) fertig(r.id, r.vorhanden ? 'ist schon aufgenommen' : 'ist aufgenommen');
    else { setZuletzt(null); setScan({ uid: body.uid, dieselbe: body.dieselbe, andere: body.andere, bisher: scan?.pruefen?.name, ...r }); }
  };
  const weiterMit = async ({ fall, anliegen }) => {
    if (fall === 'neu') return aufnehmen({ uid: scan.uid, dieselbe: scan.dieselbe, neuerFall: true, anliegen });
    if (await tue('nfz/wiederoeffnen', { patientId: fall, anliegen, anmeldungId: anmeldung?.id })) fertig(Number(fall), 'ist aufgenommen, der frühere Fall läuft weiter');
  };
  const wartend = wartende(d), neu = zuletzt && d.patienten.find((x) => x.id === zuletzt.id && !x.geschlossen);

  const patient = (x) => <div key={x.id} className={`patient ${x.id === neu?.id ? 'wahl' : ''}`}>
    <button className="patientname" title="Behandlung öffnen" onClick={() => oeffnen(x.id)}><Sichtungszeichen x={x} d={d} />
      <span><b>{x.name}</b> <small>{patientId(x.id)}</small><br />{besuch(x) || 'Ohne Angabe'}</span></button>
    <Wartezeit x={x} d={d} /><Ortswahl x={x} d={d} tue={tue} />
  </div>;

  return <main className="nfz">
    <div>
      <section><h2>Unterwegs ({d.angemeldet.length})</h2>
        {!d.angemeldet.length && <p>Niemand angemeldet.</p>}
        {d.angemeldet.map((a) => <div key={a.id} className={`karte notruf ${a.id === anmeldung?.id ? 'wahl' : ''}`}><b>{a.stichwort}</b>
          <span className="zeit" title={`Angemeldet ${uhr(a.zeit)}`}> <Icon name="timer" /> {dauer(a.zeit, d.jetzt)}</span>
          {a.einschaetzung && <div className="einschaetzung"><small>Ersteinschätzung Sanität</small>{a.einschaetzung}</div>}
          <div className="zeile">{a.id === anmeldung?.id ? <button onClick={() => waehle(null)}>Auswahl aufheben</button>
            : <><button className="haupt" onClick={() => waehle(a)}>Eingetroffen</button>
              <button onClick={() => confirm(`«${a.stichwort}» kommt nicht ins Notfallzentrum?`) && tue('nfz/kommtNicht', { anmeldungId: a.id })}>Kommt nicht</button></>}</div></div>)}
      </section>
      <section><h2>Aufnahme{anmeldung ? `: ${anmeldung.stichwort}` : ''}</h2>
        {!scan ? <Armband key={nummer} className="aufnahme" label="Armband" autoFocus onBand={(uid) => aufnehmen({ uid })}>
          <button className="haupt">Weiter</button>
          <button type="button" onClick={() => { setZuletzt(null); setScan({ ohneBand: true }); }}>Ohne Armband …</button>
        </Armband>
        : scan.pruefen ? <Personenfrage frage={scan.pruefen} abbrechen={neuerScan}
          ja={() => aufnehmen({ uid: scan.uid, dieselbe: scan.pruefen.id })} nein={() => aufnehmen({ uid: scan.uid, andere: scan.pruefen.id })} />
        : scan.auswahl ? <form className="aufnahme" onSubmit={(ev) => weiterMit(felder(ev))}>
          <p><b>{scan.name}</b> war schon hier. Womit geht es weiter?</p>
          {scan.auswahl.map((f) => <div key={f.id} className="fallwahl"><label><input type="radio" name="fall" value={f.id} required />
            <span><b>{f.anlass || 'Ohne Angabe'}</b> <small>{patientId(f.id)}</small>
              <small>{[`vom ${uhr(f.eroeffnet)}`, f.zuletzt !== f.anlass && `zuletzt ${f.zuletzt}`, d.entlassungsgruende.find((g) => g.id === f.entlassungsgrund_id)?.name].filter(Boolean).join(' · ')}</small></span></label>
            <a href={`#behandlung/${f.id}`} target="_blank" rel="noreferrer" title="Öffnet den Fall in einem neuen Fenster">Lesen</a></div>)}
          <div className="fallwahl"><label><input type="radio" name="fall" value="neu" /><b>Neuer Fall</b></label></div>
          <input name="anliegen" placeholder="Grund des Besuchs, z.B. Verbandswechsel" aria-label="Grund des Besuchs" defaultValue={anmeldung?.stichwort} required />
          <button className="haupt">Aufnehmen</button><button type="button" onClick={neuerScan}>Abbrechen</button>
        </form>
        : <form className="aufnahme" onSubmit={(ev) => aufnehmen({ ...felder(ev), uid: scan.uid, andere: scan.andere, ohneBand: scan.ohneBand })}>
          <p>{scan.andere ? `Das Armband gehörte bisher ${scan.bisher}. Bitte den Namen der Person erfassen, die jetzt da ist.` : scan.unbekannt ? 'Dieses Armband steht nicht in der Personenliste. Bitte den Namen erfassen.' : 'Nur wenn kein Armband da ist. Es lässt sich im Fall später nachtragen.'}</p>
          <input name="name" placeholder={scan.unbekannt ? 'Name' : 'Name, leer = Unbekannt'} aria-label="Name" required={scan.unbekannt} autoFocus />
          <input name="anliegen" placeholder="Grund des Besuchs" aria-label="Grund des Besuchs" defaultValue={anmeldung?.stichwort} />
          <button className="haupt">Aufnehmen</button><button type="button" onClick={neuerScan}>Abbrechen</button>
        </form>}
        {neu && <div className="aufgenommen" role="status">
          <p><Icon name="circle-check-big" /> <b>{neu.name}</b> {zuletzt.text}. <small>{[patientId(neu.id), person(neu)].filter(Boolean).join(' · ')}</small></p>
          <Grund key={neu.anliegen} x={neu} tue={tue} />
          <Sichtung x={neu} d={d} tue={tue} />
          <div className="zeile"><b>{d.raeume.find((r) => r.id === neu.raum_id)?.name ?? 'Wartezimmer'}</b> <Ortswahl x={neu} d={d} tue={tue} /></div>
          <div className="zeile"><button onClick={() => oeffnen(neu.id)}>Behandlung öffnen</button><button onClick={() => setZuletzt(null)}>Fertig</button></div></div>}
      </section>
    </div>
    <div>
      <section><h2>Wartezimmer ({wartend.length})</h2>
        {wartend.length ? <div className="wartezimmer">{wartend.map(patient)}</div> : <p>Niemand wartet.</p>}</section>
      <section><h2>Behandlungsplätze</h2>
        {!d.raeume.length && <p>Noch keine Räume. Die Administration legt sie unter «Räume» an.</p>}
        <div className="raeume">{d.raeume.map((r) => {
          const leute = drin(d, r);
          const geht = { frei: leute.length < r.plaetze, belegt: leute.length > 0, gesperrt: !leute.length };
          return <div key={r.id} className="raum" style={{ borderColor: r.farbe }}>
            <div className="raumkopf"><Icon name={r.icon} /><span><b>{r.name}</b><small>{r.typ}{r.plaetze > 1 && ` · ${leute.length} von ${r.plaetze} Plätzen belegt`}</small></span>
              <select aria-label={`Status ${r.name}`} style={{ '--farbe': r.farbe }} value={r.status_id} onChange={(ev) => tue('nfz/raumstatus', { raumId: r.id, statusId: ev.target.value })}>
                {d.raumstatus.map((x) => <option key={x.id} value={x.id} disabled={!geht[x.kategorie]}>{x.name}</option>)}</select></div>
            {leute.map(patient)}
          </div>;
        })}</div></section>
    </div>
  </main>;
}
