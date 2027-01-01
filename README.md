# conveniat27 - Einsatzleitsystem

[![Zur Einsatzzentrale](https://img.shields.io/badge/Einsatzleitsystem-zentrale.conveniat27.ch-blue)](https://zentrale.conveniat27.ch)

Dieses Repository enthält den Quellcode des Einsatzleitsystems (ELS) für das conveniat27, das nationale Lager des Cevi
Schweiz. Die Einsatzzentrale nimmt damit Notrufe entgegen und disponiert Einheiten, das Notfallzentrum führt die Akten
seiner Patientinnen und Patienten.

> [!WARNING]
> Das System ist ein Prototyp. Nur mit erfundenen Testdaten verwenden. Was vor dem Einsatz mit echten Daten zu klären
> ist, steht im [Konzept](docs/KONZEPT.md#vor-dem-einsatz-mit-echten-daten).

## Inhaltsverzeichnis

- [Technologien](#technologien)
- [Voraussetzungen](#voraussetzungen)
- [Erste Schritte](#erste-schritte)
- [Projektstruktur](#projektstruktur)
- [Wichtige Konzepte](#wichtige-konzepte)
- [Bedienung](#bedienung)
- [Schnittstellen](#schnittstellen)
- [Tests](#tests)
- [Umgebungsvariablen](#umgebungsvariablen)
- [Build und Deployment](#build-und-deployment)
- [Git-Workflow](#git-workflow)
- [Datenbank](#datenbank)
- [Lizenz](#lizenz)

## Technologien

- **Framework:** [Next.js](https://nextjs.org/) (App Router)
- **Sprache:** JavaScript (ES-Module)
- **Oberfläche:** [React](https://react.dev/), eigenes CSS in `app/globals.css`
- **Icons:** [Lucide](https://lucide.dev/), beim Bauen nach `public/lucide` kopiert
- **Karte:** [MapLibre GL JS](https://maplibre.org/), [Proj4js](http://proj4js.org/) für die Schweizer Koordinaten
- **Datenbank:** [PostgreSQL](https://www.postgresql.org/) 17, angesprochen mit [node-postgres](https://node-postgres.com/)
- **Anmeldung:** OAuth über die Cevi.DB ([hitobito](https://github.com/hitobito/hitobito))
- **Arzneimittel:** Offene Daten von [Swissmedic](https://opendata.swiss/de/dataset/daten-von-human-und-tierarzneimitteln)
- **Wind:** Offene Daten von [MeteoSchweiz](https://opendatadocs.meteoswiss.ch/)
- **Umgebung:** [Docker](https://www.docker.com/)

## Voraussetzungen

- [Git](https://git-scm.com/)
- [Docker](https://www.docker.com/) mit Docker Compose

Node.js braucht es auf dem eigenen Rechner nicht, gebaut wird im Container.

## Erste Schritte

### Lokal starten

1. Repository klonen
2. Im Ordner des Projekts starten:
   ```bash
   docker compose up --build
   ```
3. `http://localhost:3000` öffnen, einen Namen eingeben und eine Rolle wählen

Die Datenbank enthält beim ersten Start erfundene Testdaten. Passwörter und Token in `docker-compose.yml` gelten nur lokal.

### Befehle

- **Starten, auch nach Änderungen am Code:** `docker compose up --build`
- **Stoppen:** `docker compose down`, die Daten bleiben erhalten
- **Datenbank zurücksetzen:** Löscht alle lokalen Daten. Der nächste Start legt sie mit den Testdaten neu an.
  ```bash
  docker compose down --volumes
  ```
- **Arzneimittelverzeichnis sofort prüfen:** `docker compose exec web node scripts/arzneimittel.mjs --einmal`
- **Windwerte sofort holen:** `docker compose exec web node scripts/wind.mjs --einmal`

### Etwas ausprobieren

- **Testnotruf senden** (Bash):
  ```bash
  curl -X POST http://localhost:3000/api/v1/notrufe \
    -H 'authorization: Bearer dev-token' -H 'content-type: application/json' \
    -d '{"externalId":"t1","fallnummer":"TEST-1","name":"Testperson","lat":47.1,"lng":8.1,"genauigkeit":15}'
  ```
- **Test-Armbänder:** `04A1B2C3D4E5F6` und `04112233445566`
- **Android-Gerät am USB-Kabel:** `adb reverse tcp:3000 tcp:3000` ausführen, danach auf dem Telefon
  `http://localhost:3000/foto` öffnen

## Projektstruktur

```plaintext
app/                  # Oberfläche und API (Next.js App Router)
|
+-- api/[...path]/    # Alle Routen der API
+-- (module)/         # Adressen der Module, alle zeigen modul.js
+-- karte/            # Karte der Einsatzzentrale mit Lagerplan
+-- wind/             # Wind mit Gefahrenstufe, Verlauf und Prognose
+-- wallboard/        # Anzeige für einen Bildschirm an der Wand
+-- rapport/          # Tagesrapport und Gesamtstatistik
+-- foto/             # Fotos mit dem Smartphone erfassen
+-- uebergabe/        # Übergabeprotokoll zum Ausdrucken
+-- anleitung/        # Anleitungen, Filme und deren Prüfung
+-- modul.js          # Wählt nach Adresse und Rolle das Modul
+-- ez.js             # Einsatzzentrale und Leitung
+-- nfz.js            # Notfallzentrum
+-- admin.js          # Administration

lib/                  # Fachlogik, Datenzugriff und Anmeldung, teils vom Browser mitbenutzt

db/
|
+-- schema.sql        # Ausgangslage der Datenbank, bleibt unverändert
+-- migrationen/      # Alle späteren Änderungen
+-- testdaten.sql     # Erfundene Einheiten und Armbänder

scripts/              # Start des Containers, Arzneimittel, Wind, Icons, Lagerobjekte
test/                 # Automatische Tests
docs/                 # Konzept
public/               # Logos, Kartenstil
```

## Wichtige Konzepte

Entscheide, Begründungen und offene Punkte stehen im [Konzept](docs/KONZEPT.md). Das Wichtigste daraus:

### Rollen und Datenschutz

| Rolle | Sieht und bearbeitet |
|---|---|
| Einsatzzentrale | Notrufe, Einsätze, Einheiten, Journal und Karte, aber keine Patientenakten |
| Leitung | Dasselbe wie die Einsatzzentrale, nur lesend |
| Notfallzentrum | Patienten, Räume, Behandlung und Lagerapotheke, aber keine Einsätze |
| Administration | Einstellungen und Stammdaten, aber weder Einsätze noch Patientenakten |

Die Trennung gilt in der API und zusätzlich in der Datenbank: Jede Rolle hat einen eigenen Datenbankbenutzer
(`lib/db.js`), die Daten liegen in den Schemas `core`, `einsatz` und `medizin`. Journal und Behandlungsprotokoll sind nur
anfügbar, eine Korrektur ergibt einen neuen Eintrag.

### Anmeldung

«Mit Cevi.DB anmelden» führt zur Cevi.DB und zurück. Die Rolle ergibt sich aus den Gruppen der Person: aus den Zuordnungen
unter «Rollen» in der Administration, und für die Gruppen in `CEVIDB_GROUP_ADMIN` immer die ganze Administration. Wer mehrere
Rollen hat, wählt eine und kann später wechseln; wer keine hat, kommt nicht hinein.

Welche Cevi.DB gilt (Testinstanz oder `db.cevi.ch`), steht unter «Rollen und Cevi.DB». Jede Instanz braucht eine eigene
OAuth-Applikation. Sperrt ein falscher Eintrag alle aus, gelten nach `DELETE FROM einsatz.cevidb` wieder die Werte des Servers.

Die Administration lässt sich pro Gruppe auf Bereiche beschränken: Einsatzmittel, Einsatzführung und Notfallzentrum. «System»
ist Vollzugriff, denn dort werden die Rollen vergeben.

Der Entwicklungs-Login mit frei wählbarem Namen und Rolle gilt ausserhalb von `NODE_ENV=production` oder mit
`ALLOW_DEV_LOGIN=1`. **Auf einem erreichbaren Server darf er nie eingeschaltet sein.**

### Arzneimittelverzeichnis

Der Container lädt die zugelassenen Arzneimittel der Schweiz selbst bei Swissmedic und prüft alle 12 Stunden, ob es neue
Daten gibt. Das läuft als eigener Prozess neben dem Webserver (`scripts/start.sh`). Gesucht wird nur in dieser lokalen
Kopie. Ohne Internet gilt der letzte Stand; wurde noch nie geladen, beschränkt sich die Suche auf die Lagerapotheke.

### Wind

Ein weiterer Prozess (`scripts/wind.mjs`) holt die Messwerte der gewählten Station alle zwei Minuten und die Prognose einmal
pro Stunde bei MeteoSchweiz. Der Browser fragt nur das eigene System. Die Böen des letzten Messwerts bestimmen die
Gefahrenstufe, die Grenzwerte stehen in der Administration. Ist der letzte Wert älter als 30 Minuten, gilt keine Stufe.

### Anleitungen

Die Filme in den Anleitungen sind keine Aufnahmen: Sie bedienen die echte Oberfläche mit erfundenen Daten. Text und
Handlung stehen zusammen in `lib/anleitungen.js`. **Jede Änderung an Oberfläche oder Abläufen führt auch die Anleitung
nach.** Danach `/anleitung/pruefung` öffnen: Die Seite spielt alle Filme durch und meldet, was nicht mehr stimmt.

## Bedienung

### Adressen

Jede Seite lässt sich als Lesezeichen speichern. Ohne Anmeldung erscheint zuerst die Anmeldung, danach die Seite. `/` führt
zur ersten Seite der eigenen Rolle.

| Adresse | Seite | Rolle |
|---|---|---|
| `/einsatzzentrale`, `/einsatzzentrale/12` | Dispatch, einzelner Einsatz | Einsatzzentrale, Leitung |
| `/karte`, `/wind`, `/wallboard`, `/rapport`, `/rapport/gesamt` | Lagekarte, Wind, Wallboard, Tagesrapport, Gesamtstatistik | Einsatzzentrale, Leitung |
| `/notfallzentrum` | Aufnahme und Räume | Notfallzentrum |
| `/behandlung`, `/behandlung/12` | Behandlung, einzelner Fall | Notfallzentrum |
| `/lagerapotheke` | Lagerapotheke | Notfallzentrum |
| `/uebergabe/12`, `/foto` | Übergabeprotokoll, Fotos mit dem Smartphone | Notfallzentrum |
| `/admin`, `/admin/raeume` | Administration, einzelne Seite | Administration |
| `/anleitung` | Anleitungen | alle, auch ohne Anmeldung |

Das Info-Symbol oben rechts öffnet die Anleitung zur aktuellen Seite. Daneben stehen der Wechsel zwischen heller und
dunkler Ansicht und, für Einsatzzentrale und Leitung, Wallboard und Tagesrapport.

### Einsatzzentrale

| Taste | Wirkung |
|---|---|
| `N`, aus einem Eingabefeld `Alt+N` | Neuer Einsatz |
| `Ctrl+Enter` | Einsatz erstellen |
| `Esc` | Abbrechen |

### Notfallzentrum

- Zuerst legt die Administration unter «Notfallzentrum» die Räume an. Danach lassen sich Patienten aus dem Wartezimmer
  einem Raum zuordnen.
- Der Empfang arbeitet auf «Aufnahme und Räume», die Behandlung auf der Seite daneben. Die Lagerapotheke führt das
  Notfallzentrum selbst.
- Fotos lassen sich im Fall oder mit dem Smartphone unter `/foto` erfassen. Das Telefon muss den Server erreichen. Um das
  Armband damit zu lesen, braucht es Chrome auf Android und HTTPS.
- «Übergabeprotokoll …» druckt im Fall alle Angaben für den Rettungsdienst auf A4.

### Administration

- Verwaltet Einheiten, Status, Einsatzmaske, Listen, das Notfallzentrum, Logos und die Rollen.
- «Testdaten» füllt ein leeres System mit zwei erfundenen Lagerwochen, um es zu zeigen. Mit dem Beginn der Veranstaltung
  löschen sie sich selbst und sind danach gesperrt.
- «Daten löschen» entfernt nach einer Übung alle Einsatz- und Patientendaten oder sämtliche Daten.
- Neue Seiten kommen im Code in `MENUE` in `app/admin.js`, die Adresse ergibt sich daraus.

## Schnittstellen

| Route | Zweck |
|---|---|
| `POST /api/v1/notrufe` | Nimmt Notrufe entgegen, mit `NOTRUF_API_TOKEN` als Bearer-Token |
| `GET /api/v1/anrufe/<Ereignis>` | Meldungen der Tischtelefone, siehe [Snom-Telefone anbinden](docs/SNOM.md) |
| `GET /api/status` | Prüft die Verbindung zur Datenbank, dient als Healthcheck |

Die Anbindung an [conveniat-webpage](https://github.com/cevi/conveniat-webpage) ist im
[Konzept](docs/KONZEPT.md#schnittstellen-zu-conveniat-webpage-dort-noch-zu-bauen) beschrieben.

## Tests

Die Tests brauchen einen laufenden Server mit frischer Datenbank und ausgeschaltetem Abgleich von Arzneimitteln und Wind. Diese
Befehle starten dafür eine eigene Umgebung neben der lokalen Instanz:

```bash
# Image mit den Quelldateien und eigene Testumgebung
docker build --target build -t els-test .
docker compose -p els-test build web
docker compose -p els-test run -d --name els-test-server -e ARZNEIMITTEL_ABGLEICH=0 -e WIND_ABGLEICH=0 web

# Funktionstests, sobald «docker ps» den Server als «healthy» zeigt
docker run --rm --network container:els-test-db-1 -e BASE_URL=http://els-test-server:3000 els-test npm test

# Aufräumen
docker rm -f els-test-server
docker compose -p els-test down --volumes
```

`npm run test:anleitungen` prüft die Anleitungen auf dieselbe Weise. Auch dieser Lauf braucht eine frische Datenbank, also
dazwischen aufräumen und die Umgebung neu starten.

`npm run test:testdaten` prüft ohne Server und Datenbank, ob die erfundenen Lagerwochen zu jeder Tageszeit stimmig sind.

## Umgebungsvariablen

Lokal stehen alle nötigen Werte in `docker-compose.yml`. Auf dem Server:

| Variable | Zweck |
|---|---|
| `DATABASE_URL_EZ`, `DATABASE_URL_LEITUNG`, `DATABASE_URL_NFZ`, `DATABASE_URL_ADMIN` | Je ein Datenbankbenutzer pro Bereich |
| `MIGRATION_DATABASE_URL` | Eigentümer der Datenbank, nur für den Start |
| `SESSION_SECRET` | Signiert die Sitzungs-Cookies |
| `NOTRUF_API_TOKEN` | Token für `POST /api/v1/notrufe` |
| `HITOBITO_BASE_URL`, `CEVI_DB_CLIENT_ID`, `CEVI_DB_CLIENT_SECRET` | Cevi.DB und ihre OAuth-Applikation. Unter «Rollen und Cevi.DB» lässt sich eine andere eintragen, sie geht vor |
| `APP_URL` | Eigene Adresse, daraus folgt die Redirect-URI `<APP_URL>/api/auth/callback/cevi-db` |
| `CEVIDB_GROUP_ADMIN` | Cevi.DB-Gruppen (mit Komma getrennt), die immer die Administration erhalten. Gilt nur für die Cevi.DB aus `HITOBITO_BASE_URL` |
| `TESTDATEN` | `1` lädt bei einer leeren Datenbank die erfundenen Testdaten |
| `ARZNEIMITTEL_ABGLEICH` | `0` schaltet das Laden des Arzneimittelverzeichnisses aus, sonst weglassen |
| `WIND_ABGLEICH` | `0` schaltet das Laden der Windwerte aus, sonst weglassen |

**Zugangsdaten gehören nie ins Repository.** Eine Datei `.env` ist von Git ausgeschlossen.

## Build und Deployment

Das Image für den Server lässt sich auch lokal bauen:

```bash
docker build -t einsatzleitsystem .
```

Jeder Push auf `main` löst den Build in `.github/workflows/build.yml` aus. Er veröffentlicht
`registry.cevi.tools/cevi/einsatzleitsystem:latest`. Auf dem Cevi.Tools-Cluster läuft das Image als Stack
`einsatzleitsystem` (`docker-swarm/stacks/einsatzleitsystem` in cevi-tools-infrastructure). Shepherd erkennt ein neues Image
innert einer Minute und rollt es aus. **Was in `main` landet, geht also live.**

Beim Start (`scripts/start.sh`) legt der Container mit `MIGRATION_DATABASE_URL` eine leere Datenbank an, wendet offene
Migrationen an und setzt die Passwörter der vier Datenbankbenutzer auf die aus `DATABASE_URL_*`.

Der Container braucht ausgehend HTTPS zur Cevi.DB, zu `ogd.swissmedic.cloud` und zu `data.geo.admin.ch`.

## Git-Workflow

1. **Branch:** Für jede Änderung einen Branch von `main` erstellen, mit sprechendem Namen wie `feature/notruf-webhook` oder
   `fix/arzneimittel-image`.
2. **Prüfen:** Anleitungen nachführen, [Tests](#tests) und `/anleitung/pruefung` durchlaufen lassen.
3. **Pull Request:** Gegen `main` eröffnen, die Änderung beschreiben und um ein Review bitten.
4. **Merge:** Löst das Deployment aus. Danach den Branch löschen.

## Datenbank

### Migrationen

Änderungen kommen als neue Datei nach `db/migrationen`, mit der nächsten freien Nummer. Jede Datei wird genau einmal
angewendet, in der Reihenfolge der Namen: lokal vom Dienst `migration`, auf dem Server beim Start des Containers. Die Tabelle
`core.migration` hält fest, was schon angewendet ist.

- `db/schema.sql` und bereits angewendete Migrationen nicht mehr ändern.
- Neue Tabellen und Startwerte auch in der Funktion `einsatz.daten_loeschen` nachführen. Der Test vergleicht das Ergebnis
  mit einer frischen Installation.
- Ändern sich Startwerte, auch `app/anleitung/stammdaten.json` anpassen.

### SQL-Konsole

```bash
docker compose exec db psql -U postgres -d els
```

### Lokale Daten sichern

```bash
docker compose exec db pg_dump -U postgres -d els -f /tmp/els.sql
docker compose cp db:/tmp/els.sql els-sicherung.sql
```

Sicherungen enthalten auch Patientendaten: nicht ins Repository legen.

## Lizenz

Dieses Projekt steht unter der [MIT-Lizenz](LICENSE).
