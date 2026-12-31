// Testdaten zur Demonstration: zwei erfundene Wochen Zeltlager bis heute. Anlegen und Loeschen geschieht in der Datenbank (017-testdaten.sql).
import { tx } from './db.js';
import { GABEN } from './gaben.js';
import { einsatzId, STANDARDFELDER, uebergabetext } from './konstanten.js';
import { ALLTAG, APOTHEKE, CEVINAMEN, DIENST, EREIGNISSE, FAELLE, HOEFE, IMMER, JETZT, MELDUNGEN, NACHNAMEN, ORTE, TAGE, TEAM, VORNAMEN } from './lagergeschichte.js';
import { liesGabe } from './medikament.js';
import { liesSampler } from './sampler.js';
import { ausFeld, dauer, feldzeit } from './zeit.js';

const MINUTE = 60_000, TAG = 24 * 60 * MINUTE;
const LAGERPLATZ = { lat: 46.502822, lng: 8.301211 }; // wie auf der Karte
/** Gruppen von Einheiten: [erkennbar am Einheitstyp, Name neuer Einheiten, so viele braucht die Geschichte]. */
const EINHEITEN = { san: [/sanit|rettung/i, 'Sani', 3], sec: [/secur|sicherheit/i, 'Security', 3], fw: [/feuer/i, 'Feuerwehr', 1], care: [/care|seelsorge|betreuung/i, 'Care-Team', 1] };
const ARTEN = { san: /sanit/i, sec: /secur|sicherheit/i, fw: /feuer/i, hilfe: /hilfe/i, care: /hilfe|psych|care/i };
const ABSCHLUSS = { erledigt: /erledigt/i, intern: /intern/i, extern: /extern/i, abbruch: /abgebrochen/i, fehl: /fehlalarm/i };
const GRUND = { heim: /^behandelt/i, begleitung: /begleitung/i, rettung: /rettungsdienst/i, extern: /extern/i, weg: /verschwunden/i, irrtum: /irrt/i };
/** Nur wenn die Administration noch kaum Raeume erfasst hat: [Name, Raumtyp, Plaetze]. */
const RAEUME = [['Behandlung 1', /^behandl/i, 1], ['Behandlung 2', /^behandl/i, 1], ['Behandlung 3', /^behandl/i, 1], ['Behandlung 4', /^behandl/i, 1], ['Schockraum', /intensiv/i, 1], ['Überwachung', /^behandl/i, 4], ['Kurzbehandlung', /kurz/i, 3], ['Gesprächszimmer', /besprech/i, 1]];

