'use client';
import { useEffect, useRef, useState } from 'react';
import { Anmeldung, useMe } from '../anmeldung.js';
import { FotoErfassen } from '../bildwahl.js';
import { api, felder, useDaten } from '../daten.js';
import { Kopf } from '../kopf.js';
import { Icon } from '../lucide.js';
import { Sichtungszeichen, anwesend, besuch, fallZu, patientId, person } from '../nfz-teile.js';

/** Fuer das Smartphone: Armband scannen, Person pruefen, Foto machen. Zeigt nichts aus dem Protokoll. */
export default function FotoSeite() {
  const [me, laden] = useMe();
  if (!me) return null;
  return <div className="handy"><Kopf titel="Foto">{me.rolle && <button onClick={async () => { await api('logout', {}); laden(); }}>Abmelden</button>}</Kopf>
    {!me.rolle ? <Anmeldung me={me} laden={laden} rolle="nfz" />
      : me.rolle !== 'nfz' ? <main className="zwei"><section><p>Fotos kann nur das Notfallzentrum erfassen.</p></section></main> : <Erfassen />}</div>;
}

function Erfassen() {
  const [d, tue, meldung] = useDaten('nfz/uebersicht', 5000);
  const [id, setId] = useState(null);
  const [hinweis, setHinweis] = useState('');
  const [suche, setSuche] = useState(false); // der Leser des Telefons laeuft
  const daten = useRef();
  daten.current = d;
  const abbruch = useRef();
  const stopp = () => { abbruch.current?.abort(); setSuche(false); };
  useEffect(() => () => abbruch.current?.abort(), []);

  const band = (uid) => {
    const fall = fallZu(daten.current, uid);
    if (fall && !fall.geschlossen) { setId(fall.id); setHinweis(''); stopp(); }
    else setHinweis(fall ? `${fall.name} ist entlassen. Den Fall zuerst weiterführen.` : 'Zu diesem Armband läuft kein Fall. Bitte zuerst aufnehmen.');
  };
  const scanne = async () => {
    setHinweis('');
    abbruch.current = new AbortController();
    try {
      const leser = new NDEFReader();
      leser.onreading = (ev) => band(ev.serialNumber);
      leser.onreadingerror = () => setHinweis('Armband nicht lesbar, bitte nochmals hinhalten.');
      await leser.scan({ signal: abbruch.current.signal });
      setSuche(true);
    } catch (e) { setHinweis(e.name === 'NotAllowedError' ? 'NFC ist nicht erlaubt. Bitte in den Browser-Einstellungen für diese Seite freigeben.' : 'NFC ist nicht verfügbar oder ausgeschaltet.'); }
  };
  if (!d) return <p>{meldung || 'Lade …'}</p>;
  const p = d.patienten.find((x) => x.id === id && !x.geschlossen);
  const nfc = 'NDEFReader' in window;
  return <main className="zwei">
    {meldung && <div className="fehler" role="alert">{meldung}</div>}
    {p ? <section>
      <p>Richtige Person?</p>
      <h2 className="fotoname">{p.name}</h2><p>{[patientId(p.id), person(p), besuch(p)].filter(Boolean).join(' · ')}</p>
      <FotoErfassen key={p.id} gross speichern={(body) => tue('nfz/foto', { ...body, patientId: p.id })} />
      <button className="weiter" onClick={() => setId(null)}>Andere Person</button></section>
    : <section>
      {nfc ? <button className="haupt scannen" onClick={suche ? stopp : scanne}><Icon name="nfc" /> {suche ? 'Telefon an das Armband halten … (abbrechen)' : 'Armband scannen'}</button>
        : <p>Dieses Gerät kann Armbänder nicht direkt im Browser lesen. Bitte die Person in der Liste wählen.</p>}
      {hinweis && <p className="hinweis" role="alert">{hinweis}</p>}
      <h2>Oder Person wählen</h2>
      {anwesend(d).map((x) => <button key={x.id} className={`patient listenzeile ${x.sichtung}`} onClick={() => { stopp(); setHinweis(''); setId(x.id); }}>
        <Sichtungszeichen x={x} /><span><b>{x.name}</b> <small>{patientId(x.id)}</small><br />{d.raeume.find((r) => r.id === x.raum_id)?.name ?? 'Wartezimmer'}</span></button>)}
      {!anwesend(d).length && <p>Niemand ist aufgenommen.</p>}
      <details><summary>Armbandnummer eintippen</summary><form onSubmit={(ev) => band(felder(ev).uid)}><input name="uid" className="breit" placeholder="z.B. 04A1B2C3D4E5F6" aria-label="Armbandnummer" autoComplete="off" required /><button>Suchen</button></form></details>
    </section>}
  </main>;
}
