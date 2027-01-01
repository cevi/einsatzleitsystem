import { liesBand } from '../../lib/band.js';
import { Fehler } from '../../lib/fehler.js';
import { liesFormular } from '../../lib/formular.js';
import { ADMINBEREICHE, einsatzId, gesperrt, notruftext, uebergabetext } from '../../lib/konstanten.js';
import { liesGabe, normal, suchwoerter } from '../../lib/medikament.js';
import { liesAllergien, liesSampler, samplerstand } from '../../lib/sampler.js';
import { GABEN, beendeteGabe, beiEntlassung, geaenderteGabe, neueGabe } from '../../lib/gaben.js';
import { anruftext, anzeige, einsatzZu, findeAnruf, fuerLage, melde, meldetext, rufnummer } from '../../lib/telefon.js';
import { liesZeitpunkt } from '../../lib/zeit.js';
import ARZNEIMITTEL from './arzneimittel.json' with { type: 'json' };
import START from './stammdaten.json' with { type: 'json' };

/**
 * Server fuer die Filme der Anleitung. Laeuft nur im Browser und speichert nichts.
 * Texte und Regeln entsprechen lib/einsatz.js, lib/medizin.js und lib/admin.js. Bilden Filme etwas Neues ab, hier nachfuehren.
 */
export function beispielserver(rolle, name) {
  const s = structuredClone(START);
  Object.assign(s, { einheiten: [], raeume: [], einsaetze: [], notrufe: [], anrufe: [], telefone: [], journal: [], anmeldungen: [], patienten: [], besuche: [], protokoll: [], sauerstoff: [], infusion: [], dateien: [], bilder: {}, zuordnungen: [], cevidb: { adresse: 'https://db.cevi.ch', clientId: 'beispiel', eigene: false, server: 'https://db.cevi.ch', aktiv: true, rueckruf: 'https://els.example/api/auth/callback/cevi-db' }, eigeneLogos: [], lager: [],
    personen: [{ uid: '04A1B2C3D4E5F6', name: 'Anna Muster', geburtsdatum: '2012-04-03T00:00:00.000Z', hof: 'Testhof Nord' }, { uid: '04112233445566', name: 'Beat Beispiel', geburtsdatum: '2004-11-20T00:00:00.000Z', hof: 'Testhof Süd' }] });
  for (const [n, typ] of [['Sani 1', 1], ['Sani 2', 1], ['Security 1', 2], ['Security 2', 2], ['Feuerwehr 1', 3]]) s.einheiten.push({ id: s.einheiten.length + 1, name: n, typ_id: typ, status_id: s.einstellung.status_abschluss, einsatz_id: null });
  let vor = 0; // Minuten in der Vergangenheit, nur waehrend die Ausgangslage entsteht
  const jetzt = () => new Date(Date.now() - vor * 60_000).toISOString();
  const neu = (liste, werte) => { const x = { id: Math.max(0, ...liste.map((y) => y.id)) + 1, ...werte }; liste.push(x); return x; };
  const von = (liste, id) => { const x = liste.find((y) => y.id === Number(id)); if (!x) throw new Fehler(404, 'Nicht gefunden'); return x; };
  const journal = (einsatz_id, text, automatisch = true) => neu(s.journal, { zeit: jetzt(), autor: name, einsatz_id, text, automatisch });
  const protokoll = (patient_id, art, text, rest) => neu(s.protokoll, { patient_id, zeit: jetzt(), autor: name, art, text, werte: null, medikament: null, bild_id: null, entfernt: null, geschehen: null, ...rest });
  const status = (u) => von(s.status, u.status_id);

  const disponiere = (einsatz, id) => {
    const u = von(s.einheiten, id);
    if (status(u).kategorie !== 'bereit') throw new Fehler(409, `${u.name} ist nicht einsatzbereit`);
    Object.assign(u, { einsatz_id: einsatz.id, status_id: s.einstellung.status_disposition });
    journal(einsatz.id, `${u.name} disponiert`);
  };
  const offeneAnrufe = (nummer, id) => s.anrufe.filter((a) => !a.einsatz_id && !a.erledigt && (a.id === id || (nummer && a.nummer === nummer)));
  const anrufeZuordnen = (einsatzId, anrufe, automatisch) => { for (const a of anrufe) { Object.assign(a, { einsatz_id: einsatzId, automatisch });
    journal(einsatzId, `${anruftext(a, new Date(jetzt()))}${automatisch ? ', gleiche Nummer, automatisch zugeordnet' : ' zugeordnet'}`); } };
  const offenerAnruf = (id) => { const a = s.anrufe.find((x) => x.id === Number(id) && !x.einsatz_id && !x.erledigt); if (!a) throw new Fehler(409, 'Anruf ist schon erledigt oder zugeordnet'); return a; };
  const drin = (raum) => s.patienten.filter((p) => p.raum_id === raum.id).length;
  const frei = () => s.raumstatus.find((x) => x.kategorie === 'frei').id;
  const raumwechsel = (p, ziel) => {
    const alt = p.raum_id && von(s.raeume, p.raum_id), raum = ziel && von(s.raeume, ziel);
    if (raum && drin(raum) + 1 >= raum.plaetze) raum.status_id = s.raumeinstellung.status_belegung;
    if (alt) alt.status_id = alt.plaetze === 1 ? s.raumeinstellung.status_verlassen : frei();
    Object.assign(p, { raum_id: ziel ? Number(ziel) : null, seit: jetzt() });
    return `${alt?.name ?? 'Wartezimmer'} → ${raum?.name ?? 'Wartezimmer'}`;
  };
  const aufnehmen = (p, anmeldung, text, anliegen) => {
    neu(s.besuche, { patient_id: p.id, zeit: jetzt(), anliegen });
    if (anmeldung) anmeldung.erledigt = true;
    protokoll(p.id, 'system', text);
    if (anmeldung?.einschaetzung) protokoll(p.id, 'einschaetzung', anmeldung.einschaetzung);
  };
  const allergienUebernehmen = (p, faelle) => {
    const frueher = faelle.find((f) => f.id !== p.id && f.allergien)?.allergien;
    if (frueher) { p.allergien = frueher; protokoll(p.id, 'system', `Allergien aus früherem Fall übernommen: ${frueher}`); }
  };
  const geschehen = (b) => ({ geschehen: liesZeitpunkt(b.zeitpunkt, von(s.patienten, b.patientId).eroeffnet)?.toISOString() ?? null });
  const iso = (g) => ({ ...g, beginn: new Date(g.beginn).toISOString(), ende: g.ende && new Date(g.ende).toISOString() });
  const halteFest = (typ, id, eintraege) => { for (const [text, t] of eintraege) protokoll(id, typ, text, { geschehen: t?.toISOString() ?? null }); };
  const speichereGabe = (typ, alt, { gabe, eintraege }) => { Object.assign(alt, iso(gabe), { version: alt.version + 1 }); halteFest(typ, alt.patient_id, eintraege); };
  const erlaubt = (art) => { const grund = gesperrt(art, s.raumeinstellung); if (grund) throw new Fehler(409, grund); };
  const gabenaktionen = (typ) => ({
    [`nfz/${typ}Neu`]: (b) => {
      erlaubt(typ);
      const { gabe, eintraege } = neueGabe(typ, b, von(s.patienten, b.patientId).eroeffnet, new Date(jetzt()));
      halteFest(typ, b.patientId, eintraege);
      return { id: neu(s[typ], { patient_id: b.patientId, ...iso(gabe), version: 1 }).id };
    },
    [`nfz/${typ}Aendern`]: (b) => {
      const alt = von(s[typ], b.id);
      if (alt.version !== b.version) throw new Fehler(409, 'Das wurde inzwischen geändert, bitte neu öffnen');
      speichereGabe(typ, alt, geaenderteGabe(typ, alt, b, von(s.patienten, b.patientId).eroeffnet));
    },
    [`nfz/${typ}Beenden`]: (b) => { const alt = von(s[typ], b.id); speichereGabe(typ, alt, beendeteGabe(typ, alt)); },
  });
  const mittel = (b) => (b.lagerId ? von(s.lager, b.lagerId) : ARZNEIMITTEL.liste.find((a) => a.id === b.arzneimittelId));
  const lagerliste = () => s.lager.toSorted((a, b) => a.name.localeCompare(b.name));
  const fall = (p) => ({ ...p, anlass: s.besuche.find((b) => b.patient_id === p.id && b.anliegen)?.anliegen ?? p.anliegen, letzter_eintrag: s.protokoll.findLast((l) => l.patient_id === p.id)?.id });
  const speichere = (liste, b, werte) => (b.id ? Object.assign(von(s[liste], b.id), werte) : neu(s[liste], { position: s[liste].length + 1, ...werte }));
  const ordne = (liste) => ({ ids }) => { s[liste] = ids.map((id) => von(s[liste], id)); };

  const lesen = {
    version: () => ({ version: 'beispiel' }),
    me: () => ({ name, rolle }),
    'ez/lage': () => ({ rolle, ...s, formular: s.felder.filter((f) => f.aktiv), notrufe: s.notrufe.filter((n) => !n.einsatz_id), weitereNotrufe: s.notrufe.filter((n) => n.zugeordnet),
      ersteNotrufe: s.notrufe.filter((n) => n.einsatz_id && !n.zugeordnet && !von(s.einsaetze, n.einsatz_id).geschlossen).map(({ einsatz_id, telefon }) => ({ einsatz_id, telefon })),
      anrufe: s.anrufe.filter((a) => a.einsatz_id || !a.erledigt).toReversed().map((a) => fuerLage(a, new Date(jetzt()))),
      einsaetze: s.einsaetze.toSorted((a, b) => Boolean(a.geschlossen) - Boolean(b.geschlossen) || (a.geschlossen ? 0 : a.prio - b.prio) || new Date(b.eroeffnet) - new Date(a.eroeffnet)),
      einheiten: s.einheiten.map((u) => { const t = von(s.typen, u.typ_id), { kategorie, farbe } = status(u); return { ...u, typ: t.name, icon: t.icon, kategorie, farbe }; })
        .sort((a, b) => a.typ.localeCompare(b.typ) || a.name.localeCompare(b.name)) }),
    'ez/journal': (p) => { const alle = s.journal.filter((j) => !p.get('einsatz') || j.einsatz_id === Number(p.get('einsatz')));
      return { total: alle.length, neue: 0, letzter: alle.at(-1)?.id ?? null, eintraege: alle.toReversed().slice(0, 20) }; },
    // Der Wind frischt auf, damit mehrere Stufen zu sehen sind
    'ez/wind': () => {
      const vorhin = Math.floor(Date.now() / 600_000 - 1) * 600_000, stunde = Math.floor(Date.now() / 3_600_000 + 1) * 3_600_000, zeit = (t) => new Date(t).toISOString();
      const verlauf = [32, 36, 34, 41, 45, 43, 50, 56, 53, 61, 66, 63, 71, 78, 75, 84, 88, 94.3].map((boe, i, l) => ({ zeit: zeit(vorhin - (l.length - 1 - i) * 600_000), mittel: Math.round(boe * 5.5) / 10, boe, richtung: 225 + (i % 4) * 9 }));
      return { jetzt: jetzt(), geprueft: jetzt(), fehler: null, prognose_fehler: null, lauf: zeit(stunde - 3_600_000), grenzen: [2, 3, 4, 5].map((n) => s.einstellung[`wind_ab${n}`]), station: (({ kuerzel, name, kanton, hoehe }) => ({ kuerzel, name, kanton, hoehe }))(s.messstationen.find((m) => m.kuerzel === s.einstellung.messstation)), aktuell: verlauf.at(-1), hoechste: verlauf.at(-1), verlauf,
        prognose: [96, 104, 112, 98, 82, 71, 60, 49, 40, 33, 28, 25].map((boe, i) => ({ zeit: zeit(stunde + i * 3_600_000), mittel: Math.round(boe * 5) / 10, boe, hoch: Math.round(boe * 1.3), richtung: 240 + i * 4 })) };
    },
    'nfz/uebersicht': () => ({ jetzt: jetzt(), angemeldet: s.anmeldungen.filter((a) => !a.erledigt), patienten: s.patienten.map(fall), raumstatus: s.raumstatus, entlassungsgruende: s.entlassungsgruende,
      vitalfelder: s.vitalfelder.filter((v) => v.aktiv), auslastung: { gelb: s.raumeinstellung.auslastung_gelb, rot: s.raumeinstellung.auslastung_rot }, sichtungsstufen: s.sichtungsstufen, wartezeitWarnung: s.raumeinstellung.wartezeit_warnung, kompetenzen: { medikamente: s.raumeinstellung.medikamente, zugaenge: s.raumeinstellung.zugaenge },
      raeume: s.raeume.map((r) => { const t = von(s.raumtypen, r.typ_id), x = von(s.raumstatus, r.status_id); return { ...r, typ: t.name, icon: t.icon, zaehlt: t.zaehlt, status: x.name, farbe: x.farbe, kategorie: x.kategorie }; }) }),
    'nfz/lagerapotheke': () => ({ lager: lagerliste(), verzeichnis: { stand: ARZNEIMITTEL.stand, geprueft: jetzt(), fehler: null, anzahl: ARZNEIMITTEL.liste.length } }),
    'nfz/arzneimittel': (p) => {
      const woerter = suchwoerter(p.get('suche')), passt = (text) => woerter.every((w) => text.includes(w));
      const lager = lagerliste().sort((a, b) => b.vorraetig - a.vorraetig).filter((l) => passt(`${ARZNEIMITTEL.liste.find((a) => a.id === l.arzneimittel_id)?.suche ?? ''} ${normal(`${l.name} ${l.wirkstoff} ${l.staerke}`)}`));
      const verzeichnis = woerter.join('').length < 2 ? [] : ARZNEIMITTEL.liste.filter((a) => passt(a.suche) && !s.lager.some((l) => l.arzneimittel_id === a.id)).map(({ suche, ...a }) => a);
      return { lager, verzeichnis, total: verzeichnis.length };
    },
    'admin/stammdaten': () => ({ ...s, bereiche: Object.keys(ADMINBEREICHE), heute: '2027-05-01', bestand: s.testdaten ? { einsaetze: 99, notrufe: 27, patienten: 433 } : { einsaetze: 0, notrufe: 0, patienten: 0 } }),
  };

  const tun = {
    'ez/einsatzNeu': (b) => {
      const f = liesFormular(s.felder.filter((x) => x.aktiv), s.arten, b.felder), anruf = b.anrufId && offenerAnruf(b.anrufId), notruf = b.notrufId && von(s.notrufe, b.notrufId);
      const e = neu(s.einsaetze, { stichwort: f.stichwort, art_id: Number(f.art) || null, prio: Number(f.prio), ort: f.ort, angaben: f.angaben, lat: notruf?.lat ?? null, lng: notruf?.lng ?? null, eroeffnet: jetzt(), geschlossen: null, abschlussart_id: null });
      journal(e.id, `Einsatz ${einsatzId(e.id)} eröffnet. ${f.text}`);
      if (notruf) { notruf.einsatz_id = e.id; journal(e.id, `Notruf von ${notruf.name} übernommen (${notruf.fallnummer})`); anrufeZuordnen(e.id, offeneAnrufe(rufnummer(notruf.telefon)), true); }
      if (anruf) anrufeZuordnen(e.id, offeneAnrufe(anruf.nummer, anruf.id), false);
      for (const id of b.einheiten ?? []) disponiere(e, id);
      return { id: e.id };
    },
    'ez/notrufZuordnen': (b) => { const n = von(s.notrufe, b.notrufId);
      if (n.einsatz_id) throw new Fehler(409, 'Notruf ist schon zugeordnet');
      Object.assign(n, { einsatz_id: b.einsatzId, zugeordnet: jetzt() }); journal(b.einsatzId, `Weiterer Notruf von ${notruftext(n)}`); anrufeZuordnen(b.einsatzId, offeneAnrufe(rufnummer(n.telefon)), true); },
    'ez/notrufLoesen': (b) => { const n = von(s.notrufe, b.notrufId);
      if (!n.zugeordnet || n.einsatz_id !== b.einsatzId) throw new Fehler(409, 'Notruf ist diesem Einsatz nicht mehr zugeordnet');
      Object.assign(n, { einsatz_id: null, zugeordnet: null }); journal(b.einsatzId, `Zuordnung rückgängig: Notruf von ${n.name} (${n.fallnummer}) gehört nicht zu diesem Einsatz`);
      const nummer = rufnummer(n.telefon), hier = s.anrufe.filter((a) => a.einsatz_id === b.einsatzId && a.nummer === nummer);
      if (!s.notrufe.some((x) => x.einsatz_id === b.einsatzId && rufnummer(x.telefon) === nummer) && hier.every((a) => a.automatisch)) for (const a of hier) Object.assign(a, { einsatz_id: null, automatisch: false, erledigt: null }); },
    'ez/anrufZuordnen': (b) => { const a = offenerAnruf(b.anrufId); anrufeZuordnen(von(s.einsaetze, b.einsatzId).id, offeneAnrufe(a.nummer, a.id), false); },
    'ez/anrufLoesen': (b) => { const a = von(s.anrufe, b.anrufId);
      if (a.einsatz_id !== b.einsatzId) throw new Fehler(409, 'Anruf ist diesem Einsatz nicht mehr zugeordnet');
      Object.assign(a, { einsatz_id: null, automatisch: false, getrennt: true, erledigt: null }); journal(b.einsatzId, `Zuordnung rückgängig: ${anruftext(a, new Date(jetzt()))} gehört nicht zu diesem Einsatz`); },
    'ez/anrufErledigen': (b) => { const a = von(s.anrufe, b.anrufId);
      if (a.erledigt) throw new Fehler(409, 'Anruf ist schon erledigt oder zugeordnet');
      for (const x of a.einsatz_id ? [a] : offeneAnrufe(a.nummer, a.id)) { x.erledigt = jetzt(); journal(x.einsatz_id, `${anruftext(x, new Date(jetzt()))}: ${x.einsatz_id ? 'erledigt' : 'kein Einsatz'}`); } },
    // Meldung eines Tischtelefons, in echt ein GET mit Schluessel
    'v1/anrufe': ({ telefonId, ereignis, nummer, kennung = null }) => {
      const t = von(s.telefone, telefonId), m = { telefon: t.id, name: t.name, ereignis, nummer: rufnummer(nummer), kennung }, zeit = new Date(jetzt()), alt = findeAnruf(s.anrufe.toReversed(), m, zeit);
      if (!alt && ereignis !== 'klingelt') return;
      const a = melde(alt, m, zeit);
      if (alt) {
        const text = meldetext(alt, a);
        if (alt.einsatz_id && text) journal(alt.einsatz_id, text);
        Object.assign(alt, a); return;
      }
      const x = neu(s.anrufe, { ...a, einsatz_id: null, automatisch: false, getrennt: false, erledigt: null });
      const ziel = einsatzZu(x.nummer, s.notrufe, s.anrufe, s.einsaetze.filter((e) => !e.geschlossen).map((e) => e.id));
      if (ziel) anrufeZuordnen(ziel, [x], true);
    },
    'ez/disponieren': (b) => disponiere(von(s.einsaetze, b.einsatzId), b.einheitId),
    'ez/status': (b) => {
      const u = von(s.einheiten, b.einheitId), alt = status(u), einsatz = u.einsatz_id;
      u.status_id = Number(b.statusId);
      if (status(u).kategorie !== 'im_einsatz') u.einsatz_id = null;
      journal(einsatz, `${u.name}: ${alt.nummer} ${alt.name} → ${status(u).nummer} ${status(u).name}`);
    },
    'ez/standort': (b) => { Object.assign(von(s.einsaetze, b.einsatzId), { lat: b.lat, lng: b.lng }); journal(b.einsatzId, `Standort auf der Karte gesetzt: ${b.lat.toFixed(5)}, ${b.lng.toFixed(5)}`); },
    'ez/journal': (b) => { journal(b.einsatzId ? Number(b.einsatzId) : null, b.text, false); },
    'ez/patientAnmelden': (b) => {
      const einschaetzung = b.einschaetzung?.trim() ?? '';
      const a = neu(s.anmeldungen, { einsatz_nr: b.einsatzId, stichwort: von(s.einsaetze, b.einsatzId).stichwort, einschaetzung, zeit: jetzt() });
      journal(b.einsatzId, `Patient beim Notfallzentrum angemeldet (Anmeldung ${a.id}${einschaetzung && ', mit Ersteinschätzung'})`);
    },
    'ez/abschliessen': (b) => {
      for (const u of s.einheiten.filter((x) => x.einsatz_id === b.einsatzId)) { Object.assign(u, { einsatz_id: null, status_id: s.einstellung.status_abschluss }); journal(b.einsatzId, `${u.name} freigegeben`); }
      Object.assign(von(s.einsaetze, b.einsatzId), { geschlossen: jetzt(), abschlussart_id: Number(b.abschlussartId) });
      journal(b.einsatzId, `Einsatz abgeschlossen: ${von(s.abschlussarten, b.abschlussartId).name}`);
    },
    'v1/notrufe': ({ externalId, genauigkeit, ...b }) => ({ id: neu(s.notrufe, { ...b, external_id: externalId, genauigkeit_m: genauigkeit, eingang: jetzt(), einsatz_id: null }).id }),

    'nfz/patientNeu': (b) => {
      const { uid = null, fehler } = b.ohneBand ? {} : liesBand(b.uid);
      if (fehler) throw new Fehler(400, fehler);
      const anmeldung = b.anmeldungId && von(s.anmeldungen, b.anmeldungId), anliegen = b.anliegen?.trim() || anmeldung?.stichwort || '';
      const faelle = uid ? s.patienten.filter((p) => p.uid === uid).map(fall).reverse() : [], offen = faelle.find((f) => !f.geschlossen);
      if (offen) return { id: offen.id, vorhanden: true };
      const person = s.personen.find((p) => p.uid === uid) ?? faelle[0];
      if (faelle.length && !b.neuerFall) return { name: person.name, auswahl: faelle.map((f) => ({ ...f, zuletzt: f.anliegen })) };
      if (uid && !person && !b.name?.trim()) return { unbekannt: true };
      const p = neu(s.patienten, { uid, name: person?.name ?? (b.name?.trim() || 'Unbekannt'), geburtsdatum: person?.geburtsdatum ?? null, hof: person?.hof ?? null, anliegen,
        sichtung: null, allergien: null, raum_id: null, seit: jetzt(), eroeffnet: jetzt(), geschlossen: null, entlassungsgrund_id: null });
      aufnehmen(p, anmeldung, `${anmeldung ? 'Aufnahme aus Anmeldung der EZ' : 'Aufnahme zu Fuss'}${uid ? '' : ', ohne Armband'}`, anliegen);
      allergienUebernehmen(p, faelle);
      return { id: p.id };
    },
    'nfz/armband': (b) => {
      const { uid } = liesBand(b.uid), p = von(s.patienten, b.patientId), person = s.personen.find((x) => x.uid === uid), bisher = p.name;
      Object.assign(p, person ?? { uid });
      protokoll(p.id, 'system', `Armband nachgetragen${p.name !== bisher ? `, bisher erfasst als ${bisher}` : ''}`);
      if (!p.allergien) allergienUebernehmen(p, s.patienten.filter((x) => x.uid === uid).reverse());
    },
    'nfz/anliegen': (b) => {
      const p = von(s.patienten, b.patientId);
      protokoll(p.id, 'system', `Grund: ${p.anliegen || 'ohne Angabe'} → ${b.anliegen}`);
      p.anliegen = s.besuche.findLast((x) => x.patient_id === p.id).anliegen = b.anliegen;
    },
    'nfz/kommtNicht': (b) => { von(s.anmeldungen, b.anmeldungId).erledigt = true; },
    'nfz/sichtung': (b) => {
      const p = von(s.patienten, b.patientId), name = (id) => (id ? `${id} ${von(s.sichtungsstufen, id).name}` : 'noch keine');
      protokoll(p.id, 'system', p.sichtung === b.sichtung ? `Sichtung bestätigt: ${name(b.sichtung)}` : `Sichtung: ${name(p.sichtung)} → ${name(b.sichtung)}`);
      p.sichtung = b.sichtung;
    },
    'nfz/verlegen': (b) => { const p = von(s.patienten, b.patientId); protokoll(p.id, 'system', raumwechsel(p, b.raumId)); },
    'nfz/raumstatus': (b) => { von(s.raeume, b.raumId).status_id = Number(b.statusId); },
    'nfz/allergien': (b) => {
      const p = von(s.patienten, b.patientId), neu = liesAllergien(b.allergien), name = (a) => (a == null ? 'noch nicht erfasst' : a || 'keine bekannt');
      protokoll(p.id, 'system', p.allergien === neu ? `Allergien bestätigt: ${name(neu)}` : `Allergien: ${name(p.allergien)} → ${name(neu)}`);
      p.allergien = neu;
    },
    'nfz/lagerNeu': (b) => {
      const m = b.arzneimittelId ? mittel(b) : { name: b.name, wirkstoff: b.wirkstoff ?? '', betaeubungsmittel: Boolean(b.betaeubungsmittel) };
      if (s.lager.some((l) => (m.id ? l.arzneimittel_id === m.id : l.name === m.name))) throw new Fehler(409, `«${m.name}» ist schon in der Lagerapotheke`);
      return { id: neu(s.lager, { arzneimittel_id: m.id ?? null, name: m.name, wirkstoff: m.wirkstoff, staerke: b.staerke ?? '', bemerkung: '', betaeubungsmittel: m.betaeubungsmittel, vorraetig: true, geaendert: jetzt(), geaendert_von: name, zugelassen: true }).id };
    },
    'nfz/lagerSpeichern': (b) => { Object.assign(von(s.lager, b.id), { staerke: b.staerke ?? '', bemerkung: b.bemerkung ?? '', vorraetig: Boolean(b.vorraetig), geaendert: jetzt() }); },
    'nfz/lagerEntfernen': (b) => { s.lager.splice(s.lager.indexOf(von(s.lager, b.id)), 1); },
    'nfz/eintrag': (b) => {
      erlaubt(b.art);
      if (b.lagerId || b.arzneimittelId) { const { text, medikament } = liesGabe(mittel(b), b); return void protokoll(b.patientId, b.art, text, { medikament, ...geschehen(b) }); }
      if (b.art !== 'vitalwerte') return void protokoll(b.patientId, b.art, b.text, geschehen(b));
      const werte = s.vitalfelder.filter((f) => b.werte[f.id]?.trim()).map(({ id, name: n, typ, einheit }) => ({ name: n, typ, einheit, wert: b.werte[id].trim().replace(',', '.') }));
      protokoll(b.patientId, b.art, werte.map((w) => `${w.name} ${w.wert} ${w.einheit}`.trim()).join(' · '), { werte, ...geschehen(b) });
    },
    'nfz/sampler': (b) => {
      const p = von(s.patienten, b.patientId), { werte, text, allergien } = liesSampler(b, samplerstand(s.protokoll.filter((l) => l.patient_id === p.id)), p.allergien);
      if (allergien !== undefined) p.allergien = allergien;
      protokoll(p.id, 'sampler', text, { werte, ...geschehen(b) });
    },
    ...Object.assign({}, ...Object.keys(GABEN).map(gabenaktionen)),
    'nfz/uebergabeprotokoll': (b) => { protokoll(b.patientId, 'uebergabe', uebergabetext(b), geschehen(b)); },
    'nfz/dokument': (b) => { const { id } = neu(s.dateien, {}); protokoll(b.patientId, 'dokument', b.text?.trim() || 'Ohne Beschreibung', { bild_id: id, ...geschehen(b) }); return { id }; },
    'nfz/foto': (b) => { protokoll(b.patientId, 'foto', b.text?.trim() || 'Ohne Beschreibung', geschehen(b)); return { id: 1 }; },
    'nfz/entlassen': (b) => {
      const p = von(s.patienten, b.patientId), grund = von(s.entlassungsgruende, b.grundId);
      const geschlossen = jetzt();
      for (const typ of Object.keys(GABEN)) for (const g of s[typ].filter((x) => x.patient_id === p.id && !x.ende)) speichereGabe(typ, g, beiEntlassung(typ, g, new Date(geschlossen)));
      protokoll(p.id, 'uebergabe', [grund.name, b.text?.trim()].filter(Boolean).join(': '));
      if (p.raum_id) raumwechsel(p, null);
      Object.assign(p, { geschlossen, entlassungsgrund_id: grund.id });
    },
    'nfz/grundKorrigieren': (b) => {
      const p = von(s.patienten, b.patientId), alt = von(s.entlassungsgruende, p.entlassungsgrund_id), grund = von(s.entlassungsgruende, b.grundId);
      p.entlassungsgrund_id = grund.id;
      protokoll(p.id, 'uebergabe', `Grund korrigiert: ${alt.name} → ${grund.name} (${b.begruendung})`);
    },
    'nfz/wiederoeffnen': (b) => {
      const p = von(s.patienten, b.patientId);
      Object.assign(p, { geschlossen: null, entlassungsgrund_id: null, sichtung: null, anliegen: b.anliegen, seit: jetzt() });
      aufnehmen(p, b.anmeldungId && von(s.anmeldungen, b.anmeldungId), `Fall wieder geöffnet: ${b.anliegen}`, b.anliegen);
    },

    'admin/einheitSpeichern': (b) => { speichere('einheiten', b, { name: b.name, typ_id: Number(b.typId), ...(!b.id && { status_id: s.einstellung.status_abschluss, einsatz_id: null }) }); },
    'admin/raumSpeichern': (b) => { speichere('raeume', b, { name: b.name, typ_id: Number(b.typId), plaetze: Number(b.plaetze), ...(!b.id && { status_id: frei() }) }); },
    'admin/telefonSpeichern': (b) => { speichere('telefone', b, { name: b.name, ...(!b.id && { schluessel: 'Beispiel7SchluesselNurFilm', zuletzt: null }) }); },
    'admin/stichwortSpeichern': (b) => { speichere('stichwoerter', b, { name: b.name, art_id: Number(b.artId) || null, prio: Number(b.prio) || null }); },
    'admin/sichtungsstufeSpeichern': (b) => { speichere('sichtungsstufen', b, { name: b.name, farbe: b.farbe, wartezeit: Number(b.wartezeit), reevaluation: Number(b.reevaluation) || null, beschreibung: b.beschreibung }); },
    'admin/wartezeitWarnungSpeichern': (b) => { s.raumeinstellung.wartezeit_warnung = Number(b.prozent); },
    'admin/kompetenzenSpeichern': (b) => { Object.assign(s.raumeinstellung, { medikamente: Boolean(b.medikamente), zugaenge: Boolean(b.zugaenge) }); },
    'admin/zuordnungSpeichern': (b) => { const bereiche = b.rolle !== 'admin' ? [] : b.system ? ['system'] : Object.keys(ADMINBEREICHE).filter((x) => b[x]);
      speichere('zuordnungen', b, { rolle: b.rolle, gruppe_id: Number(b.gruppeId), gruppe_name: b.gruppeName, cevidb_rolle: b.cevidbRolle ?? '', bereiche }); },
    'admin/messstationSpeichern': (b) => { s.einstellung.messstation = b.kuerzel; },
    'admin/windSpeichern': (b) => { for (const n of [2, 3, 4, 5]) s.einstellung[`wind_ab${n}`] = Number(b[`ab${n}`]); },
    'admin/veranstaltungSpeichern': (b) => { Object.assign(s.einstellung, { beginn: b.beginn || null, ende: b.ende || null }); },
    // die Datenbank erfindet die Geschichte, der Film zeigt nur, was die Seite danach anbietet
    'admin/testdatenAktivieren': () => { s.testdaten = { erster: '2027-04-18', letzter: '2027-05-01', beginn: s.einstellung.beginn }; },
    'admin/testdatenEntfernen': () => { s.testdaten = null; },
    'admin/feldOrdnen': ordne('felder'),
  };

  const antworte = (pfad, body) => {
    const [ort, frage] = pfad.split('?'), [bereich, aktion, id] = ort.split('/');
    if (body) { if (!tun[ort]) throw new Fehler(404, `Im Beispiel nicht vorhanden: ${ort}`); return tun[ort](body) ?? {}; }
    if (aktion === 'akte') return { patient: von(s.patienten, id), ...Object.fromEntries(['sauerstoff', 'infusion', 'besuche'].map((k) => [k, s[k].filter((x) => x.patient_id === Number(id))])),
      protokoll: s.protokoll.filter((l) => l.patient_id === Number(id)).sort((a, b) => new Date(a.geschehen ?? a.zeit) - new Date(b.geschehen ?? b.zeit) || a.id - b.id) };
    if (!lesen[ort]) throw new Fehler(404, `Im Beispiel nicht vorhanden: ${bereich}/${aktion}`);
    return lesen[ort](new URLSearchParams(frage));
  };
  /** Baut die Lage zu Beginn eines Films auf: Liste aus [Aktion, Angaben] oder ['zeit', Minuten zurueck]. */
  const vorbereiten = (befehle) => { for (const [was, wert] of befehle) if (was === 'zeit') vor = wert; else antworte(was, structuredClone(wert)); vor = 0; };
  return { antworte, vorbereiten };
}

