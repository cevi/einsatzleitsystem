import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tx } from './db.js';
import { Fehler, pflicht, zahl } from './fehler.js';
import { ADMINBEREICHE, KOMPETENZEN, ROLLEN, STANDARDFELDER } from './konstanten.js';
import { fuerAdmin, neueInstanz } from './oauth.js';
import * as testdaten from './testdaten.js';

const LOGOS = { hell: ['helle', 'logo.svg'], dunkel: ['dunkle', 'logo-dunkel.svg'] };

const LOESCHUMFANG = { einsatzdaten: 'Alle Einsatz- und Patientendaten gelöscht', alles: 'Sämtliche Daten gelöscht und Einstellungen zurückgesetzt' };
const ZEICHEN = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // ohne 0 O 1 I L
const codes = (globalThis.elsLoeschcodes ??= new Map());

/** Aenderung an Stammdaten: eine Transaktion samt Eintrag im allgemeinen Journal der EZ. */
const aendere = (fn) => async (user, b) => {
  try {
    await tx('admin', async (q) => {
      const text = await fn(q, b, user);
      await q('INSERT INTO einsatz.journal (autor, automatisch, text) VALUES ($1,true,$2)', [user, `Administration: ${text}`]);
    });
    testdaten.vergiss();
  } catch (error) {
    if (error.code === 'P0001') throw new Fehler(409, error.message); // eigene Meldung aus der Datenbank
    if (error.code === '23505') throw new Fehler(409, 'Name oder Nummer ist schon vergeben');
    if (error.code === '55P03' || error.code === '40P01') throw new Fehler(409, 'Die Daten werden gerade verwendet, bitte nochmals versuchen');
    if (error.code === '23503') throw new Fehler(409, 'Eintrag wird noch verwendet. Falls möglich, stattdessen ausblenden');
    throw error;
  }
};

/** Tabellen ohne Schema liegen in "einsatz". */
const voll = (tabelle) => (tabelle.includes('.') ? tabelle : `einsatz.${tabelle}`);

/** Neue Reihenfolge einer ganzen Liste. */
const ordne = (tabelle, was) => aendere(async (q, b) => {
  const ids = Array.isArray(b.ids) ? b.ids.map(zahl) : [];
  const alle = await q(`SELECT id FROM ${voll(tabelle)} ORDER BY id FOR UPDATE`);
  if (String([...ids].sort((x, y) => x - y)) !== String(alle.map((z) => z.id))) throw new Fehler(409, 'Die Liste wurde inzwischen geändert');
  await q(`UPDATE ${voll(tabelle)} t SET position = n.position
    FROM unnest($1::int[]) WITH ORDINALITY n(id, position) WHERE t.id = n.id`, [ids]);
  return `Reihenfolge der ${was} geändert`;
});

/** Ohne freien Status liesse sich kein Patient mehr einem Raum zuordnen. */
async function freierStatus(q) {
  if (!(await q("SELECT 1 FROM medizin.raumstatus WHERE kategorie='frei' LIMIT 1")).length) throw new Fehler(409, 'Mindestens ein Status der Kategorie «Frei» muss bleiben');
}

/** Ohne waehlbaren Eintrag liesse sich kein Einsatz mehr eroeffnen oder abschliessen und niemand entlassen. */
async function mindestensEine(q, tabelle) {
  if (!(await q(`SELECT 1 FROM ${voll(tabelle)} WHERE aktiv LIMIT 1`)).length) throw new Fehler(409, 'Mindestens ein Eintrag muss sichtbar bleiben');
}

async function hole(q, tabelle, id) {
  const [z] = await q(`SELECT * FROM ${voll(tabelle)} WHERE id=$1 FOR UPDATE`, [zahl(id)]);
  if (!z || z.geloescht) throw new Fehler(404, 'Eintrag gibt es nicht mehr');
  return z;
}

const icon = (name) => {
  if (!/^[a-z0-9-]+$/.test(name ?? '') || !existsSync(join(process.cwd(), 'public/lucide', `${name}.svg`))) throw new Fehler(400, 'Unbekanntes Icon');
  return name;
};

