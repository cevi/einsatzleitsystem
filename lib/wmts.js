import proj4 from 'proj4';

// Der Lagerplan liegt in Kacheln der Landesvermessung (LV95), die Karte zeichnet in Web Mercator. Hier steht die Umrechnung.
const LV95 = '+proj=somerc +lat_0=46.9524055555556 +lon_0=7.43958333333333 +k_0=1 +x_0=2600000 +y_0=1200000 +ellps=bessel +towgs84=674.374,15.056,405.346,0,0,0,0 +units=m +no_defs';
const umrechnung = proj4('WGS84', LV95);
export const nachLV95 = (lngLat) => umrechnung.forward(lngLat);

/** Ecke einer Web-Mercator-Kachel als [Laenge, Breite]. */
const ecke = (z, x, y) => {
  const n = 2 ** z;
  return [(x / n) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI];
};

/**
 * Welche LV95-Kacheln eine Web-Mercator-Kachel braucht und wie das Mosaik daraus darauf zu zeichnen ist.
 * Innerhalb einer Kachel genuegt eine affine Abbildung, die Abweichung liegt weit unter einem Pixel.
 * `stufen` = [{ id, meter (pro Pixel), links, oben, pixel, grenzen: { spalteVon, spalteBis, zeileVon, zeileBis } }]
 * `kante` = Pixel der fertigen Kachel, `anzeige` = Pixel, in denen sie auf dem Bildschirm erscheint.
 */
export function plane({ z, x, y }, stufen, kante = 512, anzeige = 256) {
  const [nw, no, sw, so] = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => nachLV95(ecke(z, x + i, y + j)));
  // Beschriftung und Symbole haben auf jeder Stufe feste Pixelgroesse: die Stufe nehmen, die dem Bildschirm am naechsten liegt
  const meter = Math.hypot(no[0] - nw[0], no[1] - nw[1]) / anzeige;
  const abstand = (s) => Math.abs(Math.log(s.meter / meter));
  const stufe = stufen.reduce((a, b) => (abstand(b) < abstand(a) ? b : a));
  const inPixel = ([ost, nord]) => [(ost - stufe.links) / stufe.meter, (stufe.oben - nord) / stufe.meter];
  const ecken = [nw, no, sw, so].map(inPixel), g = stufe.grenzen;
  const bereich = (achse, von, bis) => {
    const werte = ecken.map((e) => e[achse] / stufe.pixel);
    return [Math.max(von, Math.floor(Math.min(...werte))), Math.min(bis, Math.floor(Math.max(...werte)))];
  };
  const [spalteVon, spalteBis] = bereich(0, g.spalteVon, g.spalteBis), [zeileVon, zeileBis] = bereich(1, g.zeileVon, g.zeileBis);
  const kacheln = [];
  for (let zeile = zeileVon; zeile <= zeileBis; zeile++) for (let spalte = spalteVon; spalte <= spalteBis; spalte++) kacheln.push({ stufe: stufe.id, spalte, zeile });
  // Mosaikpixel → Kachelpixel, als Umkehrung von: Kachelpixel (u, v) → p + u·a + v·b
  const [p, rechts, unten] = ecken.map(([px, py]) => [px - spalteVon * stufe.pixel, py - zeileVon * stufe.pixel]);
  const a = [(rechts[0] - p[0]) / kante, (rechts[1] - p[1]) / kante], b = [(unten[0] - p[0]) / kante, (unten[1] - p[1]) / kante];
  const det = a[0] * b[1] - a[1] * b[0];
  const m = [b[1] / det, -a[1] / det, -b[0] / det, a[0] / det];
  return { stufe, kacheln, spalteVon, zeileVon, spalten: spalteBis - spalteVon + 1, zeilen: zeileBis - zeileVon + 1,
    matrix: [...m, -(m[0] * p[0] + m[2] * p[1]), -(m[1] * p[0] + m[3] * p[1])] }; // Reihenfolge wie bei canvas.setTransform
}
