// Gemeinsam fuer Server und Oberflaeche
export const ROLLEN = { ez: 'Einsatzzentrale', leitung: 'Leitung (nur lesen)', nfz: 'Notfallzentrum', admin: 'Administration' };
/** Bereiche der Administration, wie die Gruppen in ihrem Menü. */
export const ADMINBEREICHE = { einsatzmittel: 'Einsatzmittel', einsatzfuehrung: 'Einsatzführung', notfallzentrum: 'Notfallzentrum', system: 'System' };
/** «System» ist Vollzugriff: dort werden die Rollen vergeben. */
export const alleBereiche = (liste) => Object.keys(ADMINBEREICHE).filter((b) => liste.includes(b) || liste.includes('system'));
export const PRIOS = { 1: 'Prio 1', 2: 'Prio 2', 3: 'Prio 3' };
export const einsatzId = (id) => `E-${String(id).padStart(4, '0')}`;

/** Notruf im Journal: alles, was die Zentrale braucht, wenn er aus der Liste verschwindet. */
export const notruftext = (n) => {
  const angaben = [n.fallnummer ?? n.external_id, n.telefon].filter(Boolean).join(', ');
  return `${n.name} zugeordnet (${angaben})${n.text ? `: ${n.text}` : ', ohne Meldetext'}`;
};

/** Felder mit eigener Spalte im Einsatz: ausblendbar, aber nicht loeschbar. */
export const STANDARDFELDER = ['stichwort', 'art', 'prio', 'ort'];
/** Auswahl eines Feldes als [Wert, Beschriftung], null bei freiem Text. `arten` sind die Notfallarten aus dem Admin-Bereich. */
export const auswahl = (feld, arten) => feld.schluessel === 'art' ? arten.filter((a) => a.aktiv).map((a) => [String(a.id), a.name])
  : feld.schluessel === 'prio' ? Object.entries(PRIOS)
  : feld.typ === 'auswahl' ? feld.optionen.map((o) => [o, o]) : null;
/** Eintraege, die man von Hand erfasst. Die Anamnese laeuft ueber SAMPLER, aeltere Eintraege dieser Art bleiben lesbar. */
export const EINTRAGSARTEN = ['befund', 'vitalwerte', 'massnahme', 'medikament'];
/** Was nicht jedes Lager darf. Einstellbar in der Administration, Spalten von medizin.raumeinstellung. */
export const KOMPETENZEN = { medikamente: { name: 'Medikamente', art: 'medikament' }, zugaenge: { name: 'Zugänge', art: 'infusion' } };
/** Weshalb sich eine Art gerade nicht neu erfassen laesst, sonst undefined. */
export const gesperrt = (art, kompetenzen) => { const k = Object.keys(KOMPETENZEN).find((x) => KOMPETENZEN[x].art === art && !kompetenzen[x]);
  return k && `${KOMPETENZEN[k].name} sind in der Administration ausgeschaltet`; };
export const PROTOKOLLART = { einschaetzung: 'Ersteinschätzung Sanität', sampler: 'SAMPLER', anamnese: 'Anamnese', befund: 'Befund', vitalwerte: 'Vitalwerte', massnahme: 'Massnahme',
  medikament: 'Medikament', sauerstoff: 'Sauerstoff', infusion: 'Infusion', foto: 'Foto', dokument: 'Dokument', uebergabe: 'Entlassung / Übergabe', system: 'System' };
/** Eintrag im Protokoll zu einem gedruckten Uebergabeprotokoll. */
export const uebergabetext = ({ an, ziel, text }) => [`Übergabeprotokoll erstellt${an ? ` für ${an}` : ''}`, ziel && `Ziel: ${ziel}`, text].filter(Boolean).join(' · ');
