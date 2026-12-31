// Zwei erfundene Wochen Zeltlager fuer die Testdaten (lib/testdaten.js). Personen, Orte und Ereignisse gibt es nicht.
// Behandlungen und Medikamente sind Beispiele fuer die Anzeige, keine Anleitung zum Behandeln.

/** Orte mit Abstand vom Lagerplatz in Metern: [Name, nach Osten, nach Norden]. Vom Lagerplan auf conveniat27.ch abgelesen (Stand Dezember 2026), der Rest ist erfunden. */
export const ORTE = {
  buehne: ['Bühne', 301, -79], eingang: ['Check-In', 502, 246], material: ['Materialzelt', -37, -59], kueche: ['Küchenzelt Q5 Greif', -190, -70], info: ['Infopoint', -125, -123],
  bad: ['Badestelle am Rotten', 185, -75], ufer: ['Uferweg am Rotten', -60, -205], parkplatz: ['Besucherparkplatz', -560, -485], wald: ['Waldrand hinter der Bühne', 440, -200], sport: ['Sportfeld', 250, 95],
  duschen: ['Duschzelt Q3 Wolpertinger', -365, -205], wc: ['Sanitäranlage Q7 Phoenix', -15, 60], feuer: ['Lagerfeuerplatz bei der Kirche', 126, -300], turm: ['Pionierturm', 165, -330], strasse: ['Zufahrtsstrasse', 590, 330], markt: ['Marktplatz', 90, 25],
  arve: ['Q6 Cerberus, Zelt 12', -125, 25], enzian: ['Q2 Kelpie, Zelt 7', -488, -246], gletscher: ['Q1 Einhorn, Zelt 21', -578, -318], murmeltier: ['Q4 Kitsune, Zelt 4', -301, -104], steinbock: ['Q3 Wolpertinger, Zelt 16', -391, -175], adler: ['Q8 Baku, Zelt 9', 51, 155],
  wanderweg: ['Wanderweg Richtung Obergesteln, Holzbrücke', 1050, 330], strom: ['Verteilkasten beim Marktplatz', 110, 15],
};

export const HOEFE = ['Q1 Einhorn', 'Q2 Kelpie', 'Q3 Wolpertinger', 'Q4 Kitsune', 'Q5 Greif', 'Q6 Cerberus', 'Q7 Phoenix', 'Q8 Baku'];
export const VORNAMEN = 'Lena Noah Mia Elias Lia Leon Emma Luca Nina Tim Sara Jan Lara Finn Anina David Elin Jonas Selina Nico Malin Samuel Ronja Levin Alina Matteo Julia Gian Livia Simon Yara Dario Amélie Moritz Zoe Fabio Nora Aaron Tabea Joel'.split(' ');
export const NACHNAMEN = 'Ammann Bühler Christen Demuth Egli Fankhauser Gasser Hofstetter Imhof Jenni Kälin Lüthi Moser Niederer Oberholzer Pfister Rüegg Sutter Tanner Ulrich Vogt Wyss Zahnd Zbinden Brunner Graf Keller Schmid Steiner Widmer'.split(' ');
export const CEVINAMEN = 'Akela Balu Chili Domino Espresso Funke Gecko Hopper Igel Jojo Kiwi Lupo Mogli Nemo Opal Pinguin Quirl Rapunzel Simba Taifun Ufo Vento Wirbel Xeno Yeti Zorro Biber Dachs Falke Luchs'.split(' ');
export const TEAM = {
  ez: ['Nora Frei', 'Marco Hunziker', 'Sandra Kunz', 'Reto Baumann'],
  nfz: ['Claudia Wenger', 'Patrick Senn', 'Miriam Aebi', 'Daniel Roth', 'Esther Lang'],
};

/** Fuellt eine leere Lagerapotheke. Reihenfolge nur zur Uebersicht, die Diagnosen nennen den Schluessel. */
export const APOTHEKE = {
  para: { name: 'Dafalgan Tabletten', wirkstoff: 'Paracetamol', staerke: '500 mg', bemerkung: 'Schrank A' }, ibu: { name: 'Algifor Tabletten', wirkstoff: 'Ibuprofen', staerke: '400 mg', bemerkung: 'Schrank A' },
  ceti: { name: 'Cetirizin Tabletten', wirkstoff: 'Cetirizin', staerke: '10 mg', bemerkung: 'Schrank A' }, feni: { name: 'Fenistil Gel', wirkstoff: 'Dimetinden', staerke: '0.1 %', bemerkung: 'Schrank B' },
  elek: { name: 'Normolytoral Beutel', wirkstoff: 'Elektrolyte, Glucose', staerke: '', bemerkung: 'Schrank C, Nachschub bestellt' }, vento: { name: 'Ventolin Dosieraerosol', wirkstoff: 'Salbutamol', staerke: '100 µg', bemerkung: 'Schockraum' },
  epi: { name: 'EpiPen', wirkstoff: 'Adrenalin', staerke: '0.3 mg', bemerkung: 'Schockraum und Rucksack Sani 1' }, bepa: { name: 'Bepanthen Plus Creme', wirkstoff: 'Dexpanthenol, Chlorhexidin', staerke: '', bemerkung: 'Schrank B' },
  itin: { name: 'Itinerol B6 Kapseln', wirkstoff: 'Meclozin, Pyridoxin', staerke: '', bemerkung: 'Schrank C' }, volta: { name: 'Voltaren Emulgel', wirkstoff: 'Diclofenac', staerke: '1 %', bemerkung: 'Schrank B' },
  flam: { name: 'Flammazine Creme', wirkstoff: 'Sulfadiazin-Silber', staerke: '1 %', bemerkung: 'Schrank B', vorraetig: false }, lutsch: { name: 'Mebucaïn Lutschtabletten', wirkstoff: 'Cetylpyridinium, Lidocain', staerke: '', bemerkung: 'Schrank A' },
};
const T = (mittel, menge, einheit, weg = 'oral') => [mittel, menge, einheit, weg];

