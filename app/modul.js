'use client';
import { useEffect } from 'react';
import { MODULE, START, nummer, passt, teile, vonFrueher } from '../lib/adressen.js';
import { ROLLEN } from '../lib/konstanten.js';
import Admin from './admin.js';
import { gehe, useAdresse } from './adresse.js';
import { Anmeldung, useMe } from './anmeldung.js';
import { api } from './daten.js';
import EZ from './ez.js';
import { Kopf } from './kopf.js';
import { Windknopf } from './wind.js';
import NFZ from './nfz.js';
import { FalscheRolle, Rollenwechsel } from './zugang.js';

/** Alle Module unter einer Oberflaeche. Die Adresse waehlt das Modul, die Rolle entscheidet, ob es sichtbar ist (lib/adressen.js). */
export default function Modul() {
  const [me, laden] = useMe();
  const adresse = useAdresse();
  const [name, unterseite] = teile(adresse);
  const modul = MODULE[name];
  // Die Startseite fuehrt weiter: zuerst alte Lesezeichen, sonst zum Modul der Rolle
  useEffect(() => {
    if (adresse !== '/') return;
    const ziel = vonFrueher(location.hash) ?? START[me?.rolle];
    if (ziel) gehe(ziel, true);
  }, [adresse, me]);
  if (!me || !adresse || (me.rolle && !modul)) return null;

  // Wer beim Anmelden eine andere Rolle waehlt, als die Seite braucht, kommt zur Startseite dieser Rolle
  const angemeldet = (rolle) => { if (!passt(adresse, rolle)) gehe(START[rolle], true); return laden(); };
  if (!me.rolle) return <><Kopf titel="Einsatzleitsystem" /><Anmeldung me={me} laden={angemeldet} rollen={modul?.rollen} /></>;

  const darf = modul.rollen.includes(me.rolle), dispatch = name === 'einsatzzentrale';
  const hilfe = !darf ? undefined : dispatch ? me.rolle : name === 'admin' ? `admin/${unterseite ?? ''}` : `nfz/${name === 'notfallzentrum' ? 'aufnahme' : name}`;
  return (<>
    <Kopf titel={ROLLEN[me.rolle]} fenster={darf ? modul.titel : undefined} hilfe={hilfe}>
      {dispatch && darf && <><Windknopf /><button onClick={() => window.open('/karte', 'els-karte', 'width=1100,height=800')}>Karte öffnen</button>
        <button onClick={() => window.open('/wallboard', 'els-wallboard', 'width=1400,height=850')}>Wallboard</button> <button onClick={() => window.open('/rapport', 'els-rapport', 'width=1200,height=900')}>Tagesrapport</button></>}
      {me.rolle === 'nfz' && <a href="/foto" target="_blank" rel="noreferrer">Foto-Seite für Smartphones</a>} {me.name} <Rollenwechsel me={me} />
      <button onClick={async () => { await api('logout', {}); await laden(); gehe('/', true); }}>Abmelden</button></Kopf>
    {!darf ? <FalscheRolle me={me} rollen={modul.rollen} laden={laden} />
      : dispatch ? <EZ key={me.rolle} nurLesen={me.rolle === 'leitung'} nr={nummer(adresse)} />
      : name === 'admin' ? <Admin wahl={unterseite} /> : <NFZ seite={name} fallId={nummer(adresse)} />}
  </>);
}
