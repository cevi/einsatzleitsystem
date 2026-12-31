'use client';
import { useEffect, useRef, useState } from 'react';
import { PRIOS, einsatzId } from '../lib/konstanten.js';
import { antwortzeile } from '../lib/notruf.js';
import { nummer } from '../lib/adressen.js';
import { gehe } from './adresse.js';
import { felder, uhr, useDaten } from './daten.js';
import { Blaettern, Journal } from './journal.js';
import { Icon } from './lucide.js';
import { Einsatzmaske } from './maske.js';
import { useAlarm } from './ton.js';

const adresseZu = (id) => (id ? `/einsatzzentrale/${id}` : '/einsatzzentrale');

/** `nr`: gewaehlter Einsatz aus der Adresse, z.B. /einsatzzentrale/12. */
export default function EZ({ nurLesen, nr }) {
  const [d, tue, meldung, laden] = useDaten('ez/lage');
  const e = d?.einsaetze.find((x) => x.id === nr), wahl = e?.id ?? null;
  const [maske, setMaske] = useState(null); // { notruf } solange die Maske offen ist
  const ton = useAlarm(d?.notrufe, !nurLesen);
  const [anmelden, setAnmelden] = useState(false);
  const [zuSeite, setZuSeite] = useState(1);
  const kanal = useRef(null);
  const aktuell = useRef(nr);
  useEffect(() => {
    const c = new BroadcastChannel('els');
    c.onmessage = (ev) => (ev.data.frage ? c.postMessage({ wahl: aktuell.current }) : gehe(adresseZu(ev.data.wahl), true));
    kanal.current = c;
    // «Zurueck» im Browser: die Karte zieht mit
    const zurueck = () => c.postMessage({ wahl: nummer(location.pathname) });
    addEventListener('popstate', zurueck);
    return () => { c.close(); removeEventListener('popstate', zurueck); };
  }, []);
  useEffect(() => { aktuell.current = nr; }, [nr]);
  useEffect(() => setAnmelden(false), [wahl]); // sonst ginge der Text an den falschen Einsatz
  useEffect(() => {
    if (nurLesen) return;
    // N ausserhalb von Eingabefeldern, Alt+N ueberall
    const taste = (ev) => {
      const tippt = ev.target.closest?.('input, textarea, select, dialog');
      if (ev.code !== 'KeyN' || ev.ctrlKey || ev.metaKey || ev.repeat || (tippt && !ev.altKey)) return;
      ev.preventDefault();
      setMaske((m) => m ?? {});
    };
    addEventListener('keydown', taste);
    return () => removeEventListener('keydown', taste);
  }, []);
  const waehle = (id) => { gehe(adresseZu(id)); kanal.current.postMessage({ wahl: id }); };
  if (!d) return <p>{meldung || 'Lade …'}</p>;
  const offen = e && !e.geschlossen, weitere = d.weitereNotrufe.filter((n) => n.einsatz_id === wahl);
  const art = (x) => d.arten.find((a) => a.id === x.art_id);
  const laufend = d.einsaetze.filter((x) => !x.geschlossen), zu = d.einsaetze.filter((x) => x.geschlossen);
  const karte = (x) => <div key={x.id} className={`karte klick p${x.prio} ${x.geschlossen ? 'zu' : ''} ${x.id === wahl ? 'wahl' : ''}`} onClick={() => waehle(x.id)}>
    <button className="eid" aria-pressed={x.id === wahl}>{einsatzId(x.id)}</button> {art(x) && <Icon name={art(x).icon} farbe={art(x).farbe} />} <b>{x.stichwort}</b><br />{[art(x)?.name, x.ort, uhr(x.eroeffnet)].filter(Boolean).join(' · ')}
    <div className="zugeteilt">{d.einheiten.filter((u) => u.einsatz_id === x.id).map((u) => <span key={u.id}><Icon name={u.icon} farbe={u.farbe} /> {u.name}</span>)}</div>
  </div>;
  return (<>
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    {ton.gesperrt && <div className="hinweis tonsperre" role="alert"><Icon name="volume-off" /> Der Browser blockiert den Alarmton. <button onClick={ton.testen}>Ton einschalten</button></div>}
    {maske && <Einsatzmaske d={d} notruf={maske.notruf} onZu={() => setMaske(null)} onFertig={async (id) => { setMaske(null); await laden(); waehle(id); }} />}
    <main>
      <div>
        {!nurLesen && <button className="neuer-einsatz" onClick={() => setMaske({})}><Icon name="plus" /> Neuer Einsatz <kbd>N</kbd></button>}
        <section className={ton.klingelt && !nurLesen ? 'klingelt' : ''}><div className="einsatzkopf"><h2 className="klein">Neue Notrufe ({d.notrufe.length})</h2>
          {!nurLesen && (ton.klingelt ? <button onClick={ton.stummschalten}><Icon name="bell-off" /> Stumm</button>
            : <button title="Alarmton testen" aria-label="Alarmton testen" onClick={ton.testen}><Icon name="volume-2" /></button>)}</div>
          {d.verbindung?.unterbrochen ? <p className="fehler unterbruch" role="alert"><b>Keine Verbindung zu conveniat</b> seit {uhr(d.verbindung.zuletzt)}. Notrufe aus der App kommen möglicherweise nicht an.</p>
            : <p className="verbindung">{d.verbindung ? 'Mit conveniat verbunden' : 'Noch nie mit conveniat verbunden'}</p>}
          {d.notrufe.map((n) => <div key={n.id} className="karte notruf">
            <Notruf n={n} />
            {!nurLesen && <div className="zeile"><button className="haupt" onClick={() => setMaske({ notruf: n })}>Einsatz eröffnen</button>
              {offen && <button onClick={() => tue('ez/notrufZuordnen', { notrufId: n.id, einsatzId: e.id })}>Gehört zu {einsatzId(e.id)} {e.stichwort}</button>}</div>}
          </div>)}
        </section>
        <section><h2>Laufende Einsätze ({laufend.length})</h2>{laufend.map(karte)}</section>
        {zu.length > 0 && <section><details><summary>Abgeschlossene Einsätze ({zu.length})</summary>
          {zu.slice((zuSeite - 1) * 20, zuSeite * 20).map(karte)}<Blaettern name="Abgeschlossene Einsätze blättern" seite={zuSeite} seiten={Math.ceil(zu.length / 20)} onSeite={setZuSeite} /></details></section>}
      </div>
      <div>
        {nr && !e && <p className="hinweis">Den Einsatz {einsatzId(nr)} gibt es nicht. <button onClick={() => waehle(null)}>Alle Einsätze</button></p>}
        {e && <section>
          <div className="einsatzkopf"><h2><span className="eid">{einsatzId(e.id)}</span> {e.stichwort}</h2><button onClick={() => waehle(null)}>Schliessen</button></div>
          {e.geschlossen && <p>Abgeschlossen {uhr(e.geschlossen)}: {d.abschlussarten.find((a) => a.id === e.abschlussart_id)?.name}</p>}
          <dl><dt>Art</dt><dd>{art(e) && <><Icon name={art(e).icon} farbe={art(e).farbe} /> {art(e).name}, </>}{PRIOS[e.prio]}</dd>{e.ort && <><dt>Ort</dt><dd>{e.ort}</dd></>}
            {e.angaben.map((a, i) => <div key={i}><dt>{a.bezeichnung}</dt><dd>{a.wert}</dd></div>)}</dl>
          {weitere.length > 0 && <div className="weitere-notrufe"><h3>Weitere Notrufe zu diesem Einsatz ({weitere.length})</h3>
            {weitere.map((n) => <div key={n.id} className="karte notruf">
              <Notruf n={n} />
              {offen && !nurLesen && <div className="zeile"><button title="Der Notruf kommt zurück in die Liste und klingelt wieder" onClick={() => tue('ez/notrufLoesen', { notrufId: n.id, einsatzId: e.id })}><Icon name="undo-2" /> Rückgängig</button></div>}
            </div>)}</div>}
          {offen && !nurLesen && <div className="zeile">
            <button aria-expanded={anmelden} onClick={() => setAnmelden(!anmelden)}>Patient beim Notfallzentrum anmelden …</button>
            <form onSubmit={(ev) => tue('ez/abschliessen', { ...felder(ev), einsatzId: e.id })}>
              <select name="abschlussartId" aria-label="Abschlussart">{d.abschlussarten.filter((a) => a.aktiv).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
              <button>Einsatz abschliessen</button></form>
          </div>}
          {offen && !nurLesen && anmelden && <form className="anmeldung" onSubmit={async (ev) => { if (await tue('ez/patientAnmelden', { ...felder(ev), einsatzId: e.id })) setAnmelden(false); }}>
            <label htmlFor="einschaetzung">Erste Einschätzung oder Verdachtsdiagnose der Sanität (freiwillig)</label>
            <textarea id="einschaetzung" name="einschaetzung" rows="3" maxLength="5000" autoFocus />
            <small>Geht nur ans Notfallzentrum und erscheint nicht im Journal. Nach dem Senden ist der Text hier nicht mehr sichtbar.</small>
            <div className="zeile"><button className="haupt">Patient anmelden</button><button type="button" onClick={() => setAnmelden(false)}>Abbrechen</button></div></form>}
        </section>}
        <section><h2>{e ? `Journal ${einsatzId(e.id)}` : 'Journal aller Einsätze'}</h2>
          {!nurLesen && <JournalEingabe d={d} start={wahl} laufend={laufend} tue={tue} />}
          <Journal key={wahl ?? 'alle'} einsatz={e?.id} stand={d} waehle={waehle} />
        </section>
      </div>
      <section><h2>Einheiten</h2>
        {d.einheiten.map((u) => <div key={u.id} className="karte" style={{ borderLeftColor: u.farbe }}>
          <div className="einheit" title={u.typ}><Icon name={u.icon} farbe={u.farbe} /><b>{u.name}</b> {u.einsatz_id && <button className="eid" onClick={() => waehle(u.einsatz_id)}>{einsatzId(u.einsatz_id)}</button>}</div>
          {nurLesen ? <div>{((s) => `${s.nummer} ${s.name}`)(d.status.find((s) => s.id === u.status_id))}</div> : <div className="zeile">
            <select aria-label={`Status ${u.name}`} value={u.status_id} onChange={(ev) => tue('ez/status', { einheitId: u.id, statusId: ev.target.value })}>
              {d.status.map((s) => <option key={s.id} value={s.id} disabled={s.kategorie === 'im_einsatz' && !u.einsatz_id}>{s.nummer} {s.name}</option>)}</select>
            {offen && u.kategorie === 'bereit' && <button className="haupt" onClick={() => tue('ez/disponieren', { einheitId: u.id, einsatzId: e.id })}>→ {einsatzId(e.id)}</button>}
          </div>}
        </div>)}
      </section>
    </main>
  </>);
}

/** Alles, was conveniat zu einem Notruf gemeldet hat: in der Liste und beim Einsatz, dem er zugeordnet ist. */
const Notruf = ({ n }) => <>
  <b>{n.name}</b> · {uhr(n.ausgeloest ?? n.eingang)}{n.hof && <><br />{n.hof}</>}<br />{n.fallnummer} {n.telefon}{n.text && <><br />{n.text}</>}
  {n.antworten.map((a, i) => <div key={i}>{antwortzeile(a)}</div>)}
  {n.ausgeloest && new Date(n.eingang) - new Date(n.ausgeloest) > 60_000 && <div className="hinweis">Verspätet eingetroffen: {uhr(n.eingang)}</div>}
  {n.lat != null && <div><a href={`https://www.openstreetmap.org/?mlat=${n.lat}&mlon=${n.lng}#map=18/${n.lat}/${n.lng}`} target="_blank" rel="noreferrer">Standort</a> {n.genauigkeit_m ? `±${Math.round(n.genauigkeit_m)} m` : '(Genauigkeit unbekannt)'}</div>}
</>;

/** Der gewaehlte Einsatz ist vorgeschlagen. Er bleibt waehlbar, auch wenn er inzwischen abgeschlossen wurde (Nachtrag). */
function JournalEingabe({ d, start, laufend, tue }) {
  const [ziel, setZiel] = useState(start ?? '');
  const [text, setText] = useState('');
  // Eine angefangene Meldung behaelt ihren Einsatz, auch wenn man inzwischen einen anderen ansieht
  useEffect(() => { if (!text) setZiel(start ?? ''); }, [start]);
  const auswahl = d.einsaetze.filter((x) => laufend.includes(x) || x.id === Number(ziel));
  return <form className="journaleingabe" onSubmit={async (ev) => { ev.preventDefault(); if (await tue('ez/journal', { text, einsatzId: ziel || null })) setText(''); }}>
    <select aria-label="Eintrag für Einsatz" value={ziel} onChange={(ev) => setZiel(ev.target.value)}>
      <option value="">Allgemein (kein Einsatz)</option>
      {auswahl.map((x) => <option key={x.id} value={x.id}>{einsatzId(x.id)} {x.stichwort}{x.geschlossen && ' (abgeschlossen)'}</option>)}</select>
    <input value={text} onChange={(ev) => setText(ev.target.value)} placeholder="Rückmeldung / Journaleintrag" aria-label="Journaleintrag" required /><button className="haupt">Eintragen</button></form>;
}