/** Ersetzt im Fenster des Films alles, was nach aussen ginge: Server, andere Fenster, Alarmton. */
export function abschotten(server, { wahl, takt }) {
  const fetchEcht = window.fetch.bind(window);
  window.fetch = async (ziel, option) => {
    const { origin, pathname, search } = new URL(ziel?.url ?? ziel, location.href);
    if (origin !== location.origin || !pathname.startsWith('/api/')) return fetchEcht(ziel, option);
    try { return Response.json(structuredClone(server.antworte(pathname.slice(5) + search, option?.body && JSON.parse(option.body)))); }
    catch (e) { return Response.json({ fehler: e.message }, { status: e.status ?? 500 }); }
  };
  window.BroadcastChannel = class { postMessage(d) { if (d.frage) setTimeout(() => this.onmessage?.({ data: { wahl } })); } close() {} };
  if (takt) window.Worker = class { uhrwerk = setInterval(() => this.onmessage?.(), 500); terminate() { clearInterval(this.uhrwerk); } }; // die Lage schneller nachladen als im Betrieb
  const wert = { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, knoten = { frequency: wert, gain: wert, connect: () => knoten, start() {}, stop() {} };
  window.AudioContext = class { state = 'running'; currentTime = 0; addEventListener() {} removeEventListener() {} async resume() {} createOscillator() { return knoten; } createGain() { return knoten; } };
  window.confirm = () => true;
  window.open = window.print = () => null;
}
