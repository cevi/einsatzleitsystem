// Kopiert alle Lucide-Icons nach public/lucide, damit sie auch ohne Internet da sind.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const quelle = 'node_modules/lucide-static', ziel = 'public/lucide';
mkdirSync(ziel, { recursive: true });
cpSync(`${quelle}/icons`, ziel, { recursive: true, filter: (f) => !/\.[a-z]+$/.test(f) || f.endsWith('.svg') });
cpSync(`${quelle}/LICENSE`, `${ziel}/LICENSE`);
// Name → englische Suchbegriffe fuer die Icon-Auswahl
writeFileSync(`${ziel}/index.json`, JSON.stringify(JSON.parse(readFileSync(`${quelle}/tags.json`, 'utf8'))));
