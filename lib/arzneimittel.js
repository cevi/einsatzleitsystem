import { inflateRawSync } from 'node:zlib';
import { tx } from './db.js';
import { normal } from './medikament.js';

export const QUELLE = 'https://ogd.swissmedic.cloud/ogd-arzneimittel/Daten/OGD.zip';

/** Liest einzelne Dateien aus einem ZIP. Genuegt fuer die Datei von Swissmedic, ohne weitere Bibliothek. */
export function entpacke(zip, namen) {
  const ende = zip.lastIndexOf(Buffer.from('PK\x05\x06'));
  if (ende < 0) throw new Error('Keine ZIP-Datei');
  const dateien = {};
  for (let i = 0, p = zip.readUInt32LE(ende + 16); i < zip.readUInt16LE(ende + 10); i++) {
    const [methode, gepackt] = [zip.readUInt16LE(p + 10), zip.readUInt32LE(p + 20)], [n, extra, notiz] = [28, 30, 32].map((x) => zip.readUInt16LE(p + x)), kopf = zip.readUInt32LE(p + 42);
    const name = zip.toString('utf8', p + 46, p + 46 + n);
    if (namen.includes(name)) {
      const start = kopf + 30 + zip.readUInt16LE(kopf + 26) + zip.readUInt16LE(kopf + 28), daten = zip.subarray(start, start + gepackt);
      dateien[name] = methode ? inflateRawSync(daten, { maxOutputLength: 200_000_000 }) : daten;
    }
    p += 46 + n + extra + notiz;
  }
  for (const n of namen) if (!dateien[n]) throw new Error(`${n} fehlt`);
  return dateien;
}

const klartext = (t) => t.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(lt|gt|quot|apos|amp));/gi, (_, d, h, n) => (n ? { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[n.toLowerCase()] : String.fromCodePoint(d ? Number(d) : parseInt(h, 16))));
/** Die Dateien sind flache Listen: <PACKUNG><FELD>Wert</FELD>…</PACKUNG> */
function* zeilen(xml, element) {
  for (const [, inhalt] of xml.toString('utf8').matchAll(new RegExp(`<${element}>([^]*?)</${element}>`, 'g')))
    yield Object.fromEntries([...inhalt.matchAll(/<([A-Z_0-9]+)>([^<]*)<\/\1>/g)].map(([, k, v]) => [k, klartext(v).trim()]));
}

// Swissmedic nennt Wirkstoffe lateinisch, der ATC-Code ergaenzt den englischen Namen. Hier, was damit noch fehlt.
const WEITERE_NAMEN = [[/^acidum acetylsalicylicum/, 'acetylsalicylsäure ass'], [/^natrii chloridum/, 'natriumchlorid kochsalz nacl'], [/^acidum ascorbicum/, 'vitamin c ascorbinsäure'], [/^colecalciferolum/, 'vitamin d3'],
  [/^paracetamolum/, 'acetaminophen'], [/^adrenalin/, 'epinephrin'], [/^oxygenium/, 'sauerstoff'], [/^glucosum/, 'glukose traubenzucker'], [/^metamizol/, 'novaminsulfon'], [/^acidum tranexamicum/, 'tranexamsäure'],
  [/^acidum fusidicum/, 'fusidinsäure'], [/^natrii hydrogenocarbonas/, 'natriumbicarbonat'], [/^kalii /, 'kalium'], [/^natrii /, 'natrium'], [/^calcii /, 'calcium'], [/^magnesii /, 'magnesium'], [/^ferr/, 'eisen'], [/^zinci /, 'zink'], [/^iod/, 'jod']];

const DATEIEN = { datum: 'OGD-Export-Datum.XML', praeparate: 'OGD-Praeparate.XML', sequenzen: 'OGD-Sequenzen.XML', packungen: 'OGD-Packungen.XML', stoffe: 'OGD-Stoff-Synonyme.XML', deklarationen: 'OGD-Deklarationen.XML', atc: 'OGD-ATC-Codes.XML', codes: 'OGD-User-Defined-Codes.XML' };

