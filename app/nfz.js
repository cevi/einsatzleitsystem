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
  const aufnehmen = async (ev) => {
    const form = ev.target;
    const r = await tue('nfz/patientNeu', { ...felder(ev), anmeldungId: anmeldung?.id });
    if (!r) return;
    form.reset();
    if (r.vorhanden !== 'geschlossen') setAnmeldung(null);
    oeffnen(r.id, r.vorhanden === 'geschlossen' ? 'Zu diesem Armband gibt es schon eine Akte. Für den neuen Besuch wieder öffnen.'
      : r.vorhanden ? 'Diese Person ist schon aufgenommen, hier ist ihre Akte.' : '');
  };

  const reihe = Object.keys(SICHTUNG);
  const da = d.patienten.filter((x) => !x.geschlossen);
  const wartend = da.filter((x) => !x.raum_id).sort((a, b) => reihe.indexOf(a.sichtung) - reihe.indexOf(b.sichtung) || new Date(a.seit) - new Date(b.seit));
  const drin = (r) => da.filter((x) => x.raum_id === r.id);
  const freiePlaetze = (r) => (r.kategorie === 'frei' ? Math.max(0, r.plaetze - drin(r).length) : 0);
  const frei = d.raeume.filter((r) => freiePlaetze(r) > 0);
  const summe = (zahlen) => zahlen.reduce((a, b) => a + b, 0);
  const s = suche.trim().toLowerCase();
  const entlassen = d.patienten.filter((x) => x.geschlossen && `${patientId(x.id)} ${x.name} ${x.hof ?? ''} ${x.anliegen}`.toLowerCase().includes(s));

  const ortswahl = (x) => { const ziele = frei.filter((r) => r.id !== x.raum_id); return <select aria-label={`${x.name} verlegen`} value="" onChange={(ev) => schreibe('verlegen', { raumId: ev.target.value === 'warten' ? null : ev.target.value }, x.id)}>
    <option value="" disabled>{x.raum_id ? 'Verlegen …' : ziele.length ? 'Raum zuordnen …' : 'Kein Raum frei'}</option>
    {x.raum_id && <option value="warten">Wartezimmer</option>}
    {ziele.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.typ}{r.plaetze > 1 && `, ${freiePlaetze(r)} von ${r.plaetze} Plätzen frei`})</option>)}</select>; };
  const patient = (x) => <div key={x.id} className={`patient ${x.sichtung} ${x.id === p?.id ? 'wahl' : ''}`}>
    <button className="patientname" onClick={() => oeffnen(x.id)}><span className="sichtung" title={`Sichtung: ${SICHTUNG[x.sichtung]}`}>{x.sichtung === 'offen' ? '?' : SICHTUNG[x.sichtung]}</span>
      <span><b>{x.name}</b> <small>{patientId(x.id)}</small><br />{x.anliegen || 'Ohne Angabe'}</span></button>
    <span className="zeit" title={`Seit ${uhr(x.seit)}`}><Icon name="timer" /> {dauer(x.seit, d.jetzt)}</span>
    {ortswahl(x)}
  </div>;

  return (<>
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    <main className={`nfz ${akte ? 'mit-akte' : ''}`}>
      <div>
        <section><h2>Von der EZ angemeldet ({d.angemeldet.length})</h2>
          {d.angemeldet.map((a) => <div key={a.id} className={`karte notruf ${a.id === anmeldung?.id ? 'wahl' : ''}`}><b>{a.stichwort}</b> · {uhr(a.zeit)}
            {a.einschaetzung && <div className="einschaetzung"><small>Ersteinschätzung Sanität</small>{a.einschaetzung}</div>}
            <div className="zeile">{a.id === anmeldung?.id ? <button onClick={() => setAnmeldung(null)}>Auswahl aufheben</button>
              : <button className="haupt" onClick={() => setAnmeldung(a)}>Aufnehmen</button>}</div></div>)}
        </section>
        <section><h2>Aufnahme{anmeldung ? `: ${anmeldung.stichwort}` : ' zu Fuss'}</h2>
          <form key={anmeldung?.id} className="aufnahme" onSubmit={aufnehmen}>
            <input name="uid" placeholder="Armband an Leser halten (UID)" aria-label="Armband" autoFocus />
            <input name="name" placeholder="Name, falls ohne Band" aria-label="Name" />
            <input name="anliegen" placeholder="Grund, z.B. Verbandswechsel" aria-label="Grund" defaultValue={anmeldung?.stichwort} />
            <button className="haupt">Patient erfassen</button>
          </form>
          <small>Schon einmal hier gewesen und ohne Band? Unter «Entlassen» suchen und die Akte wieder öffnen.</small>
        </section>
        <section><h2>Entlassen ({d.patienten.length - da.length})</h2>
          <input className="suche" type="search" value={suche} onChange={(ev) => setSuche(ev.target.value)} placeholder="Name, Hof oder Nummer suchen" aria-label="Entlassene suchen" />
          {entlassen.slice(0, 20).map((x) => <button key={x.id} className={`karte entlassen ${x.id === p?.id ? 'wahl' : ''}`} onClick={() => oeffnen(x.id)}>
            <b>{x.name}</b> <small>{patientId(x.id)}</small><br />{[x.anliegen, uhr(x.geschlossen)].filter(Boolean).join(' · ')}</button>)}
          {entlassen.length > 20 && <small>20 von {entlassen.length}, Suche eingrenzen</small>}
        </section>
      </div>

      <div>
        <section className="kennzahlen">
          <span><Icon name="armchair" /> <b>{wartend.length}</b> wartend</span>
          <span><Icon name="stethoscope" /> <b>{da.length - wartend.length}</b> in Behandlung</span>
          <span><Icon name="door-open" /> <b>{summe(d.raeume.map(freiePlaetze))}</b> von {summe(d.raeume.map((r) => r.plaetze))} Plätzen frei</span></section>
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
        <p>{[p.geburtsdatum && `geb. ${new Date(p.geburtsdatum).toLocaleDateString('de-CH')}`, p.hof, p.anliegen].filter(Boolean).join(' · ')}</p>
        {hinweis && <div className="hinweis" role="status">{hinweis}</div>}
        {p.geschlossen ? <>
          <p>Entlassen am {uhr(p.geschlossen)}.</p>
          <form key={`${p.id}-${anmeldung?.id}`} onSubmit={async (ev) => { if (await schreibe('wiederoeffnen', { ...felder(ev), anmeldungId: anmeldung?.id })) setAnmeldung(null); }}>
            <input name="anliegen" className="breit" placeholder="Grund des neuen Besuchs, z.B. Verbandswechsel" aria-label="Grund des neuen Besuchs" defaultValue={anmeldung?.stichwort} required />
            <button className="haupt">Akte wieder öffnen</button></form>
          {anmeldung && <small>Übernimmt die Anmeldung «{anmeldung.stichwort}» der EZ.</small>}
        </> : <>
          <div className="zeile"><b>{d.raeume.find((r) => r.id === p.raum_id)?.name ?? 'Wartezimmer'}</b> {ortswahl(p)}</div>
          <div className="zeile">Sichtung: {['gruen', 'gelb', 'rot'].map((x) => <button key={x} className={`stufe ${x}`} aria-pressed={p.sichtung === x} onClick={() => schreibe('sichtung', { sichtung: x })}>{SICHTUNG[x]}</button>)}</div>
          <form onSubmit={async (ev) => { const form = ev.target; if (await schreibe('eintrag', felder(ev))) form.elements.text.value = ''; }}>
            <select name="art" aria-label="Art des Eintrags">{Object.entries(PROTOKOLLART).filter(([k]) => !['einschaetzung', 'uebergabe', 'system'].includes(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <textarea name="text" rows="3" aria-label="Eintrag" required /><button className="haupt">Eintragen</button></form>
          <form onSubmit={(ev) => schreibe('entlassen', felder(ev))}>
            <input name="text" className="breit" placeholder="Entlassen / übergeben an …" aria-label="Entlassen oder übergeben an" required /><button>Entlassen und Akte schliessen</button></form>
        </>}
        <h2>Behandlungsprotokoll</h2>
        {akte.protokoll.map((l) => <div key={l.id} className={`log ${l.art === 'system' ? 'auto' : ''} ${l.art === 'einschaetzung' ? 'einschaetzung' : ''}`}>
          <time>{uhr(l.zeit)}</time>{l.art !== 'system' && <b>{PROTOKOLLART[l.art]}: </b>}<span className="text">{l.text}</span> <small>({l.autor})</small></div>)}
      </section>}
    </main>
  </>);
}
