/**
 * FoodAllo – Kartenstufen der Lebensmittelkarte, Sprachfassung en (Übertragung des deutschen Stands 19641a5, 24.12.2026).
 * Stufe 1 (Standard): rationierte Warengruppen bis zur Höchstmenge kaufen und bezahlen.
 * Stufe 2: rationierte Warengruppen unentgeltlich gegen den Gutschein, bis zum zugeteilten Bezug.
 * Nicht rationierte Waren bleiben in beiden Stufen käuflich.
 *
 * Übertragung über den bestehenden Abgleich (foodallo.abgleich.retail, Version 1), ohne Serveränderung:
 * Die Desktopversion (oberste Ebene) hängt einen Eintrag vom Typ „bestandskorrektur“ mit quelle „desktop“ und der Artikelkennung
 * „kartenstufe“ an; menge 1 = Stufe 1, menge 2 = Stufe 2. Bestandskorrekturen wirken nur auf vorhandene Bestände dieser Ware,
 * „kartenstufe“ ist keine Ware, daher bleibt jeder Bestand unverändert. Ohne Eintrag gilt Stufe 1.
 *
 * Anders als in der deutschen Demo haben Customer App, Retail App und Desktop dieser Sprache im selben Browser getrennte
 * Speicher-Schlüssel. Der Desktop schreibt die Umschaltung deshalb in alle drei Schlüssel dieser Sprache; gelesen werden alle drei
 * sowie der Lesestand anderer Geräte der Retail App und die Serverliste des Desktops. Server: eigener Datenbestand /en/v1/.
 * Die deutsche Demo (beta/kartenstufe.js) und die anderen Sprachen bleiben davon unberührt.
 * Maßgeblich ist der letzte Eintrag in der Reihenfolge: Server-Lesestände, dann Einträge im selben Browser.
 */