/** Zufall mit festem Anfang: dieselbe Geschichte bei jeder Vorfuehrung. */
function wuerfel(saat) {
  const zufall = () => { saat = (saat + 0x6d2b79f5) | 0; let t = Math.imul(saat ^ (saat >>> 15), 1 | saat); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const zwischen = (a, b) => a + zufall() * (b - a), ganz = (a, b) => Math.floor(zwischen(a, b + 1));
  const aus = (liste) => liste[Math.floor(zufall() * liste.length)];
  const gewichtet = (g) => { let x = zufall() * Object.values(g).reduce((a, b) => a + b, 0); return Object.keys(g).find((k) => (x -= g[k]) < 0) ?? Object.keys(g)[0]; };
  return { zufall, zwischen, ganz, aus, gewichtet };
}

/**
 * Erfindet die Daten passend zu den Stammdaten der Administration. Liefert die Listen fuer core.testdaten_anlegen.
 * Regeln wie im echten Betrieb: keine Einheit in zwei Einsaetzen, kein Raum ueber seinen Plaetzen, nichts in der Zukunft.
 */
export function erfinde(stamm, jetzt = new Date()) {
  const { zufall, zwischen, ganz, aus, gewichtet } = wuerfel(27), nun = +jetzt;
  const heute = feldzeit(jetzt).slice(0, 10), tag = (n) => new Date(Date.parse(heute) + (n - TAGE.length) * TAG).toISOString().slice(0, 10); // tag(14) = heute
  const um = (n, uhrzeit) => +ausFeld(`${tag(n)}T${uhrzeit}`), iso = (t) => (t == null ? null : new Date(t).toISOString());
  const finde = (liste, muster) => { const da = liste.filter((x) => x.aktiv !== false); return da.find((x) => muster.test(x.name)) ?? da[0]; };
  const d = { erster: tag(1), letzter: heute, einheiten_neu: [], raeume_neu: [], personen: [], lager: Object.values(APOTHEKE).map((m) => ({ vorraetig: true, von: TEAM.nfz[0], ...m })),
    einsaetze: [], notrufe: [], dispositionen: [], journal: [], anmeldungen: [], patienten: [], besuche: [], sauerstoff: [], infusion: [], protokoll: [], einheitenstatus: [], raumstatus: [] };
  const eintrag = (einsatz_id, t, text, automatisch = true, autor = null) => d.journal.push({ einsatz_id, zeit: iso(t), autor: autor ?? TEAM.ez[Math.floor(t / (12 * 60 * MINUTE)) % TEAM.ez.length], automatisch, text });
  const status = (id) => stamm.status.find((s) => s.id === id), zeile = (s) => `${s.nummer} ${s.name}`;
  const unterwegs = status(stamm.einstellung.status_disposition), bereit = status(stamm.einstellung.status_abschluss);
  const vorOrt = stamm.status.find((s) => s.kategorie === 'im_einsatz' && s.id !== unterwegs.id && /stelle|ort/i.test(s.name)) ?? stamm.status.find((s) => s.kategorie === 'im_einsatz' && s.id !== unterwegs.id);

  // ---------- Einheiten und Raeume ----------
  const artVon = (text = '') => Object.keys(EINHEITEN).find((k) => EINHEITEN[k][0].test(text)), gruppe = (u) => artVon(u.name) ?? artVon(stamm.typen.find((t) => t.id === u.typ_id)?.name);
  const typFuer = (muster) => stamm.typen.find((t) => muster.test(t.name)) ?? finde(stamm.typen, EINHEITEN.san[0]); // ein Care-Team ohne eigenen Typ gehoert zur Sanitaet
  const einheiten = stamm.einheiten.map((u) => ({ name: u.name, art: gruppe(u), belegt: [] })), vergeben = new Set(einheiten.map((u) => u.name));
  for (const [art, [muster, name, anzahl]] of Object.entries(EINHEITEN)) for (let nr = 1; einheiten.filter((u) => u.art === art).length < anzahl; nr++) {
    const neu = `${name} ${nr}`;
    if (vergeben.has(neu)) continue;
    vergeben.add(neu); einheiten.push({ name: neu, art, belegt: [] });
    d.einheiten_neu.push({ name: neu, typ_id: typFuer(muster).id, status_id: bereit.id });
  }
  const typname = (r) => stamm.raumtypen.find((t) => t.id === r.typ_id)?.name ?? '';
  const raeume = stamm.raeume.map((r) => ({ name: r.name, typ: typname(r), plaetze: r.plaetze, belegt: [] })), frei = stamm.raumstatus.find((s) => s.kategorie === 'frei');
  if (raeume.length < 6) for (const [name, muster, plaetze] of RAEUME) if (!raeume.some((r) => r.name === name)) {
    const typ = finde(stamm.raumtypen, muster);
    raeume.push({ name, typ: typ.name, plaetze, belegt: [] });
    d.raeume_neu.push({ name, typ_id: typ.id, plaetze, status_id: frei.id, position: stamm.raeume.length + d.raeume_neu.length + 1 });
  }
  const ueberlappt = (x, von, bis) => x.belegt.filter(([a, b]) => a < bis && b > von).length;
  const freieEinheit = (art, von, bis, ohne = []) => { const passt = (u) => !ohne.includes(u) && !ueberlappt(u, von, bis); return einheiten.filter((u) => u.art === art && passt(u)).sort((a, b) => a.belegt.length - b.belegt.length)[0]; };
  const wunsch = { intensiv: /intensiv/i, besprech: /besprech/i }, normal = /behandl/i;
  /** Raum mit freiem Platz, ab `von` in Schritten von 5 Minuten gesucht. */
  function platz(von, minuten, raum) {
    for (let t = von; t < von + 180 * MINUTE; t += 5 * MINUTE) for (const muster of [raum && wunsch[raum], normal, /./].filter(Boolean)) {
      const r = raeume.filter((x) => muster.test(x.typ) && ueberlappt(x, t, t + minuten * MINUTE) < x.plaetze).sort((a, b) => a.belegt.length / a.plaetze - b.belegt.length / b.plaetze)[0];
      if (r) { r.belegt.push([t, t + minuten * MINUTE]); return { raum: r.name, von: t }; }
    }
    return null;
  }

  // ---------- Personen ----------
  const hoechstes = new Set();
  function person([von, bis]) {
    const alter = ganz(von, bis), geb = new Date(nun - (alter * 365.25 + ganz(5, 355)) * TAG).toISOString().slice(0, 10);
    let name; do name = `${aus(VORNAMEN)} ${aus(NACHNAMEN)}`; while (hoechstes.has(name) && hoechstes.size < 1000);
    hoechstes.add(name);
    if (zufall() < 0.12) return { uid: null, name: zufall() < 0.4 ? 'Unbekannt' : name, geburtsdatum: null, hof: null, alter };
    const p = { uid: `04DE${(d.personen.length + 0x10a3c71).toString(16).toUpperCase().padStart(8, '0')}7E`, name, ceviname: aus(CEVINAMEN), geburtsdatum: geb, hof: alter > 50 ? 'Gast' : aus(HOEFE) };
    d.personen.push(p);
    return { ...p, alter };
  }

  // ---------- Notfallzentrum ----------
  const stufe = (id) => { const s = stamm.sichtungsstufen.find((x) => x.id === id); return `${s.id} ${s.name}`; };
  const vital = (v = {}, alter, besser = false) => {
    const w = (k, a, b) => ganz(...(v[k] && !besser ? v[k] : [a, b]));
    const [rrTief, rrHoch] = v.rr && !besser ? v.rr : [[104, 62], [alter > 50 ? 142 : 124, 80]], t = v.t && !besser ? v.t : [36.3, 37.1];
    const zahlen = { blut: `${ganz(rrTief[0], rrHoch[0])}/${ganz(rrTief[1], rrHoch[1])}`, atem: w('af', 14, 19), temp: zwischen(...t).toFixed(1), herz: w('hf', 68, 94), sauer: w('sp', 97, 99) };
    return stamm.vitalfelder.filter((f) => f.aktiv).flatMap((f) => { const k = Object.keys(zahlen).find((x) => f.name.toLowerCase().includes(x)); return k && (f.typ === 'blutdruck') === (k === 'blut') && f.typ !== 'text' ? [{ name: f.name, typ: f.typ, einheit: f.einheit, wert: String(zahlen[k]) }] : []; });
  };
  /**
   * Ein Fall mit allen Eintraegen. `anmeldung` = kommt aus einem Einsatz, `live` = ist noch da.
   * Liefert false, wenn er nicht mehr abgeschlossen waere: Wer noch da ist, steht in JETZT.
   */
  function besuch(schluessel, ankunft, { anmeldung = null, live = null } = {}) {
    const f = FAELLE[schluessel], stunde = Number(feldzeit(ankunft).slice(11, 13)), s = live ? live.s : aus(f.s), minuten = ganz(...f.d), andrang = 0.12 + zufall() * 0.75;
    const geht = !live && !anmeldung && s >= 4 && zufall() < 0.03; // wartet nicht so lange
    const gesichtet = s == null ? null : ankunft + Math.min(live ? 3 : ganz(1, 6), s === 1 ? 1 : 99) * MINUTE;
    const ziel = stamm.sichtungsstufen.find((x) => x.id === s)?.wartezeit ?? 0;
    const wunschzeit = live ? live.raum && ankunft + live.raum * MINUTE : Math.max(gesichtet + MINUTE, ankunft + Math.min(100, Math.max(1, ziel * andrang)) * MINUTE);
    const laenge = live ? 240 : minuten;
    if (!live && wunschzeit + (minuten + 185) * MINUTE > nun && wunschzeit + (minuten + 4) * MINUTE > nun) return false;
    const gefunden = wunschzeit && !geht ? platz(wunschzeit, laenge, f.raum) : null, p = gefunden?.von <= nun ? gefunden : null, behandelt = p?.von ?? null;
    if (!live && !geht && (!p || behandelt + (minuten + 4) * MINUTE > nun)) return false;
    const ende = live ? null : geht ? ankunft + ganz(40, 90) * MINUTE : behandelt + minuten * MINUTE;
    if (ende > nun) return false;
    const wer = person(f.alter ?? (zufall() < 0.78 ? [7, 17] : [18, 46])), id = d.patienten.length + 1, autor = () => aus(TEAM.nfz);
    const ein = (t, art, text, mehr = {}) => { if (t <= nun) d.protokoll.push({ patient_id: id, zeit: iso(t), autor: autor(), art, text, ...mehr }); };
    ein(ankunft, 'system', `${anmeldung ? 'Aufnahme aus Anmeldung der EZ' : 'Aufnahme zu Fuss'}${wer.uid ? '' : ', ohne Armband'}`);
    if (anmeldung?.einschaetzung) ein(ankunft, 'einschaetzung', anmeldung.einschaetzung);
    if (s) ein(gesichtet, 'system', `Sichtung: noch keine → ${stufe(s)}`);
    let allergien = null;
    if (s && !geht && (f.allergie || s <= 3 || zufall() < 0.45)) {
      const { werte, text, allergien: neu } = liesSampler({ antworten: { S: f.S, A: f.allergie ?? (zufall() < 0.14 ? aus(['Penicillin', 'Haselnüsse', 'Pollen', 'Katzenhaare', 'Latex', 'Laktose']) : 'keine'),
        M: f.M ?? (zufall() < 0.1 ? 'Heuschnupfenmittel bei Bedarf' : 'keine'), ...(f.P && { P: f.P }), L: aus(['Heute nur wenig gegessen', 'Isst und trinkt normal', stunde < 7 ? 'Znacht gegessen, seither nur Wasser' : stunde < 13 ? 'Zmorge normal gegessen' : stunde < 19 ? 'Mittagessen normal gegessen' : 'Znacht normal gegessen']), E: f.E } }, {}, null);
      allergien = neu ?? null;
      ein(gesichtet + 2 * MINUTE, 'sampler', text, { werte });
    }
    if (behandelt) {
      const t = (n) => behandelt + Math.min(n, live ? n : minuten - 2) * MINUTE, werte = vital(f.v, wer.alter), text = (w) => w.map((x) => `${x.name} ${x.wert} ${x.einheit}`.trim()).join(' · ');
      ein(behandelt, 'system', `Wartezimmer → ${p.raum}`);
      if (werte.length && (s <= 3 || f.v || zufall() < 0.3)) ein(t(2), 'vitalwerte', text(werte), { werte });
      ein(t(5), 'befund', f.b);
      const gabe = (typ, g, n) => { // laeuft bis zur Uebergabe oder wird vorher beendet
        const beginn = t(n), bis = live ? null : f.g === 'rettung' ? ende : t(Math.max(n + 10, minuten - 8));
        if (beginn > nun) return;
        d[typ].push({ patient_id: id, ...g, beginn: iso(beginn), ende: iso(bis) });
        ein(beginn, typ, `Beginn: ${GABEN[typ].text(g)}`);
        if (bis) ein(bis, typ, f.g === 'rettung' ? `Bei der Entlassung noch vorhanden: ${GABEN[typ].text(g)}` : `${GABEN[typ].ende}: ${GABEN[typ].text(g)}, nach ${dauer(beginn, bis)}`);
      };
      if (f.o2) gabe('sauerstoff', { art: f.o2[0], liter: f.o2[1] }, 3);
      if (f.inf) gabe('infusion', { zugang: 'i.v.', ort: aus(['Hand', 'Unterarm', 'Ellbogen']), ort_text: '', seite: aus(['links', 'rechts']), loesung: 'Ringerfundin' }, 6);
      if (f.med && wer.alter >= 12) {
        const [k, menge, einheit, weg] = f.med, { text: was, medikament } = liesGabe({ ...APOTHEKE[k], betaeubungsmittel: false }, { menge, einheit, weg });
        ein(t(s <= 2 ? 1 : 8), 'medikament', was, { medikament });
      }
      f.m.forEach((was, i) => ein(t(7 + i * 6), 'massnahme', was));
      if (!live && werte.length && f.v) { const w = vital(f.v, wer.alter, true); ein(t(minuten - 4), 'vitalwerte', text(w), { werte: w }); }
    }
    const grund = live ? null : finde(stamm.entlassungsgruende, GRUND[geht ? 'weg' : f.g ?? 'heim']);
    if (ende) {
      if (f.an && behandelt) ein(ende - MINUTE, 'uebergabe', uebergabetext({ an: f.an, ziel: f.ziel, text: f.a }));
      ein(ende, 'uebergabe', geht ? `${grund.name}: Nach Aufruf nicht mehr im Wartezimmer` : `${grund.name}: ${f.ende}`);
    }
    const eintraege = { patient_id: id, anmeldung_id: anmeldung?.id ?? null, zeit: iso(ankunft), anliegen: anmeldung?.stichwort ?? f.a, gesichtet: iso(gesichtet), sichtung: s, behandelt: iso(behandelt), beendet: iso(ende), entlassungsgrund_id: grund?.id ?? null };
    const patient = { id, uid: wer.uid, name: wer.name, geburtsdatum: wer.geburtsdatum, hof: wer.hof, sichtung: s, eroeffnet: iso(ankunft), geschlossen: iso(ende), anliegen: eintraege.anliegen, raum: live ? p?.raum ?? null : null, seit: iso(behandelt ?? ankunft), entlassungsgrund_id: grund?.id ?? null, allergien };
    d.patienten.push(patient); d.besuche.push(eintraege);

    // Kontrolle am naechsten Tag: derselbe Fall geht wieder auf
    if (f.nach && ende && !geht && zufall() < 0.4) {
      const zurueck = ende + ganz(17 * 60, 25 * 60) * MINUTE, q = zurueck + 70 * MINUTE < nun && platz(zurueck + ganz(10, 40) * MINUTE, 15);
      if (q && q.von + 20 * MINUTE < nun) {
        const fertig = q.von + 15 * MINUTE, heim = finde(stamm.entlassungsgruende, GRUND.heim);
        ein(zurueck, 'system', `Fall wieder geöffnet: ${f.nach}`); ein(zurueck + 2 * MINUTE, 'system', `Sichtung: noch keine → ${stufe(5)}`); ein(q.von, 'system', `Wartezimmer → ${q.raum}`);
        ein(q.von + 6 * MINUTE, 'befund', 'Verlauf gut, keine Entzündungszeichen'); ein(fertig, 'uebergabe', `${heim.name}: Keine weitere Kontrolle nötig`);
        d.besuche.push({ patient_id: id, anmeldung_id: null, zeit: iso(zurueck), anliegen: f.nach, gesichtet: iso(zurueck + 2 * MINUTE), sichtung: 5, behandelt: iso(q.von), beendet: iso(fertig), entlassungsgrund_id: heim.id });
        Object.assign(patient, { sichtung: 5, geschlossen: iso(fertig), anliegen: f.nach, seit: iso(q.von), entlassungsgrund_id: heim.id });
      }
    }
    return true;
  }

  // ---------- Einsaetze ----------
  const lage = (ort) => { const [, ost, nord] = ORTE[ort]; return { lat: LAGERPLATZ.lat + (nord + zwischen(-15, 15)) / 111_320, lng: LAGERPLATZ.lng + (ost + zwischen(-15, 15)) / 76_600 }; };
  const telefon = () => `079 000 00 ${String(d.notrufe.length + 1).padStart(2, '0')}`;
  const anruf = (t, ort, text, einsatz_id = null) => {
    const n = { external_id: `testdaten-${d.notrufe.length + 1}`, fallnummer: `T-${String(d.notrufe.length + 1).padStart(4, '0')}`, name: `${aus(VORNAMEN)} ${aus(NACHNAMEN)}`, telefon: telefon(), ...lage(ort), genauigkeit_m: ganz(5, 25), text, eingang: iso(t), einsatz_id };
    d.notrufe.push(n); return n;
  };
  /** Eroeffnet einen Einsatz mit denselben Journaltexten wie lib/einsatz.js. */
  function eroeffne(t, x) {
    const id = d.einsaetze.length + 1, art = finde(stamm.arten, ARTEN[x.art]), notruf = x.app && anruf(t - ganz(40, 150) * 1000, x.ort, x.auftrag, id);
    const werte = { stichwort: x.stichwort, art: String(art.id), auftrag: x.auftrag, ort: ORTE[x.ort][0], prio: String(x.prio), melder: x.melder, kontakt: notruf ? notruf.telefon : aus(['Funk Kanal 3', 'Funk Kanal 5', 'Telefon intern 214', 'Telefon intern 230']) };
    const felder = stamm.felder.filter((f) => f.aktiv && werte[f.schluessel]);
    const text = felder.map((f) => `${f.bezeichnung}: ${f.schluessel === 'art' ? art.name : f.schluessel === 'prio' ? `Prio ${x.prio}` : werte[f.schluessel]}`).join(' · ');
    const e = { id, stichwort: x.stichwort, prio: x.prio, ort: werte.ort, ...lage(x.ort), ...(notruf && { lat: notruf.lat, lng: notruf.lng }), eroeffnet: iso(t), geschlossen: null, art_id: art.id, abschlussart_id: null,
      angaben: felder.filter((f) => !STANDARDFELDER.includes(f.schluessel)).map((f) => ({ bezeichnung: f.bezeichnung, wert: werte[f.schluessel] })) };
    d.einsaetze.push(e);
    eintrag(id, t, `Einsatz ${einsatzId(id)} eröffnet. ${text}`);
    if (notruf) eintrag(id, t, `Notruf von ${notruf.name} übernommen (${notruf.fallnummer})`);
    return e;
  }
  const disponiere = (e, u, t, da, bis) => {
    d.dispositionen.push({ einsatz_id: e.id, einheit: u.name, von: iso(t), bis: iso(bis) });
    u.belegt.push([t - MINUTE, bis ?? Infinity]);
    eintrag(e.id, t, `${u.name} disponiert`);
    if (da && vorOrt) eintrag(e.id, da, `${u.name}: ${zeile(unterwegs)} → ${zeile(vorOrt)}`);
  };
  const melde = (e, t, einschaetzung) => {
    const a = { id: d.anmeldungen.length + 1, einsatz_nr: e.id, stichwort: e.stichwort, zeit: iso(t), einschaetzung, storniert: null, storniert_von: null };
    d.anmeldungen.push(a); eintrag(e.id, t, `Patient beim Notfallzentrum angemeldet (Anmeldung ${a.id}${einschaetzung && ', mit Ersteinschätzung'})`);
    return a;
  };

  // Zuerst, was gerade laeuft: Einheiten und Raeume sind damit vergeben. Nummern erhalten die Einsaetze erst am Schluss nach der Zeit.
  const laufend = JETZT.einsaetze.map((x) => ({ ...x, t: nun - x.vor * MINUTE, wer: x.einheiten.reduce((l, [art, da]) => { const u = freieEinheit(art, nun - x.vor * MINUTE, Infinity); u?.belegt.push([nun - x.vor * MINUTE, Infinity]); return u ? [...l, [u, da]] : l; }, []) }));
  const anwesend = JETZT.patienten.map((x) => { const f = FAELLE[x.fall], p = x.raum && platz(nun - (x.vor - x.raum) * MINUTE, 240, f.raum); return { ...x, platz: p }; });
  for (const x of anwesend) if (x.platz) { const r = raeume.find((y) => y.name === x.platz.raum); r.belegt.pop(); (r.reserviert ??= []).push([x.platz.von, x.platz.von + 240 * MINUTE]); }
  for (const r of raeume) r.belegt.push(...(r.reserviert ?? []));

  const plan = [];
  for (const [n, zeit, art, prio, stichwort, ort, auftrag, melder, einheitsarten, minuten, verlauf, abschluss, mehr = {}] of EREIGNISSE) plan.push({ t: um(n, zeit), art, prio, stichwort, ort, auftrag, melder, einheitsarten, minuten, verlauf, abschluss, ...mehr });
  const einmal = new Set();
  for (let n = 1; n <= TAGE.length; n++) for (let i = 0; i < (n < TAGE.length ? 4 : 7); i++) {
    let x; do x = aus(ALLTAG); while (einmal.has(x[2]) && (x[10]?.einmal || zufall() < 0.7));
    einmal.add(x[2]);
    const [art, prio, stichwort, ort, auftrag, melder, einheitsarten, minuten, verlauf, abschluss, mehr = {}] = x, stunde = mehr.nacht ? ganz(21, 23) : ganz(8, 20);
    // heute verteilt auf die Zeit seit Mitternacht, damit auch am Morgen schon etwas da ist
    plan.push({ t: n === TAGE.length ? zwischen(um(n, '00:10'), nun - 50 * MINUTE) : um(n, `${String(stunde).padStart(2, '0')}:${String(ganz(0, 59)).padStart(2, '0')}`), art, prio, stichwort, ort: ['kueche', 'buehne', 'eingang', 'strasse', 'feuer', 'info'].includes(ort) ? ort : aus([ort, ort, 'arve', 'enzian', 'gletscher', 'murmeltier', 'steinbock', 'adler', 'sport']), auftrag, melder, einheitsarten, minuten: Math.round(minuten * zwischen(0.8, 1.3)), verlauf, abschluss, ...mehr });
  }
  const besuche = []; // [Ankunft, Fall, Anmeldung]
  for (const x of plan.sort((a, b) => a.t - b.t)) {
    const bis = x.t + x.minuten * MINUTE, wer = [];
    if (bis > nun - 45 * MINUTE) continue;
    for (const art of x.einheitsarten) { const u = freieEinheit(art, x.t, bis, wer); if (u) wer.push(u); }
    if (!wer.length) continue;
    const e = eroeffne(x.t, x), schluss = finde(stamm.abschlussarten, ABSCHLUSS[x.abschluss]);
    wer.forEach((u, i) => { const ab = x.t + (i * 40 + 30) * 1000; disponiere(e, u, ab, ab + ganz(3, 8) * MINUTE, bis); });
    x.verlauf.forEach((text, i) => eintrag(e.id, x.t + ((i + 1) / (x.verlauf.length + 1)) * x.minuten * MINUTE + 5000, text, false));
    if (x.fall || x.fern) {
      const t = x.t + Math.round(x.minuten * 0.55) * MINUTE, a = melde(e, t, x.fall ? `${FAELLE[x.fall].b}. ${FAELLE[x.fall].E}` : '');
      if (x.fall) besuche.push([t + ganz(4, 10) * MINUTE, x.fall, a]); else Object.assign(a, { storniert: iso(Math.min(t + 95 * MINUTE, nun - MINUTE)), storniert_von: aus(TEAM.nfz) });
    }
    for (const u of wer) eintrag(e.id, bis, `${u.name} freigegeben`);
    Object.assign(e, { geschlossen: iso(bis), abschlussart_id: schluss.id });
    eintrag(e.id, bis, `Einsatz abgeschlossen: ${schluss.name}`);
  }
  for (const x of laufend) {
    const e = eroeffne(x.t, x);
    x.wer.forEach(([u, da], i) => { disponiere(e, u, x.t + (i * 30 + 25) * 1000, x.t + da * MINUTE, null); d.einheitenstatus.push({ name: u.name, status_id: (vorOrt ?? unterwegs).id }); });
    for (const [nach, text] of x.verlauf) eintrag(e.id, x.t + nach * MINUTE, text, false);
    if (x.anmeldung) melde(e, x.t + x.anmeldung[0] * MINUTE, x.anmeldung[1]);
  }
  for (const x of JETZT.notrufe) anruf(nun - x.vor * MINUTE, x.ort, x.text);
  for (let n = 1; n <= TAGE.length; n++) for (const [zeit, text] of DIENST) if (um(n, zeit) < nun) eintrag(null, um(n, zeit), text, false);
  for (const [n, zeit, text] of MELDUNGEN) if (um(n, zeit) < nun) eintrag(null, um(n, zeit), text, false);

  // ---------- Patienten: zu Fuss gekommene dazu, dann alle nach der Zeit ----------
  const STUNDEN = { 7: 3, 8: 6, 9: 8, 10: 9, 11: 8, 12: 5, 13: 7, 14: 9, 15: 10, 16: 10, 17: 9, 18: 7, 19: 6, 20: 6, 21: 5, 22: 3 };
  TAGE.forEach(({ n: anzahl, faelle, nacht = 1 }, i) => { for (let k = 0; k < anzahl; k++) {
    const stunde = k < nacht ? aus([0, 1, 2, 4, 5, 6, 22, 23]) : Number(gewichtet(STUNDEN));
    besuche.push([um(i + 1, `${String(stunde).padStart(2, '0')}:${String(ganz(0, 59)).padStart(2, '0')}`) + ganz(0, 59) * 1000, gewichtet({ ...IMMER, ...faelle }), null]);
  } });
  for (const [t, fall, anmeldung] of besuche.sort((a, b) => a[0] - b[0])) if (t < nun && !besuch(fall, t, { anmeldung }) && anmeldung) Object.assign(anmeldung, { storniert: iso(Math.min(nun, t + 60 * MINUTE)), storniert_von: TEAM.nfz[0] });
  for (const r of raeume) if (r.reserviert) r.belegt = r.belegt.filter((x) => !r.reserviert.includes(x));
  for (const x of anwesend) besuch(x.fall, nun - x.vor * MINUTE, { live: x });

  // ---------- Raeume: voll, in Reinigung oder frei ----------
  const drin = (r) => d.patienten.filter((p) => p.raum === r.name).length, reinigung = raeume.find((r) => r.plaetze === 1 && !drin(r));
  for (const r of raeume) d.raumstatus.push({ name: r.name, status_id: drin(r) >= r.plaetze ? stamm.raumeinstellung.status_belegung : r === reinigung ? stamm.raumeinstellung.status_verlassen : frei.id });
  return d;
}

// ---------- Anlegen, loeschen und die Sperre ab Beginn ----------
const STAND = `SELECT t.seit, t.erster::text AS erster, t.letzter::text AS letzter, e.beginn::text AS beginn, e.beginn::timestamp AT TIME ZONE 'Europe/Zurich' AS bis
  FROM core.testdaten t, einsatz.einstellung e`;
const gemerkt = (globalThis.elsTestdaten ??= { stand: null, gelesen: 0, laeuft: null });
/** Nach jeder Aenderung an Testdaten oder Zeitraum aufrufen, erst wenn sie gespeichert ist. */
export const vergiss = () => { gemerkt.gelesen = 0; };
/** Samt allem, was waehrend der Vorfuehrung erfasst wurde. false = es gab keine. */
export const loesche = async (q) => (await q('SELECT core.testdaten_loeschen() AS da'))[0].da;
export const lies = async (q) => (await q(STAND))[0] ?? null;

/**
 * Vor jeder Anfrage: Hat die Veranstaltung begonnen, sind die Testdaten weg, bevor jemand etwas liest oder erfasst.
 * Der Health-Check fragt alle 10 Sekunden, darum geschieht es auch, wenn niemand das System offen hat.
 * Ein Fehler haelt den Betrieb nie auf, die naechste Anfrage versucht es wieder.
 */
export async function stand() {
  try {
    if (Date.now() - gemerkt.gelesen > 30_000) { const s = await tx('admin', lies); Object.assign(gemerkt, { stand: s, gelesen: Date.now() }); }
    if (gemerkt.stand && gemerkt.stand.bis && Date.now() >= +gemerkt.stand.bis) {
      gemerkt.laeuft ??= tx('admin', async (q) => {
        // in derselben Transaktion nochmals pruefen: der Beginn kann soeben verschoben worden sein
        const [e] = await q('SELECT 1 FROM einsatz.einstellung WHERE beginn <= (now() AT TIME ZONE \'Europe/Zurich\')::date FOR SHARE');
        if (e && await loesche(q)) await q("INSERT INTO einsatz.journal (autor, automatisch, text) VALUES ('System', true, 'Administration: Testdaten automatisch gelöscht, die Veranstaltung hat begonnen')");
      }).finally(() => { gemerkt.laeuft = null; vergiss(); });
      await gemerkt.laeuft;
      return null;
    }
  } catch (error) { console.error('Testdaten', error.code ?? error.name); }
  return gemerkt.stand;
}

/** Ersetzt bestehende Testdaten. Ob das erlaubt ist, prueft die Datenbank. */
export const aktiviere = (q, stamm) => q('SELECT core.testdaten_anlegen($1)', [JSON.stringify(erfinde(stamm))]);
