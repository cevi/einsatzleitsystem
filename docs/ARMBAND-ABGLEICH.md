# Vorschlag: Armbänder von conveniat-webpage ins Einsatzleitsystem

Entwurf zur Besprechung mit Cyrill, Stand 31. Dezember 2026. Auf beiden Seiten ist noch nichts gebaut.

**Ziel:** Liest das Notfallzentrum ein Armband, erscheinen Name, Geburtsdatum und Hof sofort, auch ohne Internet.

**Heute:** conveniat-webpage weiss in der Sammlung `wristbands`, wer welches Band trägt. Das Einsatzleitsystem (ELS) hat dafür die Tabelle `medizin.person`, aber nichts füllt sie mit echten Daten. Ein echtes Band ist im ELS deshalb unbekannt, und der Name muss von Hand erfasst werden.

## Kurzfassung
1. conveniat-webpage stellt **eine** lesende Adresse bereit, die alle vergebenen Bänder liefert.
2. Das ELS holt die ganze Liste alle 5 Minuten und behält die letzte als lokale Kopie.
3. Übertragen werden sechs Angaben pro Band, keine Adressen und keine Rechnungsangaben. Gesundheitsdaten sind in conveniat nicht mit dem Band verknüpft, das Notfallzentrum erfasst sie weiterhin selbst.
4. Der Zugang läuft über ein eigenes Token, getrennt vom Notruf-Webhook.
5. Das ELS schreibt nie zurück. Programmieren, Vergeben und Sperren bleiben in conveniat.

Das ELS holt die Daten selbst, statt sie geschickt zu bekommen. So muss ein Server im Lager dafür nicht von aussen erreichbar sein, und nach einem Unterbruch holt er den aktuellen Stand ohne Nachlieferung.

# Teil A: conveniat-webpage

## Schnittstelle
`GET https://conveniat27.ch/api/els/armbaender` (Adresse als Vorschlag)

| | |
|---|---|
| Anmeldung | `Authorization: Bearer <Token>` |
| Antwort | `application/json`, UTF-8, `Cache-Control: no-store` |
| Umfang | immer die ganze Liste, ohne Seiten und ohne Filter |

```json
{
  "stand": "2027-07-20T14:03:12.480Z",
  "anzahl": 1,
  "armbaender": [
    {
      "uid": "04A1B2C3D4E5F6",
      "personId": "12345",
      "name": "Anna Muster",
      "ceviname": "Beispiel",
      "geburtsdatum": "2012-04-03",
      "hof": "Cevi Musterdorf, Quartier 3"
    }
  ],
  "gesperrt": ["04112233445566"]
}
```

**Warum die ganze Liste statt nur Änderungen:** Gesperrte und zurückgenommene Bänder verschwinden damit von selbst. Bei etwa 200 Byte pro Eintrag sind 5000 Bänder rund 1 MB.

## Felder
| Feld | Pflicht | Wozu | Quelle |
|---|---|---|---|
| `uid` | ja | Schlüssel beim Lesen, 14 Hex-Zeichen gross | `wristbands.uid` |
| `personId` | ja | Erkennt dieselbe Person nach einem Bandwechsel, siehe Teil B | `bill-participants.userId` |
| `name` | ja | Anzeige und Abgleich mit der Person | `fullName` |
| `ceviname` | nein | Ansprechen, vor allem bei Kindern | `nickname` |
| `geburtsdatum` | nein | Verwechslungen ausschliessen, Alter für die Behandlung | `birthday` |
| `hof` | nein | Begleitpersonen erreichen | Hof und Quartier, gleich geschrieben wie im Notruf-Webhook |

- Fehlende Angaben als `null` senden, den Eintrag nicht weglassen.
- `birthday` ist in conveniat ein Textfeld. Bitte als `JJJJ-MM-TT` senden, Unlesbares als `null`.
- **Bewusst nicht dabei:** Adresse, E-Mail, Telefon, Geschlecht, Anmelde- und Rechnungsangaben, `rosterKey`.

### Mögliche Ergänzung: Notfallkontakt und Krankenkasse
Die Anmeldung in der Cevi.DB fragt auch danach. Ob das Notfallzentrum sie braucht, ist offen.

