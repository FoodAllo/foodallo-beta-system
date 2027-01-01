# Zusätzlicher Schutz für das Zurücksetzen der Demowerte (Entwurf Security, 01.01.2027)

Betrifft `POST /<sprache>/v1/demo-zuruecksetzen`. Ohne Konfiguration verhält sich der Dienst wie bisher.

- `FA_RESET_TOKEN` (Umgebungsvariable, mindestens 16 Zeichen): Ist sie gesetzt, muss die Anfrage den Header
  `X-FoodAllo-Reset-Token` mit diesem Wert enthalten, sonst 403. Die Desktop-Demo sendet diesen Header derzeit nicht.
  Ein Token im Browser wäre öffentlich sichtbar und schützt nur gegen einfache Skripte. Wirksam ist es nur,
  wenn das Zurücksetzen künftig über einen Weg erfolgt, der das Token kennt (z. B. nur durch Betrieb/DESK).
- `FA_RESET_MAX_TAG` (Vorgabe 12, 0 = aus): höchstens so viele erfolgreiche Zurücksetzungen je Land in 24 Stunden, sonst 429.
  Die bestehende Grenze von höchstens einem Zurücksetzen je 5 Minuten bleibt.

Aktivierung nur durch DESK: Drop-in `/etc/systemd/system/foodallo-abgleich*.service.d/reset.conf` mit
`[Service]` und `Environment=FA_RESET_MAX_TAG=12`, danach `systemctl daemon-reload` und Neustart der Dienste.
Rückweg: Drop-in entfernen oder vorherigen Servercode zurückspielen.
