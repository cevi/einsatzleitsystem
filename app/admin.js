'use client';
import { useEffect, useState } from 'react';
import { ADMINBEREICHE, PRIOS, ROLLEN, STANDARDFELDER } from '../lib/konstanten.js';
import { EREIGNISSE, meldeadresse } from '../lib/telefon.js';
import { Link } from './adresse.js';
import { Bereichswahl } from './bereiche.js';
import { api, felder, uhr, useDaten } from './daten.js';
import { Icon } from './lucide.js';
import { Sortierbar } from './sortierbar.js';
import { Stufenliste } from './wind.js';

const KATEGORIE = { bereit: 'Einsatzbereit (disponierbar)', im_einsatz: 'Im Einsatz', nicht_bereit: 'Nicht einsatzbereit' };
const RAUMKATEGORIE = { frei: 'Frei (Patient zuordenbar)', belegt: 'Belegt (mit Patient)', gesperrt: 'Gesperrt' };
const FELDTYP = { text: 'Textzeile', mehrzeilig: 'Mehrzeiliger Text', auswahl: 'Auswahlliste' };

// Neue Konfigurationsseiten hier eintragen, ihre Aktionen in lib/admin.js unter BEREICH
const MENUE = [
  ['einsatzmittel', [
    ['einheiten', 'Einheiten', 'truck', Einheiten],
    ['typen', 'Einheitstypen und Icons', 'shapes', Typen],
    ['status', 'Status', 'list-ordered', Status]]],
  ['einsatzfuehrung', [
    ['einsatzmaske', 'Einsatzmaske', 'clipboard-list', Einsatzmaske],
    ['stichwoerter', 'Stichwörter', 'text-search', Stichwoerter],
    ['arten', 'Arten des Notfalls', 'siren', Arten],
    ['abschluss', 'Abschlussarten', 'circle-check-big', Abschlussarten],
    ['wind', 'Wind', 'wind', Wind]]],
  ['notfallzentrum', [
    ['raeume', 'Räume', 'door-open', Raeume],
    ['raumtypen', 'Raumtypen', 'shapes', Raumtypen],
    ['raumstatus', 'Raumstatus', 'list-ordered', Raumstatus],
    ['auslastung', 'Auslastung', 'gauge', Auslastung],
    ['sichtung', 'Sichtung', 'clipboard-check', Sichtungsstufen],
    ['kompetenzen', 'Kompetenzen', 'syringe', Kompetenzen],
    ['vitalwerte', 'Vitalwerte', 'activity', Vitalwerte],
    ['entlassungsgruende', 'Entlassungsgründe', 'log-out', Entlassungsgruende]]],
  ['system', [
    ['veranstaltung', 'Veranstaltung', 'calendar-days', Veranstaltung],
    ['testdaten', 'Testdaten', 'flask-conical', Testdaten],
    ['rollen', 'Rollen und Cevi.DB', 'key-round', Rollen],
    ['telefone', 'Telefone', 'phone', Telefone],
    ['darstellung', 'Logos', 'image', Darstellung],
    ['uebertragen', 'Einstellungen übertragen', 'file-down', Uebertragen],
    ['loeschen', 'Daten löschen', 'trash-2', Loeschen]]],
];

/** `wahl`: Seite aus der Adresse, z.B. /admin/raeume. */
export default function Admin({ wahl }) {
  const [d, sende, meldung] = useDaten('admin/stammdaten');
  const [erfolg, setErfolg] = useState('');
  useEffect(() => setErfolg(''), [wahl]);
  if (!d) return <p>{meldung || 'Lade …'}</p>;
  const tue = async (aktion, body, text = 'Gespeichert.') => {
    setErfolg('');
    const r = await sende(`admin/${aktion}`, body);
    if (r) setErfolg(text);
    return r;
  };
  // Der Server liefert nur die Daten der eigenen Bereiche und prueft jede Aktion
  const menue = MENUE.filter(([bereich]) => d.bereiche.includes(bereich)), seiten = menue.flatMap(([, liste]) => liste);
  const fremd = MENUE.find(([bereich, liste]) => !d.bereiche.includes(bereich) && liste.some(([id]) => id === wahl));
  const [aktiv, titel, , Seite] = fremd ? [] : seiten.find(([id]) => id === wahl) ?? seiten[0];
  return <div className="verwaltung">
    <nav aria-label="Administration">{menue.map(([bereich, liste]) => <div key={bereich}><h2>{ADMINBEREICHE[bereich]}</h2>
      {liste.map(([id, name, icon]) => <Link key={id} zu={`/admin/${id}`} aria-current={id === aktiv ? 'page' : undefined}><Icon name={icon} /> {name}</Link>)}</div>)}</nav>
    <div className="inhalt">
      {meldung ? <div className="fehler" role="alert">{meldung}</div> : erfolg && <div className="erfolg" role="status">{erfolg}</div>}
      {fremd ? <section><h2>Keine Berechtigung</h2><p>Diese Seite gehört zum Bereich «{ADMINBEREICHE[fremd[0]]}». Du hast Zugriff auf {d.bereiche.map((b) => `«${ADMINBEREICHE[b]}»`).join(', ')}. Mehr Rechte vergibt, wer Vollzugriff auf die Administration hat.</p></section>
        : <section key={aktiv}><h2>{titel}</h2><Seite d={d} tue={tue} /></section>}
    </div>
  </div>;
}

/** Eine Zeile zum Bearbeiten, ohne `eintrag` zum Anlegen. `fest`: laesst sich nicht loeschen. */
function Zeile({ tue, ziel, eintrag, name = eintrag?.name, zusatz, gesperrt, fest, children }) {
  const [runde, setRunde] = useState(0); // leert das Formular nach dem Anlegen
  const speichern = async (ev) => {
    const r = await tue(`${ziel}Speichern`, { ...felder(ev), ...zusatz, id: eintrag?.id });
    if (r && !eintrag) setRunde(runde + 1);
  };
  const loeschen = () => confirm(`«${name}» wirklich löschen?`) && tue(`${ziel}Loeschen`, { id: eintrag.id });
  return <form key={runde} className={`stamm ${eintrag ? '' : 'neu'}`} onSubmit={speichern}>
    {children}
    <button className="haupt">{eintrag ? 'Speichern' : 'Hinzufügen'}</button>
    {eintrag && !fest && <button type="button" disabled={Boolean(gesperrt)} title={gesperrt || undefined} onClick={loeschen}>Löschen</button>}
  </form>;
}
// Als Schluessel einer Zeile: Aenderungen von anderen erscheinen, ohne laufende Eingaben in anderen Zeilen zu stoeren
const stand = ({ position, im_einsatz, belegt, ...werte }) => JSON.stringify(werte);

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