/**
 * Besuche im Notfallzentrum. `s` = moegliche Sichtungsstufen, `alter`, `v` = auffaellige Vitalwerte, `S`/`E` = Befragung, `b` = Befund,
 * `m` = Massnahmen, `med`, `d` = Minuten in Behandlung, `g` = Entlassungsgrund, `ende` = Text dazu, `raum` = bevorzugter Raumtyp.
 */
export const FAELLE = {
  blasen: { a: 'Blasen an den Füssen', s: [5], S: 'Brennen an beiden Fersen beim Gehen', E: 'Neue Wanderschuhe, lange unterwegs', b: 'Blasen an beiden Fersen, eine davon offen, keine Rötung der Umgebung', m: ['Gereinigt, Blasenpflaster geklebt'], d: [10, 20], ende: 'Offene Schuhe tragen, Pflaster 2 Tage belassen' },
  schnitt: { a: 'Schnittwunde am Finger', s: [4], S: 'Blutung am linken Zeigefinger', E: 'Beim Schnitzen abgerutscht', b: 'Schnitt 2 cm, oberflächlich, Beweglichkeit und Gefühl unauffällig', m: ['Wunde gespült und desinfiziert', 'Wundnahtstreifen und Fingerverband angelegt'], d: [15, 35], ende: 'Verbandswechsel in 2 Tagen', nach: 'Verbandswechsel Finger' },
  hammer: { a: 'Daumen eingeklemmt', s: [4, 3], S: 'Pochender Schmerz im Daumen', E: 'Beim Zeltaufbau mit dem Hammer getroffen', b: 'Bluterguss unter dem Nagel, Beweglichkeit erhalten', m: ['Gekühlt', 'Nagel entlastet, Schutzverband'], med: T('ibu', 1, 'Tablette'), d: [15, 40], ende: 'Hochlagern und kühlen' },
  splitter: { a: 'Holzsplitter in der Hand', s: [5], S: 'Stechen in der Handfläche', E: 'Beim Tragen von Balken', b: 'Splitter sichtbar, ca. 1 cm', m: ['Splitter mit Pinzette entfernt, desinfiziert'], d: [8, 20], ende: 'Bei Rötung wiederkommen' },
  knoechel: { a: 'Fuss verstaucht', s: [4, 3], S: 'Schmerzen am rechten Aussenknöchel, Auftreten nur kurz möglich', E: 'Beim Geländespiel umgeknickt', b: 'Schwellung am Aussenknöchel, kein Druckschmerz am Knochen, Durchblutung unauffällig', m: ['Gekühlt und hochgelagert', 'Stützverband angelegt, Stöcke abgegeben'], med: T('ibu', 1, 'Tablette'), d: [25, 50], g: 'begleitung', ende: 'Schonen, morgen zur Kontrolle', nach: 'Kontrolle Knöchel' },
  arm: { a: 'Sturz auf den Arm', s: [3, 2], alter: [9, 16], v: { hf: [95, 115] }, S: 'Starke Schmerzen im Handgelenk, 7 von 10', E: 'Beim Fussball auf die ausgestreckte Hand gefallen', b: 'Schwellung und Fehlstellung am Handgelenk, Finger beweglich und warm', m: ['Ruhiggestellt mit Schiene, gekühlt'], med: T('para', 1, 'Tablette'), d: [35, 70], g: 'extern', ende: 'Röntgen im Spital Brig, Begleitung durch Hofleitung' },
  kopf: { a: 'Schlag auf den Kopf', s: [3], S: 'Kopfschmerzen, kurz schwindlig', E: 'Mit anderem Kind zusammengestossen', b: 'Beule an der Stirn, wach und orientiert, Pupillen gleich', m: ['Gekühlt', 'Wiederholt kontrolliert, unauffällig'], d: [70, 130], g: 'begleitung', ende: 'Merkblatt Gehirnerschütterung an die Leitung abgegeben' },
  platz: { a: 'Platzwunde am Kinn', s: [3, 4], S: 'Blutung am Kinn, wenig Schmerzen', E: 'Auf nassem Holzboden ausgerutscht', b: 'Platzwunde 3 cm, Zähne und Kiefer unauffällig', m: ['Gespült, mit Gewebekleber verschlossen'], d: [30, 55], ende: 'Wunde 5 Tage trocken halten', nach: 'Kontrolle Wunde Kinn' },
  zecke: { a: 'Zecke entfernen', s: [5], S: 'Keine Beschwerden', E: 'Zecke nach dem Spiel im Wald entdeckt', b: 'Zecke in der Kniekehle, keine Rötung', m: ['Zecke vollständig entfernt, Stelle markiert'], d: [6, 15], ende: 'Stelle 4 Wochen beobachten' },
  stich: { a: 'Insektenstich', s: [5, 4], S: 'Juckreiz und Schwellung am Unterarm', E: 'Wespe am Zmorgetisch', b: 'Rötung 5 cm, keine Atembeschwerden', m: ['Gekühlt, 20 Minuten beobachtet'], med: T('feni', 1, 'Anwendung', 'auf die Haut'), d: [15, 35], ende: 'Bei Atemnot sofort melden' },
  anaphylaxie: { a: 'Allergische Reaktion nach Wespenstich', s: [1, 2], alter: [14, 40], raum: 'intensiv', allergie: 'Wespengift', v: { hf: [118, 135], rr: [[82, 48], [94, 58]], af: [24, 30], sp: [89, 93] }, S: 'Atemnot, Schwellung im Gesicht, Hautausschlag am ganzen Körper', E: 'Wespenstich vor 10 Minuten', b: 'Pfeifende Atmung, Nesselausschlag, Lippen geschwollen', m: ['Oberkörper hoch gelagert, Überwachung angeschlossen', 'Notruf 144 durch die Einsatzzentrale'], med: T('epi', 1, 'Fertigspritze / Pen', 'intramuskulär'), o2: ['Maske mit Reservoir', 12], inf: true, d: [30, 50], g: 'rettung', an: 'Rettungsdienst Oberwallis', ziel: 'Spital Visp', ende: 'Zustand gebessert, wach und ansprechbar' },
  sonne: { a: 'Sonnenstich', s: [4, 3], v: { t: [37.4, 38.3], hf: [92, 112] }, S: 'Kopfschmerzen, Übelkeit, heisser Kopf', E: 'Mehrere Stunden ohne Hut in der Sonne', b: 'Gerötetes Gesicht, Nacken frei beweglich', m: ['In den Schatten gelegt, Stirn und Nacken gekühlt', '0.5 l getrunken'], d: [40, 80], g: 'begleitung', ende: 'Heute im Schatten bleiben, viel trinken' },
  hitze: { a: 'Kreislaufbeschwerden bei Hitze', s: [3, 4], v: { hf: [100, 122], rr: [[90, 55], [102, 64]] }, S: 'Schwindel, kalter Schweiss', E: 'Langes Anstehen vor der Bühne', b: 'Blass, wach und orientiert', m: ['Beine hochgelagert, gekühlt'], med: T('elek', 1, 'Beutel'), d: [35, 75], ende: 'Beschwerdefrei, trinkt selbständig' },
  hitzschlag: { a: 'Überhitzt und verwirrt', s: [2], alter: [15, 45], raum: 'intensiv', v: { t: [39.6, 40.4], hf: [125, 142], rr: [[88, 50], [98, 60]], af: [22, 28] }, S: 'Verwirrt, Kopfschmerzen, hat erbrochen', E: 'Aufbauarbeiten in der Mittagshitze', b: 'Haut heiss und trocken, verlangsamt', m: ['Entkleidet, mit feuchten Tüchern und Ventilator gekühlt', 'Rettungsdienst über die Einsatzzentrale angefordert'], o2: ['Nasenbrille', 3], inf: true, d: [35, 55], g: 'rettung', an: 'Rettungsdienst Oberwallis', ziel: 'Spital Visp', ende: 'Temperatur sinkend, 39.1 °C' },
  brand: { a: 'Sonnenbrand', s: [5], S: 'Brennende Schultern', E: 'Badetag ohne Sonnenschutz', b: 'Rötung an Schultern und Rücken, keine Blasen', m: ['Gekühlt'], med: T('bepa', 1, 'Anwendung', 'auf die Haut'), d: [10, 20], ende: 'Leibchen tragen, eincremen' },
  verbrennung: { a: 'Verbrennung an der Hand', s: [3, 4], S: 'Brennender Schmerz an der Handfläche', E: 'Heisse Pfanne ohne Handschuh angefasst', b: 'Rötung und zwei Blasen, kleiner als die Handfläche', m: ['10 Minuten mit lauwarmem Wasser gekühlt', 'Fettgaze und Verband angelegt'], med: T('ibu', 1, 'Tablette'), d: [25, 45], ende: 'Verbandswechsel morgen', nach: 'Verbandswechsel Hand' },
  magen: { a: 'Erbrechen und Durchfall', s: [4, 3], v: { t: [37.2, 38.4], hf: [90, 112] }, S: 'Seit letzter Nacht mehrmals erbrochen, Bauchkrämpfe', E: 'Zwei weitere Personen im gleichen Zelt krank', b: 'Bauch weich, trockene Lippen', m: ['Eigenes WC zugewiesen, Personal mit Schutzkleidung', 'Trinkt in kleinen Schlucken, behält es'], med: T('elek', 1, 'Beutel'), d: [45, 110], g: 'begleitung', ende: 'In den Isolationsbereich des Hofs, 48 h nach letztem Symptom' },
  magenschwer: { a: 'Erbrechen, trinkt nicht mehr', s: [3, 2], alter: [7, 14], v: { t: [38.0, 38.9], hf: [118, 136], rr: [[88, 52], [98, 60]] }, S: 'Seit 24 Stunden erbrochen, kaum Urin', E: 'Magen-Darm-Fälle im selben Hof', b: 'Blass, matt, Haut bleibt nach dem Kneifen stehen', m: ['Isoliert, Eltern durch Hofleitung informiert', 'Nach Infusion deutlich munterer'], inf: true, d: [100, 160], g: 'begleitung', ende: 'Morgen früh zur Kontrolle', nach: 'Kontrolle nach Magen-Darm' },
  bauch: { a: 'Starke Bauchschmerzen rechts', s: [3, 2], alter: [10, 25], v: { t: [37.8, 38.6], hf: [98, 116] }, S: 'Schmerzen rechter Unterbauch, seit heute Morgen stärker', E: 'Kein Auslöser', b: 'Druckschmerz rechter Unterbauch, Abwehrspannung', m: ['Nüchtern gelassen, ärztlich beurteilt'], inf: true, d: [35, 60], g: 'rettung', an: 'Rettungsdienst Oberwallis', ziel: 'Spital Visp', ende: 'Verdacht auf Blinddarmentzündung' },
  heimweh: { a: 'Heimweh', s: [5], alter: [6, 11], raum: 'besprech', S: 'Bauchweh, weint, kann nicht schlafen', E: 'Erstes Mal im Lager', b: 'Körperlich unauffällig', m: ['Gespräch, Tee, Bezugsperson aus dem Hof geholt'], d: [25, 60], g: 'begleitung', ende: 'Geht mit der Leiterin zurück ins Zelt' },
  krise: { a: 'Panikattacke', s: [3, 4], alter: [13, 28], raum: 'besprech', v: { hf: [105, 128], af: [24, 32] }, S: 'Herzrasen, Kribbeln in den Händen, Angst', E: 'Gedränge vor der Bühne', b: 'Schnelle Atmung, Sättigung normal', m: ['Ruhiger Raum, angeleitete Atmung', 'Care-Team beigezogen'], d: [35, 75], g: 'begleitung', ende: 'Beruhigt, Nachgespräch vereinbart' },
  asthma: { a: 'Atemnot bei Asthma', s: [2, 3], alter: [8, 30], v: { sp: [91, 94], af: [24, 30], hf: [105, 124] }, S: 'Pfeifen beim Ausatmen, kann keine ganzen Sätze sprechen', E: 'Rauch vom Lagerfeuer', M: 'Ventolin bei Bedarf, Spray im Zelt vergessen', P: 'Asthma seit der Kindheit', b: 'Pfeifende Atmung beidseits', m: ['Aufrecht gesetzt, Lippenbremse', 'Danach freie Atmung, spricht wieder ganze Sätze'], med: T('vento', 2, 'Hub', 'inhalativ'), o2: ['Nasenbrille', 2], d: [40, 80], ende: 'Eigenen Spray immer dabeihaben' },
  hals: { a: 'Halsschmerzen und Fieber', s: [5, 4], v: { t: [37.9, 38.9] }, S: 'Schluckweh seit gestern, matt', E: 'Mehrere Erkältete im Zelt', b: 'Rachen gerötet, keine Beläge', m: ['Ruhe und viel trinken empfohlen'], med: T('para', 1, 'Tablette'), d: [15, 30], ende: 'Bei Fieber über 3 Tage wiederkommen' },
  ohr: { a: 'Ohrenschmerzen', s: [5, 4], S: 'Stechen im linken Ohr', E: 'Viel gebadet', b: 'Gehörgang gerötet', m: ['Ärztlich beurteilt, Badeverbot 5 Tage'], med: T('ibu', 1, 'Tablette'), d: [15, 30], g: 'extern', ende: 'Termin bei der Hausarztpraxis in Münster' },
  kopfweh: { a: 'Kopfschmerzen', s: [5], S: 'Dumpfer Kopfschmerz seit dem Mittag', E: 'Wenig geschlafen, wenig getrunken', b: 'Unauffällig', m: ['0.5 l Wasser getrunken, Ruhe'], med: T('para', 1, 'Tablette'), d: [15, 40], ende: 'Schmerzfrei' },
  auge: { a: 'Fremdkörper im Auge', s: [4], S: 'Kratzen im rechten Auge', E: 'Sägemehl beim Turmbau', b: 'Bindehaut gerötet, Sicht unverändert', m: ['Auge gespült, Fremdkörper entfernt'], d: [15, 25], ende: 'Schutzbrille tragen' },
  ausschlag: { a: 'Juckender Ausschlag', s: [5], S: 'Juckende Quaddeln an den Beinen', E: 'Durch hohes Gras gelaufen', b: 'Einzelne Quaddeln, keine Schwellung im Gesicht', m: ['Mit klarem Wasser abgewaschen'], med: T('ceti', 1, 'Tablette'), d: [12, 25], ende: 'Lange Hosen tragen' },
  brust: { a: 'Druck auf der Brust', s: [2, 1], alter: [52, 71], raum: 'intensiv', v: { hf: [96, 112], rr: [[158, 92], [176, 101]], sp: [93, 95] }, S: 'Druck hinter dem Brustbein, strahlt in den linken Arm aus', E: 'Beim Aufstieg vom Parkplatz', M: 'Blutdrucktablette', P: 'Bluthochdruck', b: 'Blass, schweissig', m: ['Oberkörper hoch gelagert, Überwachung angeschlossen', 'Rega über die Einsatzzentrale angefordert'], o2: ['Nasenbrille', 2], inf: true, d: [20, 35], g: 'rettung', an: 'Rega', ziel: 'Inselspital Bern', ende: 'Stabil übergeben' },
  krampf: { a: 'Krampfanfall', s: [1, 2], alter: [12, 22], raum: 'intensiv', v: { hf: [104, 122], sp: [92, 95] }, S: 'Benommen nach dem Anfall, erinnert sich nicht', E: 'Krampfanfall von 2 Minuten im Zelt, wenig Schlaf', M: 'Tabletten gegen Epilepsie, gestern vergessen', P: 'Epilepsie bekannt', b: 'Wach, noch verlangsamt, kleine Bisswunde an der Zunge', m: ['Seitenlage, Überwachung', 'Eltern telefonisch informiert'], o2: ['Maske ohne Reservoir', 6], d: [90, 140], g: 'begleitung', ende: 'Nach Rücksprache mit Neurologin zurück in den Hof' },
  wasser: { a: 'Beinahe ertrunken', s: [2], alter: [9, 15], raum: 'intensiv', v: { t: [34.6, 35.4], hf: [108, 124], sp: [91, 94], af: [24, 30] }, S: 'Husten, Frieren', E: 'Von der Strömung mitgerissen, rasch geborgen', b: 'Wach, hustet, Haut kalt', m: ['Nasse Kleider entfernt, mit Decken gewärmt', 'Rettungsdienst zur Überwachung im Spital'], o2: ['Maske mit Reservoir', 10], d: [30, 45], g: 'rettung', an: 'Rettungsdienst Oberwallis', ziel: 'Spital Visp', ende: 'Atmung stabil, Mutter informiert' },
  kaelte: { a: 'Unterkühlt nach Gewitter', s: [4, 3], v: { t: [34.9, 35.8] }, S: 'Zittert, nasse Kleider', E: 'Zelt im Sturm eingestürzt', b: 'Wach, Haut kühl', m: ['Trockene Kleider, Decken, warmer Tee'], d: [30, 60], g: 'begleitung', ende: 'In die Notunterkunft Mehrzweckhalle' },
  alkohol: { a: 'Betrunken, erbricht', s: [3], alter: [16, 24], v: { hf: [92, 110], t: [35.6, 36.4] }, S: 'Übelkeit, lallt', E: 'Mehrere Biere am Abschlussabend', b: 'Weckbar, Schutzreflexe vorhanden', m: ['Seitenlage, alle 15 Minuten kontrolliert'], d: [120, 200], g: 'begleitung', ende: 'Wach, wird von Hofleitung abgeholt' },
  ruecken: { a: 'Rückenschmerzen', s: [5], alter: [19, 58], S: 'Ziehen im unteren Rücken', E: 'Material geschleppt', b: 'Muskulatur verspannt, keine Ausfälle in den Beinen', m: ['Wärmepackung'], med: T('volta', 1, 'Anwendung', 'auf die Haut'), d: [15, 30], ende: 'Heute nichts Schweres heben' },
  zahn: { a: 'Zahn abgebrochen', s: [4], S: 'Empfindlicher Schneidezahn', E: 'Beim Frisbee getroffen', b: 'Ecke am Schneidezahn fehlt, Zahn fest', m: ['Bruchstück in Zahnrettungsbox gelegt'], d: [12, 25], g: 'extern', ende: 'Termin beim Zahnarzt in Brig' },
};

