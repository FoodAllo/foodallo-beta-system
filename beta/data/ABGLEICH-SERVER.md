# Gemeinsamer Abgleich über den Demo-Server (Schema `foodallo.abgleich.retail`, Version 1)

Demonstration mit fiktiven Daten (Musterstadt und Musterdorf, PLZ 12345), nicht im Einsatz bei einer Behörde.
Ergänzt `ABGLEICH-RETAIL-DESKTOP.md`: gleiches Format, keine neuen Felder. Der Abgleich im selben Browser
(`localStorage` `foodallo.abgleich.retail.v1`, BroadcastChannel `foodallo-abgleich`) bleibt als Rückfall bestehen.

| | Wert |
|---|---|
| Adresse | `https://128-140-40-181.sslip.io` (bis ein eigener DNS-Name gesetzt ist) |
| Erlaubte Herkunft (CORS) | nur `https://foodallo.github.io` |
| Speicher | SQLite, nur anhängen (Ändern und Löschen per Trigger gesperrt) |

## Endpunkte

- `GET /v1/status` → `{ schema, version, anzahl, stand, zeit, hinweis, generation }` (`generation`: ganze Zahl ab 1, je Sprache gespeichert; siehe „Demowerte zurücksetzen“)
- `GET /v1/ereignisse?seit=<stand>` → `{ schema, version, aktualisiert, stand, weitere, ereignisse: [...] }`
  Liefert Einträge mit laufender Nummer größer `seit` (höchstens 2000; bei `weitere: true` mit dem neuen `stand` erneut abfragen).
- `POST /v1/ereignisse`, `Content-Type: application/json`, Rumpf genau wie im Browser-Speicher:
  `{ "schema": "foodallo.abgleich.retail", "version": 1, "ereignisse": [ …1 bis 100 Einträge… ] }`
  Antwort `{ angenommen: [ereignis_id…], doppelt: [ereignis_id…], abgelehnt: [{ ereignis_id, grund }], stand }`.
  Status 200 (alles angenommen oder schon vorhanden), 207 (teilweise), 422 (nichts angenommen), 400 (Rumpf),
  403 (fremde Herkunft), 413 (über 64 KiB), 415 (kein JSON), 429 (zu viele Anfragen), 507 (Demo-Speicher voll).

## Demowerte zurücksetzen (Generation)

Damit eingelöste Demo-Karten (zum Beispiel Meier und Becker) für weitere Vorführungen wieder offen sind. Nur Demodaten, nur die Sprache des Pfadpräfixes
(`/de/v1/…`, `/en/v1/…`; `/v1/…` ohne Präfix gilt für `de`). Keine automatische Rücksetzung.

- `POST /<sprache>/v1/demo-zuruecksetzen`, `Content-Type: application/json`, Rumpf `{"bestaetigung":"ZURUECKSETZEN"}`.
  1. Der Server sichert den Bestand dieser Sprache nach `sicherung/vor-reset-<generation>-<JJJJMMTT-HHMMSS>.sqlite` (die letzten 20 bleiben).
  2. Er beginnt mit leerem Bestand (Ausgangszustand wie nach Neuinstallation; laufende Nummer `stand` beginnt wieder bei 1).
  3. `generation` wird um 1 erhöht.
  4. Antwort 200 `{ generation, zurueckgesetzt_um (ISO 8601), stand: 0 }`.
  Fehler: 422 (Bestätigung fehlt oder falsch), 429 (höchstens 1 Zurücksetzen je 5 Minuten und Sprache; Kopfzeile `Retry-After` in Sekunden, auch im Rumpf
  `wiederholen_in_sekunden`), 403 (fremde Herkunft), 404 (anderes Land: das Präfix entscheidet).
- `POST /<sprache>/v1/ereignisse` darf die Kopfzeile `X-FoodAllo-Generation: <n>` tragen. Weicht sie von der aktuellen Generation ab, antwortet der Server
  mit 409 `{ "fehler": "generation", "generation": <aktuell> }` und schreibt nichts. Ohne Kopfzeile verhält er sich wie bisher.
  Der Rumpf (Schema) bleibt unverändert.
- Innerhalb einer Generation bleibt der Log nur anhängend; die alten Daten bleiben in der Sicherung.
- **Apps:** ändert sich `generation` im Status (oder wird `stand` kleiner), verwerfen die Apps ihren Serverstand, lokale noch nicht bestätigte Buchungen
  und Zwischenspeicher aus der alten Generation und lesen neu ab `seit=0`. Die Desktopversion bietet dafür die Registerkarte „Demowerte auf Server
  zurücksetzen“ (Sicherheitsabfrage, danach „Zurückgesetzt um HH:MM:SS Uhr, Generation n“).