/** Was die Seiten eines Bereichs brauchen. */
const LISTEN = {
 einsatzmittel: async (q) => ({
  einheiten: await q(`SELECT e.id, e.name, e.typ_id, d.id IS NOT NULL AS im_einsatz FROM einsatz.einheit e
    JOIN einsatz.einheitstyp t ON t.id = e.typ_id
    LEFT JOIN einsatz.disposition d ON d.einheit_id = e.id AND d.bis IS NULL
    WHERE e.geloescht IS NULL ORDER BY t.name, e.name`),
  typen: await q('SELECT * FROM einsatz.einheitstyp ORDER BY name'),
  status: await q('SELECT * FROM einsatz.status ORDER BY position, id'),
 }),
 einsatzfuehrung: async (q) => ({
  arten: await q('SELECT * FROM einsatz.notfallart ORDER BY position, id'),
  abschlussarten: await q('SELECT * FROM einsatz.abschlussart ORDER BY position, id'),
  stichwoerter: await q('SELECT * FROM einsatz.stichwort ORDER BY name'),
  felder: await q('SELECT * FROM einsatz.formularfeld ORDER BY position, id'),
  messstationen: await q('SELECT kuerzel, name, kanton, hoehe, lage, ost, nord, punkt FROM einsatz.messstation ORDER BY kanton, name'),
 }),
 notfallzentrum: async (q) => ({
  raeume: await q(`SELECT r.id, r.name, r.typ_id, r.plaetze, s.kategorie = 'belegt' AS belegt FROM medizin.raum r
    JOIN medizin.raumstatus s ON s.id = r.status_id ORDER BY r.position, r.id`),
  raumtypen: await q('SELECT * FROM medizin.raumtyp ORDER BY name'),
  raumstatus: await q('SELECT * FROM medizin.raumstatus ORDER BY position, id'),
  raumeinstellung: (await q('SELECT status_belegung, status_verlassen, auslastung_gelb, auslastung_rot, wartezeit_warnung, medikamente, zugaenge FROM medizin.raumeinstellung'))[0],
  sichtungsstufen: await q('SELECT * FROM medizin.sichtungsstufe ORDER BY id'),
  entlassungsgruende: await q('SELECT * FROM medizin.entlassungsgrund ORDER BY position, id'),
  vitalfelder: await q('SELECT * FROM medizin.vitalfeld ORDER BY position, id'),
 }),
 system: async (q) => ({
  zuordnungen: await q('SELECT * FROM einsatz.rollenzuordnung ORDER BY gruppe_id, cevidb_rolle'),
  cevidb: await fuerAdmin(q),
  telefone: await q('SELECT * FROM einsatz.telefon ORDER BY name'),
  eigeneLogos: (await q('SELECT variante FROM einsatz.logo')).map((l) => l.variante),
  testdaten: await testdaten.lies(q),
  bestand: (await q('SELECT einsatz.datenbestand() AS b'))[0].b,
  heute: (await q("SELECT (now() AT TIME ZONE 'Europe/Zurich')::date::text AS heute"))[0].heute,
 }),
};
const EINSTELLUNG = { einsatzmittel: 'status_disposition, status_abschluss', einsatzfuehrung: 'wind_ab2, wind_ab3, wind_ab4, wind_ab5, messstation', system: 'beginn::text, ende::text' };
async function lies(q, bereiche = Object.keys(ADMINBEREICHE)) {
  const spalten = bereiche.map((b) => EINSTELLUNG[b]).filter(Boolean), d = { bereiche };
  if (spalten.length) [d.einstellung] = await q(`SELECT ${spalten.join(', ')} FROM einsatz.einstellung`);
  for (const b of bereiche) Object.assign(d, await LISTEN[b](q));
  return d;
}
export const stammdaten = (bereiche) => tx('admin', (q) => lies(q, bereiche));

const BEREICH = Object.entries({
  einsatzmittel: 'einheitSpeichern einheitLoeschen typSpeichern typLoeschen statusSpeichern statusLoeschen statusOrdnen einstellungSpeichern',
  einsatzfuehrung: `feldSpeichern feldLoeschen feldOrdnen artSpeichern artLoeschen artOrdnen abschlussSpeichern abschlussLoeschen abschlussOrdnen
    stichwortSpeichern stichwortLoeschen windSpeichern messstationSpeichern`,
  notfallzentrum: `raumSpeichern raumLoeschen raumOrdnen raumtypSpeichern raumtypLoeschen raumstatusSpeichern raumstatusLoeschen raumstatusOrdnen raumeinstellungSpeichern auslastungSpeichern kompetenzenSpeichern
    sichtungsstufeSpeichern wartezeitWarnungSpeichern entlassungsgrundSpeichern entlassungsgrundLoeschen entlassungsgrundOrdnen vitalfeldSpeichern vitalfeldLoeschen vitalfeldOrdnen`,
  system: 'veranstaltungSpeichern zuordnungSpeichern zuordnungLoeschen cevidbSpeichern telefonSpeichern telefonSchluessel telefonLoeschen testdatenAktivieren testdatenEntfernen loeschcode datenLoeschen logoSpeichern logoLoeschen',
}).flatMap(([b, namen]) => namen.split(/\s+/).map((n) => [n, b]));
/** Neue Aktionen oben eintragen. Was fehlt, darf nur, wer Vollzugriff hat. */
export const bereichVon = (aktion) => BEREICH.find(([n]) => n === aktion)?.[1] ?? 'system';
export const ZUGEORDNET = BEREICH.map(([n]) => n);

const neuerSchluessel = () => randomBytes(18).toString('base64url');

