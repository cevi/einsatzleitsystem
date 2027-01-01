'use client';
import { useState } from 'react';
import { gesperrt } from '../lib/konstanten.js';
import { Link, gehe } from './adresse.js';
import Aufnahme from './aufnahme.js';
import Behandlung from './behandlung.js';
import Lagerapotheke from './lagerapotheke.js';
import { useDaten } from './daten.js';
import { Icon } from './lucide.js';
import { anwesend, freiePlaetze, wartende } from './nfz-teile.js';

const summe = (zahlen) => zahlen.reduce((a, b) => a + b, 0);

/** Drei Seiten mit eigener Adresse: Empfang und Raumuebersicht (/notfallzentrum), Behandlung (/behandlung/12) und Lagerapotheke. So kann jeder Arbeitsplatz seine offen haben. */
export default function NFZ({ seite, fallId }) {
  const [d, tue, meldung] = useDaten('nfz/uebersicht');
  const [anmeldung, setAnmeldung] = useState(null); // eingetroffen, aber noch nicht aufgenommen; bleibt beim Seitenwechsel gewaehlt
  if (!d) return <p>{meldung || 'Lade …'}</p>;
  const oeffnen = (id) => gehe(id ? `/behandlung/${id}` : '/behandlung');

  const da = anwesend(d), wartend = wartende(d);
  const zaehlen = d.raeume.filter((r) => r.zaehlt), ohne = [...new Set(d.raeume.filter((r) => !r.zaehlt).map((r) => r.typ))];
  const plaetze = summe(zaehlen.map((r) => r.plaetze)), frei = summe(zaehlen.map((r) => freiePlaetze(d, r)));
  const auslastung = plaetze ? ((plaetze - frei) * 100) / plaetze : 0;
  const ampel = !plaetze ? '' : !frei || auslastung >= d.auslastung.rot ? 'rot' : auslastung >= d.auslastung.gelb ? 'gelb' : 'gruen';
  return <>
    <div className="nfz-leiste">
      <nav aria-label="Notfallzentrum">
        <Link zu="/notfallzentrum" aria-current={seite === 'notfallzentrum' ? 'page' : undefined}><Icon name="door-open" /> Aufnahme und Räume</Link>
        <Link zu="/behandlung" aria-current={seite === 'behandlung' ? 'page' : undefined}><Icon name="stethoscope" /> Behandlung</Link>
        {d.kompetenzen.medikamente && <Link zu="/lagerapotheke" aria-current={seite === 'lagerapotheke' ? 'page' : undefined}><Icon name="pill-bottle" /> Lagerapotheke</Link>}</nav>
      <div className="kennzahlen">
        <span title="Von der EZ angemeldet, noch nicht eingetroffen"><Icon name="ambulance" /> <b>{d.angemeldet.length}</b> unterwegs</span>
        <span><Icon name="armchair" /> <b>{wartend.length}</b> wartend</span>
        <span><Icon name="stethoscope" /> <b>{da.length - wartend.length}</b> in Behandlung</span>
        <span className={`auslastung ${ampel}`} title={ohne.length ? `Ohne ${ohne.join(', ')}` : undefined}><b>{frei}</b> von {plaetze} Plätzen frei{plaetze > 0 && ` · ${Math.floor(auslastung)} % ausgelastet`}</span></div>
    </div>
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    {seite === 'lagerapotheke' ? (d.kompetenzen.medikamente ? <Lagerapotheke /> : <section className="leer"><p>{gesperrt('medikament', d.kompetenzen)}.</p></section>) : seite === 'behandlung' ? <Behandlung d={d} tue={tue} oeffnen={oeffnen} fallId={fallId} anmeldung={anmeldung} setAnmeldung={setAnmeldung} />
      : <Aufnahme d={d} tue={tue} oeffnen={oeffnen} anmeldung={anmeldung} setAnmeldung={setAnmeldung} />}
  </>;
}
