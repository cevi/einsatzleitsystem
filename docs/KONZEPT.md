# Konzept Einsatzleitsystem conveniat27

## Rollen
| Recht | EZ | Leitung | Notfallzentrum | Administration |
|---|---|---|---|---|
| Notrufe sehen, Einsätze führen, Einheiten disponieren | ja | nur sehen | nein | nein |
| Einsatzjournal lesen und schreiben | ja | nur lesen | nein | nein, Änderungen an Stammdaten werden eingetragen |
| Wallboard, Tagesrapport und Gesamtstatistik | ja | ja | nein | nein |
| Patient anmelden (Einsatznummer, Stichwort, Ersteinschätzung) | ja, Einschätzung danach nicht mehr lesbar | nein | sieht Anmeldung | nein |
| Patienten, Behandlungsprotokolle, Fotos und Dokumente | nein | nein | ja | nein |
| Personendaten zum Armband | nein | nein | ja | nein |
| Einheiten, Status, Einsatzmaske, Listen, Logos und Rollenzuordnung verwalten | nein | nein | nein | ja |
| Räume belegen, Raumstatus ändern | nein | nein | ja | nein |
| Räume, Raumtypen und Raumstatus einrichten | nein | nein | nein | ja |
| Daten löschen | nein | nein | nein | ja, ohne sie lesen zu können |

Durchgesetzt in der API und zusätzlich durch getrennte Datenbankbenutzer und Schemas. Journal und Protokoll sind nur anfügbar; einzige Ausnahme ist «Daten löschen».
Wer den Server oder die Datenbank administriert, kann trotzdem alles lesen.

Noch zu entscheiden: Einheiten im Feld, Verwaltung der Benutzer.

## Status der Einheiten
Nummer, Name und Farbe sind frei wählbar. Das Verhalten hängt nur an der Kategorie:
- **Einsatzbereit:** disponierbar, löst die Einheit vom Einsatz
- **Im Einsatz:** nur mit zugeteiltem Einsatz wählbar
- **Nicht einsatzbereit:** nicht disponierbar, löst die Einheit vom Einsatz

Welcher Status beim Disponieren und nach dem Abschluss gesetzt wird, ist im Admin-Bereich einstellbar (Start: 3 und 1).
Gelöschte Einheiten bleiben in der Datenbank markiert, damit frühere Einsätze nachvollziehbar sind.

## Adressen
Jedes Modul hat eine eigene Adresse, damit ein Arbeitsplatz seine Seite als Lesezeichen öffnen kann. Die Liste steht in `lib/adressen.js`.
- **Kein Zugang über die Adresse:** Sie wählt nur die Anzeige. Was jemand darf, prüfen API und Datenbank anhand der Rolle.
- **Nach dem Anmelden** führt der Weg zurück auf die geöffnete Seite. Braucht sie eine andere Rolle, steht das dort, mit einem Knopf zum Wechseln für alle, die sie haben.
- **Eine Rolle pro Browser:** Dispatch und Notfallzentrum gleichzeitig in zwei Tabs geht bewusst nicht, sonst würde die Trennung zwischen Einsatzdaten und Patientenakten verwischt. Der Wechsel lädt andere Fenster nicht neu, dort gingen sonst angefangene Eingaben verloren.
- **Rollenwechsel:** Die Sitzung enthält alle Rollen der Person und die aktive. Der Wechsel verlängert die 12 Stunden nicht, damit entzogene Rollen nicht ewig gelten.
- **Ohne Neuladen:** Alle Module teilen sich `app/modul.js`, ein Seitenwechsel ändert nur die Adresse. Eine begonnene Aufnahme bleibt dabei erhalten.
- **Alte Lesezeichen** mit # (bis Ende 2026) führen auf die neue Adresse.

## Einsatzmaske
Bezeichnung, Reihenfolge, Pflicht und Sichtbarkeit der Felder sind im Admin-Bereich einstellbar, eigene Felder kommen dort dazu.
Stichwort, Art, Priorität und Ort sind Standardfelder: ausblendbar (ausser dem Stichwort), aber nicht löschbar. Ist die Art ausgeblendet, bleibt sie leer; ohne Priorität gilt Prio 2.
Die übrigen Angaben speichert der Einsatz samt Bezeichnung, spätere Änderungen am Formular berühren ihn nicht.

## Listen
Notfallarten (mit Icon und Farbe) und Abschlussarten sind im Admin-Bereich einstellbar. Verwendete Einträge lassen sich nur ausblenden, je einer muss sichtbar bleiben.
Stichwörter sind Vorschläge für die Einsatzmaske. Ein bekanntes Stichwort setzt Art und Priorität, solange sie niemand selbst gewählt hat.