function Stichwoerter({ d, tue }) {
  const arten = [['', 'Art offen'], ...d.arten.map((a) => [a.id, a.name])], prios = [['', 'Priorität offen'], ...Object.entries(PRIOS)];
  const zeilen = (s) => <><input name="name" defaultValue={s.name} placeholder="Neues Stichwort" aria-label="Stichwort" required />
    <Auswahl name="artId" wert={s.art_id ?? ''} label="Art" optionen={arten} /><Auswahl name="prio" wert={s.prio ?? ''} label="Priorität" optionen={prios} /></>;
  return <>
    <p>Die Einsatzzentrale erhält diese Stichwörter beim Tippen als Vorschlag. Art und Priorität werden mit übernommen. Andere Stichwörter bleiben möglich.</p>
    {d.stichwoerter.map((s) => <Zeile key={stand(s)} tue={tue} ziel="stichwort" eintrag={s}>{zeilen(s)}</Zeile>)}
    <Zeile tue={tue} ziel="stichwort">{zeilen({})}</Zeile>
  </>;
}

const Anzeigen = ({ an }) => <label><input type="checkbox" name="aktiv" defaultChecked={an} /> Anzeigen</label>;
const AUSBLENDEN = <p><small>Bereits verwendete Einträge lassen sich nicht löschen, nur ausblenden. Frühere Einsätze zeigen sie weiterhin.</small></p>;

function Arten({ d, tue }) {
  const zeilen = (a) => <><input name="name" defaultValue={a.name} placeholder="Neue Art" aria-label="Name" required />
    <input name="farbe" type="color" defaultValue={a.farbe} aria-label="Farbe" /><IconWahl start={a.icon} /><Anzeigen an={a.aktiv} /></>;
  return <>
    <Sortierbar eintraege={d.arten} name={(a) => a.name} onOrdnen={(ids) => tue('artOrdnen', { ids })}>
      {(a) => <Zeile key={stand(a)} tue={tue} ziel="art" eintrag={a}>{zeilen(a)}</Zeile>}
    </Sortierbar>
    <Zeile tue={tue} ziel="art">{zeilen({ farbe: '#1d6fd8', icon: 'circle-alert', aktiv: true })}</Zeile>
    {AUSBLENDEN}
  </>;
}

function Abschlussarten({ d, tue }) {
  const zeilen = (a) => <><input name="name" defaultValue={a.name} placeholder="Neue Abschlussart" aria-label="Name" required /><Anzeigen an={a.aktiv} /></>;
  return <>
    <p>Zur Auswahl beim Abschliessen eines Einsatzes. Die oberste ist vorgewählt.</p>
    <Sortierbar eintraege={d.abschlussarten} name={(a) => a.name} onOrdnen={(ids) => tue('abschlussOrdnen', { ids })}>
      {(a) => <Zeile key={stand(a)} tue={tue} ziel="abschluss" eintrag={a}>{zeilen(a)}</Zeile>}
    </Sortierbar>
    <Zeile tue={tue} ziel="abschluss">{zeilen({ aktiv: true })}</Zeile>
    {AUSBLENDEN}
  </>;
}

const MELDUNG = { klingelt: 'Eingehender Anruf', verbunden: 'Verbunden', beendet: 'Getrennt', verpasst: 'Verpasster Anruf' };
function Telefone({ d, tue }) {
  return <>
    <p>Tischtelefone der Notfallnummer. Sie melden der Einsatzzentrale, wer anruft. Dazu die vier Adressen in den «Action URL»-Einstellungen des Snom-Telefons eintragen.</p>
    {d.telefone.map(({ zuletzt, schluessel, ...t }) => <div key={t.id} className="telefon">
      <Zeile key={stand(t)} tue={tue} ziel="telefon" eintrag={t}><Icon name="phone" /><input name="name" defaultValue={t.name} aria-label="Name" required /></Zeile>
      <p><small>{zuletzt ? `Letzte Meldung: ${uhr(zuletzt)}` : 'Noch keine Meldung erhalten'}</small></p>
      <details><summary>Adressen für dieses Telefon</summary>
        {Object.entries(EREIGNISSE).map(([ereignis, feld]) => <label key={ereignis}><span>{MELDUNG[ereignis]} <code>{feld}</code></span>
          <input readOnly value={meldeadresse(location.origin, ereignis, schluessel)} onFocus={(ev) => ev.target.select()} /></label>)}
        <p><small>Der Schlüssel in der Adresse erlaubt nur, Anrufe zu melden. Ist er in falsche Hände geraten, einen neuen erzeugen und alle vier Adressen neu eintragen.</small></p>
        <button type="button" onClick={() => confirm(`Neuer Schlüssel für «${t.name}»? Das Telefon meldet nichts mehr, bis die neuen Adressen eingetragen sind.`) && tue('telefonSchluessel', { id: t.id }, 'Neuer Schlüssel erzeugt. Jetzt die Adressen im Telefon ersetzen.')}>Neuer Schlüssel …</button>
      </details></div>)}
    <Zeile tue={tue} ziel="telefon"><Icon name="plus" /><input name="name" placeholder="Neues Telefon, z.B. Platz 1" aria-label="Name" required /></Zeile>
  </>;
}

