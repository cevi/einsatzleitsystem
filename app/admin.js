'use client';
import { useEffect, useState } from 'react';
import { ROLLEN, STANDARDFELDER } from '../lib/konstanten.js';
import { felder, useDaten } from './daten.js';
import { Icon } from './lucide.js';
import { Sortierbar } from './sortierbar.js';

const KATEGORIE = { bereit: 'Einsatzbereit (disponierbar)', im_einsatz: 'Im Einsatz', nicht_bereit: 'Nicht einsatzbereit' };
const FELDTYP = { text: 'Textzeile', mehrzeilig: 'Mehrzeiliger Text', auswahl: 'Auswahlliste' };

// Neue Konfigurationsseiten hier eintragen
const MENUE = [
  ['Einsatzmittel', [
    ['einheiten', 'Einheiten', 'truck', Einheiten],
    ['typen', 'Einheitstypen und Icons', 'shapes', Typen],
    ['status', 'Status', 'list-ordered', Status]]],
  ['Einsatzführung', [
    ['einsatzmaske', 'Einsatzmaske', 'clipboard-list', Einsatzmaske]]],
  ['System', [
    ['rollen', 'Rollen und Cevi.DB', 'key-round', Rollen],
    ['darstellung', 'Logo', 'image', Darstellung]]],
];
const SEITEN = MENUE.flatMap(([, seiten]) => seiten);

export default function Admin() {
  const [d, sende, meldung] = useDaten('admin/stammdaten');
  const [erfolg, setErfolg] = useState('');
  const [wahl, setWahl] = useState('einheiten');
  // Seite steht in der Adresse, damit sie nach dem Neuladen bleibt
  useEffect(() => {
    const lies = () => { setWahl(location.hash.slice(1)); setErfolg(''); };
    lies();
    addEventListener('hashchange', lies);
    return () => removeEventListener('hashchange', lies);
  }, []);
  if (!d) return <p>{meldung || 'Lade …'}</p>;
  const tue = async (aktion, body) => {
    setErfolg('');
    const r = await sende(`admin/${aktion}`, body);
    if (r) setErfolg('Gespeichert.');
    return r;
  };
  const [aktiv, titel, , Seite] = SEITEN.find(([id]) => id === wahl) ?? SEITEN[0];
  return <div className="verwaltung">
    <nav aria-label="Administration">{MENUE.map(([gruppe, seiten]) => <div key={gruppe}><h2>{gruppe}</h2>
      {seiten.map(([id, name, icon]) => <a key={id} href={`#${id}`} aria-current={id === aktiv ? 'page' : undefined}><Icon name={icon} /> {name}</a>)}</div>)}</nav>
    <div className="inhalt">
      {meldung ? <div className="fehler" role="alert">{meldung}</div> : erfolg && <div className="erfolg" role="status">{erfolg}</div>}
      <section key={aktiv}><h2>{titel}</h2><Seite d={d} tue={tue} /></section>
    </div>
  </div>;
}

/** Eine Zeile zum Bearbeiten, ohne `eintrag` zum Anlegen. */
function Zeile({ tue, ziel, eintrag, name = eintrag?.name, zusatz, gesperrt, children }) {
  const [runde, setRunde] = useState(0); // leert das Formular nach dem Anlegen
  const speichern = async (ev) => {
    const r = await tue(`${ziel}Speichern`, { ...felder(ev), ...zusatz, id: eintrag?.id });
    if (r && !eintrag) setRunde(runde + 1);
  };
  const loeschen = () => confirm(`«${name}» wirklich löschen?`) && tue(`${ziel}Loeschen`, { id: eintrag.id });
  return <form key={runde} className={`stamm ${eintrag ? '' : 'neu'}`} onSubmit={speichern}>
    {children}
    <button className="haupt">{eintrag ? 'Speichern' : 'Hinzufügen'}</button>
    {eintrag && <button type="button" disabled={Boolean(gesperrt)} title={gesperrt || undefined} onClick={loeschen}>Löschen</button>}
  </form>;
}
// Als Schluessel einer Zeile: Aenderungen von anderen erscheinen, ohne laufende Eingaben in anderen Zeilen zu stoeren
const stand = ({ position, im_einsatz, ...werte }) => JSON.stringify(werte);

