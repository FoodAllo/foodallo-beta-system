/* FoodAllo Customer App, English variant. Same logic as the file of the same name in beta/customer-app/; user-facing text in British English. */
/* Reads collections from the shared demo server (read only, fictional data).
 * Server address from the URL path: /en/customer-app/ reads /en/v1/ereignisse; /de/customer-app/ reads /v1/ereignisse (as the German app).
 * Active on https://foodallo.github.io (full address on https://demo.foodallo.com), on demo.foodallo.com, under /de/ or /en/ paths,
 * or with the localStorage test switch "foodallo.abgleich.server.test" = 1. Local development without a server makes no request. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FoodAlloAbgleich = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SERVER_GITHUB = "https://demo.foodallo.com/v1/ereignisse";
  var SERVER_GLEICHER_URSPRUNG = "/v1/ereignisse";
  var DEFAULT_LAND = "fr";
  function landAusPfad(win) {
    try {
      var m = /(?:^|\/)(de|en|fr)\/customer-app(?:\/|$)/.exec(win.location.pathname || "");
      return m ? m[1] : null;
    } catch (e) { return null; }
  }
  function pfadFuerLand(land) { return land === "de" ? "/v1/ereignisse" : "/" + land + "/v1/ereignisse"; }
  function serverUrl(win) {
    var p = pfadFuerLand(landAusPfad(win) || DEFAULT_LAND);
    try { return win.location.origin === "https://foodallo.github.io" ? "https://demo.foodallo.com" + p : p; } catch (e) { return p; }
  }
  var SCHEMA = "foodallo.abgleich.retail";
  var LOKAL_SCHLUESSEL = "foodallo.abgleich.retail.fr.v1";
  var INTERVALL_MS = 12000;
  /* Demo reset: GET .../v1/status returns "generation" (integer, starting at 1, separate per language). When it changes, the demo store was
     reset: server events, local redemptions and same-browser sync data of this app are discarded and everything is read again from the beginning (seit=0).
     If /status or "generation" is missing (older server), nothing changes. Storage keys are separate per language. */
  var LAND = "fr";
  var GENERATION_SCHLUESSEL = "foodallo.abgleich.generation." + LAND;
  var LOKALE_SCHLUESSEL = [LOKAL_SCHLUESSEL, "foodallo.retail.fr.ereignisse.v1"];
  function statusUrl(url) { return String(url).replace(/\/ereignisse(\?.*)?$/, "/status"); }

  function abgeholt(liste, ziel) {
    var summe = {}, gesehen = {}, storniert = {}, ausgaben = [];
    var ymd = String(ziel && ziel.periodeYmd || "");
    var perId = "FA-PER-" + ymd, gutPraefix = "FA-V-" + ymd + "-";
    function passt(x) {
      if (!x || !ziel || !ziel.haushaltId || x.haushalt_id !== ziel.haushaltId) return false;
      if (x.rezept_id) return false;
      var endung = function (e) { var g = String(x.gutschein_id || ""); return g.indexOf(gutPraefix) === 0 && g.slice(-e.length) === e; };
      var aufKarte = ziel.papierkarteIds && ziel.papierkarteIds.length && (ziel.papierkarteIds.indexOf(x.papierkarte_id) >= 0 || ziel.papierkarteIds.indexOf(x.alias_von) >= 0);
      if (ziel.artikelNur) {

        if (!aufKarte && !(ziel.gutscheinEndungen && ziel.gutscheinEndungen.some(endung))) return false;
      } else {
        if ((ziel.ohnePapierkarteIds && (ziel.ohnePapierkarteIds.indexOf(x.papierkarte_id) >= 0 || ziel.ohnePapierkarteIds.indexOf(x.alias_von) >= 0)) ||
            (ziel.ohneGutscheinEndungen && ziel.ohneGutscheinEndungen.some(endung))) return false;
      }
      if (ziel.papierkarteIds && ziel.papierkarteIds.length && x.papierkarte_id && ziel.papierkarteIds.indexOf(x.papierkarte_id) < 0
          && ziel.papierkarteIds.indexOf(x.alias_von) < 0) return false;
      return x.periode_id === perId || String(x.gutschein_id || "").indexOf(gutPraefix) === 0;
    }
    (liste || []).forEach(function (x) {
      if (!x || !x.ereignis_id || gesehen[x.ereignis_id]) return;
      gesehen[x.ereignis_id] = true;
      if (!passt(x)) return;
      if (x.typ === "storno") storniert[x.storno_von || x.buchung_id] = true;
      else if (x.typ === "ausgabe") ausgaben.push(x);
    });
    ausgaben.forEach(function (x) {
      if (x.buchung_id && storniert[x.buchung_id]) return;
      (x.positionen || []).forEach(function (p) {
        if (!p || p.artikel_id === "insulin") return;
        if (ziel.artikelNur ? ziel.artikelNur.indexOf(p.artikel_id) < 0 : p.artikel_id === "water") return;
        summe[p.artikel_id] = Math.round(((summe[p.artikel_id] || 0) + Number(p.menge || 0)) * 1000) / 1000;
      });
    });
    return summe;
  }

  function groesser(a, b) {
    var r = {};
    [a, b].forEach(function (m) { Object.keys(m || {}).forEach(function (k) { r[k] = Math.max(r[k] || 0, Number(m[k] || 0)); }); });
    return r;
  }

  function lokaleListe(storage) {
    try {
      var d = JSON.parse(storage.getItem(LOKAL_SCHLUESSEL) || "null");
      return d && d.schema === SCHEMA && d.version === 1 && Array.isArray(d.ereignisse) ? d.ereignisse : [];
    } catch (e) { return []; }
  }

  function leser(opts) {
    var win = opts.win, st = { aktiv: false, verbunden: false, stand: 0, liste: [], laeuft: false, neustart: false, generation: null, url: opts.url || serverUrl(win) };
    try {

      var h = win.location.hostname;
      var unterLand = landAusPfad(win) !== null;
      st.aktiv = win.location.origin === "https://foodallo.github.io" || h === "demo.foodallo.com" || unterLand || win.localStorage.getItem("foodallo.abgleich.server.test") === "1";
    } catch (e) { st.aktiv = false; }
    function melden() { if (opts.beiNeu) opts.beiNeu(); }
    function holeEreignisse() {
      return win.fetch(st.url + "?seit=" + st.stand, { cache: "no-store", credentials: "omit" })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (d) {
          st.laeuft = false;
          var vorher = st.verbunden; st.verbunden = true;
          if (!d || d.schema !== SCHEMA || d.version !== 1 || !Array.isArray(d.ereignisse)) return;
          var zurueckgesetzt = typeof d.stand === "number" && d.stand < st.stand && !st.neustart;
          if (zurueckgesetzt) {

            st.liste = []; st.stand = 0; st.neustart = true;
            st.laeuft = false;
            return holeEreignisse().then(function () { st.neustart = false; melden(); });
          }
          if (d.ereignisse.length) st.liste = st.liste.concat(d.ereignisse);
          if (typeof d.stand === "number") st.stand = d.stand;
          if (d.ereignisse.length || !vorher) melden();
          if (d.weitere) return holeEreignisse();
        }, function () {
          st.laeuft = false;
          if (st.verbunden) { st.verbunden = false; melden(); }
        });
    }
    function gespeicherteGeneration() {
      try {
        var v = win.localStorage.getItem(GENERATION_SCHLUESSEL);
        var n = v === null || v === "" ? NaN : Number(v);
        return isFinite(n) && Math.floor(n) === n ? n : null;
      } catch (e) { return null; }
    }
    function lokalesVerwerfen() {
      try { LOKALE_SCHLUESSEL.forEach(function (k) { win.localStorage.removeItem(k); }); } catch (e) { /* no storage: nothing to discard */ }
    }
    /* Read only: GET .../status. Resolves true when the demo store was reset (generation changed) and the local data was discarded. */
    function pruefeGeneration() {
      return Promise.resolve().then(function () { return win.fetch(statusUrl(st.url), { cache: "no-store", credentials: "omit" }); })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (d) {
          var g = d && typeof d.generation === "number" && isFinite(d.generation) && Math.floor(d.generation) === d.generation ? d.generation : null;
          if (g === null) return false;
          var bekannt = st.generation !== null ? st.generation : gespeicherteGeneration();
          st.generation = g;
          try { win.localStorage.setItem(GENERATION_SCHLUESSEL, String(g)); } catch (e) { /* ignore */ }
          if (bekannt === null || bekannt === g) return false;
          st.liste = []; st.stand = 0; st.neustart = false;
          lokalesVerwerfen();
          return true;
        }, function () { return false; });   /* /status missing or failing: keep reading as before, discard nothing */
    }
    function holen() {
      if (!st.aktiv || st.laeuft || typeof win.fetch !== "function") return Promise.resolve();
      st.laeuft = true;
      return pruefeGeneration().then(function (zurueck) {
        return holeEreignisse().then(function () { if (zurueck) melden(); });
      });
    }
    function starten() {
      holen();
      if (!st.aktiv) return;
      win.addEventListener("focus", holen);
      win.document.addEventListener("visibilitychange", function () { if (!win.document.hidden) holen(); });
      win.setInterval(function () { if (!win.document.hidden) holen(); }, INTERVALL_MS);
    }
    return { starten: starten, holen: holen, zustand: st };
  }

  return { statusUrl: statusUrl, GENERATION_SCHLUESSEL: GENERATION_SCHLUESSEL, LOKALE_SCHLUESSEL: LOKALE_SCHLUESSEL, abgeholt: abgeholt, groesser: groesser, lokaleListe: lokaleListe, leser: leser, serverUrl: serverUrl, landAusPfad: landAusPfad, pfadFuerLand: pfadFuerLand, SERVER_GITHUB: SERVER_GITHUB, SERVER_GLEICHER_URSPRUNG: SERVER_GLEICHER_URSPRUNG, INTERVALL_MS: INTERVALL_MS };
});