/** Beschwerden, die an jedem Tag vorkommen, mit ihrer Haeufigkeit. */
export const IMMER = { blasen: 3, schnitt: 3, knoechel: 3, kopfweh: 3, stich: 3, zecke: 2, heimweh: 2, hals: 2, splitter: 1, ausschlag: 1, ohr: 1, kopf: 1, platz: 1, auge: 1, zahn: 0.3, arm: 0.5, asthma: 0.4, krise: 0.4, verbrennung: 1 };
/** Pro Tag: Anzahl zu Fuss gekommene Patienten, was an diesem Tag haeufig ist und wie viele nachts kommen. */
export const TAGE = [
  { n: 13, faelle: { hammer: 7, splitter: 5, ruecken: 4, schnitt: 3 } },
  { n: 19, faelle: { hammer: 6, splitter: 4, sonne: 3, heimweh: 5 } },
  { n: 23, faelle: { krise: 3, hitze: 4, heimweh: 6 } },
  { n: 28, faelle: { knoechel: 9, zecke: 7, arm: 2, kopf: 3 } },
  { n: 38, faelle: { sonne: 14, hitze: 14, brand: 8 } },
  { n: 41, faelle: { sonne: 15, hitze: 16, brand: 7, kopfweh: 6 } },
  { n: 30, faelle: { sonne: 5, kaelte: 12, platz: 3 }, nacht: 8 },
  { n: 29, faelle: { kaelte: 3, stich: 6, zahn: 1, blasen: 5 } },
  { n: 33, faelle: { magen: 16, hals: 4 }, nacht: 4 },
  { n: 43, faelle: { magen: 32, magenschwer: 3, heimweh: 4 }, nacht: 7 },
  { n: 34, faelle: { magen: 12, magenschwer: 2, ohr: 4, brand: 6 }, nacht: 3 },
  { n: 28, faelle: { blasen: 12, zecke: 8, knoechel: 6 } },
  { n: 30, faelle: { verbrennung: 6, asthma: 2, knoechel: 4 }, nacht: 5 },
  { n: 22, faelle: { ruecken: 5, hammer: 3, splitter: 4 } },
];