## Notfallzentrum
Aufbau nach dem Vorbild von THOT: Wartezimmer (nach Sichtung, dann Wartezeit), Behandlungsplätze und die Akte daneben.
- **Ersteinschätzung:** Gesundheitsangabe. Sie steht im Behandlungsprotokoll; im Einsatzjournal steht nur, dass es eine gibt.
- **Sichtung:** Manchester Triage System mit fünf festen Stufen. Name, Farbe, maximale Wartezeit bis zum Arztkontakt, Reevaluation und Beschreibung sind im Admin-Bereich einstellbar (`medizin.sichtungsstufe`). Ohne Sichtung steht jemand im Wartezimmer gleich nach Stufe 1, weil es eine sein könnte. Dieselbe Stufe nochmals zu wählen, hält eine Reevaluation im Protokoll fest.
- **Wartezeit:** Im Wartezimmer wird sie gelb ab 80 % der maximalen Wartezeit (einstellbar) und rot, sobald diese erreicht ist. Eine neue Sichtung setzt sie nicht zurück, ein Wechsel des Raums schon. In Räumen bleibt sie neutral, weil das System den Arztkontakt nicht kennt. An die Reevaluation erinnert es nicht.
- **Räume:** Die Anzahl Plätze gehört zum einzelnen Raum und lässt sich nicht unter die Anzahl anwesender Patienten senken. Name, Typ, Icon, Status und Farbe sind im Admin-Bereich einstellbar, das Verhalten hängt an der Kategorie (frei, belegt, gesperrt).
- **Automatische Status:** Beim Zuordnen «Belegt», nach Entlassung oder Verlegung «Desinfizierung». Beides ist im Admin-Bereich einstellbar.
- **Mehrere Plätze** (z.B. Kurzbehandlung): Der Raum bleibt «Frei», bis der letzte Platz vergeben ist, und wird danach wieder «Frei» statt «Desinfizierung». Von Hand auf «Belegt» gesetzt nimmt er niemanden mehr auf, bis jemand geht.
- **Aufnahme:** Immer über das Armband. Gibt es dazu frühere Fälle, wählt man zwischen Weiterführen und neuem Fall, sonst entsteht sofort ein neuer. Eine Person hat höchstens einen offenen Fall. «Ohne Armband» bleibt als Ausweg, das Band lässt sich nachtragen.
- **Fälle:** Ein Fall hat beliebig viele Besuche mit je eigenem Grund (`medizin.aufnahme`). Beim Weiterführen beginnt die Sichtung neu. Lesen geht auch bei geschlossenen Fällen, jedes Öffnen wird festgehalten.
- **Entlassungsgründe:** Im Admin-Bereich einstellbar. Eine Fehleingabe wird am geschlossenen Fall mit Begründung korrigiert, das Protokoll behält beide Einträge. «Datenbankkorrektur» als eigener Grund (THOT) fehlt bewusst: Er würde den wahren Verbleib verdecken. Für versehentlich angelegte Fälle gibt es «Irrtümlich erfasst».
- **Unterwegs:** Von der EZ angemeldet und noch nicht aufgenommen. «Kommt nicht» erledigt Anmeldungen, die nie eintreffen.
- **Auslastung:** Anteil nicht freier Plätze, gesperrte Räume zählen mit. Raumtypen ohne «Zählt zur Auslastung» (`medizin.raumtyp.zaehlt`), etwa die Isolation, fehlen im Notfallzentrum und auf dem Wallboard, ihre Patienten zählen weiterhin. Startwerte: Gelb ab 70 %, Rot ab 90 % oder wenn nichts mehr frei ist.
- **Drei Seiten:** «Aufnahme und Räume» für den Empfang (wer kommt, wartet, liegt wo; Sichtung und Raum gleich nach der Aufnahme), «Behandlung» für die Akte, «Lagerapotheke» für den Vorrat. Jede hat eine eigene Adresse (`/notfallzentrum`, `/behandlung/12`, `/lagerapotheke`), so kann jeder Arbeitsplatz seine offen haben.
- **Vitalwerte:** Felder, Einheit und möglicher Bereich sind im Admin-Bereich einstellbar (`medizin.vitalfeld`). Der Bereich fängt Tippfehler ab und ist kein Normalwert, das System beurteilt nichts. Jede Messung speichert Bezeichnung und Einheit mit.
- **Medikamente:** Der Eintrag nennt Medikament, Menge, Einheit und Verabreichung und speichert Name und Wirkstoff mit; freier Text bleibt möglich. Gesucht wird in der lokalen Kopie, keine Anfrage verlässt das System. Das System schlägt keine Dosis vor und warnt nicht vor Allergien oder Wechselwirkungen: Das wäre eine Entscheidungshilfe und möglicherweise ein Medizinprodukt.
- **Kompetenzen:** Nicht jedes Lager hat Personal, das Medikamente geben und Zugänge legen darf. Beides lässt sich im Admin-Bereich ausschalten (`medizin.raumeinstellung`, Start: ein). Der Server lehnt dann neue Einträge ab, ohne Medikamente fehlt auch die Lagerapotheke. Laufende Infusionen lassen sich weiter ändern und beenden, frühere Einträge bleiben sichtbar. Sauerstoff ist nicht betroffen.
- **Arzneimittelverzeichnis:** Offene Daten von Swissmedic ([opendata.swiss](https://opendata.swiss/de/dataset/daten-von-human-und-tierarzneimitteln), «Freie Nutzung»), eine Zeile je Stärke und Form. Ein eigener Prozess im Container des Servers liest sie ein, damit die Einsatzzentrale dabei nicht stockt. Eine unvollständige Datei ersetzt den bisherigen Stand nicht.
- **Keine Wirkstoffmenge:** Die deklarierte Menge zeigt das System bewusst nicht. Sie weicht teils von der Stärke im Namen ab (MST Continus 30 mg: 22.56 mg Morphinbase), und bei Flüssigkeiten fehlt die Bezugsmenge.
- **Lagerapotheke:** Führt das Personal des Notfallzentrums selbst (`medizin.lagerapotheke`), nicht die Administration. Vorrätig ja oder nein, keine Bestände. Endet eine Zulassung, bleibt der Eintrag und ist markiert.
- **Allergien:** Stehen im Kopf des Falls und bei der Abgabe. «Noch nicht erfasst» und «keine bekannt» sind zweierlei. Bekannte Allergien kommen in den nächsten Fall derselben Person, «keine bekannt» nicht.
- **Fotos:** Im Fall oder mit dem Smartphone unter `/foto`. Der Browser verkleinert auf 2000 Pixel und zeichnet neu, dabei fallen Aufnahmeort und Gerätedaten weg. Nur das Notfallzentrum sieht sie, jeder Abruf wird festgehalten, der Browser speichert sie nicht zwischen. Ein falsches Foto lässt sich mit Begründung entfernen; das Bild ist dann weg, der Vermerk bleibt. In älteren Sicherungen der Datenbank ist es noch enthalten.
- **Dokumente:** Nur PDF bis 10 MB, in derselben Tabelle und mit denselben Regeln wie Fotos (`medizin.bild`). Andere Formate könnten Makros enthalten. Der Inhalt wird nicht verändert und nicht auf Schadsoftware geprüft.
- **Nachträge:** `zeit` ist der Zeitpunkt des Eintragens und lässt sich nicht wählen, `geschehen` der Zeitpunkt des Ereignisses. Das Protokoll ordnet nach `geschehen` und nennt bei Nachträgen beide. Eingaben gelten immer in Schweizer Zeit.
- **SAMPLER:** Jede Befragung ist ein Eintrag mit den geänderten Buchstaben, der letzte Eintrag je Buchstabe gilt. «A» schreibt die Allergien im Kopf des Falls, damit es nicht zwei Stände gibt. Eine eigene Eintragsart «Anamnese» gibt es darum nicht mehr, ältere Einträge bleiben lesbar.
- **Sauerstoff und Infusion:** Je eine Tabelle (`medizin.sauerstoff`, `medizin.infusion`) mit gemeinsamen Regeln (`lib/gaben.js`), weil sich Menge, Lösung und Ende ändern. Jede Änderung steht mit altem und neuem Wert im Protokoll. Mehr als 30 l/min gelten als Tippfehler, beurteilt wird nichts. Was bei der Entlassung noch läuft, erhält deren Zeitpunkt als Ende und steht als «noch vorhanden» im Protokoll.
- **Übergabeprotokoll:** `/uebergabe/12` druckt über den Browser, ohne eigene PDF-Erzeugung. Name, Geburtsdatum und Fallnummer stehen auf jeder Seite. Jeder Druck über den Knopf ergibt einen Eintrag im Protokoll, Drucken über das Menü des Browsers nicht. Ein Fall behält das Protokoll auch nach der Entlassung.
- **Armband am Smartphone:** Direkt im Browser nur mit Chrome auf Android und nur über HTTPS (Web NFC). Safari auf dem iPhone kann es nicht, dort wählt man die Person aus der Liste.
- **Grenze:** Ohne Armband findet man frühere Fälle nur über die Suche unter «Behandlung», «Entlassen».

## Mehrere Notrufe zum selben Ereignis
Ein Notruf lässt sich dem geöffneten, laufenden Einsatz zuordnen («Gehört zu E-0012 Sturz»). Er bleibt dort mit Telefon, Meldung und Standort sichtbar, das Journal hält Telefon und Meldung fest.
Solange der Einsatz läuft, macht «Rückgängig» die Zuordnung ungeschehen: Der Notruf ist wieder offen und klingelt, auch an stumm geschalteten Arbeitsplätzen. Beide Schritte stehen im Journal. Der Notruf, mit dem ein Einsatz eröffnet wurde, lässt sich nicht lösen.

## Anrufe auf die Notfallnummer
Die Snom-Telefone der EZ melden, wenn es klingelt, jemand abnimmt oder auflegt ([Einrichtung](SNOM.md)). Ein Notruf in der App löst auch einen Anruf aus. Darum gehören App-Notruf und Anruf mit derselben Nummer zusammen.
- **Laufender Einsatz mit dieser Nummer:** Der Anruf gehört von selbst dazu und steht im Journal. Die Nummer stammt aus einem App-Notruf oder einem früheren Anruf, nicht aus dem Feld «Telefon / Funk». Solange telefoniert wird, zeigt eine Karte den Einsatz.
- **App-Notruf wartet noch:** Der Anruf erscheint beim Notruf und kommt mit ihm zum Einsatz.
- **Sonst:** Eigene Karte mit «Einsatz eröffnen», «Gehört zu …» oder «Kein Einsatz». Sie bleibt, bis jemand entscheidet. Ein Einsatz entsteht nie ohne Zutun, sonst ergäbe jeder Irrläufer einen.
- **Kommt der App-Notruf nach dem Anruf,** schlägt die Karte des Notrufs den Einsatz vor. Zuordnen muss ihn die EZ: Er kann Neues enthalten.
- **Mehrdeutig:** Laufen zwei Einsätze mit derselben Nummer, entscheidet die EZ. «Gehört nicht dazu» löst einen Anruf wieder, denn dieselbe Person kann etwas anderes melden.
- **Verpasst:** Ein verpasster Anruf bleibt stehen, auch wenn er zu einem Einsatz gehört, bis er erledigt ist oder die Person nochmals anruft.
- **Kein eigener Alarmton,** das Telefon klingelt schon. Fällt das ELS aus, muss das Telefon weiter funktionieren.
- **Warteschlaufe:** Klingeln mehrere Telefone gleichzeitig, ist es ein Anruf. Das gilt auch, wenn niemand abnimmt und es innert 30 Sekunden erneut klingelt. Das Journal nennt die Runden nicht einzeln. Zwischen zwei Runden steht der Anruf kurz als «verpasst» da.
- **Nochmals angerufen:** Wer unbeantwortet auflegt und innert 30 Sekunden wieder anruft, zählt darum als derselbe Anruf. Nach einem geführten Gespräch oder nach «Kein Einsatz» ist es immer ein neuer.
- **Grenze:** Bei unterdrückter Nummer ist keine Zuordnung zu einem Einsatz möglich. Zwei Telefone gelten dann nur als ein Anruf, wenn sie innert 5 Sekunden zu klingeln beginnen. Rufen zwei Personen mit unterdrückter Nummer kurz nacheinander an, ohne dass jemand abnimmt, sind sie nicht zu unterscheiden.

## Alarmton
Neue Notrufe klingeln in der EZ sofort und danach alle 9 Sekunden, bis sie zugeordnet oder an diesem Arbeitsplatz stumm geschaltet sind. Der Klang stammt aus conveniat-webpage.
Browser geben Ton erst nach einem Klick frei. Solange er blockiert ist, steht oben ein Hinweis. Das Fenster der EZ muss offen bleiben.

## Daten löschen
Die Administration löscht entweder alle Einsatz- und Patientendaten oder zusätzlich Personenliste, Einheiten und Einstellungen (zurück auf Startwerte). Die Rollenzuordnung bleibt.
Verlangt werden eine Bestätigung und ein Sicherheitscode zum Abtippen (5 Minuten, eine Person, ein Versuch). Das schützt vor Versehen, nicht vor jemandem mit Admin-Zugang.
Das Löschen steht danach als erster Eintrag im Journal. Sicherungen der Datenbank sind nicht betroffen und müssen separat gelöscht werden.
`einsatz.daten_loeschen` enthält die Startwerte: neue Tabellen und Startwerte dort nachführen, der Test vergleicht mit einer frischen Installation.

## Testdaten
Die Administration kann ein leeres System mit zwei erfundenen Wochen Zeltlager füllen (`/admin/testdaten`), um es anderen zu zeigen. Die Geschichte steht in `lib/lagergeschichte.js`, `lib/testdaten.js` macht daraus Einsätze und Patienten bis zur aktuellen Uhrzeit. Fester Zufall, darum ähnelt sich der Ablauf jedes Mal. Quartiere und Orte sind vom Lagerplan abgelesen: ändert er sich, `ORTE` und `HOEFE` nachführen.
- **Nur vor dem Beginn:** Ohne Beginn unter «Veranstaltung» oder ab diesem Tag lehnt die Datenbank Testdaten ab (`core.testdaten_anlegen`), nicht nur die Oberfläche.
- **Nur in einem leeren System:** Gibt es schon Einsätze, Notrufe oder Patienten, entstehen keine Testdaten. Darum kann das automatische Löschen nichts treffen, was vorher da war.
- **Löschen am Beginn:** Ab 00:00 Uhr Schweizer Zeit löscht die erste Anfrage die Testdaten, bevor sie etwas liest oder speichert. Der Health-Check fragt alle 10 Sekunden, es muss niemand angemeldet sein. War der Server aus, geschieht es beim nächsten Start.
- **Mit gelöscht** wird alles, was während der Testdaten erfasst wurde, dazu die Einheiten, Räume, Armbänder und Medikamente, die nur für sie entstanden. Frühere Journaleinträge und Änderungen der Administration bleiben. Darauf weist jede Seite hin, auch gedruckt.
- Neue Tabellen mit Einsatz- oder Patientendaten auch in den Testdaten berücksichtigen.
- Bestehende Sicherungen enthalten die Testdaten weiterhin. `TESTDATEN=1` und `db/testdaten.sql` sind etwas anderes: ein paar Einheiten und Armbänder beim ersten Start.

## Journal
Die Einsatzzentrale lädt nur die sichtbare Seite (20, 30 oder 50 Einträge). Ab Seite 2 bleibt der Stand fest, neue Einträge werden gemeldet statt die Zeilen zu verschieben.
Einträge der Administration sind ausgeblendet und lassen sich einblenden. Das Kennzeichen berechnet die Datenbank, von Hand geschriebene Einträge bleiben immer sichtbar.

## Statistik
Wallboard (`/wallboard`) und Tagesrapport (`/rapport`) zeigen dieselben Zahlen aus `lib/statistik.js`, für Einsatzzentrale und Leitung. Ein Tag dauert von 00:00 bis 24:00 Uhr Schweizer Zeit.
- Ein Einsatz mit mehreren Einheitstypen zählt bei jedem Typ. Der Typ wird beim Disponieren festgehalten und bleibt nach dem Löschen einer Einheit erhalten.
- «Bis zur Disposition» ist der Median von der Eröffnung bis zur ersten disponierten Einheit, nicht bis zum Eintreffen am Einsatzort.
- Aus dem Notfallzentrum kommen nur Anzahlen und Zeiten, ohne Namen, Diagnosen und Gründe des Besuchs. Das Wallboard erhält die Belegung (`core.notfallzentrum_zahlen`), nur der Rapport dazu Sichtung, Belegung, Aufenthaltsdauer und Entlassungen nach Grund (`core.notfallzentrum_bericht`).
- Eckdaten stehen pro Besuch in `medizin.aufnahme` und bleiben, wenn ein Fall wieder aufgeht. Frühere Rapporte ändern sich dadurch nicht. Eine Anmeldung zu jemandem, der schon da ist, zählt nicht als neuer Besuch.
- Die Wartezeit dauert von der Aufnahme bis zum ersten Behandlungsplatz. Verglichen wird sie mit der Stufe bei Beginn der Behandlung, «im Ziel» gilt bis zum Ende der letzten Minute.
- `aufnahme.belegt` hält fest, wann ein Behandlungsplatz belegt war. Daraus stammen die höchste Belegung und der Beginn der Behandlung.
- Die Gesamtstatistik (`/rapport/gesamt`) zeigt dieselben Zahlen über die ganze Veranstaltung. Beginn und Ende (ganze Tage, höchstens 60) stehen in `einsatz.einstellung` und werden in der Administration gesetzt. Sie rechnet immer aus den vorhandenen Daten: vor dem Löschen als PDF speichern.
- Stichwort und Ort sind Freitext und erscheinen auf Wallboard und Rapport: dort keine Namen von Betroffenen erfassen.

## Wind
`/wind` zeigt Messwerte, Verlauf und Prognose einer Messstation von MeteoSchweiz. Für conveniat27 ist es Ulrichen, rund 600 m vom Lagerplatz. Einsatzzentrale und Leitung öffnen die Seite über das Windsymbol in der Kopfzeile, es hat die Farbe der aktuellen Stufe. Das Wallboard hat eine eigene Kachel. Nur Einsatzzentrale und Leitung sehen ihn.

| Stufe | Bedeutung | Böen (Startwert) |
|---|---|---|
| 1 Grün | Keine oder geringe Gefahr | unter 70 km/h |
| 2 Gelb | Mässige Gefahr | ab 70 km/h |
| 3 Orange | Erhebliche Gefahr | ab 90 km/h |
| 4 Rot | Grosse Gefahr | ab 110 km/h |
| 5 Dunkelrot | Sehr grosse Gefahr | ab 140 km/h |

- **Herkunft:** Stufen, Farben und Startwerte stammen von [MeteoSchweiz](https://www.meteoschweiz.admin.ch/wetter/gefahren/erlaeuterungen-der-gefahrenstufen/wind.html). Es sind die Windspitzen für tiefe und mittlere Lagen, in den Alpen bis 1600 m ü. M. (Ulrichen: 1346 m). MeteoSchweiz nennt nur die Namen der Farben, die genauen Töne sind selbst gewählt. Die Namen stehen in `lib/wind.js`, die Farben in `app/globals.css`, die Grenzwerte in der Administration.
- **Abweichung vom Sicherheitskonzept:** Dessen Entwurf kennt vier Stufen (Grün bis 30, Gelb bis 60, Rot bis 80, Blau über 80 km/h) und warnt damit früher. Die Werte von MeteoSchweiz gelten für die Bevölkerung allgemein, nicht für ein Zeltlager. Konzept und System müssen vor dem Lager übereinstimmen.
- **Es zählen immer die Böen.** MeteoSchweiz stuft nach Windspitzen ein. Ein Wert, der eine Grenze genau erreicht, zählt zur höheren Stufe.
- **Die Messung bestimmt die Stufe, nie die Prognose.** Diese liegt im Tal manchmal weit daneben: Am 31.12.2026 waren für 14 bis 15 Uhr Böen von 23 km/h vorhergesagt, gemessen wurden 50. Darum zeigt die Seite dazu den oberen Wert (90-%-Quantil).
- **Kein frischer Wert, keine Stufe:** Nach 30 Minuten ohne Messwert ist die Stufe unbekannt, nicht Grün.
- **Grenze:** MeteoSchweiz misst alle 10 Minuten und liefert einige Minuten später. Eine Gewitterböe kann eintreffen, bevor sie angezeigt wird. Die Anzeige ersetzt die offiziellen Unwetterwarnungen nicht und löst keinen Alarmton aus.
- **Messstation:** Die Administration wählt sie unter «Wind» aus allen Stationen, die Mittelwind, Böen und Richtung laufend messen (Ende 2026: 151). `scripts/wind.mjs` führt die Liste täglich aus drei Dateien von MeteoSchweiz nach: Stationen, Verzeichnis der Messgrössen und Punkte der Lokalprognose. Eine neue Station liefert nach wenigen Sekunden Werte. Messwerte sind je Station gespeichert, Rapport und Statistik zeigen nur die gewählte.
- **Abruf:** `scripts/wind.mjs` läuft neben dem Server und speichert nach `einsatz.wind` und `einsatz.windstand`. Die Prognosedateien umfassen die ganze Schweiz (gut 30 MB pro Grösse), gelesen wird nur bis zum Block der Station, rund 20 MB pro Stunde insgesamt.
- **Löschen:** Messwerte sind keine Personendaten und bleiben auch bei «Sämtliche Daten löschen». Grenzwerte und Messstation gehen dabei auf die Startwerte zurück.
- Die Daten stehen unter CC BY, MeteoSchweiz ist auf der Seite als Quelle genannt.

## Einstellungen übertragen
Einstellungen stehen in der Datenbank und gehen mit einem Update nicht mit. Die Seite «Einstellungen übertragen» exportiert sie als JSON und liest sie anderswo ein (`lib/einstellungen.js`).
- **Nicht enthalten:** Einsätze, Patienten, Personenliste, Testdaten, Rollen, Cevi.DB, Telefone und die Lagerapotheke (sie gehört dem Notfallzentrum, die Administration hat kein Recht darauf). So enthält die Datei keine Personendaten und keine Schlüssel.
- **Zuordnung über Namen:** Nummern der Datenbank stehen nicht in der Datei. Status erkennt das System zuerst an ihrer Nummer, Standardfelder an ihrem Schlüssel.
- **Vorschau:** Der Server führt das Einlesen aus und macht es rückgängig, sie zeigt darum genau, was geschieht. Ändert sich bis zur Bestätigung etwas, verlangt er eine neue Vorschau.
- **Alles oder nichts:** Ein ungültiger Wert verwirft das ganze Einlesen. Gelöscht wird nur auf Wunsch, und nie etwas, das gerade gebraucht wird.
- **Neue Einstellungen** müssen in `lib/einstellungen.js` ergänzt werden. Ein Test vergleicht die Spalten mit der Datenbank und meldet, was fehlt.

## Rollen aus der Cevi.DB
Wie in conveniat-webpage (`CEVIDB_GROUP_*`) hängt ein Recht an einer Gruppen-ID. Zusätzlich lässt sich eine Zuordnung auf eine Rolle in der Gruppe einschränken.
Login per OAuth (mit PKCE) gegen `/oauth/authorize` und `/oauth/token`, danach liefert `/oauth/profile` unter `roles` je `group_id`, `group_name`, `role_name` und `role_class` (Header `X-Scope: with_roles`).
`group_id` und `role_name` werden mit `einsatz.rollenzuordnung` verglichen; die Gruppen in `CEVIDB_GROUP_ADMIN` erhalten immer die Administration, damit sich eine neue Instanz einrichten lässt. Wer mehrere Rollen hat, wählt beim Anmelden eine und kann später wechseln.

**Bereiche der Administration:** Eine Zuordnung zur Administration nennt, welche Bereiche sie umfasst: Einsatzmittel, Einsatzführung, Notfallzentrum oder System. Mehrere Zuordnungen einer Person zählen zusammen.
- «System» ist Vollzugriff und schliesst die anderen ein. Dort werden Rollen vergeben, wer das darf, könnte sich den Rest ohnehin selbst geben. Auch Telefone, Testdaten, Logos, Zeitraum und das Löschen gehören dazu.
- Der Server prüft jede Aktion und liefert nur die Daten der eigenen Bereiche. Die Zuordnung der Aktionen steht in `lib/admin.js` (`BEREICH`), was dort fehlt, verlangt Vollzugriff. In der Datenbank teilen sich alle Bereiche den Benutzer `els_admin`.
- Die Bereiche stehen in der Anmeldung und gelten bis zum Abmelden, höchstens 12 Stunden. Die Gruppen in `CEVIDB_GROUP_ADMIN` haben immer Vollzugriff.

**Instanz der Cevi.DB:** In der Administration einstellbar (`einsatz.cevidb`), ohne Eintrag gelten die Werte des Servers. Login und Links richten sich danach.
- Jede Instanz hat eine eigene OAuth-Applikation, darum gehören Adresse, Client-ID und Client Secret zusammen. Vor dem Speichern fragt das System die Cevi.DB, ob sie die Zugangsdaten kennt. Ob dort auch die Redirect-URI stimmt, zeigt erst ein Login.
- Das Secret liegt in der Datenbank, nur `els_admin` kann es lesen. Es geht nie an den Browser und nie an eine andere Adresse. Sicherungen der Datenbank enthalten es.
- Gruppen-IDs gelten je Instanz. Beim Wechsel bleiben die Zuordnungen und müssen geprüft werden. `CEVIDB_GROUP_ADMIN` gilt nur für die Instanz des Servers, darum braucht eine andere zuerst eine Zuordnung mit «System».
- Wer angemeldet ist, bleibt es beim Wechsel, höchstens 12 Stunden. So lässt sich ein Fehler korrigieren.

Die OAuth-Applikation «Einsatzleitsystem conveniat27» steht auf der Testinstanz `cevi.puzzle.ch` (Redirect-URI `https://zentrale.conveniat27.ch/api/auth/callback/cevi-db`). Ohne Internet funktioniert dieser Login nicht, für den Server vor Ort braucht es eine Rückfallebene.

## Abläufe
1. Notruf kommt aus conveniat, die EZ eröffnet einen Einsatz oder ordnet ihn einem bestehenden zu.
2. Die EZ disponiert freie Einheiten und erfasst deren Funkmeldungen als Status oder Freitext.
3. Bei Bedarf meldet sie einen oder mehrere Patienten beim Notfallzentrum an, auf Wunsch mit einer Ersteinschätzung der Sanität als Freitext.
4. Bis zum Eintreffen zählen sie im Notfallzentrum als «Unterwegs». Aufgenommen wird über das Armband, danach warten sie im Wartezimmer, bis sie einen Raum erhalten.
5. Mit der Entlassung samt Entlassungsgrund schliesst der Fall und der Raum wird abgegeben. Kommt die Person wieder, zeigt das Armband ihre früheren Fälle zur Auswahl.

## Schnittstellen zu conveniat-webpage (dort noch zu bauen)
1. **Notrufe senden:** POST /api/v1/notrufe mit Token, nach dem Speichern des Alarms und nach Nachlieferung des Standorts, mit Wiederholung bei Ausfall.
   Die Standortgenauigkeit muss conveniat zusätzlich erfassen.
2. **Rückmeldung:** "übernommen" und "abgeschlossen" in den Alarm-Chat (Richtung ELS → conveniat, noch offen auf beiden Seiten).
3. **Personenliste:** Band-UID, Name, Ceviname, Geburtsdatum, Hof aus den Collections wristbands und bill-participants,
   regelmässig in die Tabelle medizin.person kopiert, inklusive Sperrungen. So funktioniert die Erkennung auch ohne Internet.

## Anleitungen
Das Info-Symbol in der Kopfzeile öffnet die Anleitung zur aktuellen Seite. `/anleitung` zeigt dasselbe in einem eigenen Fenster.
- Texte und Filme stehen zusammen in `lib/anleitungen.js`. Jeder Schritt hat einen Satz und die Handlung, die der Film dazu ausführt.
- Filme sind keine Aufnahmen. Sie bedienen die echte Oberfläche mit erfundenen Daten und folgen darum jeder Änderung am Aussehen. Statt des Servers antwortet `app/anleitung/beispiel.js` im Browser. Filme lesen und schreiben keine echten Daten.
- **Jede Änderung an Oberfläche oder Abläufen führt auch die Anleitung nach.** Danach müssen zwei Prüfungen durchlaufen:
  - `/anleitung/pruefung` spielt alle Filme ohne Wartezeit durch und nennt Schritte, deren Knopf oder Feld es nicht mehr gibt.
  - `npm run test:anleitungen` vergleicht den Beispiel-Server mit dem echten und verlangt für jede Seite der Administration ein Thema.
- Ändern sich die Startwerte in `db/`, auch `app/anleitung/stammdaten.json` anpassen.

## Karte
Eigenes Fenster (/karte, nur EZ), Auswahl wird mit dem Hauptfenster abgeglichen. Übernommen aus conveniat-webpage: Kartenstil (MIT), MapLibre, swisstopo-Kacheln und Datenformat der Lagerobjekte.
Die React-Komponenten sind nicht übernommen, sie hängen an tRPC, Tailwind und der App.
- **Lagerplan:** kommt als WMTS von conveniat-webpage (`https://conveniat27.ch/api/map/wmts`, Ebene `ch.conveniat27.lagerplatz`). Den Browser der Einsatzzentrale verbindet das direkt mit conveniat27.ch, Einsatzdaten gehen nicht mit. Die Beschreibung des Dienstes wird alle 5 Minuten neu gelesen, geänderte Pläne erscheinen von selbst.
- **Umrechnung:** Der Dienst liefert nur LV95 (EPSG:2056), MapLibre zeichnet nur Web Mercator. `lib/wmts.js` rechnet mit proj4 um, `app/karte/lagerplan.js` setzt die Kacheln zusammen. Böte der Dienst zusätzlich EPSG:3857 an, entfiele beides.
- **Ausfall:** Fehlt der Dienst beim Öffnen, steht ein Hinweis in der Kopfzeile und die Karte zeigt die eigene Kopie der Lagerobjekte, falls eine da ist: Export der Collection camp-map-annotations, dann `node scripts/lagerobjekte.mjs export.json` und neu bauen.
- Ohne Internet fehlt der Kartenhintergrund: Für den Server vor Ort müssen Kacheln, Schriften und Lagerplan lokal liegen (noch nicht gebaut).
- Einheiten haben keine eigene Position, sie erscheinen beim Einsatz.

## Armband
Die Bänder sind NTAG213 (13,56 MHz), gelesen wird die UID mit 14 Hex-Zeichen. Am PC passen USB-Leser, die wie eine Tastatur arbeiten, unter Linux ohne Treiber.
Einstellung des Lesers: UID hexadezimal, 7 Byte, nicht umgekehrt. Trennzeichen und Enter am Schluss sind erlaubt, aber nicht nötig: Eine vollständige Nummer schickt `app/armband.js` selbst ab. Liefert der Leser etwas anderes, steht der Grund beim Feld.
Der Cursor muss im Armbandfeld stehen.
Die UID allein beweist nicht, dass das Band echt ist: Name und Geburtsdatum mit der Person abgleichen.
Eine Signaturprüfung wie in der App braucht einen PC/SC-Leser und eine zusätzliche Komponente.

## Betrieb ohne Internet
Läuft das System nur im vDC, kann die EZ ohne Internet nicht damit arbeiten.
Empfehlung: während des Lagers läuft die führende Instanz auf einem Server vor Ort (Docker Compose), per VPN mit dem vDC verbunden.
Eine einzige führende Datenbank vermeidet Abgleichkonflikte. Ohne Internet kommen keine App-Notrufe an; conveniat muss sie nachliefern.
Login und Karten müssen dann ebenfalls lokal funktionieren. Papierformulare bleiben als Rückfallebene.

## Vor dem Einsatz mit echten Daten
- OAuth-Applikation auf `db.cevi.ch` anlegen, dann in der Administration umstellen
- Datenschutz klären (Gesundheitsdaten sind besonders schützenswert): Verantwortliche Stelle, Aufbewahrung, Löschung, Einwilligung
- Regeln für Fotos: wer fotografiert, Einwilligung (bei Minderjährigen der Erziehungsberechtigten), nur Dienstgeräte ohne Cloud-Sicherung, Löschfrist
- Verschlüsselung der Datenträger und Backups, Wiederherstellung üben
- Protokoll über Aktenzugriffe auswertbar machen

## Noch nicht enthalten
Offline-Karte, PDF-Export einzelner Einsätze, Zusammenarbeit mit externen Rettungsdiensten.

## Bezug zu THOT
Begriffe und Abläufe sind an THOT angelehnt, der Code ist neu geschrieben. THOT steht unter GPLv3; übernommener Code würde diese Lizenz mitbringen.
