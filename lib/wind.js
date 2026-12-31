// Regeln zum Wind, von Server und Browser benutzt.

/** Gefahrenstufen des Bundes, wie MeteoSchweiz sie verwendet. Die Grenzwerte dazu stehen in der Administration. */
export const GEFAHRENSTUFEN = ['Keine oder geringe Gefahr', 'Mässige Gefahr', 'Erhebliche Gefahr', 'Grosse Gefahr', 'Sehr grosse Gefahr'];
export const ERLAEUTERUNG = 'https://www.meteoschweiz.admin.ch/wetter/gefahren/erlaeuterungen-der-gefahrenstufen/wind.html';
/** Stufe 1 bis 5 zu einer Boe in km/h. Ohne Messwert 0: dann ist die Gefahr unbekannt, nicht klein. */
export const windstufe = (boe, grenzen) => (boe == null ? 0 : 1 + grenzen.filter((g) => boe >= g).length);
/** Bereich jeder Stufe in Worten. */
export const bereich = (stufe, grenzen) => (stufe > 1 ? `Böen ab ${grenzen[stufe - 2]} km/h` : `Böen unter ${grenzen[0]} km/h`);

/** MeteoSchweiz misst alle 10 Minuten und liefert einige Minuten spaeter. Was aelter ist, taugt nicht mehr fuer eine Stufe. */
export const VERALTET_NACH = 30 * 60_000;

const HIMMEL = 'N NNO NO ONO O OSO SO SSO S SSW SW WSW W WNW NW NNW'.split(' ');
export const himmelsrichtung = (grad) => HIMMEL[Math.round(grad / 22.5) % 16];
/** Bei Windstille ist die gemeldete Richtung zufaellig. */
export const richtungGilt = (w) => w.richtung != null && w.mittel > 0.5;

const BEAUFORT = [[1, 'Windstille'], [6, 'leiser Zug'], [12, 'leichte Brise'], [20, 'schwache Brise'], [29, 'mässige Brise'], [39, 'frische Brise'], [50, 'starker Wind'], [62, 'steifer Wind'], [75, 'stürmischer Wind'], [89, 'Sturm'], [103, 'schwerer Sturm'], [118, 'orkanartiger Sturm'], [Infinity, 'Orkan']];
export const beaufort = (kmh) => { const i = BEAUFORT.findIndex(([unter]) => kmh < unter); return `${i} Beaufort, ${BEAUFORT[i][1]}`; };