export const aktionen = {
  telefonSpeichern: aendere(async (q, b) => {
    const name = pflicht(b.name);
    if (!b.id) { await q('INSERT INTO einsatz.telefon (name, schluessel) VALUES ($1,$2)', [name, neuerSchluessel()]); return `Telefon ${name} angelegt`; }
    const alt = await hole(q, 'telefon', b.id);
    await q('UPDATE einsatz.telefon SET name=$1 WHERE id=$2', [name, alt.id]);
    return `Telefon ${alt.name} geändert${alt.name === name ? '' : `, heisst neu ${name}`}`;
  }),
  /** Der alte gilt sofort nicht mehr. */
  telefonSchluessel: aendere(async (q, b) => {
    const t = await hole(q, 'telefon', b.id);
    await q('UPDATE einsatz.telefon SET schluessel=$1, zuletzt=NULL WHERE id=$2', [neuerSchluessel(), t.id]);
    return `Telefon ${t.name} hat einen neuen Schlüssel`;
  }),
  telefonLoeschen: aendere(async (q, b) => {
    const t = await hole(q, 'telefon', b.id);
    await q('DELETE FROM einsatz.telefon WHERE id=$1', [t.id]);
    return `Telefon ${t.name} gelöscht`;
  }),

  einheitSpeichern: aendere(async (q, b) => {
    const name = pflicht(b.name), typ = zahl(b.typId);
    if (!b.id) {
      await q(`INSERT INTO einsatz.einheit (name, typ_id, status_id)
        SELECT $1, $2, status_abschluss FROM einsatz.einstellung`, [name, typ]);
      return `Einheit ${name} angelegt`;
    }
    const alt = await hole(q, 'einheit', b.id);
    await q('UPDATE einsatz.einheit SET name=$1, typ_id=$2 WHERE id=$3', [name, typ, alt.id]);
    return `Einheit ${alt.name} geändert${alt.name === name ? '' : `, heisst neu ${name}`}`;
  }),

  einheitLoeschen: aendere(async (q, b) => {
    const e = await hole(q, 'einheit', b.id);
    const [d] = await q('SELECT 1 FROM einsatz.disposition WHERE einheit_id=$1 AND bis IS NULL', [e.id]);
    if (d) throw new Fehler(409, 'Einheit ist gerade im Einsatz');
    await q('UPDATE einsatz.einheit SET geloescht=now(), typ_id=NULL, status_id=NULL WHERE id=$1', [e.id]);
    return `Einheit ${e.name} gelöscht`;
  }),

  typSpeichern: aendere(async (q, b) => {
    const werte = [pflicht(b.name), icon(b.icon)];
    if (!b.id) {
      await q('INSERT INTO einsatz.einheitstyp (name, icon) VALUES ($1,$2)', werte);
      return `Einheitstyp ${werte[0]} angelegt`;
    }
    const alt = await hole(q, 'einheitstyp', b.id);
    await q('UPDATE einsatz.einheitstyp SET name=$1, icon=$2 WHERE id=$3', [...werte, alt.id]);
    return `Einheitstyp ${alt.name} geändert`;
  }),

  typLoeschen: aendere(async (q, b) => {
    const t = await hole(q, 'einheitstyp', b.id);
    await q('DELETE FROM einsatz.einheitstyp WHERE id=$1', [t.id]);
    return `Einheitstyp ${t.name} gelöscht`;
  }),

  statusSpeichern: aendere(async (q, b) => {
    const werte = [zahl(b.nummer), pflicht(b.name), pflicht(b.farbe).toLowerCase(), pflicht(b.kategorie)];
    const text = `${werte[0]} ${werte[1]}`;
    if (!b.id) {
      await q(`INSERT INTO einsatz.status (nummer, name, farbe, kategorie, position)
        SELECT $1::int,$2,$3,$4, COALESCE(max(position), 0) + 1 FROM einsatz.status`, werte);
      return `Status ${text} angelegt`;
    }
    const alt = await hole(q, 'status', b.id);
    if (alt.kategorie !== werte[3]) {
      // sonst haetten Einheiten ploetzlich einen Status, der nicht zu ihrer Disposition passt
      const [benutzt] = await q(`SELECT 1 FROM einsatz.einheit WHERE status_id=$1
        UNION ALL SELECT 1 FROM einsatz.einstellung WHERE $1 IN (status_disposition, status_abschluss)`, [alt.id]);
      if (benutzt) throw new Fehler(409, 'Kategorie ist nicht änderbar, solange der Status verwendet wird');
    }
    await q('UPDATE einsatz.status SET nummer=$1, name=$2, farbe=$3, kategorie=$4 WHERE id=$5', [...werte, alt.id]);
    return `Status ${alt.nummer} ${alt.name} geändert${`${alt.nummer} ${alt.name}` === text ? '' : `, heisst neu ${text}`}`;
  }),

  statusLoeschen: aendere(async (q, b) => {
    const s = await hole(q, 'status', b.id);
    await q('DELETE FROM einsatz.status WHERE id=$1', [s.id]);
    return `Status ${s.nummer} ${s.name} gelöscht`;
  }),

  statusOrdnen: ordne('status', 'Status'),
  feldOrdnen: ordne('formularfeld', 'Felder in der Einsatzmaske'),

  feldSpeichern: aendere(async (q, b) => {
    const alt = b.id ? await hole(q, 'formularfeld', b.id) : null;
    const name = pflicht(b.bezeichnung);
    const typ = STANDARDFELDER.includes(alt?.schluessel) ? alt.typ : pflicht(b.typ);
    const eigen = typ === 'auswahl' && !STANDARDFELDER.includes(alt?.schluessel);
    const optionen = eigen ? [...new Set(String(b.optionen ?? '').split('\n').map((o) => o.trim()).filter(Boolean))] : [];
    if (eigen && !optionen.length) throw new Fehler(400, 'Eine Auswahl braucht mindestens eine Möglichkeit');
    // ohne Stichwort waere ein Einsatz in keiner Liste erkennbar
    const fest = alt?.schluessel === 'stichwort';
    const werte = [name, typ, optionen, fest || Boolean(b.pflicht), fest || Boolean(b.aktiv)];
    if (!alt) {
      await q(`INSERT INTO einsatz.formularfeld (bezeichnung, typ, optionen, pflicht, aktiv, position)
        SELECT $1,$2,$3::text[],$4::boolean,$5::boolean, COALESCE(max(position), 0) + 1 FROM einsatz.formularfeld`, werte);
      return `Feld ${name} in der Einsatzmaske angelegt`;
    }
    await q('UPDATE einsatz.formularfeld SET bezeichnung=$1, typ=$2, optionen=$3, pflicht=$4, aktiv=$5 WHERE id=$6', [...werte, alt.id]);
    return `Feld ${alt.bezeichnung} in der Einsatzmaske geändert`;
  }),

  feldLoeschen: aendere(async (q, b) => {
    const f = await hole(q, 'formularfeld', b.id);
    if (STANDARDFELDER.includes(f.schluessel)) throw new Fehler(409, 'Standardfelder lassen sich nur ausblenden');
    await q('DELETE FROM einsatz.formularfeld WHERE id=$1', [f.id]);
    return `Feld ${f.bezeichnung} aus der Einsatzmaske gelöscht`;
  }),

  artOrdnen: ordne('notfallart', 'Notfallarten'),
  abschlussOrdnen: ordne('abschlussart', 'Abschlussarten'),

  artSpeichern: aendere(async (q, b) => {
    const werte = [pflicht(b.name), icon(b.icon), pflicht(b.farbe).toLowerCase(), Boolean(b.aktiv)];
    if (!b.id) {
      await q(`INSERT INTO einsatz.notfallart (name, icon, farbe, aktiv, position)
        SELECT $1,$2,$3,$4::boolean, COALESCE(max(position), 0) + 1 FROM einsatz.notfallart`, werte);
      return `Notfallart ${werte[0]} angelegt`;
    }
    const alt = await hole(q, 'notfallart', b.id);
    await q('UPDATE einsatz.notfallart SET name=$1, icon=$2, farbe=$3, aktiv=$4 WHERE id=$5', [...werte, alt.id]);
    await mindestensEine(q, 'notfallart');
    return `Notfallart ${alt.name} geändert${alt.name === werte[0] ? '' : `, heisst neu ${werte[0]}`}`;
  }),

  artLoeschen: aendere(async (q, b) => {
    const a = await hole(q, 'notfallart', b.id);
    await q('DELETE FROM einsatz.notfallart WHERE id=$1', [a.id]);
    await mindestensEine(q, 'notfallart');
    return `Notfallart ${a.name} gelöscht`;
  }),

  abschlussSpeichern: aendere(async (q, b) => {
    const werte = [pflicht(b.name), Boolean(b.aktiv)];
    if (!b.id) {
      await q(`INSERT INTO einsatz.abschlussart (name, aktiv, position)
        SELECT $1,$2::boolean, COALESCE(max(position), 0) + 1 FROM einsatz.abschlussart`, werte);
      return `Abschlussart ${werte[0]} angelegt`;
    }
    const alt = await hole(q, 'abschlussart', b.id);
    await q('UPDATE einsatz.abschlussart SET name=$1, aktiv=$2 WHERE id=$3', [...werte, alt.id]);
    await mindestensEine(q, 'abschlussart');
    return `Abschlussart ${alt.name} geändert${alt.name === werte[0] ? '' : `, heisst neu ${werte[0]}`}`;
  }),

  abschlussLoeschen: aendere(async (q, b) => {
    const a = await hole(q, 'abschlussart', b.id);
    await q('DELETE FROM einsatz.abschlussart WHERE id=$1', [a.id]);
    await mindestensEine(q, 'abschlussart');
    return `Abschlussart ${a.name} gelöscht`;
  }),

  stichwortSpeichern: aendere(async (q, b) => {
    const werte = [pflicht(b.name), b.artId ? zahl(b.artId) : null, b.prio ? zahl(b.prio) : null];
    if (b.id) await q('UPDATE einsatz.stichwort SET name=$1, art_id=$2, prio=$3 WHERE id=$4', [...werte, (await hole(q, 'stichwort', b.id)).id]);
    else await q('INSERT INTO einsatz.stichwort (name, art_id, prio) VALUES ($1,$2,$3)', werte);
    return `Stichwort ${werte[0]} gespeichert`;
  }),

  stichwortLoeschen: aendere(async (q, b) => {
    const s = await hole(q, 'stichwort', b.id);
    await q('DELETE FROM einsatz.stichwort WHERE id=$1', [s.id]);
    return `Stichwort ${s.name} gelöscht`;
  }),

  raumOrdnen: ordne('medizin.raum', 'Räume'),
  raumstatusOrdnen: ordne('medizin.raumstatus', 'Raumstatus'),

  raumSpeichern: aendere(async (q, b) => {
    const werte = [pflicht(b.name), zahl(b.typId), zahl(b.plaetze)];
    if (!b.id) {
      const [frei] = await q("SELECT id FROM medizin.raumstatus WHERE kategorie='frei' ORDER BY position, id LIMIT 1");
      await q(`INSERT INTO medizin.raum (name, typ_id, plaetze, status_id, position)
        SELECT $1,$2::int,$3::int,$4::int, COALESCE(max(position), 0) + 1 FROM medizin.raum`, [...werte, frei.id]);
      return `Raum ${werte[0]} angelegt`;
    }
    const alt = await hole(q, 'medizin.raum', b.id);
    await q('UPDATE medizin.raum SET name=$1, typ_id=$2, plaetze=$3 WHERE id=$4', [...werte, alt.id])
      .catch((e) => { throw e.code === '55006' ? new Fehler(409, 'Im Raum sind gerade mehr Patienten als neue Plätze') : e; });
    return `Raum ${alt.name} geändert${alt.name === werte[0] ? '' : `, heisst neu ${werte[0]}`}`;
  }),

  raumLoeschen: aendere(async (q, b) => {
    const r = await hole(q, 'medizin.raum', b.id);
    const [belegt] = await q("SELECT 1 FROM medizin.raumstatus WHERE id=$1 AND kategorie='belegt'", [r.status_id]);
    if (belegt) throw new Fehler(409, 'Raum ist gerade belegt');
    // Raeume mit mehreren Plaetzen heissen «Frei», solange noch Platz ist. Ob jemand drin ist, sieht hier nur der Fremdschluessel.
    await q('DELETE FROM medizin.raum WHERE id=$1', [r.id]).catch((e) => { throw e.code === '23503' ? new Fehler(409, 'Raum ist gerade belegt') : e; });
    return `Raum ${r.name} gelöscht`;
  }),

  raumtypSpeichern: aendere(async (q, b) => {
    const werte = [pflicht(b.name), icon(b.icon), Boolean(b.zaehlt)];
    if (b.id) await q('UPDATE medizin.raumtyp SET name=$1, icon=$2, zaehlt=$3 WHERE id=$4', [...werte, (await hole(q, 'medizin.raumtyp', b.id)).id]);
    else await q('INSERT INTO medizin.raumtyp (name, icon, zaehlt) VALUES ($1,$2,$3)', werte);
    return `Raumtyp ${werte[0]} gespeichert${werte[2] ? '' : ', zählt nicht zur Auslastung'}`;
  }),

  raumtypLoeschen: aendere(async (q, b) => {
    const t = await hole(q, 'medizin.raumtyp', b.id);
    await q('DELETE FROM medizin.raumtyp WHERE id=$1', [t.id]);
    return `Raumtyp ${t.name} gelöscht`;
  }),

  raumstatusSpeichern: aendere(async (q, b) => {
    const werte = [pflicht(b.name), pflicht(b.farbe).toLowerCase(), pflicht(b.kategorie)];
    if (!b.id) {
      await q(`INSERT INTO medizin.raumstatus (name, farbe, kategorie, position)
        SELECT $1,$2,$3, COALESCE(max(position), 0) + 1 FROM medizin.raumstatus`, werte);
      return `Raumstatus ${werte[0]} angelegt`;
    }
    const alt = await hole(q, 'medizin.raumstatus', b.id);
    if (alt.kategorie !== werte[2]) {
      const [benutzt] = await q(`SELECT 1 FROM medizin.raum WHERE status_id=$1
        UNION ALL SELECT 1 FROM medizin.raumeinstellung WHERE $1 IN (status_belegung, status_verlassen)`, [alt.id]);
      if (benutzt) throw new Fehler(409, 'Kategorie ist nicht änderbar, solange der Status verwendet wird');
    }
    await q('UPDATE medizin.raumstatus SET name=$1, farbe=$2, kategorie=$3 WHERE id=$4', [...werte, alt.id]);
    await freierStatus(q);
    return `Raumstatus ${alt.name} geändert${alt.name === werte[0] ? '' : `, heisst neu ${werte[0]}`}`;
  }),

  raumstatusLoeschen: aendere(async (q, b) => {
    const s = await hole(q, 'medizin.raumstatus', b.id);
    await q('DELETE FROM medizin.raumstatus WHERE id=$1', [s.id]);
    await freierStatus(q);
    return `Raumstatus ${s.name} gelöscht`;
  }),

  raumeinstellungSpeichern: aendere(async (q, b) => {
    const ids = [zahl(b.statusBelegung), zahl(b.statusVerlassen)];
    const status = await q('SELECT * FROM medizin.raumstatus WHERE id = ANY($1::int[]) FOR SHARE', [ids]);
    const [belegung, verlassen] = ids.map((id) => status.find((s) => s.id === id)?.kategorie);
    if (belegung !== 'belegt' || !['frei', 'gesperrt'].includes(verlassen)) throw new Fehler(400, 'Dieser Status passt nicht');
    await q('UPDATE medizin.raumeinstellung SET status_belegung=$1, status_verlassen=$2', ids);
    return 'Automatische Raumstatus geändert';
  }),

  auslastungSpeichern: aendere(async (q, b) => {
    const [gelb, rot] = [zahl(b.gelb), zahl(b.rot)];
    if (!(gelb >= 1 && gelb < rot && rot <= 100)) throw new Fehler(400, 'Gelb muss unter Rot liegen, beide zwischen 1 und 100 Prozent');
    await q('UPDATE medizin.raumeinstellung SET auslastung_gelb=$1, auslastung_rot=$2', [gelb, rot]);
    return `Auslastung im Notfallzentrum: Gelb ab ${gelb} %, Rot ab ${rot} %`;
  }),

  kompetenzenSpeichern: aendere(async (q, b) => {
    const werte = Object.keys(KOMPETENZEN).map((k) => Boolean(b[k]));
    await q('UPDATE medizin.raumeinstellung SET medikamente=$1, zugaenge=$2', werte);
    return `Kompetenzen im Notfallzentrum: ${Object.values(KOMPETENZEN).map((k, i) => `${k.name} ${werte[i] ? 'ein' : 'aus'}`).join(', ')}`;
  }),

  /** Die fuenf Stufen des Manchester Triage Systems stehen fest, deshalb kein Anlegen und Loeschen. */
  sichtungsstufeSpeichern: aendere(async (q, b) => {
    const minuten = (wert, min) => {
      const n = Number(wert);
      if (wert === '' || wert == null || !Number.isInteger(n) || n < min || n > 1440) throw new Fehler(400, `Zeiten in ganzen Minuten angeben, zwischen ${min} und 1440`);
      return n;
    };
    const farbe = pflicht(b.farbe).toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(farbe)) throw new Fehler(400, 'Ungültige Farbe');
    const werte = [pflicht(b.name), farbe, minuten(b.wartezeit, 0), b.reevaluation ? minuten(b.reevaluation, 1) : null, String(b.beschreibung ?? '').trim()];
    const alt = await hole(q, 'medizin.sichtungsstufe', b.id);
    await q('UPDATE medizin.sichtungsstufe SET name=$1, farbe=$2, wartezeit=$3, reevaluation=$4, beschreibung=$5 WHERE id=$6', [...werte, alt.id]);
    return `Sichtungsstufe ${alt.id} ${alt.name} geändert${alt.name === werte[0] ? '' : `, heisst neu ${werte[0]}`}${alt.wartezeit === werte[2] ? '' : `, maximale Wartezeit ${alt.wartezeit} → ${werte[2]} min`}`;
  }),

  /** Erster und letzter Tag fuer die Gesamtstatistik, beide leer = kein Zeitraum. */
  veranstaltungSpeichern: aendere(async (q, b) => {
    const tage = [b.beginn, b.ende].map((t) => String(t ?? '').trim());
    if (tage.every((t) => !t)) {
      if (await testdaten.lies(q)) throw new Fehler(409, 'Zuerst die Testdaten entfernen: Ohne Beginn würden sie nie gelöscht');
      await q('UPDATE einsatz.einstellung SET beginn=NULL, ende=NULL');
      return 'Zeitraum der Veranstaltung entfernt';
    }
    const [von, bis] = tage.map((t) => { const d = /^20\d\d-\d\d-\d\d$/.test(t) && new Date(`${t}T00:00:00Z`); return d && !isNaN(d) && d.toISOString().startsWith(t) ? +d : NaN; });
    if (isNaN(von) || isNaN(bis)) throw new Fehler(400, 'Bitte Beginn und Ende als Datum angeben');
    if (bis < von) throw new Fehler(400, 'Das Ende liegt vor dem Beginn');
    if (bis - von >= 60 * 86_400_000) throw new Fehler(400, 'Die Veranstaltung darf höchstens 60 Tage dauern');
    await q('UPDATE einsatz.einstellung SET beginn=$1, ende=$2', tage);
    return `Zeitraum der Veranstaltung: ${tage.map((t) => t.split('-').reverse().map(Number).join('.')).join(' bis ')}`;
  }),

  /** Untergrenzen der Gefahrenstufen 2 bis 5, darunter gilt Stufe 1. */
  windSpeichern: aendere(async (q, b) => {
    const ab = [b.ab2, b.ab3, b.ab4, b.ab5].map(zahl);
    if (!ab.every((g, i) => g > (ab[i - 1] ?? 0) && g <= 250)) throw new Fehler(400, 'Die Grenzwerte müssen von Stufe zu Stufe steigen, höchstens bis 250 km/h');
    await q('UPDATE einsatz.einstellung SET wind_ab2=$1, wind_ab3=$2, wind_ab4=$3, wind_ab5=$4', ab);
    return `Gefahrenstufen Wind: ${ab.map((g, i) => `Stufe ${i + 2} ab ${g}`).join(', ')} km/h`;
  }),

  /** Die Werte dazu holt scripts/wind.mjs einige Sekunden spaeter. */
  messstationSpeichern: aendere(async (q, b) => {
    const [s] = await q('SELECT * FROM einsatz.messstation WHERE kuerzel=$1', [String(b.kuerzel ?? '')]);
    if (!s) throw new Fehler(400, 'Diese Messstation gibt es nicht');
    await q('UPDATE einsatz.einstellung SET messstation=$1', [s.kuerzel]);
    return `Messstation für den Wind: ${s.name} (${s.kanton}, ${s.hoehe} m ü. M.)`;
  }),

  wartezeitWarnungSpeichern: aendere(async (q, b) => {
    const prozent = zahl(b.prozent);
    if (prozent > 99) throw new Fehler(400, 'Die Warnung muss zwischen 1 und 99 Prozent liegen');
    await q('UPDATE medizin.raumeinstellung SET wartezeit_warnung=$1', [prozent]);
    return `Wartezeit im Notfallzentrum: Warnung ab ${prozent} %`;
  }),

  entlassungsgrundOrdnen: ordne('medizin.entlassungsgrund', 'Entlassungsgründe'),

  entlassungsgrundSpeichern: aendere(async (q, b) => {
    const werte = [pflicht(b.name), icon(b.icon), Boolean(b.aktiv)];
    if (!b.id) {
      await q(`INSERT INTO medizin.entlassungsgrund (name, icon, aktiv, position)
        SELECT $1,$2,$3::boolean, COALESCE(max(position), 0) + 1 FROM medizin.entlassungsgrund`, werte);
      return `Entlassungsgrund ${werte[0]} angelegt`;
    }
    const alt = await hole(q, 'medizin.entlassungsgrund', b.id);
    await q('UPDATE medizin.entlassungsgrund SET name=$1, icon=$2, aktiv=$3 WHERE id=$4', [...werte, alt.id]);
    await mindestensEine(q, 'medizin.entlassungsgrund');
    return `Entlassungsgrund ${alt.name} geändert${alt.name === werte[0] ? '' : `, heisst neu ${werte[0]}`}`;
  }),

  entlassungsgrundLoeschen: aendere(async (q, b) => {
    const g = await hole(q, 'medizin.entlassungsgrund', b.id);
    await q('DELETE FROM medizin.entlassungsgrund WHERE id=$1', [g.id]);
    await mindestensEine(q, 'medizin.entlassungsgrund');
    return `Entlassungsgrund ${g.name} gelöscht`;
  }),

  vitalfeldOrdnen: ordne('medizin.vitalfeld', 'Vitalwerte'),

  vitalfeldSpeichern: aendere(async (q, b) => {
    const grenze = (v) => {
      if (b.typ === 'text' || v == null || v === '') return null;
      if (!Number.isFinite(Number(v))) throw new Fehler(400, 'Ungültige Zahl');
      return Number(v);
    };
    const werte = [pflicht(b.name), b.typ, b.typ === 'text' ? '' : String(b.einheit ?? '').trim(), grenze(b.min), grenze(b.max), Boolean(b.aktiv)];
    if (werte[3] != null && werte[4] != null && werte[3] >= werte[4]) throw new Fehler(400, 'Der kleinste Wert muss unter dem grössten liegen');
    if (!b.id) {
      await q(`INSERT INTO medizin.vitalfeld (name, typ, einheit, min, max, aktiv, position)
        SELECT $1,$2,$3,$4::float8,$5::float8,$6::boolean, COALESCE(max(position), 0) + 1 FROM medizin.vitalfeld`, werte);
      return `Vitalwert ${werte[0]} angelegt`;
    }
    const alt = await hole(q, 'medizin.vitalfeld', b.id);
    await q('UPDATE medizin.vitalfeld SET name=$1, typ=$2, einheit=$3, min=$4, max=$5, aktiv=$6 WHERE id=$7', [...werte, alt.id]);
    await mindestensEine(q, 'medizin.vitalfeld');
    return `Vitalwert ${alt.name} geändert${alt.name === werte[0] ? '' : `, heisst neu ${werte[0]}`}`;
  }),

  vitalfeldLoeschen: aendere(async (q, b) => {
    const f = await hole(q, 'medizin.vitalfeld', b.id);
    await q('DELETE FROM medizin.vitalfeld WHERE id=$1', [f.id]);
    await mindestensEine(q, 'medizin.vitalfeld');
    return `Vitalwert ${f.name} gelöscht`;
  }),

  zuordnungSpeichern: aendere(async (q, b) => {
    if (!Object.hasOwn(ROLLEN, b.rolle)) throw new Fehler(400, 'Unbekannte Rolle');
    const angekreuzt = b.rolle === 'admin' ? Object.keys(ADMINBEREICHE).filter((x) => b[x]) : [], bereiche = angekreuzt.includes('system') ? ['system'] : angekreuzt;
    if (b.rolle === 'admin' && !bereiche.length) throw new Fehler(400, 'Mindestens einen Bereich ankreuzen');
    const werte = [b.rolle, zahl(b.gruppeId), pflicht(b.gruppeName), String(b.cevidbRolle ?? '').trim(), bereiche];
    if (b.id) await q('UPDATE einsatz.rollenzuordnung SET rolle=$1, gruppe_id=$2, gruppe_name=$3, cevidb_rolle=$4, bereiche=$5 WHERE id=$6', [...werte, (await hole(q, 'rollenzuordnung', b.id)).id]);
    else await q('INSERT INTO einsatz.rollenzuordnung (rolle, gruppe_id, gruppe_name, cevidb_rolle, bereiche) VALUES ($1,$2,$3,$4,$5)', werte);
    const umfang = b.rolle !== 'admin' ? '' : ` (${bereiche[0] === 'system' ? 'Vollzugriff' : bereiche.map((x) => ADMINBEREICHE[x]).join(', ')})`;
    return `Rolle ${ROLLEN[b.rolle]}${umfang} für Cevi.DB-Gruppe ${werte[1]} ${werte[2]}${werte[3] && `, nur ${werte[3]}`} gespeichert`;
  }),

  /** Die Pruefung fragt die Cevi.DB und laeuft darum vor der Transaktion. */
  cevidbSpeichern: async (user, b) => {
    const neu = await neueInstanz(b);
    return aendere(async (q) => {
      // Sonst kaeme nach dem Wechsel niemand mehr in die Administration
      if (neu?.secret && neu.adresse !== (await fuerAdmin(q)).server && !(await q("SELECT 1 FROM einsatz.rollenzuordnung WHERE rolle='admin' AND 'system' = ANY(bereiche) LIMIT 1")).length)
        throw new Fehler(409, 'Zuerst unten bei «Administration» eine Gruppe dieser Cevi.DB mit «System» eintragen');
      await q('DELETE FROM einsatz.cevidb');
      if (neu) await q('INSERT INTO einsatz.cevidb (adresse, client_id, client_secret) VALUES ($1,$2,$3)', [neu.adresse, neu.clientId, neu.secret]);
      return `Cevi.DB ist ${neu ? neu.adresse : 'wieder die vom Server vorgegebene'}`;
    })(user, b);
  },

  zuordnungLoeschen: aendere(async (q, b) => {
    const z = await hole(q, 'rollenzuordnung', b.id);
    await q('DELETE FROM einsatz.rollenzuordnung WHERE id=$1', [z.id]);
    return `Rolle ${ROLLEN[z.rolle]} für Cevi.DB-Gruppe ${z.gruppe_id} ${z.gruppe_name} entfernt`;
  }),

  /** Zeigt, was geloescht wuerde, und gibt einen Code aus. Er gilt 5 Minuten, fuer eine Person, einen Umfang und einen Versuch. */
  testdatenAktivieren: aendere(async (q) => {
    await testdaten.aktiviere(q, await lies(q));
    return 'Testdaten aktiviert';
  }),
  testdatenEntfernen: aendere(async (q) => {
    if (!await testdaten.loesche(q)) throw new Fehler(409, 'Es gibt keine Testdaten');
    return 'Testdaten entfernt';
  }),

  loeschcode: async (user, b) => {
    if (!Object.hasOwn(LOESCHUMFANG, b.umfang)) throw new Fehler(400, 'Unbekannter Umfang');
    const [{ bestand }] = await tx('admin', (q) => q('SELECT einsatz.datenbestand() AS bestand'));
    const jetzt = Date.now();
    for (const [id, c] of codes) if (c.bis < jetzt || c.user === user) codes.delete(id);
    const id = randomUUID();
    const code = Array.from({ length: 6 }, () => ZEICHEN[randomInt(ZEICHEN.length)]).join('');
    codes.set(id, { user, code, umfang: b.umfang, bis: jetzt + 5 * 60_000 });
    return { id, code, umfang: b.umfang, bestand };
  },

  datenLoeschen: aendere(async (q, b, user) => {
    const c = codes.get(b.codeId);
    if (!c || c.user !== user || c.bis < Date.now()) throw new Fehler(409, 'Der Code ist abgelaufen, bitte neu beginnen');
    codes.delete(b.codeId);
    if (b.verstanden !== 'on' || pflicht(b.code).toUpperCase() !== c.code) throw new Fehler(400, 'Der Code stimmt nicht. Es wurde nichts gelöscht');
    await testdaten.loesche(q); // samt den Einheiten und Raeumen, die nur fuer sie da sind
    await q('SELECT einsatz.daten_loeschen($1::boolean)', [c.umfang === 'alles']);
    return LOESCHUMFANG[c.umfang];
  }),

  logoSpeichern: aendere(async (q, b) => {
    if (!Object.hasOwn(LOGOS, b.variante)) throw new Fehler(400, 'Unbekannte Variante');
    const [, typ, daten] = /^data:(image\/(?:svg\+xml|png|jpeg|webp));base64,([A-Za-z0-9+\/=]+)$/.exec(b.datei ?? '') ?? [];
    if (!typ) throw new Fehler(400, 'Das Logo muss SVG, PNG, JPEG oder WebP sein');
    const bild = Buffer.from(daten, 'base64');
    if (bild.length > 512000) throw new Fehler(400, 'Das Logo darf höchstens 500 KB gross sein');
    await q('INSERT INTO einsatz.logo (typ, daten, variante) VALUES ($1,$2,$3) ON CONFLICT (variante) DO UPDATE SET typ=EXCLUDED.typ, daten=EXCLUDED.daten', [typ, bild, b.variante]);
    return `Logo für die ${LOGOS[b.variante][0]} Ansicht geändert`;
  }),

  logoLoeschen: aendere(async (q, b) => {
    if (!Object.hasOwn(LOGOS, b.variante)) throw new Fehler(400, 'Unbekannte Variante');
    await q('DELETE FROM einsatz.logo WHERE variante=$1', [b.variante]);
    return `Logo für die ${LOGOS[b.variante][0]} Ansicht auf Standard zurückgesetzt`;
  }),

  einstellungSpeichern: aendere(async (q, b) => {
    const disposition = await hole(q, 'status', b.statusDisposition);
    const abschluss = await hole(q, 'status', b.statusAbschluss);
    if (disposition.kategorie !== 'im_einsatz' || abschluss.kategorie !== 'bereit') throw new Fehler(400, 'Status passt nicht zu diesem Schritt');
    await q('UPDATE einsatz.einstellung SET status_disposition=$1, status_abschluss=$2', [disposition.id, abschluss.id]);
    return `Automatische Status: Disposition ${disposition.nummer} ${disposition.name}, Abschluss ${abschluss.nummer} ${abschluss.name}`;
  }),
};

/** Ohne Anmeldung lesbar, weil es auch auf der Login-Seite steht. */
export async function logo(variante) {
  if (!Object.hasOwn(LOGOS, variante)) throw new Fehler(404, 'Nicht gefunden');
  const [eigenes] = await tx('admin', (q) => q('SELECT typ, daten FROM einsatz.logo WHERE variante=$1', [variante]));
  return eigenes ?? { typ: 'image/svg+xml', daten: await readFile(join(process.cwd(), 'public', LOGOS[variante][1])) };
}