const Auswahl = ({ name, wert, label, optionen, ...rest }) =>
  <select name={name} defaultValue={wert} aria-label={label} {...rest}>{optionen.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>;

function Einheiten({ d, tue }) {
  const typen = d.typen.map((t) => [t.id, t.name]);
  return <>
    {d.einheiten.map((u) => <Zeile key={stand(u)} tue={tue} ziel="einheit" eintrag={u} gesperrt={u.im_einsatz && 'Gerade im Einsatz'}>
      <Icon name={d.typen.find((t) => t.id === u.typ_id)?.icon} /><input name="name" defaultValue={u.name} aria-label="Name" required />
      <Auswahl name="typId" wert={u.typ_id} label="Typ" optionen={typen} /></Zeile>)}
    <Zeile tue={tue} ziel="einheit">
      <Icon name="plus" /><input name="name" placeholder="Neue Einheit" aria-label="Name" required />
      <Auswahl name="typId" label="Typ" optionen={typen} /></Zeile>
  </>;
}

function Typen({ d, tue }) {
  return <>
    {d.typen.map((t) => <Zeile key={stand(t)} tue={tue} ziel="typ" eintrag={t}>
      <input name="name" defaultValue={t.name} aria-label="Name" required /><IconWahl start={t.icon} /></Zeile>)}
    <Zeile tue={tue} ziel="typ">
      <input name="name" placeholder="Neuer Typ" aria-label="Name" required /><IconWahl start="users" /></Zeile>
  </>;
}

function IconWahl({ start }) {
  const [name, setName] = useState(start);
  const [offen, setOffen] = useState(false);
  const [suche, setSuche] = useState('');
  const [alle, setAlle] = useState(null);
  useEffect(() => { if (offen && !alle) fetch('/lucide/index.json').then((r) => r.json()).then(setAlle); }, [offen, alle]);
  const s = suche.trim().toLowerCase();
  const namen = Object.keys(alle ?? {});
  // Treffer im Namen vor Treffern in den Suchbegriffen
  const treffer = [...new Set([...namen.filter((n) => n.includes(s)), ...namen.filter((n) => alle[n].some((t) => t.includes(s)))])];
  return <>
    <input type="hidden" name="icon" value={name} />
    <button type="button" aria-expanded={offen} onClick={() => setOffen(!offen)}><Icon name={name} /> {name}</button>
    {offen && <div className="iconwahl">
      <input value={suche} onChange={(e) => setSuche(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        placeholder="Icon suchen (englisch, z.B. ambulance)" autoFocus />
      <div className="raster">{treffer.slice(0, 80).map((n) =>
        <button key={n} type="button" title={n} aria-label={n} className={n === name ? 'haupt' : ''} onClick={() => { setName(n); setOffen(false); }}><Icon name={n} /></button>)}</div>
      <small>{!alle ? 'Lade …' : treffer.length > 80 ? `80 von ${treffer.length} Icons, Suche eingrenzen` : `${treffer.length} Icons`} · <a href="https://lucide.dev/icons/" target="_blank" rel="noreferrer">Übersicht</a></small>
    </div>}
  </>;
}

function Status({ d, tue }) {
  const von = (kategorie) => d.status.filter((s) => s.kategorie === kategorie).map((s) => [s.id, `${s.nummer} ${s.name}`]);
  return <>
    <p>Die Einsatzzentrale sieht die Status in dieser Reihenfolge. Zum Ordnen am Griff ⠿ ziehen.</p>
    <Sortierbar eintraege={d.status} name={(s) => s.name} onOrdnen={(ids) => tue('statusOrdnen', { ids })}>
      {(s) => <Zeile key={stand(s)} tue={tue} ziel="status" eintrag={s}><StatusFelder s={s} /></Zeile>}
    </Sortierbar>
    <Zeile tue={tue} ziel="status"><StatusFelder s={{ farbe: '#1d6fd8', kategorie: 'bereit' }} /></Zeile>
    <p><small>Nur einsatzbereite Einheiten lassen sich disponieren. «Im Einsatz» ist nur mit zugeteiltem Einsatz wählbar, die anderen Kategorien lösen die Einheit vom Einsatz.</small></p>
    <h2>Automatische Status</h2>
    <form key={stand(d.einstellung)} className="stamm neu" onSubmit={(ev) => tue('einstellungSpeichern', felder(ev))}>
      <label>Beim Disponieren <Auswahl name="statusDisposition" wert={d.einstellung.status_disposition} optionen={von('im_einsatz')} /></label>
      <label>Nach Einsatzabschluss <Auswahl name="statusAbschluss" wert={d.einstellung.status_abschluss} optionen={von('bereit')} /></label>
      <button className="haupt">Speichern</button>
    </form>
  </>;
}
const StatusFelder = ({ s }) => <>
  <input name="nummer" type="number" min="1" max="99" defaultValue={s.nummer} placeholder="Nr." aria-label="Nummer" required />
  <input name="name" defaultValue={s.name} placeholder="Neuer Status" aria-label="Name" required />
  <input name="farbe" type="color" defaultValue={s.farbe} aria-label="Farbe" />
  <Auswahl name="kategorie" wert={s.kategorie} label="Kategorie" optionen={Object.entries(KATEGORIE)} />
</>;

function Einsatzmaske({ d, tue }) {
  return <>
    <p>Diese Felder erscheinen beim Eröffnen eines Einsatzes. Zum Ordnen am Griff ⠿ ziehen.</p>
    <Sortierbar eintraege={d.felder} name={(f) => f.bezeichnung} onOrdnen={(ids) => tue('feldOrdnen', { ids })}>
      {(f) => <Zeile key={stand(f)} tue={tue} ziel="feld" eintrag={f} name={f.bezeichnung}
        gesperrt={STANDARDFELDER.includes(f.schluessel) && 'Standardfeld, lässt sich nur ausblenden'}><FeldFelder f={f} /></Zeile>}
    </Sortierbar>
    <Zeile tue={tue} ziel="feld"><FeldFelder f={{ typ: 'text', aktiv: true, optionen: [] }} /></Zeile>
    <p><small>Bereits erfasste Einsätze behalten ihre Angaben, auch wenn ein Feld geändert oder gelöscht wird.</small></p>
  </>;
}
function FeldFelder({ f }) {
  const [typ, setTyp] = useState(f.typ);
  const standard = STANDARDFELDER.includes(f.schluessel), stichwort = f.schluessel === 'stichwort';
  return <>
    <input name="bezeichnung" defaultValue={f.bezeichnung} placeholder="Neues Feld" aria-label="Bezeichnung" required />
    <select name="typ" value={typ} onChange={(e) => setTyp(e.target.value)} disabled={standard} aria-label="Art des Feldes">
      {Object.entries(FELDTYP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    <label><input type="checkbox" name="pflicht" defaultChecked={f.pflicht} disabled={stichwort} /> Pflicht</label>
    <label><input type="checkbox" name="aktiv" defaultChecked={f.aktiv} disabled={stichwort} /> Anzeigen</label>
    {typ === 'auswahl' && !standard && <textarea name="optionen" rows="3" defaultValue={f.optionen.join('\n')} placeholder="Eine Möglichkeit pro Zeile" aria-label="Möglichkeiten" required />}
  </>;
}

function Rollen({ d, tue }) {
  return <>
    <div className="hinweis"><b>Noch ohne Wirkung:</b> Die Zuordnung greift erst, wenn der Login über die Cevi.DB eingebaut ist. Bis dahin wählt man die Rolle beim Anmelden frei.</div>
    <p>Wer in der Cevi.DB einer dieser Gruppen angehört, erhält die Rolle im Einsatzleitsystem. Die Gruppen-ID steht in der Adresse der Gruppe, zum Beispiel db.cevi.ch/groups/<b>1234</b>.
      Mit einer Cevi.DB-Rolle (z.B. «Mitglied») gilt die Zuordnung nur für Personen mit genau dieser Rolle in der Gruppe, sonst für alle.</p>
    {Object.entries(ROLLEN).map(([rolle, name]) => <div key={rolle} className="block"><h3>{name}</h3>
      {d.zuordnungen.filter((z) => z.rolle === rolle).map((z) => <Zeile key={stand(z)} tue={tue} ziel="zuordnung" eintrag={z} name={z.gruppe_name} zusatz={{ rolle }}>
        <ZuordnungFelder z={z} /><a href={`https://db.cevi.ch/groups/${z.gruppe_id}`} target="_blank" rel="noreferrer">prüfen</a></Zeile>)}
      <Zeile tue={tue} ziel="zuordnung" zusatz={{ rolle }}><ZuordnungFelder z={{}} /></Zeile>
    </div>)}
  </>;
}
const ZuordnungFelder = ({ z }) => <>
  <input name="gruppeId" type="number" min="1" defaultValue={z.gruppe_id} placeholder="Gruppen-ID" aria-label="Gruppen-ID" required />
  <input name="gruppeName" defaultValue={z.gruppe_name} placeholder="Name der Gruppe" aria-label="Name der Gruppe" required />
  <input name="cevidbRolle" defaultValue={z.cevidb_rolle} placeholder="Cevi.DB-Rolle (leer = alle)" aria-label="Cevi.DB-Rolle" />
</>;

function Darstellung({ d, tue }) {
  const [version, setVersion] = useState(0);
  const sende = async (aktion, body) => { if (await tue(aktion, body)) { dispatchEvent(new Event('logo')); setVersion(version + 1); } };
  const lade = (ev) => {
    const [datei] = ev.target.files;
    ev.target.value = '';
    if (!datei) return;
    const leser = new FileReader();
    leser.onload = () => sende('logoSpeichern', { datei: leser.result });
    leser.readAsDataURL(datei);
  };
  return <>
    <p>Das Logo steht auf allen Seiten oben links, auch auf der Login-Seite. Möglich sind SVG, PNG, JPEG und WebP bis 500 KB.</p>
    <img className="vorschau" src={`/api/logo?a=${version}`} alt="Aktuelles Logo" />
    <div className="zeile">
      <label className="knopf haupt">Logo ersetzen …<input type="file" accept=".svg,.png,.jpg,.jpeg,.webp" onChange={lade} /></label>
      {d.eigenesLogo && <button onClick={() => sende('logoLoeschen', {})}>Standardlogo wiederherstellen</button>}
    </div>
  </>;
}