- CORS: erlaubt sind die Kopfzeilen `Content-Type` und `X-FoodAllo-Generation`; `Retry-After` ist für Browser lesbar.

## Prüfung beim Schreiben

- Typen: `ausgabe`, `storno`, `wareneingang` und seit 20.12.2026 `bestandskorrektur` (Mengenänderung am Bestand einer Ausgabestelle: `positionen[].menge` positiv oder negativ, nicht 0, höchstens ±10000;
  ohne `buchung_id`, `storno_von`, `wareneingang_id`, Gutschein-, Rezept-, Karten- und Haushaltsfelder und ohne `weg`). Ältere Clients kennen den Typ nicht und ignorieren ihn.
- Nur die Felder aus `ABGLEICH-RETAIL-DESKTOP.md` (plus `storno_von`, `wareneingang_id`, `alias_von`); unbekannte Felder,
  also auch Namen oder Anschriften, führen zur Ablehnung des Eintrags.
- Pflicht: `ereignis_id`, `typ` (`ausgabe`, `storno`, `wareneingang`), `zeit` (ISO 8601 mit Versatz), `quelle` (`retail`, `customer`, `desktop`), `positionen` (1–20).
- Kennungen nur im Demo-Nummernkreis: `FA-HH-14729140-…`, `FA-PK-14729140-…`, `FA-R-14729140-…`, `FA-V-JJJJMMTT-…`, `FA-PER-JJJJMMTT`.
  `alias_von` nur bei Haushalt Schulze (`FA-HH-14729140-000124`).
- Je `ereignis_id` genau ein Eintrag. Gleicher Inhalt erneut gesendet: `doppelt` (unschädlich). Anderer Inhalt unter
  vorhandener `ereignis_id`: abgelehnt, der Log wird nie umgeschrieben.
- Begrenzung je Netzadresse: 30 Schreib- und 240 Leseanfragen pro Minute.

## Verhalten der Apps

- **Retail App** (schreibt): nach jedem Anhängen an `foodallo.abgleich.retail.v1` die noch nicht bestätigten Einträge per POST senden;
  bestätigt sind `angenommen` und `doppelt`. Ohne Verbindung bleiben sie im Browser und werden später erneut gesendet
  (beim Start, bei `online`, `focus` und zeitgesteuert). Erneutes Senden ist wegen `ereignis_id` unschädlich.
- **Desktopversion** (liest, aktualisiert sich laufend ohne Neuladen): Takt etwa 12 Sekunden (`GET /v1/status`; ist `stand` größer als
  der bekannte, danach `GET /v1/ereignisse?seit=…`), außerdem bei `focus`, `online` und beim Sichtbarwerden des Tabs; bei verstecktem
  Tab ruht die Abfrage. Wird `stand` oder `anzahl` kleiner, wurde die Demo-Datenbank zurückgesetzt: die Desktopversion liest dann neu
  von vorn. Neu aufgebaut werden nur Haushalte, Lebensmittelkarten und die Bestands- und Ausgabeübersicht, und nur bei geänderten
  Daten oder geändertem Verbindungszustand; nicht während des Drucks und nicht, solange in einem Textfeld getippt wird (danach).
  Einträge aus Server und eigenem Browser werden über `ereignis_id` zusammengeführt.
  Kopfzeile (`#kopf-abgleich`): „Abgleich: verbunden · zuletzt HH:MM:SS Uhr“, „Abgleich: offline, nur dieser Browser“ (Server nicht
  erreichbar oder Gerät ohne Netz, Rückfall im selben Browser) oder „Abgleich: Fehler (HTTP 500), neuer Versuch folgt“.
  Aktiv auf `https://foodallo.github.io` (andere Herkunft, CORS) und auf jedem anderen Host, der die Desktopversion ausliefert (Demo-Server selbst, z. B. `https://demo.foodallo.com`, auch unter `/de/` oder `/en/`, sowie sslip.io; gleicher Ursprung, relative
  Adresse `/v1/…`).
- **Customer App** (liest, optional): Abholungen der eigenen Karte über `GET /v1/ereignisse` anzeigen.
- Aktiv auf `https://foodallo.github.io` und auf jedem anderen ausliefernden Host (gleicher Ursprung). Lokale Tests laufen ohne Server (Rückfall), außer `localStorage`
  `foodallo.abgleich.server.test` = `1`.

## Versorgungsstörungen melden (seit 01.01.2027, nur Deutsch)