| Angabe | Wozu |
|---|---|
| Notfallkontakt: Name und Telefonnummer | Angehörige erreichen, vor allem bei Kindern |
| Krankenkasse: Name und Versichertennummer | Überweisung an Arztpraxis oder Spital |

- conveniat prüft diese Antworten heute auf Vollständigkeit. In den gelesenen Feldern der Anmeldung sind sie nicht gespeichert, conveniat müsste sie also zusätzlich aus der Cevi.DB übernehmen.
- Der Notfallkontakt betrifft eine weitere Person, die Versichertennummer ist besonders heikel. Beides gehört in die Klärung des Datenschutzes.
- Die AHV-Nummer wird nicht übertragen.
- Empfehlung: mit den sechs Feldern starten und die Ergänzung nur bauen, wenn das Notfallzentrum sie verlangt.

## Welche Bänder
| Band in conveniat | In der Antwort |
|---|---|
| Aktiv und vergeben | unter `armbaender` |
| Gesperrt | nur die UID unter `gesperrt`, **ohne** Person |
| Programmiert, noch nicht vergeben | nicht enthalten |

Ein aktives Band bleibt auch dann in der Liste, wenn die Anmeldung storniert wurde. So verhält sich `identifyWristband` heute schon, und wer das Band im Lager trägt, soll im Notfall erkannt werden.

## Antwortcodes
| Code | Bedeutung | Was das ELS tut |
|---|---|---|
| `200` | Vollständige Liste | Prüfen und übernehmen |
| `401` | Token fehlt oder falsch | Alte Liste behalten, warnen |
| `404` | Armbänder oder Schnittstelle ausgeschaltet | Alte Liste behalten, warnen |
| `429`, `5xx`, keine Antwort | Vorübergehend | Alte Liste behalten, später nochmals |

Wichtig: Bei einem Fehler nie `200` mit leerer oder halber Liste antworten.

## Token
- Eigenes Token, **nicht** das des Notruf-Webhooks. Jenes darf nur Notrufe melden, dieses liest Personendaten.
- Mindestens 32 zufällige Zeichen, zum Beispiel mit `openssl rand -hex 32`. Übergabe auf einem sicheren Weg, nie über GitHub.
- Vorschlag für die Namen: `ELS_WRISTBANDS_TOKEN` in conveniat-webpage, `CONVENIAT_ARMBAND_TOKEN` im ELS.
- Vergleich in konstanter Zeit. Ist kein Token gesetzt, antwortet die Adresse mit `404`.
- Zum Wechseln sollten kurz zwei Tokens gelten können. Bei Verdacht genügt es, das Token in conveniat zu entfernen.
- Testumgebungen erhalten ein anderes Token und nur erfundene Personen.

## Hinweise für den Einbau
Gelesen wurde `main`, Commit `22b1543`. Ihr kennt den Code besser, das ist ein Vorschlag.
- `findPopulatedBands` in `wristband-service.ts` liest schon Band, Person, Hof und Quartier. Es fehlen `userId` und `birthday`.
- Eine eigene Route passt besser als tRPC, weil hier keine angemeldete Person fragt. Sie sollte nur mit `FEATURE_ENABLE_NFC_WRISTBANDS` antworten.
- `birthday` und `userId` sind für Lesende ohne Rechnungsrechte gesperrt. Die Route umgeht das bewusst und soll deshalb nur die sechs Felder auswählen.
- Höchstens 30 Abrufe in 10 Minuten zulassen.
- Nur Zeitpunkt und Anzahl protokollieren, nie den Inhalt. Das gilt auch für Tracing und Fehlermeldungen.

# Teil B: Einsatzleitsystem

## Abgleich
1. Ein eigener Prozess neben dem Server holt die Liste alle 5 Minuten, wie heute schon beim Wind.
2. Liest jemand ein unbekanntes Band, fragt das ELS sofort nach, höchstens alle 30 Sekunden. Nach 2 Sekunden ohne Antwort geht es wie heute von Hand weiter.
3. Das ELS prüft die ganze Antwort, bevor es etwas ändert, und ersetzt dann die Liste in einem Schritt.
4. Laufende und frühere Fälle bleiben unverändert: Sie haben ihre eigene Kopie von Name, Geburtsdatum und Hof.

