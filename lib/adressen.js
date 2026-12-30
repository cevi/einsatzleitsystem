// Adressen der Module. Die Adresse bestimmt nur, was angezeigt wird; was jemand darf, prueft die API anhand der Rolle.

/** Seiten mit gemeinsamer Oberflaeche (app/modul.js). Karte, Wallboard usw. sind eigene Seiten. */
export const MODULE = {
  einsatzzentrale: { rollen: ['ez', 'leitung'] },
  notfallzentrum: { rollen: ['nfz'], titel: 'Aufnahme und Räume' },
  behandlung: { rollen: ['nfz'], titel: 'Behandlung' },
  lagerapotheke: { rollen: ['nfz'], titel: 'Lagerapotheke' },
  admin: { rollen: ['admin'] },
};
/** Erste Seite nach dem Anmelden. */
export const START = { ez: '/einsatzzentrale', leitung: '/einsatzzentrale', nfz: '/notfallzentrum', admin: '/admin' };

export const teile = (adresse) => adresse.split('/').slice(1);
/** Nummer am Ende von /behandlung/12, sonst null. */
export const nummer = (adresse) => { const t = teile(adresse)[1]; return /^[1-9]\d{0,8}$/.test(t) ? Number(t) : null; };
/** Fuehrt die Adresse zu einem Modul, das diese Rolle nicht sieht? */
export const passt = (adresse, rolle) => MODULE[teile(adresse)[0]]?.rollen.includes(rolle) ?? true;

// Bis Ende 2026 stand die Seite hinter dem # der Startseite. Diese Liste nicht ergaenzen: neue Seiten hatten nie eine solche Adresse.
const ADMIN_FRUEHER = 'einheiten typen status einsatzmaske stichwoerter arten abschluss raeume raumtypen raumstatus auslastung sichtung vitalwerte entlassungsgruende rollen darstellung loeschen'.split(' ');
/** Neue Adresse zu einem alten Lesezeichen wie /#behandlung/12, sonst null. */
export function vonFrueher(hash) {
  const [seite, id] = hash.replace(/^#/, '').split('/');
  if (seite === 'aufnahme') return '/notfallzentrum';
  if (seite === 'behandlung') return nummer(`/behandlung/${id}`) ? `/behandlung/${id}` : '/behandlung';
  if (seite === 'lagerapotheke') return '/lagerapotheke';
  return ADMIN_FRUEHER.includes(seite) ? `/admin/${seite}` : null;
}
