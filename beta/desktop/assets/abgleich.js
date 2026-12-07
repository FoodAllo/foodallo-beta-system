/* Abgleich Retail App -> Desktopversion (Demo: nur auf diesem Gerät, gleicher Browser und gleiche Herkunft).
 * Format laut beta/data/ABGLEICH-RETAIL-DESKTOP.md: localStorage „foodallo.abgleich.retail.v1“ =
 * { schema: "foodallo.abgleich.retail", version: 1, ereignisse: [{ ereignis_id, typ: ausgabe|storno|wareneingang, zeit,
 *   ausgabestelle_id, kasse, buchung_id, gutschein_id, papierkarte_id, haushalt_id, periode_id, positionen[] }] }.
 * Signale: storage-Event und BroadcastChannel „foodallo-abgleich“. Die Desktopversion liest nur; gemeinsamer Log und
 * Datendateien bleiben unverändert. Doppelte ereignis_id zählen einmal; ein Storno hebt die Ausgabe mit derselben buchung_id auf. */
(function (global) {
  "use strict";
  var SCHLUESSEL = "foodallo.abgleich.retail.v1", KANAL = "foodallo-abgleich", SCHEMA = "foodallo.abgleich.retail";
  function roh() { try { return global.localStorage.getItem(SCHLUESSEL) || ""; } catch (e) { return ""; } }
  /* Gemeinsamer Abgleich über den Demo-Server (fiktive Daten, beta/data/ABGLEICH-SERVER.md): nur auf https://foodallo.github.io
     (CORS); die Desktopversion liest nur (GET /v1/ereignisse?seit=…). Ist der Server nicht erreichbar, bleibt der Abgleich
     im selben Browser (localStorage oben) als Rückfall. Server- und Browser-Einträge werden über ereignis_id zusammengeführt. */
  var SERVER = "https://128-140-40-181.sslip.io/v1/ereignisse";
  var srv = { aktiv: false, verbunden: false, stand: 0, liste: [], laeuft: false, beiNeu: [] };
  try { srv.aktiv = global.location.origin === "https://foodallo.github.io" || global.localStorage.getItem("foodallo.abgleich.server.test") === "1"; } catch (e) { srv.aktiv = false; }
  function serverHolen() {
    if (!srv.aktiv || srv.laeuft || typeof global.fetch !== "function") return;
    srv.laeuft = true;
    global.fetch(SERVER + "?seit=" + srv.stand, { cache: "no-store", credentials: "omit" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (d) {
        srv.laeuft = false; var vorher = srv.verbunden; srv.verbunden = true;
        if (!d || d.schema !== SCHEMA || d.version !== 1 || !Array.isArray(d.ereignisse)) return;
        if (d.ereignisse.length) srv.liste = srv.liste.concat(d.ereignisse);
        if (typeof d.stand === "number") srv.stand = d.stand;
        if (d.ereignisse.length || !vorher) srv.beiNeu.forEach(function (f) { f(); });
        if (d.weitere) serverHolen();
      }, function () { srv.laeuft = false; if (srv.verbunden) { srv.verbunden = false; srv.beiNeu.forEach(function (f) { f(); }); } });
  }
  function lies() {
    var d = null;
    try { d = JSON.parse(roh() || "null"); } catch (e) { d = null; }
    var liste = d && d.schema === SCHEMA && d.version === 1 && Array.isArray(d.ereignisse) ? d.ereignisse : [];
    if (srv.liste.length) liste = srv.liste.concat(liste);
    var gesehen = {}, storniert = {}, ausgaben = [], wareneingaenge = [];
    liste.forEach(function (x) {
      if (!x || !x.ereignis_id || gesehen[x.ereignis_id]) return;
      gesehen[x.ereignis_id] = true;
      if (x.typ === "storno") { storniert[x.storno_von || x.buchung_id] = true; } /* Retail-Oberfläche: storno_von = buchung_id der Ausgabe */
      else if (x.typ === "ausgabe") ausgaben.push(x);
      else if (x.typ === "wareneingang") wareneingaenge.push(x);
    });
    return { ausgaben: ausgaben.filter(function (x) { return !storniert[x.buchung_id]; }), wareneingaenge: wareneingaenge };
  }
  /* Bei neuen Retail-Einträgen (storage-Event, BroadcastChannel, Fokus) neu anzeigen, wenn sich der Speicher geändert hat */
  function beobachte(neu) {
    var letzt = roh();
    function pruefe() { var r = roh(); if (r !== letzt) { letzt = r; neu(); } }
    global.addEventListener("storage", function (ev) { if (ev.key === SCHLUESSEL) pruefe(); });
    global.addEventListener("focus", pruefe);
    global.document.addEventListener("visibilitychange", function () { if (!global.document.hidden) pruefe(); });
    if (typeof global.BroadcastChannel === "function") new global.BroadcastChannel(KANAL).onmessage = function (m) { if (m.data && m.data.schema === SCHEMA) pruefe(); };
    if (srv.aktiv) {
      srv.beiNeu.push(neu);
      global.addEventListener("focus", serverHolen);
      global.document.addEventListener("visibilitychange", function () { if (!global.document.hidden) serverHolen(); });
      global.setInterval(function () { if (!global.document.hidden) serverHolen(); }, 15000);
    }
  }
  function server() { return { aktiv: srv.aktiv, verbunden: srv.verbunden, stand: srv.stand, anzahl: srv.liste.length, url: SERVER }; }
  serverHolen();
  global.FOODALLO_ABGLEICH = { SCHLUESSEL: SCHLUESSEL, lies: lies, beobachte: beobachte, server: server, holen: serverHolen };
})(window);
