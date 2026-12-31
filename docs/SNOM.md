# Snom-Telefone anbinden

Die Tischtelefone der Einsatzzentrale melden dem Einsatzleitsystem, wer auf die Notfallnummer anruft. Das Telefon ruft dazu bei jedem Ereignis eine Adresse auf ([Action URLs](https://service.snom.com/display/wiki/Action+URLs)). Wählen aus dem ELS ist nicht vorgesehen.

**Stand:** Mit simulierten Meldungen getestet, noch nicht mit einem echten Telefon.

## Einrichten
1. In der Administration unter «System», «Telefone» (Vollzugriff nötig) jedes Telefon mit seinem Arbeitsplatz anlegen, zum Beispiel «Platz 1».
2. «Adressen für dieses Telefon» öffnen und die vier Adressen in die Einstellungen des Telefons übertragen:

| Ereignis | Einstellung am Snom |
|---|---|
| Eingehender Anruf | `action_incoming_url` |
| Verbunden | `action_connected_url` |
| Getrennt | `action_disconnected_url` |
| Verpasster Anruf | `action_missed_url` |

3. Einen Testanruf machen. In der Administration steht danach «Letzte Meldung» mit der Uhrzeit.

Holt das Telefon seine Einstellungen von einem Provisionierungsserver, gehören die Adressen dorthin. Sonst können sie beim nächsten Abgleich verloren gehen.

## Test mit zentrale.conveniat27.ch
Für das Snom D385 mit Firmware 10.1.175.16. Quellen: Snom Service Hub, ein Konfigurationsexport des Telefons der Einsatzzentrale (1. Juli 2026) und eine Prüfung des Servers am 31. Dezember 2026.

### Voraussetzungen am Telefon
| Was | Nötig | Stand laut Export |
|---|---|---|
| Netz | DNS und ausgehend TCP 443 zu `zentrale.conveniat27.ch` | prüfen, der Export stammt aus einem anderen Netz |
| Uhrzeit | richtig, sonst gilt kein Zertifikat als gültig | NTP ist eingestellt, muss im Netz erreichbar sein |
| Zertifikat des Servers | [wird immer geprüft](https://service.snom.com/display/wiki/TLS+Support), nicht abschaltbar. Let's Encrypt mit Wurzel «ISRG Root X1» | Firmware 10.1 nutzt die [Mozilla-Liste](https://service.snom.com/display/wiki/Where+can+I+find+the+supported+CAs). Unter Certificates, Preinstalled Certificates nachsehen |
| Name im Zertifikat | `check_fqdn_against_server_cert` = `on` | ist so, so lassen |
| TLS | 1.2 genügt, der Server kann 1.2 und 1.3 | vorhanden |
| Servername beim Verbinden (SNI) | nötig: ohne ihn liefert der Server ein fremdes Zertifikat («TRAEFIK DEFAULT CERT») | **nicht dokumentiert, zuerst testen** |
| Anmeldung an der Weboberfläche | Benutzer und Passwort setzen | im Export kein Benutzer eingetragen |

Keine `http://`-Adressen eintragen: Der Server leitet sie nur um, und der Schlüssel ginge unverschlüsselt durchs Netz. Auch keine IP-Adresse statt des Namens.

### Schritt 1: Verbindung prüfen, geht schon ohne neue ELS-Version
1. IP-Adresse des Telefons ablesen: Einstellungstaste, Information, System Information. Im selben Netz `http://<IP>` im Browser öffnen.
2. Zu den «Action URL Settings» gehen und bei «Incoming Call» eintragen: `https://zentrale.conveniat27.ch/api/status`. Diese Adresse meldet und verändert nichts.
3. [Zweimal speichern](https://service.snom.com/spaces/wiki/pages/234339559/WUI+-+Web+User+Interface): zuerst unten auf der Seite, dann den hervorgehobenen Knopf ganz oben. Sonst ist die Eingabe nach einem Neustart weg.
4. Das Telefon anrufen und danach unter Status, Log nach `zentrale.conveniat27.ch` suchen. Steht nichts dort, die Stufe (`log_level`, 0 bis 9) vorübergehend erhöhen.
5. Unter Certificates, Server Certificates nachsehen, ob das Telefon ein Zertifikat abgelehnt hat:

| Befund | Ursache | Lösung |
|---|---|---|
| Kein Eintrag, Aufruf im Log | Verbindung steht | weiter mit Schritt 2 |
| «TRAEFIK DEFAULT CERT» | Telefon schickt den Servernamen nicht mit | Betrieb von zentrale.conveniat27.ch: das richtige Zertifikat als Standard hinterlegen. Oder neuere Firmware versuchen |
| «zentrale.conveniat27.ch» | Wurzelzertifikat fehlt oder Uhrzeit falsch | Uhrzeit prüfen, dann «ISRG Root X1» im Format DER unter Certificates, Custom Certificates laden |
| Kein Aufruf im Log | Action URL nicht gespeichert, DNS oder Firewall | Eintrag, Netz und Port 443 prüfen |

Ein abgelehntes Zertifikat nicht als Ausnahme zulassen: Das Serverzertifikat wechselt spätestens alle 90 Tage, danach käme keine Meldung mehr an.

### Schritt 2: Anrufe melden
Braucht die ELS-Version mit «Telefone» auf dem Server.
1. Auf `https://zentrale.conveniat27.ch/admin/telefone` jedes Telefon anlegen, jedes mit eigenem Schlüssel.
2. Die vier angezeigten Adressen vollständig in die gleichnamigen Felder kopieren. `$remote` und `$call-id` so stehen lassen, das Telefon ersetzt sie. In der Weboberfläche bleibt `&` ein `&`.
3. Zweimal speichern und die Prüfliste unten durchgehen.

Bei `restrict_uri_queries`, `use_hidden_tags` und CSTA ist nichts zu ändern: Sie betreffen Zugriffe auf das Telefon, nicht Aufrufe des Telefons.

### Über den Provisionierungsserver
Im XML wird `&` zu `&amp;`. Mit `perm="$"` [überschreibt](https://service.snom.com/display/wiki/Permission+Flags) der Server den Wert im Telefon, mit `perm="R"` lässt er sich am Telefon nicht ändern.
```xml
<settings>
  <phone-settings>
    <action_incoming_url perm="R">https://zentrale.conveniat27.ch/api/v1/anrufe/klingelt?k=SCHLUESSEL&amp;n=$remote&amp;c=$call-id</action_incoming_url>
    <action_connected_url perm="R">https://zentrale.conveniat27.ch/api/v1/anrufe/verbunden?k=SCHLUESSEL&amp;n=$remote&amp;c=$call-id</action_connected_url>
    <action_disconnected_url perm="R">https://zentrale.conveniat27.ch/api/v1/anrufe/beendet?k=SCHLUESSEL&amp;n=$remote&amp;c=$call-id</action_disconnected_url>
    <action_missed_url perm="R">https://zentrale.conveniat27.ch/api/v1/anrufe/verpasst?k=SCHLUESSEL&amp;n=$remote&amp;c=$call-id</action_missed_url>
  </phone-settings>
</settings>
```
Jedes Telefon braucht eine eigene Datei, weil der Schlüssel pro Telefon gilt.

### Was der Test auf dem produktiven System hinterlässt
Testanrufe stehen im Journal und lassen sich nur mit «Daten löschen» entfernen, zusammen mit allen Einsatz- und Patientendaten. Solange Anrufe gespeichert sind, lassen sich keine Testdaten aktivieren.

## Schnittstelle
`GET /api/v1/anrufe/<klingelt|verbunden|beendet|verpasst>?k=<Schlüssel>&n=$remote&c=$call-id`

- Antwort `204` ohne Inhalt, `401` bei falschem Schlüssel, `404` bei unbekanntem Ereignis.
- `$remote` ist die Adresse des Anrufers, `$call-id` die Kennung des Anrufs. Beides setzt das Telefon ein.
- Doppelte Meldungen ändern nichts. Eigene Anrufe nach aussen erkennt das System daran, dass kein «klingelt» vorausging, und ignoriert sie.

## Sicherheit
- Das Telefon kann den Schlüssel nur in der Adresse mitschicken. Er kann darum in Protokollen von Proxys stehen. Er erlaubt nur, Anrufe zu melden, und lässt sich pro Telefon ersetzen.
- Für die Weboberfläche des Telefons Benutzer und Passwort setzen. Wer sie öffnen kann, sieht die Schlüssel.
- Konfigurationsexporte der Telefone können Zugangsdaten enthalten und gehören nicht ins Repository.

## Mit echten Telefonen zu prüfen
- [ ] Verbindung zu zentrale.conveniat27.ch steht (Schritt 1).
- [ ] Welche Schreibweise hat `$remote` bei Anrufen aus dem Mobilnetz, von intern und mit unterdrückter Nummer?
- [ ] Haben «klingelt», «verbunden» und «getrennt» desselben Anrufs dieselbe `$call-id`?
- [ ] Klingeln beide Telefone: Entsteht ein Anruf, und bleibt er «im Gespräch», wenn das zweite aufhört zu klingeln?
- [ ] Warteschlaufe: Enthält `$remote` die Nummer der anrufenden Person und nicht die der Warteschlaufe oder die Notfallnummer?
- [ ] Warteschlaufe, niemand nimmt ab: Wie lange ist die Pause bis zum nächsten Klingeln? Bis 30 Sekunden bleibt es ein Anruf.
- [ ] Das zweite Telefon hört auf zu klingeln, weil am ersten abgenommen wurde: Meldet es «verpasst», «getrennt» oder nichts? Alle drei sind vorgesehen.
- [ ] Aufgelegt vor dem Abnehmen: Meldet das Telefon «verpasst» oder «getrennt»?
- [ ] ELS nicht erreichbar: Klingelt und telefoniert das Telefon normal weiter?
- [ ] Stimmt die Nummer, die conveniat beim App-Notruf übermittelt, mit der des automatischen Anrufs überein?