function Raeume({ d, tue }) {
  const typen = d.raumtypen.map((t) => [t.id, t.name]);
  const plaetze = (n) => <label>Plätze <input name="plaetze" type="number" min="1" max="99" defaultValue={n} required /></label>;
  return <>
    <p>Ein Raum mit mehreren Plätzen bleibt «Frei», bis der letzte Platz vergeben ist, und wird nach einer Entlassung nicht automatisch gesperrt.</p>
    <Sortierbar eintraege={d.raeume} name={(r) => r.name} onOrdnen={(ids) => tue('raumOrdnen', { ids })}>
      {(r) => <Zeile key={stand(r)} tue={tue} ziel="raum" eintrag={r} gesperrt={r.belegt && 'Gerade belegt'}>
        <Icon name={d.raumtypen.find((t) => t.id === r.typ_id)?.icon} /><input name="name" defaultValue={r.name} aria-label="Name" required />
        <Auswahl name="typId" wert={r.typ_id} label="Raumtyp" optionen={typen} />{plaetze(r.plaetze)}</Zeile>}
    </Sortierbar>
    <Zeile tue={tue} ziel="raum"><Icon name="plus" /><input name="name" placeholder="Neuer Raum" aria-label="Name" required />
      <Auswahl name="typId" label="Raumtyp" optionen={typen} />{plaetze(1)}</Zeile>
  </>;
}

function Raumtypen({ d, tue }) {
  const zaehlt = (an) => <label><input type="checkbox" name="zaehlt" defaultChecked={an} /> Zählt zur Auslastung</label>;
  return <>
    <p>Ohne «Zählt zur Auslastung» fehlen die Plätze dieses Typs bei den freien Plätzen im Notfallzentrum und auf dem Wallboard, zum Beispiel bei der Isolation. Patienten lassen sich trotzdem zuordnen.</p>
    {d.raumtypen.map((t) => <Zeile key={stand(t)} tue={tue} ziel="raumtyp" eintrag={t}>
      <input name="name" defaultValue={t.name} aria-label="Name" required /><IconWahl start={t.icon} />{zaehlt(t.zaehlt)}</Zeile>)}
    <Zeile tue={tue} ziel="raumtyp"><input name="name" placeholder="Neuer Raumtyp" aria-label="Name" required /><IconWahl start="bed" />{zaehlt(true)}</Zeile>
  </>;
}

function Raumstatus({ d, tue }) {
  const von = (...kategorien) => d.raumstatus.filter((s) => kategorien.includes(s.kategorie)).map((s) => [s.id, s.name]);
  const zeilen = (s) => <><input name="name" defaultValue={s.name} placeholder="Neuer Raumstatus" aria-label="Name" required />
    <input name="farbe" type="color" defaultValue={s.farbe} aria-label="Farbe" />
    <Auswahl name="kategorie" wert={s.kategorie} label="Kategorie" optionen={Object.entries(RAUMKATEGORIE)} /></>;
  return <>
    <Sortierbar eintraege={d.raumstatus} name={(s) => s.name} onOrdnen={(ids) => tue('raumstatusOrdnen', { ids })}>
      {(s) => <Zeile key={stand(s)} tue={tue} ziel="raumstatus" eintrag={s}>{zeilen(s)}</Zeile>}
    </Sortierbar>
    <Zeile tue={tue} ziel="raumstatus">{zeilen({ farbe: '#7a808a', kategorie: 'gesperrt' })}</Zeile>
    <h2>Automatische Status</h2>
    <form key={JSON.stringify([d.raumeinstellung.status_belegung, d.raumeinstellung.status_verlassen])} className="stamm neu" onSubmit={(ev) => tue('raumeinstellungSpeichern', felder(ev))}>
      <label>Beim Zuordnen <Auswahl name="statusBelegung" wert={d.raumeinstellung.status_belegung} optionen={von('belegt')} /></label>
      <label>Nach Entlassung oder Verlegung <Auswahl name="statusVerlassen" wert={d.raumeinstellung.status_verlassen} optionen={von('frei', 'gesperrt')} /></label>
      <button className="haupt">Speichern</button>
    </form>
  </>;
}

function Auslastung({ d, tue }) {
  const { auslastung_gelb: gelb, auslastung_rot: rot } = d.raumeinstellung;
  const feld = (name, wert, text) => <label>{text} <input name={name} type="number" min="1" max="100" defaultValue={wert} required /> %</label>;
  return <>
    <p>Die Anzahl freier Plätze wechselt im Notfallzentrum die Farbe, je nachdem wie viele Plätze vergeben sind. Gesperrte Räume, zum Beispiel in Desinfizierung, zählen als vergeben. Welche Räume überhaupt zählen, steht bei den Raumtypen.</p>
    <form key={`${gelb}-${rot}`} className="stamm neu" onSubmit={(ev) => tue('auslastungSpeichern', felder(ev))}>
      {feld('gelb', gelb, 'Gelb ab')}{feld('rot', rot, 'Rot ab')}<button className="haupt">Speichern</button></form>
    <p><span className="auslastung gruen">Grün unter {gelb} %</span> <span className="auslastung gelb">Gelb ab {gelb} %</span> <span className="auslastung rot">Rot ab {rot} % und wenn kein Platz mehr frei ist</span></p>
  </>;
}

function Kompetenzen({ d, tue }) {
  const { medikamente, zugaenge } = d.raumeinstellung;
  const schalter = (name, an, titel, text) => <div><label><input type="checkbox" name={name} defaultChecked={an} /> <b>{titel}</b></label><br /><small>{text}</small></div>;
  return <>
    <p>Was das Personal des Notfallzentrums in diesem Lager darf. Ausgeschaltetes lässt sich nicht mehr neu erfassen. Frühere Einträge bleiben in den Fällen und auf dem Übergabeprotokoll sichtbar.</p>
    <form key={`${medikamente}-${zugaenge}`} className="kompetenzen" onSubmit={(ev) => tue('kompetenzenSpeichern', felder(ev))}>
      {schalter('medikamente', medikamente, 'Medikamente geben', 'Ausgeschaltet fehlen der Eintrag «Medikament» und die Seite «Lagerapotheke». Ihr Inhalt bleibt gespeichert.')}
      {schalter('zugaenge', zugaenge, 'Zugänge legen (i.v. und i.o.)', 'Ausgeschaltet fehlt der Eintrag «Infusion». Was schon läuft, lässt sich weiter bearbeiten und beenden.')}
      <button className="haupt">Speichern</button></form>
    <p><small>Sauerstoff ist davon nicht betroffen.</small></p>
  </>;
}

