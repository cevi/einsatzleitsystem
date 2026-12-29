import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tx } from './db.js';
import { Fehler, pflicht, zahl } from './fehler.js';
import { ROLLEN, STANDARDFELDER } from './konstanten.js';

/** Aenderung an Stammdaten: eine Transaktion samt Eintrag im allgemeinen Journal der EZ. */
const aendere = (fn) => async (user, b) => {
  try {
    return await tx('admin', async (q) => {
      const text = await fn(q, b);
      await q('INSERT INTO einsatz.journal (autor, automatisch, text) VALUES ($1,true,$2)', [user, `Administration: ${text}`]);
    });
  } catch (error) {
    if (error.code === '23505') throw new Fehler(409, 'Name oder Nummer ist schon vergeben');
    if (error.code === '23503') throw new Fehler(409, 'Eintrag wird noch verwendet');
    throw error;
  }
};

/** Neue Reihenfolge einer ganzen Liste. */
const ordne = (tabelle, was) => aendere(async (q, b) => {
  const ids = Array.isArray(b.ids) ? b.ids.map(zahl) : [];
  const alle = await q(`SELECT id FROM einsatz.${tabelle} ORDER BY id FOR UPDATE`);
  if (String([...ids].sort((x, y) => x - y)) !== String(alle.map((z) => z.id))) throw new Fehler(409, 'Die Liste wurde inzwischen geändert');
  await q(`UPDATE einsatz.${tabelle} t SET position = n.position
    FROM unnest($1::int[]) WITH ORDINALITY n(id, position) WHERE t.id = n.id`, [ids]);
  return `Reihenfolge der ${was} geändert`;
});

async function hole(q, tabelle, id) {
  const [z] = await q(`SELECT * FROM einsatz.${tabelle} WHERE id=$1 FOR UPDATE`, [zahl(id)]);
  if (!z || z.geloescht) throw new Fehler(404, 'Eintrag gibt es nicht mehr');
  return z;
}

const icon = (name) => {
  if (!/^[a-z0-9-]+$/.test(name ?? '') || !existsSync(join(process.cwd(), 'public/lucide', `${name}.svg`))) throw new Fehler(400, 'Unbekanntes Icon');
  return name;
};

export const stammdaten = () => tx('admin', async (q) => ({
  einheiten: await q(`SELECT e.id, e.name, e.typ_id, d.id IS NOT NULL AS im_einsatz FROM einsatz.einheit e
    JOIN einsatz.einheitstyp t ON t.id = e.typ_id
    LEFT JOIN einsatz.disposition d ON d.einheit_id = e.id AND d.bis IS NULL
    WHERE e.geloescht IS NULL ORDER BY t.name, e.name`),
  typen: await q('SELECT * FROM einsatz.einheitstyp ORDER BY name'),
  status: await q('SELECT * FROM einsatz.status ORDER BY position, id'),
  felder: await q('SELECT * FROM einsatz.formularfeld ORDER BY position, id'),
  zuordnungen: await q('SELECT * FROM einsatz.rollenzuordnung ORDER BY gruppe_id, cevidb_rolle'),
  eigenesLogo: (await q('SELECT 1 FROM einsatz.logo')).length > 0,
  einstellung: (await q('SELECT status_disposition, status_abschluss FROM einsatz.einstellung'))[0],
}));

export const aktionen = {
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

  zuordnungSpeichern: aendere(async (q, b) => {
    if (!Object.hasOwn(ROLLEN, b.rolle)) throw new Fehler(400, 'Unbekannte Rolle');
    const werte = [b.rolle, zahl(b.gruppeId), pflicht(b.gruppeName), String(b.cevidbRolle ?? '').trim()];
    if (b.id) await q('UPDATE einsatz.rollenzuordnung SET rolle=$1, gruppe_id=$2, gruppe_name=$3, cevidb_rolle=$4 WHERE id=$5', [...werte, (await hole(q, 'rollenzuordnung', b.id)).id]);
    else await q('INSERT INTO einsatz.rollenzuordnung (rolle, gruppe_id, gruppe_name, cevidb_rolle) VALUES ($1,$2,$3,$4)', werte);
    return `Rolle ${ROLLEN[b.rolle]} für Cevi.DB-Gruppe ${werte[1]} ${werte[2]}${werte[3] && `, nur ${werte[3]}`} gespeichert`;
  }),

  zuordnungLoeschen: aendere(async (q, b) => {
    const z = await hole(q, 'rollenzuordnung', b.id);
    await q('DELETE FROM einsatz.rollenzuordnung WHERE id=$1', [z.id]);
    return `Rolle ${ROLLEN[z.rolle]} für Cevi.DB-Gruppe ${z.gruppe_id} ${z.gruppe_name} entfernt`;
  }),

  logoSpeichern: aendere(async (q, b) => {
    const [, typ, daten] = /^data:(image\/(?:svg\+xml|png|jpeg|webp));base64,([A-Za-z0-9+\/=]+)$/.exec(b.datei ?? '') ?? [];
    if (!typ) throw new Fehler(400, 'Das Logo muss SVG, PNG, JPEG oder WebP sein');
    const bild = Buffer.from(daten, 'base64');
    if (bild.length > 512000) throw new Fehler(400, 'Das Logo darf höchstens 500 KB gross sein');
    await q('INSERT INTO einsatz.logo (typ, daten) VALUES ($1,$2) ON CONFLICT (id) DO UPDATE SET typ=EXCLUDED.typ, daten=EXCLUDED.daten', [typ, bild]);
    return 'Logo geändert';
  }),

  logoLoeschen: aendere(async (q) => {
    await q('DELETE FROM einsatz.logo');
    return 'Logo auf Standard zurückgesetzt';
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
export async function logo() {
  const [eigenes] = await tx('admin', (q) => q('SELECT typ, daten FROM einsatz.logo'));
  return eigenes ?? { typ: 'image/svg+xml', daten: await readFile(join(process.cwd(), 'public/logo.svg')) };
}