**Schutz vor kaputten Listen:** Stimmt `anzahl` nicht, kommt eine UID doppelt vor oder fehlt plötzlich mehr als ein Fünftel der Bänder, behält das ELS die alte Liste und warnt. Wer Vollzugriff auf die Administration hat, kann eine kleinere Liste bestätigen.

## Was das Notfallzentrum sieht
| Fall | Anzeige |
|---|---|
| Band bekannt | Name, Ceviname, Geburtsdatum, Hof. Mit der Person abgleichen, denn eine UID lässt sich kopieren |
| Band gesperrt | «Dieses Band ist gesperrt. Person nach dem Namen fragen» |
| Band unbekannt | Name von Hand erfassen, wie heute |
| Liste älter als 30 Minuten | Hinweis mit dem Stand, Aufnahme geht weiter |

## Frühere Fälle an die Person binden, nicht ans Band
Das ELS findet frühere Fälle heute nur über die UID. In conveniat kann ein Band aber die Person wechseln, und eine Person das Band:

| Was passiert | Verhalten im ELS |
|---|---|
| Band zurückgenommen und jemand anderem gegeben | Das ELS fragt, ob es dieselbe Person ist. Frühere Fälle und Allergien gelten erst nach der Bestätigung |
| Verlorenes Band ersetzt | Frühere Fälle und Allergien der Person werden **nicht gefunden** |

Für den zweiten Fall braucht es die Schnittstelle: Das ELS speichert zu jedem Fall die `personId` und sucht damit. Fälle ohne `personId` zeigt es nur als möglichen Treffer an. Die Rückfrage bleibt, denn ein Band kann auch ohne Eintrag in conveniat die Hand wechseln.

## Datenschutz
- Die Liste enthält Daten von Minderjährigen. Lesen darf sie nur das Notfallzentrum, nicht Einsatzzentrale, Leitung oder Administration.
- Der Abgleich darf in der Datenbank nur diese Liste ändern, keine Fälle lesen.
- Nach dem Lager zuerst das Token in conveniat entfernen, dann die Liste im ELS löschen. In der anderen Reihenfolge füllt der nächste Abgleich sie wieder.

# Ablauf und Abnahme
1. Offene Punkte unten entscheiden.
2. Im ELS die Fälle an die Person binden.
3. Beide Seiten bauen und mit erfundenen Personen testen.
4. Im Notfallzentrum mit echten Bändern und Leser üben, danach das Token für den Livebetrieb setzen.

Bestanden ist die Abnahme, wenn
- ein neu vergebenes Band beim ersten Lesen den richtigen Namen zeigt,
- ein gesperrtes Band niemanden nennt,
- nach einem Bandwechsel die früheren Fälle erscheinen, und zwar nur die eigenen,
- die Aufnahme bei getrenntem Internet mit der letzten Liste funktioniert,
- eine leere oder fehlerhafte Antwort die Liste nicht löscht.

# Offene Punkte
| Frage | Wer | Vorschlag |
|---|---|---|
| Sind die sechs Felder nötig und genügend? | Notfallzentrum | ja |
| Braucht es zusätzlich den Notfallkontakt (Name, Telefonnummer)? | Notfallzentrum | – |
| Braucht es zusätzlich die Krankenkasse (Name, Versichertennummer)? | Notfallzentrum | – |
| Falls ja: Wie kommen diese Antworten aus der Cevi.DB nach conveniat? | Cyrill | – |
| Darf conveniat diese Daten dafür weitergeben, und wer ist verantwortlich? | Datenschutz, Lagerleitung | vor dem Bau klären |
| Wird `FEATURE_ENABLE_NFC_WRISTBANDS` im Lager eingeschaltet, und ab wann? | Cyrill | – |
| Erhalten alle ein Band, auch Helfende und Tagesgäste? | Ressort Sicherheit | sonst Aufnahme ohne Armband |
| Ist `birthday` immer gefüllt, und in welchem Format? | Cyrill | – |
| Steht das ELS im vDC oder im Lager? | beide | Schnittstelle funktioniert in beiden Fällen |
