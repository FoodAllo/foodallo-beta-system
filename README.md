# FoodAllo – Beta System (github.io-Zweig)

Dieser Zweig (`github-pages`) enthält nur noch die Erklärseiten und Weiterleitungen. Die Apps und der einzige Datenstand liegen auf dem Demo-Server https://demo.foodallo.com/ (Quelle: Zweig `main`).

- `index.html` leitet auf https://demo.foodallo.com/ weiter.
- `beta/index.html`, `beta/customer-app/`, `beta/retail-app/`, `beta/desktop/` leiten auf die Pfade unter https://demo.foodallo.com/de/ weiter (meta refresh, sichtbarer Link, rel=canonical).
- `customer-app.html`, `retail-app.html`, `desktop.html` sind Erklärseiten mit Verweisen auf den Demo-Server.
- `beta/customer-app/sw.js`, `beta/retail-app/sw.js` räumen alte Service-Worker-Installationen auf.

Dieser Zweig darf nicht nach `main` übernommen werden: Der Server rollt `main` aus.

Demonstration mit fiktiven Daten, nicht im Einsatz bei einer Behörde.
