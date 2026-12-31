import { tx } from './db.js';

// Offene Daten von MeteoSchweiz (CC BY, Quelle nennen). Uebertragen wird nichts ausser der Abfrage selbst.
export const BASIS = 'https://data.geo.admin.ch';
const PROGNOSE = { mittel: 'fu3010h0', boe: 'fu3010h1', hoch: 'fu3q90h1', richtung: 'dkl010h0' }; // hoch: 90-%-Quantil der Boe

const wert = (text, max) => { const n = Number(text); return text?.trim() && n >= 0 && n <= max ? n : null; };
const utc = (j, m, t, h, min) => { const d = new Date(Date.UTC(j, m - 1, t, h, min)); return isNaN(d) ? null : d; };

/** Zeilen einer CSV-Datei als Objekte, nur mit den verlangten Spalten. */
function tabelle(csv, spalten, was) {
  const [kopf, ...zeilen] = csv.split(/\r?\n/).filter(Boolean).map((z) => z.split(';')), stellen = spalten.map((s) => kopf?.indexOf(s) ?? -1);
  if (stellen.includes(-1)) throw new Error(`Unerwarteter Aufbau: ${was}`);
  return zeilen.map((z) => Object.fromEntries(spalten.map((s, i) => [s, z[stellen[i]]?.trim() ?? ''])));
}

/** Alle Stationen, die Mittelwind, Boen und Richtung laufend messen. */
export function liesStationen(stationen, verzeichnis, punkte) {
  const misst = {};
  for (const v of tabelle(verzeichnis, ['station_abbr', 'parameter_shortname', 'data_till'], 'Verzeichnis der Messwerte'))
    if (!v.data_till && ['fu3010z0', 'fu3010z1', 'dkl010z0'].includes(v.parameter_shortname)) (misst[v.station_abbr] ??= new Set()).add(v.parameter_shortname);
  const punkt = new Map(tabelle(punkte, ['point_id', 'point_type_id', 'station_abbr'], 'Punkte der Prognose').filter((p) => p.point_type_id === '1').map((p) => [p.station_abbr, Number(p.point_id)]));
  return tabelle(stationen, ['station_abbr', 'station_name', 'station_canton', 'station_height_masl', 'station_exposition_de', 'station_coordinates_lv95_east', 'station_coordinates_lv95_north'], 'Stationsliste')
    .map((s) => ({ kuerzel: s.station_abbr, name: s.station_name, kanton: s.station_canton, hoehe: Math.round(s.station_height_masl), lage: s.station_exposition_de, ost: Math.round(s.station_coordinates_lv95_east), nord: Math.round(s.station_coordinates_lv95_north), punkt: punkt.get(s.station_abbr) ?? null }))
    .filter((s) => /^[A-Z0-9]{2,5}$/.test(s.kuerzel) && s.name && misst[s.kuerzel]?.size === 3 && [s.hoehe, s.ost, s.nord].every(Number.isFinite));
}

/** Fuehrt die Liste der waehlbaren Stationen nach. Die gewaehlte und die Vorgabe bleiben, auch wenn MeteoSchweiz sie nicht mehr nennt. */
export async function stationen(basis = BASIS) {
  const datei = async (pfad) => new TextDecoder('latin1').decode(await (await hole(`${basis}/${pfad}`)).arrayBuffer());
  const liste = liesStationen(...await Promise.all(['ch.meteoschweiz.ogd-smn/ogd-smn_meta_stations.csv', 'ch.meteoschweiz.ogd-smn/ogd-smn_meta_datainventory.csv', 'ch.meteoschweiz.ogd-local-forecasting/ogd-local-forecasting_meta_point.csv'].map(datei)));
  if (!liste.length) throw new Error('Keine Stationen in der Liste');
  await tx('ez', async (q) => {
    await q(`INSERT INTO einsatz.messstation SELECT * FROM jsonb_populate_recordset(NULL::einsatz.messstation, $1::jsonb)
      ON CONFLICT (kuerzel) DO UPDATE SET name=excluded.name, kanton=excluded.kanton, hoehe=excluded.hoehe, lage=excluded.lage, ost=excluded.ost, nord=excluded.nord, punkt=excluded.punkt`, [JSON.stringify(liste)]);
    await q("DELETE FROM einsatz.messstation WHERE kuerzel <> ALL($1) AND kuerzel <> 'ULR' AND kuerzel NOT IN (SELECT messstation FROM einsatz.einstellung)", [liste.map((s) => s.kuerzel)]);
  });
  return liste.length;
}

