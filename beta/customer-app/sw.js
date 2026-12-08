/* Abschalt-Stub: Die Beta liegt jetzt auf https://demo.foodallo.com/de/. Dieser Service Worker ersetzt den alten,
   leert dessen Zwischenspeicher, meldet sich ab und leitet geöffnete Fenster weiter. */
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil((async function () {
    var ks = await caches.keys();
    await Promise.all(ks.map(function (k) { return caches.delete(k); }));
    await self.registration.unregister();
    var cs = await self.clients.matchAll({ type: "window" });
    cs.forEach(function (c) { try { c.navigate("https://demo.foodallo.com/de/customer-app/"); } catch (x) {} });
  })());
});
