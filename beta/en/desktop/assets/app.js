/**
 * FoodAllo – Fachverfahren Lebensmittelversorgung, Desktopversion (Beta).
 * Sichtrechte ausschließlich über FOODALLO_ZUGRIFF.pruefeSichtrecht (assets/zugriff.js).
 * Interne Kennungen (Person, Haushalt, Gutschein, Störung, Behörde, Ereignis) bleiben in den Daten
 * und werden nie angezeigt. Ausnahme: Kartennummer auf der gedruckten Lebensmittelkarte.
 * Schema v1.2 (verbindlich). Neue Entscheidungen der Meldebehörde werden lokal (localStorage) gespeichert und als
 * Übermittlungsdatei bereitgestellt; angehängt wird nur über die Werkzeuge in tools/ (Kernprüfung, append-only).
 */
(function () {
  "use strict";

  var D = window.FOODALLO_DATEN;
  var A = window.FOODALLO_AMTLICH;
  var Z = window.FOODALLO_ZUGRIFF;
  var K = window.FOODALLO_KARTEN;
  var W = window.FOODALLO_WOCHE || { datum: function (x) { return x; }, zeit: function (x) { return x; } }; /* laufende Woche (assets/woche.js) */
  var REG = window.MELDEREGISTER || { eintraege: [], platzhalter: true };

  if (!D || !A || !Z || !K) {
    document.body.innerHTML = "<p style='padding:2em'>The application could not be loaded completely. Please keep all files in the folder and open index.html again.</p>";
    return;
  }

  var STELLE_MELDEBEHOERDE = "FA-AUTH-FROHBURG-MELDEBEHOERDE"; /* intern */
  var PERIODE_LAUFEND = D.meta.periode_aktuell;
  var SPEICHER = {
    sitzung: "foodallo.beta.en.sitzung",
    entscheidungen: "foodallo.beta.en.identitaet.v1",
    schalter: "foodallo.beta.en.schaltererfassung.v1",
    druck: "foodallo.beta.en.druckvermerk.v1"
  };

  /* ---------- Dienststellen und Arbeitsplätze ---------- */
  var DIENSTSTELLEN = {
    ROLE_STADT_FROHBURG: {
      name: "Sampletown", amt: "Registration office",
      arbeitsplaetze: ["Residents' registration casework", "Issuing of food ration cards"],
      ansichten: ["arbeitskorb", "schalter", "haushalte", "karten", "register", "ausgabestellen", "stoerungen", "demoreset"],
      gebiet: "Sampletown"
    },
    ROLE_LRA_LK_LEIPZIG: {
      name: "District administration, Sample District", amt: "",
      arbeitsplaetze: ["Supply, stock and distribution overview", "Disaster management"],
      ansichten: ["uebersicht", "stoerungen", "ausgabestellen", "bestaende", "demoreset"],
      gebiet: "Sample District"
    },
    ROLE_LDS: {
      name: "State directorate, Sample State", amt: "",
      arbeitsplaetze: ["Supply, stock and distribution overview", "Disaster management"],
      ansichten: ["uebersicht", "stoerungen", "ausgabestellen", "bestaende", "demoreset"],
      gebiet: "Sample State"
    },
    ROLE_SMI: {
      name: "State ministry of the interior, Sample State", amt: "",
      arbeitsplaetze: ["Operations centre", "Civil protection"],
      ansichten: ["uebersicht", "stoerungen", "ausgabestellen", "bestaende", "demoreset"],
      gebiet: "Sample State"
    },
    ROLE_BMLEH: {
      name: "Federal ministry for food and agriculture", amt: "",
      arbeitsplaetze: ["Food emergency preparedness", "Stock and distribution overview"],
      ansichten: ["uebersicht", "stoerungen", "ausgabestellen", "bestaende", "kartenstufe", "demoreset"],
      gebiet: "Federal territory"
    },
    ROLE_BLE: {
      name: "Federal agency for food and agriculture", amt: "",
      arbeitsplaetze: ["Food emergency preparedness", "Stock and distribution overview"],
      ansichten: ["uebersicht", "stoerungen", "ausgabestellen", "bestaende", "kartenstufe", "demoreset"],
      gebiet: "Federal territory"
    }
  };
  var REIHENFOLGE = ["ROLE_STADT_FROHBURG", "ROLE_LRA_LK_LEIPZIG", "ROLE_LDS", "ROLE_SMI", "ROLE_BMLEH", "ROLE_BLE"];
  var ANSICHT_TITEL = {
    arbeitskorb: "Identity check worklist", schalter: "Counter registration", haushalte: "Households", karten: "Food ration cards",
    register: "Population register", ausgabestellen: "Distribution points", uebersicht: "Stock and distribution overview", stoerungen: "Supply disruptions",
    bestaende: "Stock", kartenstufe: "Card stage", demoreset: "Reset demo data on server"
  };

  var state = {
    rolle: null, arbeitsplatz: "", kennung: "", ansicht: null,
    filter: null, person: null, haushalt: null, periode: PERIODE_LAUFEND, karteId: null, format: "a4",
    druck: false, suche: "", ablehnen: false
  };

  /* ---------- Hilfen ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return K.escapeHtml(s); }
  function fmtZahl(n, nk) {
    if (n == null || n === "" || (typeof n === "number" && isNaN(n))) return "—";
    return Number(n).toLocaleString("en-GB", { maximumFractionDigits: nk || 0, minimumFractionDigits: nk || 0 });
  }
  function datum(s) {
    if (!s) return "—";
    var t = String(s).slice(0, 10).split("-");
    return t.length === 3 ? t[2] + "/" + t[1] + "/" + t[0] : esc(s);
  }
  function datumZeit(s) {
    if (!s) return "—";
    var z = String(s).slice(11, 16);
    return datum(s) + (z ? ", " + z : "");
  }
  function lesen(key, std) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : std; } catch (e) { return std; }
  }
  function schreiben(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* Speicher nicht verfügbar */ }
  }
  function zweistellig(n) { return (n < 10 ? "0" : "") + n; }
  /* ISO 8601 mit Offset in Europe/Berlin */
  function jetztBerlin() {
    var d = new Date();
    var teile = {};
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
      .formatToParts(d).forEach(function (p) { teile[p.type] = p.value; });
    var std = teile.hour === "24" ? "00" : teile.hour;
    var lokal = Date.UTC(+teile.year, +teile.month - 1, +teile.day, +std, +teile.minute, +teile.second);
    var off = Math.round((lokal - Math.floor(d.getTime() / 1000) * 1000) / 60000);
    var vz = off >= 0 ? "+" : "-"; off = Math.abs(off);
    return teile.year + "-" + teile.month + "-" + teile.day + "T" + std + ":" + teile.minute + ":" + teile.second + vz + zweistellig(Math.floor(off / 60)) + ":" + zweistellig(off % 60);
  }
  function uuid4() {
    var b = new Uint8Array(16);
    window.crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return (x + 0x100).toString(16).slice(1); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }
  function nummer(id) { var m = String(id || "").match(/(\d{6})$/); return m ? m[1] : ""; }
  function vorgangsnummer(personId) { return "Case 2026/" + nummer(personId); }
  function haushaltNr(hhId) { return String(parseInt(nummer(hhId), 10) || ""); }

  function artikel(id) {
    for (var i = 0; i < D.artikel.length; i++) if (D.artikel[i].artikel_id === id) return D.artikel[i];
    return { artikel_id: id, bezeichnung_de: id, einheit: "" };
  }
  function periodeObj(id) {
    for (var i = 0; i < D.perioden.length; i++) if (D.perioden[i].periode_id === id) return D.perioden[i];
    return D.perioden[D.perioden.length - 1];
  }
  function periodeText(p) { return datum(p.beginn) + " – " + datum(p.ende) + (p.status === "offen" ? " (current week)" : ""); }
  function letztePeriodeGeschlossen() {
    var g = D.perioden.filter(function (p) { return p.status === "geschlossen"; });
    return g.length ? g[g.length - 1].periode_id : PERIODE_LAUFEND;
  }
  /* Arbeitsbestand = Melderegister (window.MELDEREGISTER). Der Altbestand der früheren Demo-Kohorte
     (FOODALLO_DATEN.personen/haushalte) bleibt in den Daten und im Log, wird hier aber nicht geführt. */
  var HH = {}, PERS = {}, PERSONEN = [], HAUSHALTE = [];
  (REG.haushalte || []).forEach(function (h) { HH[h.haushalt_id] = h; HAUSHALTE.push(h); });
  (REG.eintraege || []).forEach(function (e) { PERS[e.person_id] = e; PERSONEN.push(e); });
  /* Demonstrationshaushalt Becker (assets/demo_becker.js, 1:1 aus beta/data/demo-becker.json): nur Haushaltsliste und
     Lebensmittelkarte, nicht im Melderegister, nicht am Schalter, nie im gemeinsamen Log. */
  var BECKER = window.FOODALLO_DEMO_BECKER;
  if (BECKER && BECKER.demo) {
    var ba = BECKER.anschrift;
    var bhh = { haushalt_id: BECKER.haushalt_id, ags: BECKER.ags, groesse: BECKER.personen.length, kanal: BECKER.kanal, demo: true,
      person_ids: BECKER.personen.map(function (p) { return p.person_id; }), vorstand: BECKER.personen[0].person_id,
      strasse: ba.strasse, hausnummer: ba.hausnummer, plz: ba.plz, ort: ba.ort, ortsteil: ba.ortsteil };
    BECKER.personen.forEach(function (p) {
      PERS[p.person_id] = { person_id: p.person_id, haushalt_id: BECKER.haushalt_id, vornamen: p.vornamen, familienname: p.familienname,
        rolle_im_haushalt: p.rolle_im_haushalt, altersgruppe: p.altersgruppe, kanal: BECKER.kanal, ergaenzt: true, demo_status: p.verifikation.status,
        strasse: ba.strasse, hausnummer: ba.hausnummer, plz: ba.plz, ort: ba.ort, ortsteil: ba.ortsteil };
    });
    HH[bhh.haushalt_id] = bhh; HAUSHALTE.push(bhh);
  }

  function ausgabestellen() {
    var s = window.FOODALLO_AUSGABESTELLEN;
    return (s && s.ausgabestellen && s.ausgabestellen.length) ? s.ausgabestellen : (D.ausgabestellen || []);
  }
  function stelleById(id) {
    var l = ausgabestellen();
    for (var i = 0; i < l.length; i++) if (l[i].ausgabestelle_id === id) return l[i];
    return null;
  }
  /* Sichtbarer Name, beim Stammdaten-Export vorberechnet (Feld anzeige_eindeutig):
     exakt der Stammdaten-Name (anzeigename, sonst name), nur Dubletten mit „, Straße Hausnummer“. Fallback: anzeigename, sonst name.
     Kein eigenes Zusammensetzen aus Name und Ortsteil. „OSM“ wird für die Anzeige ausgeschrieben. */
  function stelleName(st) {
    if (!st) return "unknown distribution point";
    return String(st.anzeige_eindeutig || st.anzeigename || st.name || "").replace(/\bOSM\b/g, "OpenStreetMap");
  }
  function istKern(st) { return st && (st.rolle === "kern" || st.rolle === "kern_insulin"); }
  var TYP_DE = {
    supermarket: "Supermarket", convenience: "Grocery shop", pharmacy: "Pharmacy", bakery: "Bakery",
    butcher: "Butcher", farm: "Farm shop", beverages: "Drinks shop", chemist: "Chemist", kiosk: "Kiosk",
    wholesale: "Wholesale", sonstige: "Other", fuel: "Petrol station"
  };
  function typLabel(t) { return TYP_DE[t] || "Other"; }
  function log() { return window.EREIGNISLOG || []; }

  /* ---------- Melderegister ---------- */
  function registerEintraege() { return PERSONEN; }
  function vollerName(e) { return e ? (e.vornamen + " " + e.familienname) : ""; }
  function anschrift(e) {
    if (!e) return "";
    /* wie formatiereOrt im Kern, britische Reihenfolge: „Straße Nr, Sampletown 12345“ bzw. „Straße Nr, Sampletown 12345 (Sampleville)“ */
    return ((e.strasse || "") + " " + (e.hausnummer || "")).trim() + ", " + ((e.ort || "") + " " + (e.plz || "") + ((e.ortsteil && e.ortsteil !== e.ort) ? " (" + e.ortsteil + ")" : "")).trim();
  }
  function personName(pid) { var e = PERS[pid]; return e ? vollerName(e) : "unknown person"; }
  function ergaenztTag(e) { return e && e.ergaenzt ? " <span class='ergaenzt' title='Added information, not from the residents list'>added</span>" : ""; }
  function haushaltName(hh) { var v = PERS[hh.vorstand || hh.person_ids[0]]; return "Household " + (v ? v.familienname : ""); }

  /* ---------- Anträge: Registrierung aus dem gemeinsamen Log oder Erfassung am Schalter (lokal) ---------- */
  /* Prüfweg je Haushalt (Festlegung 17.11.2026; nur Anzeige, nicht Teil des Schemas):
     schalter = Antrag aus der FoodAllo-App, Prüfung am Schalter (offener Vorgang);
     online_ausweis = in der Oberfläche als bestätigt geführt, bis das IDENTITY_VERIFIED im gemeinsamen Log steht;
     schalter_erfassung = Erfassung am Schalter, Bezug über die Lebensmittelkarte (Papier). */
  var PRUEFWEG = {
    "FA-HH-14729140-000122": { weg: "schalter", antrag_zeit: W.zeit("2026-11-17T08:42:00+01:00") },
    "FA-HH-14729140-000123": { weg: "online_ausweis", antrag_zeit: W.zeit("2026-11-16T18:05:00+01:00"), pruef_zeit: W.zeit("2026-11-16T18:07:00+01:00") },
    "FA-HH-14729140-000124": { weg: "schalter_erfassung" }
  };
  var PRUEFWEG_DE = { schalter: "Register check (without eID)", online_ausweis: "Digital ID (eID)", schalter_erfassung: "Counter registration" };
  /* Anzeige des Prüfwegs passend zur neuen Registrierung: eID aus dem Antrag (eid_vorhanden) hat Vorrang; interne Schlüssel bleiben unverändert. */
  function pruefwegCode(pid) { var a = antrag(pid); if (a && a.person && a.person.eid_vorhanden === true) return "online_ausweis"; return pruefweg(pid); }
  function pruefwegText(pid) { return PRUEFWEG_DE[pruefwegCode(pid)] || "—"; }
  /* Fiktive Demo-Mailadressen der Haushaltsvorstände (nur Anzeige, wenn der Antrag keine Mailadresse mitbringt). */
  var DEMO_MAIL = { "FA-P-14729140-000011": "martin.mueller@example.co.uk", "FA-P-14729140-000014": "marvin.meier@example.co.uk", "FA-P-14729140-000018": "tom.schulze@example.co.uk" };
  /* Mailadresse des Anmelders: alle Feldvarianten aus der Customer App (person.mailadresse/email, payload.mailadresse/email, antragsteller.email). */
  function mailVon(pid) {
    var a = antrag(pid), p = (a && a.person) || {}, r = (a && a.roh) || {}, at = r.antragsteller || p.antragsteller || {};
    var m = p.mailadresse || p.email || r.mailadresse || r.email || at.mailadresse || at.email || "";
    m = String(m).trim();
    if (m) return m;
    var e = PERS[pid], hh = e && HH[e.haushalt_id];
    return (hh && hh.vorstand === pid && DEMO_MAIL[pid]) || "";
  }
  function zustellungVon(pid) { var a = antrag(pid); return (a && ((a.person && a.person.zustellung) || a.zustellung)) || ""; }
  function nutzungText(pid, hh) {
    var a = antrag(pid), k = (a && a.person && a.person.kanal) || (hh && hh.kanal) || "app", z = zustellungVon(pid);
    if (k !== "papier") return "FoodAllo app";
    return "Printed food ration card" + (z === "post" ? " (Postal delivery)" : z === "abholung" ? " (Collection at the council)" : "");
  }
  function pruefweg(pid) { var e = PERS[pid]; var w = e && PRUEFWEG[e.haushalt_id]; return w ? w.weg : (e && e.kanal === "papier" ? "schalter_erfassung" : "schalter"); }
  function logIdentitaet(pid) { return log().some(function (ev) { return ev.typ === "IDENTITY_VERIFIED" && ev.payload && ev.payload.person_id === pid; }); }
  function schalterLokal() { return lesen(SPEICHER.schalter, []); }
  function antrag(pid) {
    var l = log();
    for (var i = 0; i < l.length; i++) {
      var ev = l[i];
      if (ev.typ === "PERSON_REGISTERED" && ev.payload && ev.payload.person && ev.payload.person.person_id === pid) {
        var schalter = ev.payload.kanal === "papier";
        var p = ev.payload.person;
        var ang = Array.isArray(ev.payload.angehoerige) ? ev.payload.angehoerige : (Array.isArray(p.angehoerige) ? p.angehoerige : []);
        return { zeit: ev.zeit_ereignis, weg: schalter ? "schalter" : "app", altersgruppe: p.altersgruppe, person: p, angehoerige: ang, zustellung: ev.payload.zustellung, roh: ev.payload, lokal: false, ausweis: schalter, uebermittelt: schalter };
      }
    }
    var s = schalterLokal();
    for (var j = 0; j < s.length; j++) if (s[j].person_ids.indexOf(pid) !== -1) return { zeit: s[j].zeit, weg: "schalter", altersgruppe: PERS[pid].altersgruppe, lokal: true, ausweis: s[j].ausweis_geprueft, exportiert_am: s[j].exportiert_am };
    var w = PERS[pid] && PRUEFWEG[PERS[pid].haushalt_id];
    if (w && w.antrag_zeit) return { zeit: w.antrag_zeit, weg: "app", altersgruppe: PERS[pid].altersgruppe, lokal: false, vorlaeufig: true };
    return null;
  }

  /* ---------- Status Identitätsprüfung: zeitlich letztes Ereignis gilt ---------- */
  function entscheidungenLokal() { return lesen(SPEICHER.entscheidungen, []); }
  function statusVerlauf(pid) {
    var v = [];
    var a = antrag(pid);
    if (a) v.push({ zeit: a.zeit, art: "eingang", text: a.weg === "app" ? "Application received via the FoodAllo app" : "Registered at the counter" + (a.lokal ? (a.exportiert_am ? " · transmitted " + datumZeit(a.exportiert_am) : " · not yet transmitted") : " · identity card presented") });
    log().forEach(function (ev) {
      if (ev.typ === "IDENTITY_VERIFIED" && ev.payload && ev.payload.person_id === pid) {
        var s = ev.payload.verifikation.status;
        v.push({ zeit: ev.zeit_ereignis, art: "status", status: s, text: s === "offen" ? "Check opened" : (s === "bestaetigt" ? "Identity confirmed" + (pruefweg(pid) === "online_ausweis" ? " (online ID function)" : (pruefweg(pid) === "schalter_erfassung" ? " (counter registration)" : "")) : "Application rejected"), quelle: "gemeinsam" });
      }
    });
    var w = PERS[pid] && PRUEFWEG[PERS[pid].haushalt_id];
    if (w && w.weg === "online_ausweis" && !logIdentitaet(pid)) v.push({ zeit: w.pruef_zeit, art: "status", status: "bestaetigt", text: "Identity confirmed via the online ID function · transfer to the shared records pending", quelle: "online" });
    entscheidungenLokal().forEach(function (e) {
      if (e.person_id !== pid) return;
      v.push({ zeit: e.zeit, art: "status", status: e.status, text: (e.status === "bestaetigt" ? "Identity confirmed" : "Application rejected") + (e.begruendung ? " – " + e.begruendung : "") + (e.kennung ? " (" + e.kennung + ")" : "") + (e.exportiert_am ? " · transmitted " + datumZeit(e.exportiert_am) : " · not yet transmitted"), quelle: "lokal" });
    });
    v.sort(function (x, y) { return x.zeit < y.zeit ? -1 : x.zeit > y.zeit ? 1 : 0; });
    return v;
  }
  function aktuellerStatus(pid) {
    if (PERS[pid] && PERS[pid].demo_status) return { status: PERS[pid].demo_status, zeit: null, lokal: false, quelle: "demo" };
    var v = statusVerlauf(pid).filter(function (x) { return x.art === "status"; });
    if (v.length) return { status: v[v.length - 1].status, zeit: v[v.length - 1].zeit, lokal: v[v.length - 1].quelle === "lokal", quelle: v[v.length - 1].quelle };
    var a = antrag(pid);
    return { status: a ? "offen" : "ausstehend", zeit: a ? a.zeit : null, lokal: false };
  }
  var STATUS_DE = { offen: "open", bestaetigt: "confirmed", abgelehnt: "rejected", ausstehend: "application pending" };
  function statusPill(s) { return "<span class='status " + (s === "ausstehend" ? "grau" : esc(s)) + "'>" + esc(STATUS_DE[s] || s) + "</span>"; }

  var ALTER_DE = { adult: "Adult (18 to 64 years)", elderly: "Older person (65 years and over)", child: "Child (under 18 years)", infant: "Infant (under 3 years)" };
  var KANAL_DE = { app: "FoodAllo app", papier: "Food ration card (paper)", schalter: "Visit to the counter" };
  function alterAm(geb, stichtag) {
    if (!geb) return null;
    var g = geb.split("-").map(Number), s = stichtag.split("-").map(Number);
    var a = s[0] - g[0];
    if (s[1] < g[1] || (s[1] === g[1] && s[2] < g[2])) a--;
    return a;
  }
  function passtAlter(gruppe, alter) {
    if (alter == null || !gruppe) return null;
    if (gruppe === "infant") return alter < 3;
    if (gruppe === "child") return alter < 18;
    if (gruppe === "elderly") return alter >= 65;
    return alter >= 18 && alter < 65;
  }
  var PLZ_FROHBURG = ["EX1 1AA"]; /* fictional postcode of Sampletown */
  function abgleich(e) {
    var z = [], a = antrag(e.person_id);
    z.push({ pruef: "Application", erg: a ? "ok" : "offen", text: a ? (a.weg === "app" ? "via the FoodAllo app, " : "at the counter, ") + datumZeit(a.zeit) : "not yet received" });
    var wohnort = /sampletown/i.test(e.ort || "") || PLZ_FROHBURG.indexOf(e.plz) !== -1;
    z.push({ pruef: "Residence in Sampletown", erg: wohnort ? "ok" : "nein", text: wohnort ? "matches" + (e.ortsteil ? " (locality " + e.ortsteil + ")" : "") : "differs: " + (e.ort || "—") });
    var hw = e.wohnungsstatus !== "Secondary residence";
    z.push({ pruef: "Main residence", erg: hw ? "ok" : "nein", text: hw ? "yes" : "secondary residence only" });
    if (a) {
      var alter = alterAm(e.geburtsdatum, W.datum("2026-11-17")), pa = passtAlter(a.altersgruppe, alter);
      z.push({ pruef: "Age stated in the application", erg: pa == null ? "offen" : (pa ? "ok" : "nein"), text: pa == null ? "cannot be checked" : (alter + " years according to the register, " + (pa ? "matches" : "does not match") + " the statement ‘" + (ALTER_DE[a.altersgruppe] || "") + "’") });
    }
    if (e.rolle_im_haushalt === "Head of household") {
      if (a && a.weg === "schalter") z.push({ pruef: "Identity card", erg: a.ausweis ? "ok" : "offen", text: a.ausweis ? "presented and checked at the counter (no. " + (e.ausweisnummer || "—") + ")" : "not presented" });
      else if (pruefweg(e.person_id) === "schalter") {
        var angabe = String((a && a.person && a.person.personalausweisnummer) || e.ausweisnummer || "").trim();
        if (!e.ausweisnummer) z.push({ pruef: "Passport / photo ID", erg: "offen", text: "no number in the register" + (angabe ? ", stated in application: No. " + angabe : "") });
        else if (!angabe) z.push({ pruef: "Passport / photo ID", erg: "offen", text: "no ID number stated in application" });
        else if (angabe.toUpperCase() === String(e.ausweisnummer).toUpperCase()) z.push({ pruef: "Passport / photo ID", erg: "ok", text: "No. " + angabe + " matches register" + (e.online_ausweis ? ", Digital ID enabled" : "") });
        else z.push({ pruef: "Passport / photo ID", erg: "nein", text: "Stated No. " + angabe + " differs from register (No. " + e.ausweisnummer + ")" });
      }
      else z.push({ pruef: "Identity card", erg: e.ausweisnummer ? "ok" : "offen", text: (e.ausweisnummer ? "No. " + e.ausweisnummer + " in the register" : "no number in the register") + (e.online_ausweis ? ", online ID function activated" : "") });
    } else {
      z.push({ pruef: "Membership of the household", erg: "ok", text: (e.rolle_im_haushalt || "Household member") + (e.ergaenzt ? " (added information)" : "") });
    }
    return z;
  }
  function adresseAntrag(x) {
    if (!x) return "";
    var str = ((x.strasse || "") + " " + (x.hausnummer || "")).trim();
    var ort = ((x.wohnort || "") + " " + (x.plz || "")).trim();
    return [str, ort].filter(Boolean).join(", ");
  }
  function ergZeichen(erg) {
    if (erg === "ok") return "<span class='pruef-ok'>✓</span>";
    if (erg === "nein") return "<span class='pruef-nein'>✗</span>";
    return "<span class='pruef-offen'>?</span>";
  }

  /* ---------- Ereignisentwürfe (Schema v1.2), nur lokal, nie automatisch in den gemeinsamen Log ---------- */
  function huelle(typ, payload, zeit) {
    return { ereignis_id: "FA-E-" + uuid4(), typ: typ, zeit_ereignis: zeit, zeit_empfang: null, quelle_system: "desktop", payload: payload, schema_version: 1 };
  }
  function verifikation(status, zeit) { return { status: status, stelle: STELLE_MELDEBEHOERDE, verfahren: "synthetisch", zeit: zeit }; }
  function entscheide(pid, status, grund, nachweis) {
    var zeit = jetztBerlin();
    var l = entscheidungenLokal();
    l.push({ person_id: pid, status: status, begruendung: grund || "", nachweis: nachweis || "", zeit: zeit, kennung: state.kennung || "",
      ereignis: huelle("IDENTITY_VERIFIED", { person_id: pid, verifikation: verifikation(status, zeit) }, zeit), exportiert_am: null });
    schreiben(SPEICHER.entscheidungen, l);
  }
  function zuruecknehmen(pid) {
    var l = entscheidungenLokal();
    for (var i = l.length - 1; i >= 0; i--) if (l[i].person_id === pid && !l[i].exportiert_am) { l.splice(i, 1); break; }
    schreiben(SPEICHER.entscheidungen, l);
  }
  /* Erfassung am Schalter: PERSON_REGISTERED mit kanal=papier (Schreibrecht der Desktopversion erst ab Version 1.2) */
  function erfasseAmSchalter(hid, pids, ausweis, angaben) {
    angaben = angaben || {};
    var hh = HH[hid], zeit = jetztBerlin();
    var evs = pids.map(function (pid) {
      var e = PERS[pid];
      return huelle("PERSON_REGISTERED", {
        kanal: "papier",
        person: (function () {
          var p = { person_id: pid, haushalt_id: hid, ags_wohnsitz: hh.ags, altersgruppe: e.altersgruppe, flags: e.flags || [], kanal: angaben.kanal === "app" ? "app" : "papier",
            verifikation: verifikation("offen", zeit), anzeigename_demo: "Person " + nummer(pid), zustaendige_kommune: "Sampletown Council" };
          if (angaben.zustellung) p.zustellung = angaben.zustellung;
          if (angaben.mailadresse && pid === hh.vorstand) p.mailadresse = angaben.mailadresse;
          return p;
        })(),
        haushalt: { haushalt_id: hid, ags: hh.ags, groesse: hh.groesse, person_ids: hh.person_ids.slice() }
      }, zeit);
    });
    var l = schalterLokal();
    l.push({ haushalt_id: hid, person_ids: pids, zeit: zeit, kennung: state.kennung || "", ausweis_geprueft: !!ausweis, ereignisse: evs, exportiert_am: null });
    schreiben(SPEICHER.schalter, l);
  }
  function schalterZuruecknehmen(hid) {
    var l = schalterLokal().filter(function (s) { return !(s.haushalt_id === hid && !s.exportiert_am); });
    schreiben(SPEICHER.schalter, l);
  }
  function offeneEreignisse() {
    var out = [];
    schalterLokal().forEach(function (s) { if (!s.exportiert_am) out = out.concat(s.ereignisse); });
    entscheidungenLokal().forEach(function (e) { if (!e.exportiert_am) out.push(e.ereignis); });
    return out.sort(function (a, b) { return a.zeit_ereignis < b.zeit_ereignis ? -1 : a.zeit_ereignis > b.zeit_ereignis ? 1 : 0; });
  }
  function alleEreignisse() {
    var out = [];
    schalterLokal().forEach(function (s) { out = out.concat(s.ereignisse); });
    entscheidungenLokal().forEach(function (e) { out.push(e.ereignis); });
    return out.sort(function (a, b) { return a.zeit_ereignis < b.zeit_ereignis ? -1 : a.zeit_ereignis > b.zeit_ereignis ? 1 : 0; });
  }
  function jsonl(evs) { return evs.length ? evs.map(function (e) { return JSON.stringify(e); }).join("\n") + "\n" : ""; }
  /* PDF export only (no JSONL in a foreign format): transmission list of the entries not yet transmitted. PDF writer: assets/pdfexport.js (FAPdf). */
  var PDF_T = {"titel":"Transmission list – Registration office, Sampletown","erstellt":"Created","spalten":["Date and time","Action","Person","Household","Result and justification","User ID"],"pruef":"Verification decision","schalter":"Registered at the counter","person":"Person","ok":"Identity confirmed","nein":"Application rejected","offen":"Verification created","ausweis":"identity card presented","nachweis":"Evidence","seite":"Page {n} of {m}","fuss":"FoodAllo Desktop version · demonstration with fictional data","summe1":"1 entry","summeN":" entries","schluss":"In this beta the list is not read by any other office.","datei":"registration-office-sampletown-","uhr":"","sep":", "};
  function pdfBlob() {
    var T = PDF_T, zeilen = [], n = 0;
    function zeitZ(z) { return datum(z) + (String(z).slice(11, 16) ? T.sep + String(z).slice(11, 16) + T.uhr : ""); }
    entscheidungenLokal().forEach(function (e) {
      if (e.exportiert_am) return; n++;
      var hid = PERS[e.person_id] ? PERS[e.person_id].haushalt_id : "";
      var erg = (e.status === "bestaetigt" ? T.ok : (e.status === "offen" ? T.offen : T.nein)) + (e.begruendung ? " – " + e.begruendung : "") + (e.nachweis ? " · " + T.nachweis + ": " + e.nachweis : "");
      zeilen.push([e.zeit, T.pruef, T.person + " " + nummer(e.person_id), nummer(hid), erg, e.kennung || ""]);
    });
    schalterLokal().forEach(function (s) {
      if (s.exportiert_am) return; n += s.ereignisse.length;
      zeilen.push([s.zeit, T.schalter, s.person_ids.map(function (p) { return T.person + " " + nummer(p); }).join(", "), nummer(s.haushalt_id), s.ausweis_geprueft ? T.ausweis : "", s.kennung || ""]);
    });
    zeilen.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
    zeilen.forEach(function (z) { z[0] = zeitZ(z[0]); });
    var jetzt = jetztBerlin();
    var sp = [{ t: T.spalten[0], b: 2.9 }, { t: T.spalten[1], b: 2.3 }, { t: T.spalten[2], b: 2.3 }, { t: T.spalten[3], b: 1.5 }, { t: T.spalten[4], b: 3.1 }, { t: T.spalten[5], b: 2.3 }];
    return FAPdf.erstellen({ titel: T.titel, kopf: [T.erstellt + ": " + zeitZ(jetzt)], spalten: sp, zeilen: zeilen, schluss: [n === 1 ? T.summe1 : n + T.summeN, T.schluss], fuss: T.fuss, seite: T.seite, rtl: document.documentElement.dir === "rtl", sprache: document.documentElement.lang || "en" });
  }
  function exportiere() {
    var evs = offeneEreignisse();
    if (!evs.length) return;
    var t = jetztBerlin(), blob;
    try { blob = pdfBlob(); } catch (err) { window.alert(PDF_T.titel + ": " + String(err && err.message || err)); return; }
    FAPdf.speichern(blob, PDF_T.datei + t.slice(0, 10).replace(/-/g, "") + "-" + t.slice(11, 19).replace(/:/g, ""));
    var l = entscheidungenLokal(); l.forEach(function (e) { if (!e.exportiert_am) e.exportiert_am = t; }); schreiben(SPEICHER.entscheidungen, l);
    var s = schalterLokal(); s.forEach(function (e) { if (!e.exportiert_am) e.exportiert_am = t; }); schreiben(SPEICHER.schalter, s);
    render();
  }
  function exportMeldung() {
    var n = offeneEreignisse().length;
    if (!n) return "";
    return "<div class='meldung warn no-print'><strong>" + n + " entr" + (n === 1 ? "y" : "ies") + " not yet transmitted.</strong> " +
      "<button type='button' id='btn-export' class='primaer'>Create transmission list as PDF</button></div>";
  }
  function exportBinden() { if ($("btn-export")) $("btn-export").onclick = exportiere; }

  /* ---------- Sichtrechte ---------- */
  function darfFaelle() { return Z.pruefeSichtrecht(state.rolle, { typ: "person", ags: Z.AGS_FROHBURG }).erlaubt; }
  function darfKarten() { return Z.pruefeSichtrecht(state.rolle, { typ: "papierkarte", ags: Z.AGS_FROHBURG }).erlaubt; }
  function darfStellen() { return Z.pruefeSichtrecht(state.rolle, { typ: "bestand_stelle", ags: Z.AGS_FROHBURG }).erlaubt; }
  function darfAggregat(ags, ebene) { return Z.pruefeSichtrecht(state.rolle, { typ: "aggregat", ags: ags, aggregationsebene: ebene }).erlaubt; }
  function darfKennzahl(ags, ebene) { return Z.pruefeSichtrecht(state.rolle, { typ: "kennzahl", ags: ags, aggregationsebene: ebene }).erlaubt; }
  /* Fallzahlen über die zentrale Prüfung inkl. Kleinzahlunterdrückung */
  function fallzahl(n, ags) {
    var r = Z.pruefeSichtrecht(state.rolle, { typ: "kennzahl", kennzahl_typ: "fallzahl", anzahl: n, ags: ags });
    if (!r.erlaubt) return "—";
    if (r.unterdruecken) return "<span class='kleinzahl' title='Values below " + Z.KLEINZAHL_STANDARD + " are not shown'>below " + Z.KLEINZAHL_STANDARD + "</span>";
    return fmtZahl(n, 0);
  }

  /* ---------- Kennzahlen Sampletown ---------- */
  function kohorte() {
    var c = { haushalte: HAUSHALTE.length, personen: PERSONEN.length, bestaetigt: 0, offen: 0, abgelehnt: 0, ausstehend: 0, papier: 0, karten: 0 };
    PERSONEN.forEach(function (p) { c[aktuellerStatus(p.person_id).status]++; });
    HAUSHALTE.forEach(function (h) { if (h.kanal === "papier") { c.papier++; c.karten += kartenHH(h).length; } });
    return c;
  }
  function buchungen(periodeId) { return D.buchungen.filter(function (b) { return b.periode_id === periodeId; }); }
  function summe(liste, art) { var s = 0; liste.forEach(function (b) { if (b.artikel_id === art) s += Number(b.menge) || 0; }); return s; }
  /* Bestand = Szenariobestand + Bewegungen der Retail App (Wareneingang +, Ausgabe -, Storno hebt die Ausgabe auf; Quelle: Abgleich, siehe
     beta/data/ABGLEICH-RETAIL-DESKTOP.md). Je Ausgabestelle und Ware nie unter 0; die Summe je Ware folgt den Bewegungen und bleibt ebenfalls >= 0.
     Bestandskorrekturen der Retail App (Typ bestandskorrektur, Mengenänderung) zählen mit. Der Startbestand der Retail App ist dieser Szenariobestand
     (beta/retail-app/daten/anfangsbestand.jsonl), absolute Bestände stimmen daher in beiden Apps überein. */
  var BEW = null, BESTAND_AKT = null;
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function retailBewegungen() {
    if (BEW) return BEW;
    var d = {}, a = {}, l = ABG ? ABG.lies() : { ausgaben: [], wareneingaenge: [] };
    function dazu(x, vz) { (x.positionen || []).forEach(function (q) { var k = x.ausgabestelle_id + "|" + q.artikel_id, m = Number(q.menge) || 0; d[k] = r3((d[k] || 0) + vz * m); a[q.artikel_id] = r3((a[q.artikel_id] || 0) + vz * m); }); }
    l.ausgaben.forEach(function (x) { dazu(x, -1); });
    l.wareneingaenge.forEach(function (x) { dazu(x, 1); });
    (l.korrekturen || []).forEach(function (x) { dazu(x, 1); });   /* Bestandskorrektur der Retail App: Mengenänderung, auch negativ */
    BEW = { stelle: d, ware: a }; return BEW;
  }
  function bestaendeAkt() { /* Liste wie D.bestaende, je Eintrag mit den Retail-Bewegungen */
    if (BESTAND_AKT) return BESTAND_AKT;
    var bew = retailBewegungen().stelle, rest = {}, liste = [];
    Object.keys(bew).forEach(function (k) { rest[k] = bew[k]; });
    D.bestaende.forEach(function (b) {
      var k = b.ausgabestelle_id + "|" + b.artikel_id, c = {}; Object.keys(b).forEach(function (f) { c[f] = b[f]; });
      c.menge = Math.max(0, r3((Number(b.menge) || 0) + (bew[k] || 0))); delete rest[k]; liste.push(c);
    });
    Object.keys(rest).forEach(function (k) { /* Ausgabestelle mit Retail-Bewegung, aber ohne Szenariobestand dieser Ware */
      var i = k.indexOf("|"), ast = k.slice(0, i), id = k.slice(i + 1);
      if (STELLEN_ARTIKEL.indexOf(id) === -1 || !stelleById(ast) || !(rest[k] > 0)) return;
      liste.push({ bestand_id: "FA-S-" + ast + "-" + id, ausgabestelle_id: ast, artikel_id: id, menge: rest[k], einheit: artikel(id).einheit });
    });
    BESTAND_AKT = liste; return liste;
  }
  function bestand(art) {
    var s = 0; D.bestaende.forEach(function (b) { if (b.artikel_id === art) s += Number(b.menge) || 0; });
    return Math.max(0, r3(s + (retailBewegungen().ware[art] || 0)));
  }
  function retailAusgabeSumme(art) { var s = 0; retailAusgaben().forEach(function (x) { x.positionen.forEach(function (q) { if (q.artikel_id === art) s += Number(q.menge) || 0; }); }); return r3(s); }
  function reichweite(art) {
    var s = 0;
    D.buchungen.forEach(function (b) { var t = String(b.zeit).slice(0, 10); if (b.artikel_id === art && t >= W.datum("2026-11-10") && t <= W.datum("2026-11-17")) s += Number(b.menge); });
    var schnitt = s / 7;
    return schnitt > 0 ? bestand(art) / schnitt : null;
  }
  function stoerungen() {
    var akt = {};
    log().forEach(function (ev) {
      if (ev.typ === "SUPPLY_DISRUPTION_DECLARED") akt[ev.payload.stoerung_id] = { p: ev.payload, ende: null };
      if (ev.typ === "SUPPLY_DISRUPTION_ENDED" && akt[ev.payload.stoerung_id]) akt[ev.payload.stoerung_id].ende = ev.payload.ende || ev.zeit_ereignis;
    });
    return Object.keys(akt).map(function (k) { return akt[k]; });
  }
  function gemeindeName(ags) {
    var g = A.gemeinden_landkreis_leipzig;
    for (var i = 0; i < g.length; i++) if (g[i].ags === ags) return g[i].name;
    return "Municipality";
  }
  var STOERUNG_DE = { trinkwasser: "Drinking water supply" };

  /* ---------- Lebensmittelkarte (Entwurf) für Haushalte mit Bezug über Papier ---------- */
  function maxNr(liste, re) { var m = 0; liste.forEach(function (s) { var x = String(s).match(re); if (x) m = Math.max(m, parseInt(x[1], 10)); }); return m; }
  var NUMMERN = (function () {
    var pk = [], gs = [], per = PERIODE_LAUFEND.replace("FA-PER-", "");
    D.papierkarten.forEach(function (k) { pk.push(k.papierkarte_id); });
    D.gutscheine.forEach(function (g) { gs.push(g.gutschein_id); });
    log().forEach(function (ev) {
      var g = ev.payload && ev.payload.gutschein; if (g) { gs.push(g.gutschein_id); if (g.papierkarte_id) pk.push(g.papierkarte_id); }
      if (ev.payload && ev.payload.papierkarte_id) pk.push(ev.payload.papierkarte_id);
    });
    (D.meta.reservierte_gutscheine_20261116 || []).forEach(function (x) { gs.push(x); });
    return { pk: maxNr(pk, /^FA-PK-14729140-(\d{6})$/), gs: maxNr(gs, new RegExp("^FA-V-" + per + "-(\\d{6})$")), per: per };
  })();
  /* Haushalte mit Bezug über die App bekommen auf Wunsch dieselbe Lebensmittelkarte zum Drucken. Kartennummer, wenn der Gutschein
     der laufenden Woche keine papierkarte_id hat: reguläre Karte = laufende Nummer des Haushalts wie im gemeinsamen Log
     (Schulze FA-HH-…-000124 → FA-PK-…-000124, Becker 900001 → 900001), also Meier FA-PK-14729140-000123;
     Zusatz Trinkwasser = nächste freie Nummer nach dem Log (Meier FA-PK-14729140-000068). */
  var APP_PK = (function () {
    var stoerung = [], m = {};
    log().forEach(function (ev) {
      var g = ev.typ === "VOUCHER_ISSUED" && ev.payload && ev.payload.gutschein, hh = g && HH[g.haushalt_id];
      if (!g || !hh || hh.kanal !== "app" || hh.demo || g.periode_id !== PERIODE_LAUFEND || g.papierkarte_id) return;
      if (g.anlass === "stoerung") stoerung.push(g.gutschein_id); else m[g.gutschein_id] = "FA-PK-14729140-" + g.haushalt_id.slice(-6);
    });
    stoerung.sort().forEach(function (id, i) { m[id] = "FA-PK-14729140-" + ("00000" + (NUMMERN.pk + i + 1)).slice(-6); });
    m.anzahl = stoerung.length; return m;
  })();
  function papierCode(pkId) {
    var m = pkId.match(/^FA-PK-(\d{8})-(\d{6})$/), z = m[1] + m[2], r = 0;
    for (var i = 0; i < z.length; i++) r = (r * 10 + Number(z[i])) % 97;
    var pz = ("0" + (98 - (r * 100) % 97)).slice(-2);
    return { code_anzeige: pkId + "-" + pz, code_barcode: "FAPK" + z + pz };
  }
  /* Gutscheine des Haushalts im laufenden Zeitraum aus dem gemeinsamen Log, nach Anlass getrennt (v1.2):
     regulaer = Periodengutschein, stoerung = Zusatzgutschein bei Versorgungsstörung (eigene Karte bei Papier). */
  function gutscheineHH(hid) {
    var r = { regulaer: null, stoerung: [] };
    log().forEach(function (ev) {
      var g = ev.typ === "VOUCHER_ISSUED" && ev.payload && ev.payload.gutschein;
      if (!g || g.haushalt_id !== hid || g.periode_id !== PERIODE_LAUFEND) return;
      if (g.anlass === "stoerung") r.stoerung.push(g); else if (!r.regulaer) r.regulaer = g;
    });
    return r;
  }
  function stoerungAktiv(sid) {
    var aktiv = false;
    log().forEach(function (ev) {
      if (!ev.payload || ev.payload.stoerung_id !== sid) return;
      if (ev.typ === "SUPPLY_DISRUPTION_DECLARED") aktiv = !ev.payload.ende || ev.payload.ende > jetztBerlin();
      if (ev.typ === "SUPPLY_DISRUPTION_ENDED") aktiv = false;
    });
    return aktiv;
  }
  function wasserMenge(g) { var m = 0; (g.positionen || []).forEach(function (q) { if (q.artikel_id === "water") m += Number(q.zugeteilt_max) || 0; }); return m; }
  /* Alle Lebensmittelkarten eines Papierhaushalts: reguläre Karte (aus dem Log oder als Entwurf) und je Störung eine Zusatzkarte */
  function kartenHH(hh) {
    if (hh.demo) return [{ art: "regulaer", berechtigt: hh.person_ids.slice(),
      karte: { papierkarte_id: BECKER.papierkarte_id, haushalt_id: BECKER.haushalt_id, code_anzeige: BECKER.code_anzeige, code_barcode: BECKER.code_barcode, status: "ausgestellt" },
      gutschein: { gutschein_id: BECKER.gutschein_id_vorlage.replace("{MONTAG_YYYYMMDD}", PERIODE_LAUFEND.slice(7)), periode_id: PERIODE_LAUFEND,
        haushalt_id: BECKER.haushalt_id, kanal: "papier", papierkarte_id: BECKER.papierkarte_id, positionen: BECKER.positionen } },
      kraftstoffKarteBecker()];
    var gs = gutscheineHH(hh.haushalt_id), out = [];
    var berechtigt = hh.person_ids.filter(function (pid) { return aktuellerStatus(pid).status === "bestaetigt"; });
    if (!berechtigt.length) return []; /* Karte nach abgeschlossener Prüfung */
    var pkVon = function (g) { return g.papierkarte_id || APP_PK[g.gutschein_id] || null; };
    if (gs.regulaer && pkVon(gs.regulaer)) {
      var c0 = papierCode(pkVon(gs.regulaer));
      out.push({ art: "regulaer", karte: { papierkarte_id: pkVon(gs.regulaer), gutschein_id: gs.regulaer.gutschein_id, code_anzeige: c0.code_anzeige, code_barcode: c0.code_barcode, status: "ausgestellt" }, gutschein: gs.regulaer, berechtigt: berechtigt });
    } else {
      var e = karteEntwurf(hh);
      if (e) { e.art = "regulaer"; e.entwurf = true; out.push(e); }
    }
    gs.stoerung.forEach(function (g) {
      if (!pkVon(g)) return;
      var c = papierCode(pkVon(g));
      out.push({ art: "stoerung", karte: { papierkarte_id: pkVon(g), gutschein_id: g.gutschein_id, code_anzeige: c.code_anzeige, code_barcode: c.code_barcode, status: "ausgestellt" }, gutschein: g, berechtigt: berechtigt, aktiv: stoerungAktiv(g.stoerung_id) });
    });
    return out;
  }
  /* Zusatzkarte Kraft- und Brennstoffe (Familie Becker): 50 Liter Benzin ODER Diesel je Woche, gemeinsam, nur bei Total-Tankstelle Sampletown.
     Sync-Namen (Vorschlag, bis Customer/Retail App sie festlegen): Kartenart "kraftstoff", Waren "benzin"/"diesel", Ausgabestelle FA-R-14729140-0029. */
  var KRAFTSTOFF = { menge: 50, waren: ["benzin", "diesel", "kraftstoff"], stelle: "FA-R-14729140-0029", pk: "FA-PK-14729140-900002" };
  function istKraftstoff(id) { return KRAFTSTOFF.waren.indexOf(id) !== -1; }
  function kraftstoffKarteBecker() {
    var mo = PERIODE_LAUFEND.slice(7), c = papierCode(KRAFTSTOFF.pk);
    return { art: "kraftstoff", berechtigt: BECKER.personen.map(function (x) { return x.person_id; }),
      karte: { papierkarte_id: KRAFTSTOFF.pk, haushalt_id: BECKER.haushalt_id, code_anzeige: c.code_anzeige, code_barcode: c.code_barcode, status: "ausgestellt" },
      gutschein: { gutschein_id: "FA-V-" + mo + "-900002", periode_id: PERIODE_LAUFEND, haushalt_id: BECKER.haushalt_id, kanal: "papier", papierkarte_id: KRAFTSTOFF.pk, anlass: "kraftstoff",
        positionen: [{ artikel_id: "kraftstoff", einheit: "L", zugeteilt_max: KRAFTSTOFF.menge, eingeloest: 0, rest: KRAFTSTOFF.menge }] } };
  }
  var KARTENART_DE = { regulaer: "Food ration card", stoerung: "Drinking water ration card", kraftstoff: "Supplementary fuel card" };
  /* Zusatzkarten und reguläre Karte folgen derselben Kartenstufe (Übertragung des deutschen Stands 19641a5) */
  function ksEndung() { return kartenstufe() === 2 ? "supply voucher" : "entitlement certificate"; }
  function kartenartName(art) { var b = KARTENART_DE[art] || ""; return b && KST ? b + " – " + ksEndung() : b; }
  /* ---------- Abgleich Retail App (assets/abgleich.js): nur zur Laufzeit, nur auf diesem Gerät ---------- */
  var ABG = window.FOODALLO_ABGLEICH || null, ABG_HINWEIS = "Demo: synchronisation on this device only";
  function abgHinweis() { /* Demo-Server erreichbar: gemeinsamer Abgleich; sonst Rückfall im selben Browser */
    ABG_HINWEIS = ABG && ABG.server && ABG.server().verbunden ? "Demo: shared synchronisation via the demo server" : "Demo: synchronisation on this device only";
  }
  /* Laufende Aktualisierung: Daten aus dem Abgleich ändern sich ohne Neuladen. Neu aufgebaut wird nur eine Ansicht, die Abgleichdaten
     zeigt (Haushalte, Lebensmittelkarten, Bestands- und Ausgabeübersicht), und nur wenn sich Daten oder der Verbindungszustand
     geändert haben. Nicht während des Drucks und nicht, solange in einem Textfeld getippt wird (dann nach dem Verlassen). */
  var ABG_ANSICHTEN = ["haushalte", "karten", "uebersicht", "lage", "ausgabestellen", "bestaende"], abgDruck = false, abgAufschub = false, abgZustand = "";
  function abgTippt() { var a = document.activeElement; return !!(a && $("inhalt") && $("inhalt").contains(a) && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && /^(text|search|)$/.test(a.type)))); }
  function abgAenderung() {
    abgHinweis();
    if (!state.rolle || ABG_ANSICHTEN.indexOf(state.ansicht) === -1) { abgAufschub = false; return; }
    if (abgDruck || abgTippt()) { abgAufschub = true; return; }
    abgAufschub = false; var y = window.pageYOffset; render(); window.scrollTo(0, y);
  }
  function abgNachholen() { if (abgAufschub) abgAenderung(); }
  function abgUhr(ms) { try { return new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }); } catch (e) { return ""; } }
  function abgAnzeige(st) { /* Kopfzeile: nur diesen Text ändern, nie die Ansicht */
    var el = $("kopf-abgleich"); if (!el) return;
    var z = st.zustand, s = ABG && ABG.server ? ABG.server() : {}, t = st.zuletzt ? " · last " + abgUhr(st.zuletzt) : "", text, klasse;
    if (z === "verbunden") { text = "Sync: connected" + t; klasse = "ok"; }
    else if (z === "offline") { text = "Sync: offline, this browser only" + t; klasse = "offline"; }
    else if (z === "fehler") { text = "Sync: error (" + (s.fehler || "unusable response") + "), retrying" + t; klasse = "fehler"; }
    else if (z === "start") { text = "Sync: connecting …"; klasse = "offline"; }
    else { text = "Sync: this browser only"; klasse = "offline"; }
    el.textContent = text; el.className = "kopf-abgleich no-print " + klasse; el.setAttribute("data-zustand", z);
    var rz = $("demoreset-zustand"); if (rz) rz.textContent = resetZustand(); /* Registerkarte „Demowerte zurücksetzen“: Verbindungsanzeige mitführen, ohne die Ansicht neu aufzubauen */
    if (z !== abgZustand) { abgZustand = z; if (st.geaendert && z !== "start") abgAenderung(); }
  }
  function retailAusgaben() { /* Ausgaben der laufenden Woche (woche.js), Format laut beta/data/ABGLEICH-RETAIL-DESKTOP.md */
    return ABG ? ABG.lies().ausgaben.filter(function (x) { return x.periode_id === PERIODE_LAUFEND; }) : [];
  }
  /* „abgeholt am …, … Uhr bei <Filiale>: Mengen“, je Ausgabestelle und Minute zusammengefasst */
  function abholungenText(hid) {
    var gruppen = {}, reihe = [];
    retailAusgaben().forEach(function (x) {
      if (x.haushalt_id !== hid) return;
      var k = (x.ausgabestelle_id || "") + "|" + String(x.zeit || "").slice(0, 16);
      if (!gruppen[k]) { gruppen[k] = { zeit: x.zeit, st: x.ausgabestelle_id, mengen: {} }; reihe.push(k); }
      x.positionen.forEach(function (q) { var m = gruppen[k].mengen; m[q.artikel_id] = m[q.artikel_id] || { menge: 0, einheit: q.einheit }; m[q.artikel_id].menge = Math.round((m[q.artikel_id].menge + q.menge) * 1000) / 1000; });
    });
    reihe.sort(function (a, b) { return gruppen[a].zeit < gruppen[b].zeit ? -1 : 1; });
    return reihe.map(function (k) {
      var g = gruppen[k];
      return "<div class='abholung'>collected on " + esc(datumZeit(g.zeit)) + " at " + esc(stelleName(stelleById(g.st))) + ": " +
        Object.keys(g.mengen).map(function (a) { return esc(K.fmtMenge(g.mengen[a].menge, g.mengen[a].einheit || artikel(a).einheit) + " " + artikel(a).bezeichnung_de); }).join(", ") +
        " <span class='klein'>(" + ABG_HINWEIS + ")</span></div>";
    }).join("");
  }
  /* Abholungen einer Karte in der laufenden Woche: Retail-Abgleich (dieses Gerät) und, wo vorhanden, Ereignislog */
  function pkBasis(id) { var m = /^(FA-PK-\d{8}-\d{6})/.exec(String(id || "")); return m ? m[1] : String(id || ""); } /* ohne Prüfziffer */
  function abholungenKarte(k) {
    var gid = k.gutschein.gutschein_id, pk = k.karte.papierkarte_id, liste = [], storno = {};
    log().forEach(function (ev) {
      var b = ev.payload && ev.payload.ausgabebuchung;
      if (ev.typ === "REDEMPTION_POSTED" && b && b.gutschein_id === gid) liste.push({ buchung_id: b.buchung_id, zeit: b.zeit || ev.zeit_ereignis, ausgabestelle_id: b.ausgabestelle_id, positionen: [{ artikel_id: b.artikel_id, menge: b.menge }] });
      if (ev.typ === "REDEMPTION_REVERSED" && ev.payload) storno[ev.payload.buchung_id] = true;
    });
    liste = liste.filter(function (x) { return !storno[x.buchung_id]; });
    /* Zuordnung je Karte (Lebensmittelkarte bzw. Zusatzkarte Trinkwasser getrennt), wie in der Customer App (public-17):
       1. Nennt der Eintrag Gutschein oder Karte (papierkarte_id, alias_von) einer Karte dieses Haushalts, gehört er genau zu dieser Karte.
       2. Nennt er keine bekannte Karte des Haushalts (z. B. Gutschein mit der Haushaltsnummer FA-V-…-000123), entscheidet der Haushalt
          zusammen mit der Ware: nur Trinkwasser gehört zur Zusatzkarte, alles andere zur Lebensmittelkarte.
       So ändert eine Trinkwasser-Einlösung nie „Es bleibt noch“ oder „alles abgeholt“ der Lebensmittelkarte und umgekehrt. */
    var wasserKarte = (k.gutschein.positionen || []).some(function (p) { return p.artikel_id === "water"; });
    var hhKarten = HH[k.gutschein.haushalt_id] ? kartenHH(HH[k.gutschein.haushalt_id]) : [];
    function nennt(x, kk) {
      var karten = [x.papierkarte_id, x.alias_von].filter(Boolean).map(pkBasis);
      return !!((x.gutschein_id && kk.gutschein && x.gutschein_id === kk.gutschein.gutschein_id) || (kk.karte && karten.indexOf(pkBasis(kk.karte.papierkarte_id)) !== -1));
    }
    retailAusgaben().forEach(function (x) {
      if (nennt(x, k)) { liste.push(x); return; }
      if (hhKarten.some(function (kk) { return kk !== k && kk.art !== k.art && nennt(x, kk); })) return; /* gehört zur anderen Karte des Haushalts */
      var pos = x.positionen || [], nurWasser = pos.length > 0 && pos.every(function (q) { return q.artikel_id === "water"; });
      var nurKraft = pos.length > 0 && pos.every(function (q) { return istKraftstoff(q.artikel_id); });
      if (nurKraft !== (k.art === "kraftstoff")) return; /* Kraftstoff-Einlösungen nur auf der Zusatzkarte Kraft- und Brennstoffe */
      if (nurWasser !== wasserKarte) return;
      if (x.haushalt_id && x.haushalt_id === k.gutschein.haushalt_id) liste.push(x);
    });
    var summe = {}, letzte = null, kraft = k.art === "kraftstoff";
    if (kraft) liste = liste.filter(function (x) { return !x.ausgabestelle_id || x.ausgabestelle_id === KRAFTSTOFF.stelle; });
    liste.forEach(function (x) {
      x.positionen.forEach(function (q) { var a = kraft && istKraftstoff(q.artikel_id) ? "kraftstoff" : q.artikel_id; if (kraft && a !== "kraftstoff") return; if (!kraft && istKraftstoff(q.artikel_id)) return; summe[a] = Math.round(((summe[a] || 0) + Number(q.menge)) * 1000) / 1000; });
      if (!letzte || x.zeit > letzte.zeit) letzte = x;
    });
    var pos = (k.gutschein.positionen || []).map(function (p) {
      var e = Math.min(Number(p.zugeteilt_max) || 0, summe[p.artikel_id] || 0);
      return Object.assign({}, p, { eingeloest: e, rest: Math.round(((Number(p.zugeteilt_max) || 0) - e) * 1000) / 1000 });
    });
    var mitMenge = pos.filter(function (p) { return Number(p.zugeteilt_max) > 0; });
    return { gutschein: Object.assign({}, k.gutschein, { positionen: pos }),
      letzte: letzte ? datumZeit(letzte.zeit) + " at " + stelleName(stelleById(letzte.ausgabestelle_id)) : "",
      alles: mitMenge.length > 0 && mitMenge.every(function (p) { return p.rest <= 0.0005; }) };
  }
  function karteEntwurf(hh) {
    var berechtigt = hh.person_ids.filter(function (pid) { return aktuellerStatus(pid).status === "bestaetigt"; });
    if (!berechtigt.length) return null;
    var idx = HAUSHALTE.filter(function (h) { return !h.demo; }).indexOf(hh) + 1;
    var pkId = "FA-PK-14729140-" + ("00000" + (NUMMERN.pk + APP_PK.anzahl + idx)).slice(-6);
    var gsId = "FA-V-" + NUMMERN.per + "-" + ("00000" + (NUMMERN.gs + idx)).slice(-6);
    var pos = D.artikel.filter(function (a) { return a.periode_basis_vorschlag && a.artikel_id !== "water" && a.artikel_id !== "insulin"; }).map(function (a) {
      var menge = Math.round(a.periode_basis_vorschlag * berechtigt.length * 1000) / 1000;
      return { artikel_id: a.artikel_id, einheit: a.einheit, basiskontingent: menge, zugeteilt_max: menge, eingeloest: 0, rest: menge, personen_anzahl: berechtigt.length };
    });
    var c = papierCode(pkId);
    return {
      karte: { papierkarte_id: pkId, gutschein_id: gsId, haushalt_id: hh.haushalt_id, periode_id: PERIODE_LAUFEND, code_anzeige: c.code_anzeige, code_barcode: c.code_barcode, status: "entwurf" },
      gutschein: { gutschein_id: gsId, periode_id: PERIODE_LAUFEND, bezug: "haushalt", haushalt_id: hh.haushalt_id, kanal: hh.kanal, positionen: pos, papierkarte_id: pkId },
      berechtigt: berechtigt
    };
  }

  /* ---------- Rahmen ---------- */
  function ds() { return DIENSTSTELLEN[state.rolle]; }
  function dsVoll() { var d = ds(); return d.name + (d.amt ? ", " + d.amt : ""); }
  function kopf() {
    $("kopf-dienststelle").textContent = dsVoll();
    $("kopf-nutzer").innerHTML = "Workplace: <strong>" + esc(state.arbeitsplatz) + "</strong>" + (state.kennung ? " · " + esc(state.kennung) : "");
    $("kopf-stand").textContent = "As of " + datumZeit(jetztBerlin());
    $("nav-liste").innerHTML = ds().ansichten.map(function (v) {
      var zahl = "";
      if (v === "arbeitskorb" && darfFaelle()) {
        var n = PERSONEN.filter(function (p) { return aktuellerStatus(p.person_id).status === "offen"; }).length;
        zahl = n ? "<span class='zahl'>" + n + "</span>" : "";
      }
      return "<li><a href='#" + v + "' data-view='" + v + "' class='" + (v === state.ansicht ? "aktiv" : "") + "'>" + esc(ANSICHT_TITEL[v]) + zahl + "</a></li>";
    }).join("");
    var zusatz = "";
    if (["ausgabestellen", "bestaende", "uebersicht"].indexOf(state.ansicht) !== -1) zusatz = "Stock: scenario data · distribution points: fictional names and addresses · no partnership with any business";
    else if (darfFaelle()) zusatz = "Population register: residents list of " + datum(REG.importiert_am) + " · added information is marked";
    $("fuss-zusatz").textContent = zusatz;
    document.title = (ANSICHT_TITEL[state.ansicht] || "Area") + " · " + ds().name + " · FoodAllo (Beta)";
  }
  function seitenTitel(titel, zusatz) {
    return "<h1>" + esc(titel) + "</h1>" + (zusatz ? "<p class='klein' style='margin-top:-8px'>" + zusatz + "</p>" : "");
  }
  function sperre(text) { return "<div class='sperre'><h2>No access</h2><p>" + esc(text) + "</p></div>"; }
  var NUR_MB = "This area is only available to the registration office of Sampletown.";
  function sucheBinden(id) {
    var s = $(id);
    if (!s) return;
    s.oninput = function () { state.suche = s.value; state.person = null; render(); var n = $(id); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
  }
  function personLinksBinden(host) {
    host.querySelectorAll("a[data-person]").forEach(function (a) {
      a.onclick = function (ev) { ev.preventDefault(); state.person = a.getAttribute("data-person"); state.filter = "alle"; state.suche = ""; geheZu("arbeitskorb"); };
    });
  }

  /* ---------- Arbeitskorb ---------- */
  function renderArbeitskorb(host) {
    if (!darfFaelle()) { host.innerHTML = seitenTitel(ANSICHT_TITEL.arbeitskorb) + sperre(NUR_MB); return; }
    var alle = PERSONEN.map(function (p) { return { p: p, s: aktuellerStatus(p.person_id), a: antrag(p.person_id) }; });
    var gruppen = {
      offen: alle.filter(function (x) { return x.s.status === "offen"; }),
      ausstehend: alle.filter(function (x) { return x.s.status === "ausstehend"; }),
      erledigt: alle.filter(function (x) { return x.s.status === "bestaetigt" || x.s.status === "abgelehnt"; }),
      alle: alle
    };
    if (!gruppen[state.filter]) state.filter = gruppen.offen.length ? "offen" : "alle";
    var liste = gruppen[state.filter];
    if (state.suche) {
      var q = state.suche.toLowerCase();
      liste = liste.filter(function (x) { return (vorgangsnummer(x.p.person_id) + " " + vollerName(x.p)).toLowerCase().indexOf(q) !== -1; });
    }
    if (!state.person || !PERS[state.person]) state.person = liste.length ? liste[0].p.person_id : null;

    var html = seitenTitel(ANSICHT_TITEL.arbeitskorb, "Sampletown, registration office · applications checked against the population register");
    html += exportMeldung();
    html += "<div class='korb'><div class='karte'><div class='werkzeug filter'>" +
      [["offen", "Open"], ["ausstehend", "Application pending"], ["erledigt", "Completed"], ["alle", "All"]].map(function (f) {
        return "<a href='#' data-filter='" + f[0] + "' class='" + (state.filter === f[0] ? "aktiv" : "") + "'>" + f[1] + " (" + gruppen[f[0]].length + ")</a>";
      }).join("") + "</div><div class='werkzeug'><input id='korb-suche' type='search' placeholder='Name or case number' value='" + esc(state.suche) + "' style='flex:1'></div>";
    html += "<table id='korb-tabelle'><thead><tr><th>Case</th><th>Name</th><th>Received</th><th>Check route</th><th>Status</th></tr></thead><tbody>";
    if (!liste.length) html += "<tr><td colspan='5'>No cases in this selection.</td></tr>";
    liste.forEach(function (x) {
      var pid = x.p.person_id;
      html += "<tr class='wahl" + (pid === state.person ? " aktiv" : "") + "' data-person='" + esc(pid) + "'><td>" + esc(vorgangsnummer(pid)) + "</td><td>" + esc(vollerName(x.p)) + ergaenztTag(x.p) + "</td><td>" + (x.a ? datum(x.a.zeit) : "—") + "</td><td>" + esc(pruefwegText(pid)) + "</td><td>" + statusPill(x.s.status) + "</td></tr>";
    });
    html += "</tbody></table></div><div class='karte' id='vorgang'>" + renderVorgang(state.person) + "</div></div>";
    host.innerHTML = html;
    host.querySelectorAll("[data-filter]").forEach(function (a) {
      a.onclick = function (ev) { ev.preventDefault(); state.filter = a.getAttribute("data-filter"); state.person = null; state.ablehnen = false; render(); };
    });
    host.querySelectorAll("tr[data-person]").forEach(function (tr) {
      tr.onclick = function () { state.person = tr.getAttribute("data-person"); state.ablehnen = false; if (!host.querySelector("#korb-tabelle tr[data-person='" + state.person + "']")) state.filter = "alle"; render(); };
    });
    sucheBinden("korb-suche");
    exportBinden();
    bindVorgang();
  }

  function nachweisText(pid, e) {
    if (pruefwegCode(pid) === "online_ausweis") return "Digital ID (eID) check and register check completed (direct activation)";
    if (zustellungVon(pid) === "abholung" || pruefweg(pid) === "schalter_erfassung") return "Passport / photo ID presented at the counter and checked against the register";
    if (e && e.rolle_im_haushalt && e.rolle_im_haushalt !== "Head of household") return "Details checked against the register (date of birth and address match)";
    return "Details checked against the register (ID number and address match)";
  }
  function versandHinweis(pid) {
    if (pruefwegCode(pid) === "online_ausweis") return "After confirmation, digital access is activated immediately.";
    if (zustellungVon(pid) === "abholung") return "After confirmation, the food ration card/PIN and security code are handed over on collection against photo ID.";
    return "After confirmation, the food ration card/PIN and security code are sent separately (two letters) or handed over on collection against photo ID.";
  }
  function renderVorgang(pid) {
    if (!pid) return "<p class='klein'>No case selected.</p>";
    var e = PERS[pid], hh = HH[e.haushalt_id], st = aktuellerStatus(pid), a = antrag(pid);
    var h = "<h2>" + esc(vorgangsnummer(pid)) + " · " + esc(vollerName(e)) + " " + statusPill(st.status) + "</h2>";
    h += "<div class='spalten'><div><h3>Population register</h3><dl class='daten'>" +
      "<dt>Surname</dt><dd>" + esc(e.familienname) + "</dd><dt>First names</dt><dd>" + esc(e.vornamen) + ergaenztTag(e) + "</dd>" +
      "<dt>Date of birth</dt><dd>" + datum(e.geburtsdatum) + "</dd><dt>Address</dt><dd>" + esc(anschrift(e)) + "</dd>" +
      "<dt>Residence status</dt><dd>" + esc(e.wohnungsstatus || "Main residence") + "</dd>" +
      (e.ausweisnummer ? "<dt>Identity card</dt><dd>No. " + esc(e.ausweisnummer) + (e.online_ausweis ? " · online ID function activated" : "") + "</dd>" : "") +
      "<dt>Register number</dt><dd>" + esc(e.register_nr) + "</dd></dl></div>" +
      "<div><h3>Application</h3><dl class='daten'>" +
      "<dt>Received</dt><dd>" + (a ? datumZeit(a.zeit) + (a.weg === "app" ? " via the FoodAllo app" : " at the counter") : "not yet received") + "</dd>" +
      "<dt>Household</dt><dd>" + esc(haushaltName(hh)) + ", " + hh.groesse + (hh.groesse === 1 ? " person" : " people") + "</dd>" +
      "<dt>Position in the household</dt><dd>" + esc(e.rolle_im_haushalt || "—") + "</dd>" +
      "<dt>Responsible council / local authority</dt><dd>" + esc((a && a.person && a.person.zustaendige_kommune) || "Sampletown Council") + "</dd>" +
      (a && mailVon(pid) ? "<dt>Email address</dt><dd>" + esc(mailVon(pid)) + "</dd>" : "") +
      "<dt>Check route</dt><dd>" + esc(pruefwegText(pid)) + "</dd>" +
      "<dt>Usage / delivery</dt><dd>" + esc(nutzungText(pid, hh)) + "</dd>" +
      (a && a.person && (a.person.vorname || a.person.nachname) ? "<dt>Applicant name</dt><dd>" + esc(((a.person.vorname || "") + " " + (a.person.nachname || "")).trim()) + "</dd>" : "") +
      (a && a.person && a.person.geburtsdatum ? "<dt>Date of birth (application)</dt><dd>" + datum(a.person.geburtsdatum) + "</dd>" : "") +
      (a && a.person && (a.person.plz || a.person.wohnort || a.person.strasse) ? "<dt>Address (application)</dt><dd>" + esc(adresseAntrag(a.person)) + "</dd>" : "") +
      (a && a.person && a.person.personalausweisnummer ? "<dt>Passport / photo ID number (application)</dt><dd>" + esc(a.person.personalausweisnummer) + "</dd>" : "") +
      (a && a.person && typeof a.person.eid_vorhanden === "boolean" ? "<dt>Digital ID (eID)</dt><dd>" + (a.person.eid_vorhanden ? "available" : "not available") + "</dd>" : "") +
      "</dl></div></div>" +
      (a && a.angehoerige && a.angehoerige.length ? "<h3>Co-registered family members / children</h3><table><thead><tr><th>Last name</th><th>First name</th><th>Date of birth</th><th>Passport / ID number</th><th>Address</th><th>Age group</th></tr></thead><tbody>" + a.angehoerige.map(function (m) {
        return "<tr><td>" + esc(m.nachname || "—") + "</td><td>" + esc(m.vorname || "—") + "</td><td>" + (m.geburtsdatum ? datum(m.geburtsdatum) : "—") + "</td><td>" + esc(m.ausweisnummer || "—") + "</td><td>" + esc(adresseAntrag(m) || "—") + "</td><td>" + esc(ALTER_DE[m.altersgruppe] || m.altersgruppe || "—") + "</td></tr>";
      }).join("") + "</tbody></table>" : "");
    h += "<h3>Checks</h3><table><tbody>" + abgleich(e).map(function (z) {
      return "<tr><td style='width:28px'>" + ergZeichen(z.erg) + "</td><td>" + esc(z.pruef) + "</td><td>" + esc(z.text) + "</td></tr>";
    }).join("") + "</tbody></table>";
    if (hh.person_ids.length > 1) {
      h += "<h3>Other people in the household</h3><table><tbody>" + hh.person_ids.filter(function (x) { return x !== pid; }).map(function (x) {
        return "<tr class='wahl' data-person='" + esc(x) + "'><td>" + esc(vorgangsnummer(x)) + "</td><td>" + esc(personName(x)) + ergaenztTag(PERS[x]) + "</td><td>" + esc(PERS[x].rolle_im_haushalt || "") + "</td><td>" + statusPill(aktuellerStatus(x).status) + "</td></tr>";
      }).join("") + "</tbody></table>";
    }
    h += "<div class='entscheidung'>";
    if (st.status === "ausstehend") {
      h += hh.kanal === "papier"
        ? "<p>The application has not been registered yet. <a href='#schalter' id='zur-erfassung'>Register person at the counter</a></p>"
        : "<p>The application from the FoodAllo app has not arrived yet. The check is possible once it has been received.</p>";
    } else if (st.status === "offen") {
      h += "<h3>Decision</h3>";
      if (pruefweg(pid) === "schalter") h += "<p><label><input type='checkbox' id='nachweis-vorgelegt'> " + esc(nachweisText(pid, e)) + "</label></p><p class='klein' id='bestaetigen-fehler'></p>";
      h += "<div class='knoepfe'><button type='button' class='ok' id='btn-bestaetigen'>Confirm identity</button>" +
        "<button type='button' class='krit' id='btn-ablehnen'>Reject …</button></div>" +
        "<p class='klein versand-hinweis'>" + esc(versandHinweis(pid)) + "</p>";
      if (state.ablehnen) {
        h += "<div class='ablehnung'><label for='grund'>Reason for rejection</label><select id='grund'><option value=''>Please choose</option>" +
          ["No entry in the population register", "Details differ from the population register", "No main residence in Sampletown", "Identity could not be proven", "Duplicate application", "Other reason"].map(function (g) { return "<option>" + esc(g) + "</option>"; }).join("") +
          "</select><label for='bemerkung'>Justification</label><textarea id='bemerkung' placeholder='Justification for the file'></textarea>" +
          "<div class='knoepfe'><button type='button' class='krit' id='btn-ablehnen-ok'>Save rejection</button><button type='button' id='btn-ablehnen-abbr'>Cancel</button></div><p class='klein' id='ablehnen-fehler'></p></div>";
      }
    } else {
      h += st.quelle === "online" ? "<p>Confirmed on " + datumZeit(st.zeit) + " via the online ID function " + statusPill(st.status) + "</p><p class='klein'>The confirmation is transferred to the shared records; no decision at the workplace is needed.</p>" : "<p>Decided on " + datumZeit(st.zeit) + ": " + statusPill(st.status) + "</p>";
      if (entscheidungenLokal().some(function (x) { return x.person_id === pid && !x.exportiert_am; })) h += "<div class='knoepfe'><button type='button' id='btn-zurueck'>Withdraw decision</button></div>";
    }
    h += "</div><h3>History</h3><ul class='verlauf'>" + (statusVerlauf(pid).map(function (v) { return "<li>" + datumZeit(v.zeit) + " · " + esc(v.text) + "</li>"; }).join("") || "<li>No entries yet.</li>") + "</ul>";
    return h;
  }

  function bindVorgang() {
    var pid = state.person, host = $("vorgang");
    if (!host) return;
    host.querySelectorAll("tr[data-person]").forEach(function (tr) {
      tr.onclick = function () { state.person = tr.getAttribute("data-person"); state.filter = "alle"; state.ablehnen = false; render(); };
    });
    if ($("zur-erfassung")) $("zur-erfassung").onclick = function (ev) { ev.preventDefault(); state.haushalt = PERS[pid].haushalt_id; geheZu("schalter"); };
    if ($("btn-bestaetigen")) $("btn-bestaetigen").onclick = function () {
      var n = $("nachweis-vorgelegt");
      if (n && !n.checked) { $("bestaetigen-fehler").textContent = (pruefwegCode(pid) === "online_ausweis" ? "Please confirm the Digital ID (eID) check and register check." : (zustellungVon(pid) === "abholung" || pruefweg(pid) === "schalter_erfassung") ? "Please confirm that the photo ID was presented at the counter and checked against the register." : "Please confirm that the details were checked against the register."); return; }
      entscheide(pid, "bestaetigt", "", n ? nachweisText(pid, PERS[pid]) : ""); state.ablehnen = false; render();
    };
    if ($("btn-ablehnen")) $("btn-ablehnen").onclick = function () { state.ablehnen = true; render(); };
    if ($("btn-ablehnen-abbr")) $("btn-ablehnen-abbr").onclick = function () { state.ablehnen = false; render(); };
    if ($("btn-ablehnen-ok")) $("btn-ablehnen-ok").onclick = function () {
      var g = $("grund").value, b = $("bemerkung").value.trim();
      if (!g) { $("ablehnen-fehler").textContent = "Please choose a reason for rejection."; return; }
      if (!b) { $("ablehnen-fehler").textContent = "Please enter a justification."; return; }
      entscheide(pid, "abgelehnt", g + ": " + b); state.ablehnen = false; render();
    };
    if ($("btn-zurueck")) $("btn-zurueck").onclick = function () { zuruecknehmen(pid); render(); };
  }

  /* ---------- Erfassung am Schalter ---------- */
  function renderSchalter(host) {
    if (!darfFaelle()) { host.innerHTML = seitenTitel(ANSICHT_TITEL.schalter) + sperre(NUR_MB); return; }
    var papier = HAUSHALTE.filter(function (h) { return h.kanal === "papier" && !h.demo; });
    if (!state.haushalt || !HH[state.haushalt] || HH[state.haushalt].kanal !== "papier" || HH[state.haushalt].demo) state.haushalt = papier.length ? papier[0].haushalt_id : null;
    var html = seitenTitel("Register person at the counter", "Sampletown, registration office · application for people without a smartphone, supply via the food ration card (paper)");
    html += exportMeldung();
    html += "<div class='korb'><div class='karte'><h2>Households without a smartphone</h2><table id='schalter-tabelle'><thead><tr><th>Household</th><th>Address</th><th>Status</th></tr></thead><tbody>";
    if (!papier.length) html += "<tr><td colspan='3'>No households.</td></tr>";
    papier.forEach(function (h) {
      var erfasst = h.person_ids.some(function (pid) { return antrag(pid); });
      html += "<tr class='wahl" + (h.haushalt_id === state.haushalt ? " aktiv" : "") + "' data-haushalt='" + esc(h.haushalt_id) + "'><td>" + esc(haushaltName(h)) + "<br><span class='klein'>" + h.groesse + (h.groesse === 1 ? " person" : " people") + "</span></td><td>" + esc(anschrift(PERS[h.vorstand])) + "</td><td>" + (erfasst ? "<span class='status bestaetigt'>registered</span>" : "<span class='status offen'>not registered</span>") + "</td></tr>";
    });
    html += "</tbody></table></div><div class='karte' id='erfassung'>";
    var hh = state.haushalt ? HH[state.haushalt] : null;
    if (hh) {
      var v = PERS[hh.vorstand];
      var erfasst = hh.person_ids.filter(function (pid) { return antrag(pid); });
      html += "<h2>" + esc(haushaltName(hh)) + "</h2><p class='klein'>Head of household according to the register</p><dl class='daten'>" +
        "<dt>First name</dt><dd>" + esc(v.vornamen) + "</dd><dt>Last name</dt><dd>" + esc(v.familienname) + "</dd>" +
        "<dt>Date of birth</dt><dd>" + datum(v.geburtsdatum) + "</dd><dt>Street, house number, postcode, town / city</dt><dd>" + esc(anschrift(v)) + "</dd>" +
        "<dt>Passport / photo ID number</dt><dd>" + (v.ausweisnummer ? "No. " + esc(v.ausweisnummer) : "—") + "</dd><dt>Responsible council / local authority</dt><dd>Sampletown Council</dd></dl>";
      if (erfasst.length < hh.person_ids.length) html += "<div class='erf-angaben'><label for='erf-mail'>Email address (optional)</label><input id='erf-mail' type='email' autocomplete='off' placeholder='name@example.co.uk'>" +
        "<fieldset class='erf-nutzung'><legend>How would you like to use FoodAllo?</legend>" +
        "<label><input type='radio' name='erf-kanal' value='app'> As an app</label>" +
        "<label><input type='radio' name='erf-kanal' value='papier' checked> As a printed food ration card</label>" +
        "<div id='erf-zustellung' class='erf-zustellung'><label><input type='radio' name='erf-zust' value='abholung' checked> Collection at the council</label>" +
        "<label><input type='radio' name='erf-zust' value='post'> Postal delivery</label></div></fieldset></div>";
      html += "<h3>People in the household</h3><table><thead><tr><th></th><th>Name</th><th>Date of birth</th><th>Position</th><th>Status</th></tr></thead><tbody>";
      hh.person_ids.forEach(function (pid) {
        var e = PERS[pid], ist = !!antrag(pid);
        html += "<tr><td><input type='checkbox' class='erf-person' value='" + esc(pid) + "'" + (ist ? " checked disabled" : " checked") + " aria-label='Register " + esc(vollerName(e)) + "'></td><td>" + esc(vollerName(e)) + ergaenztTag(e) + "</td><td>" + datum(e.geburtsdatum) + "</td><td>" + esc(e.rolle_im_haushalt || "") + "</td><td>" + statusPill(aktuellerStatus(pid).status) + "</td></tr>";
      });
      html += "</tbody></table>";
      if (erfasst.length < hh.person_ids.length) {
        html += "<div class='entscheidung'><label><input type='checkbox' id='erf-ausweis'> Passport / photo ID presented at the counter and checked against the register</label>" +
          "<div class='knoepfe'><button type='button' class='primaer' id='btn-erfassen'>Save registration</button></div><p class='klein' id='erf-fehler'></p></div>";
      } else {
        html += "<div class='entscheidung'><p>Registered on " + datumZeit(antrag(hh.person_ids[0]).zeit) + ". The identity check takes place in the <a href='#arbeitskorb' id='zum-korb'>worklist</a>.</p>";
        var lokal = schalterLokal().some(function (s) { return s.haushalt_id === hh.haushalt_id && !s.exportiert_am; });
        var entschieden = hh.person_ids.some(function (pid) { return ["bestaetigt", "abgelehnt"].indexOf(aktuellerStatus(pid).status) !== -1; });
        if (lokal && !entschieden) html += "<div class='knoepfe'><button type='button' id='btn-erf-zurueck'>Withdraw registration</button></div>";
        html += "</div>";
      }
    } else html += "<p class='klein'>No household selected.</p>";
    html += "</div></div>";
    host.innerHTML = html;
    exportBinden();
    host.querySelectorAll("tr[data-haushalt]").forEach(function (tr) { tr.onclick = function () { state.haushalt = tr.getAttribute("data-haushalt"); render(); }; });
    if ($("btn-erfassen")) $("btn-erfassen").onclick = function () {
      var pids = Array.prototype.filter.call(host.querySelectorAll(".erf-person"), function (c) { return c.checked && !c.disabled; }).map(function (c) { return c.value; });
      if (!$("erf-ausweis").checked) { $("erf-fehler").textContent = "Please confirm that the photo ID was checked against the register."; return; }
      if (!pids.length) { $("erf-fehler").textContent = "Please select at least one person."; return; }
      var kEl = host.querySelector("input[name='erf-kanal']:checked"), zEl = host.querySelector("input[name='erf-zust']:checked");
      var kanalW = kEl && kEl.value === "app" ? "app" : "papier";
      erfasseAmSchalter(hh.haushalt_id, pids, true, { mailadresse: String(($("erf-mail") && $("erf-mail").value) || "").trim(), kanal: kanalW, zustellung: kanalW === "papier" ? (zEl && zEl.value === "post" ? "post" : "abholung") : null }); render();
    };
    host.querySelectorAll("input[name='erf-kanal']").forEach(function (r) { r.onchange = function () { var zz = $("erf-zustellung"); if (zz) zz.hidden = !(host.querySelector("input[name='erf-kanal'][value='papier']").checked); }; });
    if ($("btn-erf-zurueck")) $("btn-erf-zurueck").onclick = function () { schalterZuruecknehmen(hh.haushalt_id); render(); };
    if ($("zum-korb")) $("zum-korb").onclick = function (ev) { ev.preventDefault(); state.person = hh.person_ids[0]; state.filter = "offen"; geheZu("arbeitskorb"); };
  }

  /* ---------- Demowerte auf Server zurücksetzen ---------- */
  var resetErgebnis = null; /* { art: "ok" | "fehler", text, detail } bleibt beim Wechsel der Ansicht erhalten */
  function resetFehlerText(e) {
    if (e && e.art === "inaktiv") return "Server sync is not active on this device (local view). Nothing was reset.";
    if (e && e.art === "offline") return "The demo server cannot be reached (" + (e.meldung || "no connection") + "). Nothing was reset. Please check the connection and try again.";
    if (e && e.status === 429) return "A reset is only possible once every 5 minutes. Please try again in " + (e.wartezeit ? e.wartezeit + " seconds" : "a few minutes") + ". Nothing was reset.";
    return "The server rejected the reset (HTTP " + (e && e.status ? e.status : "?") + "). Nothing was reset.";
  }
  function resetZustand() {
    var sv = ABG && ABG.server ? ABG.server() : { aktiv: false };
    return !sv.aktiv ? "Server sync not active on this device" : (sv.verbunden ? "connected" + (sv.generation != null ? " · generation " + sv.generation : "") : "currently not connected");
  }
  function renderDemoReset(host) {
    var aktiv = !!(ABG && ABG.server && ABG.server().aktiv), zustand = resetZustand();
    var html = seitenTitel(ANSICHT_TITEL.demoreset, "For demonstrations only · fictional data");
    html += "<div class='karte' id='demoreset'><p>Resets the demo data on the demo server to its initial state. Afterwards, demo food ration cards that have already been redeemed " +
      "(today, for example, Meier and Becker) are open again and can be demonstrated once more.</p>" +
      "<ul class='reset-liste'><li>Only demo data (fictional data, Sampletown) on the demo server of this language version is affected. No real data is touched.</li>" +
      "<li>Before the reset, the server automatically creates a backup (the last 20 are kept).</li>" +
      "<li>The Retail App and the Customer App detect the reset themselves at the next sync and discard their local bookings. This desktop version then reads afresh from the server.</li>" +
      "<li>There is no automatic reset; the server allows at most one reset every 5 minutes.</li></ul>" +
      "<p><strong>Server sync:</strong> <span id='demoreset-zustand'>" + esc(zustand) + "</span></p>" +
      "<p><button type='button' class='primaer' id='demoreset-start'" + (aktiv ? "" : " disabled") + ">Reset demo data …</button></p>" +
      "<div id='demoreset-ergebnis' role='status' aria-live='polite'>" + (resetErgebnis ? "<div class='reset-meldung " + resetErgebnis.art + "'><strong>" + esc(resetErgebnis.text) + "</strong>" + (resetErgebnis.detail ? "<br><span class='klein'>" + esc(resetErgebnis.detail) + "</span>" : "") + "</div>" : "") + "</div></div>" +
      "<div class='reset-dialog-hintergrund' id='demoreset-dialog' role='dialog' aria-modal='true' aria-labelledby='demoreset-dialog-titel' hidden><div class='reset-dialog'>" +
      "<h2 id='demoreset-dialog-titel'>Really reset the demo data?</h2>" +
      "<p>All demo bookings and redemptions on the server will be reset. A backup is created automatically. This applies to all devices connected to this demo server.</p>" +
      "<label class='reset-haken'><input type='checkbox' id='demoreset-haken'> Yes, I want to reset the demo data on the server now.</label>" +
      "<p class='reset-knoepfe'><button type='button' id='demoreset-abbruch'>Cancel</button> <button type='button' class='primaer' id='demoreset-ok' disabled>Reset now</button></p></div></div>";
    host.innerHTML = html;
    var dlg = $("demoreset-dialog"), haken = $("demoreset-haken"), ok = $("demoreset-ok"), start = $("demoreset-start");
    function zu() { dlg.hidden = true; haken.checked = false; ok.disabled = true; start.focus(); }
    start.onclick = function () { dlg.hidden = false; haken.checked = false; ok.disabled = true; haken.focus(); };
    haken.onchange = function () { ok.disabled = !haken.checked; };
    $("demoreset-abbruch").onclick = zu;
    dlg.onkeydown = function (ev) { if (ev.key === "Escape") zu(); };
    ok.onclick = function () {
      if (!haken.checked) return;
      ok.disabled = true; $("demoreset-abbruch").disabled = true; ok.textContent = "Resetting …";
      ABG.zuruecksetzen().then(function (r) {
        resetErgebnis = { art: "ok", text: "Reset at " + abgUhr(r.zeit) + ", generation " + r.generation, detail: "The server created a backup beforehand. The Retail App and the Customer App pick up the reset at the next sync." };
      }, function (e) { resetErgebnis = { art: "fehler", text: resetFehlerText(e), detail: "" }; }).then(function () { if (state.ansicht === "demoreset") render(); });
    };
  }

  /* ---------- Haushalte ---------- */
  function renderHaushalte(host) {
    if (!darfFaelle()) { host.innerHTML = seitenTitel(ANSICHT_TITEL.haushalte) + sperre(NUR_MB); return; }
    var p = periodeObj(PERIODE_LAUFEND);
    var html = seitenTitel("Household overview", "Sampletown, registration office · allocation period " + periodeText(p));
    html += "<div class='werkzeug'><input id='hh-suche' type='search' placeholder='Name or address' value='" + esc(state.suche) + "' style='min-width:320px'><span class='klein'>" + HAUSHALTE.length + " households, " + PERSONEN.length + " people</span></div>";
    html += "<div class='karte'><table id='hh-tabelle'><thead><tr><th>Household</th><th>Address</th><th>People</th><th>Supply channel</th><th>Allocation in the current week</th></tr></thead><tbody>";
    var q = (state.suche || "").toLowerCase();
    HAUSHALTE.forEach(function (hh) {
      var v = PERS[hh.vorstand];
      var txt = (haushaltName(hh) + " " + anschrift(v) + " " + hh.person_ids.map(personName).join(" ")).toLowerCase();
      if (q && txt.indexOf(q) === -1) return;
      var pers = hh.person_ids.map(function (pid) {
        var e = PERS[pid];
        return (e.demo_status ? esc(vollerName(e)) : "<a href='#arbeitskorb' data-person='" + esc(pid) + "'>" + esc(vollerName(e)) + "</a>") + ergaenztTag(e) + " <span class='klein'>" + esc(e.rolle_im_haushalt || "") + "</span> " + statusPill(aktuellerStatus(pid).status);
      }).join("<br>");
      var ks = kartenHH(hh), gsh = gutscheineHH(hh.haushalt_id), zut;
      var zusatz = gsh.stoerung.map(function (g) { return "Additional drinking water: " + fmtZahl(wasserMenge(g)) + " litres" + (stoerungAktiv(g.stoerung_id) ? "" : " (expired at the end of the disruption)"); });
      if (hh.kanal === "papier") zut = ks.length ? ks.map(function (k) { return esc(kartenartName(k.art)) + ": " + esc(kartenStatus(k)); }).join("<br>") + "<br><span class='klein'>" + ks[0].berechtigt.length + (ks[0].berechtigt.length === 1 ? " entitled person" : " entitled people") + "</span>" : "<span class='klein'>no card yet (no confirmed person)</span>";
      else zut = hh.person_ids.some(function (pid) { return aktuellerStatus(pid).status === "bestaetigt"; }) ? "Voucher in the FoodAllo app" + (zusatz.length ? "<br>" + zusatz.join("<br>") : "") + (ks.length ? "<br><span class='klein'>Food ration card in the app, can be printed on request</span>" : "") : "<span class='klein'>no allocation yet (no confirmed person) · card after the check is completed</span>";
      html += "<tr><td>" + esc(haushaltName(hh)) + "<br><span class='klein'>" + hh.groesse + (hh.groesse === 1 ? " person" : " people") + "</span></td><td>" + esc(anschrift(v)) + "</td><td>" + pers + "</td><td>" + esc(KANAL_DE[hh.kanal] || "") + "</td><td>" + zut + abholungenText(hh.haushalt_id) + "</td></tr>";
    });
    html += "</tbody></table><p class='klein'>" + (ABG && ABG.server && ABG.server().verbunden ? "Collections from the Retail App appear here continuously as soon as they are booked and reported to the demo server. " : "Collections from the Retail App appear here if they were booked in the same browser. ") + ABG_HINWEIS + ".</p></div>";
    host.innerHTML = html;
    sucheBinden("hh-suche");
    personLinksBinden(host);
  }

  /* ---------- Lebensmittelkarten ---------- */
  function kartenStatus(k) {
    var v = lesen(SPEICHER.druck, {}), id = k.karte ? k.karte.papierkarte_id : k.papierkarte_id;
    if (v[id]) return "printed on " + datumZeit(v[id]);
    if (k.art === "stoerung" && k.aktiv === false) return "expired at the end of the disruption";
    if (k.gutschein && k.gutschein.kanal === "app") return "card in the app, can be printed on request";
    return k.entwurf ? "draft, to be printed" : "to be printed";
  }
  function seitenformat() {
    var st = $("seitenformat");
    if (!st) { st = document.createElement("style"); st.id = "seitenformat"; document.head.appendChild(st); }
    st.textContent = state.format === "a6" ? "@page { size: 105mm 148mm; margin: 5mm; }" : "@page { size: A4 portrait; margin: 12mm; }";
    document.body.classList.toggle("format-a4", state.format === "a4");
    document.body.classList.toggle("format-a6", state.format === "a6");
  }
  function karteHtml(hh, k) {
    var zusatz = k.art === "stoerung", kraft = k.art === "kraftstoff", ab = abholungenKarte(k);
    return K.renderKarte({
      letzteAbholung: ab.letzte, allesAbgeholt: ab.alles, druckstand: datumZeit(jetztBerlin()),
      titel: zusatz ? kartenartName("stoerung") : kraft ? kartenartName("kraftstoff") : (KST ? ksName(kartenstufe()) : ""), vermerk: "", /* wie Customer App (public-17): eigene Zusatzkarte mit eigenem Titel */ gueltigHinweis: zusatz ? "only while the supply disruption lasts" :kraft ? "50 litres of petrol or diesel per week (shared allowance)" : "",
      spalteMenge: (zusatz || kraft) && KST ? (kartenstufe() === 2 ? "Allocated entitlement" : "Maximum quantity") : null,
      format: state.format, karte: k.karte, gutschein: ab.gutschein, haushalt: hh, periode: periodeObj(PERIODE_LAUFEND), katalog: D.artikel,
      haushaltName: haushaltName(hh), personen: k.berechtigt.map(personName), anschrift: anschrift(PERS[hh.vorstand]),
      ausgabestellen: kraft ? ["Total Petrol Station Sampletown"] : ausgabestellen().filter(istKern).map(stelleName), logo: "assets/logos/dark_logo_transparent_background.png"
    });
  }
  function druckstandSetzen() { document.querySelectorAll("[data-druckstand]").forEach(function (el) { el.textContent = "Printed: " + datumZeit(jetztBerlin()); }); }
  function renderKarten(host) {
    if (!darfKarten()) { host.innerHTML = seitenTitel(ANSICHT_TITEL.karten) + sperre("Food ration cards are printed only by the registration office of Sampletown."); return; }
    var papier = HAUSHALTE.filter(function (h) { return h.kanal === "papier"; }).concat(HAUSHALTE.filter(function (h) { return h.kanal !== "papier"; }));
    var mitKarte = papier.filter(function (h) { return kartenHH(h).length; });
    if (!state.haushalt || !HH[state.haushalt]) state.haushalt = mitKarte.length ? mitKarte[0].haushalt_id : (papier.length ? papier[0].haushalt_id : null);
    var hh = state.haushalt ? HH[state.haushalt] : null, ks = hh ? kartenHH(hh) : [];
    var k = ks.filter(function (x) { return x.art === (state.kartenArt || "regulaer"); })[0] || ks[0] || null;
    seitenformat();
    if (state.druck && k) { host.innerHTML = "<div class='druckbereich'>" + karteHtml(hh, k) + "</div>"; return; }
    var html = seitenTitel("Print food ration cards", "Sampletown, registration office · allocation period " + periodeText(periodeObj(PERIODE_LAUFEND)));
    html += "<div class='korb'><div class='karte no-print'><table id='karten-tabelle'><thead><tr><th>Household</th><th>Card</th><th>Status</th></tr></thead><tbody>";
    if (!papier.length) html += "<tr><td colspan='3'>No households.</td></tr>";
    papier.forEach(function (h) {
      var l = kartenHH(h);
      if (!l.length) html += "<tr class='wahl" + (h.haushalt_id === state.haushalt ? " aktiv" : "") + "' data-haushalt='" + esc(h.haushalt_id) + "' data-art='regulaer'><td>" + esc(haushaltName(h)) + "<br><span class='klein'>" + h.groesse + (h.groesse === 1 ? " person" : " people") + "</span></td><td>—</td><td><span class='status grau'>card after the check is completed</span></td></tr>";
      l.forEach(function (kk) {
        var stt = kartenStatus(kk), aktiv = h.haushalt_id === state.haushalt && k && kk.art === k.art;
        html += "<tr class='wahl" + (aktiv ? " aktiv" : "") + "' data-haushalt='" + esc(h.haushalt_id) + "' data-art='" + kk.art + "'><td>" + esc(haushaltName(h)) + "<br><span class='klein'>" + esc(kk.berechtigt.map(personName).join(", ")) + "</span></td><td>" + esc(kartenartName(kk.art)) + "<br><span class='kartenart'>" + (kk.art === "stoerung" ? fmtZahl(wasserMenge(kk.gutschein)) + " litres of drinking water" : kk.art === "kraftstoff" ? fmtZahl(KRAFTSTOFF.menge) + " litres of petrol or diesel, Total Petrol Station Sampletown only" : "allocation in the current week") + "</span></td><td><span class='status " + (/^(draft, )?to be printed/.test(stt) ? "offen" : "grau") + "'>" + esc(stt) + "</span></td></tr>";
      });
    });
    html += "</tbody></table><p class='klein'>One food ration card per household for the allocation period and, during a supply disruption, a separate drinking water ration card. Households with the FoodAllo app have the card in the app and can also have it printed here.</p></div><div>";
    if (k) {
      html += "<div class='werkzeug no-print'><label for='kformat'>Format</label><select id='kformat'><option value='a4'" + (state.format === "a4" ? " selected" : "") + ">A4</option><option value='a6'" + (state.format === "a6" ? " selected" : "") + ">A6</option></select>" +
        "<button type='button' class='primaer' id='btn-druck'>Print</button></div><div class='druckbereich'>" + karteHtml(hh, k) + "</div>";
    } else if (hh) {
      html += "<div class='karte'><p>Card after the check is completed: no person of " + esc(haushaltName(hh)) + " has been confirmed yet.</p>" +
        "<p>" + (hh.kanal === "papier" ? "<a href='#schalter' id='zur-erfassung'>Go to counter registration</a> · " : "") + "<a href='#arbeitskorb' id='zum-korb'>Go to the worklist</a></p></div>";
    }
    html += "</div></div>";
    host.innerHTML = html;
    host.querySelectorAll("tr[data-haushalt]").forEach(function (tr) { tr.onclick = function () { state.haushalt = tr.getAttribute("data-haushalt"); state.kartenArt = tr.getAttribute("data-art"); render(); }; });
    if ($("kformat")) $("kformat").onchange = function () { state.format = $("kformat").value; render(); };
    if ($("zur-erfassung")) $("zur-erfassung").onclick = function (ev) { ev.preventDefault(); geheZu("schalter"); };
    if ($("zum-korb")) $("zum-korb").onclick = function (ev) { ev.preventDefault(); state.person = hh.person_ids[0]; state.filter = "alle"; geheZu("arbeitskorb"); };
    if ($("btn-druck")) $("btn-druck").onclick = function () {
      var id = k.karte.papierkarte_id;
      var nach = function () { window.removeEventListener("afterprint", nach); var v = lesen(SPEICHER.druck, {}); v[id] = jetztBerlin(); schreiben(SPEICHER.druck, v); render(); };
      window.addEventListener("afterprint", nach);
      druckstandSetzen();
      window.print();
    };
  }

  /* ---------- Melderegister ---------- */
  function renderRegister(host) {
    if (!darfFaelle()) { host.innerHTML = seitenTitel(ANSICHT_TITEL.register) + sperre(NUR_MB); return; }
    var html = seitenTitel("Population register Sampletown", PERSONEN.length + " entries in " + HAUSHALTE.length + " households · residents list of " + datum(REG.importiert_am));
    html += "<div class='werkzeug'><input id='reg-liste-suche' type='search' placeholder='Name, date of birth, address' value='" + esc(state.suche) + "' style='min-width:320px'></div>";
    html += "<div class='karte'><table id='register-tabelle'><thead><tr><th>Register number</th><th>Surname</th><th>First names</th><th>Date of birth</th><th>Address</th><th>Position in the household</th><th>Identity card</th><th>Case</th></tr></thead><tbody>";
    var q = (state.suche || "").toLowerCase();
    PERSONEN.forEach(function (e) {
      if (q && (e.register_nr + " " + vollerName(e) + " " + datum(e.geburtsdatum) + " " + anschrift(e)).toLowerCase().indexOf(q) === -1) return;
      html += "<tr><td>" + esc(e.register_nr) + "</td><td>" + esc(e.familienname) + "</td><td>" + esc(e.vornamen) + ergaenztTag(e) + "</td><td>" + datum(e.geburtsdatum) + "</td><td>" + esc(anschrift(e)) + "</td><td>" + esc(e.rolle_im_haushalt || "") + "</td><td>" + (e.ausweisnummer ? "No. " + esc(e.ausweisnummer) + (e.online_ausweis ? "<br><span class='klein'>online ID function</span>" : "") : "—") + "</td><td>" +
        "<a href='#arbeitskorb' data-person='" + esc(e.person_id) + "'>" + esc(vorgangsnummer(e.person_id)) + "</a> " + statusPill(aktuellerStatus(e.person_id).status) + "</td></tr>";
    });
    html += "</tbody></table><p class='hinweis'>Information marked ‘added’ does not come from the residents list.</p></div>";
    host.innerHTML = html;
    sucheBinden("reg-liste-suche");
    personLinksBinden(host);
  }

  /* ---------- Bestands- und Ausgabeübersicht ---------- */
  var ART_FARBE = { wheat_flour: "#1f4e79", rice: "#b26a00", oil: "#2e7d32", toilet_paper: "#6b4e9b" };
  function zeitreihe() {
    var m = {};
    D.buchungen.forEach(function (b) { var t = String(b.zeit).slice(0, 10); if (!m[t]) m[t] = { tag: t }; m[t][b.artikel_id] = (m[t][b.artikel_id] || 0) + Number(b.menge); });
    return Object.keys(m).sort().map(function (k) { return m[k]; });
  }
  function chart(series) {
    var arts = Object.keys(ART_FARBE), w = 640, h = 200, l = 40, t = 10, b = 30, iw = w - l - 8, ih = h - t - b, max = 1;
    series.forEach(function (r) { arts.forEach(function (a) { if ((r[a] || 0) > max) max = r[a]; }); });
    var bw = iw / series.length, svg = "<svg class='chart' viewBox='0 0 " + w + " " + h + "' role='img' aria-label='Distribution per day'>";
    svg += "<line x1='" + l + "' y1='" + (t + ih) + "' x2='" + (l + iw) + "' y2='" + (t + ih) + "' stroke='#d5dbe2'/><text x='4' y='" + (t + 10) + "' font-size='10' fill='#5a6675'>" + fmtZahl(max, 0) + "</text>";
    var step = Math.max(1, Math.floor(series.length / 8));
    series.forEach(function (r, i) {
      arts.forEach(function (a, ai) {
        var v = r[a] || 0, bh = (v / max) * ih * 0.92, x = l + i * bw + ai * (bw / arts.length) * 0.95 + 1;
        svg += "<rect x='" + x.toFixed(1) + "' y='" + (t + ih - bh).toFixed(1) + "' width='" + Math.max(0.8, bw / arts.length - 0.6).toFixed(1) + "' height='" + bh.toFixed(1) + "' fill='" + ART_FARBE[a] + "'/>";
      });
      if (i % step === 0) svg += "<text x='" + (l + i * bw + bw / 2) + "' y='" + (h - 8) + "' font-size='9' text-anchor='middle' fill='#5a6675'>" + datum(r.tag).slice(0, 5) + "</text>";
    });
    return svg + "</svg><div class='chart-legende'>" + arts.map(function (a) { return "<span><i class='swatch' style='background:" + ART_FARBE[a] + "'></i>" + esc(artikel(a).bezeichnung_de) + "</span>"; }).join("") + "</div>";
  }
  function kz(wert, text, klasse) { return "<div class='kennzahl " + (klasse || "") + "'><div class='wert'>" + wert + "</div><div class='txt'>" + esc(text) + "</div></div>"; }
  function aktiveStoerungen(r) { return stoerungen().filter(function (s) { return !s.ende && Z.agsImRaum(r, s.p.ags); }); }
  /* Engpässe an Ausgabestellen: Reichweite je Stelle = Bestand geteilt durch den gleichmäßigen Anteil der durchschnittlichen Tagesausgabe
     (10. bis 17.11.2026, wie die Reichweite oben) auf alle Stellen mit Bestandsmeldung dieser Ware. Nur Lesen, keine Schemaänderung. */
  var ENG_T = { titel: "Shortages at distribution points", kpi: "Distribution points with shortage", keine: "No shortages: all reported stock lasts at least 3 days by calculation.",
    ware: "Goods", gesamt: "Distribution points reporting stock", leer: "without stock", krit: "Coverage under 1.5 days", gering: "Coverage under 3 days",
    nur: "Show only distribution points with a shortage", anzahl: "distribution points with shortage", tage: "days",
    hinweis: "Coverage per distribution point: stock divided by an even share of the average daily distribution from 10 to 17 November 2026 (approximation, scenario data). Each distribution point counts per item only at its most severe level.",
    legende: "Highlighted: without stock or coverage under 1.5 days (red), coverage under 3 days (yellow), sufficient stock (green). Fuel: sample daily demand 800 litres per type." };
  var engNur = false;
  function tagesausgabe(art) {
    var s = 0;
    D.buchungen.forEach(function (b) { var t = String(b.zeit).slice(0, 10); if (b.artikel_id === art && t >= W.datum("2026-11-10") && t <= W.datum("2026-11-17")) s += Number(b.menge) || 0; });
    return s / 7;
  }
  function engpaesse() {
    var n = {}, res = [];
    bestaendeAkt().forEach(function (b) { n[b.artikel_id] = (n[b.artikel_id] || 0) + 1; });
    bestaendeAkt().forEach(function (b) {
      var st = stelleById(b.ausgabestelle_id), m = Number(b.menge) || 0, tag = tagesausgabe(b.artikel_id) / n[b.artikel_id], rw = tag > 0 ? m / tag : null, stufe = "";
      if (!st) return;
      if (KRAFTSTOFF_TAG[b.artikel_id] != null) { rw = m / KRAFTSTOFF_TAG[b.artikel_id]; }
      if (m <= 0) stufe = "leer"; else if (rw != null && rw < 1.5) stufe = "krit"; else if (rw != null && rw < 3) stufe = "gering";
      if (stufe) res.push({ st: st, art: b.artikel_id, rw: rw, stufe: stufe });
    });
    return res;
  }
  function engpassKarte(eng) {
    var h = "<div class='karte' id='engpass-karte'><h2>" + ENG_T.titel + "</h2>";
    if (!eng.length) return h + "<p class='klein' id='engpass-nichts'>" + ENG_T.keine + "</p></div>";
    h += "<table id='engpass-tabelle'><thead><tr><th>" + ENG_T.ware + "</th><th class='num'>" + ENG_T.gesamt + "</th><th class='num'>" + ENG_T.leer + "</th><th class='num'>" + ENG_T.krit + "</th><th class='num'>" + ENG_T.gering + "</th></tr></thead><tbody>";
    STELLEN_ARTIKEL.forEach(function (id) {
      var gesamt = bestaendeAkt().filter(function (b) { return b.artikel_id === id && stelleById(b.ausgabestelle_id); }).length, z = { leer: 0, krit: 0, gering: 0 };
      eng.forEach(function (e) { if (e.art === id) z[e.stufe]++; });
      if (!gesamt) return;
      h += "<tr data-ware='" + id + "'><td>" + esc(artikel(id).bezeichnung_de) + "</td><td class='num'>" + gesamt + "</td>" +
        ["leer", "krit", "gering"].map(function (k) { return "<td class='num" + (z[k] ? " engpass-" + k : "") + "' data-stufe='" + k + "'>" + z[k] + "</td>"; }).join("") + "</tr>";
    });
    return h + "</tbody></table><p class='hinweis'>" + ENG_T.hinweis + "</p></div>";
  }
  function renderLage(host) {
    var r = Z.rolle(state.rolle), c = kohorte(), d = ds(), aktiv = aktiveStoerungen(r);
    var html = seitenTitel("Stock and distribution overview " + d.gebiet, esc(d.name) + " · as of " + datumZeit(jetztBerlin()));
    if (aktiv.length) {
      html += "<div class='meldung krit'><strong>" + aktiv.length + (aktiv.length === 1 ? " active supply disruption" : " active supply disruptions") + "</strong> in the area of responsibility: " +
        aktiv.map(function (s) { return esc(STOERUNG_DE[s.p.art] || s.p.art) + " since " + datumZeit(s.p.beginn); }).join("; ") + ". <a href='#stoerungen' id='zu-stoerungen'>Go to supply disruptions</a></div>";
    }
    var ew = r.ebene === "kreis" ? 259516 : r.ebene === "land" ? A.land.einwohner : null, k = "";
    if (ew) k += kz(fmtZahl(ew, 0), "Population " + d.gebiet + " (31/12/2025)");
    k += kz(fallzahl(c.haushalte), "Participating households");
    k += kz(fallzahl(c.personen), "Registered people");
    k += kz(fallzahl(c.bestaetigt), "Identity confirmed", "ok");
    k += kz(fallzahl(c.offen + c.ausstehend), "Check open or application pending", (c.offen + c.ausstehend) ? "warn" : "");
    k += kz(fallzahl(c.karten), "Food ration cards (paper)");
    k += kz(String(aktiv.length), "Active supply disruptions", aktiv.length ? "krit" : "");
    var eng = engpaesse(), engStellen = {}, engKrit = false;
    eng.forEach(function (e) { engStellen[e.st.ausgabestelle_id] = 1; if (e.stufe !== "gering") engKrit = true; });
    k += kz(String(Object.keys(engStellen).length), ENG_T.kpi, engKrit ? "krit" : eng.length ? "warn" : "");
    if (r.ebene === "bund" && r.darf_kreis_als_kennzahl && darfKennzahl(Z.AGS_LK_LEIPZIG, "kreis")) k += kz(fallzahl(c.haushalte, Z.AGS_LK_LEIPZIG), "Sample District: participating households");
    html += "<div class='kennzahlen'>" + k + "</div>";

    html += "<div class='karte'><h2>" + (r.aggregationsebene === "gemeinde" ? "Municipalities in Sample District" : r.aggregationsebene === "kreis" ? "Districts and urban districts in Sample State" : "States") + "</h2>";
    html += "<table id='lage-tabelle'><thead><tr><th>Area</th><th class='num'>Population</th><th class='num'>Households</th><th class='num'>People</th><th class='num'>Identity confirmed</th><th class='num'>Check open</th><th class='num'>Rejected</th><th class='num'>Food ration cards</th><th class='num'>Disruptions</th></tr></thead><tbody>";
    function zeile(name, einw, ags) {
      if (!ags) return "<tr class='ohne'><td>" + esc(name) + "</td><td class='num'>" + (einw == null ? "—" : fmtZahl(einw, 0)) + "</td><td class='num' colspan='7'>no data</td></tr>";
      return "<tr><td>" + esc(name) + "</td><td class='num'>" + (einw == null ? "—" : fmtZahl(einw, 0)) + "</td><td class='num'>" + fallzahl(c.haushalte, ags) + "</td><td class='num'>" + fallzahl(c.personen, ags) + "</td><td class='num'>" + fallzahl(c.bestaetigt, ags) + "</td><td class='num'>" + fallzahl(c.offen + c.ausstehend, ags) + "</td><td class='num'>" + fallzahl(c.abgelehnt, ags) + "</td><td class='num'>" + fallzahl(c.karten, ags) + "</td><td class='num'>" + aktiv.length + "</td></tr>";
    }
    if (r.aggregationsebene === "gemeinde" && darfAggregat(Z.AGS_LK_LEIPZIG, "gemeinde")) A.gemeinden_landkreis_leipzig.forEach(function (g) { html += zeile(g.name, g.ew, g.ags === Z.AGS_FROHBURG ? g.ags : null); });
    else if (r.aggregationsebene === "kreis" && darfAggregat(Z.AGS_SACHSEN, "kreis")) A.kreise_sachsen.forEach(function (kr) { html += zeile(kr.name, kr.ew, kr.ags === Z.AGS_LK_LEIPZIG ? kr.ags : null); });
    else if (darfAggregat(null, "land")) A.laender.forEach(function (l) { html += zeile(l.name, l.code === "14" ? A.land.einwohner : null, l.code === "14" ? "14" : null); });
    html += "</tbody></table><p class='hinweis'>Case numbers below " + Z.KLEINZAHL_STANDARD + " are not shown. Population figures are illustrative scenario values, as of 31/12/2025.</p></div>";

    html += "<div class='spalten'><div class='karte'><h2>Stock and distribution overview</h2><table><thead><tr><th>Goods</th><th class='num'>Distributed in the current week</th><th class='num'>Stock</th><th class='num'>Coverage</th></tr></thead><tbody>";
    var lauf = buchungen(PERIODE_LAUFEND);
    ["wheat_flour", "rice", "oil", "toilet_paper", "insulin"].forEach(function (id) {
      var a = artikel(id), rw = reichweite(id);
      html += "<tr><td>" + esc(a.bezeichnung_de) + "</td><td class='num'>" + esc(K.fmtMenge(r3(summe(lauf, id) + retailAusgabeSumme(id)), a.einheit)) + "</td><td class='num'>" + esc(K.fmtMenge(bestand(id), a.einheit)) + "</td><td class='num'>" + (rw == null ? "—" : fmtZahl(rw, 1) + " days") + "</td></tr>";
    });
    var ra = {}, rb = {}, rn = 0;
    retailAusgaben().forEach(function (x) { rn++; x.positionen.forEach(function (q) { ra[q.artikel_id] = r3((ra[q.artikel_id] || 0) + q.menge); }); });
    Object.keys(retailBewegungen().ware).forEach(function (id) { rb[id] = retailBewegungen().ware[id]; });
    var rids = Object.keys(ra); Object.keys(rb).forEach(function (id) { if (rids.indexOf(id) === -1) rids.push(id); });
    html += "<tr class='retail-kopf'><td colspan='4'><strong>Retail App, distribution " + (ABG && ABG.server && ABG.server().verbunden ? "from all devices" : "on this device") + "</strong> <span class='klein'>(" + ABG_HINWEIS + ")</span></td></tr>";
    if (!rids.length) html += "<tr class='retail-zeile'><td colspan='4' class='klein'>No distribution from the Retail App in this browser yet.</td></tr>";
    rids.forEach(function (id) { var a = artikel(id), c = rb[id] || 0; html += "<tr class='retail-zeile'><td>" + esc(a.bezeichnung_de) + " (Retail App)</td><td class='num'>" + esc(K.fmtMenge(ra[id] || 0, a.einheit)) + "</td><td class='num'>" + (c > 0 ? "+" : "") + esc(K.fmtMenge(c, a.einheit)) + "</td><td class='num'>—</td></tr>"; });
    html += "</tbody></table><p class='hinweis'>Scenario data from synthetic households, not the people and households above. The rows below show the Retail App share: distribution and stock change (goods received minus distribution); both are already included in the figures above. Coverage: stock divided by the average daily distribution of the previous seven days.</p></div>";
    html += "<div class='karte'><h2>Distribution per day</h2>" + (darfKennzahl(Z.AGS_FROHBURG, r.aggregationsebene) ? chart(zeitreihe()) + "<p class='hinweis'>Scenario data.</p>" : "<p class='klein'>Not available.</p>") + "</div></div>";

    html += engpassKarte(eng);
    var hinw = [];
    ["wheat_flour", "rice", "oil", "toilet_paper", "insulin"].forEach(function (id) {
      var rw = reichweite(id);
      if (rw != null && rw < 3) hinw.push({ krit: rw < 1.5, t: artikel(id).bezeichnung_de + ": coverage below 3 days (" + fmtZahl(rw, 1) + " days)." });
    });
    var leer = {};
    bestaendeAkt().forEach(function (b) { if (b.menge <= 0) leer[b.artikel_id] = (leer[b.artikel_id] || 0) + 1; });
    Object.keys(leer).forEach(function (id) { hinw.push({ krit: true, t: artikel(id).bezeichnung_de + ": " + leer[id] + (leer[id] === 1 ? " distribution point" : " distribution points") + " without stock." }); });
    html += "<div class='karte'><h2>Notes</h2>" + (hinw.length ? "<ul class='liste-hinweis'>" + hinw.map(function (x) { return "<li class='" + (x.krit ? "krit" : "") + "'>" + esc(x.t) + "</li>"; }).join("") + "</ul>" : "<p class='klein'>No notes.</p>") + "</div>";
    host.innerHTML = html;
    if ($("zu-stoerungen")) $("zu-stoerungen").onclick = function (ev) { ev.preventDefault(); geheZu("stoerungen"); };
  }


  /* ---------- Meldungen des Handels zu kommenden Versorgungsstörungen (Retail App) ----------
     Lesen und Stichwortregeln: assets/versorgungsstoerungen.js. Hier nur Anzeige, Regionsfilter und Zusammenfassung. */
  var VS = window.FOODALLO_VERSORGUNGSSTOERUNGEN || null;
  var VS_SCHWELLE = 3; /* flächendeckend: mindestens 3 verschiedene Filialen derselben Kommune melden dieselbe Warengruppe */
  var vsRegion = "";
  function vsFilialSchluessel(m) { return m.filiale.id || ("name:" + m.filiale.name.toLowerCase()); }
  function vsRegionsSchluessel(m) { return m.region.ags || m.region.kommune || m.region.kreis || m.region.land || "no region"; }
  function vsRegionsName(m) {
    var r = m.region, t = r.kommune || r.kreis || r.land || "no region";
    return t;
  }
  /* Fiktive Beispielgebiete entsprechen den jeweiligen Zuständigkeiten:
     Musterstadt 99101001 -> Kommune, Musterkreis 99101 -> Landkreis, Musterland 991 -> Bundesland.
     Amtliche AGS echter Servermeldungen werden weiterhin über die bestehenden Schlüssel der Sichtrechte zugeordnet. */
  var VS_MUSTER = { kommune: "99101001", kreis: "99101", land: "991" };
  function vsImRaum(m) {
    var r = Z.rolle(state.rolle), g = m.region;
    if (r.ebene === "bund") return true;
    if (g.ags) {
      var ags = String(g.ags);
      if (r.ebene === "kommune") return ags === String(Z.AGS_FROHBURG) || ags === VS_MUSTER.kommune;
      if (r.ebene === "kreis") return ags.indexOf(String(Z.AGS_LK_LEIPZIG)) === 0 || ags.indexOf(VS_MUSTER.kreis) === 0;
      return ags.indexOf(String(Z.AGS_SACHSEN)) === 0 || ags.indexOf(VS_MUSTER.land) === 0;
    }
    if (r.ebene === "kommune") return /^sampletown$/i.test(g.kommune) || /^musterstadt$/i.test(g.kommune);
    if (r.ebene === "kreis") return /landkreis leipzig|musterkreis|sample district/i.test(g.kreis) || /^musterstadt$/i.test(g.kommune) || /^sampletown$/i.test(g.kommune);
    return !g.land || /^musterland$/i.test(g.land) || /^sample state$/i.test(g.land) || (/sachsen/i.test(g.land) && !/anhalt/i.test(g.land));
  }
  function vsDatum(iso) { return iso ? datum(iso) : "—"; }
  function vsZeit(iso) { return iso ? datumZeit(iso) : "—"; }
  function meldungenHandelHtml() {
    if (!VS) return "";
    var st = VS.stand(), namenZeigen = darfStellen();
    var html = "<div class='karte' id='vs-handel'><h2>Reports from retailers on upcoming supply disruptions</h2>";
    if (!st.geladen) return html + "<p class='klein' id='vs-laden'>Loading reports …</p></div>";
    var alle = st.meldungen.filter(vsImRaum);
    var regionen = [], gesehen = {};
    alle.forEach(function (m) { var k = vsRegionsSchluessel(m); if (!gesehen[k]) { gesehen[k] = vsRegionsName(m); regionen.push(k); } });
    regionen.sort(function (a, b) { return gesehen[a].localeCompare(gesehen[b], "en-GB"); });
    if (vsRegion && regionen.indexOf(vsRegion) === -1) vsRegion = "";
    var liste = alle.filter(function (m) { return !vsRegion || vsRegionsSchluessel(m) === vsRegion; });
    html += "<p class='klein' id='vs-quelle' data-quelle='" + esc(st.quelle) + "'>" + (st.quelle === "server" ? "Reports from retailers on the demo server" + (st.generation != null ? " · generation " + esc(st.generation) : "") : "Fictional sample reports (no reports from retailers on the demo server)") + " · " + liste.length + (liste.length === 1 ? " report" : " reports") + "</p>";
    html += "<p class='filterzeile'><label for='vs-region'>Region: </label><select id='vs-region'><option value=''>All regions</option>" +
      regionen.map(function (k) { return "<option value='" + esc(k) + "'" + (k === vsRegion ? " selected" : "") + ">" + esc(gesehen[k]) + "</option>"; }).join("") + "</select></p>";
    /* Zusammenfassung je Warengruppe und Region: verschiedene Filialen */
    var gruppen = {}, reihe = [];
    liste.forEach(function (m) {
      VS.gruppenVon(m.text).forEach(function (gid) {
        var rk = vsRegionsSchluessel(m), k = gid + "|" + rk;
        if (!gruppen[k]) { gruppen[k] = { gid: gid, region: vsRegionsName(m), filialen: {}, meldungen: 0, arten: {} }; reihe.push(k); }
        gruppen[k].filialen[vsFilialSchluessel(m)] = 1; gruppen[k].meldungen++; if (m.art) gruppen[k].arten[m.art] = 1;
      });
    });
    var ordnung = VS.GRUPPEN.map(function (g) { return g.id; });
    reihe.sort(function (a, b) { var x = gruppen[a], y = gruppen[b]; return ordnung.indexOf(x.gid) - ordnung.indexOf(y.gid) || x.region.localeCompare(y.region, "en-GB"); });
    html += "<h3>Summary by product group and region</h3><table id='vs-zusammenfassung'><thead><tr><th>Product group</th><th>Region</th><th class='num'>Reporting branches</th><th class='num'>Reports</th><th>Classification</th><th>Food/Non-food</th></tr></thead><tbody>";
    if (!reihe.length) html += "<tr><td colspan='6'>No reports.</td></tr>";
    reihe.forEach(function (k) {
      var g = gruppen[k], n = Object.keys(g.filialen).length, flaechig = n >= VS_SCHWELLE;
      var arten = [g.arten.food ? "Food" : "", g.arten.nonfood ? "Non-food" : ""].filter(Boolean).join(", ") || "—";
      html += "<tr data-gruppe='" + g.gid + "' data-region='" + esc(g.region) + "' data-filialen='" + n + "' data-umfang='" + (flaechig ? "flaechendeckend" : "lokal") + "'><td>" + esc(VS.gruppenName(g.gid)) + "</td><td>" + esc(g.region) + "</td><td class='num'>" + n + "</td><td class='num'>" + g.meldungen + "</td><td><span class='status " + (flaechig ? "abgelehnt" : "grau") + "'>" + (flaechig ? "widespread" : "local") + "</span></td><td>" + arten + "</td></tr>";
    });
    html += "</tbody></table><p class='hinweis' id='vs-schwelle'>Classification: 'widespread' if at least " + VS_SCHWELLE + " different branches in the same municipality report the same product group; otherwise 'local'. Different branches are counted; several reports from the same branch count once. The product groups are determined from the report texts using fixed keyword lists.</p>";
    /* Einzelmeldungen, neueste zuerst */
    html += "<h3>Individual reports</h3><table id='vs-meldungen'><thead><tr><th>Reported on</th><th>Type</th><th>Region</th>" + (namenZeigen ? "<th>Branch</th>" : "") + "<th>Product group</th><th>Expected from</th><th>Report</th></tr></thead><tbody>";
    if (!liste.length) html += "<tr><td colspan='" + (namenZeigen ? 7 : 6) + "'>No reports.</td></tr>";
    liste.slice().sort(function (a, b) { return a.zeitpunkt < b.zeitpunkt ? 1 : a.zeitpunkt > b.zeitpunkt ? -1 : 0; }).forEach(function (m) {
      var kz = m.art === "food" ? "<span class='status bestaetigt'>Food</span>" : m.art === "nonfood" ? "<span class='status offen'>Non-food</span>" : "—";
      var reg = [m.region.kommune, m.region.kreis && m.region.kreis !== m.region.kommune ? m.region.kreis : "", m.region.land].filter(Boolean).join(", ") || "—";
      html += "<tr data-id='" + esc(m.id) + "'><td>" + esc(vsZeit(m.zeitpunkt)) + "</td><td>" + kz + "</td><td>" + esc(reg) + "</td>" + (namenZeigen ? "<td>" + esc(m.filiale.name || m.filiale.id || "—") + "</td>" : "") +
        "<td>" + esc(VS.gruppenVon(m.text).map(VS.gruppenName).join(", ")) + "</td><td>" + esc(m.erwartetAb ? vsDatum(m.erwartetAb) : "not stated") + "</td>" +
        "<td><details class='vs-text'><summary>Show original text</summary><p>" + esc(m.text || "—") + "</p></details></td></tr>";
    });
    html += "</tbody></table>" + (namenZeigen ? "" : "<p class='hinweis'>Individual branches are not shown at this level; only numbers are shown.</p>") + "</div>";
    return html;
  }
  function meldungenHandelBinden(host) {
    var sel = $("vs-region");
    if (sel) sel.onchange = function () { vsRegion = sel.value; renderStoerungen(host); };
  }

  /* ---------- Versorgungsstörungen ---------- */
  function renderStoerungen(host) {
    var r = Z.rolle(state.rolle), d = ds();
    var liste = stoerungen().filter(function (s) { return Z.agsImRaum(r, s.p.ags); });
    var html = seitenTitel("Supply disruptions", esc(d.name) + " · area of responsibility " + d.gebiet);
    html += meldungenHandelHtml();
    html += "<div class='karte' id='vs-festgestellt'><h2>Established supply disruptions (scenario)</h2><table id='stoerung-tabelle'><thead><tr><th>Type</th><th>Area</th><th>Start</th><th>End</th><th>Status</th><th class='num'>Population in the area</th><th class='num'>Participating households</th><th>Special allocation</th></tr></thead><tbody>";
    if (!liste.length) html += "<tr><td colspan='8'>No supply disruptions reported.</td></tr>";
    liste.forEach(function (s) {
      var gebiet = (r.aggregationsebene === "fall" || r.aggregationsebene === "gemeinde") ? gemeindeName(s.p.ags) + ", Sample District" : r.aggregationsebene === "kreis" ? "Sample District (1 municipality)" : "Sample State (1 municipality)";
      var ew = 0; A.gemeinden_landkreis_leipzig.forEach(function (g) { if (g.ags === s.p.ags) ew = g.ew; });
      var hh = HAUSHALTE.filter(function (h) { return h.ags === s.p.ags; }).length;
      html += "<tr><td>" + esc(STOERUNG_DE[s.p.art] || s.p.art) + " <span class='status grau'>scenario</span></td><td>" + esc(gebiet) + "</td><td>" + datumZeit(s.p.beginn) + "</td><td>" + (s.ende ? datumZeit(s.ende) : "—") + "</td><td>" +
        (s.ende ? "<span class='status grau'>ended</span>" : "<span class='status abgelehnt'>ongoing</span>") + "</td><td class='num'>" + fmtZahl(ew, 0) + "</td><td class='num'>" + fallzahl(hh, s.p.ags) + "</td><td>" + (s.p.art === "trinkwasser" ? "Drinking water: additional voucher or drinking water ration card, 14 litres per person" : "—") + "</td></tr>";
    });
    html += "</tbody></table><p class='hinweis'>Case numbers below " + Z.KLEINZAHL_STANDARD + " are not shown.</p></div>";
    meldungenHandelBinden(host);
    if (VS && !VS.stand().geladen && !VS.stand().laeuft) VS.laden();
    host.innerHTML = html;
  }

  /* ---------- Ausgabestellen ---------- */
  var BESTAND_ARTIKEL = ["wheat_flour", "rice", "oil", "toilet_paper", "insulin"];
  var STELLEN_ARTIKEL = BESTAND_ARTIKEL.concat(["benzin", "diesel"]); /* Ansicht Ausgabestellen inkl. Kraftstoff */
  /* Beispielmengen Kraftstoff: Tagesbedarf je Tankstelle (Liter), Stufen wie bei den Engpässen. */
  var KRAFTSTOFF_TAG = { benzin: 800, diesel: 800 };
  function stufeMenge(art, m, n) {
    var tag = KRAFTSTOFF_TAG[art] != null ? KRAFTSTOFF_TAG[art] : tagesausgabe(art) / Math.max(1, n), rw = tag > 0 ? m / tag : null;
    if (m <= 0) return "leer"; if (rw != null && rw < 1.5) return "krit"; if (rw != null && rw < 3) return "gering"; return "ok";
  }
  function renderAusgabestellen(host) {
    var r = Z.rolle(state.rolle), d = ds();
    var html = seitenTitel("Distribution points", esc(dsVoll()) + " · " + d.gebiet);
    var liste = ausgabestellen().filter(function (s) { return s.aktiv !== false; });
    if (darfStellen()) {
      html += "<div class='karte'><table id='stellen-tabelle'><thead><tr><th>Distribution point</th><th>Type</th><th>Address</th><th class='schmal'>Backup<br>power<br>yes/no</th><th class='schmal'>Sat<br>internet<br>yes/no</th><th>Distribution</th>" +
        STELLEN_ARTIKEL.map(function (id) { return "<th class='num'>" + esc(artikel(id).bezeichnung_de) + "</th>"; }).join("") + "</tr></thead><tbody>";
      var engMap = {}, engIds = {}, engListe = engpaesse();
      engListe.forEach(function (e) { engMap[e.st.ausgabestelle_id + "|" + e.art] = e.stufe; engIds[e.st.ausgabestelle_id] = 1; });
      html = html.replace("<div class='karte'>", "<div class='karte'><p class='filterzeile'><label><input type='checkbox' id='engpass-nur'" + (engNur ? " checked" : "") + "> " + ENG_T.nur + "</label> <span class='klein' id='engpass-anzahl'>" +
        Object.keys(engIds).length + " " + ENG_T.anzahl + "</span></p><p class='hinweis'>" + ENG_T.legende + "</p>");
      liste.filter(function (st) { return !engNur || engIds[st.ausgabestelle_id]; }).sort(function (a, b) { return (istKern(b) ? 1 : 0) - (istKern(a) ? 1 : 0) || stelleName(a).localeCompare(stelleName(b), "en"); }).forEach(function (st) {
        var adr = st.adresse ? ((st.adresse.strasse || "") + " " + (st.adresse.hausnummer || "")).trim() + (st.adresse.plz ? ", " + (st.adresse.ort || "") + " " + st.adresse.plz + ((st.adresse.ortsteil && st.adresse.ortsteil !== st.adresse.ort) ? " (" + st.adresse.ortsteil + ")" : "") : "") : "";
        html += "<tr" + (istKern(st) ? "" : " class='ohne'") + "><td>" + esc(stelleName(st)) + "</td><td>" + esc((st.typ === "fuel" ? "Petrol station" : typLabel(st.typ))) + "</td><td>" + esc(adr || "—") + "</td><td class='schmal'>" + (st.notstromversorgung === true ? "yes" : st.notstromversorgung === false ? "no" : "—") + "</td><td class='schmal'>" + (st.sat_internet === true ? "yes" : st.sat_internet === false ? "no" : "—") + "</td><td>" + (st.typ === "fuel" ? "Fuel (petrol, diesel)" : st.rolle === "kern_insulin" ? "Insulin" : istKern(st) ? "Food and hygiene articles" : "not included") + "</td>" +
          STELLEN_ARTIKEL.map(function (id) {
            var b = bestaendeAkt().filter(function (x) { return x.ausgabestelle_id === st.ausgabestelle_id && x.artikel_id === id; })[0];
            var sf = b ? (engMap[st.ausgabestelle_id + "|" + id] || "ok") : "";
            return "<td class='num" + (sf ? " engpass-" + sf : "") + "' data-stufe='" + sf + "'>" + (b ? esc(K.fmtMenge(b.menge, b.einheit)) : "") + "</td>";
          }).join("") + "</tr>";
      });
      html += "</tbody></table><p class='hinweis'>Stock: scenario data. Distribution points: fictional names and addresses. No partnership with any business.</p></div>";
      host.innerHTML = html;
      $("engpass-nur").onchange = function () { engNur = $("engpass-nur").checked; renderAusgabestellen(host); };
      return;
    }
    var typen = {}, kern = 0;
    liste.forEach(function (s) { typen[typLabel(s.typ)] = (typen[typLabel(s.typ)] || 0) + 1; if (istKern(s)) kern++; });
    var spalten = Object.keys(typen).sort();
    html += "<div class='karte'><table id='stellen-tabelle'><thead><tr><th>Area</th><th class='num'>Distribution points in total</th><th class='num'>of which included</th>" + spalten.map(function (t) { return "<th class='num'>" + esc(t) + "</th>"; }).join("") + "</tr></thead><tbody>";
    function zeile(name, mit) {
      if (!mit) return "<tr class='ohne'><td>" + esc(name) + "</td><td class='num' colspan='" + (2 + spalten.length) + "'>no data</td></tr>";
      return "<tr><td>" + esc(name) + "</td><td class='num'>" + liste.length + "</td><td class='num'>" + kern + "</td>" + spalten.map(function (t) { return "<td class='num'>" + typen[t] + "</td>"; }).join("") + "</tr>";
    }
    if (r.aggregationsebene === "gemeinde") A.gemeinden_landkreis_leipzig.forEach(function (g) { html += zeile(g.name, g.ags === Z.AGS_FROHBURG); });
    else if (r.aggregationsebene === "kreis") A.kreise_sachsen.forEach(function (k) { html += zeile(k.name, k.ags === Z.AGS_LK_LEIPZIG); });
    else A.laender.forEach(function (l) { html += zeile(l.name, l.code === "14"); });
    html += "</tbody></table><p class='hinweis'>Individual distribution points are not shown at this level. Distribution points: fictional names and addresses. No partnership with any business.</p></div>";
    host.innerHTML = html;
  }

  /* ---------- Bestände ---------- */
  /* Kraft- und Brennstoffe auf den Ebenen oberhalb der Kommune: Summe über die Tankstellen (Kennung der Ausgabestelle),
     Stufe wie auf kommunaler Ebene (Beispiel-Tagesbedarf 800 Liter je Sorte und Tankstelle), Retail-Bewegungen eingerechnet. */
  var KRAFTSTOFF_ARTIKEL = ["benzin", "diesel"];
  function kraftstoffAggregat(id) {
    var summe = 0, n = 0, stellen = {};
    bestaendeAkt().forEach(function (b) {
      var st = stelleById(b.ausgabestelle_id);
      if (b.artikel_id !== id || !st || st.aktiv === false) return;
      summe += Number(b.menge) || 0; if (!stellen[b.ausgabestelle_id]) { stellen[b.ausgabestelle_id] = 1; n++; }
    });
    summe = r3(summe);
    var tag = KRAFTSTOFF_TAG[id] * Math.max(1, n), rw = tag > 0 ? summe / tag : null;
    var stufe = summe <= 0 ? "leer" : rw != null && rw < 1.5 ? "krit" : rw != null && rw < 3 ? "gering" : "ok";
    return { summe: summe, n: n, rw: rw, stufe: stufe, ausgegeben: retailAusgabeSumme(id) };
  }
  function renderBestaende(host) {
    var r = Z.rolle(state.rolle), d = ds();
    var html = seitenTitel("Stock", esc(d.name) + " · " + d.gebiet + " · scenario data");
    var gebiet = r.aggregationsebene === "gemeinde" ? "Sampletown" : r.aggregationsebene === "kreis" ? "Sample District" : "Sample State";
    html += "<div class='karte'><table id='bestand-tabelle'><thead><tr><th>Area</th><th>Goods</th><th class='num'>Stock</th><th class='num'>Distributed in the current week</th><th class='num'>Coverage</th></tr></thead><tbody>";
    var lauf = buchungen(PERIODE_LAUFEND);
    BESTAND_ARTIKEL.forEach(function (id) {
      var a = artikel(id), rw = reichweite(id);
      html += "<tr><td>" + esc(gebiet) + "</td><td>" + esc(a.bezeichnung_de) + "</td><td class='num'>" + esc(K.fmtMenge(bestand(id), a.einheit)) + "</td><td class='num'>" + esc(K.fmtMenge(r3(summe(lauf, id) + retailAusgabeSumme(id)), a.einheit)) + "</td><td class='num'>" + (rw == null ? "—" : fmtZahl(rw, 1) + " days") + "</td></tr>";
    });
    KRAFTSTOFF_ARTIKEL.forEach(function (id) {
      var a = artikel(id), k = kraftstoffAggregat(id);
      if (!k.n) return;
      html += "<tr class='kraftstoff-zeile' data-ware='" + id + "'><td>" + esc(gebiet) + "</td><td>" + esc(a.bezeichnung_de) + " <span class='klein'>(Fuel, petrol stations: " + k.n + ")</span></td><td class='num engpass-" + k.stufe + "' data-stufe='" + k.stufe + "'>" + esc(K.fmtMenge(k.summe, a.einheit)) + "</td><td class='num'>" + esc(K.fmtMenge(k.ausgegeben, a.einheit)) + "</td><td class='num'>" + (k.rw == null ? "—" : fmtZahl(k.rw, 1) + " days") + "</td></tr>";
    });
    html += "</tbody></table>" + (r.aggregationsebene !== "gemeinde" ? "<p class='hinweis'>Other areas: no data.</p>" : "") + "<p class='hinweis'>Stock figures are scenario data, not a stocktake. No storage locations. Distribution, cancellations, goods received and stock corrections from the Retail App are included; the Retail App starts from these scenario stock figures.</p><p class='hinweis'>Fuel (petrol, diesel): sum of petrol stations in the area, highlighted as at municipal level: without stock or coverage under 1.5 days (red), coverage under 3 days (yellow), sufficient stock (green). Coverage: stock divided by the sample daily demand of 800 litres per type and petrol station. Individual petrol stations are not shown at this level.</p></div>";
    if (r.aggregationsebene === "gemeinde") {
      html += "<div class='karte'><h2>By type of distribution point (Sampletown)</h2><table><thead><tr><th>Type</th><th>Goods</th><th class='num'>Stock</th></tr></thead><tbody>";
      ["supermarket", "convenience", "pharmacy", "fuel"].forEach(function (typ) {
        (typ === "fuel" ? KRAFTSTOFF_ARTIKEL : BESTAND_ARTIKEL).forEach(function (id) {
          var s = 0, n = 0;
          bestaendeAkt().forEach(function (b) { var st = stelleById(b.ausgabestelle_id); if (st && st.typ === typ && b.artikel_id === id) { s += Number(b.menge); n++; } });
          if (n && typ === "fuel") { var kf = kraftstoffAggregat(id); html += "<tr class='kraftstoff-zeile' data-ware='" + id + "'><td>" + esc(typLabel(typ)) + " (" + n + ")</td><td>" + esc(artikel(id).bezeichnung_de) + "</td><td class='num engpass-" + kf.stufe + "' data-stufe='" + kf.stufe + "'>" + esc(K.fmtMenge(s, artikel(id).einheit)) + "</td></tr>"; }
          else if (n) html += "<tr><td>" + esc(typLabel(typ)) + " (" + n + ")</td><td>" + esc(artikel(id).bezeichnung_de) + "</td><td class='num'>" + esc(K.fmtMenge(s, artikel(id).einheit)) + "</td></tr>";
        });
      });
      html += "</tbody></table></div>";
    }
    host.innerHTML = html;
  }

  /* ---------- Anmeldung ---------- */
  function zeigeAnmeldung() {
    $("oberflaeche").hidden = true;
    $("anmeldung").hidden = false;
    document.title = "Sign in · FoodAllo food supply administration (Beta)";
    var sel = $("dienststelle"), apSel = $("arbeitsplatz");
    /* Login-Fix 23.11.2026: Listen immer mit gültigem value und fester Vorauswahl befüllen,
       Auswahl nach Neuladen/Zurück (Formular-Wiederherstellung, Autofill) neu abgleichen,
       Anmelden nie an der Browser-Listenprüfung scheitern lassen. */
    function gueltigeRolle(v) { return DIENSTSTELLEN[v] ? v : REIHENFOLGE[0]; }
    function fuelleListe(el, eintraege, wunsch) {
      el.innerHTML = eintraege.map(function (e) { return "<option value=\"" + esc(e.wert) + "\">" + esc(e.text) + "</option>"; }).join("");
      var idx = 0;
      for (var i = 0; i < eintraege.length; i++) { if (eintraege[i].wert === wunsch) { idx = i; break; } }
      el.selectedIndex = idx;
      if (el.options[idx]) el.options[idx].selected = true;
    }
    function ap(wunsch) {
      var plaetze = DIENSTSTELLEN[gueltigeRolle(sel.value)].arbeitsplaetze;
      fuelleListe(apSel, plaetze.map(function (a) { return { wert: a, text: a }; }), wunsch);
    }
    function dsListe(wunsch) {
      fuelleListe(sel, REIHENFOLGE.map(function (id) { var d = DIENSTSTELLEN[id]; return { wert: id, text: d.name + (d.amt ? " – " + d.amt : "") }; }), gueltigeRolle(wunsch));
    }
    function abgleich() {
      var r = gueltigeRolle(sel.value), a = apSel.value;
      if (sel.value !== r || sel.selectedIndex < 0) dsListe(r);
      if (DIENSTSTELLEN[r].arbeitsplaetze.indexOf(a) === -1 || apSel.selectedIndex < 0) ap(a);
    }
    dsListe(REIHENFOLGE[0]); ap();
    sel.onchange = function () { ap(); };
    sel.oninput = function () { if (DIENSTSTELLEN[sel.value] && DIENSTSTELLEN[sel.value].arbeitsplaetze.indexOf(apSel.value) === -1) ap(); };
    apSel.onchange = abgleich;
    if (!zeigeAnmeldung.pageshow) { zeigeAnmeldung.pageshow = true; window.addEventListener("pageshow", function () { if (!$("anmeldung").hidden && zeigeAnmeldung.abgleich) zeigeAnmeldung.abgleich(); }); }
    zeigeAnmeldung.abgleich = abgleich;
    setTimeout(function () { if (!$("anmeldung").hidden) abgleich(); }, 0);
    $("anmeldeform").onsubmit = function (ev) {
      ev.preventDefault();
      abgleich();
      var rolle = gueltigeRolle(sel.value), plaetze = DIENSTSTELLEN[rolle].arbeitsplaetze;
      var platz = plaetze.indexOf(apSel.value) !== -1 ? apSel.value : plaetze[0];
      var s = { rolle: rolle, arbeitsplatz: platz, kennung: $("kennung").value.trim() };
      try { sessionStorage.setItem(SPEICHER.sitzung, JSON.stringify(s)); } catch (e) { /* ohne Sitzungsspeicher */ }
      anmelden(s, null);
    };
  }
  function anmelden(s, ansicht) {
    state.rolle = s.rolle; state.arbeitsplatz = s.arbeitsplatz || DIENSTSTELLEN[s.rolle].arbeitsplaetze[0]; state.kennung = s.kennung || "";
    state.ansicht = ansicht || DIENSTSTELLEN[s.rolle].ansichten[0];
    $("anmeldung").hidden = true;
    $("oberflaeche").hidden = false;
    if (location.hash.replace("#", "") !== state.ansicht) history.replaceState(null, "", location.pathname + location.search + "#" + state.ansicht);
    render();
  }
  function abmelden() {
    try { sessionStorage.removeItem(SPEICHER.sitzung); } catch (e) { /* */ }
    state.rolle = null;
    history.replaceState(null, "", location.pathname);
    zeigeAnmeldung();
  }
  function geheZu(v) { state.ansicht = v; state.suche = ""; history.replaceState(null, "", location.pathname + location.search + "#" + v); render(); window.scrollTo(0, 0); }


  /* ---------- Kartenstufen (Übertragung des deutschen Stands 19641a5, 24.12.2026) ----------
     Stufe 1 (Standard), Stufe 2. Umschalten nur auf der obersten Ebene. Übertragung über den bestehenden Abgleich (../kartenstufe.js), ohne Serveränderung. */
  var KST = window.FoodAlloKartenstufe || null;
  var ksMeldung = null;
  function kartenstufe() { try { return KST ? KST.aktuell() : 1; } catch (e) { return 1; } }
  function ksName(s) { return s === 2 ? "Food ration card – supply voucher" : "Food ration card – entitlement certificate"; }
  function ksZusatzName(basis) { return basis + " – " + ksEndung(); }
  function ksBand() {
    var b = $("ks-band"); if (!b || !KST) return;
    var s = kartenstufe();
    b.hidden = false;
    b.innerHTML = "<strong>" + "Card stage" + " " + s + ": " + esc(ksName(s)) + "</strong> · " + (s === 2 ? "The rationed product groups are issued against the supply voucher without payment, up to the allocated entitlement." : "The rationed product groups may be bought and paid for up to the maximum quantity.") + " Goods that are not rationed remain purchasable without restriction." +
      " Supplementary cards: " + esc(ksZusatzName("Drinking water ration card")) + ", " + esc(ksZusatzName("Supplementary fuel card")) + ".";
  }
  function ksBund() { var r = Z.rolle(state.rolle); return !!r && r.ebene === "bund"; }
  function renderKartenstufe(host) {
    if (!ksBund()) { host.innerHTML = seitenTitel("Card stage") + sperre("Only the national level can switch the card stage."); return; }
    var s = kartenstufe();
    var html = seitenTitel("Card stage", "National level · applies to the Customer App, the Retail App and all offices");
    html += "<div class='karte' id='ks-karte'><p>" + "Once the supply crisis has been established, one of two card stages applies:" + "</p>" +
      "<ol><li><strong>" + "Food ration card – entitlement certificate" + ":</strong> " + "Citizens may buy maximum quantities of certain product groups. The rationed goods are bought and paid for. Everything that is not rationed can be bought without restriction." + "</li>" +
      "<li><strong>" + "Food ration card – supply voucher" + ":</strong> " + "when rationing has to be so strict because the state no longer functions due to war or crisis, or hunger is used as a weapon. The rationed goods are issued without payment, voucher against goods, up to the allocated entitlement. Other goods that are not rationed can still be bought." + "</li></ol>" +
      "<p>" + "The supply crisis has been established. The starting point is stage 1." + "</p>" +
      "<p id='ks-aktuell'><strong>" + "Current card stage: " + " " + s + ". " + esc(ksName(s)) + "</strong></p>" +
      "<div class='ks-wahl'><button type='button' id='ks-1' class='" + (s === 1 ? "aktiv" : "") + "'" + (s === 1 ? " aria-pressed='true'" : " aria-pressed='false'") + ">" + "1. Entitlement certificate" + "</button>" +
      "<button type='button' id='ks-2' class='" + (s === 2 ? "aktiv" : "") + "'" + (s === 2 ? " aria-pressed='true'" : " aria-pressed='false'") + ">" + "2. Supply voucher" + "</button></div>" +
      "<div id='ks-meldung' role='status' aria-live='polite'>" + (ksMeldung ? "<p>" + esc(ksMeldung) + "</p>" : "") + "</div></div>";
    host.innerHTML = html;
    [1, 2].forEach(function (n) {
      var b = $("ks-" + n); if (!b) return;
      b.onclick = function () {
        if (kartenstufe() === n) { ksMeldung = "This card stage already applies."; render(); return; }
        if (!window.confirm("Switch the card stage to " + n + ". " + ksName(n) + "? The switch reaches the Customer App, the Retail App and all offices through the synchronisation.")) return;
        b.disabled = true;
        KST.setzen(n).then(function (r) {
          ksMeldung = "Switched to " + n + ". " + ksName(n) + ". " + (r.server === "gesendet" ? "Transmitted to the demo server." : (r.server === "aus" ? "Transmitted in the same browser; the demo server is not connected from here." : "Transmitted in the same browser; transmission to the demo server will be retried."));
          render();
        });
      };
    });
  }

  function render() {
    BEW = null; BESTAND_AKT = null;
    if (!state.rolle) return;
    kopf();
    ksBand();
    var host = $("inhalt"), v = state.ansicht;
    if (ds().ansichten.indexOf(v) === -1) host.innerHTML = seitenTitel(ANSICHT_TITEL[v] || "Area") + sperre("This area is not available at the workplace ‘" + state.arbeitsplatz + "’ of " + dsVoll() + ".");
    else if (v === "arbeitskorb") renderArbeitskorb(host);
    else if (v === "schalter") renderSchalter(host);
    else if (v === "haushalte") renderHaushalte(host);
    else if (v === "karten") renderKarten(host);
    else if (v === "register") renderRegister(host);
    else if (v === "uebersicht" || v === "lage") renderLage(host);
    else if (v === "stoerungen") renderStoerungen(host);
    else if (v === "ausgabestellen") renderAusgabestellen(host);
    else if (v === "bestaende") renderBestaende(host);
    else if (v === "kartenstufe") renderKartenstufe(host);
    else if (v === "demoreset") renderDemoReset(host);
    document.querySelectorAll("nav.reiter a[data-view]").forEach(function (a) {
      a.onclick = function (ev) { ev.preventDefault(); state.ablehnen = false; geheZu(a.getAttribute("data-view")); };
    });
    if (state.druck) document.documentElement.setAttribute("data-druckbereit", "1");
  }

  function params() {
    var q = {};
    location.search.replace(/^\?/, "").split("&").forEach(function (s) { if (!s) return; var p = s.split("="); q[decodeURIComponent(p[0])] = decodeURIComponent(p.slice(1).join("=") || ""); });
    return q;
  }
  function init() {
    var q = params();
    if (q.format === "a6" || q.format === "a4") state.format = q.format;
    if (q.druck === "1") state.druck = true;
    if (q.karte === "zusatz") state.kartenArt = "stoerung";
    if (q.person) state.person = q.person;
    if (q.filter) state.filter = q.filter;
    var hash = location.hash.replace("#", "") || q.ansicht || null;
    $("btn-abmelden").onclick = abmelden;
    if (ABG) { ABG.beobachte(abgAenderung); if (ABG.beobachteStatus) ABG.beobachteStatus(abgAnzeige); }
    if (VS) VS.beobachte(function () { if (state.rolle && state.ansicht === "stoerungen") render(); });
    if (KST) { KST.beobachten(function () { if (state.rolle && !state.druck) render(); }); KST.nachsenden(); window.addEventListener("online", function () { KST.nachsenden(); }); }
    window.addEventListener("beforeprint", function () { abgDruck = true; });
    window.addEventListener("afterprint", function () { abgDruck = false; abgNachholen(); });
    document.addEventListener("focusout", function () { setTimeout(abgNachholen, 0); });
    window.addEventListener("beforeprint", druckstandSetzen);
    window.addEventListener("hashchange", function () { var h = location.hash.replace("#", ""); if (state.rolle && h && h !== state.ansicht) { state.ansicht = h; render(); } });
    var s = null;
    if (q.rolle && DIENSTSTELLEN[q.rolle]) s = { rolle: q.rolle, arbeitsplatz: q.arbeitsplatz || "", kennung: q.kennung || "" };
    else { try { s = JSON.parse(sessionStorage.getItem(SPEICHER.sitzung) || "null"); } catch (e) { s = null; } }
    if (s && DIENSTSTELLEN[s.rolle]) anmelden(s, hash); else zeigeAnmeldung();
  }

  /* Testanker für den lokalen Chromium-Lauf */
  window.__FA_TEST = function () {
    var st = {};
    PERSONEN.forEach(function (p) { st[p.person_id] = aktuellerStatus(p.person_id).status; });
    return {
      rolle: state.rolle, ansicht: state.ansicht, angemeldet: !!state.rolle, darfFaelle: state.rolle ? darfFaelle() : false,
      namenImDom: (document.body.innerHTML.match(/Mueller|Meier|Schulze/g) || []).length,
      vorgaengeImDom: (document.body.innerHTML.match(/Case 2026\//g) || []).length,
      kleinzahlImDom: document.querySelectorAll(".kleinzahl").length,
      offeneEreignisse: offeneEreignisse().length, status: st, title: document.title
    };
  };
  window.__FA_EXPORT = function () { return jsonl(alleEreignisse()); };

  init();
})();
