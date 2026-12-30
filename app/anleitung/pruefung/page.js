'use client';
import { useEffect, useState } from 'react';
import { FILME } from '../../../lib/anleitungen.js';
import { Kopf } from '../../kopf.js';

/** Spielt alle Filme ohne Wartezeit durch. Nach Aenderungen an der Oberflaeche zeigt sich hier, welche Anleitung nicht mehr stimmt. */
export default function Pruefung() {
  const [ergebnisse, setErgebnisse] = useState([]);
  const film = FILME[ergebnisse.length];
  useEffect(() => {
    if (!film) return;
    const fertig = (r) => setErgebnisse((alle) => [...alle, { pfad: film.pfad, text: r }]);
    const hoere = ({ data }) => { if (data?.film?.ende) fertig('ok'); else if (data?.film?.fehler) fertig(data.film.fehler); };
    addEventListener('message', hoere);
    const t = setTimeout(() => fertig('Zeit abgelaufen'), 30_000);
    return () => { removeEventListener('message', hoere); clearTimeout(t); };
  }, [film]);
  const falsch = ergebnisse.filter((r) => r.text !== 'ok');
  return <><Kopf titel="Anleitungen prüfen" hilfe={null} /><main className="blatt"><section>
    <p role="status" data-fertig={!film}>{film ? `Prüfe ${ergebnisse.length + 1} von ${FILME.length} …` : falsch.length ? `${falsch.length} von ${FILME.length} Filmen passen nicht mehr zur Oberfläche.` : `Alle ${FILME.length} Filme laufen durch.`}</p>
    <table><tbody>{ergebnisse.map((r) => <tr key={r.pfad}><td>{r.pfad}</td><td className={r.text === 'ok' ? '' : 'fehler'}>{r.text}</td></tr>)}</tbody></table>
    {film && <iframe key={film.pfad} inert title={film.pfad} width={film.film.schmal ? 400 : 1080} height="680" src={`/anleitung/film?thema=${film.pfad}&tempo=0`} />}
  </section></main></>;
}
