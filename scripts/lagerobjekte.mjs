// Wandelt einen JSON-Export der Collection camp-map-annotations in public/lagerobjekte.geojson um.
//   node scripts/lagerobjekte.mjs export.json
import { readFileSync, writeFileSync } from 'node:fs';

const input = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const features = (input.docs ?? input).flatMap((a) => {
  const properties = { title: typeof a.title === 'object' ? a.title.de : a.title, color: `#${String(a.color ?? '78909c').replace('#', '')}` };
  if (a.annotationType === 'marker' && a.geometry?.length === 2)
    return [{ type: 'Feature', properties, geometry: { type: 'Point', coordinates: a.geometry } }];
  const ring = (a.polygonCoordinates ?? []).map((p) => [p.longitude, p.latitude]);
  if (a.annotationType === 'polygon' && ring.length >= 3)
    return [{ type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } }];
  return [];
});
writeFileSync('public/lagerobjekte.geojson', JSON.stringify({ type: 'FeatureCollection', features }));
console.log(`${features.length} Lagerobjekte geschrieben`);
