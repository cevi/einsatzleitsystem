# Konzept Einsatzleitsystem conveniat27

## Rollen
| Recht | EZ | Notfallzentrum |
|---|---|---|
| Notrufe sehen, Einsätze führen, Einheiten disponieren | ja | nein |
| Einsatzjournal lesen und schreiben | ja | nein |
| Patient anmelden (nur Einsatznummer und Stichwort) | ja | sieht Anmeldung |
| Patienten und Behandlungsprotokolle | nein | ja |
| Personendaten zum Armband | nein | ja |

Durchgesetzt in der API und zusätzlich durch getrennte Datenbankbenutzer und Schemas. Journal und Protokoll sind nur anfügbar.
Wer den Server oder die Datenbank administriert, kann trotzdem alles lesen.

Noch zu entscheiden: Rollen Lagerleitung (nur lesen?), Administration (Einheiten und Benutzer), Einheiten im Feld.

## Abläufe
1. Notruf kommt aus conveniat, die EZ eröffnet einen Einsatz oder ordnet ihn einem bestehenden zu.
2. Die EZ disponiert freie Einheiten und erfasst deren Funkmeldungen als Status oder Freitext.
3. Bei Bedarf meldet sie einen oder mehrere Patienten beim Notfallzentrum an.
4. Das Notfallzentrum nimmt Angemeldete oder Personen zu Fuss auf, per Armband oder Name.

## Schnittstellen zu conveniat-webpage (dort noch zu bauen)
1. **Notrufe senden:** POST /api/v1/notrufe mit Token, nach dem Speichern des Alarms und nach Nachlieferung des Standorts, mit Wiederholung bei Ausfall.
   Die Standortgenauigkeit muss conveniat zusätzlich erfassen.
2. **Rückmeldung:** "übernommen" und "abgeschlossen" in den Alarm-Chat (Richtung ELS → conveniat, noch offen auf beiden Seiten).
3. **Personenliste:** Band-UID, Name, Ceviname, Geburtsdatum, Hof aus den Collections wristbands und bill-participants,
   regelmässig in die Tabelle medizin.person kopiert, inklusive Sperrungen. So funktioniert die Erkennung auch ohne Internet.

## Karte
Eigenes Fenster (/karte, nur EZ), Auswahl wird mit dem Hauptfenster abgeglichen. Übernommen aus conveniat-webpage: Kartenstil (MIT), MapLibre, swisstopo-Kacheln und Datenformat der Lagerobjekte.
Die React-Komponenten sind nicht übernommen, sie hängen an tRPC, Tailwind und der App.
- Lagerobjekte: Export der Collection camp-map-annotations, dann `node scripts/lagerobjekte.mjs export.json` und neu bauen.
- Ohne Internet fehlt der Kartenhintergrund: Für den Server vor Ort müssen Kacheln und Schriften lokal liegen (noch nicht gebaut).
- Einheiten haben keine eigene Position, sie erscheinen beim Einsatz.

## Armband
Der Prototyp nimmt die UID als Texteingabe an, passend für USB-Leser, die wie eine Tastatur arbeiten.
Die UID allein beweist nicht, dass das Band echt ist: Name und Geburtsdatum mit der Person abgleichen.
Eine Signaturprüfung wie in der App braucht einen PC/SC-Leser und eine zusätzliche Komponente.

## Betrieb ohne Internet
Läuft das System nur im vDC, kann die EZ ohne Internet nicht damit arbeiten.
Empfehlung: während des Lagers läuft die führende Instanz auf einem Server vor Ort (Docker Compose), per VPN mit dem vDC verbunden.
Eine einzige führende Datenbank vermeidet Abgleichkonflikte. Ohne Internet kommen keine App-Notrufe an; conveniat muss sie nachliefern.
Login und Karten müssen dann ebenfalls lokal funktionieren. Papierformulare bleiben als Rückfallebene.

## Vor dem Einsatz mit echten Daten
- Cevi.DB-Login statt Entwicklungs-Login, echte Passwörter und Tokens, TLS
- Datenschutz klären (Gesundheitsdaten sind besonders schützenswert): Verantwortliche Stelle, Aufbewahrung, Löschung, Einwilligung
- Verschlüsselung der Datenträger und Backups, Wiederherstellung üben
- Protokoll über Aktenzugriffe auswertbar machen

## Noch nicht enthalten
Offline-Karte, PDF-Export, Verwaltung der Einheiten, Benachrichtigung mit Ton, Zusammenarbeit mit externen Rettungsdiensten, strukturierte Vitalwerte.

## Bezug zu THOT
Begriffe und Abläufe sind an THOT angelehnt, der Code ist neu geschrieben. THOT steht unter GPLv3; übernommener Code würde diese Lizenz mitbringen.
