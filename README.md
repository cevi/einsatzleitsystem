# conveniat27 Einsatzleitsystem (Prototyp)

Code Repository for Emergency Dispatching for the Swiss National YMCA/YWCA Camp conveniat27.

Nur mit erfundenen Testdaten verwenden.

## Starten
    docker compose up --build
Dann http://localhost:3000 öffnen, Name eingeben, Rolle wählen.

Die Daten bleiben nach `docker compose down` erhalten, `docker compose down -v` löscht sie.

Änderungen an der Datenbank kommen als neue Datei nach `db/migrationen`. Der Dienst `migration` wendet sie beim Start genau einmal an; `db/schema.sql` bleibt unverändert.

## Server und Deployment
Jeder Push auf `main` baut über `.github/workflows/build.yml` das Image `registry.cevi.tools/cevi/einsatzleitsystem:latest`.
Auf dem Cevi.Tools-Cluster läuft es als Stack `einsatzleitsystem` (`docker-swarm/stacks/einsatzleitsystem` in cevi-tools-infrastructure) unter https://zentrale.conveniat27.ch. Shepherd sieht das neue Image innert einer Minute und rollt es aus.

Beim Start (`scripts/start.sh`) legt der Container mit `MIGRATION_DATABASE_URL` eine leere Datenbank an, wendet `db/migrationen` an und setzt die Passwörter der vier Datenbankbenutzer auf die aus `DATABASE_URL_*`. `TESTDATEN=1` lädt bei einer leeren Datenbank zusätzlich `db/testdaten.sql`.

Umgebungsvariablen auf dem Server:

| Variable | Zweck |
|---|---|
| `DATABASE_URL_EZ`, `_LEITUNG`, `_NFZ`, `_ADMIN` | Je ein Datenbankbenutzer pro Bereich |
| `MIGRATION_DATABASE_URL` | Eigentümer der Datenbank, nur für den Start |
| `SESSION_SECRET` | Signiert die Sitzungs-Cookies |
| `NOTRUF_API_TOKEN` | Token für `POST /api/v1/notrufe` |
| `HITOBITO_BASE_URL`, `CEVI_DB_CLIENT_ID`, `CEVI_DB_CLIENT_SECRET` | OAuth-Applikation in der Cevi.DB |
| `APP_URL` | Eigene Adresse, daraus folgt die Redirect-URI `<APP_URL>/api/auth/callback/cevi-db` |
| `CEVIDB_GROUP_ADMIN` | Cevi.DB-Gruppen (Komma), die immer die Administration erhalten |
| `ARZNEIMITTEL_ABGLEICH` | `0` schaltet das Laden des Arzneimittelverzeichnisses aus, sonst weglassen |

Das Arzneimittelverzeichnis lädt derselbe Container von selbst. Er braucht dafür ausgehend HTTPS zu `ogd.swissmedic.cloud`. Ohne Verzeichnis bleibt die Suche nach Medikamenten auf die Lagerapotheke beschränkt.

`GET /api/status` prüft die Verbindung zur Datenbank und dient als Healthcheck.

## Anmeldung über die Cevi.DB
«Mit Cevi.DB anmelden» führt zur Cevi.DB und zurück. Die Rolle im ELS ergibt sich aus den Gruppen der Person: aus den Zuordnungen unter «Rollen» im Admin-Bereich, und für die Gruppen in `CEVIDB_GROUP_ADMIN` immer die Administration. Wer mehrere Rollen hat, wählt eine; wer keine hat, kommt nicht hinein.
Der Entwicklungs-Login (Name und Rolle frei wählbar) gilt ausserhalb von `NODE_ENV=production` oder mit `ALLOW_DEV_LOGIN=1` und darf auf einem erreichbaren Server nie an sein.

## Administration
Die Rolle «Administration» verwaltet Einheiten, Einheitstypen samt Icon, Status, die Felder der Einsatzmaske, Stichwörter, Arten des Notfalls, Abschlussarten, Räume, Auslastung, Sichtungsstufen, Vitalwerte und Entlassungsgründe des Notfallzentrums, die Logos und die Zuordnung der Rollen zu Cevi.DB-Gruppen.
Unter «Daten löschen» lassen sich nach einer Übung alle Einsatz- und Patientendaten oder sämtliche Daten entfernen.
Neue Seiten kommen in `MENUE` in `app/admin.js`.

Die Icons stammen von [Lucide](https://lucide.dev/icons/) und werden beim Bauen nach `public/lucide` kopiert, ein neues Icon braucht also kein Internet.

## Notfallzentrum
Zuerst als Administration unter «Notfallzentrum» die Räume anlegen. Danach lassen sich Patienten aus dem Wartezimmer einem Raum zuordnen.
Der Empfang arbeitet auf «Aufnahme und Räume», die Behandlung auf der Seite daneben.

Die Lagerapotheke führt das Notfallzentrum selbst auf der gleichnamigen Seite. Bei der Abgabe steht sie zuoberst, darunter alle zugelassenen Arzneimittel der Schweiz.
Dieses Verzeichnis holt der Container `web` von selbst bei Swissmedic (offene Daten, monatlich neu, Prüfung alle 12 Stunden). Er braucht dafür Internet zu `ogd.swissmedic.cloud`; ohne Verbindung gilt der letzte Stand. Von Hand: `docker compose exec web node scripts/arzneimittel.mjs --einmal`

Für den Rettungsdienst druckt der Knopf «Übergabeprotokoll …» im Fall alle Angaben auf A4.

Dokumente lassen sich im Fall als PDF ablegen. Fotos lassen sich im Fall oder mit dem Smartphone unter `/foto` erfassen. Das Telefon muss den Server erreichen, `localhost` auf dem PC genügt dafür nicht. Zum Lesen des Armbands braucht es Chrome auf Android und HTTPS.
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

## Testnotruf senden
    curl -X POST http://localhost:3000/api/v1/notrufe \
      -H 'authorization: Bearer dev-token' -H 'content-type: application/json' \
      -d '{"externalId":"t1","fallnummer":"TEST-1","name":"Testperson","lat":47.1,"lng":8.1,"genauigkeit":15}'

## Test-Armbänder
`04A1B2C3D4E5F6`, `04112233445566`

## Anleitungen
Das Info-Symbol oben rechts öffnet die Anleitung zur aktuellen Seite, mit Filmen zu den wichtigsten Abläufen. Inhalt und Filme stehen in `lib/anleitungen.js`. Nach jeder Änderung an der Oberfläche `/anleitung/pruefung` öffnen: Die Seite spielt alle Filme durch und meldet, was nicht mehr stimmt.

## Tests
`test/e2e.mjs` läuft gegen einen gestarteten Server mit frischer Datenbank und direktem Zugriff auf PostgreSQL (localhost:5432). Der Server muss mit `ARZNEIMITTEL_ABGLEICH=0` laufen, sonst überschreibt das echte Verzeichnis die Testdaten; das gilt auch für die Prüfung der Anleitungen.

`npm run test:anleitungen` prüft die Anleitungen und braucht ebenfalls eine frische Datenbank, also nicht direkt nach `npm test`.

Konzept und offene Punkte: [docs/KONZEPT.md](docs/KONZEPT.md)
