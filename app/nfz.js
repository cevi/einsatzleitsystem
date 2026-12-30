'use client';
import { useEffect, useState } from 'react';
import Aufnahme from './aufnahme.js';
import Behandlung from './behandlung.js';
import { useDaten } from './daten.js';
import { Icon } from './lucide.js';
import { anwesend, freiePlaetze, wartende } from './nfz-teile.js';

const summe = (zahlen) => zahlen.reduce((a, b) => a + b, 0);

/** Zwei Seiten: Empfang und Raumuebersicht, daneben die Behandlung. Die Seite steht in der Adresse, so kann jeder Arbeitsplatz seine offen haben. */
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
  const behandlung = ort[0] === 'behandlung';
  const oeffnen = (id) => { location.hash = id ? `behandlung/${id}` : 'behandlung'; };

  const da = anwesend(d), wartend = wartende(d);
  const plaetze = summe(d.raeume.map((r) => r.plaetze)), frei = summe(d.raeume.map((r) => freiePlaetze(d, r)));
  const auslastung = plaetze ? ((plaetze - frei) * 100) / plaetze : 0;
  const ampel = !plaetze ? '' : !frei || auslastung >= d.auslastung.rot ? 'rot' : auslastung >= d.auslastung.gelb ? 'gelb' : 'gruen';
  return <>
    <div className="nfz-leiste">
      <nav aria-label="Notfallzentrum">
        <a href="#aufnahme" aria-current={behandlung ? undefined : 'page'}><Icon name="door-open" /> Aufnahme und Räume</a>
        <a href="#behandlung" aria-current={behandlung ? 'page' : undefined}><Icon name="stethoscope" /> Behandlung</a></nav>
      <div className="kennzahlen">
        <span title="Von der EZ angemeldet, noch nicht eingetroffen"><Icon name="ambulance" /> <b>{d.angemeldet.length}</b> unterwegs</span>
        <span><Icon name="armchair" /> <b>{wartend.length}</b> wartend</span>
        <span><Icon name="stethoscope" /> <b>{da.length - wartend.length}</b> in Behandlung</span>
        <span className={`auslastung ${ampel}`}><b>{frei}</b> von {plaetze} Plätzen frei{plaetze > 0 && ` · ${Math.floor(auslastung)} % ausgelastet`}</span></div>
    </div>
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    {behandlung ? <Behandlung d={d} tue={tue} oeffnen={oeffnen} fallId={Number(ort[1]) || null} anmeldung={anmeldung} setAnmeldung={setAnmeldung} />
      : <Aufnahme d={d} tue={tue} oeffnen={oeffnen} anmeldung={anmeldung} setAnmeldung={setAnmeldung} />}
  </>;
}
