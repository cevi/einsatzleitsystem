'use client';
import { useState } from 'react';
import { normal, suchwoerter } from '../lib/medikament.js';
import { Mittel, Mittelsuche } from './arzneimittel.js';
import { felder, uhr, useDaten } from './daten.js';

const datum = (t) => new Date(t).toLocaleDateString('de-CH', { timeZone: 'Europe/Zurich' });

/** Was im Lager vorhanden ist. Das Personal fuehrt die Liste selbst, sie steht bei der Medikamentenabgabe zuoberst. */
export default function Lagerapotheke() {
  const [d, tue, meldung] = useDaten('nfz/lagerapotheke', 10_000);
  const [suche, setSuche] = useState('');
  const [neu, setNeu] = useState(null); // eben aufgenommen
  if (!d) return <p>{meldung || 'Lade …'}</p>;
  const nehmeAuf = async (body, name) => { const r = await tue('nfz/lagerNeu', body); if (r) { setSuche(''); setNeu({ id: r.id, name }); } return r; };
  const woerter = suchwoerter(suche);
  const liste = d.lager.filter((l) => { const text = normal(`${l.name} ${l.wirkstoff} ${l.staerke} ${l.bemerkung}`); return woerter.every((w) => text.includes(w)); });
  const { stand, geprueft, fehler, anzahl } = d.verzeichnis;

  return <>
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    <main className="zwei apotheke">
      <div>
        <section><h2>Medikament aufnehmen</h2>
          <Mittelsuche nurVerzeichnis stand={d.lager.map((l) => l.id).join()} waehle={(m) => nehmeAuf({ arzneimittelId: m.id }, m.name)} />
          <details><summary>Nicht im Verzeichnis?</summary>
            <form onSubmit={async (ev) => { const f = ev.target, b = felder(ev); if (await nehmeAuf(b, b.name)) f.reset(); }}>
              <input name="name" className="breit" placeholder="Name, z.B. Elotrans" aria-label="Name des Medikaments" maxLength="200" required />
              <input name="wirkstoff" className="breit" placeholder="Wirkstoff" aria-label="Wirkstoff" maxLength="200" />
              <input name="staerke" className="breit" placeholder="Stärke, z.B. 500 mg" aria-label="Stärke" maxLength="60" />
              <label><input type="checkbox" name="betaeubungsmittel" /> Betäubungsmittel</label>
              <button className="haupt">Aufnehmen</button></form></details>
        </section>
        <section><h2>Arzneimittelverzeichnis</h2>
          {stand ? <p>{anzahl.toLocaleString('de-CH')} zugelassene Arzneimittel, Stand {datum(stand)}.<br />Quelle: Swissmedic.</p> : <p>Noch nicht geladen. Bis dahin lassen sich eigene Einträge erfassen.</p>}
          {geprueft && <small>Zuletzt abgeglichen: {uhr(geprueft).slice(0, -3)}</small>}
          {fehler && <p className="hinweis">Der letzte Abgleich hat nicht geklappt: {fehler}. {stand ? 'Es gilt der bisherige Stand, das' : 'Das'} System versucht es von selbst wieder.</p>}
        </section>
      </div>
      <section><h2>Lagerapotheke ({d.lager.length})</h2>
        {neu && d.lager.some((l) => l.id === neu.id) && <p className="erfolg" role="status">«{neu.name}» ist aufgenommen. Stärke und Lagerort lassen sich in der Zeile ergänzen.</p>}
        {!d.lager.length ? <p>Noch leer. Links suchen und anklicken, was im Lager vorhanden ist.</p>
          : <input className="suche" type="search" value={suche} onChange={(ev) => setSuche(ev.target.value)} placeholder="In der Lagerapotheke suchen" aria-label="In der Lagerapotheke suchen" />}
        {d.lager.length > 0 && !liste.length && <p>Nichts gefunden.</p>}
        {liste.map((l) => <form key={`${l.id}-${l.geaendert}`} className={`lagerzeile ${l.id === neu?.id ? 'wahl' : ''}`} onSubmit={(ev) => tue('nfz/lagerSpeichern', { ...felder(ev), id: l.id })}>
          <span title={`Geändert ${uhr(l.geaendert)} von ${l.geaendert_von}`}><Mittel m={{ ...l, lager: true, staerke: '', bemerkung: '' }} /></span>
          <input name="staerke" defaultValue={l.staerke} placeholder={/\d/.test(l.name) ? 'Stärke' : 'Stärke fehlt'} aria-label={`Stärke ${l.name}`} maxLength="60" />
          <input name="bemerkung" defaultValue={l.bemerkung} placeholder="Lagerort oder Bemerkung" aria-label={`Bemerkung ${l.name}`} maxLength="200" />
          <label><input type="checkbox" name="vorraetig" defaultChecked={l.vorraetig} /> vorrätig</label>
          <button>Speichern</button>
          <button type="button" onClick={() => confirm(`«${l.name}» aus der Lagerapotheke entfernen? Frühere Abgaben bleiben im Protokoll.`) && tue('nfz/lagerEntfernen', { id: l.id })}>Entfernen</button></form>)}
      </section>
    </main>
  </>;
}