/** Gewaehlte Station samt letztem Prognoselauf. Nach einem Wechsel beginnt der Stand von vorne. */
export const station = () => tx('ez', async (q) => {
  await q(`UPDATE einsatz.windstand SET station=e.messstation, geprueft=NULL, fehler=NULL, lauf=NULL, prognose='[]', prognose_fehler=NULL
    FROM einsatz.einstellung e WHERE station IS DISTINCT FROM e.messstation`);
  return (await q('SELECT m.kuerzel, m.punkt, w.lauf FROM einsatz.windstand w JOIN einsatz.messstation m ON m.kuerzel = w.station'))[0];
});

/** 10-Minuten-Werte der Station, ab gestern Mittag. */
export function liesMesswerte(csv) {
  const [kopf, ...zeilen] = csv.split(/\r?\n/).filter(Boolean).map((z) => z.split(';'));
  const spalten = ['reference_timestamp', 'fu3010z0', 'fu3010z1', 'dkl010z0'].map((s) => kopf?.indexOf(s) ?? -1);
  if (spalten.includes(-1)) throw new Error('Unerwarteter Aufbau der Messwerte');
  return zeilen.flatMap((z) => {
    const [zeit, mittel, boe, richtung] = spalten.map((i) => z[i]), m = /^(\d\d)\.(\d\d)\.(\d{4}) (\d\d):(\d\d)$/.exec(zeit);
    const w = { zeit: m && utc(m[3], m[2], m[1], m[4], m[5]), mittel: wert(mittel, 400), boe: wert(boe, 400), richtung: wert(richtung, 360) };
    if (w.richtung != null) w.richtung = Math.round(w.richtung);
    return w.zeit && (w.mittel != null || w.boe != null) ? [w] : [];
  });
}

const hole = async (url, headers = {}) => {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(60_000) }).catch(() => { throw new Error('MeteoSchweiz ist nicht erreichbar'); });
  if (!res.ok && res.status !== 304) throw new Error(`MeteoSchweiz antwortet mit ${res.status}`);
  return res;
};

/** Holt die Messwerte. `marke`: ETag vom letzten Mal, zurueck kommt der neue. */
export async function messwerte({ kuerzel }, basis = BASIS, marke) {
  const id = kuerzel.toLowerCase();
  try {
    const res = await hole(`${basis}/ch.meteoschweiz.ogd-smn/${id}/ogd-smn_${id}_t_now.csv`, marke ? { 'if-none-match': marke } : {});
    if (res.status !== 304) {
      const liste = liesMesswerte(await res.text());
      if (!liste.length) throw new Error('Keine Windwerte in der Datei');
      // MeteoSchweiz berichtigt Werte nachtraeglich
      await tx('ez', (q) => q(`INSERT INTO einsatz.wind (station, zeit, mittel, boe, richtung) SELECT $2, x.* FROM jsonb_to_recordset($1::jsonb) x(zeit timestamptz, mittel real, boe real, richtung int) WHERE zeit < now() + interval '5 minutes'
        ON CONFLICT (station, zeit) DO UPDATE SET mittel=excluded.mittel, boe=excluded.boe, richtung=excluded.richtung`, [JSON.stringify(liste), kuerzel]));
    }
    await tx('ez', (q) => q('UPDATE einsatz.windstand SET geprueft=now(), fehler=NULL'));
    return res.headers.get('etag') ?? marke;
  } catch (e) {
    await tx('ez', (q) => q('UPDATE einsatz.windstand SET fehler=$1', [e.message.slice(0, 200)])).catch(() => {});
    throw e;
  }
}

/** Eine Prognosedatei umfasst die ganze Schweiz, gut 30 MB. Nach dem Block unserer Station bricht der Abruf ab. */
async function reihe(url, parameter, punkt) {
  const anfang = `${punkt};1;`; // 1: Punkt ist eine Messstation
  const res = await hole(url), text = new TextDecoder('latin1'), liste = [];
  let rest = '', kopf = true;
  for await (const stueck of res.body) {
    const zeilen = (rest + text.decode(stueck, { stream: true })).split('\n');
    rest = zeilen.pop();
    for (const z of zeilen) {
      if (kopf) { if (!z.trim().endsWith(`;${parameter}`)) throw new Error('Unerwarteter Aufbau der Prognose'); kopf = false; }
      else if (z.startsWith(anfang)) liste.push(z);
      else if (liste.length) return liste;
    }
  }
  if (rest.startsWith(anfang)) liste.push(rest);
  return liste;
}

