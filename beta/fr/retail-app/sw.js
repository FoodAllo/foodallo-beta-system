var CACHE = "foodallo-retail-fr-v11";   // Kartenstufen   // Bestand wie Desktopversion (Szenario-Startbestand, Bewegungen und Korrekturen aller Geräte, Zurücksetzen). en-v3: visible sync status banner (offline / n transactions not yet sent, "Envoyer maintenant" button, paused notice), sticky
var HUELLE = [
  "./", "./index.html", "./manifest.webmanifest", "./css/app.css", "./js/retail.js", "./js/kraftstoff.js", "./js/scanner.js", "./js/app.js", "../kartenstufe.js", "./js/pdfexport.js", "./js/installieren.js", "./js/vendor/zxing-library-0.23.0.min.js",
  "./daten/artikel.json", "kern/stammdaten-ausgabestellen.json", "./daten/demo-gutscheine.json", "./daten/anfangsbestand.jsonl", "./daten/demo-rezeptnachweise.json", "./daten/demo-personen.json", "./daten/desktop-karten.json", "./daten/melderegister-zuordnung.json", "data/melderegister/melderegister_sampletown.json",
  "kern/foodallo_kern.js", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-192.png", "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png", "./icons/favicon.ico", "./icons/favicon-32.png", "./icons/favicon-48.png",
  "./icons/logo-header.png", "./icons/logo-farbe-900.png", "./icons/logo-weiss-900.png", "./icons/logo-dunkel-900.png",
  "schema/foodallo-core.schema.v1.2.json"
];
var OPTIONAL = ["data/demo-becker.json", "data/demo-meier.json"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {

    return c.addAll(HUELLE.map(function (u) { return new Request(u, { cache: "reload" }); })).then(function () { return Promise.all(OPTIONAL.map(function (u) { return c.add(u).catch(function () {}); })); });
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf("foodallo-retail-fr-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (/^\/(?:[a-z]{2}\/)?v1\//.test(url.pathname)) return;
  if (/ereignislog\.jsonl$/.test(url.pathname)) {

    e.respondWith(fetch(e.request, { cache: "no-store" }).catch(function () {
      return new Response("", { status: 503, statusText: "offline" });
    }));
    return;
  }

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
