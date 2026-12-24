/* Abgleich Retail App -> Desktopversion (Demo: nur auf diesem Gerät, gleicher Browser und gleiche Herkunft).
 * Format laut beta/data/ABGLEICH-RETAIL-DESKTOP.md: localStorage „foodallo.abgleich.retail.v1“ =
 * { schema: "foodallo.abgleich.retail", version: 1, ereignisse: [{ ereignis_id, typ: ausgabe|storno|wareneingang, zeit,
 *   ausgabestelle_id, kasse, buchung_id, gutschein_id, papierkarte_id, haushalt_id, periode_id, positionen[] }] }; seit 20.12.2026 auch typ bestandskorrektur (positionen[].menge = Änderung, auch negativ).
 * Signale: storage-Event und BroadcastChannel „foodallo-abgleich“. Die Desktopversion liest nur; gemeinsamer Log und
 * Datendateien bleiben unverändert. Doppelte ereignis_id zählen einmal; ein Storno hebt die Ausgabe mit derselben buchung_id auf. */
(function (global) {
  "use strict";
  var SCHLUESSEL = "foodallo.uk.abgleich.retail.v1", KANAL = "foodallo-uk-abgleich", SCHEMA = "foodallo.abgleich.retail", MARKE = "foodallo.uk.desktop.abgleich.generation.v1";
  function roh() { try { return global.localStorage.getItem(SCHLUESSEL) || ""; } catch (e) { return ""; } }
  /* Gemeinsamer Abgleich über den Demo-Server (fiktive Daten, beta/data/ABGLEICH-SERVER.md): nur auf https://foodallo.github.io
     (CORS); die Desktopversion liest nur. Ablauf je Takt: GET /v1/status; ist der Stand größer als der bekannte, GET
     /v1/ereignisse?seit=… (ist er kleiner, wurde die Demo-Datenbank zurückgesetzt: neu von vorn lesen). Takt etwa 12 s, dazu bei
     Fokus, online und beim Sichtbarwerden des Tabs; bei verstecktem Tab ruht die Abfrage. Zustand: verbunden, offline (Server
     nicht erreichbar oder Gerät ohne Netz: Rückfall im selben Browser) oder fehler (Server antwortet unbrauchbar).
     Server- und Browser-Einträge werden über ereignis_id zusammengeführt.
     Demowerte zurücksetzen: der Server führt je Sprache eine Generation (Feld „generation“ im Status). POST …/demo-zuruecksetzen mit
     {"bestaetigung":"ZURUECKSETZEN"} sichert den Bestand, beginnt neu und erhöht die Generation. Ändert sich die Generation (auch durch ein anderes
     Gerät), verwirft die Desktopversion den Serverstand und liest von seit=0; Einträge aus dem Browser-Speicher, die vor dem Zurücksetzen
     entstanden sind, zählen danach nicht mehr (Marke in diesem Browser). */
  /* Orte: auf https://foodallo.github.io (andere Herkunft, CORS) über die Adresse des Demo-Servers; auf jedem anderen Host, der die
     Desktopversion ausliefert (Demo-Server selbst, z. B. https://demo.foodallo.com, auch unter /de/ oder /en/, sowie sslip.io), über die
     relative Adresse /v1/… (gleicher Ursprung). Lokale Tests (localhost, 127.0.0.1, ::1, Datei) nur mit dem Testschalter. */
  var SERVER = "https://demo.foodallo.com/uk/v1", TAKT = 12000, ZEITLIMIT = 8000;
  var GITHUB = false, LOKAL = true;
  try {
    GITHUB = global.location.origin === "https://foodallo.github.io";
    LOKAL = !/^https?:$/.test(global.location.protocol) || /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0)$/.test(global.location.hostname);
    if (!GITHUB && !LOKAL) SERVER = "/uk/v1"; /* Ukrainian demo: own data set under /uk/v1/ */
  } catch (e) { /* Standardadresse */ }
  var srv = { generation: null, aktiv: false, zustand: "aus", verbunden: false, stand: 0, anzahl: 0, liste: [], laeuft: false, beiNeu: [], beiStatus: [], zuletzt: 0, fehler: "", versuche: 0 };
  try {
    srv.aktiv = GITHUB || !LOKAL || global.localStorage.getItem("foodallo.abgleich.server.test") === "1";
    var t = parseInt(global.localStorage.getItem("foodallo.abgleich.server.takt") || "", 10);
    if (srv.aktiv && global.localStorage.getItem("foodallo.abgleich.server.test") === "1" && t >= 500) TAKT = t; /* nur für Tests */
  } catch (e) { srv.aktiv = false; }
  if (srv.aktiv) srv.zustand = "start";
  function holeJson(pfad) {
    var ac = typeof global.AbortController === "function" ? new global.AbortController() : null, tm = ac ? global.setTimeout(function () { ac.abort(); }, ZEITLIMIT) : 0;
    return global.fetch(SERVER + pfad, { cache: "no-store", credentials: "omit", signal: ac ? ac.signal : undefined }).then(function (r) {
      if (tm) global.clearTimeout(tm);
      if (!r.ok) { var f = new Error("HTTP " + r.status); f.antwort = true; throw f; }
      return r.json().catch(function () { var f = new Error("некоректна відповідь"); f.antwort = true; throw f; });
    }, function (e) { if (tm) global.clearTimeout(tm); throw e; });
  }
  function melde(liste, daten) { liste.forEach(function (f) { try { f(daten); } catch (e) { /* Anzeige darf den Takt nicht stoppen */ } }); }
  function zustandSetzen(z, fehler, datenNeu) {
    var alt = srv.zustand; srv.zustand = z; srv.verbunden = z === "verbunden"; srv.fehler = fehler || "";
    melde(srv.beiStatus, { zustand: z, vorher: alt, zuletzt: srv.zuletzt, geaendert: alt !== z });
    if (datenNeu || alt !== z) melde(srv.beiNeu, { datenNeu: !!datenNeu, zustandNeu: alt !== z });
  }
  function marke() { try { var m = JSON.parse(global.localStorage.getItem(MARKE) || "null"); return m && typeof m.generation === "number" ? m : null; } catch (e) { return null; } }
  function markeSetzen(g, ab) { try { global.localStorage.setItem(MARKE, JSON.stringify({ generation: g, ab: ab || 0 })); } catch (e) { /* ohne Speicher: nur Serverstand verwerfen */ } }
  function neueGeneration(g, ab) { srv.liste = []; srv.stand = 0; srv.anzahl = 0; srv.generation = g; markeSetzen(g, ab); }
  function ereignisseHolen(neu) { /* seitenweise ab bekanntem Stand */
    return holeJson("/ereignisse?seit=" + srv.stand).then(function (d) {
      if (!d || d.schema !== SCHEMA || d.version !== 1 || !Array.isArray(d.ereignisse)) { var f = new Error("неочікуваний формат"); f.antwort = true; throw f; }
      if (d.ereignisse.length) { srv.liste = srv.liste.concat(d.ereignisse); neu.n += d.ereignisse.length; }
      if (typeof d.stand === "number") srv.stand = d.stand;
      return d.weitere && d.ereignisse.length ? ereignisseHolen(neu) : null;
    });
  }
  function serverHolen() {
    if (!srv.aktiv || srv.laeuft || typeof global.fetch !== "function") return;
    if (global.navigator && global.navigator.onLine === false) { zustandSetzen("offline", "пристрій без мережі"); return; }
    srv.laeuft = true; srv.versuche++;
    var neu = { n: 0, zurueck: false };
    holeJson("/status").then(function (st) {
      if (!st || st.schema !== SCHEMA || st.version !== 1 || typeof st.stand !== "number") { var f = new Error("неочікуваний формат"); f.antwort = true; throw f; }
      var g = typeof st.generation === "number" ? st.generation : null;
      if (g !== null) { /* Generation geändert (Demowerte zurückgesetzt, auch von einem anderen Gerät): Serverstand verwerfen, von vorn lesen */
        var m = srv.generation === null ? marke() : null, vorher = srv.generation !== null ? srv.generation : (m ? m.generation : g);
        if (srv.generation === null && !m) markeSetzen(g, 0);
        else if (vorher !== g) { neueGeneration(g, Date.now()); neu.zurueck = true; }
        srv.generation = g;
      }
      if (st.stand < srv.stand || (typeof st.anzahl === "number" && st.anzahl < srv.anzahl)) { srv.liste = []; srv.stand = 0; neu.zurueck = true; } /* Datenbank zurückgesetzt */
      srv.anzahl = typeof st.anzahl === "number" ? st.anzahl : srv.anzahl;
      return st.stand > srv.stand ? ereignisseHolen(neu) : null;
    }).then(function () {
      srv.laeuft = false; srv.zuletzt = Date.now(); zustandSetzen("verbunden", "", neu.n > 0 || neu.zurueck);
    }, function (e) {
      srv.laeuft = false; zustandSetzen(e && e.antwort ? "fehler" : "offline", e && e.antwort ? String(e.message) : "сервер недоступний", neu.zurueck);
    });
  }
  function ruht() { try { return !!global.document.hidden; } catch (e) { return false; } }
  function lies() {
    var d = null;
    try { d = JSON.parse(roh() || "null"); } catch (e) { d = null; }
    var liste = d && d.schema === SCHEMA && d.version === 1 && Array.isArray(d.ereignisse) ? d.ereignisse : [];
    var mk = marke(), ab = mk && mk.ab ? mk.ab : 0; /* nach einem Zurücksetzen: ältere Browser-Einträge verwerfen */
    if (ab) liste = liste.filter(function (x) { var t = x && x.zeit ? Date.parse(x.zeit) : NaN; return isNaN(t) || t >= ab; });
    if (srv.liste.length) liste = srv.liste.concat(liste);
    var gesehen = {}, storniert = {}, ausgaben = [], wareneingaenge = [], korrekturen = [];
    liste.forEach(function (x) {
      if (!x || !x.ereignis_id || gesehen[x.ereignis_id]) return;
      gesehen[x.ereignis_id] = true;
      if (x.typ === "storno") { storniert[x.storno_von || x.buchung_id] = true; } /* Retail-Oberfläche: storno_von = buchung_id der Ausgabe */
      else if (x.typ === "ausgabe") ausgaben.push(x);
      else if (x.typ === "wareneingang") wareneingaenge.push(x);
      else if (x.typ === "bestandskorrektur") { /* Mengenänderung (positiv oder negativ) aus der Bestandskorrektur der Retail App */
        /* Kartenstufe (Artikelkennung „kartenstufe“, seit 23.12.2026) ist keine Ware: nicht in Bestände, Ausgaben, Engpässe einrechnen.
           Die Kartenstufe selbst liest den Eintrag weiter aus dem Speicher (../kartenstufe.js bzw. ../../kartenstufe.js). */
        var pos = Array.isArray(x.positionen) ? x.positionen.filter(function (q) { return !(q && q.artikel_id === "kartenstufe"); }) : x.positionen;
        if (!Array.isArray(x.positionen) || pos.length) { if (Array.isArray(x.positionen) && pos.length !== x.positionen.length) { var kx = {}; Object.keys(x).forEach(function (f) { kx[f] = x[f]; }); kx.positionen = pos; x = kx; } korrekturen.push(x); }
      }
    });
    return { ausgaben: ausgaben.filter(function (x) { return !storniert[x.buchung_id]; }), wareneingaenge: wareneingaenge, korrekturen: korrekturen };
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
      global.addEventListener("focus", serverHolen); global.addEventListener("online", serverHolen);
      global.document.addEventListener("visibilitychange", function () { if (!ruht()) serverHolen(); });
      global.setInterval(function () { if (!ruht()) serverHolen(); }, TAKT);
    }
  }
  /* Anzeige des Abgleichzustands (ohne Neuaufbau der Ansicht): fn({ zustand, zuletzt, geaendert }) */
  function beobachteStatus(fn) { srv.beiStatus.push(fn); fn({ zustand: srv.zustand, vorher: srv.zustand, zuletzt: srv.zuletzt, geaendert: true }); }
  /* Demowerte auf dem Server zurücksetzen (nur nach Bestätigung durch die Oberfläche). Ergebnis: { generation, zeit (ms), uhr (ISO) };
     Fehler: { art: "inaktiv" | "offline" | "http", status, wartezeit (Sekunden, bei 429), meldung } */
  function zuruecksetzen() {
    return new Promise(function (ok, fehl) {
      if (!srv.aktiv || typeof global.fetch !== "function") return fehl({ art: "inaktiv", meldung: "синхронізація із сервером неактивна" });
      if (global.navigator && global.navigator.onLine === false) return fehl({ art: "offline", meldung: "пристрій без мережі" });
      var ac = typeof global.AbortController === "function" ? new global.AbortController() : null, tm = ac ? global.setTimeout(function () { ac.abort(); }, 20000) : 0;
      global.fetch(SERVER + "/demo-zuruecksetzen", { method: "POST", cache: "no-store", credentials: "omit", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bestaetigung: "ZURUECKSETZEN" }), signal: ac ? ac.signal : undefined }).then(function (r) {
        if (tm) global.clearTimeout(tm);
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.status === 200 && j && typeof j.generation === "number") {
            var t = Date.parse(j.zurueckgesetzt_um); if (isNaN(t)) t = Date.now();
            neueGeneration(j.generation, t); srv.zuletzt = Date.now(); zustandSetzen("verbunden", "", true);
            return ok({ generation: j.generation, zeit: t, uhr: j.zurueckgesetzt_um || "" });
          }
          var w = parseInt(r.headers.get("Retry-After") || (j && j.wiederholen_in_sekunden), 10);
          fehl({ art: "http", status: r.status, wartezeit: r.status === 429 && w > 0 ? w : 0, meldung: (j && j.fehler) || ("HTTP " + r.status) });
        });
      }, function (e) { if (tm) global.clearTimeout(tm); fehl({ art: "offline", meldung: e && e.message ? String(e.message) : "сервер недоступний" }); });
    });
  }
  function server() { return { generation: srv.generation, ort: SERVER.charAt(0) === "/" ? "те саме джерело" : "github.io", aktiv: srv.aktiv, zustand: srv.zustand, verbunden: srv.verbunden, stand: srv.stand, anzahl: srv.liste.length, zuletzt: srv.zuletzt, fehler: srv.fehler, takt: TAKT, versuche: srv.versuche, url: SERVER.charAt(0) === "/" ? global.location.origin + SERVER : SERVER }; }
  serverHolen();
  global.FOODALLO_ABGLEICH = { SCHLUESSEL: SCHLUESSEL, lies: lies, beobachte: beobachte, beobachteStatus: beobachteStatus, server: server, serverListe: function () { return srv.liste.slice(); }, holen: serverHolen, zuruecksetzen: zuruecksetzen };
})(window);
