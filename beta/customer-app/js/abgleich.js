/**
 * FoodAllo Customer App — Abholungen vom gemeinsamen Demo-Server lesen (nur Lesen, fiktive Daten).
 * Schnittstelle: beta/data/ABGLEICH-SERVER.md (GET /v1/ereignisse?seit=<stand>), Format: beta/data/ABGLEICH-RETAIL-DESKTOP.md.
 * Aktiv nur auf https://foodallo.github.io (CORS des Servers) oder mit localStorage „foodallo.abgleich.server.test“ = 1 (lokale Tests
 * mit simuliertem Server). Ohne Verbindung verhält sich die App wie bisher (Abgleich im selben Browser).
 * Die Customer App schreibt nie zum Server und nie in den gemeinsamen Log.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FoodAlloAbgleich = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* Adresse des Demo-Servers: auf https://foodallo.github.io die volle Adresse https://demo.foodallo.com/v1/ereignisse (CORS dort für
     github.io erlaubt), auf jedem anderen Host (z. B. https://demo.foodallo.com/de/customer-app/) gleicher Ursprung, relativ /v1/ereignisse. */
  var SERVER_GITHUB = "https://demo.foodallo.com/v1/ereignisse";
  var SERVER_GLEICHER_URSPRUNG = "/v1/ereignisse";
  function serverUrl(win) {
    try { return win.location.origin === "https://foodallo.github.io" ? SERVER_GITHUB : SERVER_GLEICHER_URSPRUNG; } catch (e) { return SERVER_GLEICHER_URSPRUNG; }
  }
  var SCHEMA = "foodallo.abgleich.retail";
  var LOKAL_SCHLUESSEL = "foodallo.abgleich.retail.v1";
  var INTERVALL_MS = 12000;
  /* Demo-Reset: GET .../v1/status liefert "generation" (ganze Zahl, ab 1, je Sprache getrennt). Ändert sie sich, wurde der Demo-Speicher
     zurückgesetzt: Server-Ereignisse, lokale Einlösungen und Abgleich im selben Browser dieser App werden verworfen, alles ab seit=0 neu gelesen.
     Fehlt /status oder "generation" (älterer Server), bleibt alles wie bisher. Schlüssel je Sprache getrennt. */
  var LAND = "de";
  var GENERATION_SCHLUESSEL = "foodallo.abgleich.generation." + LAND;
  var LOKALE_SCHLUESSEL = [LOKAL_SCHLUESSEL, "foodallo.retail.ereignisse.v1"];
  function statusUrl(url) { return String(url).replace(/\/ereignisse(\?.*)?$/, "/status"); }

  /** Mengen je Artikel, die für einen Haushalt in einer Woche abgeholt wurden (ohne Trinkwasser und Insulin).
   *  liste: Einträge im Format foodallo.abgleich.retail (Server und/oder Browser, doppelte ereignis_id zählen einmal).
   *  ziel: { haushaltId, papierkarteIds?: [..], gutscheinId?, periodeYmd: "20261207" }
   *  Ein Eintrag gehört zur Karte, wenn haushalt_id passt UND die Woche passt (periode_id FA-PER-<Montag> oder gutschein_id
   *  FA-V-<Montag>-…). Gutscheine mit Rezept (Insulin) und Trinkwasser-Zusatzkarten zählen nicht.
   *  Ein Storno (storno_von oder buchung_id) hebt die Ausgabe mit derselben buchung_id auf, auch wenn es vor ihr eintrifft. */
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
        /* Zusatzkarte Trinkwasser: nur Einträge dieser Karte (gescannte papierkarte_id oder Gutschein -000227), keine Zuordnung über den Haushalt allein */
        if (!aufKarte && !(ziel.gutscheinEndungen && ziel.gutscheinEndungen.some(endung))) return false;
      } else {
        if ((ziel.ohnePapierkarteIds && (ziel.ohnePapierkarteIds.indexOf(x.papierkarte_id) >= 0 || ziel.ohnePapierkarteIds.indexOf(x.alias_von) >= 0)) ||
            (ziel.ohneGutscheinEndungen && ziel.ohneGutscheinEndungen.some(endung))) return false;   /* reguläre Karte: Einträge der Zusatzkarte zählen dort nicht */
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

  /** Zwei Quellen derselben Einlösungen (Server und Browser): je Artikel der größere Wert, nie die Summe (kein Doppelzählen). */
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

  /** Server-Leser. opts: { win, url?, beiNeu: function } — win = window (oder Attrappe im Test). */
  function leser(opts) {
    var win = opts.win, st = { aktiv: false, verbunden: false, stand: 0, liste: [], laeuft: false, neustart: false, generation: null, url: opts.url || serverUrl(win) };
    try {
      /* Auf https://foodallo.github.io immer (CORS); auf anderen Hosts nur auf dem Demo-Server selbst (gleicher Ursprung) oder mit Testschalter.
         Lokale Entwicklung ohne Server bleibt wie bisher ohne Abruf. */
      var h = win.location.hostname;
      var unterDe = false;
      try { unterDe = /^\/de\//.test(win.location.pathname); } catch (e) { unterDe = false; }
      st.aktiv = win.location.origin === "https://foodallo.github.io" || h === "demo.foodallo.com" || unterDe || win.localStorage.getItem("foodallo.abgleich.server.test") === "1";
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
            /* Server-Stand kleiner als zuletzt gelesen (Demo-Speicher neu aufgesetzt): alles ab 0 neu lesen */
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
          if (st.verbunden) { st.verbunden = false; melden(); }   // Server weg: Anzeige wie bisher aus dem Browser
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
      try { LOKALE_SCHLUESSEL.forEach(function (k) { win.localStorage.removeItem(k); }); } catch (e) { /* kein Speicher: nichts zu verwerfen */ }
    }
    /* Nur Lesen: GET .../status. Gibt true zurück, wenn der Demo-Speicher zurückgesetzt wurde (Generation geändert) und die Anzeige neu aufgebaut wurde. */
    function pruefeGeneration() {
      return Promise.resolve().then(function () { return win.fetch(statusUrl(st.url), { cache: "no-store", credentials: "omit" }); })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (d) {
          var g = d && typeof d.generation === "number" && isFinite(d.generation) && Math.floor(d.generation) === d.generation ? d.generation : null;
          if (g === null) return false;
          var bekannt = st.generation !== null ? st.generation : gespeicherteGeneration();
          st.generation = g;
          try { win.localStorage.setItem(GENERATION_SCHLUESSEL, String(g)); } catch (e) { /* ignorieren */ }
          if (bekannt === null || bekannt === g) return false;
          st.liste = []; st.stand = 0; st.neustart = false;
          lokalesVerwerfen();
          return true;
        }, function () { return false; });   /* /status fehlt oder Fehler: wie bisher weiterlesen, nichts verwerfen */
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

  return { statusUrl: statusUrl, GENERATION_SCHLUESSEL: GENERATION_SCHLUESSEL, LOKALE_SCHLUESSEL: LOKALE_SCHLUESSEL, abgeholt: abgeholt, groesser: groesser, lokaleListe: lokaleListe, leser: leser, serverUrl: serverUrl, SERVER_GITHUB: SERVER_GITHUB, SERVER_GLEICHER_URSPRUNG: SERVER_GLEICHER_URSPRUNG, INTERVALL_MS: INTERVALL_MS };
});
