'use client';
import { einsatzId } from '../lib/konstanten.js';
import { anzeige, einsaetzeZu, rufnummer } from '../lib/telefon.js';
import { uhr } from './daten.js';
import { Icon } from './lucide.js';

const STAND = { klingelt: () => 'klingelt', verbunden: (a) => `im Gespräch, ${a.platz}`, beendet: (a) => `beendet, ${a.platz}`, verpasst: () => 'verpasst' };
const Stand = ({ a }) => <span className={`anrufstand an-${a.stand}`}>{STAND[a.stand](a)}</span>;
const Zeile = ({ a, children }) => <div className="anrufzeile"><Icon name="phone" /> <b>{anzeige(a.nummer)}</b> <Stand a={a} /> <small>{uhr(a.beginn)}</small>{children}</div>;

/** Laufende Einsaetze, bei denen diese Nummer schon vorkommt, dazu der gerade geoeffnete. */
export function ziele(d, nummer, offen) {
  const laufend = d.einsaetze.filter((e) => !e.geschlossen), ids = einsaetzeZu(nummer, [...d.weitereNotrufe, ...d.ersteNotrufe], d.anrufe, laufend.map((e) => e.id));
  return laufend.filter((e) => ids.includes(e.id) || e.id === offen?.id);
}

const offene = (d) => d.anrufe.filter((a) => !a.einsatz_id && !a.erledigt);
/** Anrufe zu einem wartenden Notruf aus der App. Sie kommen mit ihm zum Einsatz. */
export const AnrufeZumNotruf = ({ d, n }) => { const nummer = rufnummer(n.telefon);
  return nummer && offene(d).filter((a) => a.nummer === nummer).slice(0, 3).map((a) => <Zeile key={a.id} a={a} />); };

/** Anrufe, um die sich jemand kuemmern muss. Mehrere derselben Nummer sind eine Karte. */
export function Anrufe({ d, offen, nurLesen, tue, waehle, eroeffne }) {
  const erwartet = d.notrufe.map((n) => rufnummer(n.telefon)).filter(Boolean);
  const neue = offene(d).filter((a, i, l) => !erwartet.includes(a.nummer) && (!a.nummer || l.findIndex((x) => x.nummer === a.nummer) === i));
  // Zu einem Einsatz: solange das Gespraech laeuft, oder verpasst und seither nicht wieder angerufen
  const zugeordnet = d.anrufe.filter((a) => a.einsatz_id && !a.erledigt && (['klingelt', 'verbunden'].includes(a.stand)
    || (a.stand === 'verpasst' && d.einsaetze.some((e) => e.id === a.einsatz_id && !e.geschlossen) && !(a.nummer && d.anrufe.some((x) => x.id > a.id && x.nummer === a.nummer)))));
  if (!neue.length && !zugeordnet.length) return null;
  return <section className="anrufe"><h2>Anrufe ({neue.length + zugeordnet.length})</h2>
    {neue.map((a) => { const anzahl = a.nummer ? offene(d).filter((x) => x.nummer === a.nummer).length : 1;
      return <div key={a.id} className={`karte anruf an-${a.stand}`}><Zeile a={a}>{anzahl > 1 && <small> · {anzahl} Anrufe</small>}</Zeile>
        {!nurLesen && <div className="zeile"><button className="haupt" onClick={() => eroeffne(a)}>Einsatz eröffnen</button>
          {ziele(d, a.nummer, offen).map((e) => <button key={e.id} onClick={() => tue('ez/anrufZuordnen', { anrufId: a.id, einsatzId: e.id })}>Gehört zu {einsatzId(e.id)} {e.stichwort}</button>)}
          <button onClick={() => tue('ez/anrufErledigen', { anrufId: a.id })}>Kein Einsatz</button></div>}</div>; })}
    {zugeordnet.map((a) => { const e = d.einsaetze.find((x) => x.id === a.einsatz_id);
      return <div key={a.id} className={`karte anruf an-${a.stand}`}><Zeile a={a} />
        {a.automatisch && <div>Gleiche Nummer wie bei {einsatzId(e.id)} {e.stichwort}</div>}
        <div className="zeile"><button onClick={() => waehle(e.id)}>{einsatzId(e.id)} öffnen</button>
          {!nurLesen && a.stand === 'verpasst' && <button onClick={() => tue('ez/anrufErledigen', { anrufId: a.id })}>Erledigt</button>}
          {!nurLesen && !e.geschlossen && <button onClick={() => tue('ez/anrufLoesen', { anrufId: a.id, einsatzId: e.id })}>Gehört nicht dazu</button>}</div></div>; })}
  </section>;
}

export function AnrufeZumEinsatz({ d, e, nurLesen, tue }) {
  const liste = d.anrufe.filter((a) => a.einsatz_id === e.id);
  return liste.length > 0 && <div className="einsatzanrufe"><h3>Anrufe zu diesem Einsatz ({liste.length})</h3>
    {liste.map((a) => <Zeile key={a.id} a={a}>{!nurLesen && !e.geschlossen && <button title="Der Anruf ist wieder offen" onClick={() => tue('ez/anrufLoesen', { anrufId: a.id, einsatzId: e.id })}><Icon name="undo-2" /> Rückgängig</button>}</Zeile>)}</div>;
}
