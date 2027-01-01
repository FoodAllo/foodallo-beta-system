/* FoodAllo Retail App – Service Worker: App-Hülle offline aus dem Cache, Log-Datei immer frisch versuchen. */
var CACHE = "foodallo-retail-v51";   // v51: Hinweistext im Feld Beschreibung bei „Versorgungsstörung melden“.   // v50: Kachel „Versorgungsstörung melden“ (nur Deutsch).   // v49: Zusatzkarten mit Kartenstufe.   // v48: Kartenstufen Lebensmittelkarte-Berechtigungsschein / Lebensmittelkarte-Bezugsgutschein.   // v47: Tankstellen-Texte (Zusatzkarte Kraft- und Brennstoffe, gemeinsamer Rest, Kopfzeile).   // v46: PDF nur mit den Buchungen der gewählten Ausgabestelle, Kraftstoffbuchungen der Tankstelle im PDF, Testbetrieb entfernt.   // v45: Name der Tankstelle überall „Total-Tankstelle Musterstadt“.   // v44: Total-Tankstelle Musterstadt (Benzin, Diesel), Zusatzkarte Kraft- und Brennstoffe Familie Becker nur dort, 50 Liter je Woche zusammen; Tante Enso Kohren-Sahlis, Lebensmittelgeschäft Fischer, Kohrener Land-Apotheke nicht mehr zur Auswahl.   // Bestand wie Desktopversion (Szenario-Startbestand, Bewegungen und Korrekturen aller Geräte, Zurücksetzen). v38: sichtbarer Sendestatus (offline / n Buchungen noch nicht gesendet, Knopf „Jetzt senden“, Pausen-Hinweis), oben angeheftet. v37: Demo-Zurücksetzung des Servers erkennen (generation im Status, Kopfzeile X-FoodAllo-Generation, 409): lokale Buchungen, Warteschlange und Zwischenspeicher verwerfen, neu ab seit=0, nichts erneut senden. v36: Kassenauswahl entfernt, feste Kasse im Ereignis. v35: Kamerascan: Hauptkamera hinten statt Ultraweitwinkel (Telefone mit mehreren Rückkameras), Zoom 1× mit Knopf für 1,5×/2×, Knopf Kamera wechseln, waagerechte und senkrechte Leseversuche abwechselnd, Kartenscan nur Strichcodes (kein QR), Browser-Detektor mit Zeitlimit und zxing-Rückfall nach 1,5 s, Hinweis nach 8 s; v34: auch Schulzes Lebensmittelkarte im Abgleich mit Gutschein FA-V-<Montag>-000230 (Desktop) statt -000124, alte Einträge mit -000124 zählen zum selben Rest; v33: Meier Lebensmittelkarte im Abgleich mit Gutschein FA-V-<Montag>-000229 (Desktop/Customer) statt -000123, Einträge anderer Geräte mit -000123 und -000229 zählen zum selben Rest; v32: Abgleich auf jedem Host außer github.io über relative Adresse /v1/ (Demo-Server demo.foodallo.com oder sslip.io, /de/ und alte Pfade), github.io über https://demo.foodallo.com (gültiges Zertifikat und CORS geprüft); v31: Zusatzkarten Trinkwasser (Meier, Schulze) wie Lebensmittelkarten abgeglichen (Upload, Lesen anderer Geräte, ohne Demo-Kennzeichen), Abgleich auch auf dem Demo-Server selbst (gleicher Ursprung); v30: Einlösungen anderer Geräte vom Demo-Server (GET /v1/ereignisse?seit=N, getrennter Cache, vor jeder Einlösung kurz abgeglichen, Stand-Hinweis); v29: Abgleich-Upload zum Demo-Server (POST /v1/ereignisse, Bestätigungsstand getrennt, Rückstau, Wiederholung); v28: Lebensmittelkarten der Desktopversion (Meier, Schulze, Zusatzkarten Trinkwasser) zur Laufzeit zugeordnet; v27: FoodAllo-Logo überall in Originalfarbe auf heller Fläche; v26: Grundton Grün (nur Farben, Logo in Originalfarbe, Belege schwarz-weiß); v25: Abgleich Retail → Desktop im selben Browser (foodallo.abgleich.retail.v1, BroadcastChannel foodallo-abgleich); v24: Scan nur mit Prüfziffer und zweifacher Lesung, Karten auf „Gutschein einlösen“, Update sicher (Netz zuerst, Neuladen), Becker-Demo-Ware an allen Ausgabestellen 0001–0006; v23: Kamerascan mit zxing-Rückfall (Plausibilitätsprüfung, Schrägband), Buchungen-Liste neu gesetzt, Demodaten springen in die laufende Woche; v22: v22: Demo-Anfangsbestand Becker bei Netto (nur lokal); v21: v21: Demonstrationskarte Familie Becker einlösbar, Strichcode Code 39; v20: v20: Lebensmittelkarte statt Papierkarte; v19: Texte an Customer und Desktop angeglichen; v18: OpenStreetMap ausgeschrieben in 0021/0027, ODbL mit Link (v17: anzeigename oder name; v16: ungekürzt via anzeigeName)
var HUELLE = [
  "./", "./index.html", "./manifest.webmanifest", "./css/app.css", "./js/retail.js", "./js/kraftstoff.js", "./js/scanner.js", "./js/app.js", "./js/pdfexport.js", "./js/installieren.js", "./js/vendor/zxing-library-0.23.0.min.js",
  "./daten/artikel.json", "../kern/stammdaten-ausgabestellen.json", "./daten/demo-gutscheine.json", "./daten/anfangsbestand.jsonl", "./daten/demo-rezeptnachweise.json", "./daten/demo-personen.json", "./daten/desktop-karten.json", "./daten/melderegister-zuordnung.json",
  "../kern/foodallo_kern.js", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-192.png", "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png", "./icons/favicon.ico", "./icons/favicon-32.png", "./icons/favicon-48.png",
  "./icons/logo-header.png", "./icons/logo-farbe-900.png", "./icons/logo-weiss-900.png", "./icons/logo-dunkel-900.png",
  "../schema/foodallo-core.schema.v1.2.json"
];
var OPTIONAL = ["../data/demo-becker.json", "../data/demo-meier.json"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    // Demo-Karte Familie Becker: nur vorab speichern, wenn die Datei vorhanden ist
    // cache: "reload" – am HTTP-Cache vorbei, sonst landet nach einem Update noch die alte app.js im neuen Cache
    return c.addAll(HUELLE.map(function (u) { return new Request(u, { cache: "reload" }); })).then(function () { return Promise.all(OPTIONAL.map(function (u) { return c.add(u).catch(function () {}); })); });
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (/^\/(?:[a-z]{2}\/)?v1\//.test(url.pathname)) return;   // Abgleich-Schnittstelle des Demo-Servers (/v1/, /de/v1/): nie über den Cache, immer direkt zum Netz
  if (/ereignislog\.jsonl$/.test(url.pathname)) {
    // gemeinsamer Log: nur Netz, nie aus dem Cache (sonst veralteter Stand)
    e.respondWith(fetch(e.request, { cache: "no-store" }).catch(function () {
      return new Response("", { status: 503, statusText: "offline" });
    }));
    return;
  }
  // Programmcode und Seite: Netz zuerst (immer der veröffentlichte Stand), offline aus dem Cache.
  // Bibliothek, Bilder und Stammdaten: Cache zuerst.
  if (e.request.mode === "navigate" || /\.(html|js|css|webmanifest)$/.test(url.pathname) && !/\/vendor\//.test(url.pathname) || /\/$/.test(url.pathname)) {
    e.respondWith(fetch(e.request, { cache: "no-cache" }).then(function (antwort) {
      if (antwort.ok) { var kopie = antwort.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, kopie); }); }
      return antwort;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true }).then(function (t) { return t || new Response("", { status: 503, statusText: "offline" }); });
    }));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (treffer) {
    return treffer || fetch(e.request).then(function (antwort) {
      if (antwort.ok) { var kopie = antwort.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, kopie); }); }
      return antwort;
    });
  }));
});