function Wind({ d, tue }) {
  return <><Messstation key={d.einstellung.messstation} d={d} tue={tue} /><h2>Gefahrenstufen</h2><Gefahrenstufen d={d} tue={tue} /></>;
}

function Messstation({ d, tue }) {
  const { messstationen: liste, einstellung: { messstation: gewaehlt } } = d, [wahl, setWahl] = useState(gewaehlt), s = liste.find((x) => x.kuerzel === wahl);
  return <>
    <p>Von dieser Station stammen Messwerte und Prognose. Wähle eine möglichst nah am Lagerplatz, auf ähnlicher Höhe und im selben Tal.</p>
    <form className="stamm neu" onSubmit={(ev) => tue('messstationSpeichern', felder(ev), 'Gespeichert. Die Werte der Station erscheinen nach wenigen Sekunden.')}>
      <label>Messstation <select name="kuerzel" value={wahl} onChange={(ev) => setWahl(ev.target.value)}>
        {[...new Set(liste.map((x) => x.kanton))].map((k) => <optgroup key={k} label={k}>{liste.filter((x) => x.kanton === k).map((x) => <option key={x.kuerzel} value={x.kuerzel}>{x.name}, {x.hoehe} m</option>)}</optgroup>)}</select></label>
      <button className="haupt" disabled={wahl === gewaehlt}>Speichern</button></form>
    <p>{s.name} ({s.kanton}), {s.hoehe} m ü. M., Lage: {s.lage}. <a href={`https://map.geo.admin.ch/#/map?lang=de&center=${s.ost},${s.nord}&z=8&crosshair=marker`} target="_blank" rel="noreferrer">Auf der Karte zeigen</a></p>
    {/Gipfel|Pass/.test(s.lage) && <div className="hinweis">Auf Gipfeln und Pässen weht der Wind meist deutlich stärker als im Tal.</div>}
    {s.punkt == null && <div className="hinweis">Für diese Station gibt es keine Prognose, nur Messwerte.</div>}
    {liste.length < 2 && <div className="hinweis">Die Liste der Stationen ist noch nicht geladen. Der Server holt sie bei MeteoSchweiz.</div>}
    <p><small>{liste.length > 1 && `${liste.length} Stationen von MeteoSchweiz messen den Wind alle 10 Minuten. `}Der Tagesrapport zeigt immer die gewählte Station, auch für vergangene Tage. Nach einem Wechsel fehlen dort Werte von früher.</small></p>
  </>;
}

/** Namen und Farben stammen von MeteoSchweiz, einstellbar sind die Grenzwerte. */
function Gefahrenstufen({ d, tue }) {
  const grenzen = [2, 3, 4, 5].map((n) => d.einstellung[`wind_ab${n}`]);
  return <>
    <p>Die stärkste Böe der letzten 10 Minuten bestimmt die Gefahrenstufe. Sie färbt den Wind-Knopf in der Kopfzeile von Einsatzzentrale und Leitung, die Kachel auf dem Wallboard und die Seite /wind.</p>
    <form key={String(grenzen)} className="stamm neu stufenform" onSubmit={(ev) => tue('windSpeichern', felder(ev))}>
      {grenzen.map((g, i) => <label key={i}>Stufe {i + 2} ab <input name={`ab${i + 2}`} type="number" min="1" max="250" defaultValue={g} required /> km/h</label>)}<button className="haupt">Speichern</button></form>
    <Stufenliste grenzen={grenzen} />
    <p><small>Startwerte sind 70, 90, 110 und 140 km/h: die Windspitzen von MeteoSchweiz für tiefe und mittlere Lagen, in den Alpen und auf der Alpensüdseite bis 1600 m ü. M., im Jura und im Flachland bis 1000 m. Für höhere Lagen nennt MeteoSchweiz 100, 130, 160 und 200 km/h. Die Werte gelten für die Bevölkerung allgemein. Ein Zeltlager ist empfindlicher, tiefere Werte können darum sinnvoll sein. Welche Massnahmen zu welcher Stufe gehören, steht im Sicherheitskonzept.</small></p>
  </>;
}

function Sichtungsstufen({ d, tue }) {
  const { wartezeit_warnung: warnung } = d.raumeinstellung;
  return <>
    <p>Fünf Stufen nach dem Manchester Triage System, 1 ist die dringendste. Die Wartezeit gilt bis zum Arztkontakt. Ohne Angabe bei der Reevaluation ist keine vorgesehen.</p>
    {d.sichtungsstufen.map((s) => <Zeile key={stand(s)} tue={tue} ziel="sichtungsstufe" eintrag={s} fest>
      <b>{s.id}</b><input name="name" defaultValue={s.name} aria-label={`Name der Stufe ${s.id}`} required /><input name="farbe" type="color" defaultValue={s.farbe} aria-label="Farbe" />
      <label>Wartezeit max. <input name="wartezeit" type="number" min="0" max="1440" defaultValue={s.wartezeit} required /> min</label>
      <label>Reevaluation alle <input name="reevaluation" type="number" min="1" max="1440" defaultValue={s.reevaluation ?? ''} /> min</label>
      <textarea name="beschreibung" rows="2" defaultValue={s.beschreibung} aria-label={`Beschreibung der Stufe ${s.id}`} placeholder="Typische Beispiele" /></Zeile>)}
    <h2>Warnung bei der Wartezeit</h2>
    <form key={warnung} className="stamm neu" onSubmit={(ev) => tue('wartezeitWarnungSpeichern', felder(ev))}>
      <label>Gelb ab <input name="prozent" type="number" min="1" max="99" defaultValue={warnung} required /> % der maximalen Wartezeit</label><button className="haupt">Speichern</button></form>
    <p><span className="zeit bald">Gelb: bald erreicht</span> <span className="zeit ueber">Rot: erreicht oder überschritten</span></p>
  </>;
}