/**
 * Einsaetze mit festem Platz in der Geschichte: [Tag, Uhrzeit, Art, Prio, Stichwort, Ort, Auftrag, wer meldet, Einheiten, Minuten, Verlauf, Abschluss, Zusatz].
 * Zusatz: `fall` = Patient kommt ins Notfallzentrum, `app` = Notruf aus der App, `fern` = Patient angemeldet, trifft aber nicht ein.
 */
export const EREIGNISSE = [
  [1, '09:40', 'hilfe', 3, 'Stromausfall', 'strom', 'Marktplatz und Infopoint ohne Strom, Elektriker begleiten', 'Infopoint', ['fw'], 35, ['Sicherung durch zu viele Kaffeemaschinen ausgelöst, wieder Strom'], 'erledigt'],
  [1, '11:15', 'san', 2, 'Quetschung', 'material', 'Hand zwischen Palette und Rolltor eingeklemmt', 'Materialchef', ['san'], 30, ['Hand frei, kein offener Bruch'], 'intern', { fall: 'hammer' }],
  [1, '14:20', 'sec', 2, 'Auffahrunfall', 'strasse', 'Zwei Lieferwagen, nur Blechschaden, Zufahrt blockiert', 'Verkehrsdienst', ['sec', 'san'], 45, ['Niemand verletzt', 'Zufahrt einspurig frei'], 'erledigt'],
  [1, '17:50', 'sec', 3, 'Gepäck vertauscht', 'eingang', 'Streit um zwei gleiche Rucksäcke', 'Empfang', ['sec'], 20, ['Besitzverhältnisse geklärt'], 'erledigt'],
  [2, '08:30', 'san', 2, 'Sturz von Leiter', 'turm', 'Helfer aus 2 m gestürzt, Schmerzen am Arm', 'Bauleitung', ['san'], 40, ['Ansprechbar, Arm geschient'], 'intern', { fall: 'arm' }],
  [2, '15:10', 'fw', 2, 'Gasgeruch', 'kueche', 'Gasgeruch im Küchenzelt, Leute sind draussen', 'Küchenchefin', ['fw', 'sec'], 50, ['Bereich im Umkreis von 30 m geräumt', 'Undichter Schlauch ersetzt, Messung in Ordnung'], 'erledigt'],
  [2, '21:35', 'sec', 3, 'Nachtruhe', 'steinbock', 'Laute Musik im Hof', 'Hofleitung', ['sec'], 15, [], 'erledigt'],
  [3, '16:05', 'hilfe', 1, 'Kind vermisst', 'markt', 'Mädchen, 8 Jahre, rotes Leibchen, zuletzt am Marktplatz gesehen', 'Leiterin', ['sec', 'sec'], 32, ['Signalement an alle Posten durchgegeben', 'Durchsage auf der Bühne', 'Kind beim Infopoint gefunden, wohlauf'], 'erledigt', { app: true }],
  [3, '20:15', 'san', 2, 'Kollaps im Publikum', 'buehne', 'Person vor der Bühne zusammengesackt, wieder ansprechbar', 'Security', ['san', 'sec'], 28, ['Gasse durch die Menge gebildet'], 'intern', { fall: 'hitze' }],
  [3, '20:50', 'san', 3, 'Panikattacke', 'buehne', 'Jugendliche atmet schnell, Gedränge', 'Leiter', ['san', 'care'], 35, ['Care-Team bleibt bei der Person'], 'intern', { fall: 'krise', app: true }],
  [4, '10:25', 'san', 1, 'Allergische Reaktion', 'wald', 'Wespenstich, Schwellung im Gesicht, Atemnot', 'Leiterin', ['san', 'san'], 38, ['EpiPen vor Ort verabreicht', '144 alarmiert, Einweiser am Check-In'], 'extern', { fall: 'anaphylaxie', app: true }],
  [4, '10:40', 'sec', 2, 'Rettungsdienst einweisen', 'eingang', 'Ambulanz am Check-In abholen und zum Notfallzentrum führen', 'Einsatzzentrale', ['sec'], 45, ['Ambulanz beim Notfallzentrum eingetroffen'], 'erledigt'],
  [4, '14:45', 'san', 2, 'Beinverletzung', 'sport', 'Beim Geländespiel umgeknickt, kann nicht gehen', 'Spielleitung', ['san'], 30, [], 'intern', { fall: 'knoechel' }],
  [5, '13:20', 'san', 1, 'Bewusstlose Person', 'turm', 'Helfer überhitzt, reagiert verlangsamt', 'Bauleitung', ['san', 'san'], 35, ['Ansprechbar, sehr heiss, Kühlung begonnen'], 'extern', { fall: 'hitzschlag' }],
  [5, '14:30', 'san', 2, 'Kreislaufproblem', 'buehne', 'Zwei Kinder mit Schwindel in der Warteschlange', 'Infopoint', ['san'], 25, ['Zweites Kind beschwerdefrei, bleibt bei der Leitung'], 'intern', { fall: 'hitze', app: true }],
  [5, '16:00', 'hilfe', 3, 'Trinkwasser verteilen', 'markt', 'Zusätzliche Wasserstelle aufbauen, Hitzewarnung Stufe 3', 'Lagerleitung', ['fw'], 70, ['Wasserstelle in Betrieb'], 'erledigt'],
  [6, '11:50', 'fw', 1, 'Brand', 'wald', 'Trockenes Gras brennt, ca. 5 auf 5 m', 'Leiter', ['fw', 'sec'], 65, ['Feuer unter Kontrolle', 'Ursache vermutlich weggeworfene Zigarette', 'Brandwache bis 14:00 Uhr'], 'erledigt', { app: true }],
  [6, '15:35', 'san', 2, 'Kreislaufproblem', 'sport', 'Schwindlig und blass, kann sich kaum auf den Beinen halten', 'Spielleitung', ['san'], 27, [], 'intern', { fall: 'hitze' }],
  [6, '16:20', 'san', 3, 'Sonnenstich', 'gletscher', 'Kind mit Kopfschmerzen und Übelkeit im Zelt', 'Leiterin', ['san'], 25, [], 'intern', { fall: 'sonne' }],
  [7, '17:30', 'hilfe', 2, 'Sturmwarnung', 'info', 'Gewitter mit Böen bis 90 km/h ab 21 Uhr: Höfe warnen, Vordächer abbauen', 'Lagerleitung', ['sec', 'fw'], 120, ['Alle Höfe informiert', 'Bühne gesichert'], 'erledigt'],
  [7, '21:25', 'fw', 1, 'Zelte eingestürzt', 'gletscher', 'Drei Zelte eingestürzt, evtl. Personen darunter', 'Hofleitung', ['fw', 'san', 'sec'], 95, ['Alle Personen im Freien, 26 gezählt', 'Hof wird in die Mehrzweckhalle verlegt', 'Vier Personen unterkühlt oder leicht verletzt'], 'erledigt', { fall: 'platz', app: true }],
  [7, '21:40', 'fw', 2, 'Baum umgestürzt', 'ufer', 'Baum auf dem Uferweg, niemand verletzt', 'Security', ['sec'], 40, ['Weg gesperrt, Räumung morgen'], 'erledigt'],
  [7, '22:10', 'san', 2, 'Unterkühlung', 'murmeltier', 'Zwei Kinder durchnässt und zitternd', 'Leiter', ['san'], 35, [], 'intern', { fall: 'kaelte' }],
  [7, '22:45', 'hilfe', 2, 'Evakuation', 'enzian', 'Wasser in den Zelten, 40 Personen in die Mehrzweckhalle begleiten', 'Hofleitung', ['sec', 'care'], 80, ['Letzte Gruppe in der Halle, Vollzähligkeit bestätigt'], 'erledigt'],
  [8, '08:15', 'fw', 3, 'Baum räumen', 'ufer', 'Umgestürzten Baum zersägen', 'Einsatzzentrale', ['fw'], 110, ['Uferweg wieder offen'], 'erledigt'],
  [8, '11:10', 'san', 1, 'Brustschmerzen', 'parkplatz', 'Älterer Gast, Druck auf der Brust', 'Angehörige', ['san', 'san'], 36, ['Rega im Anflug, Landeplatz Sportfeld gesichert'], 'extern', { fall: 'brust' }],
  [8, '11:20', 'sec', 1, 'Landeplatz sichern', 'sport', 'Sportfeld für Rega räumen und absperren', 'Einsatzzentrale', ['sec', 'fw'], 50, ['Helikopter gelandet', 'Helikopter gestartet, Sportfeld frei'], 'erledigt'],
  [8, '13:30', 'sec', 3, 'Parkplatz überfüllt', 'parkplatz', 'Autos stehen auf der Zufahrt', 'Verkehrsdienst', ['sec'], 60, ['Ersatzparkplatz Flugplatz geöffnet'], 'erledigt'],
  [8, '15:50', 'hilfe', 2, 'Kind vermisst', 'markt', 'Junge, 5 Jahre, mit Besuchern da, blaue Mütze', 'Mutter', ['sec', 'sec'], 18, ['Beim Streichelgehege gefunden'], 'erledigt', { app: true }],
  [8, '17:15', 'sec', 2, 'Unbefugte Person', 'arve', 'Fremder Mann fotografiert bei den Duschen', 'Leiterin', ['sec', 'sec'], 55, ['Person angehalten, Personalien aufgenommen', 'Kantonspolizei informiert und übernommen'], 'extern'],
  [9, '03:20', 'san', 3, 'Erbrechen', 'steinbock', 'Drei Kinder im gleichen Zelt erbrechen', 'Leiter', ['san'], 45, ['Zelt isoliert, Handschuhe und Desinfektion abgegeben'], 'intern', { fall: 'magen' }],
  [9, '09:30', 'hilfe', 2, 'Hygienealarm', 'kueche', 'Häufung Magen-Darm: Selbstbedienung schliessen, Händehygiene kontrollieren', 'Notfallzentrum', ['sec'], 90, ['Kantonsarztamt informiert', 'Ausgabe nur noch durch Küchenteam'], 'erledigt'],
  [10, '05:40', 'san', 2, 'Erbrechen', 'steinbock', 'Kind trinkt nicht mehr, sehr matt', 'Leiterin', ['san'], 30, [], 'intern', { fall: 'magenschwer' }],
  [10, '13:00', 'hilfe', 3, 'Isolationszelt aufbauen', 'gletscher', 'Zelt mit 12 Betten und eigenem WC', 'Notfallzentrum', ['fw', 'care'], 130, ['12 Betten bereit'], 'erledigt'],
  [10, '19:25', 'san', 2, 'Bauchschmerzen', 'adler', 'Starke Schmerzen rechts, Fieber', 'Leiter', ['san'], 33, ['144 alarmiert'], 'extern', { fall: 'bauch', app: true }],
  [11, '14:05', 'san', 1, 'Ereignis am Wasser', 'bad', 'Kind von der Strömung mitgerissen', 'Badeaufsicht', ['san', 'san', 'sec'], 40, ['Kind geborgen, wach', 'Badestelle geschlossen', '144 alarmiert'], 'extern', { fall: 'wasser', app: true }],
  [11, '16:40', 'care', 3, 'Betreuung', 'bad', 'Gruppe, die den Badeunfall gesehen hat', 'Leiterin', ['care'], 75, ['Gespräch mit 9 Kindern, Nachbetreuung morgen'], 'erledigt'],
  [11, '23:10', 'sec', 3, 'Diebstahl', 'arve', 'Zwei Mobiltelefone aus dem Zelt verschwunden', 'Hofleitung', ['sec'], 30, ['Geräte in anderem Schlafsack gefunden'], 'fehl'],
  [12, '11:35', 'san', 2, 'Sturz im Gelände', 'wanderweg', 'Handgelenk verletzt, 45 Minuten Fussweg', 'Wanderleiter', ['san'], 85, ['Mit dem Geländewagen abgeholt'], 'intern', { fall: 'arm', app: true }],
  [12, '15:20', 'hilfe', 2, 'Gruppe überfällig', 'wanderweg', 'Gruppe mit 11 Personen seit 40 Minuten nicht am Posten 6', 'Postenchef', ['sec'], 50, ['Gruppe hat sich verlaufen, telefonisch erreicht', 'Vollzählig zurück'], 'erledigt'],
  [13, '12:15', 'fw', 1, 'Brand im Küchenzelt', 'kueche', 'Fettbrand auf dem Kocher, Rauch', 'Küchenchefin', ['fw', 'san', 'sec'], 60, ['Mit Löschdecke erstickt, Zelt gelüftet', 'Eine Person mit Verbrennung an der Hand'], 'erledigt', { fall: 'verbrennung', app: true }],
  [13, '21:50', 'san', 2, 'Atemnot', 'feuer', 'Asthma nach Rauch vom Lagerfeuer', 'Leiter', ['san'], 28, [], 'intern', { fall: 'asthma', app: true }],
  [13, '22:30', 'sec', 2, 'Schlägerei', 'markt', 'Vier Jugendliche, Alkohol im Spiel', 'Security', ['sec', 'sec'], 40, ['Beteiligte getrennt, Hofleitungen aufgeboten'], 'erledigt'],
  [13, '23:15', 'san', 3, 'Betrunkene Person', 'wc', 'Liegt vor der Sanitäranlage, ansprechbar', 'Security', ['san'], 25, [], 'intern', { fall: 'alkohol' }],
];
/** Alltag: kommt an beliebigen Tagen vor. [Art, Prio, Stichwort, Ort, Auftrag, wer meldet, Einheiten, Minuten, Verlauf, Abschluss, Zusatz] */
export const ALLTAG = [
  ['san', 3, 'Schnittverletzung', 'kueche', 'Schnitt am Finger, blutet stark', 'Küchenteam', ['san'], 22, [], 'intern', { fall: 'schnitt' }],
  ['san', 2, 'Sturz', 'sport', 'Kind mit Kopf aufgeschlagen, wach', 'Spielleitung', ['san'], 28, [], 'intern', { fall: 'kopf', app: true }],
  ['san', 3, 'Insektenstich', 'enzian', 'Stich am Hals, keine Atemnot', 'Leiterin', ['san'], 18, ['Vor Ort gekühlt, bleibt im Hof'], 'erledigt', { app: true }],
  ['san', 3, 'Person mit Fieber', 'adler', 'Teilnehmer kann nicht selber gehen', 'Leiter', ['san'], 25, [], 'intern', { fall: 'hals' }],
  ['san', 2, 'Atemnot', 'arve', 'Bekanntes Asthma, Spray leer', 'Leiterin', ['san'], 24, [], 'intern', { fall: 'asthma' }],
  ['san', 3, 'Knieverletzung', 'turm', 'Vom Seil abgerutscht', 'Pioniere', ['san'], 26, ['Vor Ort versorgt, geht selber zum Notfallzentrum'], 'erledigt', { fern: true }],
  ['sec', 3, 'Nachtruhe', 'murmeltier', 'Lärm nach 23 Uhr', 'Hofleitung', ['sec'], 14, [], 'erledigt', { nacht: true }],
  ['sec', 3, 'Fremdes Fahrzeug', 'strasse', 'Auto ohne Bewilligung auf dem Gelände', 'Verkehrsdienst', ['sec'], 25, ['Fahrer gefunden, Auto weggestellt'], 'erledigt'],
  ['sec', 2, 'Streit', 'markt', 'Zwei Gruppen geraten aneinander', 'Infopoint', ['sec'], 22, ['Beruhigt'], 'erledigt'],
  ['sec', 3, 'Verdächtiger Gegenstand', 'eingang', 'Herrenlose Tasche beim Eingang', 'Empfang', ['sec'], 20, ['Besitzerin gemeldet'], 'fehl'],
  ['sec', 3, 'Drohne über dem Gelände', 'buehne', 'Drohne kreist tief über den Zelten', 'Leiter', ['sec'], 30, ['Pilot aufgefordert zu landen'], 'erledigt', { einmal: true }],
  ['fw', 3, 'Offenes Feuer', 'gletscher', 'Feuerstelle ohne Aufsicht', 'Patrouille', ['fw'], 20, ['Gelöscht, Hofleitung informiert'], 'erledigt'],
  ['fw', 2, 'Rauchentwicklung', 'duschen', 'Rauch aus dem Boiler', 'Reinigung', ['fw'], 35, ['Boiler abgestellt, Techniker bestellt'], 'erledigt'],
  ['hilfe', 3, 'Wasserleitung undicht', 'wc', 'Wasser läuft auf den Weg', 'Reinigung', ['fw'], 45, ['Schieber geschlossen, Sanitär vor Ort'], 'erledigt'],
  ['hilfe', 3, 'Verlaufenes Kind', 'info', 'Kind findet seinen Hof nicht', 'Infopoint', ['sec'], 15, ['Von Leiterin abgeholt'], 'erledigt'],
  ['care', 3, 'Heimweh', 'steinbock', 'Kind weint seit einer Stunde', 'Leiter', ['care'], 40, ['Telefon mit den Eltern, bleibt im Lager'], 'erledigt', { nacht: true }],
  ['care', 2, 'Todesfall in der Familie', 'enzian', 'Leiterin hat soeben Nachricht erhalten', 'Hofleitung', ['care'], 80, ['Begleitung bis zur Abreise'], 'erledigt', { einmal: true }],
  ['san', 3, 'Notruf ohne Antwort', 'feuer', 'App-Notruf, niemand meldet sich', 'conveniat-App', ['sec'], 16, ['Versehentlich ausgelöst'], 'fehl', { app: true }],
];
export const DIENST = [
  ['07:00', 'Schichtwechsel, Übergabe ohne offene Punkte'], ['12:00', 'Funkprobe mit allen Einheiten in Ordnung'], ['19:00', 'Schichtwechsel, Lage an die Nachtschicht übergeben'],
];
export const MELDUNGEN = [
  [1, '18:30', 'Lagerleitung meldet 4200 Personen auf dem Platz'], [5, '08:00', 'MeteoSchweiz: Hitzewarnung Stufe 3 bis morgen Abend'], [6, '08:05', 'Feuerverbot ausserhalb der Feuerstellen, Durchsage an alle Höfe'],
  [7, '16:45', 'MeteoSchweiz: Gewitterwarnung ab 21 Uhr, Böen bis 90 km/h'], [8, '00:40', 'Alle Höfe gemeldet: vollzählig. Notunterkunft mit 66 Personen belegt'], [8, '09:00', 'Besuchstag: rund 1500 Gäste erwartet'],
  [9, '08:20', 'Notfallzentrum meldet Häufung von Magen-Darm-Erkrankungen im Quartier Q3 Wolpertinger'], [11, '08:15', 'Magen-Darm rückläufig, Isolationszelt bleibt in Betrieb'], [13, '18:00', 'Abschlussabend: zusätzliche Sanität bei der Bühne'], [14, '08:10', 'Abbau hat begonnen, Fahrverbot auf dem Gelände aufgehoben'],
];

