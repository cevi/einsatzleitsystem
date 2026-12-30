// Anleitungen im System (Info-Symbol). Text und Film stammen aus derselben Quelle: `tu` spielt den Schritt in der echten Oberflaeche vor,
// die Befehle stehen in app/anleitung/regie.js. Aendert sich ein Ablauf, hier nachfuehren und unter /anleitung/pruefung alle Filme durchspielen.
// «Text» in Anfuehrungszeichen erscheint fett: so heissen Knoepfe und Felder in der Oberflaeche.

/** Lage zu Beginn jedes Films. Dieselben Aufrufe funktionieren gegen einen echten Server mit frischer Datenbank samt Testdaten. */
export const AUSGANGSLAGE = [
  ['v1/verbindung', {}],
  ['admin/raumSpeichern', { name: 'Behandlung 1', typId: 1, plaetze: 1 }],
  ['admin/raumSpeichern', { name: 'Behandlung 2', typId: 1, plaetze: 1 }],
  ['admin/raumSpeichern', { name: 'Kurzbehandlung', typId: 4, plaetze: 3 }],
  ['nfz/lagerNeu', { arzneimittelId: '69266-1' }], ['nfz/lagerNeu', { arzneimittelId: '65916-1' }], ['nfz/lagerNeu', { arzneimittelId: '53836-1' }], ['nfz/lagerNeu', { arzneimittelId: '38762-1' }],
  ['nfz/lagerNeu', { name: 'Elotrans, Pulver', wirkstoff: 'Elektrolyte, Glukose' }],
  ['zeit', 1500], ['nfz/patientNeu', { uid: '04A1B2C3D4E5F6', anliegen: 'Schürfwunde am Knie' }],
  ['zeit', 1470], ['nfz/entlassen', { patientId: 1, grundId: 1 }],
  ['zeit', 95], ['ez/einsatzNeu', { felder: { 1: 'Verlorenes Kind', 2: '2', 4: 'Spielplatz', 5: '3' }, einheiten: [3] }],
  ['zeit', 80], ['ez/abschliessen', { einsatzId: 1, abschlussartId: 1 }],
  ['zeit', 40], ['nfz/patientNeu', { uid: '04C0A100000001', name: 'Carla Muster', anliegen: 'Sonnenstich' }],
  ['nfz/sichtung', { patientId: 2, sichtung: 3 }], ['nfz/verlegen', { patientId: 2, raumId: 1 }],
  ['zeit', 15], ['nfz/patientNeu', { uid: '04D0A100000002', name: 'David Muster', anliegen: 'Bauchschmerzen' }],
  ['nfz/sichtung', { patientId: 3, sichtung: 4 }],
  ['zeit', 12], ['ez/einsatzNeu', { felder: { 1: 'Bienenstich', 2: '1', 4: 'Bühne', 5: '2' }, einheiten: [2] }],
  ['zeit', 8], ['ez/journal', { einsatzId: 2, text: 'Sani 2: Person ansprechbar, Schwellung am Arm' }],
];
const NOTRUF = { externalId: 'beispiel', fallnummer: 'F-0815', name: 'Beat Beispiel', telefon: '079 000 00 00', hof: 'Testhof Süd', antworten: [{ frage: 'Was ist passiert?', antwort: 'Unfall' }], lat: 46.5021, lng: 8.2991, genauigkeit: 12 };
const NOTRUF_MEHR = { ...NOTRUF, antworten: [...NOTRUF.antworten, { frage: 'Ist die Person ansprechbar?', antwort: 'Ja' }] };
const BEAT = '04112233445566', ANNA = '04A1B2C3D4E5F6';
const ez = { rolle: 'ez' }, nfz = { rolle: 'nfz' }, behandlung = { rolle: 'nfz', hash: 'behandlung' }, admin = (hash) => ({ rolle: 'admin', hash });

const LISTE = [
  'Neue Einträge entstehen in der untersten Zeile mit «Hinzufügen».',
  'Bestehende Einträge direkt in der Zeile ändern und mit «Speichern» bestätigen. Jede Zeile wird einzeln gespeichert.',
];
const ORDNEN = 'Die Reihenfolge lässt sich am Griff ⠿ ziehen oder mit den Pfeiltasten ändern.';

