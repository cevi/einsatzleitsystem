'use client';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { teile } from '../../../lib/adressen.js';
import { AUSGANGSLAGE, FILME } from '../../../lib/anleitungen.js';
import { imFilm } from '../../adresse.js';
import { abschotten, beispielserver } from '../beispiel.js';
import { regie } from '../regie.js';

const SEITEN = {
  karte: dynamic(() => import('../../karte/page.js'), { ssr: false }),
  foto: dynamic(() => import('../../foto/page.js'), { ssr: false }),
  wind: dynamic(() => import('../../wind/page.js'), { ssr: false }),
  uebergabe: dynamic(() => import('../../uebergabe/page.js'), { ssr: false }),
};
const Modul = dynamic(() => import('../../modul.js'), { ssr: false });

/** Ein Film: die echte Seite mit einem Beispiel-Server im Browser. Vom echten Server liest sie nichts und schreibt auch nichts. */
export default function Film() {
  const [film, setFilm] = useState(null);
  useEffect(() => {
    const p = new URLSearchParams(location.search), t = FILME.find((x) => x.pfad === p.get('thema'));
    if (!t) return;
    const { rolle, adresse, wahl, vorher = [] } = t.film, [seite] = teile(adresse);
    const server = beispielserver(rolle, { ez: 'Eva', leitung: 'Lena', nfz: 'Nina', admin: 'Adi' }[rolle]);
    server.vorbereiten([...AUSGANGSLAGE, ...vorher]);
    abschotten(server, { wahl, takt: seite !== 'karte' });
    imFilm(adresse);
    setFilm({ seite }); // erst jetzt darf die Seite ihre Daten holen

    let steht = p.has('steht');
    const melde = (m) => parent.postMessage({ film: m }, location.origin);
    addEventListener('message', (ev) => { if (ev.origin === location.origin && 'pause' in Object(ev.data)) steht = ev.data.pause; });
    const spiele = regie({ tempo: Number(p.get('tempo') ?? 1), pause: () => steht, ereignis: server.antworte });
    spiele(t.schritte, { ab: Number(p.get('ab') ?? 0), melde }).catch((e) => melde({ fehler: e.message }));
  }, []);
  const Seite = film && (SEITEN[film.seite] ?? Modul);
  return Seite ? <Seite /> : null;
}