/**
 * Was gerade laeuft, Minuten vor jetzt: so zeigt sich das System nach dem Aktivieren immer mitten im Betrieb.
 * Einheiten: [Art, Minuten bis «An Einsatzstelle» oder null = noch unterwegs].
 */
export const JETZT = {
  einsaetze: [
    { vor: 41, art: 'sec', prio: 2, stichwort: 'Kind vermisst', ort: 'sport', auftrag: 'Junge, 7 Jahre, gelbe Regenjacke, seit 30 Minuten nicht mehr gesehen', melder: 'Leiterin', einheiten: [['sec', 4], ['sec', 7]], app: true, verlauf: [[6, 'Signalement an alle Posten durchgegeben'], [21, 'Sportfeld und Waldrand abgesucht, ohne Erfolg'], [33, 'Durchsage auf der Bühne läuft']] },
    { vor: 24, art: 'fw', prio: 3, stichwort: 'Zeltbahn gerissen', ort: 'buehne', auftrag: 'Dach der Bühne sichern, Wind nimmt zu', melder: 'Bühnenmeister', einheiten: [['fw', 6]], verlauf: [[12, 'Bereich vor der Bühne abgesperrt']] },
    { vor: 9, art: 'san', prio: 1, stichwort: 'Atemnot', ort: 'arve', auftrag: 'Mädchen, 12 Jahre, bekanntes Asthma, Spray wirkt nicht', melder: 'Leiterin', einheiten: [['san', 5]], app: true, verlauf: [[6, 'Ansprechbar, Sättigung 92 %, Transport ins Notfallzentrum']], anmeldung: [7, 'Mädchen, 12 Jahre, Asthmaanfall, Sättigung 92 %, 2 Hübe Ventolin ohne Besserung. Ankunft in ca. 5 Minuten'] },
  ],
  notrufe: [{ vor: 2, ort: 'bad', text: 'Kind ist auf den Steinen ausgerutscht, Knie blutet stark' }, { vor: 1, ort: 'wald', text: 'Beim Waldrand läuft ein Junge mit gelber Regenjacke allein herum' }],
  // `raum`: Minuten nach der Aufnahme auf einen Behandlungsplatz, null = wartet noch. `s` null = noch nicht gesichtet
  patienten: [
    { fall: 'magenschwer', vor: 128, s: 3, raum: 14 }, { fall: 'kopf', vor: 95, s: 3, raum: 22 }, { fall: 'krise', vor: 52, s: 4, raum: 12 }, { fall: 'arm', vor: 47, s: 3, raum: 19 }, { fall: 'verbrennung', vor: 38, s: 3, raum: 16 },
    { fall: 'knoechel', vor: 36, s: 3, raum: null }, { fall: 'hals', vor: 78, s: 4, raum: null }, { fall: 'zecke', vor: 31, s: 5, raum: null }, { fall: 'splitter', vor: 4, s: null, raum: null },
  ],
};
