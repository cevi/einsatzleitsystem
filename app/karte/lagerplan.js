import { plane } from '../../lib/wmts.js';

const DIENST = 'https://conveniat27.ch/api/map/wmts', EBENE = 'ch.conveniat27.lagerplatz';
const NEU_LESEN = 5 * 60_000; // Aenderungen am Lagerplan erscheinen ohne Neuladen des Fensters
const NOCHMALS = 30_000; // solange der Dienst nicht antwortet

/** Beschreibung des Dienstes: Vorlage der Adressen, Stufen und Ausdehnung. Die Vorlage enthaelt den Stand und aendert mit dem Plan. */
async function lies() {
  const res = await fetch(DIENST, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error('Lagerplan nicht erreichbar');
  const xml = new DOMParser().parseFromString(await res.text(), 'application/xml');
  const alle = (von, name) => [...von.getElementsByTagNameNS('*', name)];
  const text = (von, name) => alle(von, name)[0].textContent.trim();
  const zahl = (von, name) => Number(text(von, name));
  const kinder = (von, name) => [...von.children].filter((k) => k.localName === name);
  const inhalt = alle(xml, 'Contents')[0];
  const ebene = kinder(inhalt, 'Layer').find((l) => kinder(l, 'Identifier')[0].textContent === EBENE);
  const netz = kinder(inhalt, 'TileMatrixSet').find((n) => kinder(n, 'Identifier')[0].textContent === text(ebene, 'TileMatrixSet') && text(n, 'SupportedCRS').endsWith('2056'));
  const grenzen = Object.fromEntries(alle(ebene, 'TileMatrixLimits').map((g) => [text(g, 'TileMatrix'),
    { spalteVon: zahl(g, 'MinTileCol'), spalteBis: zahl(g, 'MaxTileCol'), zeileVon: zahl(g, 'MinTileRow'), zeileBis: zahl(g, 'MaxTileRow') }]));
  const stufen = kinder(netz, 'TileMatrix').map((s) => {
    const [links, oben] = text(s, 'TopLeftCorner').split(' ').map(Number);
    return { id: text(s, 'Identifier'), meter: zahl(s, 'ScaleDenominator') * 0.00028, links, oben, pixel: zahl(s, 'TileWidth'), grenzen: grenzen[text(s, 'Identifier')] };
  }).filter((s) => s.grenzen);
  const vorlage = alle(ebene, 'ResourceURL').find((r) => r.getAttribute('resourceType') === 'tile').getAttribute('template');
  if (!vorlage.startsWith('https://') || !stufen.length) throw new Error('Lagerplan unverständlich');
  return { vorlage, stufen, ausdehnung: [...text(ebene, 'LowerCorner').split(' '), ...text(ebene, 'UpperCorner').split(' ')].map(Number) };
}

/** Zeichnet eine Kachel der Karte aus den Kacheln des Dienstes. */
async function zeichne({ vorlage, stufen }, kachel, signal) {
  const KANTE = 512; // doppelt aufgeloest, damit die Schrift beim Umrechnen scharf bleibt
  const plan = plane(kachel, stufen, KANTE);
  const fertig = new OffscreenCanvas(KANTE, KANTE);
  if (plan.kacheln.length) {
    // zuerst zusammensetzen, dann als Ganzes drehen: sonst blieben feine Linien zwischen den Kacheln
    const { pixel } = plan.stufe, mosaik = new OffscreenCanvas(plan.spalten * pixel, plan.zeilen * pixel), stift = mosaik.getContext('2d');
    await Promise.all(plan.kacheln.map(async ({ stufe, spalte, zeile }) => {
      const res = await fetch(vorlage.replace('{TileMatrix}', stufe).replace('{TileCol}', spalte).replace('{TileRow}', zeile), { signal });
      if (!res.ok) throw new Error(`Lagerplan ${res.status}`);
      const bild = await createImageBitmap(await res.blob());
      stift.drawImage(bild, (spalte - plan.spalteVon) * pixel, (zeile - plan.zeileVon) * pixel);
      bild.close();
    }));
    const ziel = fertig.getContext('2d');
    ziel.imageSmoothingQuality = 'high';
    ziel.setTransform(...plan.matrix);
    ziel.drawImage(mosaik, 0, 0);
  }
  return { data: fertig.transferToImageBitmap() };
}

/** Haengt den Lagerplan in die Karte ein. `melde(true)` sobald er da ist, `melde(false)` wenn er fehlt. Liefert die Funktion zum Beenden. */
export function lagerplan(ml, karte, vor, melde) {
  let dienst, weg = false, takt;
  ml.addProtocol('lagerplan', (anfrage, abbruch) => {
    const [z, x, y] = anfrage.url.split('/').slice(-3).map(Number);
    return zeichne(dienst, { z, x, y }, abbruch.signal);
  });
  const laden = async () => {
    let warte = NEU_LESEN;
    try {
      const neu = await lies();
      if (weg) return;
      const gleich = dienst?.vorlage === neu.vorlage;
      dienst = neu;
      const adressen = [`lagerplan://${encodeURIComponent(neu.vorlage)}/{z}/{x}/{y}`];
      if (!karte.getSource('lagerplan')) {
        karte.addSource('lagerplan', { type: 'raster', tiles: adressen, tileSize: 256, bounds: neu.ausdehnung, minzoom: 12, maxzoom: 20, attribution: 'Lagerplan © conveniat27' });
        karte.addLayer({ id: 'lagerplan', type: 'raster', source: 'lagerplan', paint: { 'raster-fade-duration': 0 } }, vor);
      } else if (!gleich) karte.getSource('lagerplan').setTiles(adressen);
      melde(true);
    } catch { warte = NOCHMALS; if (!weg) melde(Boolean(dienst)); } // ein schon geladener Plan bleibt stehen
    if (!weg) takt = setTimeout(laden, warte);
  };
  laden();
  return () => { weg = true; clearTimeout(takt); ml.removeProtocol('lagerplan'); };
}