(function (global) {
  "use strict";
  var LANG = "en";
  var ARTIKEL = "kartenstufe", TYP = "bestandskorrektur", STELLE = "FA-R-14729140-0001";
  var LOKAL = ["foodallo." + LANG + ".abgleich.retail.v1", "foodallo.abgleich.retail.v1." + LANG, "foodallo.abgleich.retail." + LANG + ".v1"];
  var FREMD = "foodallo.abgleich.retail.fremd.v1." + LANG;
  var KANAELE = ["foodallo-" + LANG + "-abgleich", "foodallo-abgleich-" + LANG];
  var OFFEN = "foodallo." + LANG + ".kartenstufe.offen.v1";
  var SCHEMA = "foodallo.abgleich.retail";

  function lesenJson(k) { try { return JSON.parse(global.localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function liste(k) { var d = lesenJson(k); return d && Array.isArray(d.ereignisse) ? d.ereignisse : []; }
  function istStufe(x) {
    if (!x || x.typ !== TYP || !Array.isArray(x.positionen)) return 0;
    for (var i = 0; i < x.positionen.length; i++) {
      var q = x.positionen[i];
      if (q && q.artikel_id === ARTIKEL) { var m = Math.round(Number(q.menge)); return m === 2 ? 2 : (m === 1 ? 1 : 0); }
    }
    return 0;
  }
  function serverListen(extra) {
    var l = [liste(FREMD)];
    (extra || []).forEach(function (x) { if (Array.isArray(x)) l.push(x); });
    try { if (global.FOODALLO_ABGLEICH && typeof global.FOODALLO_ABGLEICH.serverListe === "function") l.push(global.FOODALLO_ABGLEICH.serverListe()); } catch (e) { /* */ }
    return l;
  }
  function aktuell(extra) {
    var stufe = 1, gesehen = {};
    serverListen(extra).forEach(function (l) {
      l.forEach(function (x) { if (!x || !x.ereignis_id || gesehen[x.ereignis_id]) return; gesehen[x.ereignis_id] = true; var s = istStufe(x); if (s) stufe = s; });
    });
    LOKAL.forEach(function (k) {
      liste(k).forEach(function (x) { if (!x || !x.ereignis_id || gesehen[x.ereignis_id]) return; gesehen[x.ereignis_id] = true; var s = istStufe(x); if (s) stufe = s; });
    });
    return stufe;
  }
  function zeitJetzt() {
    var d = new Date(), o = -d.getTimezoneOffset(), z = function (n) { return (n < 10 ? "0" : "") + n; };
    var lok = new Date(d.getTime() + o * 60000).toISOString().slice(0, 19);
    return lok + (o >= 0 ? "+" : "-") + z(Math.floor(Math.abs(o) / 60)) + ":" + z(Math.abs(o) % 60);
  }
  function eintrag(stufe) {
    var id = "FA-KS-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 8).toUpperCase();
    return { ereignis_id: id, typ: TYP, zeit: zeitJetzt(), ausgabestelle_id: STELLE, kasse: null, quelle: "desktop",
      gutschein_id: null, papierkarte_id: null, haushalt_id: null, periode_id: null,
      positionen: [{ artikel_id: ARTIKEL, menge: stufe === 2 ? 2 : 1, einheit: null }], demo: true };
  }
  /* Eintrag in die Speicher-Schlüssel der drei Apps dieser Sprache (gleicher Browser: Customer, Retail, Desktop sehen ihn sofort) */
  function lokalAnhaengen(x) {
    LOKAL.forEach(function (k) {
      var d = lesenJson(k);
      if (!d || d.schema !== SCHEMA || !Array.isArray(d.ereignisse)) d = { schema: SCHEMA, version: 1, aktualisiert: null, ereignisse: [] };
      if (d.ereignisse.some(function (e) { return e && e.ereignis_id === x.ereignis_id; })) return;
      d.ereignisse.push(x); d.aktualisiert = x.zeit;
      try { global.localStorage.setItem(k, JSON.stringify(d)); } catch (e) { /* */ }
      KANAELE.forEach(function (name) {
        try { if (typeof global.BroadcastChannel === "function") { var c = new global.BroadcastChannel(name); c.postMessage({ schema: SCHEMA, version: 1, schluessel: k, neu: [x], anzahl: d.ereignisse.length }); c.close(); } } catch (e) { /* */ }
      });
    });
  }
  function offenLesen() { var d = lesenJson(OFFEN); return Array.isArray(d) ? d : []; }
  function offenSchreiben(l) { try { global.localStorage.setItem(OFFEN, JSON.stringify(l)); } catch (e) { /* */ } }
  /* Server-Adresse wie die Desktopversion dieser Sprache: github.io über demo.foodallo.com/en/v1, sonst gleicher Ursprung /en/v1; lokal nur mit Testschalter */
  function serverBasis() {
    try {
      var o = global.location.origin, h = global.location.hostname;
      if (o === "https://foodallo.github.io") return "https://demo.foodallo.com/" + LANG + "/v1";
      var lokal = !/^https?:$/.test(global.location.protocol) || /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0)$/.test(h);
      if (lokal) return global.localStorage.getItem("foodallo.abgleich.server.test") === "1" ? "https://demo.foodallo.com/" + LANG + "/v1" : null;
      return "/" + LANG + "/v1";
    } catch (e) { return null; }
  }
  var sendet = false;
  function senden() {
    var offen = offenLesen();
    if (!offen.length) return Promise.resolve("gesendet");
    var b = serverBasis();
    if (b === null || typeof global.fetch !== "function" || sendet) return Promise.resolve(b === null ? "aus" : "offen");
    sendet = true;
    return global.fetch(b + "/ereignisse", { method: "POST", cache: "no-store", credentials: "omit", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ schema: SCHEMA, version: 1, ereignisse: offen.slice(0, 100) }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) {
        sendet = false;
        var ok = {};
        ((j && j.angenommen) || []).concat((j && j.doppelt) || []).forEach(function (id) { ok[id] = true; });
        offenSchreiben(offenLesen().filter(function (x) { return !ok[x.ereignis_id]; }));
        return offenLesen().length ? "offen" : "gesendet";
      }); }, function () { sendet = false; return "offen"; });
  }
  function setzen(stufe) {
    var x = eintrag(stufe);
    lokalAnhaengen(x);
    offenSchreiben(offenLesen().concat([x]));
    return senden().then(function (r) { return { eintrag: x, server: r }; });
  }
  function nachsenden() { return offenLesen().length ? senden() : Promise.resolve("gesendet"); }
  function offen() { return offenLesen().length; }

  function beobachten(fn) {
    var letzt = aktuell();
    function pruefe() { var s = aktuell(); if (s !== letzt) { letzt = s; fn(s); } }
    global.addEventListener("storage", pruefe);
    global.addEventListener("focus", pruefe);
    global.document.addEventListener("visibilitychange", function () { if (!global.document.hidden) pruefe(); });
    KANAELE.forEach(function (name) { try { if (typeof global.BroadcastChannel === "function") new global.BroadcastChannel(name).onmessage = function () { pruefe(); }; } catch (e) { /* */ } });
    global.setInterval(pruefe, 3000);
    return pruefe;
  }

  global.FoodAlloKartenstufe = { ARTIKEL: ARTIKEL, LANG: LANG, aktuell: aktuell, istStufe: istStufe, setzen: setzen, nachsenden: nachsenden, offen: offen, beobachten: beobachten, serverBasis: serverBasis };
})(window);
