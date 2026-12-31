'use client';
import { uhr } from './daten.js';
import { person } from './nfz-teile.js';

/** Zum Armband gibt es Faelle: Ist es noch dieselbe Person? Nennt absichtlich nichts Medizinisches und hebt keine Antwort hervor. */
export function Personenfrage({ frage, ja, nein, abbrechen }) {
  return <div className="aufnahme personenfrage" role="group" aria-label="Ist es dieselbe Person?">
    <p>Zu diesem Armband gibt es {frage.geschlossen ? 'frühere Fälle' : 'einen laufenden Fall'}. <b>Ist es dieselbe Person?</b></p>
    <p className="wer"><b>{frage.name}</b><br />{person(frage) || 'Ohne Geburtsdatum'}<br /><small>{frage.geschlossen ? `Zuletzt hier: ${uhr(frage.geschlossen)}` : 'Ist gerade aufgenommen'}</small></p>
    {frage.liste && <p className="hinweis" role="alert">In der Personenliste gehört das Armband jetzt <b>{frage.liste.name}</b>{person(frage.liste) && `, ${person(frage.liste)}`}.</p>}
    <p><small>Nach Name und Geburtsdatum fragen, nicht vorsagen. Bei «Nein» zählen die bisherigen Fälle nicht mehr zu diesem Armband.</small></p>
    <button type="button" onClick={ja}>Ja, dieselbe Person</button>
    <button type="button" onClick={nein}>Nein, andere Person</button>
    <button type="button" onClick={abbrechen}>Abbrechen</button>
  </div>;
}
