'use client';
import { useState } from 'react';
import { PROTOKOLLART } from '../lib/konstanten.js';
import { api, felder, uhr, useDaten } from './daten.js';
import { Icon } from './lucide.js';

const SICHTUNG = { rot: 'Rot', offen: 'Noch keine Sichtung', gelb: 'Gelb', gruen: 'Grün' }; // Reihenfolge im Wartezimmer
const patientId = (id) => `P-${String(id).padStart(4, '0')}`;
const dauer = (von, bis) => {
  const min = Math.max(0, Math.floor((new Date(bis) - new Date(von)) / 60_000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
};

export default function NFZ() {
  const [d, tue, meldung] = useDaten('nfz/uebersicht');
  const [akte, setAkte] = useState(null);
  const [anmeldung, setAnmeldung] = useState(null);
  const [hinweis, setHinweis] = useState('');
  const [scan, setScan] = useState(null); // gelesenes Armband, zu dem noch etwas zu klaeren ist
  const [nummer, setNummer] = useState(0); // leert das Armbandfeld und setzt den Cursor wieder hinein
  const [suche, setSuche] = useState('');
  if (!d) return <p>{meldung || 'Lade …'}</p>;

  const oeffnen = async (id, text = '') => { setHinweis(text); setAkte(await api(`nfz/akte/${id}`)); };
  // Status und Raum aus der laufenden Uebersicht: andere Arbeitsplaetze koennen sie inzwischen geaendert haben
  const p = akte && (d.patienten.find((x) => x.id === akte.patient.id) ?? akte.patient);
  const schreibe = async (aktion, body, id = p.id) => {
    const r = await tue(`nfz/${aktion}`, { ...body, patientId: id });
    if (r && akte?.patient.id === id) await oeffnen(id);
    return r;
  };
  const grund = (id) => d.entlassungsgruende.find((g) => g.id === id);
  const neuerScan = () => { setScan(null); setNummer((n) => n + 1); };
  const waehle = (a) => { setAnmeldung(a); neuerScan(); };
  const fertig = (id, text) => { waehle(null); return oeffnen(id, text); };
  /** Ein Schritt der Aufnahme. Bleibt etwas zu klaeren (frueherer Fall, unbekanntes Band), fragt das Formular nach. */
  const aufnehmen = async (body) => {
    const r = await tue('nfz/patientNeu', { ...body, anmeldungId: anmeldung?.id });
    if (!r) return;
    if (r.id) await fertig(r.id, r.vorhanden ? 'Diese Person ist schon aufgenommen, hier ist ihr Fall.' : '');
    else setScan({ uid: body.uid, ...r });
  };
  const weiterMit = async ({ fall, anliegen }) => {
    if (fall === 'neu') return aufnehmen({ uid: scan.uid, neuerFall: true, anliegen });
    if (await tue('nfz/wiederoeffnen', { patientId: fall, anliegen, anmeldungId: anmeldung?.id })) await fertig(Number(fall));
  };

  const reihe = Object.keys(SICHTUNG);
  const da = d.patienten.filter((x) => !x.geschlossen);
  const wartend = da.filter((x) => !x.raum_id).sort((a, b) => reihe.indexOf(a.sichtung) - reihe.indexOf(b.sichtung) || new Date(a.seit) - new Date(b.seit));
  const drin = (r) => da.filter((x) => x.raum_id === r.id);
  const freiePlaetze = (r) => (r.kategorie === 'frei' ? Math.max(0, r.plaetze - drin(r).length) : 0);
  const frei = d.raeume.filter((r) => freiePlaetze(r) > 0);
  const summe = (zahlen) => zahlen.reduce((a, b) => a + b, 0);
  const plaetze = summe(d.raeume.map((r) => r.plaetze)), plaetzeFrei = summe(d.raeume.map(freiePlaetze));
  const auslastung = plaetze ? ((plaetze - plaetzeFrei) * 100) / plaetze : 0;
  const ampel = !plaetze ? '' : !plaetzeFrei || auslastung >= d.auslastung.rot ? 'rot' : auslastung >= d.auslastung.gelb ? 'gelb' : 'gruen';
  const s = suche.trim().toLowerCase();
  const entlassen = d.patienten.filter((x) => x.geschlossen && `${patientId(x.id)} ${x.name} ${x.hof ?? ''} ${x.anlass} ${x.anliegen}`.toLowerCase().includes(s));

  const ortswahl = (x) => { const ziele = frei.filter((r) => r.id !== x.raum_id); return <select aria-label={`${x.name} verlegen`} value="" onChange={(ev) => schreibe('verlegen', { raumId: ev.target.value === 'warten' ? null : ev.target.value }, x.id)}>
    <option value="" disabled>{x.raum_id ? 'Verlegen …' : ziele.length ? 'Raum zuordnen …' : 'Kein Raum frei'}</option>
    {x.raum_id && <option value="warten">Wartezimmer</option>}
    {ziele.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.typ}{r.plaetze > 1 && `, ${freiePlaetze(r)} von ${r.plaetze} Plätzen frei`})</option>)}</select>; };
  const patient = (x) => <div key={x.id} className={`patient ${x.sichtung} ${x.id === p?.id ? 'wahl' : ''}`}>
    <button className="patientname" onClick={() => oeffnen(x.id)}><span className="sichtung" title={`Sichtung: ${SICHTUNG[x.sichtung]}`}>{x.sichtung === 'offen' ? '?' : SICHTUNG[x.sichtung]}</span>
      <span><b>{x.name}</b> <small>{patientId(x.id)}</small><br />{besuch(x) || 'Ohne Angabe'}</span></button>
    <span className="zeit" title={`Seit ${uhr(x.seit)}`}><Icon name="timer" /> {dauer(x.seit, d.jetzt)}</span>
    {ortswahl(x)}
  </div>;

  return (<>
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    <main className={`nfz ${akte ? 'mit-akte' : ''}`}>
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
          {!scan ? <form key={nummer} className="aufnahme" onSubmit={(ev) => aufnehmen(felder(ev))}>
            <input name="uid" placeholder="Armband an Leser halten" aria-label="Armband" autoComplete="off" autoFocus required />
            <button className="haupt">Weiter</button>
            <button type="button" onClick={() => setScan({ ohneBand: true })}>Ohne Armband …</button>
          </form>
          : scan.auswahl ? <form className="aufnahme" onSubmit={(ev) => weiterMit(felder(ev))}>
            <p><b>{scan.name}</b> war schon hier. Womit geht es weiter?</p>
            {scan.auswahl.map((f) => <div key={f.id} className="fallwahl"><label><input type="radio" name="fall" value={f.id} required />
              <span><b>{f.anlass || 'Ohne Angabe'}</b> <small>{patientId(f.id)}</small>
                <small>{[`vom ${uhr(f.eroeffnet)}`, f.zuletzt !== f.anlass && `zuletzt ${f.zuletzt}`, grund(f.entlassungsgrund_id)?.name].filter(Boolean).join(' · ')}</small></span></label>
              <button type="button" onClick={() => oeffnen(f.id)}>Lesen</button></div>)}
            <div className="fallwahl"><label><input type="radio" name="fall" value="neu" /><b>Neuer Fall</b></label></div>
            <input name="anliegen" placeholder="Grund des Besuchs, z.B. Verbandswechsel" aria-label="Grund des Besuchs" defaultValue={anmeldung?.stichwort} required />
            <button className="haupt">Aufnehmen</button><button type="button" onClick={neuerScan}>Abbrechen</button>
          </form>
          : <form className="aufnahme" onSubmit={(ev) => aufnehmen({ ...felder(ev), uid: scan.uid, ohneBand: scan.ohneBand })}>
            <p>{scan.unbekannt ? 'Dieses Armband steht nicht in der Personenliste. Bitte den Namen erfassen.' : 'Nur wenn kein Armband da ist. Es lässt sich im Fall später nachtragen.'}</p>
            <input name="name" placeholder={scan.unbekannt ? 'Name' : 'Name, leer = Unbekannt'} aria-label="Name" required={scan.unbekannt} autoFocus />
            <input name="anliegen" placeholder="Grund des Besuchs" aria-label="Grund des Besuchs" defaultValue={anmeldung?.stichwort} />
            <button className="haupt">Aufnehmen</button><button type="button" onClick={neuerScan}>Abbrechen</button>
          </form>}
        </section>
        <section><h2>Entlassen ({d.patienten.length - da.length})</h2>
          <input className="suche" type="search" value={suche} onChange={(ev) => setSuche(ev.target.value)} placeholder="Name, Hof oder Nummer suchen" aria-label="Entlassene suchen" />
          {entlassen.slice(0, 20).map((x) => <button key={x.id} className={`karte entlassen ${x.id === p?.id ? 'wahl' : ''}`} onClick={() => oeffnen(x.id)}>
            <b>{x.name}</b> <small>{patientId(x.id)}</small><br />{[besuch(x), grund(x.entlassungsgrund_id)?.name, uhr(x.geschlossen)].filter(Boolean).join(' · ')}</button>)}
          {entlassen.length > 20 && <small>20 von {entlassen.length}, Suche eingrenzen</small>}
        </section>
      </div>

      <div>
        <section className="kennzahlen">
          <span title="Von der EZ angemeldet, noch nicht eingetroffen"><Icon name="ambulance" /> <b>{d.angemeldet.length}</b> unterwegs</span>
          <span><Icon name="armchair" /> <b>{wartend.length}</b> wartend</span>
          <span><Icon name="stethoscope" /> <b>{da.length - wartend.length}</b> in Behandlung</span>
          <span className={`auslastung ${ampel}`}><Icon name="door-open" /> <b>{plaetzeFrei}</b> von {plaetze} Plätzen frei{plaetze > 0 && ` · ${Math.floor(auslastung)} % ausgelastet`}</span></section>
        <section><h2>Wartezimmer ({wartend.length})</h2>
          {wartend.length ? wartend.map(patient) : <p>Niemand wartet.</p>}</section>
        <section><h2>Behandlungsplätze</h2>
          {!d.raeume.length && <p>Noch keine Räume. Die Administration legt sie unter «Räume» an.</p>}
          <div className="raeume">{d.raeume.map((r) => {
            const leute = drin(r);
            const geht = { frei: leute.length < r.plaetze, belegt: leute.length > 0, gesperrt: !leute.length };
            return <div key={r.id} className="raum" style={{ borderColor: r.farbe }}>
              <div className="raumkopf"><Icon name={r.icon} /><span><b>{r.name}</b><small>{r.typ}{r.plaetze > 1 && ` · ${leute.length} von ${r.plaetze} Plätzen belegt`}</small></span>
                <select aria-label={`Status ${r.name}`} style={{ '--farbe': r.farbe }} value={r.status_id} onChange={(ev) => tue('nfz/raumstatus', { raumId: r.id, statusId: ev.target.value })}>
                  {d.raumstatus.map((x) => <option key={x.id} value={x.id} disabled={!geht[x.kategorie]}>{x.name}</option>)}</select></div>
              {leute.map(patient)}
            </div>;
          })}</div></section>
      </div>

      {/* key: angefangener Text darf nicht in die Akte des naechsten Patienten rutschen */}
      {akte && <section key={p.id} className="akte">
        <div className="einsatzkopf"><h2>{p.name} <small>{patientId(p.id)}</small></h2><button onClick={() => setAkte(null)}>Schliessen</button></div>
        <p>{[p.geburtsdatum && `geb. ${new Date(p.geburtsdatum).toLocaleDateString('de-CH')}`, p.hof, besuch(p)].filter(Boolean).join(' · ')}</p>
        {hinweis && <div className="hinweis" role="status">{hinweis}</div>}
        {p.geschlossen ? <>
          <p>Entlassen am {uhr(p.geschlossen)}: <b>{grund(p.entlassungsgrund_id)?.name ?? 'Grund nicht erfasst'}</b></p>
          <details key={p.entlassungsgrund_id}><summary>Entlassungsgrund korrigieren</summary>
            <form onSubmit={(ev) => schreibe('grundKorrigieren', felder(ev))}>
              <Gruende d={d} ohne={p.entlassungsgrund_id} />
              <input name="begruendung" className="breit" placeholder="Weshalb korrigiert? z.B. falsch angetippt" aria-label="Begründung der Korrektur" required />
              <button className="haupt">Korrigieren</button></form></details>
          <form key={`${p.id}-${anmeldung?.id}`} onSubmit={async (ev) => { if (await schreibe('wiederoeffnen', { ...felder(ev), anmeldungId: anmeldung?.id })) waehle(null); }}>
            <input name="anliegen" className="breit" placeholder="Grund des neuen Besuchs, z.B. Verbandswechsel" aria-label="Grund des neuen Besuchs" defaultValue={anmeldung?.stichwort} required />
            <button className="haupt">Fall weiterführen</button></form>
          {anmeldung && <small>Übernimmt die Anmeldung «{anmeldung.stichwort}» der EZ.</small>}
        </> : <>
          <form key={p.anliegen} onSubmit={(ev) => schreibe('anliegen', felder(ev))}>
            <input name="anliegen" className="breit" placeholder="Grund des Besuchs" aria-label="Grund des Besuchs" defaultValue={p.anliegen} autoFocus={!p.anliegen} required /><button>Grund speichern</button></form>
          {!p.uid && <form onSubmit={(ev) => schreibe('armband', felder(ev))}>
            <input name="uid" className="breit" placeholder="Armband nachtragen: an Leser halten" aria-label="Armband nachtragen" autoComplete="off" required /><button>Zuordnen</button></form>}
          <div className="zeile"><b>{d.raeume.find((r) => r.id === p.raum_id)?.name ?? 'Wartezimmer'}</b> {ortswahl(p)}</div>
          <div className="zeile">Sichtung: {['gruen', 'gelb', 'rot'].map((x) => <button key={x} className={`stufe ${x}`} aria-pressed={p.sichtung === x} onClick={() => schreibe('sichtung', { sichtung: x })}>{SICHTUNG[x]}</button>)}</div>
          <form onSubmit={async (ev) => { const form = ev.target; if (await schreibe('eintrag', felder(ev))) form.elements.text.value = ''; }}>
            <select name="art" aria-label="Art des Eintrags">{Object.entries(PROTOKOLLART).filter(([k]) => !['einschaetzung', 'uebergabe', 'system'].includes(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <textarea name="text" rows="3" aria-label="Eintrag" required /><button className="haupt">Eintragen</button></form>
          <details><summary>Entlassen …</summary>
            <form onSubmit={async (ev) => { if (await schreibe('entlassen', felder(ev)) && !scan) neuerScan(); }}>
              <Gruende d={d} />
              <input name="text" className="breit" placeholder="Bemerkung, z.B. Kontrolle morgen (freiwillig)" aria-label="Bemerkung zur Entlassung" />
              <button className="haupt">Entlassen und Fall schliessen</button></form></details>
        </>}
        <h2>Behandlungsprotokoll</h2>
        {akte.protokoll.map((l) => <div key={l.id} className={`log ${l.art === 'system' ? 'auto' : ''} ${l.art === 'einschaetzung' ? 'einschaetzung' : ''}`}>
          <time>{uhr(l.zeit)}</time>{l.art !== 'system' && <b>{PROTOKOLLART[l.art]}: </b>}<span className="text">{l.text}</span> <small>({l.autor})</small></div>)}
      </section>}
    </main>
  </>);
}

/** Anlass des Falls und Grund des jetzigen Besuchs, falls verschieden. */
const besuch = (x) => [...new Set([x.anlass, x.anliegen])].filter(Boolean).join(' → ');

/** Kacheln statt Liste: am Tablet gut zu treffen. Entlassen wird erst mit dem Knopf darunter, nicht schon beim Antippen. */
const Gruende = ({ d, ohne }) => <div className="gruende" role="radiogroup" aria-label="Entlassungsgrund">
  {d.entlassungsgruende.filter((g) => g.aktiv && g.id !== ohne).map((g) => <label key={g.id}>
    <input type="radio" name="grundId" value={g.id} required /><Icon name={g.icon} /><span>{g.name}</span></label>)}</div>;