export const ANLEITUNGEN = [
  { id: 'grundlagen', titel: 'Grundlagen', themen: [
    { id: 'start', titel: 'Anmelden und Kopfzeile', icon: 'log-in', text: 'Nach dem Anmelden siehst du die Oberfläche deiner Rolle. Die Kopfzeile ist überall gleich aufgebaut.',
      schritte: [
        { text: 'Name eingeben, Rolle wählen und auf «Anmelden» klicken. Dein Name steht danach bei jedem Eintrag, den du machst.' },
        { text: 'Das Info-Symbol oben rechts öffnet die Anleitung zu der Seite, auf der du gerade bist.' },
        { text: 'Mond oder Sonne wechselt zwischen heller und dunkler Ansicht. Die Wahl gilt für diesen Browser.' },
        { text: 'Beim Verlassen des Arbeitsplatzes auf «Abmelden» klicken, damit niemand unter deinem Namen weiterarbeitet.' }],
      gut: ['Die Anmeldung läuft nach 12 Stunden ab.', 'Alle Arbeitsplätze sehen dieselben Daten. Änderungen erscheinen nach wenigen Sekunden von selbst.'] },
    { id: 'meldungen', titel: 'Wenn etwas nicht geht', icon: 'triangle-alert', text: 'Das System meldet Probleme oben auf der Seite.',
      schritte: [
        { text: '«Keine Verbindung zum Server»: Die Anzeige ist veraltet. Auf Papier weiterarbeiten und nachtragen, sobald die Meldung verschwindet.' },
        { text: '«Das System wurde aktualisiert»: Angefangene Eingaben fertig machen, dann auf «Neu laden» klicken.' },
        { text: '«Abgemeldet oder ohne Berechtigung»: Im Hauptfenster neu anmelden. Karte, Wallboard und Tagesrapport übernehmen die Anmeldung.' },
        { text: 'Andere rote Meldungen sagen, weshalb eine Eingabe nicht gespeichert wurde. Deine Angaben bleiben stehen und lassen sich korrigieren.' }],
      gut: ['Was einmal gespeichert ist, geht beim Neuladen nicht verloren. Verloren geht nur, was noch in einem Feld steht.'] }] },

  { id: 'ez', titel: 'Einsatzzentrale', themen: [
    { id: 'ueberblick', titel: 'Bildschirm im Überblick', icon: 'layout-dashboard', film: ez, text: 'Links stehen Notrufe und Einsätze, in der Mitte der gewählte Einsatz mit dem Journal, rechts die Einheiten.',
      schritte: [
        { text: 'Unter «Neue Notrufe» erscheint, was aus der conveniat-App kommt und noch zu keinem Einsatz gehört.', tu: [['zeige', 'abschnitt:Neue Notrufe']] },
        { text: '«Laufende Einsätze» sind nach Priorität geordnet. Rot ist Prio 1, Gelb Prio 2, Grün Prio 3.', tu: [['zeige', 'abschnitt:Laufende Einsätze']] },
        { text: 'Rechts siehst du alle Einheiten mit ihrem Status. Die Farbe links am Rand zeigt ihn auf einen Blick.', tu: [['zeige', 'abschnitt:Einheiten']] },
        { text: 'Ein Klick auf einen Einsatz öffnet ihn in der Mitte. Das Journal zeigt dann nur noch seine Einträge.', tu: [['klick', 'knopf:E-0002'], ['zeige', 'abschnitt:E-0002']] },
        { text: '«Schliessen» führt zurück zum Journal aller Einsätze. Der Einsatz selbst läuft weiter.', tu: [['klick', 'knopf:Schliessen']] }],
      gut: ['Abgeschlossene Einsätze lassen sich unten links aufklappen und weiterhin ansehen.'] },
    { id: 'neuer-einsatz', titel: 'Einsatz eröffnen', icon: 'plus', film: ez, text: 'Für Meldungen über Funk, Telefon oder am Schalter.',
      schritte: [
        { text: 'Auf «Neuer Einsatz» klicken oder die Taste N drücken.', tu: [['taste', 'N', 'KeyN', 'knopf:Neuer Einsatz']] },
        { text: 'Das Einsatzstichwort eintippen. Ein bekanntes Stichwort wird vorgeschlagen und setzt Art und Priorität gleich mit.', tu: [['tippe', 'feld:Einsatzstichwort', 'Medizinischer Notfall'], ['zeige', 'feld:Art des Notfalls']] },
        { text: 'Auftrag und Ort erfassen. Hier keine Namen von Betroffenen: Stichwort und Ort stehen auch auf dem Wallboard.', tu: [['tippe', 'feld:Beschreibung', 'Sturz von einer Leiter'], ['tippe', 'feld:Wo ist der Notfall?', 'Kirche']] },
        { text: 'Die Priorität prüfen. Vorgewählt ist Prio 2.', tu: [['waehle', 'feld:Priorität', 'Prio 1']] },
        { text: 'Rechts die Einheiten ankreuzen, die ausrücken. Wählbar sind nur einsatzbereite.', tu: [['klick', 'knopf:Sani 1']] },
        { text: 'Mit «Einsatz erstellen» oder Ctrl + Enter abschicken.', tu: [['klick', 'knopf:Einsatz erstellen']] },
        { text: 'Der Einsatz hat eine Nummer und ist geöffnet. Die Einheit steht auf «Unterwegs zu Einsatz», alles ist im Journal festgehalten.', tu: [['zeige', 'abschnitt:E-0003'], ['zeige', 'abschnitt:Journal E-0003']] }],
      gut: ['Alt + N öffnet die Maske auch dann, wenn du gerade in einem Feld schreibst. Esc bricht ab.', 'Felder mit * sind Pflicht. Welche Felder erscheinen, bestimmt die Administration.'] },
    { id: 'notruf', titel: 'Notruf aus der App', icon: 'siren', film: ez, text: 'Notrufe aus der conveniat-App treffen von selbst ein und klingeln, bis sich jemand darum kümmert.',
      schritte: [
        { text: 'Der Notruf erscheint oben links und der Alarmton ertönt. Er wiederholt sich etwa alle 9 Sekunden.', tu: [['ereignis', 'v1/notrufe', NOTRUF], ['zeige', 'abschnitt:Neue Notrufe']] },
        { text: 'Beantwortet die Person in der App weitere Fragen, erscheinen die Antworten von selbst beim Notruf.', tu: [['ereignis', 'v1/notrufe', NOTRUF_MEHR], ['zeige', 'css:.karte.notruf']] },
        { text: '«Stumm» schaltet den Ton an diesem Arbeitsplatz aus. Der Notruf bleibt stehen, bis er zugeordnet ist.', tu: [['klick', 'knopf:Stumm']] },
        { text: '«Einsatz eröffnen» klicken. Name, Telefon und Antworten sind schon übernommen, der Standort auch.', tu: [['klick', 'knopf:Einsatz eröffnen'], ['zeige', 'feld:Wer meldet den Notfall?']] },
        { text: 'Stichwort und Einheiten ergänzen, bei Bedarf zurückrufen und nachfragen.', tu: [['tippe', 'feld:Einsatzstichwort', 'Sturz von einer Leiter'], ['waehle', 'feld:Art des Notfalls', 'Sanität'], ['klick', 'knopf:Sani 1']] },
        { text: 'Mit «Einsatz erstellen» ist der Notruf erledigt und verschwindet aus der Liste.', tu: [['klick', 'knopf:Einsatz erstellen'], ['zeige', 'abschnitt:Neue Notrufe']] }],
      gut: ['Melden mehrere Personen dasselbe: zuerst den laufenden Einsatz öffnen, dann beim Notruf auf «zu E-…» klicken. So entsteht kein zweiter Einsatz.',
        'Was nach dem Eröffnen noch aus der App kommt, steht als «Nachtrag» im Journal des Einsatzes. Ein nachgelieferter Standort erscheint auf der Karte, wenn der Einsatz noch keinen hat.',
        'Die Zeit beim Notruf ist die Alarmzeit. «Verspätet eingetroffen» heisst, dass die Übermittlung gestockt hat: sofort zurückrufen.',
        '«Keine Verbindung zu conveniat» heisst, dass App-Notrufe vielleicht nicht ankommen. Das Notfalltelefon besetzt halten, die Alarme in conveniat ansehen und den technischen Dienst rufen.',
        'Steht oben «Der Browser blockiert den Alarmton», einmal auf «Ton einschalten» klicken. Mit dem Lautsprecher-Symbol lässt sich der Ton jederzeit testen.', 'Das Fenster der Einsatzzentrale muss offen bleiben, sonst klingelt nichts.'] },
    { id: 'einheiten', titel: 'Einheiten disponieren und Status', icon: 'radio', film: ez, text: 'Einheiten melden ihren Status über Funk, die Einsatzzentrale trägt ihn ein.',
      schritte: [
        { text: 'Den Einsatz links anklicken. Neben jeder einsatzbereiten Einheit erscheint ein blauer Knopf mit der Einsatznummer.', tu: [['klick', 'knopf:E-0002']] },
        { text: 'Mit diesem Knopf eine weitere Einheit aufbieten. Sie wechselt sofort auf «Unterwegs zu Einsatz».', tu: [['klick', 'css:.karte:has([aria-label="Status Security 1"]) button.haupt']] },
        { text: 'Meldet die Einheit ihre Ankunft, den Status auf «An Einsatzstelle» setzen.', tu: [['waehle', 'feld:Status Security 1', '4 An Einsatzstelle']] },
        { text: 'Ist die Einheit fertig, der Einsatz läuft aber noch: «Einsatzbereit Funk» wählen. Damit ist sie vom Einsatz gelöst und wieder frei.', tu: [['waehle', 'feld:Status Security 1', '1 Einsatzbereit Funk']] },
        { text: 'Jeder Wechsel steht mit Uhrzeit im Journal.', tu: [['zeige', 'abschnitt:Journal E-0002']] }],
      gut: ['Hat eine Einheit Pause oder fällt aus, auf «Nicht einsatzbereit» stellen. Dann lässt sie sich nicht aufbieten.', 'Die Status «Unterwegs» und «An Einsatzstelle» sind nur mit zugeteiltem Einsatz wählbar.'] },
    { id: 'journal', titel: 'Journal führen', icon: 'notebook-pen', film: ez, text: 'Was nicht im Journal steht, hat niemand gesehen. Statuswechsel trägt das System selbst ein, Rückmeldungen schreibst du.',
      schritte: [
        { text: 'Den Einsatz öffnen. Das Journal schlägt ihn für den nächsten Eintrag vor.', tu: [['klick', 'knopf:E-0002'], ['zeige', 'feld:Eintrag für Einsatz']] },
        { text: 'Die Rückmeldung eintippen und mit «Eintragen» oder Enter speichern.', tu: [['tippe', 'feld:Journaleintrag', 'Sani 2: Patient geht zu Fuss mit ins Notfallzentrum'], ['klick', 'knopf:Eintragen']] },
        { text: 'Für Meldungen ohne Einsatz, etwa zu Wetter oder Schichtwechsel, «Allgemein» wählen.', tu: [['waehle', 'feld:Eintrag für Einsatz', 'Allgemein'], ['tippe', 'feld:Journaleintrag', 'Schichtwechsel, Eva übernimmt'], ['klick', 'knopf:Eintragen']] },
        { text: '«Schliessen» zeigt wieder das Journal aller Einsätze.', tu: [['klick', 'knopf:Schliessen'], ['zeige', 'abschnitt:Journal aller Einsätze']] }],
      gut: ['Einträge lassen sich nicht ändern oder löschen. Einen Fehler mit einem neuen Eintrag richtigstellen.', 'Auch zu abgeschlossenen Einsätzen sind Nachträge möglich: Einsatz links aufklappen, öffnen, eintragen.',
        'Blätterst du in älteren Seiten, meldet ein Hinweis neue Einträge, ohne die Zeilen zu verschieben.', 'Keine Diagnosen ins Journal schreiben. Dafür gibt es die Anmeldung beim Notfallzentrum.'] },
    { id: 'karte', titel: 'Lagekarte und Standort', icon: 'map', film: { rolle: 'ez', seite: 'karte', wahl: 2 }, text: 'Die Karte öffnet sich in einem eigenen Fenster, am besten auf einem zweiten Bildschirm. Sie zeigt immer denselben Einsatz wie das Hauptfenster.',
      schritte: [
        { text: 'Im Hauptfenster den Einsatz anklicken und «Karte öffnen» wählen. In der Kopfzeile der Karte steht, welcher Einsatz gewählt ist.', tu: [['warte', 1500], ['zeige', 'css:.kopf-rechts > span']] },
        { text: 'Auf «Standort setzen» klicken. Der Mauszeiger wird zum Fadenkreuz.', tu: [['klick', 'knopf:Standort setzen']] },
        { text: 'An die richtige Stelle klicken. Der Einsatz erscheint dort mit Nummer, Stichwort und Einheiten.', tu: [['karte', 0.67, 0.6], ['warte', 1500], ['zeige', 'css:.pin']] },
        { text: 'Liegt der Punkt falsch, «Standort setzen» einfach nochmals verwenden.' },
        { text: '«Lagerplatz» bringt dich zurück zur Übersicht über das ganze Gelände.', tu: [['klick', 'knopf:Lagerplatz'], ['warte', 1200]] }],
      gut: ['Notrufe aus der App bringen ihren Standort mit und erscheinen rot.', 'Ein Klick auf einen Einsatz in der Karte wählt ihn auch im Hauptfenster.', 'Einheiten haben keine eigene Position, sie stehen beim Einsatz.', 'Die Karte braucht Internet. Fehlt es, bleiben die Einsätze sichtbar, der Hintergrund nicht.'] },
    { id: 'patient-anmelden', titel: 'Patient beim Notfallzentrum anmelden', icon: 'ambulance', film: ez, text: 'So weiss das Notfallzentrum, wer kommt, bevor die Sanität eintrifft.',
      schritte: [
        { text: 'Den Einsatz öffnen und auf «Patient beim Notfallzentrum anmelden …» klicken.', tu: [['klick', 'knopf:E-0002'], ['klick', 'knopf:Patient beim Notfallzentrum anmelden']] },
        { text: 'Die Einschätzung der Sanität erfassen, falls es eine gibt. Sie ist freiwillig.', tu: [['tippe', 'feld:Erste Einschätzung', 'Bienenstich am Unterarm, starke Schwellung, atmet normal']] },
        { text: 'Mit «Patient anmelden» senden. Der Patient erscheint im Notfallzentrum unter «Unterwegs».', tu: [['klick', 'knopf:Patient anmelden']] },
        { text: 'Im Journal steht nur, dass jemand angemeldet wurde. Die Einschätzung selbst liest nur das Notfallzentrum.', tu: [['zeige', 'css:.log']] }],
      gut: ['Bei mehreren Patienten jede Person einzeln anmelden.', 'Nach dem Senden ist der Text hier nicht mehr sichtbar. Ergänzungen über Funk oder Telefon weitergeben.'] },
    { id: 'abschliessen', titel: 'Einsatz abschliessen', icon: 'circle-check-big', film: ez, text: 'Erst abschliessen, wenn vor Ort nichts mehr offen ist.',
      schritte: [
        { text: 'Den Einsatz öffnen und das Journal kurz durchsehen: Ist alles Wichtige festgehalten?', tu: [['klick', 'knopf:E-0002'], ['zeige', 'abschnitt:Journal E-0002']] },
        { text: 'Die Abschlussart wählen.', tu: [['waehle', 'feld:Abschlussart', 'Intern abgegeben']] },
        { text: 'Auf «Einsatz abschliessen» klicken. Alle beteiligten Einheiten sind sofort wieder einsatzbereit.', tu: [['klick', 'knopf:Einsatz abschliessen'], ['zeige', 'abschnitt:Einheiten']] },
        { text: 'Der Einsatz steht jetzt unter «Abgeschlossene Einsätze», der neuste zuoberst.', tu: [['klick', 'knopf:Abgeschlossene Einsätze'], ['warte', 1200]] }],
      gut: ['Ein abgeschlossener Einsatz lässt sich nicht wieder öffnen. Nachträge im Journal sind weiterhin möglich.'] },
    { id: 'wallboard', titel: 'Wallboard', icon: 'monitor', text: 'Übersicht für einen Bildschirm an der Wand. Sie braucht keine Bedienung.',
      schritte: [
        { text: 'Oben rechts auf «Wallboard» klicken und das neue Fenster auf den grossen Bildschirm ziehen.' },
        { text: 'Mit «Vollbild» den ganzen Bildschirm füllen, mit Esc zurück.' },
        { text: 'Die Kachel «Offene Notrufe» wird rot, sobald ein Notruf wartet.' },
        { text: 'Nach 12 Stunden läuft die Anmeldung ab. Dann im Hauptfenster neu anmelden.' }],
      gut: ['Das Wallboard zeigt Stichwort und Ort der Einsätze. Darum dort keine Namen von Betroffenen erfassen.', '«Bis zur Disposition» ist die mittlere Zeit von der Eröffnung bis zur ersten aufgebotenen Einheit, nicht bis zur Ankunft.'] },
    { id: 'rapport', titel: 'Tagesrapport', icon: 'file-chart-column', text: 'Alle Zahlen und Einsätze eines Tages auf wenigen Seiten, zum Beispiel für die Lagebesprechung.',
      schritte: [
        { text: 'Oben rechts auf «Tagesrapport» klicken. Es erscheint der heutige Tag.' },
        { text: 'Mit den Pfeilen oder dem Datumsfeld einen anderen Tag wählen.' },
        { text: '«Drucken / PDF» öffnet den Druckdialog. Dort lässt sich als Ziel auch «Als PDF speichern» wählen.' }],
      gut: ['Ein Tag dauert von 00:00 bis 24:00 Uhr.', 'Ein Einsatz mit mehreren Einheitstypen zählt bei jedem Typ.'] }] },

  { id: 'leitung', titel: 'Leitung', themen: [
    { id: 'ueberblick', titel: 'Lage mitverfolgen', icon: 'eye', film: { rolle: 'leitung' }, text: 'Die Leitung sieht dasselbe wie die Einsatzzentrale, kann aber nichts verändern.',
      schritte: [
        { text: 'Links stehen offene Notrufe und laufende Einsätze, geordnet nach Priorität.', tu: [['zeige', 'abschnitt:Laufende Einsätze']] },
        { text: 'Ein Klick auf einen Einsatz zeigt Angaben und Journal dazu.', tu: [['klick', 'knopf:E-0002'], ['zeige', 'abschnitt:E-0002']] },
        { text: 'Rechts siehst du, welche Einheiten frei und welche unterwegs sind.', tu: [['zeige', 'abschnitt:Einheiten']] },
        { text: 'Oben rechts öffnen sich Karte, Wallboard und Tagesrapport in eigenen Fenstern.', tu: [['zeige', 'css:.kopf-rechts']] }],
      gut: ['Eingaben sind nicht möglich, du kannst also nichts falsch machen. Anliegen gehen über die Einsatzzentrale.', 'Angaben zu Patienten sieht nur das Notfallzentrum.', 'Wie Wallboard, Karte und Rapport funktionieren, steht unter «Einsatzzentrale».'] }] },

  { id: 'nfz', titel: 'Notfallzentrum', themen: [
    { id: 'aufnahme', titel: 'Bildschirm im Überblick', icon: 'layout-dashboard', film: nfz, text: 'Der Empfang arbeitet auf «Aufnahme und Räume», die Behandelnden auf «Behandlung».',
      schritte: [
        { text: '«Unterwegs» zeigt, wen die Einsatzzentrale angemeldet hat.', tu: [['zeige', 'abschnitt:Unterwegs']] },
        { text: 'Unter «Aufnahme» kommt jede Person ins System, am schnellsten mit dem Armband.', tu: [['zeige', 'abschnitt:Aufnahme']] },
        { text: 'Im «Wartezimmer» stehen die dringendsten zuoberst: Stufe 1, dann wer noch keine Sichtung hat, dann die Stufen 2 bis 5. Danach zählt die Wartezeit.', tu: [['zeige', 'abschnitt:Wartezimmer']] },
        { text: '«Behandlungsplätze» zeigt, wer in welchem Raum liegt und was frei ist.', tu: [['zeige', 'abschnitt:Behandlungsplätze']] },
        { text: 'Oben rechts wechselt die Zahl der freien Plätze die Farbe, wenn es eng wird.', tu: [['zeige', 'css:.auslastung']] },
        { text: '«Behandlung» öffnet die Seite mit den Fällen. Daneben führt das Team die «Lagerapotheke».', tu: [['klick', 'knopf:Behandlung'], ['warte', 1200]] }],
      gut: ['Jeder Arbeitsplatz kann seine eigene Seite offen haben.'] },
    { id: 'eingetroffen', titel: 'Angemeldete Person trifft ein', icon: 'ambulance',
      film: { ...nfz, vorher: [['ez/patientAnmelden', { einsatzId: 2, einschaetzung: 'Bienenstich am Unterarm, starke Schwellung, atmet normal' }]] }, text: 'Die Sanität bringt jemanden, den die Einsatzzentrale angemeldet hat.',
      schritte: [
        { text: 'Unter «Unterwegs» steht die Anmeldung samt Einschätzung der Sanität.', tu: [['zeige', 'abschnitt:Unterwegs']] },
        { text: 'Beim Eintreffen auf «Eingetroffen» klicken.', tu: [['klick', 'knopf:Eingetroffen']] },
        { text: 'Das Armband an den Leser halten. Name und Geburtsdatum mit der Person abgleichen.', tu: [['armband', 'feld:Armband', BEAT], ['zeige', 'css:.aufgenommen']] },
        { text: 'Die Sichtung wählen, von «1 Sofort» bis «5 Nicht dringend». Beispiele zu jeder Stufe stehen unter «Stufen im Überblick».', tu: [['klick', 'css:.aufgenommen [data-stufe="3"]']] },
        { text: 'Ist ein Raum frei, die Person gleich zuordnen. Sonst wartet sie im Wartezimmer.', tu: [['waehle', 'css:.aufgenommen select', 'Behandlung 2']] },
        { text: 'Mit «Fertig» ist der Platz frei für die nächste Aufnahme.', tu: [['klick', 'knopf:Fertig']] }],
      gut: ['Trifft jemand doch nicht ein, bei der Anmeldung auf «Kommt nicht» klicken.', 'Die Einschätzung der Sanität steht danach als erster Eintrag im Behandlungsprotokoll.'] },
    { id: 'armband', titel: 'Jemand kommt zu Fuss', icon: 'nfc', film: nfz, text: 'Aufgenommen wird immer über das Armband. Ein Fall entsteht von selbst.',
      schritte: [
        { text: 'Der Cursor steht im Feld «Armband an Leser halten». Falls nicht, einmal hineinklicken.', tu: [['zeige', 'feld:Armband']] },
        { text: 'Armband an den Leser halten. Es geht ohne weiteren Klick weiter.', tu: [['armband', 'feld:Armband', BEAT]] },
        { text: 'Name und Geburtsdatum mit der Person abgleichen. Das Armband allein beweist nicht, wer davorsteht.', tu: [['zeige', 'css:.aufgenommen p']] },
        { text: 'Den Grund des Besuchs erfassen.', tu: [['tippe', 'css:.aufgenommen input', 'Schnitt am Finger'], ['klick', 'knopf:Grund speichern']] },
        { text: 'Die Sichtung wählen und auf «Fertig» klicken.', tu: [['klick', 'css:.aufgenommen [data-stufe="4"]'], ['klick', 'knopf:Fertig']] }],
      gut: ['Kennt das System das Armband nicht, fragt es nach dem Namen.', 'Ist die Person schon aufgenommen, entsteht kein zweiter Fall, der laufende wird angezeigt.'] },
    { id: 'ohne-armband', titel: 'Aufnahme ohne Armband', icon: 'user-round-x', film: nfz, text: 'Nur wenn das Armband fehlt oder unlesbar ist. Es lässt sich später nachtragen.',
      schritte: [
        { text: 'Auf «Ohne Armband …» klicken.', tu: [['klick', 'knopf:Ohne Armband']] },
        { text: 'Name und Grund erfassen. Ist der Name nicht bekannt, das Feld leer lassen.', tu: [['tippe', 'feld:Name', 'Beat'], ['tippe', 'feld:Grund des Besuchs', 'Kopfschmerzen']] },
        { text: 'Auf «Aufnehmen» klicken und danach die Behandlung öffnen.', tu: [['klick', 'knopf:Aufnehmen'], ['klick', 'knopf:Behandlung öffnen']] },
        { text: 'Taucht das Armband auf, in «Armband nachtragen» klicken und es an den Leser halten.', tu: [['armband', 'feld:Armband nachtragen', BEAT]] },
        { text: 'Name, Geburtsdatum und Hof kommen jetzt aus der Personenliste.', tu: [['zeige', 'css:.aktenkopf']] }],
      gut: ['Ohne Armband findet das System frühere Fälle nicht von selbst. Dann in der Behandlung unter «Entlassen» nach dem Namen suchen.'] },
    { id: 'frueherer-fall', titel: 'Person war schon einmal hier', icon: 'history', film: nfz, text: 'Das Armband zeigt frühere Fälle. Du entscheidest, ob der alte weitergeht oder ein neuer beginnt.',
      schritte: [
        { text: 'Armband an den Leser halten. Das System zeigt, weshalb die Person früher hier war.', tu: [['armband', 'feld:Armband', ANNA], ['zeige', 'abschnitt:Aufnahme']] },
        { text: 'Geht es um dasselbe, etwa einen Verbandswechsel, den früheren Fall wählen. Bei etwas anderem «Neuer Fall».', tu: [['klick', 'css:.fallwahl label']] },
        { text: 'Den Grund des heutigen Besuchs erfassen und auf «Aufnehmen» klicken.', tu: [['tippe', 'feld:Grund des Besuchs', 'Verbandswechsel'], ['klick', 'knopf:Aufnehmen']] },
        { text: 'Beim Weiterführen bleibt das bisherige Protokoll erhalten. Die Sichtung beginnt neu.', tu: [['zeige', 'css:.aufgenommen']] }],
      gut: ['«Lesen» öffnet den früheren Fall in einem neuen Fenster, falls du unsicher bist.', 'Jedes Öffnen eines Falls wird festgehalten.'] },
    { id: 'sichtung', titel: 'Sichtung und Wartezeit', icon: 'timer', film: { ...nfz, vorher: [['zeit', 26], ['nfz/verlegen', { patientId: 2, raumId: null }], ['zeit', 0]] }, text: 'Die Sichtung folgt dem Manchester Triage System mit fünf Stufen. Jede Stufe hat eine maximale Wartezeit bis zum Arztkontakt.',
      schritte: [
        { text: 'Neben dem Namen steht, wie lange jemand schon wartet und wie lange es höchstens sein darf.', tu: [['zeige', 'css:.wartezimmer .patient:nth-child(2) .zeit']] },
        { text: 'Gelb heisst: Die maximale Wartezeit ist bald erreicht.', tu: [['zeige', 'css:.wartezimmer .zeit.bald']] },
        { text: 'Geht es jemandem schlechter, die Person anklicken und die Sichtung anpassen. «Stufen im Überblick» zeigt Beispiele und Zeiten.', tu: [['klick', 'css:.wartezimmer .patient:nth-child(2) .patientname'], ['klick', 'knopf:Stufen im Überblick'], ['warte', 1500], ['klick', 'css:.aktenkopf [data-stufe="2"]']] },
        { text: 'Rot heisst: Die maximale Wartezeit ist erreicht oder überschritten. Diese Person jetzt behandeln.', tu: [['zeige', 'css:aside .zeit.ueber']] },
        { text: 'Nach einer Reevaluation ohne Änderung die gleiche Stufe nochmals anklicken. Das Protokoll hält sie als bestätigt fest.', tu: [['klick', 'css:.aktenkopf [data-stufe="2"]'], ['zeige', 'abschnitt:Behandlungsprotokoll']] }],
      gut: ['Eine Änderung der Sichtung setzt die Wartezeit nicht zurück.', 'Die Farbe gilt im Wartezimmer. Sobald jemand einem Raum zugeordnet ist, zählt die Zeit dort neu und bleibt neutral.', 'An die Reevaluation erinnert das System nicht von selbst.', 'Ohne Sichtung gibt es keine maximale Wartezeit. Darum rasch sichten.', 'Farben, Zeiten und Beschreibungen legt die Administration fest.'] },
    { id: 'raeume', titel: 'Räume zuordnen und freigeben', icon: 'door-open', film: { ...nfz, vorher: [['nfz/verlegen', { patientId: 3, raumId: 2 }], ['nfz/verlegen', { patientId: 3, raumId: null }]] }, text: 'Die Farbe am Raum zeigt, ob er frei, belegt oder gesperrt ist.',
      schritte: [
        { text: 'Bei der wartenden Person «Raum zuordnen …» wählen. Zur Auswahl stehen nur freie Räume.', tu: [['waehle', 'feld:David Muster verlegen', 'Kurzbehandlung']] },
        { text: 'Räume mit mehreren Plätzen bleiben frei, bis der letzte Platz vergeben ist.', tu: [['zeige', 'css:.raum:has(.patient [aria-label="David Muster verlegen"])']] },
        { text: 'Verlässt jemand einen Einzelraum, wechselt dieser auf «Desinfizierung» und ist gesperrt.', tu: [['zeige', 'feld:Status Behandlung 2']] },
        { text: 'Ist der Raum gereinigt, den Status auf «Frei» stellen. Erst dann lässt er sich wieder belegen.', tu: [['waehle', 'feld:Status Behandlung 2', 'Frei']] },
        { text: 'Mit «Verlegen …» wechselt jemand den Raum oder geht zurück ins Wartezimmer.', tu: [['waehle', 'feld:Carla Muster verlegen', 'Behandlung 2']] }],
      gut: ['«Nicht verfügbar» sperrt einen Raum, zum Beispiel für die Nacht. Das geht nur, wenn niemand darin ist.', 'Gesperrte Räume zählen bei der Auslastung als vergeben.'] },
    { id: 'behandlung', titel: 'Behandeln und dokumentieren', icon: 'stethoscope', film: behandlung, text: 'Jeder Eintrag erhält Zeit und Namen. Das Protokoll lässt sich nur ergänzen, nicht ändern.',
      schritte: [
        { text: 'Den Patienten links anklicken oder sein Armband an den Leser halten.', tu: [['klick', 'knopf:3 DringendCarla Muster']] },
        { text: 'Die Art des Eintrags wählen, den Text schreiben und auf «Eintragen» klicken.', tu: [['klick', 'knopf:Befund'], ['tippe', 'feld:Eintrag', 'Haut heiss und trocken, orientiert'], ['klick', 'knopf:Eintragen']] },
        { text: 'Für Messungen «Vitalwerte» wählen und nur ausfüllen, was gemessen wurde.', tu: [['klick', 'knopf:Vitalwerte'], ['tippe', 'feld:Blutdruck systolisch', '110'], ['tippe', 'feld:Blutdruck diastolisch', '70'], ['tippe', 'feld:Temperatur', '38,4'], ['tippe', 'feld:Herzfrequenz', '96'], ['klick', 'knopf:Eintragen']] },
        { text: 'Alle Messungen erscheinen in einer Tabelle, die neuste zuoberst. So ist der Verlauf sichtbar.', tu: [['zeige', 'abschnitt:Vitalwerte']] },
        { text: 'Darunter steht das vollständige Behandlungsprotokoll.', tu: [['zeige', 'abschnitt:Behandlungsprotokoll']] }],
      gut: ['Das System lehnt unmögliche Werte ab, zum Beispiel 384 statt 38,4 Grad. Es beurteilt nicht, ob ein Wert gesund ist.', 'Einen falschen Eintrag mit einem neuen Eintrag richtigstellen.', 'Sichtung, Allergien und Raum lassen sich auch hier oben im Fall ändern.'] },
    { id: 'medikamente', titel: 'Medikamente und Allergien', icon: 'pill', film: behandlung, text: 'Die Suche hilft beim genauen Erfassen. Was und wie viel richtig ist, entscheidet immer die behandelnde Person.',
      schritte: [
        { text: 'Den Fall öffnen. Oben steht, ob nach Allergien gefragt wurde.', tu: [['klick', 'knopf:3 DringendCarla Muster'], ['zeige', 'css:.aktenkopf .allergie']] },
        { text: 'Nach Allergien fragen und sie erfassen. Gibt es keine, auf «Keine bekannt» klicken.', tu: [['klick', 'css:.aktenkopf .schlicht summary'], ['tippe', 'feld:Allergien', 'Penicillin'], ['klick', 'css:.aktenkopf .schlicht .haupt']] },
        { text: 'Beim neuen Eintrag «Medikament» wählen. Zuerst erscheint die Lagerapotheke.', tu: [['klick', 'knopf:Medikament'], ['zeige', 'css:.medikament']] },
        { text: 'Name oder Wirkstoff eintippen und das Medikament anklicken. Darunter stehen auch alle anderen in der Schweiz zugelassenen.', tu: [['tippe', 'feld:Medikament suchen', 'paracetamol'], ['warte', 900], ['klick', 'knopf:Dafalgan 500 mg']] },
        { text: 'Menge, Einheit und Verabreichung erfassen. Das System schlägt bewusst nichts vor.', tu: [['tippe', 'feld:Menge', '1'], ['waehle', 'feld:Einheit', 'Tabletten'], ['waehle', 'feld:Verabreichung', 'oral']] },
        { text: 'Mit «Eintragen» speichern. Die Tabelle «Medikamente» zeigt, was die Person wann erhalten hat.', tu: [['klick', 'knopf:Eintragen'], ['zeige', 'abschnitt:Medikamente']] }],
      gut: ['Das System warnt nicht vor Allergien, Wechselwirkungen, falscher Dosis oder doppelter Gabe. Allergien und bisherige Medikamente darum immer selbst prüfen.', 'Wirkstoffe stehen auf Lateinisch, zum Beispiel «paracetamolum». Die Suche versteht auch viele deutsche, französische und englische Namen.',
        'Steht im Namen keine Stärke, auf der Packung nachsehen und sie unter «Bemerkung» festhalten.', 'Was sich nicht finden lässt, mit «Als freien Text erfassen …» eintragen.', 'Bekannte Allergien übernimmt das System in den nächsten Fall derselben Person. «Keine bekannt» übernimmt es nicht, dann neu fragen.'] },
    { id: 'lagerapotheke', titel: 'Lagerapotheke führen', icon: 'pill-bottle', film: { ...nfz, hash: 'lagerapotheke' }, text: 'Hier hält das Notfallzentrum selbst fest, welche Medikamente im Lager vorhanden sind. Sie stehen bei der Abgabe zuoberst.',
      schritte: [
        { text: 'Name oder Wirkstoff suchen. Das Verzeichnis enthält alle zugelassenen Arzneimittel der Schweiz.', tu: [['tippe', 'feld:Medikament suchen', 'cetirizin'], ['warte', 900]] },
        { text: 'Den passenden Treffer anklicken. Er steht sofort in der Lagerapotheke.', tu: [['klick', 'knopf:Cetirizin Stada'], ['zeige', 'css:.lagerzeile.wahl']] },
        { text: 'Fehlt die Stärke im Namen, von der Packung abschreiben. Dazu den Lagerort erfassen und speichern.', tu: [['tippe', 'feld:Stärke Cetirizin Stada, Filmtabletten', '10 mg'], ['tippe', 'feld:Bemerkung Cetirizin Stada, Filmtabletten', 'Schrank 2'], ['klick', 'css:.lagerzeile.wahl button']] },
        { text: 'Ist etwas aufgebraucht, das Häkchen bei «vorrätig» entfernen und speichern. Es rückt bei der Abgabe nach unten.', tu: [['klick', 'css:.lagerzeile:first-of-type label'], ['klick', 'css:.lagerzeile:first-of-type button']] },
        { text: 'Ein Produkt ohne Zulassung als Arzneimittel unter «Nicht im Verzeichnis?» von Hand erfassen.', tu: [['klick', 'knopf:Nicht im Verzeichnis?'], ['tippe', 'feld:Name des Medikaments', 'Traubenzucker'], ['klick', 'css:details .haupt']] }],
      gut: ['Das System zählt keine Bestände. Es weiss nur, was ihr als vorrätig markiert.', 'Vor dem Lager einmal alle Packungen durchgehen und Stärke und Form vergleichen.', '«Entfernen» ändert frühere Einträge in den Fällen nicht.', 'Das Verzeichnis stammt von Swissmedic und wird monatlich von selbst erneuert. Fällt das Internet aus, gilt der letzte Stand.'] },
    { id: 'fotos', titel: 'Fotos mit dem Smartphone', icon: 'camera', film: { ...nfz, seite: 'foto', schmal: true }, text: 'Auf dem Telefon die Foto-Seite öffnen: die Adresse des Systems, gefolgt von /foto, und dort anmelden.',
      schritte: [
        { text: 'Die Person in der Liste antippen. Mit Chrome auf Android lässt sich auch das Armband scannen.', tu: [['klick', 'knopf:3 DringendCarla Muster']] },
        { text: 'Prüfen, ob es die richtige Person ist.', tu: [['zeige', 'css:.fotoname']] },
        { text: '«Foto aufnehmen» öffnet die Kamera.', tu: [['kamera', 'css:input[capture]']] },
        { text: 'Kurz beschreiben, was zu sehen ist, und auf «Speichern» tippen.', tu: [['tippe', 'feld:Beschreibung', 'Schnitt linker Unterarm'], ['klick', 'knopf:Speichern']] },
        { text: 'Das Foto steht sofort im Fall am PC. «Andere Person» führt zurück zur Liste.', tu: [['klick', 'knopf:Andere Person']] }],
      gut: ['Vor dem Fotografieren fragen. Bei Minderjährigen braucht es die Einwilligung der Erziehungsberechtigten.', 'Am PC lässt sich ein Bild auch direkt im Fall unter «Foto» hinzufügen.',
        'Falsches Foto? Beim Bild auf «Entfernen …» klicken und begründen. Das Bild ist dann endgültig weg, der Vermerk bleibt.', 'Aufnahmeort und Gerätedaten werden vor dem Speichern entfernt.'] },
    { id: 'entlassen', titel: 'Entlassen', icon: 'log-out', film: behandlung, text: 'Mit der Entlassung schliesst der Fall und der Raum wird frei.',
      schritte: [
        { text: 'Den Fall öffnen und unter «Besuch» auf «Entlassen …» klicken.', tu: [['klick', 'knopf:3 DringendCarla Muster'], ['klick', 'knopf:Entlassen …']] },
        { text: 'Den Grund antippen. Noch ist nichts abgeschlossen.', tu: [['klick', 'knopf:In Begleitung entlassen']] },
        { text: 'Bei Bedarf eine Bemerkung ergänzen, zum Beispiel wann eine Kontrolle nötig ist.', tu: [['tippe', 'feld:Bemerkung zur Entlassung', 'Schatten, viel trinken, Kontrolle morgen']] },
        { text: 'Mit «Entlassen und Fall schliessen» bestätigen.', tu: [['klick', 'knopf:Entlassen und Fall schliessen']] },
        { text: 'Der Fall steht links unter «Entlassen» und bleibt lesbar. Ein Einzelraum geht in die Desinfizierung.', tu: [['zeige', 'css:aside section:last-child']] }],
      gut: ['Falschen Grund gewählt? Im geschlossenen Fall «Entlassungsgrund korrigieren» öffnen und die Korrektur begründen.', 'Versehentlich angelegte Fälle mit «Irrtümlich erfasst» schliessen.', 'Kommt die Person wieder, «Fall weiterführen» oder beim Empfang das Armband lesen.'] },
    { id: 'leser', titel: 'Armbandleser am PC', icon: 'usb', text: 'Der USB-Leser arbeitet wie eine Tastatur: Er tippt die Nummer des Armbands dort ein, wo der Cursor steht.',
      schritte: [
        { text: 'Leser am USB-Anschluss einstecken. Eine Installation ist nicht nötig.' },
        { text: 'In das Armbandfeld klicken und ein Armband an den Leser halten.' },
        { text: 'Erscheint der Name oder die Frage danach, ist alles bereit.' },
        { text: 'Steht beim Feld eine Meldung zum Format, den Leser auf «UID hexadezimal, 7 Byte» einstellen lassen.' }],
      gut: ['Landet eine lange Nummer mitten in einem Text, stand der Cursor am falschen Ort. Nummer löschen, ins Armbandfeld klicken, nochmals hinhalten.', 'Ohne Leser lässt sich die Nummer auch von Hand eintippen.'] }] },

  { id: 'admin', titel: 'Administration', themen: [
    { id: 'ueberblick', titel: 'Vor dem Lager einrichten', icon: 'list-checks', text: 'Die Administration richtet das System ein. Einsätze und Patienten sieht sie nicht.',
      schritte: [
        { text: 'Unter «Einheiten» die Teams erfassen, die ausrücken können.' },
        { text: 'Unter «Räume» die Behandlungsplätze anlegen. Ohne Räume lassen sich Patienten nur ins Wartezimmer aufnehmen.' },
        { text: '«Einsatzmaske» und «Stichwörter» mit der Einsatzzentrale durchgehen.' },
        { text: '«Sichtung», «Vitalwerte» und «Entlassungsgründe» mit dem Notfallzentrum abstimmen.' },
        { text: 'Eine Übung durchführen und danach unter «Daten löschen» die Einsatz- und Patientendaten entfernen.' }],
      gut: ['Änderungen wirken sofort an allen Arbeitsplätzen.', 'Jede Änderung steht mit Namen im Journal der Einsatzzentrale. Dort lässt sie sich mit «Administration anzeigen» einblenden.'] },
    { id: 'einheiten', titel: 'Einheiten', icon: 'truck', film: admin('einheiten'), text: 'Teams und Fahrzeuge, die die Einsatzzentrale aufbieten kann.',
      schritte: [
        { text: 'In der untersten Zeile den Namen eingeben. Kurz halten, er wird am Funk gesprochen.', tu: [['tippe', 'css:.stamm.neu input[name=name]', 'Sani 3']] },
        { text: 'Den Typ wählen. Er bestimmt das Symbol und die Zuordnung in der Statistik.', tu: [['waehle', 'css:.stamm.neu select', 'Sanität']] },
        { text: 'Auf «Hinzufügen» klicken. Die Einheit ist sofort einsatzbereit.', tu: [['klick', 'knopf:Hinzufügen'], ['warte', 800]] },
        { text: 'Ändern geht direkt in der Zeile, danach dort auf «Speichern» klicken.', tu: [['zeige', 'css:.stamm']] }],
      gut: ['Eine Einheit im Einsatz lässt sich nicht löschen.', 'Gelöschte Einheiten bleiben in früheren Einsätzen und Rapporten sichtbar.'] },
    { id: 'typen', titel: 'Einheitstypen und Icons', icon: 'shapes', text: 'Gruppen von Einheiten, zum Beispiel Sanität oder Security.', schritte: [...LISTE, 'Ein Klick auf das Symbol öffnet die Auswahl. Suchbegriffe sind englisch, zum Beispiel ambulance.'].map((text) => ({ text })),
      gut: ['Wallboard und Tagesrapport zählen Einsätze pro Einheitstyp.'] },
    { id: 'status', titel: 'Status', icon: 'list-ordered', text: 'Nummer, Name und Farbe sind frei wählbar. Wie sich ein Status verhält, hängt an seiner Kategorie.',
      schritte: [
        { text: '«Einsatzbereit»: Die Einheit lässt sich aufbieten.' }, { text: '«Im Einsatz»: Nur mit zugeteiltem Einsatz wählbar.' }, { text: '«Nicht einsatzbereit»: Die Einheit lässt sich nicht aufbieten.' }, { text: ORDNEN },
        { text: 'Unter «Automatische Status» festlegen, was beim Disponieren und nach dem Abschluss gesetzt wird.' }],
      gut: ['Die Nummern sollten mit den Funkstatus der Teams übereinstimmen.'] },
    { id: 'einsatzmaske', titel: 'Einsatzmaske', icon: 'clipboard-list', film: admin('einsatzmaske'), text: 'Bestimmt, welche Felder beim Eröffnen eines Einsatzes erscheinen.',
      schritte: [
        { text: 'Reihenfolge ändern: das Feld am Griff ⠿ an die neue Stelle ziehen.', tu: [['ziehe', 'knopf:Wo ist der Notfall? verschieben', 'css:.sortierzeile:nth-child(2)'], ['warte', 800]] },
        { text: '«Pflicht» verlangt eine Angabe, bevor sich der Einsatz erstellen lässt. Sparsam einsetzen, im Notfall zählt Tempo.', tu: [['zeige', 'css:.sortierzeile:nth-child(3) label']] },
        { text: 'Ohne Häkchen bei «Anzeigen» verschwindet das Feld aus der Maske.' },
        { text: 'Eigene Felder entstehen in der untersten Zeile, auch als Auswahlliste.', tu: [['zeige', 'css:.stamm.neu']] }],
      gut: ['Stichwort, Art, Priorität und Ort sind Standardfelder und lassen sich nicht löschen.', 'Schon erfasste Einsätze behalten ihre Angaben.'] },
    { id: 'stichwoerter', titel: 'Stichwörter', icon: 'text-search', film: admin('stichwoerter'), text: 'Vorschläge, die der Einsatzzentrale Tipparbeit abnehmen.',
      schritte: [
        { text: 'In der untersten Zeile das Stichwort eingeben.', tu: [['tippe', 'css:.stamm.neu input[name=name]', 'Vermisste Person']] },
        { text: 'Art und Priorität wählen, die damit gesetzt werden sollen.', tu: [['waehle', 'css:.stamm.neu select[name=artId]', 'Security'], ['waehle', 'css:.stamm.neu select[name=prio]', 'Prio 1']] },
        { text: 'Auf «Hinzufügen» klicken. Beim nächsten Einsatz steht der Vorschlag bereit.', tu: [['klick', 'knopf:Hinzufügen'], ['warte', 1000]] }],
      gut: ['Andere Stichwörter bleiben möglich.', 'Was die Einsatzzentrale schon selbst gewählt hat, überschreibt ein Stichwort nicht.'] },
    { id: 'arten', titel: 'Arten des Notfalls', icon: 'siren', text: 'Symbol und Farbe erscheinen bei jedem Einsatz und auf der Karte.', schritte: [...LISTE, ORDNEN, 'Verwendete Arten lassen sich nicht löschen. Stattdessen das Häkchen bei «Anzeigen» entfernen.'].map((text) => ({ text })) },
    { id: 'abschluss', titel: 'Abschlussarten', icon: 'circle-check-big', text: 'Zur Auswahl beim Abschliessen eines Einsatzes. Die oberste ist vorgewählt.', schritte: [...LISTE, ORDNEN, 'Verwendete Abschlussarten lassen sich nur ausblenden.'].map((text) => ({ text })) },
    { id: 'raeume', titel: 'Räume', icon: 'door-open', film: admin('raeume'), text: 'Behandlungsplätze des Notfallzentrums.',
      schritte: [
        { text: 'In der untersten Zeile den Namen eingeben, wie er an der Tür steht.', tu: [['tippe', 'css:.stamm.neu input[name=name]', 'Liegezelt']] },
        { text: 'Den Raumtyp wählen.', tu: [['waehle', 'css:.stamm.neu select', 'Kurzbehandlung']] },
        { text: 'Festlegen, wie viele Personen gleichzeitig Platz haben.', tu: [['tippe', 'css:.stamm.neu input[name=plaetze]', '4']] },
        { text: 'Auf «Hinzufügen» klicken. Der Raum steht dem Notfallzentrum sofort zur Verfügung.', tu: [['klick', 'knopf:Hinzufügen'], ['warte', 1000]] }],
      gut: ['Nur Räume mit einem Platz gehen nach einer Entlassung in die Desinfizierung.', ORDNEN, 'Ein belegter Raum lässt sich nicht löschen.'] },
    { id: 'raumtypen', titel: 'Raumtypen', icon: 'shapes', text: 'Name und Symbol, zum Beispiel Behandlung oder Kurzbehandlung.', schritte: LISTE.map((text) => ({ text })), gut: ['Die Anzahl Plätze gehört zum einzelnen Raum, nicht zum Raumtyp.'] },
    { id: 'raumstatus', titel: 'Raumstatus', icon: 'list-ordered', text: 'Name und Farbe sind frei wählbar, das Verhalten hängt an der Kategorie.',
      schritte: [
        { text: '«Frei»: Patienten lassen sich zuordnen.' }, { text: '«Belegt»: Es ist jemand im Raum.' }, { text: '«Gesperrt»: Niemand lässt sich zuordnen, zum Beispiel während der Desinfizierung.' },
        { text: 'Unter «Automatische Status» festlegen, was beim Zuordnen und nach der Entlassung gilt.' }] },
    { id: 'auslastung', titel: 'Auslastung', icon: 'gauge', text: 'Ab wann die Zahl der freien Plätze gelb oder rot wird.',
      schritte: [{ text: 'Die beiden Prozentwerte anpassen und auf «Speichern» klicken.' }, { text: 'Darunter zeigen drei Felder, wie die Farben aussehen.' }], gut: ['Ist kein Platz mehr frei, gilt immer Rot.', 'Gesperrte Räume zählen als vergeben.'] },
    { id: 'sichtung', titel: 'Sichtung', icon: 'clipboard-check', film: admin('sichtung'), text: 'Die fünf Stufen des Manchester Triage Systems. Stufe 1 ist die dringendste. Änderungen mit der ärztlichen Leitung absprechen.',
      schritte: [
        { text: 'Name, Farbe und Beschreibung direkt in der Zeile ändern. Das Notfallzentrum sieht die Beschreibung unter «Stufen im Überblick».', tu: [['zeige', 'feld:Beschreibung der Stufe 2']] },
        { text: 'Die maximale Wartezeit in Minuten festlegen und auf «Speichern» klicken.', tu: [['tippe', 'css:.stamm:nth-of-type(4) input[name=wartezeit]', '60'], ['klick', 'css:.stamm:nth-of-type(4) button.haupt'], ['warte', 800]] },
        { text: 'Die Reevaluation leer lassen, wenn keine vorgesehen ist.', tu: [['zeige', 'css:.stamm:nth-of-type(1) input[name=reevaluation]']] },
        { text: 'Unten festlegen, ab wie viel Prozent der Wartezeit die Anzeige gelb wird.', tu: [['zeige', 'css:input[name=prozent]']] }],
      gut: ['Stufen lassen sich nicht hinzufügen oder löschen.', 'Neue Zeiten gelten sofort, auch für Personen, die schon warten.'] },
    { id: 'vitalwerte', titel: 'Vitalwerte', icon: 'activity', text: 'Felder, die in der Behandlung beim Eintrag «Vitalwerte» erscheinen.',
      schritte: [...LISTE, 'Mit «von» und «bis» Tippfehler abfangen. Die Grenzen grosszügig wählen, es sind keine Normalwerte.', ORDNEN].map((text) => ({ text })), gut: ['Schon erfasste Messungen bleiben unverändert.'] },
    { id: 'entlassungsgruende', titel: 'Entlassungsgründe', icon: 'log-out', text: 'Erscheinen beim Entlassen als Kacheln mit Symbol.', schritte: [...LISTE, ORDNEN, 'Verwendete Gründe lassen sich nur ausblenden.'].map((text) => ({ text })) },
    { id: 'rollen', titel: 'Rollen und Cevi.DB', icon: 'key-round', text: 'Legt fest, welche Gruppe der Cevi.DB welche Rolle erhält. Die Zuordnung wirkt erst, wenn der Login über die Cevi.DB eingebaut ist.',
      schritte: [
        { text: 'Die Gruppen-ID steht in der Adresse der Gruppe: db.cevi.ch/groups/1234.' }, { text: 'ID und Name bei der passenden Rolle eintragen und auf «Hinzufügen» klicken.' },
        { text: 'Mit «prüfen» die Gruppe in der Cevi.DB öffnen und kontrollieren.' }, { text: 'Soll nur eine bestimmte Funktion in der Gruppe die Rolle erhalten, zusätzlich die Cevi.DB-Rolle eintragen.' }] },
    { id: 'darstellung', titel: 'Logos', icon: 'image', text: 'Das Logo steht auf allen Seiten oben links.',
      schritte: [{ text: 'Unter «Helle Ansicht» oder «Dunkle Ansicht» auf «Logo ersetzen …» klicken und eine Datei wählen.' }, { text: '«Standardlogo wiederherstellen» macht die Änderung rückgängig.' }], gut: ['Möglich sind SVG, PNG, JPEG und WebP bis 500 KB.'] },
    { id: 'loeschen', titel: 'Daten löschen', icon: 'trash-2', text: 'Zum Aufräumen nach einer Übung. Gelöschtes lässt sich nicht zurückholen.',
      schritte: [
        { text: 'Bei Bedarf zuerst eine Sicherung der Datenbank anlegen lassen.' },
        { text: 'Den Umfang wählen. «Einsatz- und Patientendaten» lässt Einheiten und Einstellungen stehen, «Sämtliche Daten» setzt fast alles zurück.' },
        { text: 'Auf «Weiter …» klicken und die Zahlen prüfen. Laufende Einsätze werden rot gemeldet.' },
        { text: 'Das Häkchen setzen, den Code abtippen und auf «Endgültig löschen» klicken.' }],
      gut: ['Der Code gilt 5 Minuten und für einen Versuch.', 'Nur nach Absprache mit Einsatzzentrale und Notfallzentrum.', 'Bestehende Sicherungen enthalten die Daten weiterhin.'] }] },
];

export const THEMEN = ANLEITUNGEN.flatMap((b) => b.themen.map((t) => ({ ...t, bereich: b.id, pfad: `${b.id}/${t.id}` })));
export const FILME = THEMEN.filter((t) => t.film);
/** Unbekannte Pfade fuehren zum ersten Thema des Bereichs, sonst zu den Grundlagen. */
export const thema = (pfad) => THEMEN.find((t) => t.pfad === pfad) ?? THEMEN.find((t) => t.bereich === pfad?.split('/')[0]) ?? THEMEN[0];