/** Holt den neusten vollstaendigen Rechenlauf. `false`: es gibt keinen neueren als `bisher`. */
export async function prognose({ punkt }, basis = BASIS, bisher = null) {
  try {
    if (punkt == null) throw new Error('Für diese Station gibt es keine Prognose');
    let lauf, dateien;
    for (const zurueck of [0, 1]) { // kurz nach Mitternacht UTC gibt es fuer heute noch keinen Lauf
      const tag = new Date(Date.now() - zurueck * 86_400_000).toISOString().slice(0, 10).replaceAll('-', '');
      const res = await fetch(`${basis}/api/stac/v1/collections/ch.meteoschweiz.ogd-local-forecasting/items/${tag}-ch`, { signal: AbortSignal.timeout(30_000) }).catch(() => { throw new Error('MeteoSchweiz ist nicht erreichbar'); });
      if (res.status === 404) continue;
      if (!res.ok) throw new Error(`MeteoSchweiz antwortet mit ${res.status}`);
      const { assets = {} } = await res.json(), name = (l, p) => `vnut12.lssw.${l}.${p}.csv`;
      const laeufe = [...new Set(Object.keys(assets).map((n) => /^vnut12\.lssw\.(\d{12})\./.exec(n)?.[1]).filter(Boolean))].sort();
      lauf = laeufe.findLast((l) => Object.values(PROGNOSE).every((p) => assets[name(l, p)]));
      if (lauf) { dateien = Object.entries(PROGNOSE).map(([was, p]) => [was, p, assets[name(lauf, p)].href]); break; }
    }
    if (!lauf) throw new Error('Kein vollständiger Prognoselauf gefunden');
    const zeit = (t) => utc(t.slice(0, 4), t.slice(4, 6), t.slice(6, 8), t.slice(8, 10), t.slice(10, 12));
    if (bisher && zeit(lauf) <= bisher) return false;
    const stunden = new Map();
    for (const [was, parameter, url] of dateien) {
      for (const z of await reihe(url, parameter, punkt)) {
        const [, , t, w] = z.split(';'), ende = zeit(t);
        if (ende) stunden.set(+ende, { zeit: ende, ...stunden.get(+ende), [was]: wert(w, 400) });
      }
    }
    const liste = [...stunden.values()].filter((s) => s.boe != null).sort((a, b) => a.zeit - b.zeit);
    if (!liste.length) throw new Error('Keine Windwerte in der Prognose');
    await tx('ez', (q) => q('UPDATE einsatz.windstand SET lauf=$1, prognose=$2::jsonb, prognose_fehler=NULL', [zeit(lauf), JSON.stringify(liste)]));
    return zeit(lauf);
  } catch (e) {
    await tx('ez', (q) => q('UPDATE einsatz.windstand SET prognose_fehler=$1', [e.message.slice(0, 200)])).catch(() => {});
    throw e;
  }
}

export const GRENZEN = 'ARRAY[wind_ab2, wind_ab3, wind_ab4, wind_ab5]';
/** Wind fuer Einsatzzentrale und Leitung: letzter Messwert, drei Stunden zurueck, zwoelf voraus. */
export const wind = (rolle) => tx(rolle, async (q) => {
  const [{ prognose, ...stand }] = await q(`SELECT now() AS jetzt, ${GRENZEN} AS grenzen, s.geprueft, s.fehler, s.lauf, s.prognose, s.prognose_fehler,
      json_build_object('kuerzel', m.kuerzel, 'name', m.name, 'kanton', m.kanton, 'hoehe', m.hoehe) AS station
    FROM einsatz.einstellung JOIN einsatz.messstation m ON m.kuerzel = messstation LEFT JOIN einsatz.windstand s ON s.station = m.kuerzel`);
  const von = [stand.station.kuerzel];
  return {
    ...stand,
    aktuell: (await q('SELECT zeit, mittel, boe, richtung FROM einsatz.wind WHERE station=$1 ORDER BY zeit DESC LIMIT 1', von))[0] ?? null,
    // bezogen auf jetzt: nach einem Unterbruch soll kein alter Hoechstwert als neu gelten
    hoechste: (await q("SELECT zeit, boe FROM einsatz.wind WHERE station=$1 AND zeit > now() - interval '1 hour' AND boe IS NOT NULL ORDER BY boe DESC, zeit DESC LIMIT 1", von))[0] ?? null,
    verlauf: await q("SELECT zeit, mittel, boe, richtung FROM einsatz.wind WHERE station=$1 AND zeit > now() - interval '3 hours' ORDER BY zeit", von),
    prognose: (prognose ?? []).filter((s) => new Date(s.zeit) > stand.jetzt).slice(0, 12),
  };
});