function Veranstaltung({ d, tue }) {
  const { beginn, ende } = d.einstellung;
  return <>
    <p>Erster und letzter Tag der Veranstaltung, beide ganz gezählt. Daraus entsteht die Gesamtstatistik, die Einsatzzentrale und Leitung im Tagesrapport öffnen.</p>
    <form key={`${beginn} ${ende}`} className="stamm neu" onSubmit={(ev) => { const f = felder(ev);
      if (!d.testdaten || !f.beginn || f.beginn > d.heute || confirm('An diesem Beginn hat die Veranstaltung schon angefangen. Die Testdaten werden sofort gelöscht. Trotzdem speichern?')) tue('veranstaltungSpeichern', f); }}>
      <label>Beginn <input name="beginn" type="date" defaultValue={beginn ?? ''} /></label>
      <label>Ende <input name="ende" type="date" defaultValue={ende ?? ''} /></label><button className="haupt">Speichern</button></form>
    <p>{beginn ? `Dauer: ${(Date.parse(ende) - Date.parse(beginn)) / 86_400_000 + 1} Tage.` : 'Noch kein Zeitraum festgelegt.'}</p>
    <p><small>Der Zeitraum lässt sich jederzeit ändern, die Statistik rechnet neu. Übungen vor dem Beginn zählen nicht mit. Mit dem Beginn verschwinden die Testdaten, echte Daten bleiben immer.</small></p>
  </>;
}

/** Zeigt das System mit erfundenen Daten. Ab dem Beginn der Veranstaltung sperrt es die Datenbank. */
function Testdaten({ d, tue }) {
  const [laeuft, setLaeuft] = useState(false);
  const { testdaten: t, bestand, heute, einstellung: { beginn } } = d;
  const tag = (x) => x.split('-').reverse().map(Number).join('.');
  const los = async (aktion, text) => { setLaeuft(true); await tue(aktion, {}, text); setLaeuft(false); };
  const gesperrt = !beginn ? <>Zuerst unter <Link zu="/admin/veranstaltung">Veranstaltung</Link> den Beginn festlegen. An diesem Tag löscht das System die Testdaten selbst.</>
    : beginn <= heute ? <>Die Veranstaltung hat am {tag(beginn)} begonnen. Testdaten sind nicht mehr möglich.</>
    : !t && bestand.einsaetze + bestand.notrufe + bestand.patienten > 0 ? <>Es gibt schon {bestand.einsaetze} Einsätze, {bestand.notrufe} Notrufe und {bestand.patienten} Patienten. Damit sich nichts vermischt, gehen Testdaten nur in einem leeren System. Übungsdaten lassen sich unter <Link zu="/admin/loeschen">Daten löschen</Link> entfernen.</> : null;
  return <>
    <p>Füllt das System mit zwei erfundenen Wochen Zeltlager, um es anderen zu zeigen: rund 100 Einsätze und 400 Patienten, von der Anreise über Hitzetage, Gewitternacht und Magen-Darm-Welle bis zum Abbau. Ein paar Einsätze und Patienten laufen gerade.</p>
    {gesperrt && <div className="hinweis">{gesperrt}</div>}
    {t ? <>
      <p><b>Testdaten sind aktiv.</b> Sie zeigen {tag(t.erster)} bis {tag(t.letzter)}, zurzeit {bestand.einsaetze} Einsätze und {bestand.patienten} Patienten. Gelöscht werden sie automatisch am {tag(beginn)} um 00:00 Uhr.</p>
      <p>Vor einer Vorführung auffrischen: Dann reichen sie wieder bis jetzt, und die Wartezeiten stimmen.</p>
      <div className="zeile"><button className="haupt" disabled={laeuft || Boolean(gesperrt)} onClick={() => confirm('Testdaten neu erzeugen? Was seither erfasst wurde, geht verloren.') && los('testdatenAktivieren', 'Testdaten aufgefrischt.')}>{laeuft ? 'Einen Moment …' : 'Auf jetzt auffrischen'}</button>
        <button disabled={laeuft} onClick={() => confirm('Testdaten entfernen? Auch alles, was seither erfasst wurde, wird gelöscht.') && los('testdatenEntfernen', 'Testdaten entfernt.')}>Testdaten entfernen</button></div></>
      : <button className="haupt" disabled={laeuft || Boolean(gesperrt)} onClick={() => los('testdatenAktivieren', 'Testdaten aktiviert.')}>{laeuft ? 'Einen Moment …' : 'Testdaten aktivieren'}</button>}
    <h3>Gut zu wissen</h3>
    <ul>
      <li>Solange Testdaten aktiv sind, steht auf jeder Seite ein Hinweis, auch auf Ausdrucken.</li>
      <li>Alles, was in dieser Zeit erfasst wird, gehört dazu und wird mit gelöscht. Echte Notfälle also nicht hier erfassen.</li>
      <li>Einstellungen, eigene Einheiten und Räume bleiben. Fehlen Einheiten, Räume oder Medikamente, kommen für die Testdaten welche dazu und gehen mit ihnen wieder.</li>
      <li>Behandlungen und Medikamente sind erfundene Beispiele, keine Anleitung.</li></ul>
  </>;
}

