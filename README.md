# conveniat27 Einsatzleitsystem (Prototyp)

Code Repository for Emergency Dispatching for the Swiss National YMCA/YWCA Camp conveniat27.

Nur mit erfundenen Testdaten verwenden.

## Starten
    docker compose up --build
Dann http://localhost:3000 öffnen, Name eingeben, Rolle wählen.

Die Daten bleiben nach `docker compose down` erhalten, `docker compose down -v` löscht sie.

Änderungen an der Datenbank kommen als neue Datei nach `db/migrationen`. Der Dienst `migration` wendet sie beim Start genau einmal an; `db/schema.sql` bleibt unverändert.

## Administration
Die Rolle «Administration» verwaltet Einheiten, Einheitstypen samt Icon, Status, die Felder der Einsatzmaske, das Logo und die Zuordnung der Rollen zu Cevi.DB-Gruppen.
Neue Seiten kommen in `MENUE` in `app/admin.js`.

Die Icons stammen von [Lucide](https://lucide.dev/icons/) und werden beim Bauen nach `public/lucide` kopiert, ein neues Icon braucht also kein Internet.

## Tastatur in der Einsatzzentrale
`N` (oder `Alt+N` aus einem Eingabefeld) öffnet einen neuen Einsatz, `Ctrl+Enter` erstellt ihn, `Esc` bricht ab.

## Testnotruf senden
    curl -X POST http://localhost:3000/api/v1/notrufe \
      -H 'authorization: Bearer dev-token' -H 'content-type: application/json' \
      -d '{"externalId":"t1","fallnummer":"TEST-1","name":"Testperson","lat":47.1,"lng":8.1,"genauigkeit":15}'

## Test-Armbänder
`04A1B2C3D4E5F6`, `04112233445566`

## Tests
`test/e2e.mjs` läuft gegen einen gestarteten Server mit frischer Datenbank und direktem Zugriff auf PostgreSQL (localhost:5432).

Konzept und offene Punkte: [docs/KONZEPT.md](docs/KONZEPT.md)