Der Handel meldet kommende Versorgungsstörungen über die Kachel „Versorgungsstörung melden“ der deutschen Retail App.
Die Desktopversion liest die Meldungen für ihr Registerblatt. Eigener Endpunkt, **kein** Teil des Ereignis-Abgleichs:
Der Upload-Rumpf `{schema:"foodallo.abgleich.retail",version:1,ereignisse:[…]}` und das Schema bleiben unverändert.
Gespeichert wird je Sprache in deren eigener SQLite (neue Tabelle `versorgungsstoerungen`, wird beim Start des Dienstes angelegt).
Vorerst ist nur `/de/v1/versorgungsstoerungen` vorgesehen; `/v1/versorgungsstoerungen` ohne Präfix zeigt auf denselben Bestand wie `/de/`.

### Datensatz

```json
{
  "id": "FA-VS-FA-R-14729140-0001-20270101T183000123-ab12",
  "zeitpunkt": "2027-01-01T18:30:00+01:00",
  "art": "food",
  "text": "Mehllieferung verschiebt sich voraussichtlich.",
  "erwartetAb": "2027-01-05",
  "filiale": { "id": "FA-R-14729140-0001", "name": "Edeka" },
  "region": { "ags": "99101001", "kommune": "Musterstadt", "kreis": "Musterkreis", "land": "Musterland" }
}
```

- `id`: `FA-VS-<Filialkennung>-<Zeitstempel>`, von der Retail App vergeben (Zeitstempel `JJJJMMTThhmmssSSS` plus kurzer Zufallsteil).
- `zeitpunkt`: ISO 8601 **mit** Zeitzone. Beim POST wird `gemeldetAm` als Alias angenommen; gespeichert und zurückgegeben wird nur `zeitpunkt`.
  Sind beide gesetzt und verschieden, wird die Meldung abgelehnt.
- `art`: `food` oder `nonfood`.
- `text`: Pflicht, 1 bis 1000 Zeichen (nach Entfernen von Leerzeichen am Rand).
- `erwartetAb`: `JJJJ-MM-TT` oder `null`.
- `filiale`: `{ id: FA-R-…, name }`, die Ausgabestelle der laufenden Schicht.
- `region`: `{ ags, kommune, kreis, land }`, automatisch gesetzt. Für die Meldungen gilt nur die fiktive Region `{"ags":"99101001","kommune":"Musterstadt","kreis":"Musterkreis","land":"Musterland"}` (wie Desktop b6b59aa). Die Filialkennung `FA-R-14729140-…` bleibt unverändert.
- Kein Feld für Warengruppen: die Desktopversion leitet sie selbst aus dem Text ab.

### `POST /de/v1/versorgungsstoerungen`

`Content-Type: application/json`, Rumpf ist **eine** Meldung (Objekt wie oben). Optional Kopfzeile `X-FoodAllo-Generation: <n>`.

| Status | Antwort |
|---|---|
| 201 | `{ "status": "angenommen", "id": …, "generation": n }` |
| 200 | gleiche `id` mit gleichem Inhalt erneut: `{ "status": "doppelt", "id": …, "generation": n }` (unschädlich, kein Duplikat) |
| 409 | gleiche `id` mit anderem Inhalt: `{ "fehler": "id", … }`; oder Generation weicht ab: `{ "fehler": "generation", "generation": <aktuell> }`, nichts gespeichert |
| 422 | Prüfung fehlgeschlagen: `{ "fehler": "<Grund>" }` |
| 400 | kein gültiges JSON · 403 fremde Herkunft · 413 über 64 KiB · 415 kein JSON-Typ · 429 zu viele Anfragen · 507 Speicher voll (5000 Meldungen) |

### `GET /de/v1/versorgungsstoerungen`

Ohne Abfrageparameter. Antwort 200:

```json
{ "generation": 1, "versorgungsstoerungen": [ …Datensätze, neueste zuerst (Reihenfolge des Eingangs)… ] }
```

### Demo-Zurücksetzen

`POST /<sprache>/v1/demo-zuruecksetzen` leert auch die Versorgungsstörungen dieser Sprache (vorherige Sicherung wie bisher) und erhöht `generation`.
Die Retail App sendet Meldungen mit `X-FoodAllo-Generation`; bei 409 oder geänderter Generation verwirft sie ihre noch nicht gesendeten Meldungen und sendet sie nicht erneut.
Ohne Verbindung bleiben Meldungen auf dem Gerät (`localStorage` `foodallo.retail.versorgungsstoerungen.v1`) und werden später gesendet.

Servercode dieser Änderung: `tools/demo-server/abgleich_server.py` im Repo (Kopie des Betriebscodes `/workspace/foodallo/demo-server/abgleich_server.py` plus Endpunkt).
Der Betriebscode liegt außerhalb des Repos und wird getrennt auf den Server kopiert; danach ist ein Neustart des Dienstes nötig. Eine Migration ist nicht nötig (Tabelle wird automatisch angelegt).