const VITALTYP = { zahl: 'Zahl', blutdruck: 'Zwei Zahlen (z.B. 120 / 80)', text: 'Freitext' };
function Vitalwerte({ d, tue }) {
  return <>
    <p>Diese Felder erscheinen in der Behandlung beim Eintrag «Vitalwerte», in dieser Reihenfolge.</p>
    <Sortierbar eintraege={d.vitalfelder} name={(f) => f.name} onOrdnen={(ids) => tue('vitalfeldOrdnen', { ids })}>
      {(f) => <Zeile key={stand(f)} tue={tue} ziel="vitalfeld" eintrag={f}><VitalFelder f={f} /></Zeile>}
    </Sortierbar>
    <Zeile tue={tue} ziel="vitalfeld"><VitalFelder f={{ typ: 'zahl', aktiv: true }} /></Zeile>
    <p><small>«Von» und «bis» fangen Tippfehler ab: Werte ausserhalb werden abgelehnt. Es sind keine Normalwerte, also grosszügig wählen. Bereits erfasste Messungen bleiben, auch wenn ein Feld geändert oder gelöscht wird.</small></p>
  </>;
}
function VitalFelder({ f }) {
  const [typ, setTyp] = useState(f.typ);
  return <><input name="name" defaultValue={f.name} placeholder="Neuer Wert" aria-label="Name" required />
    <select name="typ" value={typ} onChange={(e) => setTyp(e.target.value)} aria-label="Art des Feldes">{Object.entries(VITALTYP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    {typ !== 'text' && <><input name="einheit" className="kurz" defaultValue={f.einheit} placeholder="Einheit" aria-label="Einheit" />
      <label>von <input name="min" type="number" step="any" defaultValue={f.min ?? ''} /></label><label>bis <input name="max" type="number" step="any" defaultValue={f.max ?? ''} /></label></>}
    <Anzeigen an={f.aktiv} /></>;
}

function Entlassungsgruende({ d, tue }) {
  const zeilen = (g) => <><input name="name" defaultValue={g.name} placeholder="Neuer Entlassungsgrund" aria-label="Name" required /><IconWahl start={g.icon} /><Anzeigen an={g.aktiv} /></>;
  return <>
    <p>Zur Auswahl beim Entlassen im Notfallzentrum, in dieser Reihenfolge. Ein falsch gewählter Grund lässt sich dort am geschlossenen Fall korrigieren.</p>
    <Sortierbar eintraege={d.entlassungsgruende} name={(g) => g.name} onOrdnen={(ids) => tue('entlassungsgrundOrdnen', { ids })}>
      {(g) => <Zeile key={stand(g)} tue={tue} ziel="entlassungsgrund" eintrag={g}>{zeilen(g)}</Zeile>}
    </Sortierbar>
    <Zeile tue={tue} ziel="entlassungsgrund">{zeilen({ icon: 'log-out', aktiv: true })}</Zeile>
    <p><small>Bereits verwendete Gründe lassen sich nicht löschen, nur ausblenden. Frühere Fälle zeigen sie weiterhin.</small></p>
  </>;
}

function Cevidb({ c, tue }) {
  const speichern = (ev) => { const b = felder(ev);
    if (c.aktiv && b.adresse.trim().replace(/\/$/, '') !== c.adresse && !confirm('Andere Cevi.DB verwenden? Die Gruppen-IDs unten gelten dann für die neue Cevi.DB und können dort anderen Gruppen gehören. Bleib angemeldet, bis das Login in einem privaten Fenster klappt.')) return;
    tue('cevidbSpeichern', b, 'Gespeichert. Bitte mit «prüfen» kontrollieren, ob die Gruppen stimmen.'); };
  return <div className="block cevidb"><h3>Verwendete Cevi.DB</h3>
    <form key={JSON.stringify(c)} onSubmit={speichern} autoComplete="off">
      <label>Adresse<input name="adresse" defaultValue={c.adresse} placeholder={c.server || 'https://db.cevi.ch'} /></label>
      <details><summary>Zugangsdaten für das Login</summary>
        <p>Jede Cevi.DB hat eigene Zugangsdaten. Man erhält sie dort mit einer OAuth-Applikation{c.rueckruf && <> und dieser Redirect-URI: <code>{c.rueckruf}</code></>}.</p>
        <label>Client-ID<input name="clientId" defaultValue={c.clientId} autoComplete="off" /></label>
        <label>Client Secret<input name="clientSecret" type="password" placeholder={c.aktiv ? 'unverändert' : ''} autoComplete="new-password" /></label></details>
      <button className="haupt">Prüfen und speichern</button></form>
    <p><small>{c.aktiv ? 'Das Login läuft über diese Adresse.' : 'Das Login ist hier nicht eingerichtet, die Adresse gilt nur für die Links.'} {c.server && (c.eigene ? `Leer lassen, um wieder ${c.server} vom Server zu übernehmen.` : 'Der Wert ist auf dem Server hinterlegt.')}</small></p>
  </div>;
}

function Rollen({ d, tue }) {
  const { adresse } = d.cevidb;
  return <>
    <Cevidb c={d.cevidb} tue={tue} />
    <div className="hinweis">Eine Änderung gilt ab der nächsten Anmeldung. Wer bereits angemeldet ist, behält Rolle und Bereiche bis zum Abmelden, höchstens 12 Stunden.{' '}
      {d.cevidb.server && adresse !== d.cevidb.server ? <>Die Gruppen in <code>CEVIDB_GROUP_ADMIN</code> gelten nur für {d.cevidb.server}, hier zählen allein die Einträge unten.</> : <>Die Gruppen in <code>CEVIDB_GROUP_ADMIN</code> auf dem Server erhalten immer die ganze Administration, auch ohne Eintrag hier.</>}</div>
    <p>Wer in der Cevi.DB einer dieser Gruppen angehört, erhält die Rolle im Einsatzleitsystem. Die Gruppen-ID steht in der Adresse der Gruppe, zum Beispiel {new URL(adresse).host}/groups/<b>1234</b>.
      Mit einer Cevi.DB-Rolle (z.B. «Mitglied») gilt die Zuordnung nur für Personen mit genau dieser Rolle in der Gruppe, sonst für alle.</p>
    {Object.entries(ROLLEN).map(([rolle, name]) => <div key={rolle} className={`block rolle-${rolle}`}><h3>{name}</h3>
      {rolle === 'admin' && <p>Die Häkchen bestimmen, welche Bereiche der Administration die Gruppe sieht und ändern darf. «System» ist Vollzugriff, denn dort werden die Rollen vergeben und Daten gelöscht. Gehört jemand zu mehreren Gruppen, gelten alle Bereiche zusammen.</p>}
      {d.zuordnungen.filter((z) => z.rolle === rolle).map((z) => <Zeile key={stand(z)} tue={tue} ziel="zuordnung" eintrag={z} name={z.gruppe_name} zusatz={{ rolle }}>
        <ZuordnungFelder z={z} /><a href={`${adresse}/groups/${z.gruppe_id}`} target="_blank" rel="noreferrer">prüfen</a>{rolle === 'admin' && <Bereichswahl start={z.bereiche} />}</Zeile>)}
      <Zeile tue={tue} ziel="zuordnung" zusatz={{ rolle }}><ZuordnungFelder z={{}} />{rolle === 'admin' && <Bereichswahl />}</Zeile>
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
  const lade = (variante) => (ev) => {
    const [datei] = ev.target.files;
    ev.target.value = '';
    if (!datei) return;
    const leser = new FileReader();
    leser.onload = () => sende('logoSpeichern', { variante, datei: leser.result });
    leser.readAsDataURL(datei);
  };
  return <>
    <p>Das Logo steht auf allen Seiten oben links, auch auf der Login-Seite. Möglich sind SVG, PNG, JPEG und WebP bis 500 KB.</p>
    <div className="logos">{[['hell', 'Helle Ansicht'], ['dunkel', 'Dunkle Ansicht']].map(([variante, name]) => <div key={variante}><h3>{name}</h3>
      <img className={`vorschau ${variante}`} src={`/api/logo/${variante}?a=${version}`} alt={`Logo, ${name}`} />
      <div className="zeile">
        <label className="knopf haupt">Logo ersetzen …<input type="file" accept=".svg,.png,.jpg,.jpeg,.webp" onChange={lade(variante)} /></label>
        {d.eigeneLogos.includes(variante) && <button onClick={() => sende('logoLoeschen', { variante })}>Standardlogo wiederherstellen</button>}
      </div></div>)}
    </div>
  </>;
}

/** Was sich in einem Teil aendert, zum Aufklappen. */
function Teil({ t, loeschen }) {
  const zahlen = [[t.neu, 'neu'], [t.geaendert, 'geändert'], [t.geloescht, 'gelöscht']].filter(([l]) => l.length).map(([l, was]) => `${l.length} ${was}`);
  if (t.reihenfolge) zahlen.push('Reihenfolge');
  const zeile = (wort, liste, klasse) => liste.length > 0 && <li className={klasse}><b>{wort}:</b> {liste.join(', ')}</li>;
  if (!zahlen.length && !t.fehlt.length && !t.bleibt.length) return <small>keine Änderung</small>;
  return <details><summary>{zahlen.join(', ') || 'keine Änderung'}{t.fehlt.length > 0 && ` · ${t.fehlt.length} nur hier`}{t.bleibt.length > 0 && ` · ${t.bleibt.length} bleibt`}</summary><ul>
    {zeile('Neu', t.neu)}{t.geaendert.map((g) => <li key={g.name}><b>{g.name}:</b> {g.was.join('; ')}</li>)}{t.reihenfolge && <li>Die Reihenfolge ändert sich.</li>}
    {zeile('Wird gelöscht', t.geloescht, 'fehlertext')}{zeile('Bleibt trotzdem', t.bleibt)}{!loeschen && zeile('Nur hier, bleibt', t.fehlt)}</ul></details>;
}

function Uebertragen({ d, tue }) {
  const [datei, setDatei] = useState(null), [aus, setAus] = useState([]), [loeschen, setLoeschen] = useState(false); // aus: abgewaehlte Teile
  const [vorschau, setVorschau] = useState(null), [fehler, setFehler] = useState(''), [laeuft, setLaeuft] = useState(false), [fertig, setFertig] = useState(false);
  const zeige = async (inhalt, ohne, weg, alle) => {
    setDatei(inhalt); setAus(ohne); setLoeschen(weg); setLaeuft(true); setFehler('');
    try { setVorschau({ ...await api('admin/einstellungenPruefen', { datei: inhalt, loeschen: weg, teile: alle?.filter((t) => !ohne.includes(t.teil)).map((t) => t.teil) }), gilt: true }); }
    catch (e) { setFehler(e.message); setVorschau((v) => v && { ...v, gilt: false }); }
    setLaeuft(false);
  };
  const waehle = async (ev) => {
    const [f] = ev.target.files;
    ev.target.value = '';
    if (!f) return;
    setVorschau(null); setDatei(null); setFertig(false);
    let inhalt;
    try { inhalt = JSON.parse(await f.text()); } catch { setFehler('Die Datei lässt sich nicht lesen.'); return; }
    await zeige(inhalt, [], false);
  };
  const alle = vorschau?.alle, aendert = vorschau?.gilt && vorschau.teile.some((t) => t.neu.length || t.geaendert.length || t.geloescht.length || t.reihenfolge);
  const weg = vorschau?.gilt ? vorschau.teile.reduce((n, t) => n + t.geloescht.length, 0) : 0;
  const einlesen = async () => {
    if (!confirm(`Einstellungen jetzt übernehmen?${weg ? ` ${weg} ${weg === 1 ? 'Eintrag wird' : 'Einträge werden'} gelöscht.` : ''} Das lässt sich nicht rückgängig machen.`)) return;
    setLaeuft(true);
    const r = await tue('einstellungenEinlesen', { datei, loeschen, teile: vorschau.teile.map((t) => t.teil), kennung: vorschau.kennung }, 'Einstellungen übernommen.');
    setLaeuft(false);
    if (r) { setVorschau(null); setDatei(null); setFertig(true); dispatchEvent(new Event('logo')); } else setVorschau({ ...vorschau, gilt: false });
  };
  return <>
    <p>Nimmt die Einstellungen aus diesem System in ein anderes mit, zum Beispiel vom Testsystem ins Live-System oder ins nächste Lager.</p>
    <h3>1. Hier exportieren</h3>
    <p><a className="knopf haupt" href="/api/admin/einstellungen" download>Einstellungen herunterladen</a></p>
    <p><small>Enthalten sind alle Seiten unter Einsatzmittel, Einsatzführung und Notfallzentrum, dazu Zeitraum und Logos. <b>Nicht enthalten</b> sind Einsätze, Patienten, Personenliste, Testdaten, Rollen, Cevi.DB und Telefone. Rollen und Telefone im anderen System neu einrichten. Die Lagerapotheke führt das Notfallzentrum selbst.</small></p>
    <h3>2. Im anderen System einlesen</h3>
    {d.testdaten ? <div className="hinweis">Hier sind Testdaten aktiv. Zum Einlesen zuerst unter <Link zu="/admin/testdaten">Testdaten</Link> entfernen.</div>
      : <p><label className="knopf">Datei wählen …<input type="file" accept=".json,application/json" onChange={waehle} disabled={laeuft} /></label> <small>Zuerst kommt eine Vorschau, geändert wird noch nichts.</small></p>}
    {fehler && <div className="fehler" role="alert">{fehler}</div>}
    {fertig && !datei && !fehler && <p>Bitte die Einheiten und Räume kurz kontrollieren.</p>}
    {alle && <div className="vorschau-einstellungen">
      <h3>Vorschau</h3>
      {vorschau.erstellt && !isNaN(new Date(vorschau.erstellt)) && <p>Datei vom {new Date(vorschau.erstellt).toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' })}. Übernommen wird, was angekreuzt ist.</p>}
      {alle.map((a, i) => { const t = vorschau.teile.find((x) => x.teil === a.teil); return <div key={a.teil}>{a.bereich !== alle[i - 1]?.bereich && <h4>{a.bereich}</h4>}
        <div className="teil"><label><input type="checkbox" checked={!aus.includes(a.teil)} disabled={laeuft} onChange={() => zeige(datei, aus.includes(a.teil) ? aus.filter((x) => x !== a.teil) : [...aus, a.teil], loeschen, alle)} /> {a.name}</label>
          {aus.includes(a.teil) ? <small>wird nicht übernommen</small> : t && vorschau.gilt && <Teil t={t} loeschen={loeschen} />}</div></div>; })}
      <p><label><input type="checkbox" checked={loeschen} disabled={laeuft} onChange={() => zeige(datei, aus, !loeschen, alle)} /> <b>Auch löschen, was nicht in der Datei steht</b></label><br />
        <small>Ohne Häkchen bleiben diese Einträge («nur hier»). Was gerade gebraucht wird, bleibt in jedem Fall.</small></p>
      <div className="zeile"><button className="haupt" disabled={laeuft || !aendert} onClick={einlesen}>{laeuft ? 'Einen Moment …' : 'Übernehmen …'}</button>
        <button disabled={laeuft} onClick={() => { setVorschau(null); setDatei(null); setFehler(''); }}>Abbrechen</button>
        {vorschau.gilt && !aendert && <span>Alles ist schon gleich.</span>}</div></div>}
  </>;
}

const UMFANG = {
  einsatzdaten: ['Einsatz- und Patientendaten', 'Einsätze, Notrufe, Journal, Patienten, Behandlungsprotokolle und Fotos. Einheiten, Einstellungen und die Personenliste zu den Armbändern bleiben.'],
  alles: ['Sämtliche Daten', 'Zusätzlich die Personenliste, alle Einheiten, Räume, eigenen Logos und die Lagerapotheke. Typen, Status, Einsatzmaske, Stichwörter, Arten, Abschlussarten, Sichtungsstufen, Vitalwerte und Entlassungsgründe gehen auf die Startwerte zurück. Rollenzuordnung und Arzneimittelverzeichnis bleiben.'],
};
const BESTAND = { einsaetze: 'Einsätze', notrufe: 'Notrufe', journal: 'Journaleinträge', patienten: 'Patienten' };

function Loeschen({ tue }) {
  const [umfang, setUmfang] = useState('einsatzdaten');
  const [code, setCode] = useState(null);
  const bestaetigen = async (ev) => {
    const r = await tue('datenLoeschen', { ...felder(ev), codeId: code.id }, 'Daten gelöscht.');
    setCode(null); // ein Code gilt fuer genau einen Versuch
    if (r) dispatchEvent(new Event('logo'));
  };
  if (!code) return <form className="loeschen" onSubmit={async (ev) => { ev.preventDefault(); setCode(await tue('loeschcode', { umfang }, '')); }}>
    <p>Löscht Daten endgültig, zum Beispiel nach einer Übung. Vorher eine Sicherung der Datenbank anlegen, falls etwas aufbewahrt werden muss. Auch Tagesrapport und Gesamtstatistik sind danach leer, also zuerst als PDF speichern.</p>
    {Object.entries(UMFANG).map(([k, [name, text]]) => <label key={k} className="umfang">
      <input type="radio" name="umfang" checked={umfang === k} onChange={() => setUmfang(k)} /><span><b>{name}</b><small>{text}</small></span></label>)}
    <button>Weiter …</button>
  </form>;
  const zahlen = code.umfang === 'alles' ? { ...BESTAND, personen: 'Personen zu Armbändern', einheiten: 'Einheiten', raeume: 'Räume' } : BESTAND;
  return <form className="loeschen" onSubmit={bestaetigen}>
    <h3>{UMFANG[code.umfang][0]} endgültig löschen</h3>
    {code.bestand.laufend > 0 && <div className="fehler" role="alert"><b>Achtung, noch laufende Einsätze: {code.bestand.laufend}.</b> Auch sie werden gelöscht.</div>}
    <dl>{Object.entries(zahlen).map(([k, name]) => <div key={k}><dt>{name}</dt><dd>{code.bestand[k]}</dd></div>)}</dl>
    <label><input type="checkbox" name="verstanden" required /> Ich habe verstanden, dass sich das nicht rückgängig machen lässt.</label>
    <p>Zur Bestätigung diesen Code abtippen, er gilt 5 Minuten:</p>
    <div className="zeile"><span className="sicherheitscode">{code.code}</span>
      <input name="code" aria-label="Code abtippen" autoComplete="off" maxLength="6" required onPaste={(ev) => ev.preventDefault()} /></div>
    <div className="zeile"><button type="button" onClick={() => setCode(null)}>Abbrechen</button><button className="gefahr">Endgültig löschen</button></div>
  </form>;
}
