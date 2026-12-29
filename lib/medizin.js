import { tx } from './db.js';
import { Fehler, pflicht, zahl } from './fehler.js';

const protokoll = (q, id, autor, art, text) =>
  q('INSERT INTO medizin.protokoll (patient_id, autor, art, text) VALUES ($1,$2,$3,$4)', [id, autor, art, text]);

export const uebersicht = () => tx('nfz', async (q) => ({
  angemeldet: await q(`SELECT a.* FROM core.anmeldung a
    WHERE NOT EXISTS (SELECT 1 FROM medizin.patient p WHERE p.anmeldung_id = a.id) ORDER BY a.id`),
  patienten: await q('SELECT * FROM medizin.patient ORDER BY geschlossen IS NOT NULL, eroeffnet'),
}));

/** Jedes Oeffnen einer Akte wird festgehalten. */
export const akte = (user, id) => tx('nfz', async (q) => {
  const [patient] = await q('SELECT * FROM medizin.patient WHERE id=$1', [zahl(id)]);
  if (!patient) throw new Fehler(404, 'Patient unbekannt');
  await q('INSERT INTO medizin.zugriff (patient_id, autor) VALUES ($1,$2)', [patient.id, user]);
  return { patient, protokoll: await q('SELECT * FROM medizin.protokoll WHERE patient_id=$1 ORDER BY id', [patient.id]) };
});

async function offen(q, id) {
  const [p] = await q('SELECT * FROM medizin.patient WHERE id=$1 FOR UPDATE', [zahl(id)]);
  if (!p) throw new Fehler(404, 'Patient unbekannt');
  if (p.geschlossen) throw new Fehler(409, 'Akte ist abgeschlossen');
  return p;
}

export const aktionen = {
  patientNeu: (user, b) => tx('nfz', async (q) => {
    // USB-Leser liefern die UID oft mit Trennzeichen, z.B. 04:A1:B2:...
    const uid = (b.uid ?? '').replace(/[^0-9a-f]/gi, '').toUpperCase() || null;
    if (uid && uid.length !== 14) throw new Fehler(400, 'Band-UID muss 14 Hex-Zeichen haben');
    const [person] = uid ? await q('SELECT * FROM medizin.person WHERE uid=$1', [uid]) : [];
    if (uid && !person && !b.name?.trim()) throw new Fehler(404, 'Band unbekannt, bitte Namen von Hand erfassen');
    const [p] = await q(`INSERT INTO medizin.patient (anmeldung_id, uid, name, geburtsdatum, hof)
      VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [b.anmeldungId ? zahl(b.anmeldungId) : null, uid, person?.name ?? (b.name?.trim() || 'Unbekannt'),
       person?.geburtsdatum ?? null, person?.hof ?? null]);
    await protokoll(q, p.id, user, 'system', b.anmeldungId ? 'Aufnahme aus Anmeldung der EZ' : 'Aufnahme zu Fuss');
    return { id: p.id };
  }),

  eintrag: (user, b) => tx('nfz', async (q) => {
    const p = await offen(q, b.patientId);
    await protokoll(q, p.id, user, b.art, pflicht(b.text));
  }),

  sichtung: (user, b) => tx('nfz', async (q) => {
    const p = await offen(q, b.patientId);
    await q('UPDATE medizin.patient SET sichtung=$1 WHERE id=$2', [b.sichtung, p.id]);
    await protokoll(q, p.id, user, 'system', `Sichtung: ${p.sichtung} → ${b.sichtung}`);
  }),

  entlassen: (user, b) => tx('nfz', async (q) => {
    const p = await offen(q, b.patientId);
    await protokoll(q, p.id, user, 'uebergabe', pflicht(b.text));
    await q('UPDATE medizin.patient SET geschlossen=now() WHERE id=$1', [p.id]);
  }),
};
