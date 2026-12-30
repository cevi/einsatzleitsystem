# conveniat27 Einsatzleitsystem (Prototyp)

Code Repository for Emergency Dispatching for the Swiss National YMCA/YWCA Camp conveniat27.

Nur mit erfundenen Testdaten verwenden.

## Starten
    docker compose up --build
Dann http://localhost:3000 öffnen, Name eingeben, Rolle wählen.

Die Daten bleiben nach `docker compose down` erhalten, `docker compose down -v` löscht sie.

Änderungen an der Datenbank kommen als neue Datei nach `db/migrationen`. Der Dienst `migration` wendet sie beim Start genau einmal an; `db/schema.sql` bleibt unverändert.

## Administration
Die Rolle «Administration» verwaltet Einheiten, Einheitstypen samt Icon, Status, die Felder der Einsatzmaske, Stichwörter, Arten des Notfalls, Abschlussarten, Räume, Auslastung, Sichtungsstufen, Vitalwerte und Entlassungsgründe des Notfallzentrums, die Logos und die Zuordnung der Rollen zu Cevi.DB-Gruppen.
Unter «Daten löschen» lassen sich nach einer Übung alle Einsatz- und Patientendaten oder sämtliche Daten entfernen.
Neue Seiten kommen in `MENUE` in `app/admin.js`.

Die Icons stammen von [Lucide](https://lucide.dev/icons/) und werden beim Bauen nach `public/lucide` kopiert, ein neues Icon braucht also kein Internet.

## Notfallzentrum
Zuerst als Administration unter «Notfallzentrum» die Räume anlegen. Danach lassen sich Patienten aus dem Wartezimmer einem Raum zuordnen.
Der Empfang arbeitet auf «Aufnahme und Räume», die Behandlung auf der Seite daneben.

Die Lagerapotheke führt das Notfallzentrum selbst auf der gleichnamigen Seite. Bei der Abgabe steht sie zuoberst, darunter alle zugelassenen Arzneimittel der Schweiz.
Dieses Verzeichnis holt der Dienst `arzneimittel` von selbst bei Swissmedic (offene Daten, monatlich neu, Prüfung alle 12 Stunden). Er braucht dafür Internet zu `ogd.swissmedic.cloud`; ohne Verbindung gilt der letzte Stand. Von Hand: `docker compose run --rm arzneimittel node scripts/arzneimittel.mjs --einmal`

Fotos lassen sich im Fall oder mit dem Smartphone unter `/foto` erfassen. Das Telefon muss den Server erreichen, `localhost` auf dem PC genügt dafür nicht. Zum Lesen des Armbands braucht es Chrome auf Android und HTTPS.
Zum Ausprobieren mit einem Android-Gerät am USB-Kabel: `adb reverse tcp:3000 tcp:3000`, danach auf dem Telefon `http://localhost:3000/foto` öffnen.

## Leitung
Die Rolle «Leitung (nur lesen)» sieht Lage, Journal und Karte wie die Einsatzzentrale, kann aber nichts ändern.

## Wallboard und Tagesrapport
Einsatzzentrale und Leitung öffnen beides oben rechts. Das Wallboard ist für einen Bildschirm an der Wand gedacht und aktualisiert sich selbst; die Anmeldung läuft nach 12 Stunden ab.
Der Tagesrapport lässt sich für jeden Tag aufrufen und über «Drucken / PDF» weitergeben.

## Helle und dunkle Ansicht
Der Knopf mit Mond oder Sonne oben rechts wechselt die Ansicht. Die Wahl gilt pro Browser; ohne Wahl gilt die Einstellung des Geräts. Für jede Ansicht gibt es im Admin-Bereich ein eigenes Logo.

## Tastatur in der Einsatzzentrale
`N` (oder `Alt+N` aus einem Eingabefeld) öffnet einen neuen Einsatz, `Ctrl+Enter` erstellt ihn, `Esc` bricht ab.

## Notrufe aus conveniat
conveniat-webpage sendet Alarme an `/api/v1/notrufe` und jede Minute ein Lebenszeichen an `/api/v1/verbindung`. Format, Wiederholung und Einbau beschreibt [docs/NOTRUF-WEBHOOK.md](docs/NOTRUF-WEBHOOK.md).
Das Token steht als `NOTRUF_API_TOKEN` in der Datei `.env` neben `docker-compose.yml`, ohne sie gilt `dev-token`. Ausserhalb der Entwicklung braucht es mindestens 32 Zeichen, sonst nimmt das System keine Notrufe an.

## Testnotruf senden
    curl -X POST http://localhost:3000/api/v1/notrufe \
      -H 'authorization: Bearer dev-token' -H 'content-type: application/json' \
      -d '{"externalId":"t1","fallnummer":"TEST-1","name":"Testperson","lat":47.1,"lng":8.1,"genauigkeit":15}'

## Test-Armbänder
`04A1B2C3D4E5F6`, `04112233445566`

## Anleitungen
Das Info-Symbol oben rechts öffnet die Anleitung zur aktuellen Seite, mit Filmen zu den wichtigsten Abläufen. Inhalt und Filme stehen in `lib/anleitungen.js`. Nach jeder Änderung an der Oberfläche `/anleitung/pruefung` öffnen: Die Seite spielt alle Filme durch und meldet, was nicht mehr stimmt.

## Tests
`test/e2e.mjs` läuft gegen einen gestarteten Server mit frischer Datenbank und direktem Zugriff auf PostgreSQL (localhost:5432).

`npm run test:anleitungen` prüft die Anleitungen und braucht ebenfalls eine frische Datenbank, also nicht direkt nach `npm test`.

Konzept und offene Punkte: [docs/KONZEPT.md](docs/KONZEPT.md)
