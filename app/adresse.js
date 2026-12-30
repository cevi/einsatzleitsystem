'use client';
import { useSyncExternalStore } from 'react';

// Im Film steht die Adresse nur im Speicher, das Fenster selbst bleibt auf /anleitung/film
let film = null;
const hoerer = new Set();
const melde = () => hoerer.forEach((f) => f());
const lies = () => film ?? location.pathname;

/** Wechselt die Seite innerhalb der Module, ohne neu zu laden. `ersetzen` hinterlaesst keinen Eintrag fuer «Zurueck». */
export function gehe(pfad, ersetzen) {
  if (film) film = pfad;
  else if (pfad !== location.pathname || location.hash) history[ersetzen ? 'replaceState' : 'pushState'](null, '', pfad);
  melde();
}
export const imFilm = (pfad) => { film = pfad; melde(); };

const abonniere = (f) => {
  hoerer.add(f); addEventListener('popstate', f);
  return () => { hoerer.delete(f); removeEventListener('popstate', f); };
};
/** Pfad der aktuellen Adresse. Leer, solange die Seite vom Server gezeichnet wird. */
export const useAdresse = () => useSyncExternalStore(abonniere, lies, () => '');

/** Link auf ein Modul. Mit gedrueckter Taste oder mittlerer Maustaste oeffnet er wie jeder Link ein neues Fenster. */
export const Link = ({ zu, ...rest }) => <a href={zu} {...rest} onClick={(ev) => {
  if (ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
  ev.preventDefault(); gehe(zu);
}} />;
