/**
 * FoodAllo Customer App — Bürgeroberfläche (Beta).
 * Lokal, kein Versand, kein Deploy. Die Oberfläche zeigt keine internen IDs.
 * IDENTITY_VERIFIED schreibt nur die Desktopversion (Meldebehörde);
 * diese App schreibt PERSON_REGISTERED und liest den gemeinsamen Log.
 */
(function () {
  "use strict";

  var V = window.FoodAlloVoucher;
  var Store = window.FoodAlloStore;
  var UI = window.FoodAlloUI;
  var Reg = window.FoodAlloMelderegister;
  var DemoKarte = window.FoodAlloDemoKarte;
  var Abgleich = window.FoodAlloAbgleich;
  var abgleichLeser = null;
  var state = {
    artikel: [],
    stellen: [],
    personen: [],
    haushalte: [],
    rezepte: [],
    bestaende: [],
    referenz: null,
    pins: {},
    einloesungVorlage: [],
    sharedVouchers: [],
    ereignisse: [],
    stellenQuelle: null,
    logQuelle: null,
    datenHinweis: [],
    melderegister: null,
    demoKarte: null,
    anzeige: null,
    anzeigeStand: null,
    ready: false
  };

  // Lokale Desktop-Simulation abgeschaltet: IDENTITY_VERIFIED und Störungen nur aus dem gemeinsamen Log.
  var USE_LOCAL_DESKTOP_SIM = false;

  var STELLEN_PFAde = [
    "./kern/stammdaten-ausgabestellen.json",
    "./kern/stammdaten-ausgabestellen.json"
  ];
  var LOG_PFAde = [
    "./data/ereignislog.jsonl",
    "./data/ereignislog.jsonl"
  ];
  var REGISTER_PFAde = [
    "./desktop/assets/melderegister.js",
    "./desktop/assets/melderegister.js"
  ];

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }
  function $all(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDe(n, einheit) {
    if (n === null || n === undefined) return "offen";
    var s = Number(n).toLocaleString("de-DE", { maximumFractionDigits: 2, minimumFractionDigits: 0 });
    return einheit ? s + " " + einheit : s;
  }

  function formatDateDe(isoDate) {
    var m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return isoDate;
    return m[3] + "." + m[2] + "." + m[1];
  }

  function artikelById(id) {
    return state.artikel.find(function (a) { return a.artikel_id === id; }) || { artikel_id: id, bezeichnung_de: id, einheit: "" };
  }

  async function loadJson(path) {
    var res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error("Konnte " + path + " nicht laden (" + res.status + ")");
    return res.json();
  }

  async function loadText(path) {
    var res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error("Konnte " + path + " nicht laden (" + res.status + ")");
    return res.text();
  }

  function parseJsonl(text) {
    return String(text || "").split(/\r?\n/).filter(function (line) {
      return line && line.trim();
    }).map(function (line) { return JSON.parse(line); });
  }

  async function loadFirst(paths, kind) {
    var last = null;
    for (var i = 0; i < paths.length; i++) {
      try {
        if (kind === "jsonl") {
          return { path: paths[i], data: parseJsonl(await loadText(paths[i])) };
        }
        return { path: paths[i], data: await loadJson(paths[i]) };
      } catch (e) {
        last = e;
      }
    }
    if (kind === "jsonl" && typeof window !== "undefined" && window.EREIGNISLOG) {
      var raw = window.EREIGNISLOG;
      return { path: "window.EREIGNISLOG", data: Array.isArray(raw) ? raw : parseJsonl(String(raw)) };
    }
    throw last || new Error("Keine der Quellen erreichbar: " + paths.join(", "));
  }

  function ausgabestellenListe(pack) {
    if (Array.isArray(pack)) return pack;
    if (pack && Array.isArray(pack.ausgabestellen)) return pack.ausgabestellen;
    return [];
  }

  function mergeEreignisse() {
    var seen = {};
    var out = [];
    var lists = [];
    for (var i = 0; i < arguments.length; i++) lists.push(arguments[i] || []);
    lists.forEach(function (list) {
      list.forEach(function (e) {
        if (!e || !e.ereignis_id || seen[e.ereignis_id]) return;
        seen[e.ereignis_id] = true;
        out.push(e);
      });
    });
    // Reihenfolge der Eingabelisten beibehalten (Logreihenfolge), kein Umsortieren nach Zeit.
    return out;
  }

  function personIdAusEreignis(e) {
    if (!e || !e.payload) return null;
    if (e.payload.person_id) return e.payload.person_id;
    if (e.payload.person && e.payload.person.person_id) return e.payload.person.person_id;
    return null;
  }

  /** Semantischer Schlüssel, damit Ereignisse im gemeinsamen Log die lokale Simulation verdrängen. */
  function ereignisSchluessel(e) {
    if (!e || !e.typ) return null;
    var pid = personIdAusEreignis(e);
    if ((e.typ === "IDENTITY_VERIFIED" || e.typ === "PERSON_VERIFIED" || e.typ === "PERSON_REGISTERED") && pid) {
      // PERSON_VERIFIED und IDENTITY_VERIFIED betreffen dieselbe Feststellung.
      // PERSON_REGISTERED: auch quelle_system=desktop (V15, payload.kanal=papier) lesen.
      var typKey = (e.typ === "PERSON_VERIFIED") ? "IDENTITY_VERIFIED" : e.typ;
      return typKey + ":" + pid;
    }
    if (e.typ === "VOUCHER_ISSUED" && e.payload && e.payload.gutschein && e.payload.gutschein.gutschein_id) {
      return "VOUCHER_ISSUED:" + e.payload.gutschein.gutschein_id;
    }
    if (e.payload && e.payload.stoerung_id && String(e.typ).indexOf("SUPPLY_DISRUPTION") === 0) {
      return e.typ + ":" + e.payload.stoerung_id;
    }
    return e.ereignis_id || null;
  }

  function simOhneLogDuplikate(geteilt, sim) {
    var covered = {};
    (geteilt || []).forEach(function (e) {
      var k = ereignisSchluessel(e);
      if (k) covered[k] = true;
    });
    return (sim || []).filter(function (e) {
      var k = ereignisSchluessel(e);
      return !k || !covered[k];
    });
  }

  /* Laufende Woche (Entscheidung David): Gutscheine, Einlösungen und Störungen aus dem Log werden nur zur
     Laufzeit auf die laufende Woche abgebildet (js/woche.js). Der Log selbst bleibt unverändert. */
  function wochenAbbildung() {
    var W = typeof window !== "undefined" ? window.FAWoche : null;
    if (!W) return null;
    return W.abbildung(state._geteilt || [], periodNow().start_ymd);
  }

  function inLaufendeWoche(ereignisse) {
    var W = typeof window !== "undefined" ? window.FAWoche : null;
    return W ? W.ereignisseAbbilden(ereignisse, wochenAbbildung()) : ereignisse;
  }

  function desktopSimEvents() {
    if (!USE_LOCAL_DESKTOP_SIM) return [];
    return simOhneLogDuplikate(state._geteilt || [], state.demoDesktopSim || []);
  }

  async function loadSeeds() {
    state.datenHinweis = [];
    var pack = await Promise.all([
      loadJson("data/artikel.json"),
      loadJson("data/personen.json"),
      loadJson("data/haushalte.json"),
      loadJson("data/rezepte.json"),
      loadJson("data/bestand-szenario.json"),
      loadJson("data/referenz.json"),
      loadJson("data/demo-auth.json"),
      loadJson("data/einloesung-vorlage.json"),
      loadJson("data/gutscheine-shared.json")
    ]);
    state.artikel = pack[0];
    state.personen = pack[1].concat(Store.getLocalPersons());
    state.haushalte = pack[2];
    state.rezepte = pack[3];
    state.bestaende = pack[4].bestaende || [];
    state.referenz = pack[5];
    state.pins = pack[6].pins || {};
    var vorlage = pack[7];
    state.einloesungVorlage = Array.isArray(vorlage) ? vorlage : (vorlage.buchungen || []);
    state.sharedVouchers = pack[8] || [];
    state.demoDesktopSim = [];
    try {
      // Gemeinsamer Datensatz mit der Retail App; Rückfall auf die Kopie im Customer-Paket.
      state.demoKarte = (await loadFirst(["../data/demo-becker.json", "data/demo-karte.json"], "json")).data;
    } catch (e) {
      state.demoKarte = null;
    }
    try {
      // Digitale Lebensmittelkarte Familie Meier (geprüft): gemeinsamer Datensatz mit der Retail App, Rückfall auf die Kopie im Customer-Paket.
      var meier = (await loadFirst(["../data/demo-meier.json", "data/demo-meier.json"], "json")).data;
      state.digitaleKarten = meier && meier.haushalt_id && meier.papierkarte_id ? [meier] : [];
    } catch (e) {
      state.digitaleKarten = [];
    }

    try {
      var stellen = await loadFirst(STELLEN_PFAde, "json");
      state.stellen = ausgabestellenListe(stellen.data);
      state.stellenQuelle = stellen.path;
    } catch (e) {
      var fallback = await loadJson("data/ausgabestellen.json");
      state.stellen = ausgabestellenListe(fallback);
      state.stellenQuelle = "data/ausgabestellen.json (Fallback)";
      state.datenHinweis.push(UI.datenHinweisStellen());
    }

    var geteilt = [];
    try {
      var log = await loadFirst(LOG_PFAde, "jsonl");
      geteilt = log.data;
      state.logQuelle = log.path;
    } catch (e) {
      state.logQuelle = null;
      state.datenHinweis.push(UI.datenHinweisLog());
    }

    var lokal = await Store.allEreignisse();
    state._geteilt = geteilt;
    state.ereignisse = inLaufendeWoche(mergeEreignisse(state._geteilt, desktopSimEvents(), lokal));
    applyIdentitaetAusLog();

    state.melderegister = null;
    
    if (typeof window !== "undefined" && window.MELDEREGISTER) {
      state.melderegister = window.MELDEREGISTER;
    } else {
      try {
        var reg = await loadFirst(REGISTER_PFAde, "json");
        state.melderegister = reg.data;
      } catch (e) {
        state.melderegister = { personen: [] };
      }
    }
    uebernehmeRegisterHaushalte(state.melderegister);
    state.ready = true;
  }

  function uebernehmeRegisterHaushalte(pack) {
    if (!Reg || typeof Reg.haushalteAus !== "function") return;
    (Reg.haushalteAus(pack) || []).forEach(function (h) {
      if (!h || !h.haushalt_id) return;
      if (state.haushalte.some(function (x) { return x.haushalt_id === h.haushalt_id; })) return;
      var ids = h.person_ids || h.mitglieder || [];
      state.haushalte.push({
        haushalt_id: h.haushalt_id,
        ags_wohnsitz: V.agsAusHaushalt(h) || konfigurierteAgs(),
        ags: V.agsAusHaushalt(h) || konfigurierteAgs(),
        groesse: h.groesse || ids.length || 0,
        person_ids: ids.slice(),
        mitglieder: (h.mitglieder || ids).slice(),
        flags: Array.isArray(h.flags) ? h.flags.slice() : [],
        kanal: h.kanal
      });
    });
  }

  function haushaltMitgliederHtml(person) {
    if (!person || !person.haushalt_id) return "";
    var namen = Reg ? Reg.anzeigenamenDerMitglieder(state.melderegister, person.haushalt_id) : [];
    if (!namen.length && Array.isArray(person.angehoerige) && person.angehoerige.length) {
      var eigen = ((person.vorname || "") + " " + (person.nachname || "")).trim();
      if (eigen) namen.push(eigen);
      person.angehoerige.forEach(function (a) {
        var n = ((a.vorname || "") + " " + (a.nachname || "")).trim();
        if (n) namen.push(n);
      });
    }
    return UI.renderHaushaltMitglieder(namen);
  }

  function verifikationAusLog(person) {
    if (!person) return person;
    person.verifikation = person.verifikation || { status: "offen" };
    if (person.person_id) {
      var last = V.letztesIdentitaetsEreignis(state.ereignisse || [], person.person_id);
      if (last && last.payload && last.payload.verifikation) {
        person.verifikation = last.payload.verifikation;
        return person;
      }
    }
    person.verifikation.status = "offen";
    return person;
  }

  function mergeLocalPerson(person, pin) {
    var exists = state.personen.some(function (p) { return p.person_id === person.person_id; });
    if (!exists) state.personen.push(person);
    else {
      state.personen = state.personen.map(function (p) {
        return p.person_id === person.person_id ? person : p;
      });
    }
    if (pin) state.pins[person.person_id] = pin;
    Store.saveLocalPerson(person);
    if (pin) {
      try {
        var raw = localStorage.getItem("foodallo.customer.local_pins");
        var map = raw ? JSON.parse(raw) : {};
        map[person.person_id] = pin;
        localStorage.setItem("foodallo.customer.local_pins", JSON.stringify(map));
      } catch (e) { /* ignore */ }
    }
  }

  function loadLocalPins() {
    try {
      var raw = localStorage.getItem("foodallo.customer.local_pins");
      if (raw) Object.assign(state.pins, JSON.parse(raw));
    } catch (e) { /* ignore */ }
  }

  function stoerungAktiv(zeit, person, gutschein) {
    return V.stoerungAktiv(state.ereignisse || [], {
      ags: agsFuerPerson(person, gutschein),
      art: "trinkwasser",
      zeit: zeit || new Date()
    });
  }

  function applyIdentitaetAusLog() {
    (state.personen || []).forEach(function (person) {
      var last = V.letztesIdentitaetsEreignis(state.ereignisse || [], person.person_id);
      if (last && last.payload && last.payload.verifikation) {
        person.verifikation = last.payload.verifikation;
      }
    });
  }

  function nextPersonNumber() {
    var max = 0;
    state.personen.forEach(function (p) {
      var n = Number(V.laufendeNummerFromPersonId(p.person_id));
      if (n > max) max = n;
    });
    return max + 1;
  }

  function findPerson(id) {
    return state.personen.find(function (p) { return p.person_id === id; }) || null;
  }

  function findHaushalt(id) {
    return state.haushalte.find(function (h) { return h.haushalt_id === id; }) || null;
  }

  function konfigurierteAgs() {
    var r = state.referenz || {};
    if (V.isValidAgs(r.ags_wohnsitz)) return String(r.ags_wohnsitz);
    if (V.isValidAgs(r.ags)) return String(r.ags);
    return V.AGS_FROHBURG;
  }

  function agsFuerPerson(person, gutschein) {
    var hh = person && person.haushalt_id ? findHaushalt(person.haushalt_id) : null;
    return V.agsAusGutschein(gutschein, hh) || V.agsAusPerson(person) || V.agsAusHaushalt(hh) || konfigurierteAgs();
  }

  function stellenDerGemeinde(ags) {
    return (state.stellen || []).filter(function (st) {
      var sa = V.agsAusStelle(st);
      return !ags || !sa || sa === ags;
    });
  }

  function v12Aktiv() {
    return V.v12Aktiv({ optionen: (state.referenz && state.referenz.optionen) || {} });
  }

  function gutscheinAnlass(g) {
    if (typeof window !== "undefined" && window.FAKern && window.FAKern.gutscheinAnlass) {
      return window.FAKern.gutscheinAnlass(g);
    }
    return V.gutscheinAnlass(g);
  }

  function desktopVouchersFor(person, periode) {
    var found = [];
    var seen = {};
    function add(g) {
      if (!g || !person || !periode) return;
      if (g.periode_id !== periode.periode_id || g.haushalt_id !== person.haushalt_id) return;
      var id = g.gutschein_id || ("anon-" + found.length);
      if (seen[id]) return;
      seen[id] = true;
      found.push(g);
    }
    (state.ereignisse || []).forEach(function (e) {
      if (e.typ !== "VOUCHER_ISSUED" || !e.payload || !e.payload.gutschein) return;
      add(e.payload.gutschein);
    });
    if (!found.length) {
      var ab = wochenAbbildung();
      (state.sharedVouchers || []).forEach(function (g) {
        add(window.FAWoche ? window.FAWoche.gutscheinAbbilden(g, ab) : g);
      });
    }
    if (!v12Aktiv()) {
      var regulaer = found.filter(function (g) { return gutscheinAnlass(g) !== "stoerung"; });
      var liste = regulaer.length ? regulaer : found;
      return liste.length ? [liste[liste.length - 1]] : [];
    }
    found.sort(function (a, b) {
      var aa = gutscheinAnlass(a) === "stoerung" ? 1 : 0;
      var bb = gutscheinAnlass(b) === "stoerung" ? 1 : 0;
      return aa - bb;
    });
    return found;
  }

  function desktopVoucherFor(person, periode) {
    var list = desktopVouchersFor(person, periode);
    return list.length ? list[list.length - 1] : null;
  }

  function rezeptFuer(personId) {
    return state.rezepte.find(function (r) { return r.person_id === personId; }) || null;
  }

  function kernIds(ags) {
    var fromRolle = stellenDerGemeinde(ags).filter(function (s) {
      return s.rolle === "kern" || s.rolle === "kern_insulin";
    }).map(function (s) { return s.ausgabestelle_id; });
    if (fromRolle.length) return fromRolle;
    var demo = (state.referenz && state.referenz.kern_ausgabestellen_demo) || [];
    if (!ags) return demo;
    return demo.filter(function (id) {
      var st = state.stellen.find(function (x) { return x.ausgabestelle_id === id; });
      var sa = st ? V.agsAusStelle(st) : V.agsAusStelle(id);
      return !sa || sa === ags;
    });
  }

  function apothekenIds() {
    return state.stellen.filter(function (s) { return s.typ === "pharmacy"; }).map(function (s) { return s.ausgabestelle_id; });
  }

  function periodNow() {
    return V.periodFromDate(new Date());
  }

  async function refreshLocalEvents() {
    var lokal = await Store.allEreignisse();
    // Eigene App-Registrierungen werden durch den aktuellen lokalen Store ersetzt.
    // PERSON_REGISTERED der Desktopversion (V15, payload.kanal=papier) bleiben erhalten.
    var geteilt = (state.ereignisse || []).filter(function (e) {
      if (e._demo_lokale_desktop_simulation) return false;
      if (e.typ === "PERSON_REGISTERED" && e.quelle_system === "customer_app") return false;
      return true;
    });
    // geteilt already includes shared log + file sim; re-merge with current local store
    // Safer: keep shared+sim snapshots separately.
    state.ereignisse = inLaufendeWoche(mergeEreignisse(state._geteilt || [], desktopSimEvents(), lokal));
    applyIdentitaetAusLog();
  }

  async function einloesungenFuer(gutscheinId, haushaltId) {
    await refreshLocalEvents();
    var evs = state.ereignisse || [];
    return evs.filter(function (e) {
      if (e.typ !== "REDEMPTION_POSTED" || !e.payload) return false;
      var b = e.payload.ausgabebuchung || e.payload;
      if (b.status === "storniert") return false;
      if (gutscheinId && b.gutschein_id === gutscheinId) return true;
      if (haushaltId && b.haushalt_id === haushaltId) return true;
      return false;
    }).map(function (e) {
      return e.payload.ausgabebuchung || e.payload;
    });
  }

  function buildFor(person, periode, einloesungen, issued) {
    if (!issued) return null;
    return V.anreichernGutschein(issued, {
      haushalt: findHaushalt(person.haushalt_id),
      periode: periode,
      bestaende: state.bestaende,
      trinkwasserStoerung: stoerungAktiv(undefined, person, issued),
      ereignisse: state.ereignisse || [],
      ags: agsFuerPerson(person, issued),
      einloesungen: einloesungen || [],
      kernAusgabestellen: kernIds(agsFuerPerson(person, issued)).filter(function (id) {
        var s = state.stellen.find(function (x) { return x.ausgabestelle_id === id; });
        return s && s.abgabekanal === "einzelhandel";
      }),
      now: new Date(),
      v12: v12Aktiv(),
      optionen: { v12: v12Aktiv() }
    });
  }

  var lastView = "login";

  function showView(name) {
    if (name !== "help") lastView = name;
    $all("[data-view]").forEach(function (el) {
      el.hidden = el.getAttribute("data-view") !== name;
    });
    var logout = $("#btn-logout");
    var who = $("#who");
    if (logout) logout.hidden = name !== "app";
    if (who) who.hidden = name !== "app";
  }

  function setOnlineBanner() {
    var el = $("#online-banner");
    if (!el) return;
    if (navigator.onLine) {
      el.hidden = true;
    } else {
      el.hidden = false;
      el.textContent = UI.offlineText();
    }
  }

  function stelleEintrag(s) {
    if (!s) return null;
    return {
      name: stellenName(s),
      typLabel: UI.shopTypLabel(s.typ),
      adresse: UI.adresseText(s)
    };
  }

  function stellenName(s) {
    var alle = state.stellen || [];
    if (typeof window !== "undefined" && window.FAKern && typeof window.FAKern.anzeigeNameEindeutig === "function") {
      return window.FAKern.anzeigeNameEindeutig(s, alle) || "";
    }
    return V.anzeigeNameEindeutig(s, alle);
  }

  function renderInsulin(person, rezept) {
    var rxOk = V.darfInsulinEinloesen(person, rezept, new Date());
    return {
      html: UI.renderInsulin({
        hatGueltigesRezept: rxOk,
        menge: rezept && rezept.menge,
        gueltigVon: rezept && rezept.gueltig_von,
        gueltigBis: rezept && rezept.gueltig_bis
      }),
      rxOk: rxOk
    };
  }

  async function renderVoucher(person) {
    if (!person || !person.person_id) {
      var html = "";
      if (state.datenHinweis && state.datenHinweis.length) {
        html += '<section class="card warn"><h2>Hinweis</h2><p>' +
          state.datenHinweis.map(function (h) { return UI.escapeHtml(h); }).join("</p><p>") +
          "</p></section>";
      }
      html += UI.renderWarten({
        begruessung: UI.begruessung(person),
        weg: person && person._anmeldeweg,
          kommune: person && person.zustaendige_kommune,
        haushaltHtml: haushaltMitgliederHtml(person)
      });
      html += '<p class="hint">' + UI.escapeHtml(UI.wartendOhneAmtlicheId()) + "</p>";
      $("#voucher-root").innerHTML = html;
      return;
    }
    var periode = periodNow();
    var issuedList = desktopVouchersFor(person, periode);
    var einlAlle = await einloesungenFuer(null, person.haushalt_id);
    var gutscheine = issuedList.map(function (issued) {
      var einl = einlAlle.filter(function (b) {
        return !b.gutschein_id || b.gutschein_id === issued.gutschein_id;
      });
      return buildFor(person, periode, einl, issued);
    }).filter(Boolean);
    var rezept = rezeptFuer(person.person_id);
    var unverifiziert = !person.verifikation || person.verifikation.status !== "bestaetigt";
    var hh = findHaushalt(person.haushalt_id);
    var html = "";

    if (state.datenHinweis && state.datenHinweis.length) {
      html += '<section class="card warn"><h2>Hinweis</h2><p>' +
        state.datenHinweis.map(function (h) { return UI.escapeHtml(h); }).join("</p><p>") +
        "</p></section>";
    }

    var haushaltHtml = haushaltMitgliederHtml(person);

    if (unverifiziert) {
      if (person.verifikation && person.verifikation.status === "abgelehnt") {
        html += UI.renderAbgelehnt();
      } else {
        html += UI.renderWarten({
          begruessung: UI.begruessung(person),
          weg: person && person._anmeldeweg,
          kommune: person && person.zustaendige_kommune,
          haushaltHtml: haushaltHtml
        });
      }
      $("#voucher-root").innerHTML = html;
      return;
    }

    // Mit digitaler Lebensmittelkarte stehen die Personen des Haushalts auf der Karte; die Karte steht dann oben wie bei Familie Becker.
    var hatKarte = !!(digitaleKarteFuer(person) && DemoKarte && gutscheine.some(function (g) { return gutscheinAnlass(g) !== "stoerung"; }));
    if (haushaltHtml && !hatKarte) html += haushaltHtml;

    if (!gutscheine.length) {
      html += UI.renderKeinGutschein();
      html += renderInsulin(person, rezept).html;
      html += renderStellen(false, person);
      $("#voucher-root").innerHTML = html;
      return;
    }

    var jetzt = new Date();
    var stoerung = V.aktiveVersorgungsstoerung(state.ereignisse || [], {
      ags: agsFuerPerson(person),
      art: "trinkwasser",
      zeit: jetzt
    });
    var ctxBasis = {
      periode: periode,
      v12: v12Aktiv(),
      stoerungAktiv: !!stoerung,
      personenZahl: hh ? V.personenzahl(hh) : 0,
      artikelById: artikelById
    };

    // Geprüfte Personen erhalten die Lebensmittelkarte digital aufs Smartphone (Entscheidung David, 27.11.2026): der reguläre
    // Wochengutschein des Haushalts erscheint als Lebensmittelkarte mit Kartennummer und Strichcode wie bei Familie Becker.
    // Zusatzgutscheine (Trinkwasser bei Versorgungsstörung) bleiben darunter eigene Gutscheine.
    var karte = digitaleKarteFuer(person);
    var mitKarte = false;
    if (karte && DemoKarte) {
      var regulaer = gutscheine.filter(function (g) { return gutscheinAnlass(g) !== "stoerung"; });
      var kg = regulaer[regulaer.length - 1];
      if (kg) {
        mitKarte = true;
        html += renderDigitaleKarte(karte, kg, periode, person);
        gutscheine = gutscheine.filter(function (g) { return gutscheinAnlass(g) === "stoerung"; });
      }
    }

    gutscheine.forEach(function (gutschein) {
      if (gutschein.kanal === "papier") {
        html += UI.renderPapierhinweis(gutschein);
      }
      if (mitKarte && karte && karte.zusatz_papierkarte_id && gutscheinAnlass(gutschein) === "stoerung" && DemoKarte) {
        html += renderZusatzkarte(karte, gutschein, periode);
        return;
      }
      var stoOpts = { ereignisse: state.ereignisse || [], now: jetzt, zeit: jetzt };
      html += UI.renderEinGutschein(gutschein, Object.assign({}, ctxBasis, {
        verfallen: V.stoerungsgutscheinVerfallen(gutschein, stoOpts),
        gueltigBis: V.stoerungsgutscheinGueltigBis(gutschein, stoOpts)
      }));
    });

    var ins = renderInsulin(person, rezept);
    html += ins.html;
    html += renderStellen(ins.rxOk, person);
    $("#voucher-root").innerHTML = html;
    if (mitKarte && DemoKarte.anpassen) DemoKarte.anpassen($("#voucher-root"));
    if (mitKarte && DemoKarte.beobachten) DemoKarte.beobachten($("#voucher-root"));
  }

  function digitaleKarteFuer(person) {
    if (!person || !person.verifikation || person.verifikation.status !== "bestaetigt") return null;
    return (state.digitaleKarten || []).find(function (k) { return k.haushalt_id === person.haushalt_id; }) || null;
  }

  /* Einlösungen der Retail App aus diesem Browser für den Haushalt in der laufenden Woche (ohne Trinkwasser), Stornos abgezogen.
     Zuordnung über haushalt_id und das Datum im Gutschein (FA-V-<Montag>-…), weil die Retail App den Wochengutschein des
     Haushalts je nach Datenstand unter einer anderen laufenden Nummer führt. */
  function retailLokalFuer(haushaltId, periode) {
    var summe = {}, evs;
    try { evs = JSON.parse(localStorage.getItem("foodallo.retail.ereignisse.v1") || "[]"); } catch (e) { evs = []; }
    if (!Array.isArray(evs)) return summe;
    var praefix = "FA-V-" + periode.start_ymd + "-", buchungen = {}, storniert = {};
    evs.forEach(function (ev) {
      if (!ev || !ev.payload) return;
      if (ev.typ === "REDEMPTION_REVERSED" && ev.payload.buchung_id) storniert[ev.payload.buchung_id] = true;
      if (ev.typ !== "REDEMPTION_POSTED") return;
      var b = ev.payload.ausgabebuchung;
      if (!b || b.haushalt_id !== haushaltId || b.status === "storniert" || b.artikel_id === "water") return;
      if (String(b.gutschein_id || "").indexOf(praefix) !== 0) return;
      buchungen[b.buchung_id || ev.ereignis_id] = b;
    });
    Object.keys(buchungen).forEach(function (id) {
      if (storniert[id]) return;
      var b = buchungen[id];
      summe[b.artikel_id] = Math.round(((summe[b.artikel_id] || 0) + Number(b.menge || 0)) * 1000) / 1000;
    });
    return summe;
  }

  /* Abholungen vom Demo-Server (nur Lesen) und aus dem Abgleich im selben Browser für die Karte in der laufenden Woche. */
  function externFuer(karte, periode) {
    var liste = (abgleichLeser ? abgleichLeser.zustand.liste : []).concat(Abgleich.lokaleListe(window.localStorage));
    return Abgleich.abgeholt(liste, {
      haushaltId: karte.haushalt_id, papierkarteIds: [karte.papierkarte_id], periodeYmd: periode.start_ymd,
      ohnePapierkarteIds: karte.zusatz_papierkarte_id ? [karte.zusatz_papierkarte_id] : null,
      ohneGutscheinEndungen: karte.zusatz_gutschein_id_vorlage ? [karte.zusatz_gutschein_id_vorlage.split("-").pop()] : null
    });
  }

  /* Abholungen der Zusatzkarte Trinkwasser (nur Wasser), Zuordnung über die gescannte Karte oder den Gutschein -000227. */
  function externZusatz(karte, periode) {
    var liste = (abgleichLeser ? abgleichLeser.zustand.liste : []).concat(Abgleich.lokaleListe(window.localStorage));
    return Abgleich.abgeholt(liste, {
      haushaltId: karte.haushalt_id, papierkarteIds: [karte.zusatz_papierkarte_id], artikelNur: ["water"],
      gutscheinEndungen: karte.zusatz_gutschein_id_vorlage ? [karte.zusatz_gutschein_id_vorlage.split("-").pop()] : null,
      periodeYmd: periode.start_ymd
    });
  }

  /* Gesamtstand der angezeigten Karte (Server, Browser): ändert er sich, wird die Karte neu gezeichnet. */
  function kartenStand() {
    var a = state.anzeige;
    if (!a) return null;
    var ksStufe = kartenstufe();
    var periode = periodNow();
    if (a.art === "becker" && state.demoKarte) {
      return [ksStufe, Abgleich.groesser(DemoKarte.lokalEingeloest(state.demoKarte, periode), externFuer(state.demoKarte, periode)),
        state.demoKarte.familie === "Becker" ? kraftAbgeholt(state.demoKarte, periode) : null];
    }
    if (a.art === "person") {
      var k = digitaleKarteFuer(a.person);
      if (k) {
        var reg = Abgleich.groesser(retailLokalFuer(k.haushalt_id, periode), externFuer(k, periode));
        return k.zusatz_papierkarte_id ? { stufe: ksStufe, regulaer: reg, zusatz: externZusatz(k, periode) } : { stufe: ksStufe, regulaer: reg };
      }
    }
    return null;
  }

  async function neuZeichnenWennGeaendert() {
    if (!state.anzeige) return;
    var neu = JSON.stringify(kartenStand());
    if (neu === state.anzeigeStand) return;
    var y = window.scrollY || 0;
    if (state.anzeige.art === "becker") zeigeDemoKarte(); else await renderVoucher(state.anzeige.person);
    state.anzeigeStand = neu;
    window.scrollTo(0, y);
  }


  /* Kartenstufen (Freigabe 23.12.2026): Stufe 1 Lebensmittelkarte-Berechtigungsschein (Standard), Stufe 2 Lebensmittelkarte-Bezugsgutschein.
     Umschalten auf der Bundesebene in der Desktopversion; Übertragung über den bestehenden Abgleich (../kartenstufe.js). */
  var KS_STUFE = window.FoodAlloKartenstufe || null;
  function kartenstufe() { try { return KS_STUFE ? KS_STUFE.aktuell([abgleichLeser ? abgleichLeser.zustand.liste : []]) : 1; } catch (e) { return 1; } }
  function stufenOpts() {
    if (!KS_STUFE) return {};
    if (kartenstufe() === 2) return {
      titel: "Lebensmittelkarte-Bezugsgutschein", spalteMenge: "Zugeteilter Bezug",
      stufeHinweis: ["Stufe 2: Lebensmittelkarte-Bezugsgutschein.", "Die rationierten Warengruppen dieser Karte erhalten Sie gegen den Bezugsgutschein unentgeltlich, bis zum zugeteilten Bezug. Alle Waren, die nicht rationiert sind, können Sie weiter kaufen."]
    };
    return {
      titel: "Lebensmittelkarte-Berechtigungsschein", spalteMenge: "Höchstmenge",
      stufeHinweis: ["Stufe 1: Lebensmittelkarte-Berechtigungsschein.", "Die rationierten Warengruppen dieser Karte dürfen Sie bis zur Höchstmenge kaufen und bezahlen. Alle Waren, die nicht rationiert sind, können Sie frei kaufen."]
    };
  }

  function renderDigitaleKarte(karte, gutschein, periode, person) {
    var art = {};
    (state.artikel || []).forEach(function (a) { art[a.artikel_id] = a; });
    var vorlage = {};
    (karte.positionen || []).forEach(function (p) { vorlage[p.artikel_id] = p; });
    var pos = (gutschein.positionen || []).filter(function (p) {
      return p.artikel_id !== "water" && p.artikel_id !== "insulin" && Number(p.zugeteilt_max) > 0;
    }).map(function (p) {
      var a = art[p.artikel_id] || {}, v = vorlage[p.artikel_id] || {};
      return {
        artikel_id: p.artikel_id,
        bezeichnung: a.bezeichnung_de || p.artikel_id,
        einheit: v.einheit || p.einheit || a.einheit,
        je_person: v.je_person != null ? v.je_person : a.periode_basis_vorschlag,
        zugeteilt_max: Number(p.zugeteilt_max),
        eingeloest: Number(p.eingeloest || 0)
      };
    });
    var personen = (karte.personen || []).map(function (p) {
      var reg = findPerson(p.person_id);
      return { person_id: p.person_id, vornamen: p.vornamen || (reg && reg.vornamen) || "", familienname: p.familienname || karte.familie };
    });
    var demo = Object.assign({}, karte, { personen: personen });
    return DemoKarte.render(Object.assign({
      demo: demo,
      artikel: state.artikel,
      periode: periode,
      UI: UI,
      positionen: pos,
      lokal: Abgleich.groesser(retailLokalFuer(karte.haushalt_id, periode), externFuer(karte, periode)),
      abgeholtHinweis: "„Bereits abgeholt“ zeigt die Abholungen im gemeinsamen Datenbestand und die in diesem Browser in der Retail App gebuchten.",
      trinkwasserHinweis: "Trinkwasser gibt es nur während einer Versorgungsstörung: 2 Liter je Person und Tag (14 Liter je Person und Woche), auf einer zusätzlichen Karte.",
      schlussHinweis: "Diese Karte gehört zu einer erfundenen Familie und dient nur zur Demonstration."
    }, stufenOpts()));
  }

  /* Zusatzkarte Trinkwasser von Familie Meier: eigene Karte im gleichen Layout wie die Lebensmittelkarte (Entscheidung David, 07.12.2026).
     Kartennummer und Strichcode aus dem gemeinsamen Datensatz (zusatz_papierkarte_id), Menge 56 Liter für 4 Personen (2 Liter je Person und Tag). */

  /* Zusatzkarten folgen derselben Kartenstufe wie die Lebensmittelkarte (Nachbesserung 24.12.2026):
     Stufe 1 „Zusatzkarte …-Berechtigungsschein“ (Höchstmenge, kaufen und bezahlen), Stufe 2 „Zusatzkarte …-Bezugsgutschein“ (zugeteilter Bezug, unentgeltlich). */
  function zusatzStufenOpts(basis) {
    if (!KS_STUFE) return {};
    var zwei = kartenstufe() === 2, name = basis + (zwei ? "-Bezugsgutschein" : "-Berechtigungsschein");
    if (zwei) return { titel: name, spalteMenge: "Zugeteilter Bezug",
      stufeHinweis: ["Stufe 2: " + name + ".", "Die Menge dieser Zusatzkarte erhalten Sie gegen den Bezugsgutschein unentgeltlich, bis zum zugeteilten Bezug."] };
    return { titel: name, spalteMenge: "Höchstmenge",
      stufeHinweis: ["Stufe 1: " + name + ".", "Die Menge dieser Zusatzkarte dürfen Sie bis zur Höchstmenge kaufen und bezahlen."] };
  }
  function kraftKartenName() { var o = zusatzStufenOpts("Zusatzkarte Kraft- und Brennstoffe"); return o.titel || "Zusatzkarte Kraft- und Brennstoffe"; }

  function renderZusatzkarte(karte, gutschein, periode) {
    var n = (karte.personen || []).length;
    var menge = 0;
    (gutschein.positionen || []).forEach(function (p) { if (p.artikel_id === "water") menge = Math.max(menge, Number(p.zugeteilt_max || 0)); });
    if (!(menge > 0) && n) menge = Math.round(2 * 7 * n * 1000) / 1000;
    var personen = (karte.personen || []).map(function (p) {
      var reg = findPerson(p.person_id);
      return { person_id: p.person_id, vornamen: p.vornamen || (reg && reg.vornamen) || "", familienname: p.familienname || karte.familie };
    });
    var demo = Object.assign({}, karte, { personen: personen, papierkarte_id: karte.zusatz_papierkarte_id });
    var stoOpts = { ereignisse: state.ereignisse || [], now: new Date(), zeit: new Date() };
    var verfallen = V.stoerungsgutscheinVerfallen(gutschein, stoOpts);
    return DemoKarte.render(Object.assign({
      demo: demo,
      artikel: state.artikel,
      periode: periode,
      UI: UI,
      zusatzkarte: true,
      idSuffix: "-zusatz",
      titel: "Zusatzkarte Trinkwasser",
      statusText: verfallen ? "Verfallen" : null,
      positionen: [{ artikel_id: "water", bezeichnung: "Trinkwasser", einheit: "L", je_person: n ? Math.round(menge / n * 1000) / 1000 : menge, zugeteilt_max: menge, eingeloest: 0 }],
      lokal: externZusatz(karte, periode),
      abgeholtHinweis: "„Bereits abgeholt“ zeigt die Abholungen auf diese Zusatzkarte im gemeinsamen Datenbestand und die in diesem Browser in der Retail App gebuchten.",
      mengenHinweis: "Trinkwasser gibt es nur während einer Versorgungsstörung: 2 Liter je Person und Tag (14 Liter je Person und Woche), für den ganzen Haushalt auf dieser Zusatzkarte." +
        (verfallen ? " Die Versorgungsstörung ist beendet, deshalb gilt diese Zusatzkarte nicht mehr." : ""),
      schlussHinweis: "Diese Karte gehört zu einer erfundenen Familie und dient nur zur Demonstration."
    }, zusatzStufenOpts("Zusatzkarte Trinkwasser")));
  }

  /* Zusatzkarte Kraft- und Brennstoffe der Familie Becker (Auftrag David, 23.12.2026): analog zur Zusatzkarte Trinkwasser der
     Familie Meier, gleiche Darstellung, gleicher Aufbau, direkt unter der Lebensmittelkarte. 50 Liter Benzin ODER Diesel je Woche,
     nur an der Total-Tankstelle Musterstadt (FA-R-14729140-0029). Eigene Kartennummer im Demo-Nummernkreis der Familie Becker
     (FA-PK-14729140-900002), Prüfziffer wie bei allen Karten (ISO 7064 Mod 97-10 über js/demokarte.js papierCode).
     Kennungen wie in der Desktopversion (Commit 24b3303):
       kartenart/anlass "kraftstoff", artikel_id "benzin" / "diesel" (gemeinsames Kontingent 50 Liter),
       papierkarte_id FA-PK-14729140-900002, gutschein_id FA-V-<Montag>-900002, haushalt_id FA-HH-14729140-900001,
       ausgabestelle_id FA-R-14729140-0029. Nur Anzeige in der Customer App; nichts wird in einen Log geschrieben. */
  var KRAFT_BECKER = {
    kartenart: "kraftstoff",
    anlass: "kraftstoff",
    papierkarte_id: "FA-PK-14729140-900002",
    gutschein_endung: "900002",
    artikel: ["benzin", "diesel", "kraftstoff"],
    liter: 50,
    ausgabestelle: { ausgabestelle_id: "FA-R-14729140-0029", name: "Total-Tankstelle Musterstadt", adresse: "Musterstraße 12, 12345 Musterstadt" }
  };

  /* Abholungen auf die Zusatzkarte Kraft- und Brennstoffe: Server/Abgleich (Format foodallo.abgleich.retail) und lokale
     Retail-Einlösungen dieses Browsers, nur Einträge dieser Karte (gescannte papierkarte_id oder Gutschein -900002).
     Benzin und Diesel zählen zusammen auf das gemeinsame Kontingent. */
  function kraftAbgeholt(demo, periode) {
    var summe = 0;
    if (typeof Abgleich !== "undefined" && Abgleich) {
      var liste = (abgleichLeser ? abgleichLeser.zustand.liste : []).concat(Abgleich.lokaleListe(window.localStorage));
      /* Nur Buchungen der Total-Tankstelle (wie Desktopversion 24b3303; ohne angegebene Ausgabestelle zählt der Eintrag mit). */
      liste = liste.filter(function (x) { return !x || !x.ausgabestelle_id || x.ausgabestelle_id === KRAFT_BECKER.ausgabestelle.ausgabestelle_id; });
      var m = Abgleich.abgeholt(liste, {
        haushaltId: demo.haushalt_id, papierkarteIds: [KRAFT_BECKER.papierkarte_id], artikelNur: KRAFT_BECKER.artikel,
        gutscheinEndungen: [KRAFT_BECKER.gutschein_endung], periodeYmd: periode.start_ymd
      });
      KRAFT_BECKER.artikel.forEach(function (a) { summe += Number(m[a] || 0); });
    }
    var evs;
    try { evs = JSON.parse(localStorage.getItem("foodallo.retail.ereignisse.v1") || "[]"); } catch (e) { evs = []; }
    if (Array.isArray(evs)) {
      var gid = "FA-V-" + periode.start_ymd + "-" + KRAFT_BECKER.gutschein_endung, buchungen = {}, storniert = {}, lokal = 0;
      evs.forEach(function (ev) {
        if (!ev || !ev.payload) return;
        if (ev.typ === "REDEMPTION_REVERSED" && ev.payload.buchung_id) storniert[ev.payload.buchung_id] = true;
        if (ev.typ !== "REDEMPTION_POSTED") return;
        var b = ev.payload.ausgabebuchung;
        if (!b || b.status === "storniert") return;
        if (b.gutschein_id !== gid && b.papierkarte_id !== KRAFT_BECKER.papierkarte_id) return;
        if (KRAFT_BECKER.artikel.indexOf(b.artikel_id) < 0) return;
        var stelle = b.ausgabestelle_id || ev.ausgabestelle_id;
        if (stelle && stelle !== KRAFT_BECKER.ausgabestelle.ausgabestelle_id) return;
        buchungen[b.buchung_id || ev.ereignis_id] = b;
      });
      Object.keys(buchungen).forEach(function (id) { if (!storniert[id]) lokal += Number(buchungen[id].menge || 0); });
      summe = Math.max(summe, lokal);
    }
    return Math.round(summe * 1000) / 1000;
  }

  /* Becker: unter „Wo Sie abholen können“ die Total-Tankstelle für die Zusatzkarte Kraft- und Brennstoffe ergänzen. */
  function kraftStelleErgaenzen(html) {
    var stelle = KRAFT_BECKER.ausgabestelle;
    var ende = html.lastIndexOf("</ul></section>");
    if (ende < 0 || html.indexOf('class="card stellen"') < 0) return html;
    var kn = kraftKartenName();
    var zusatz = "</ul><h3>" + kn + "</h3>" +
      "<p>Benzin oder Diesel der " + kn + " bekommen Sie nur an dieser Tankstelle, nicht in Lebensmittelgeschäften oder Apotheken:</p>" +
      "<ul class='stellen-list'><li><strong>" + stelle.name + "</strong> <span class='typ'>Tankstelle</span><br>" + stelle.adresse + "</li></ul>";
    return html.slice(0, ende) + zusatz + html.slice(ende + "</ul>".length);
  }

  function renderKraftZusatzkarte(demo, periode) {
    var stelle = KRAFT_BECKER.ausgabestelle;
    var abgeholt = Math.min(kraftAbgeholt(demo, periode), KRAFT_BECKER.liter);
    var karte = Object.assign({}, demo, { papierkarte_id: KRAFT_BECKER.papierkarte_id });
    return DemoKarte.render(Object.assign({
      demo: karte,
      artikel: state.artikel,
      periode: periode,
      UI: UI,
      zusatzkarte: true,
      idSuffix: "-kraft",
      titel: "Zusatzkarte Kraft- und Brennstoffe",
      attribute: {
        "data-kartenart": KRAFT_BECKER.kartenart,
        "data-anlass": KRAFT_BECKER.anlass,
        "data-papierkarte-id": KRAFT_BECKER.papierkarte_id,
        "data-ausgabestelle-id": stelle.ausgabestelle_id
      },
      positionen: [{ artikel_id: "kraftstoff", bezeichnung: "Benzin ODER Diesel", einheit: "L", jeHinweis: "zusammen je Haushalt und Woche",
        zugeteilt_max: KRAFT_BECKER.liter, eingeloest: abgeholt }],
      metaZusatz: [{ dt: "Abholung und Einlösung", dd: "nur " + stelle.name + ", " + stelle.adresse + " – nicht in Lebensmittelgeschäften oder Apotheken" }],
      abgeholtHinweis: "„Bereits abgeholt“ zeigt die Abholungen auf diese Zusatzkarte (Benzin und Diesel zusammen).",
      mengenHinweis: "Sie erhalten 50 Liter Benzin ODER Diesel pro Woche, zusammen für den ganzen Haushalt auf dieser Zusatzkarte. " +
        "Benzin und Diesel zählen zusammen: Insgesamt sind höchstens 50 Liter je Woche möglich.",
      nutzungHinweis: "So nutzen Sie die Karte: Zeigen Sie die Karte an der " + stelle.name + " vor. Die Tankstelle scannt den Strichcode oder tippt die Kartennummer ein.",
      schlussHinweis: "Diese Karte gehört zu einer erfundenen Familie und dient nur zur Demonstration. Abholungen auf diese Karte bucht die Retail App nur auf dem jeweiligen Gerät, nicht im gemeinsamen Datenbestand."
    }, zusatzStufenOpts("Zusatzkarte Kraft- und Brennstoffe")));
  }

  function renderStellen(showPharmaciesHighlight, person) {
    var ags = agsFuerPerson(person);
    var einzel = kernIds(ags).map(function (id) {
      return stellenDerGemeinde(ags).find(function (x) { return x.ausgabestelle_id === id; });
    }).filter(function (s) { return s && s.typ !== "pharmacy"; }).map(stelleEintrag);

    var apotheken = stellenDerGemeinde(ags).filter(function (s) { return s.typ === "pharmacy"; }).map(stelleEintrag);

    return UI.renderStellen({
      einzelhandel: einzel,
      apotheken: apotheken,
      rezeptHervorheben: !!showPharmaciesHighlight
    });
  }

  /* IDENTITY_VERIFIED wird nicht lokal erzeugt. Quelle: nur der gemeinsame Log (bzw. ereignislog.js unter file://). */

  function login(personId, pin) {
    var err = $("#login-error");
    err.hidden = true;
    var person = findPerson(String(personId || "").trim());
    if (!person) {
      err.textContent = UI.loginFehlerUnbekannt();
      err.hidden = false;
      return;
    }
    if (person.ags_wohnsitz && person.ags_wohnsitz !== konfigurierteAgs()) {
      err.textContent = UI.loginFehlerWohnort();
      err.hidden = false;
      return;
    }
    var expected = state.pins[person.person_id];
    if (!expected || pin !== expected) {
      err.textContent = UI.loginFehlerGeheimzahl();
      err.hidden = false;
      return;
    }
    Store.setSession({ person_id: person.person_id, zeit: Store.nowIso() });
    enterApp(person);
  }

  /* Anmeldung mit Mailadresse, PIN der Kommune und Sicherheitscode der Lebensmittelkarte.
     Demonstration: bekannt sind nur in diesem Browser registrierte Personen (PIN = ausgegebene Demo-PIN);
     der Sicherheitscode wird erst mit der Lebensmittelkarte ausgegeben und hier nur auf Form geprüft. */
  function loginMitMail(mail, pin, code) {
    var err = $("#login-error");
    err.hidden = true;
    mail = String(mail || "").trim().toLowerCase();
    pin = String(pin || "").trim();
    code = String(code || "").trim();
    if (!mail || !pin || !code) {
      err.textContent = "Bitte geben Sie Mailadresse, PIN und Sicherheitscode ein.";
      err.hidden = false;
      return;
    }
    var person = state.personen.find(function (p) { return p && p.mailadresse && String(p.mailadresse).toLowerCase() === mail; });
    var expected = person && state.pins[person.person_id];
    if (!person || !expected || pin !== expected) {
      err.textContent = "Diese Anmeldedaten sind nicht bekannt. Bitte prüfen Sie Mailadresse, PIN und Sicherheitscode. In dieser Demonstration können Sie die Familien unten ausprobieren.";
      err.hidden = false;
      return;
    }
    Store.setSession({ person_id: person.person_id, zeit: Store.nowIso() });
    enterApp(person);
  }

  async function enterApp(person) {
    showView("app");
    var who = $("#who");
    who.hidden = false;
    // Geprüfte Familie mit digitaler Lebensmittelkarte: gleiche Anrede wie bei Familie Becker.
    var kartenFamilie = digitaleKarteFuer(person);
    who.textContent = kartenFamilie ? "Guten Tag, Familie " + kartenFamilie.familie : UI.begruessung(person);
    state.anzeige = { art: "person", person: person };
    await renderVoucher(person);
    state.anzeigeStand = JSON.stringify(kartenStand());
  }

  /* Lebensmittelkarte zum Vorzeigen: Demonstrationsfamilie Becker (nur Customer App, kein Log-Eintrag).
     Gültigkeit immer die laufende Woche; die Wochenlogik aller anderen Familien bleibt unverändert. */
  function zeigeDemoKarte() {
    if (!state.demoKarte || !DemoKarte) {
      setFormError("#login-error", UI.datenFehler());
      showView("login");
      return;
    }
    Store.setSession({ demo_karte: "becker", zeit: Store.nowIso() });
    state.anzeige = { art: "becker" };
    showView("app");
    var who = $("#who");
    who.hidden = false;
    who.textContent = "Guten Tag, Familie " + state.demoKarte.familie;
    var html = DemoKarte.render(Object.assign({
      demo: state.demoKarte,
      artikel: state.artikel,
      periode: periodNow(),
      extern: externFuer(state.demoKarte, periodNow()),
      UI: UI
    }, stufenOpts()));
    var istBecker = state.demoKarte.familie === "Becker";
    if (istBecker) html += renderKraftZusatzkarte(state.demoKarte, periodNow());
    html += renderStellen(false, { ags_wohnsitz: konfigurierteAgs() });
    if (istBecker) html = kraftStelleErgaenzen(html);
    $("#voucher-root").innerHTML = html;
    if (DemoKarte.anpassen) DemoKarte.anpassen($("#voucher-root"));
    if (DemoKarte.beobachten) DemoKarte.beobachten($("#voucher-root"));
    state.anzeigeStand = JSON.stringify(kartenStand());
    window.scrollTo(0, 0);
  }

  function logout() {
    Store.setSession(null);
    state.anzeige = null;
    state.anzeigeStand = null;
    if (location.hash === "#lebensmittelkarte" && history.replaceState) {
      history.replaceState(null, "", location.pathname + location.search);
    }
    $("#pin").value = "";
    if ($("#login-code")) $("#login-code").value = "";
    var who = $("#who");
    if (who) {
      who.textContent = "";
      who.hidden = true;
    }
    showView("login");
  }

  function altersgruppeAusGeburt(iso) {
    if (Reg && typeof Reg.altersgruppeAusGeburtsdatum === "function") {
      return Reg.altersgruppeAusGeburtsdatum(iso, new Date());
    }
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return "adult";
    var geb = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    var t = new Date();
    var jahre = t.getFullYear() - geb.getFullYear();
    var noch = new Date(t.getFullYear(), geb.getMonth(), geb.getDate());
    if (t < noch) jahre -= 1;
    if (jahre < 1) return "infant";
    if (jahre < 18) return "child";
    if (jahre >= 65) return "elderly";
    return "adult";
  }

  function baueAngehoerigeBlock(idx) {
    var fs = document.createElement("fieldset");
    fs.className = "reg-angehoerige-block";
    fs.setAttribute("data-angehoerige-index", String(idx));
    var p = "reg-ang-" + idx + "-";
    fs.innerHTML =
      "<legend>Für wen:</legend>" +
      '<label for="' + p + 'vorname">Vorname</label>' +
      '<input id="' + p + 'vorname" name="angehoerige_' + idx + '_vorname" type="text" autocomplete="given-name" placeholder="z. B. Kim" required>' +
      '<label for="' + p + 'nachname">Name</label>' +
      '<input id="' + p + 'nachname" name="angehoerige_' + idx + '_nachname" type="text" autocomplete="family-name" placeholder="z. B. Muster" required>' +
      '<label for="' + p + 'geburtsdatum">Geburtsdatum</label>' +
      '<input id="' + p + 'geburtsdatum" name="angehoerige_' + idx + '_geburtsdatum" type="date" autocomplete="bday" required>' +
      '<label for="' + p + 'ausweis">Personal-/Kinderausweisnummer</label>' +
      '<input id="' + p + 'ausweis" name="angehoerige_' + idx + '_ausweis" type="text" autocomplete="off" spellcheck="false" placeholder="z. B. 654321" required>' +
      '<div class="reg-row-strasse">' +
        '<div>' +
          '<label for="' + p + 'strasse">Straße</label>' +
          '<input id="' + p + 'strasse" name="angehoerige_' + idx + '_strasse" type="text" autocomplete="address-line1" placeholder="z. B. Musterstraße" required>' +
        '</div>' +
        '<div>' +
          '<label for="' + p + 'hausnummer">Hausnummer</label>' +
          '<input id="' + p + 'hausnummer" name="angehoerige_' + idx + '_hausnummer" type="text" placeholder="z. B. 12a" required>' +
        '</div>' +
      '</div>' +
      '<div class="reg-row-plz-ort">' +
        '<div>' +
          '<label for="' + p + 'plz">PLZ</label>' +
          '<input id="' + p + 'plz" name="angehoerige_' + idx + '_plz" type="text" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" autocomplete="postal-code" placeholder="12345" required>' +
        '</div>' +
        '<div>' +
          '<label for="' + p + 'wohnort">Wohnort</label>' +
          '<input id="' + p + 'wohnort" name="angehoerige_' + idx + '_wohnort" type="text" autocomplete="address-level2" placeholder="Musterstadt" required>' +
        '</div>' +
        '<div class="reg-kommune-col">' +
          '<label for="' + p + 'kommune">Zuständige Kommune</label>' +
          '<input id="' + p + 'kommune" name="angehoerige_' + idx + '_kommune" type="text" class="reg-kommune-input" readonly placeholder="wird automatisch ermittelt">' +
        '</div>' +
      '</div>' +
      '<label class="reg-check reg-weitere-check" for="' + p + 'weitere">' +
        '<input id="' + p + 'weitere" type="checkbox" class="reg-weitere-cb" data-angehoerige-weitere="' + idx + '">' +
        '<span>weitere Familienangehörige/Kinder</span>' +
      '</label>';
    return fs;
  }

  function entferneAngehoerigeAb(abIdx) {
    var liste = $("#reg-angehoerige-liste");
    if (!liste) return;
    var bloecke = liste.querySelectorAll(".reg-angehoerige-block");
    for (var i = bloecke.length - 1; i >= 0; i--) {
      var idx = Number(bloecke[i].getAttribute("data-angehoerige-index"));
      if (idx >= abIdx) bloecke[i].remove();
    }
    if (!liste.querySelector(".reg-angehoerige-block")) {
      liste.hidden = true;
    }
  }

  function oeffneAngehoerigeBlock(idx) {
    var liste = $("#reg-angehoerige-liste");
    if (!liste) return;
    liste.hidden = false;
    if (!liste.querySelector('[data-angehoerige-index="' + idx + '"]')) {
      liste.appendChild(baueAngehoerigeBlock(idx));
    }
  }

  function nutzungAnzeigen() {
    var papier = !!($("#reg-kanal-papier") && $("#reg-kanal-papier").checked);
    var sub = $("#reg-zustellung-wahl");
    if (sub) sub.hidden = !papier;
    if (papier && !document.querySelector('#register-form input[name="zustellung"]:checked') && $("#reg-zustellung-post")) $("#reg-zustellung-post").checked = true;
  }

  function resetRegisterForm() {
    var form = $("#register-form");
    if (form) form.reset();
    var hat = $("#reg-hat-angehoerige");
    if (hat) hat.checked = false;
    var eidCb = $("#reg-eid-vorhanden");
    if (eidCb) eidCb.checked = false;
    var pinWrap = $("#reg-eid-pin-wrap");
    var pinInp = $("#reg-eid-pin");
    if (pinWrap) pinWrap.hidden = true;
    if (pinInp) { pinInp.required = false; pinInp.value = ""; }
    nutzungAnzeigen();
    var kommInp = $("#reg-kommune");
    if (kommInp) kommInp.value = "";
    entferneAngehoerigeAb(0);
    setFormError("#reg-error", "");
    var out = $("#reg-result");
    if (out) out.hidden = true;
  }

  function leseAngehoerigeAusForm() {
    var liste = $("#reg-angehoerige-liste");
    if (!liste || liste.hidden) return [];
    var bloecke = liste.querySelectorAll(".reg-angehoerige-block");
    var res = [];
    for (var i = 0; i < bloecke.length; i++) {
      var idx = bloecke[i].getAttribute("data-angehoerige-index");
      var p = "#reg-ang-" + idx + "-";
      var nachname = String($(p + "nachname").value || "").trim();
      var vorname = String($(p + "vorname").value || "").trim();
      var geburtsdatum = String($(p + "geburtsdatum").value || "").trim();
      var ausweisnummer = String($(p + "ausweis").value || "").trim();
      var plz = String($(p + "plz").value || "").trim();
      var wohnort = String($(p + "wohnort").value || "").trim();
      var kommEl = $(p + "kommune");
      var zustaendigeKommune = kommEl ? String(kommEl.value || "").trim() : "";
      var eintrag = {
        nachname: nachname,
        vorname: vorname,
        geburtsdatum: geburtsdatum,
        ausweisnummer: ausweisnummer,
        strasse: String(($(p + "strasse") && $(p + "strasse").value) || "").trim(),
        hausnummer: String(($(p + "hausnummer") && $(p + "hausnummer").value) || "").trim(),
        plz: plz,
        wohnort: wohnort,
        altersgruppe: altersgruppeAusGeburt(geburtsdatum)
      };
      if (zustaendigeKommune) eintrag.zustaendige_kommune = zustaendigeKommune;
      res.push(eintrag);
    }
    return res;
  }

  async function registerPerson() {
    var err = $("#reg-error");
    var out = $("#reg-result");
    err.hidden = true;
    out.hidden = true;
    var nachname = String($("#reg-nachname").value || "").trim();
    var vorname = String($("#reg-vorname").value || "").trim();
    var geburtsdatum = String($("#reg-geburtsdatum").value || "").trim();
    var plz = String($("#reg-plz").value || "").trim();
    var wohnort = String($("#reg-wohnort").value || "").trim();
    var ausweis = String($("#reg-ausweis").value || "").trim();
    var strasse = String(($("#reg-strasse") && $("#reg-strasse").value) || "").trim();
    var hausnummer = String(($("#reg-hausnummer") && $("#reg-hausnummer").value) || "").trim();
    var mail = String($("#reg-mail").value || "").trim();
    var kommEl = $("#reg-kommune");
    var zustaendigeKommune = kommEl ? String(kommEl.value || "").trim() : "";
    if (!zustaendigeKommune && window.FoodAlloPlzOrt && typeof window.FoodAlloPlzOrt.ermittleKommune === "function") {
      zustaendigeKommune = window.FoodAlloPlzOrt.ermittleKommune(plz, wohnort);
    }
    var eidVorhanden = !!($("#reg-eid-vorhanden") && $("#reg-eid-vorhanden").checked);

    if (!nachname || !vorname || !geburtsdatum || !strasse || !hausnummer || !plz || !wohnort || !ausweis || !mail) {
      setFormError("#reg-error", "Bitte füllen Sie alle Pflichtfelder aus.");
      return;
    }
    if (eidVorhanden) {
      var pinVal = String(($("#reg-eid-pin") && $("#reg-eid-pin").value) || "").trim();
      if (!/^[0-9]{6}$/.test(pinVal)) {
        setFormError("#reg-error", "Bitte geben Sie eine 6-stellige PIN ein.");
        return;
      }
    }
    var angehoerige = leseAngehoerigeAusForm();
    var altersgruppe = altersgruppeAusGeburt(geburtsdatum);
    var n = nextPersonNumber();
    var num = String(n).padStart(6, "0");
    var ags = konfigurierteAgs();
    var personId = "FA-P-" + ags + "-" + num;
    var haushaltId = "FA-HH-" + ags + "-" + num;
    var kanalEl = document.querySelector('#register-form input[name="kanal"]:checked');
    var kanal = kanalEl && kanalEl.value === "papier" ? "papier" : "app";
    var zustEl = document.querySelector('#register-form input[name="zustellung"]:checked');
    var zustellung = kanal === "papier" ? (zustEl && zustEl.value === "abholung" ? "abholung" : "post") : null;
    var flags = [];
    if (kanal === "papier") flags.push("no_digital");
    if (altersgruppe === "elderly") flags.push("vulnerable");
    var hhFlags = flags.slice();
    if (hhFlags.indexOf("vulnerable") === -1 && angehoerige.some(function (a) { return a.altersgruppe === "elderly"; })) {
      hhFlags.push("vulnerable");
    }
    var jetzt = Store.nowIso();
    var vollerName = (vorname + " " + nachname).trim();
    var person = {
      person_id: personId,
      haushalt_id: haushaltId,
      ags_wohnsitz: ags,
      altersgruppe: altersgruppe,
      vorname: vorname,
      nachname: nachname,
      geburtsdatum: geburtsdatum,
      strasse: strasse,
      hausnummer: hausnummer,
      plz: plz,
      wohnort: wohnort,
      personalausweisnummer: ausweis,
      mailadresse: mail,
      eid_vorhanden: eidVorhanden,
      zustaendige_kommune: zustaendigeKommune,
      angehoerige: angehoerige,
      flags: flags,
      kanal: kanal,
      verifikation: {
        status: "offen",
        stelle: V.STELLE_MELDEBEHOERDE,
        verfahren: "synthetisch",
        zeit: jetzt
      },
      anzeigename_demo: vollerName || ("Person " + num)
    };
    if (zustellung) person.zustellung = zustellung;
    var haushalt = {
      haushalt_id: haushaltId,
      ags: ags,
      ags_wohnsitz: ags,
      groesse: 1 + angehoerige.length,
      person_ids: [personId],
      mitglieder: [personId],
      flags: hhFlags
    };
    state.haushalte.push(haushalt);
    mergeLocalPerson(person, num);
    var ereignisPayload = {
      person: person,
      haushalt: haushalt
    };
    if (angehoerige.length) ereignisPayload.angehoerige = angehoerige;
    if (zustellung) ereignisPayload.zustellung = zustellung;
    await Store.writeCustomerEreignis(ereignisPayload, { optionen: (state.referenz && state.referenz.optionen) || {} });
    await refreshLocalEvents();
    Store.setSession({ person_id: person.person_id, zeit: Store.nowIso() });
    await enterApp(person);
  }

  function setFormError(id, text) {
    var err = $(id);
    if (!err) return;
    if (!text) { err.hidden = true; err.textContent = ""; return; }
    err.hidden = false;
    err.textContent = text;
  }

  function eintragPruefen(nachname, ausweis, opt) {
    opt = opt || {};
    var eintrag = Reg.findeEintrag(state.melderegister, nachname, ausweis);
    if (!eintrag) return { fehler: UI.registerUnbekannt() };
    if (Reg.istAnalog(eintrag)) return { fehler: UI.analogKeinAppKonto(), eintrag: eintrag };
    if (!Reg.istDigital(eintrag)) return { fehler: UI.registerUnbekannt(), eintrag: eintrag };
    if (opt.brauchtOnlineAusweis && !Reg.hatOnlineAusweis(eintrag)) {
      return { fehler: UI.keinOnlineAusweisHinweis(), eintrag: eintrag };
    }
    return { eintrag: eintrag };
  }

  
  function betreteAusRegister(eintrag, weg) {
    var person = Reg.personAusEintrag(eintrag);
    person._anmeldeweg = weg;
    verifikationAusLog(person);
    Store.setSession({
      register_nachname: eintrag.nachname,
      register_ausweis: String(eintrag.personalausweisnummer),
      weg: weg,
      zeit: Store.nowIso()
    });
    return enterApp(person);
  }

  var BESUCHER_ZUGANG = {
    meier: { nachname: "Meier", ausweis: "987654", weg: "eid" },
    mueller: { nachname: "Müller", ausweis: "123456", weg: "meldebehoerde" }
  };

  function starteBesucherZugang(key) {
    var zugang = BESUCHER_ZUGANG[key];
    if (!zugang) return;
    var r = eintragPruefen(
      zugang.nachname,
      zugang.ausweis,
      zugang.weg === "eid" ? { brauchtOnlineAusweis: true } : {}
    );
    if (r.fehler) {
      setFormError("#login-error", r.fehler);
      return;
    }
    setFormError("#login-error", "");
    return betreteAusRegister(r.eintrag, zugang.weg);
  }

  function bind() {
    var btnMeier = $("#btn-besucher-meier");
    if (btnMeier) btnMeier.addEventListener("click", function () { starteBesucherZugang("meier"); });
    var btnMueller = $("#btn-besucher-mueller");
    if (btnMueller) btnMueller.addEventListener("click", function () { starteBesucherZugang("mueller"); });
    $("#voucher-root").addEventListener("click", function (ev) {
      var k = ev.target && ev.target.closest ? ev.target.closest("[data-gross-anzeigen]") : null;
      if (k && DemoKarte && DemoKarte.grossAnzeigen) DemoKarte.grossAnzeigen(k.getAttribute("data-code"), k.getAttribute("data-nummer"), k);
    });
    var anpassenTimer = null;
    window.addEventListener("resize", function () {
      clearTimeout(anpassenTimer);
      anpassenTimer = setTimeout(function () { if (DemoKarte && DemoKarte.anpassen) DemoKarte.anpassen($("#voucher-root")); }, 120);
    });
    var btnBecker = $("#btn-besucher-becker");
    if (btnBecker) btnBecker.addEventListener("click", function () { zeigeDemoKarte(); });
    $("#login-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      loginMitMail($("#login-mail").value, $("#pin").value, $("#login-code").value);
    });
    $("#btn-logout").addEventListener("click", logout);
    $("#btn-register").addEventListener("click", function () {
      resetRegisterForm();
      showView("register");
    });
    var hatAng = $("#reg-hat-angehoerige");
    if (hatAng) {
      hatAng.addEventListener("change", function () {
        if (hatAng.checked) oeffneAngehoerigeBlock(0);
        else entferneAngehoerigeAb(0);
      });
    }
    var angListe = $("#reg-angehoerige-liste");
    if (angListe) {
      angListe.addEventListener("change", function (ev) {
        var t = ev.target;
        if (!t || !t.classList || !t.classList.contains("reg-weitere-cb")) return;
        var idx = Number(t.getAttribute("data-angehoerige-weitere"));
        if (t.checked) oeffneAngehoerigeBlock(idx + 1);
        else entferneAngehoerigeAb(idx + 1);
      });
    }
    var btnForgot = $("#btn-forgot");
    if (btnForgot) {
      btnForgot.addEventListener("click", function () {
        var f = $("#forgot-form");
        if (f) f.reset();
        var res = $("#forgot-result");
        if (res) res.hidden = true;
        showView("forgot");
      });
    }
    var forgotForm = $("#forgot-form");
    if (forgotForm) {
      forgotForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var res = $("#forgot-result");
        if (res) res.hidden = false;
      });
    }
    var btnBackForgot = $("#btn-back-forgot");
    if (btnBackForgot) {
      btnBackForgot.addEventListener("click", function () {
        showView("login");
      });
    }
    ["#reg-kanal-app", "#reg-kanal-papier"].forEach(function (s) { var el = $(s); if (el) el.addEventListener("change", nutzungAnzeigen); });
    var eidCbBind = $("#reg-eid-vorhanden");
    if (eidCbBind) {
      eidCbBind.addEventListener("change", function () {
        var wrap = $("#reg-eid-pin-wrap");
        var pinInp = $("#reg-eid-pin");
        var an = !!eidCbBind.checked;
        if (wrap) wrap.hidden = !an;
        if (pinInp) {
          pinInp.required = an;
          if (!an) pinInp.value = "";
          else pinInp.focus();
        }
      });
    }
    $("#btn-back-login").addEventListener("click", function () {
      showView("login");
    });
    $("#btn-help").addEventListener("click", function () {
      $("#help-root").innerHTML = UI.renderHilfe();
      showView("help");
    });
    $("#btn-back-help").addEventListener("click", function () {
      showView(lastView || "login");
    });
    $("#register-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      registerPerson().catch(function () {
        var err = $("#reg-error");
        err.hidden = false;
        err.textContent = "Die Anmeldung konnte nicht gespeichert werden. Bitte versuchen Sie es später erneut.";
      });
    });
    window.addEventListener("online", setOnlineBanner);
    window.addEventListener("offline", setOnlineBanner);
    setOnlineBanner();
  }

  function registerSw() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("./sw.js").catch(function () { /* offline first, ignorieren */ });
  }

  async function init() {
    try {
      await loadSeeds();
      loadLocalPins();
      bind();
      // Abholungen der Retail App vom Demo-Server lesen (nur Lesen); ohne Server bleibt der Abgleich im selben Browser.
      abgleichLeser = Abgleich.leser({ win: window, beiNeu: function () { neuZeichnenWennGeaendert(); } });
      window.addEventListener("storage", function () { neuZeichnenWennGeaendert(); });
      window.addEventListener("focus", function () { neuZeichnenWennGeaendert(); });
      abgleichLeser.starten();
      if (KS_STUFE) KS_STUFE.beobachten(function () { neuZeichnenWennGeaendert(); });
      var session = Store.getSession();
      if (location.hash === "#lebensmittelkarte" || (session && session.demo_karte === "becker")) {
        zeigeDemoKarte();
        registerSw();
        return;
      }
      if (session && session.person_id) {
        var person = findPerson(session.person_id);
        if (person) {
          await enterApp(person);
          registerSw();
          return;
        }
      }
      if (session && session.register_nachname && session.register_ausweis) {
        var eintrag = Reg.findeEintrag(state.melderegister, session.register_nachname, session.register_ausweis);
        if (eintrag && Reg.istDigital(eintrag)) {
          await betreteAusRegister(eintrag, session.weg || "meldebehoerde");
          registerSw();
          return;
        }
      }
      showView("login");
      registerSw();
    } catch (e) {
      showView("login");
      var err = $("#login-error");
      err.hidden = false;
      err.textContent = UI.datenFehler();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
