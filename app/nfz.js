'use client';
import { useEffect, useState } from 'react';
import Aufnahme from './aufnahme.js';
import Behandlung from './behandlung.js';
import Lagerapotheke from './lagerapotheke.js';
import { useDaten } from './daten.js';
import { Icon } from './lucide.js';
import { anwesend, freiePlaetze, wartende } from './nfz-teile.js';

const summe = (zahlen) => zahlen.reduce((a, b) => a + b, 0);

/** Drei Seiten: Empfang und Raumuebersicht, Behandlung, Lagerapotheke. Die Seite steht in der Adresse, so kann jeder Arbeitsplatz seine offen haben. */
export default function NFZ() {
  const [d, tue, meldung] = useDaten('nfz/uebersicht');
  const [ort, setOrt] = useState(['aufnahme']);
  const [anmeldung, setAnmeldung] = useState(null); // eingetroffen, aber noch nicht aufgenommen; bleibt beim Seitenwechsel gewaehlt
  useEffect(() => {
    const lies = () => setOrt(location.hash.slice(1).split('/'));
    lies();
    addEventListener('hashchange', lies);
    return () => removeEventListener('hashchange', lies);
  }, []);
  if (!d) return <p>{meldung || 'Lade …'}</p>;
  const seite = ['behandlung', 'lagerapotheke'].includes(ort[0]) ? ort[0] : 'aufnahme';
  const oeffnen = (id) => { location.hash = id ? `behandlung/${id}` : 'behandlung'; };

  const da = anwesend(d), wartend = wartende(d);
  const plaetze = summe(d.raeume.map((r) => r.plaetze)), frei = summe(d.raeume.map((r) => freiePlaetze(d, r)));
  const auslastung = plaetze ? ((plaetze - frei) * 100) / plaetze : 0;
  const ampel = !plaetze ? '' : !frei || auslastung >= d.auslastung.rot ? 'rot' : auslastung >= d.auslastung.gelb ? 'gelb' : 'gruen';
  return <>
    <div className="nfz-leiste">
      <nav aria-label="Notfallzentrum">
        <a href="#aufnahme" aria-current={seite === 'aufnahme' ? 'page' : undefined}><Icon name="door-open" /> Aufnahme und Räume</a>
        <a href="#behandlung" aria-current={seite === 'behandlung' ? 'page' : undefined}><Icon name="stethoscope" /> Behandlung</a>
        <a href="#lagerapotheke" aria-current={seite === 'lagerapotheke' ? 'page' : undefined}><Icon name="pill-bottle" /> Lagerapotheke</a></nav>
      <div className="kennzahlen">
        <span title="Von der EZ angemeldet, noch nicht eingetroffen"><Icon name="ambulance" /> <b>{d.angemeldet.length}</b> unterwegs</span>
        <span><Icon name="armchair" /> <b>{wartend.length}</b> wartend</span>
        <span><Icon name="stethoscope" /> <b>{da.length - wartend.length}</b> in Behandlung</span>
        <span className={`auslastung ${ampel}`}><b>{frei}</b> von {plaetze} Plätzen frei{plaetze > 0 && ` · ${Math.floor(auslastung)} % ausgelastet`}</span></div>
    </div>
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    {seite === 'lagerapotheke' ? <Lagerapotheke /> : seite === 'behandlung' ? <Behandlung d={d} tue={tue} oeffnen={oeffnen} fallId={Number(ort[1]) || null} anmeldung={anmeldung} setAnmeldung={setAnmeldung} />
      : <Aufnahme d={d} tue={tue} oeffnen={oeffnen} anmeldung={anmeldung} setAnmeldung={setAnmeldung} />}
  </>;
}
