# Webhook: Notrufe von conveniat-webpage an das Einsatzleitsystem

Für die Entwicklung von [conveniat-webpage](https://github.com/cevi/conveniat-webpage). Die Empfangsseite im Einsatzleitsystem (ELS) ist gebaut, der Versand fehlt noch.

**Ziel:** Löst jemand in der App einen Alarm aus, erscheint er sofort in der Einsatzzentrale. Der Webhook kommt zum Anruf und zur Alarmierung in der App dazu. Beides läuft unverändert weiter.

## Das Wichtigste
1. Nach jedem Alarm den **ganzen bekannten Stand** an `POST /api/v1/notrufe` senden.
2. Kommt später der Standort oder eine Antwort dazu, **nochmals alles** mit derselben `externalId` senden.
3. Wiederholen, bis das ELS mit `200` antwortet. Mehrfaches Senden schadet nicht.
4. Jede Minute `POST /api/v1/verbindung` aufrufen, auch wenn nichts passiert.
5. Der Versand darf den Alarm in der App **nie verzögern oder scheitern lassen**.

## Zugang
| | |
|---|---|
| Adresse | `https://<ELS>/api/v1/…`, Hostname wird noch vereinbart |
| Anmeldung | `Authorization: Bearer <Token>` |
| Format | `Content-Type: application/json`, UTF-8 |

Das Token hat mindestens 32 Zeichen und wird auf einem sicheren Weg übergeben, nie über GitHub. conveniat-webpage muss das ELS über HTTPS erreichen. Steht das ELS auf einem Server im Lager, läuft die Verbindung über das VPN.

## Notruf senden
`POST /api/v1/notrufe`

```json
{
  "externalId": "3f0c2f0e-6f0b-4a53-9a55-0d8f1b0c7a11",
  "fallnummer": "2027-07-28-003",
  "ausgeloest": "2027-07-28T14:03:12.480Z",
  "name": "Beat Beispiel",
  "hof": "Cevi Musterdorf, Quartier 3",
  "telefon": "+41790000000",
  "lat": 46.5021,
  "lng": 8.2991,
  "genauigkeit": 12,
  "antworten": [
    { "frage": "Was ist passiert?", "antwort": "Unfall" }
  ]
}
```

| Feld | Typ | Bedeutung | Quelle in conveniat-webpage |
|---|---|---|---|
| `externalId` | Text, max. 100, **Pflicht** | Kennung des Alarms, bleibt immer gleich | `chat.uuid` |
| `fallnummer` | Text, max. 50 | Fallnummer für Rückfragen | `chat.caseNumber` |
| `ausgeloest` | ISO 8601 mit Zeitzone | Zeitpunkt des Alarms, **nicht** des Versands | `chat.createdAt` |
| `name` | Text, max. 200 | Wer alarmiert | `userName`, `userNickname` der ersten Nachricht |
| `hof` | Text, max. 300 | Hof und Quartier | wie `describePlace` in `get-alert-reporter.ts` |
| `telefon` | Text, max. 50 | Hinterlegte Notfallnummer | `EmergencyPhoneNumber.phoneNumber` |
| `lat`, `lng` | Zahl, WGS84 | Standort, nur beide zusammen | erste `LOCATION_MSG` |
| `genauigkeit` | Zahl, Meter | Genauigkeit des Standorts | wird heute nicht gespeichert, siehe unten |
| `antworten` | Liste, max. 30 | Beantwortete Notfallfragen in ihrer Reihenfolge, je max. 500 Zeichen | `question` und `selectedOption` jeder `ALERT_QUESTION` |
| `text` | Text, max. 5000 | Freie Beschreibung, falls es sie einmal gibt | heute keine |

Unbekannte Angaben weglassen oder als `null` senden. Bitte senden, sobald es den Alarm gibt, und nicht auf Standort oder Antworten warten.

### Antwort
```json
{ "id": 17, "ignoriert": [] }
```
- `id` ist die Nummer im ELS und nur zur Fehlersuche gedacht.
- `ignoriert` nennt Felder, die unbrauchbar waren, zum Beispiel `["ausgeloest"]`. Der Notruf ist trotzdem angekommen: Ein Alarm soll nie an einer Nebenangabe scheitern. Ist die Liste nicht leer, bitte protokollieren und nicht wiederholen. Zu lange Texte werden gekürzt und nicht gemeldet.

### Nachträge
Dieselbe `externalId` ergänzt den vorhandenen Notruf:
- Fehlende Angaben und `null` löschen nichts.
- `antworten` enthält immer **alle** bisherigen Antworten. Eine kürzere Liste gilt als verspätete, ältere Meldung und nimmt nichts weg.
- `ausgeloest` zählt nur beim ersten Mal.
- Hat die Einsatzzentrale schon einen Einsatz eröffnet, stehen neue Angaben dort als Nachtrag im Journal.

## Lebenszeichen
`POST /api/v1/verbindung` mit dem Inhalt `{}`, einmal pro Minute. Antwort: `200` und `{}`.

Ohne Lebenszeichen lässt sich «gerade kein Notfall» nicht von «Verbindung unterbrochen» unterscheiden. Nach 5 Minuten Stille warnt das ELS die Einsatzzentrale. Die Überwachung beginnt mit dem ersten Lebenszeichen.

## Antwortcodes und Wiederholung
| Code | Bedeutung | Was tun |
|---|---|---|
| `200` | Angekommen und gespeichert | Fertig |
| `400` | Kein gültiges JSON oder `externalId` fehlt | Nicht wiederholen, als Fehler melden |
| `401` | Token falsch | Weiter wiederholen, als Fehler melden |
| `404`, `415` | Adresse oder `Content-Type` falsch | Weiter wiederholen, als Fehler melden |
| `5xx`, Zeitüberschreitung, kein Netz | ELS nicht erreichbar oder nicht bereit | Weiter wiederholen |

Empfehlung: 5 Sekunden Zeitlimit pro Versuch. Wiederholen nach 5, 15 und 30 Sekunden, danach jede Minute, mindestens 24 Stunden lang. Verspätete Notrufe sind im ELS als solche gekennzeichnet, darum ist `ausgeloest` wichtig.

## Vorschlag für den Einbau
Stand des Quelltexts: `main`, Commit `0a80236`. Ihr kennt den Code besser, das ist ein Vorschlag.

**1. Merken, was zu senden ist.** Eine Tabelle mit einer Zeile pro Alarm. Sie enthält keine Personendaten: Der Inhalt entsteht erst beim Senden aus dem Chat und ist damit immer aktuell.

```prisma
model EmergencyWebhook {
  chatId        String    @id
  /// erhöht sich bei jeder Änderung am Alarm
  revision      Int       @default(1)
  /// zuletzt vom ELS bestätigte Revision
  sentRevision  Int       @default(0)
  attempts      Int       @default(0)
  nextAttemptAt DateTime  @default(now())
}
```

**2. In derselben Transaktion eintragen** (`upsert`, sonst `revision` um 1 erhöhen, `attempts` auf 0 und `nextAttemptAt` auf jetzt):

| Auslöser | Datei |
|---|---|
| Alarm ausgelöst | `newAlert` in `src/features/emergency/api/emergency-router.ts` |
| Standort nachgeliefert | `addAlertLocation` in derselben Datei |
| Frage beantwortet | `src/features/chat/api/mutations/update-message-content.ts` |

**3. Nach dem Commit sofort senden,** mit `ctx.afterTransactionCommit`, ohne darauf zu warten:

```ts
// Skizze, nicht getestet
export async function sendEmergencyWebhook(chatId: string): Promise<void> {
  const job = await prisma.emergencyWebhook.findUniqueOrThrow({ where: { chatId } });
  try {
    const response = await fetch(`${env.ELS_WEBHOOK_URL}/api/v1/notrufe`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.ELS_WEBHOOK_TOKEN}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(await buildEmergencyPayload(chatId)),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`ELS answered ${response.status}`);
    // die gelesene Revision, nicht die aktuelle: was inzwischen dazukam, geht nochmals hinaus
    await prisma.emergencyWebhook.updateMany({
      where: { chatId, sentRevision: { lt: job.revision } },
      data: { sentRevision: job.revision, attempts: 0 },
    });
  } catch {
    await scheduleRetry(chatId, job.attempts + 1);
  }
}
```

**4. Ein regelmässiger Lauf** sendet fällige Zeilen mit `sentRevision < revision` und das Lebenszeichen. Er fängt auch Neustarts auf. Laufen mehrere Instanzen, genügt eine davon. Senden zwei gleichzeitig, schadet es nicht.

**5. Konfiguration:** `ELS_WEBHOOK_URL` und `ELS_WEBHOOK_TOKEN` als freiwillige Umgebungsvariablen. Fehlen sie, ist der Versand aus.

**6. Genauigkeit:** `GeolocationCoordinatesSchema` nimmt heute nur `latitude` und `longitude` an. Das Telefon kennt auch `coords.accuracy`. Bitte mitsenden und speichern: ±10 m oder ±2 km macht für die Suche einen grossen Unterschied.

## Datenschutz
- Nur die Felder oben senden, keine Chatnachrichten und keine Bilder.
- Inhalt und Token nie ins Log schreiben, auch nicht im Fehlerfall. `chat.id` und Antwortcode genügen.
- Den Übungsalarm (`/app/emergency/practice`) nicht senden.
- Nur HTTPS verwenden und Weiterleitungen nicht folgen, sonst könnte das Token an eine fremde Adresse gehen.

## Ausprobieren
Das ELS lokal mit `docker compose up --build` starten. Dort gilt das Test-Token `dev-token`. Nur erfundene Daten verwenden.

```sh
curl -i http://localhost:3000/api/v1/verbindung \
  -H 'authorization: Bearer dev-token' -H 'content-type: application/json' -d '{}'

curl -i http://localhost:3000/api/v1/notrufe \
  -H 'authorization: Bearer dev-token' -H 'content-type: application/json' \
  -d '{"externalId":"test-1","fallnummer":"TEST-1","name":"Testperson","ausgeloest":"2026-12-30T10:00:00Z"}'
```

Auf http://localhost:3000 als «Einsatzzentrale» anmelden: Der Notruf steht links oben und klingelt.

### Prüfliste
- [ ] Alarm ohne Standort erscheint sofort, der Standort kommt nach
- [ ] Jede Antwort erscheint beim selben Notruf
- [ ] Alarm bei ausgeschaltetem ELS: Die App reagiert gleich schnell, der Notruf kommt nach dem Einschalten an und ist als verspätet gekennzeichnet
- [ ] Neustart von conveniat-webpage, während ein Notruf wartet: Er geht nicht verloren
- [ ] Falsches Token wird bei euch als Fehler sichtbar
- [ ] Lebenszeichen stoppen: Nach 5 Minuten warnt die Einsatzzentrale
- [ ] Der Übungsalarm löst nichts aus

## Noch offen
- Hostname des ELS und Übergabe des Tokens
- **Rückmeldung an die App:** «übernommen» und «abgeschlossen» vom ELS in den Alarm-Chat. Bis dahin muss der Alarm in conveniat separat geschlossen werden. Dafür bräuchte conveniat-webpage einen eigenen Endpunkt.
