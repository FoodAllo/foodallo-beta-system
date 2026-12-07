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

  var SERVER = "https://128-140-40-181.sslip.io/v1/ereignisse";
  var SCHEMA = "foodallo.abgleich.retail";
  var LOKAL_SCHLUESSEL = "foodallo.abgleich.retail.v1";
  var INTERVALL_MS = 12000;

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
    var win = opts.win, st = { aktiv: false, verbunden: false, stand: 0, liste: [], laeuft: false, url: opts.url || SERVER };
    try {
      st.aktiv = win.location.origin === "https://foodallo.github.io" || win.localStorage.getItem("foodallo.abgleich.server.test") === "1";
    } catch (e) { st.aktiv = false; }
    function melden() { if (opts.beiNeu) opts.beiNeu(); }
    function holen() {
      if (!st.aktiv || st.laeuft || typeof win.fetch !== "function") return Promise.resolve();
      st.laeuft = true;
      return win.fetch(st.url + "?seit=" + st.stand, { cache: "no-store", credentials: "omit" })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (d) {
          st.laeuft = false;
          var vorher = st.verbunden; st.verbunden = true;
          if (!d || d.schema !== SCHEMA || d.version !== 1 || !Array.isArray(d.ereignisse)) return;
          if (d.ereignisse.length) st.liste = st.liste.concat(d.ereignisse);
          if (typeof d.stand === "number") st.stand = d.stand;
          if (d.ereignisse.length || !vorher) melden();
          if (d.weitere) return holen();
        }, function () {
          st.laeuft = false;
          if (st.verbunden) { st.verbunden = false; melden(); }   // Server weg: Anzeige wie bisher aus dem Browser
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

  return { abgeholt: abgeholt, groesser: groesser, lokaleListe: lokaleListe, leser: leser, SERVER: SERVER, INTERVALL_MS: INTERVALL_MS };
});