/** Macht aus der ZIP-Datei die Liste der zugelassenen Humanarzneimittel, eine Zeile je Staerke und Form. */
export function lies(zip) {
  const d = entpacke(zip, Object.values(DATEIEN)), nummer = (r) => `${r.ZULASSUNGSNUMMER}-${r.SEQUENZNUMMER}`, gueltig = (r) => ['Z', 'B'].includes(r.ZULASSUNGSSTATUS); // zugelassen, befristet zugelassen
  const [{ EXPORT_DATUM: stand } = {}] = zeilen(d[DATEIEN.datum], 'DATUM');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(stand)) throw new Error('Datum der Daten fehlt');
  const praeparate = new Map(), stoffe = new Map(), atc = new Map(), einheiten = new Map(), packungen = new Map(), wirkstoffe = new Map();
  const sammle = (map, k, v) => { if (!map.has(k)) map.set(k, []); map.get(k).push(v); };
  for (const r of zeilen(d[DATEIEN.praeparate], 'PRAEPARAT')) if (r.VERWENDUNG === 'HAM') praeparate.set(r.ZULASSUNGSNUMMER, r);
  for (const r of zeilen(d[DATEIEN.stoffe], 'SYNONYME')) sammle(stoffe, r.STOFF_ID, r.STOFFSYNONYM);
  for (const r of zeilen(d[DATEIEN.atc], 'ATC')) atc.set(r.ATC_CODE, r.ATC_INDIKATIONS_BESCHREIBUNG);
  for (const r of zeilen(d[DATEIEN.codes], 'UDC')) if (r.USER_DEFINED_CODE === 'PACKAGE_UNIT' && r.SPRACH_CODE === 'D') einheiten.set(r.CODE_VALUE, r.BESCHREIBUNG_1 || r.BESCHREIBUNG_2);
  for (const r of zeilen(d[DATEIEN.packungen], 'PACKUNG')) if (gueltig(r)) sammle(packungen, nummer(r), r);
  for (const r of zeilen(d[DATEIEN.deklarationen], 'DEKLARATION')) if (r.STOFFKATEGORIE === 'WIRKS' && stoffe.has(r.STOFF_ID)) sammle(wirkstoffe, nummer(r), r);
  const liste = [];
  for (const s of zeilen(d[DATEIEN.sequenzen], 'SEQUENZ')) {
    const id = nummer(s), p = praeparate.get(s.ZULASSUNGSNUMMER), pk = packungen.get(id);
    if (!p || !pk || !gueltig(s) || !s.SEQUENZNAME) continue;
    const w = (wirkstoffe.get(id) ?? []).sort((a, b) => a.KOMPONENTENNUMMER - b.KOMPONENTENNUMMER || a.SORTIERUNG_ZEILENNUMMER - b.SORTIERUNG_ZEILENNUMMER);
    const namen = [...new Set(w.map((r) => stoffe.get(r.STOFF_ID)[0]))], alle = [...new Set(w.flatMap((r) => stoffe.get(r.STOFF_ID)))];
    const groessen = Map.groupBy(pk, (r) => einheiten.get(r.PACKUNGSEINHEIT) ?? '');
    liste.push({ id, name: s.SEQUENZNAME, wirkstoff: namen.join(', '), packung: [...groessen].map(([e, l]) => `${[...new Set(l.map((r) => r.PACKUNGSGROESSE).filter(Boolean))].join(' / ')} ${e}`.trim()).filter(Boolean).join(', '),
      abgabe: [...new Set(pk.map((r) => r.ABGABEKATEGORIE))].filter(Boolean).sort().join(', '), betaeubungsmittel: pk.some((r) => r.BTM_CODE && r.BTM_CODE !== 'C'), // Verzeichnis c: ohne Hinweispflicht
      suche: normal([s.SEQUENZNAME, ...alle, atc.get(p.ATC_CODE) ?? '', ...WEITERE_NAMEN.filter(([m]) => alle.some((n) => m.test(n))).map(([, n]) => n)].join(' ')) });
  }
  return { stand, liste };
}

/** Ersetzt das ganze Verzeichnis. Bricht ab, wenn die neue Liste auffaellig kurz ist: lieber der alte Stand als ein halber. */
export const speichere = ({ stand, liste }, { marke = null, mindestens = 5000 } = {}) => tx('nfz', async (q) => {
  const [{ n }] = await q('SELECT count(*)::int AS n FROM medizin.arzneimittel');
  if (liste.length < Math.max(mindestens, n * 0.7)) throw new Error(`Nur ${liste.length} Arzneimittel in der Datei`);
  await q('DELETE FROM medizin.arzneimittel');
  await q(`INSERT INTO medizin.arzneimittel SELECT * FROM jsonb_populate_recordset(NULL::medizin.arzneimittel, $1::jsonb)`, [JSON.stringify(liste)]);
  await q(`UPDATE medizin.lagerapotheke l SET name=a.name, wirkstoff=a.wirkstoff, betaeubungsmittel=a.betaeubungsmittel FROM medizin.arzneimittel a WHERE a.id = l.arzneimittel_id`);
  await q('UPDATE medizin.arzneimittelstand SET stand=$1, marke=$2, geprueft=now(), fehler=NULL', [stand, marke]);
  return liste.length;
});

/** Fragt Swissmedic nach neuen Daten. Uebertragen wird nur, welchen Stand wir schon haben. */
export async function aktualisiere(quelle = QUELLE) {
  try {
    const [{ marke }] = await tx('nfz', (q) => q('SELECT marke FROM medizin.arzneimittelstand'));
    const res = await fetch(quelle, { headers: marke ? { 'if-none-match': marke } : {}, signal: AbortSignal.timeout(120_000) })
      .catch(() => { throw new Error('Swissmedic ist nicht erreichbar'); });
    if (res.status === 304) { await tx('nfz', (q) => q('UPDATE medizin.arzneimittelstand SET geprueft=now(), fehler=NULL')); return 'unverändert'; }
    if (!res.ok) throw new Error(`Swissmedic antwortet mit ${res.status}`);
    if (Number(res.headers.get('content-length')) > 50_000_000) throw new Error('Die Datei ist unerwartet gross');
    const neu = lies(Buffer.from(await res.arrayBuffer()));
    return `${await speichere(neu, { marke: res.headers.get('etag') })} Arzneimittel, Stand ${neu.stand}`;
  } catch (e) {
    await tx('nfz', (q) => q('UPDATE medizin.arzneimittelstand SET fehler=$1', [e.message.slice(0, 200)])).catch(() => {});
    throw e;
  }
}
