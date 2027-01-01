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
    document.body.innerHTML = "<p style='padding:2em'>L’application n’a pas pu être chargée entièrement. Veuillez laisser tous les fichiers dans le dossier et rouvrir index.html.</p>";
    return;
  }

  var STELLE_MELDEBEHOERDE = "FA-AUTH-FROHBURG-MELDEBEHOERDE"; /* intern */
  var PERIODE_LAUFEND = D.meta.periode_aktuell;
  var SPEICHER = {
    sitzung: "foodallo.beta.fr.sitzung",
    entscheidungen: "foodallo.beta.fr.identitaet.v1",
    schalter: "foodallo.beta.fr.schaltererfassung.v1",
    druck: "foodallo.beta.fr.druckvermerk.v1"
  };

  /* ---------- Dienststellen und Arbeitsplätze ---------- */
  var DIENSTSTELLEN = {
    ROLE_STADT_FROHBURG: {
      name: "Ville-Exemple", amt: "Service de l’état civil et des résidents",
      arbeitsplaetze: ["Gestion du registre des résidents", "Délivrance des cartes de rationnement alimentaire"],
      ansichten: ["arbeitskorb", "schalter", "haushalte", "karten", "register", "ausgabestellen", "stoerungen", "demoreset"],
      gebiet: "Ville-Exemple"
    },
    ROLE_LRA_LK_LEIPZIG: {
      name: "Administration départementale, Département-Exemple", amt: "",
      arbeitsplaetze: ["Approvisionnement, vue d’ensemble des stocks et des distributions", "Gestion des catastrophes"],
      ansichten: ["uebersicht", "stoerungen", "ausgabestellen", "bestaende", "demoreset"],
      gebiet: "Département-Exemple"
    },
    ROLE_LDS: {
      name: "Direction régionale, Région-Exemple", amt: "",
      arbeitsplaetze: ["Approvisionnement, vue d’ensemble des stocks et des distributions", "Gestion des catastrophes"],
      ansichten: ["uebersicht", "stoerungen", "ausgabestellen", "bestaende", "demoreset"],
      gebiet: "Région-Exemple"
    },
    ROLE_SMI: {
      name: "Ministère régional de l’Intérieur, Région-Exemple", amt: "",
      arbeitsplaetze: ["Centre opérationnel", "Protection civile"],
      ansichten: ["uebersicht", "stoerungen", "ausgabestellen", "bestaende", "demoreset"],
      gebiet: "Région-Exemple"
    },
    ROLE_BMLEH: {
      name: "Ministère fédéral de l’alimentation et de l’agriculture", amt: "",
      arbeitsplaetze: ["Préparation alimentaire d’urgence", "Vue d’ensemble des stocks et des distributions"],
      ansichten: ["uebersicht", "stoerungen", "ausgabestellen", "bestaende", "kartenstufe", "demoreset"],
      gebiet: "Territoire fédéral"
    },
    ROLE_BLE: {
      name: "Agence fédérale de l’alimentation et de l’agriculture", amt: "",
      arbeitsplaetze: ["Préparation alimentaire d’urgence", "Vue d’ensemble des stocks et des distributions"],
      ansichten: ["uebersicht", "stoerungen", "ausgabestellen", "bestaende", "kartenstufe", "demoreset"],
      gebiet: "Territoire fédéral"
    }
  };
  var REIHENFOLGE = ["ROLE_STADT_FROHBURG", "ROLE_LRA_LK_LEIPZIG", "ROLE_LDS", "ROLE_SMI", "ROLE_BMLEH", "ROLE_BLE"];
  var ANSICHT_TITEL = {
    arbeitskorb: "Liste de contrôle d’identité", schalter: "Enregistrement au guichet", haushalte: "Foyers", karten: "Cartes de rationnement",
    register: "Registre de la population", ausgabestellen: "Points de distribution", uebersicht: "Vue d’ensemble des stocks et des distributions", stoerungen: "Perturbations de l’approvisionnement",
    bestaende: "Stocks", kartenstufe: "Niveau de carte", demoreset: "Réinitialiser les données de démonstration sur le serveur"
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
    return Number(n).toLocaleString("fr-FR", { maximumFractionDigits: nk || 0, minimumFractionDigits: nk || 0 });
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
  function vorgangsnummer(personId) { return "Dossier 2026/" + nummer(personId); }
  function haushaltNr(hhId) { return String(parseInt(nummer(hhId), 10) || ""); }

  function artikel(id) {
    for (var i = 0; i < D.artikel.length; i++) if (D.artikel[i].artikel_id === id) return D.artikel[i];
    return { artikel_id: id, bezeichnung_de: id, einheit: "" };
  }
  function periodeObj(id) {
    for (var i = 0; i < D.perioden.length; i++) if (D.perioden[i].periode_id === id) return D.perioden[i];
    return D.perioden[D.perioden.length - 1];
  }
  function periodeText(p) { return datum(p.beginn) + " – " + datum(p.ende) + (p.status === "offen" ? " (semaine en cours)" : ""); }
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
    if (!st) return "point de distribution inconnu";
    return String(st.anzeige_eindeutig || st.anzeigename || st.name || "").replace(/\bOSM\b/g, "OpenStreetMap");
  }
  function istKern(st) { return st && (st.rolle === "kern" || st.rolle === "kern_insulin"); }
  var TYP_DE = {
    supermarket: "Supermarché", convenience: "Épicerie", pharmacy: "Pharmacie", bakery: "Boulangerie",
    butcher: "Boucherie", farm: "Magasin de ferme", beverages: "Magasin de boissons", chemist: "Droguerie", kiosk: "Kiosque",
    wholesale: "Commerce de gros", sonstige: "Autre", fuel: "Station-service"
  };
  function typLabel(t) { return TYP_DE[t] || "Autre"; }
  function log() { return window.EREIGNISLOG || []; }

  /* ---------- Melderegister ---------- */
  function registerEintraege() { return PERSONEN; }
  function vollerName(e) { return e ? (e.vornamen + " " + e.familienname) : ""; }
  function anschrift(e) {
    if (!e) return "";
    /* wie formatiereOrt im Kern: „Straße Nr, 12345 Ville-Exemple“ bzw. „Straße Nr, 12345 Ville-Exemple (Village-Exemple)“ */
    return ((e.strasse || "") + " " + (e.hausnummer || "")).trim() + ", " + ((e.plz || "") + " " + (e.ort || "") + ((e.ortsteil && e.ortsteil !== e.ort) ? " (" + e.ortsteil + ")" : "")).trim();
  }
  function personName(pid) { var e = PERS[pid]; return e ? vollerName(e) : "personne inconnue"; }
  function ergaenztTag(e) { return e && e.ergaenzt ? " <span class='ergaenzt' title='Information ajoutée, ne provient pas de la liste des résidents'>ajouté</span>" : ""; }
  function haushaltName(hh) { var v = PERS[hh.vorstand || hh.person_ids[0]]; return "Foyer " + (v ? v.familienname : ""); }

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
  var PRUEFWEG_DE = { schalter: "Vérification registre (sans eID)", online_ausweis: "France Identité (eID)", schalter_erfassung: "Enregistrement au guichet" };
  /* Anzeige des Prüfwegs passend zur neuen Registrierung: eID aus dem Antrag (eid_vorhanden) hat Vorrang; interne Schlüssel bleiben unverändert. */
  function pruefwegCode(pid) { var a = antrag(pid); if (a && a.person && a.person.eid_vorhanden === true) return "online_ausweis"; return pruefweg(pid); }
  function pruefwegText(pid) { return PRUEFWEG_DE[pruefwegCode(pid)] || "—"; }
  /* Fiktive Demo-Mailadressen der Haushaltsvorstände (nur Anzeige, wenn der Antrag keine Mailadresse mitbringt). */
  var DEMO_MAIL = { "FA-P-14729140-000011": "martin.mueller@exemple.fr", "FA-P-14729140-000014": "marvin.meier@exemple.fr", "FA-P-14729140-000018": "tom.schulze@exemple.fr" };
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
    if (k !== "papier") return "Application FoodAllo";
    return "Carte de rationnement imprimée" + (z === "post" ? " (Envoi postal)" : z === "abholung" ? " (Retrait en mairie)" : "");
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
    if (a) v.push({ zeit: a.zeit, art: "eingang", text: a.weg === "app" ? "Demande reçue via l’application FoodAllo" : "Enregistré au guichet" + (a.lokal ? (a.exportiert_am ? " · transmis le " + datumZeit(a.exportiert_am) : " · pas encore transmis") : " · pièce d’identité présentée") });
    log().forEach(function (ev) {
      if (ev.typ === "IDENTITY_VERIFIED" && ev.payload && ev.payload.person_id === pid) {
        var s = ev.payload.verifikation.status;
        v.push({ zeit: ev.zeit_ereignis, art: "status", status: s, text: s === "offen" ? "Vérification ouverte" : (s === "bestaetigt" ? "Identité confirmée" + (pruefweg(pid) === "online_ausweis" ? " (identité en ligne)" : (pruefweg(pid) === "schalter_erfassung" ? " (enregistrement au guichet)" : "")) : "Demande refusée"), quelle: "gemeinsam" });
      }
    });
    var w = PERS[pid] && PRUEFWEG[PERS[pid].haushalt_id];
    if (w && w.weg === "online_ausweis" && !logIdentitaet(pid)) v.push({ zeit: w.pruef_zeit, art: "status", status: "bestaetigt", text: "Identité confirmée via l’identité en ligne · transfert vers les données partagées en attente", quelle: "online" });
    entscheidungenLokal().forEach(function (e) {
      if (e.person_id !== pid) return;
      v.push({ zeit: e.zeit, art: "status", status: e.status, text: (e.status === "bestaetigt" ? "Identité confirmée" : "Demande refusée") + (e.begruendung ? " – " + e.begruendung : "") + (e.kennung ? " (" + e.kennung + ")" : "") + (e.exportiert_am ? " · transmis le " + datumZeit(e.exportiert_am) : " · pas encore transmis"), quelle: "lokal" });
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
  var STATUS_DE = { offen: "ouvert", bestaetigt: "confirmé", abgelehnt: "refusé", ausstehend: "demande en attente" };
  function statusPill(s) { return "<span class='status " + (s === "ausstehend" ? "grau" : esc(s)) + "'>" + esc(STATUS_DE[s] || s) + "</span>"; }

  var ALTER_DE = { adult: "Adulte (18 à 64 ans)", elderly: "Personne âgée (65 ans et plus)", child: "Enfant (moins de 18 ans)", infant: "Nourrisson (moins de 3 ans)" };
  var KANAL_DE = { app: "Application FoodAllo", papier: "Carte de rationnement (papier)", schalter: "Passage au guichet" };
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
  var PLZ_FROHBURG = ["12345"]; /* code postal fictif de Ville-Exemple */
  function abgleich(e) {
    var z = [], a = antrag(e.person_id);
    z.push({ pruef: "Demande", erg: a ? "ok" : "offen", text: a ? (a.weg === "app" ? "via l’application FoodAllo, " : "au guichet, ") + datumZeit(a.zeit) : "pas encore reçue" });
    var wohnort = /ville-exemple/i.test(e.ort || "") || PLZ_FROHBURG.indexOf(e.plz) !== -1;
    z.push({ pruef: "Domicile à Ville-Exemple", erg: wohnort ? "ok" : "nein", text: wohnort ? "concorde" + (e.ortsteil ? " (localité " + e.ortsteil + ")" : "") : "diffère : " + (e.ort || "—") });
    var hw = e.wohnungsstatus !== "Résidence secondaire";
    z.push({ pruef: "Résidence principale", erg: hw ? "ok" : "nein", text: hw ? "oui" : "résidence secondaire uniquement" });
    if (a) {
      var alter = alterAm(e.geburtsdatum, W.datum("2026-11-17")), pa = passtAlter(a.altersgruppe, alter);
      z.push({ pruef: "Âge indiqué dans la demande", erg: pa == null ? "offen" : (pa ? "ok" : "nein"), text: pa == null ? "non vérifiable" : (alter + " ans selon le registre, " + (pa ? "concorde avec" : "ne concorde pas avec") + " l’indication « " + (ALTER_DE[a.altersgruppe] || "") + " »") });
    }
    if (e.rolle_im_haushalt === "Chef de foyer") {
      if (a && a.weg === "schalter") z.push({ pruef: "Pièce d’identité", erg: a.ausweis ? "ok" : "offen", text: a.ausweis ? "présentée et vérifiée au guichet (n° " + (e.ausweisnummer || "—") + ")" : "non présentée" });
      else if (pruefweg(e.person_id) === "schalter") {
        var angabe = String((a && a.person && a.person.personalausweisnummer) || e.ausweisnummer || "").trim();
        if (!e.ausweisnummer) z.push({ pruef: "CNI / passeport", erg: "offen", text: "aucun numéro au registre" + (angabe ? ", indiqué dans la demande : n° " + angabe : "") });
        else if (!angabe) z.push({ pruef: "CNI / passeport", erg: "offen", text: "aucun numéro de pièce indiqué dans la demande" });
        else if (angabe.toUpperCase() === String(e.ausweisnummer).toUpperCase()) z.push({ pruef: "CNI / passeport", erg: "ok", text: "N° " + angabe + " conforme au registre" + (e.online_ausweis ? ", France Identité activée" : "") });
        else z.push({ pruef: "CNI / passeport", erg: "nein", text: "N° indiqué " + angabe + " différent du registre (n° " + e.ausweisnummer + ")" });
      }
      else z.push({ pruef: "Pièce d’identité", erg: e.ausweisnummer ? "ok" : "offen", text: (e.ausweisnummer ? "N° " + e.ausweisnummer + " dans le registre" : "aucun numéro dans le registre") + (e.online_ausweis ? ", identité en ligne activée" : "") });
    } else {
      z.push({ pruef: "Appartenance au foyer", erg: "ok", text: (e.rolle_im_haushalt || "Membre du foyer") + (e.ergaenzt ? " (information ajoutée)" : "") });
    }
    return z;
  }
  function adresseAntrag(x) {
    if (!x) return "";
    var str = ((x.strasse || "") + " " + (x.hausnummer || "")).trim();
    var ort = ((x.plz || "") + " " + (x.wohnort || "")).trim();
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
            verifikation: verifikation("offen", zeit), anzeigename_demo: "Personne " + nummer(pid), zustaendige_kommune: "Mairie de Ville-Exemple" };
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
  var PDF_T = {"titel":"Liste de transmission – Service de l’état civil et des résidents, Ville-Exemple","erstellt":"Créé le","spalten":["Date et heure","Opération","Personne","Ménage","Résultat et motif","Identifiant"],"pruef":"Décision de vérification","schalter":"Enregistré au guichet","person":"Personne","ok":"Identité confirmée","nein":"Demande refusée","offen":"Vérification créée","ausweis":"pièce d’identité présentée","nachweis":"Justificatif","seite":"Page {n} sur {m}","fuss":"FoodAllo version Desktop · démonstration avec des données fictives","summe1":"1 entrée","summeN":" entrées","schluss":"Dans cette version bêta, la liste n’est lue par aucun autre service.","datei":"service-residents-ville-exemple-","uhr":"","sep":", "};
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
    return "<div class='meldung warn no-print'><strong>" + n + " entrée" + (n === 1 ? "" : "s") + " pas encore transmise" + (n === 1 ? "" : "s") + ".</strong> " +
      "<button type='button' id='btn-export' class='primaer'>Créer la liste de transmission en PDF</button></div>";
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
    if (r.unterdruecken) return "<span class='kleinzahl' title='Les valeurs inférieures à " + Z.KLEINZAHL_STANDARD + " ne sont pas affichées'>moins de " + Z.KLEINZAHL_STANDARD + "</span>";
    return fmtZahl(n, 0);
  }

  /* ---------- Kennzahlen Ville-Exemple ---------- */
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
    return "Commune";
  }
  var STOERUNG_DE = { trinkwasser: "Approvisionnement en eau potable" };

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
  /* Zusatzkarte Kraft- und Brennstoffe (Familie Becker): 50 Liter Benzin ODER Diesel je Woche, gemeinsam, nur bei Total-Tankstelle Ville-Exemple.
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
  var KARTENART_DE = { regulaer: "Carte de rationnement alimentaire", stoerung: "Carte d’eau potable", kraftstoff: "Carte complémentaire carburant" };
  /* Zusatzkarten und reguläre Karte folgen derselben Kartenstufe (Übertragung des deutschen Stands 19641a5) */
  function ksEndung() { return kartenstufe() === 2 ? "bon d’approvisionnement" : "certificat d’autorisation"; }
  function kartenartName(art) { var b = KARTENART_DE[art] || ""; return b && KST ? b + " – " + ksEndung() : b; }
  /* ---------- Abgleich Retail App (assets/abgleich.js): nur zur Laufzeit, nur auf diesem Gerät ---------- */
  var ABG = window.FOODALLO_ABGLEICH || null, ABG_HINWEIS = "Démo : synchronisation sur cet appareil uniquement";
  function abgHinweis() { /* Demo-Server erreichbar: gemeinsamer Abgleich; sonst Rückfall im selben Browser */
    ABG_HINWEIS = ABG && ABG.server && ABG.server().verbunden ? "Démo : synchronisation partagée via le serveur de démonstration" : "Démo : synchronisation sur cet appareil uniquement";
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
  function abgUhr(ms) { try { return new Date(ms).toLocaleTimeString("fr-FR", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }); } catch (e) { return ""; } }
  function abgAnzeige(st) { /* Kopfzeile: nur diesen Text ändern, nie die Ansicht */
    var el = $("kopf-abgleich"); if (!el) return;
    var z = st.zustand, s = ABG && ABG.server ? ABG.server() : {}, t = st.zuletzt ? " · dernière " + abgUhr(st.zuletzt) : "", text, klasse;
    if (z === "verbunden") { text = "Synchro : connectée" + t; klasse = "ok"; }
    else if (z === "offline") { text = "Synchro : hors ligne, ce navigateur uniquement" + t; klasse = "offline"; }
    else if (z === "fehler") { text = "Synchro : erreur (" + (s.fehler || "réponse inutilisable") + "), nouvel essai" + t; klasse = "fehler"; }
    else if (z === "start") { text = "Synchro : connexion …"; klasse = "offline"; }
    else { text = "Synchro : ce navigateur uniquement"; klasse = "offline"; }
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
      return "<div class='abholung'>retiré le " + esc(datumZeit(g.zeit)) + " chez " + esc(stelleName(stelleById(g.st))) + ": " +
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
      letzte: letzte ? datumZeit(letzte.zeit) + " chez " + stelleName(stelleById(letzte.ausgabestelle_id)) : "",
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
    $("kopf-nutzer").innerHTML = "Poste de travail : <strong>" + esc(state.arbeitsplatz) + "</strong>" + (state.kennung ? " · " + esc(state.kennung) : "");
    $("kopf-stand").textContent = "État au " + datumZeit(jetztBerlin());
    $("nav-liste").innerHTML = ds().ansichten.map(function (v) {
      var zahl = "";
      if (v === "arbeitskorb" && darfFaelle()) {
        var n = PERSONEN.filter(function (p) { return aktuellerStatus(p.person_id).status === "offen"; }).length;
        zahl = n ? "<span class='zahl'>" + n + "</span>" : "";
      }
      return "<li><a href='#" + v + "' data-view='" + v + "' class='" + (v === state.ansicht ? "aktiv" : "") + "'>" + esc(ANSICHT_TITEL[v]) + zahl + "</a></li>";
    }).join("");
    var zusatz = "";
    if (["ausgabestellen", "bestaende", "uebersicht"].indexOf(state.ansicht) !== -1) zusatz = "Stocks : données de scénario · points de distribution : noms et adresses fictifs · aucun partenariat avec une entreprise";
    else if (darfFaelle()) zusatz = "Registre de la population : liste des résidents du " + datum(REG.importiert_am) + " · les informations ajoutées sont signalées";
    $("fuss-zusatz").textContent = zusatz;
    document.title = (ANSICHT_TITEL[state.ansicht] || "Domaine") + " · " + ds().name + " · FoodAllo (Beta)";
  }
  function seitenTitel(titel, zusatz) {
    return "<h1>" + esc(titel) + "</h1>" + (zusatz ? "<p class='klein' style='margin-top:-8px'>" + zusatz + "</p>" : "");
  }
  function sperre(text) { return "<div class='sperre'><h2>Pas d’accès</h2><p>" + esc(text) + "</p></div>"; }
  var NUR_MB = "Ce domaine est réservé au service des résidents de Ville-Exemple.";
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

    var html = seitenTitel(ANSICHT_TITEL.arbeitskorb, "Ville-Exemple, service des résidents · demandes vérifiées avec le registre de la population");
    html += exportMeldung();
    html += "<div class='korb'><div class='karte'><div class='werkzeug filter'>" +
      [["offen", "Ouverts"], ["ausstehend", "Demande en attente"], ["erledigt", "Traités"], ["alle", "Tous"]].map(function (f) {
        return "<a href='#' data-filter='" + f[0] + "' class='" + (state.filter === f[0] ? "aktiv" : "") + "'>" + f[1] + " (" + gruppen[f[0]].length + ")</a>";
      }).join("") + "</div><div class='werkzeug'><input id='korb-suche' type='search' placeholder='Nom ou numéro de dossier' value='" + esc(state.suche) + "' style='flex:1'></div>";
    html += "<table id='korb-tabelle'><thead><tr><th>Dossier</th><th>Nom</th><th>Reçu le</th><th>Voie de vérification</th><th>Statut</th></tr></thead><tbody>";
    if (!liste.length) html += "<tr><td colspan='5'>Aucun dossier dans cette sélection.</td></tr>";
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
    if (pruefwegCode(pid) === "online_ausweis") return "Vérification France Identité (eID) et contrôle du registre réussis (activation directe)";
    if (zustellungVon(pid) === "abholung" || pruefweg(pid) === "schalter_erfassung") return "CNI / passeport présenté au guichet et vérifié par rapport au registre";
    if (e && e.rolle_im_haushalt && e.rolle_im_haushalt !== "Chef de foyer") return "Données vérifiées par rapport au registre (date de naissance et adresse conformes)";
    return "Données vérifiées par rapport au registre (numéro de pièce et adresse conformes)";
  }
  function versandHinweis(pid) {
    if (pruefwegCode(pid) === "online_ausweis") return "Après confirmation, l’accès numérique est activé directement.";
    if (zustellungVon(pid) === "abholung") return "Après confirmation, la carte de rationnement/le code PIN et le code de sécurité sont remis lors du retrait sur présentation d’une pièce d’identité.";
    return "Après confirmation, la carte de rationnement/le code PIN et le code de sécurité sont envoyés séparément (deux courriers) ou remis au guichet contre pièce d’identité.";
  }
  function renderVorgang(pid) {
    if (!pid) return "<p class='klein'>Aucun dossier sélectionné.</p>";
    var e = PERS[pid], hh = HH[e.haushalt_id], st = aktuellerStatus(pid), a = antrag(pid);
    var h = "<h2>" + esc(vorgangsnummer(pid)) + " · " + esc(vollerName(e)) + " " + statusPill(st.status) + "</h2>";
    h += "<div class='spalten'><div><h3>Registre de la population</h3><dl class='daten'>" +
      "<dt>Nom</dt><dd>" + esc(e.familienname) + "</dd><dt>Prénoms</dt><dd>" + esc(e.vornamen) + ergaenztTag(e) + "</dd>" +
      "<dt>Date de naissance</dt><dd>" + datum(e.geburtsdatum) + "</dd><dt>Adresse</dt><dd>" + esc(anschrift(e)) + "</dd>" +
      "<dt>Statut de résidence</dt><dd>" + esc(e.wohnungsstatus || "Résidence principale") + "</dd>" +
      (e.ausweisnummer ? "<dt>Pièce d’identité</dt><dd>N° " + esc(e.ausweisnummer) + (e.online_ausweis ? " · identité en ligne activée" : "") + "</dd>" : "") +
      "<dt>Numéro au registre</dt><dd>" + esc(e.register_nr) + "</dd></dl></div>" +
      "<div><h3>Demande</h3><dl class='daten'>" +
      "<dt>Reçue le</dt><dd>" + (a ? datumZeit(a.zeit) + (a.weg === "app" ? " via l’application FoodAllo" : " au guichet") : "pas encore reçue") + "</dd>" +
      "<dt>Foyer</dt><dd>" + esc(haushaltName(hh)) + ", " + hh.groesse + (hh.groesse === 1 ? " personne" : " personnes") + "</dd>" +
      "<dt>Position dans le foyer</dt><dd>" + esc(e.rolle_im_haushalt || "—") + "</dd>" +
      "<dt>Commune / Mairie compétente</dt><dd>" + esc((a && a.person && a.person.zustaendige_kommune) || "Mairie de Ville-Exemple") + "</dd>" +
      (a && mailVon(pid) ? "<dt>Adresse e-mail</dt><dd>" + esc(mailVon(pid)) + "</dd>" : "") +
      "<dt>Voie de vérification</dt><dd>" + esc(pruefwegText(pid)) + "</dd>" +
      "<dt>Utilisation / remise</dt><dd>" + esc(nutzungText(pid, hh)) + "</dd>" +
      (a && a.person && (a.person.vorname || a.person.nachname) ? "<dt>Nom du demandeur</dt><dd>" + esc(((a.person.vorname || "") + " " + (a.person.nachname || "")).trim()) + "</dd>" : "") +
      (a && a.person && a.person.geburtsdatum ? "<dt>Date de naissance (demande)</dt><dd>" + datum(a.person.geburtsdatum) + "</dd>" : "") +
      (a && a.person && (a.person.plz || a.person.wohnort || a.person.strasse) ? "<dt>Adresse (demande)</dt><dd>" + esc(adresseAntrag(a.person)) + "</dd>" : "") +
      (a && a.person && a.person.personalausweisnummer ? "<dt>Numéro de CNI / passeport (demande)</dt><dd>" + esc(a.person.personalausweisnummer) + "</dd>" : "") +
      (a && a.person && typeof a.person.eid_vorhanden === "boolean" ? "<dt>France Identité (eID)</dt><dd>" + (a.person.eid_vorhanden ? "disponible" : "non disponible") + "</dd>" : "") +
      "</dl></div></div>" +
      (a && a.angehoerige && a.angehoerige.length ? "<h3>Membres du foyer / enfants inscrits</h3><table><thead><tr><th>Nom</th><th>Prénom</th><th>Date de naissance</th><th>N° de CNI / passeport</th><th>Adresse</th><th>Tranche d’âge</th></tr></thead><tbody>" + a.angehoerige.map(function (m) {
        return "<tr><td>" + esc(m.nachname || "—") + "</td><td>" + esc(m.vorname || "—") + "</td><td>" + (m.geburtsdatum ? datum(m.geburtsdatum) : "—") + "</td><td>" + esc(m.ausweisnummer || "—") + "</td><td>" + esc(adresseAntrag(m) || "—") + "</td><td>" + esc(ALTER_DE[m.altersgruppe] || m.altersgruppe || "—") + "</td></tr>";
      }).join("") + "</tbody></table>" : "");
    h += "<h3>Vérifications</h3><table><tbody>" + abgleich(e).map(function (z) {
      return "<tr><td style='width:28px'>" + ergZeichen(z.erg) + "</td><td>" + esc(z.pruef) + "</td><td>" + esc(z.text) + "</td></tr>";
    }).join("") + "</tbody></table>";
    if (hh.person_ids.length > 1) {
      h += "<h3>Autres personnes du foyer</h3><table><tbody>" + hh.person_ids.filter(function (x) { return x !== pid; }).map(function (x) {
        return "<tr class='wahl' data-person='" + esc(x) + "'><td>" + esc(vorgangsnummer(x)) + "</td><td>" + esc(personName(x)) + ergaenztTag(PERS[x]) + "</td><td>" + esc(PERS[x].rolle_im_haushalt || "") + "</td><td>" + statusPill(aktuellerStatus(x).status) + "</td></tr>";
      }).join("") + "</tbody></table>";
    }
    h += "<div class='entscheidung'>";
    if (st.status === "ausstehend") {
      h += hh.kanal === "papier"
        ? "<p>La demande n’a pas encore été enregistrée. <a href='#schalter' id='zur-erfassung'>Enregistrer la personne au guichet</a></p>"
        : "<p>La demande de l’application FoodAllo n’est pas encore arrivée. La vérification sera possible dès sa réception.</p>";
    } else if (st.status === "offen") {
      h += "<h3>Décision</h3>";
      if (pruefweg(pid) === "schalter") h += "<p><label><input type='checkbox' id='nachweis-vorgelegt'> " + esc(nachweisText(pid, e)) + "</label></p><p class='klein' id='bestaetigen-fehler'></p>";
      h += "<div class='knoepfe'><button type='button' class='ok' id='btn-bestaetigen'>Confirmer l’identité</button>" +
        "<button type='button' class='krit' id='btn-ablehnen'>Refuser …</button></div>" +
        "<p class='klein versand-hinweis'>" + esc(versandHinweis(pid)) + "</p>";
      if (state.ablehnen) {
        h += "<div class='ablehnung'><label for='grund'>Motif du refus</label><select id='grund'><option value=''>Veuillez choisir</option>" +
          ["Aucune inscription au registre de la population", "Données différentes du registre de la population", "Pas de résidence principale à Ville-Exemple", "Identité non prouvée", "Demande en double", "Autre motif"].map(function (g) { return "<option>" + esc(g) + "</option>"; }).join("") +
          "</select><label for='bemerkung'>Justification</label><textarea id='bemerkung' placeholder='Justification pour le dossier'></textarea>" +
          "<div class='knoepfe'><button type='button' class='krit' id='btn-ablehnen-ok'>Enregistrer le refus</button><button type='button' id='btn-ablehnen-abbr'>Annuler</button></div><p class='klein' id='ablehnen-fehler'></p></div>";
      }
    } else {
      h += st.quelle === "online" ? "<p>Confirmé le " + datumZeit(st.zeit) + " via l’identité en ligne " + statusPill(st.status) + "</p><p class='klein'>La confirmation est transférée vers les données partagées ; aucune décision au poste de travail n’est nécessaire.</p>" : "<p>Décidé le " + datumZeit(st.zeit) + ": " + statusPill(st.status) + "</p>";
      if (entscheidungenLokal().some(function (x) { return x.person_id === pid && !x.exportiert_am; })) h += "<div class='knoepfe'><button type='button' id='btn-zurueck'>Annuler la décision</button></div>";
    }
    h += "</div><h3>Historique</h3><ul class='verlauf'>" + (statusVerlauf(pid).map(function (v) { return "<li>" + datumZeit(v.zeit) + " · " + esc(v.text) + "</li>"; }).join("") || "<li>Aucune entrée pour l’instant.</li>") + "</ul>";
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
      if (n && !n.checked) { $("bestaetigen-fehler").textContent = (pruefwegCode(pid) === "online_ausweis" ? "Veuillez confirmer la vérification France Identité (eID) et le contrôle du registre." : (zustellungVon(pid) === "abholung" || pruefweg(pid) === "schalter_erfassung") ? "Veuillez confirmer que la pièce d’identité a été présentée au guichet et vérifiée par rapport au registre." : "Veuillez confirmer la vérification des données par rapport au registre."); return; }
      entscheide(pid, "bestaetigt", "", n ? nachweisText(pid, PERS[pid]) : ""); state.ablehnen = false; render();
    };
    if ($("btn-ablehnen")) $("btn-ablehnen").onclick = function () { state.ablehnen = true; render(); };
    if ($("btn-ablehnen-abbr")) $("btn-ablehnen-abbr").onclick = function () { state.ablehnen = false; render(); };
    if ($("btn-ablehnen-ok")) $("btn-ablehnen-ok").onclick = function () {
      var g = $("grund").value, b = $("bemerkung").value.trim();
      if (!g) { $("ablehnen-fehler").textContent = "Veuillez choisir un motif de refus."; return; }
      if (!b) { $("ablehnen-fehler").textContent = "Veuillez saisir une justification."; return; }
      entscheide(pid, "abgelehnt", g + ": " + b); state.ablehnen = false; render();
    };
    if ($("btn-zurueck")) $("btn-zurueck").onclick = function () { zuruecknehmen(pid); render(); };
  }

  /* ---------- Erfassung am Schalter ---------- */
  function renderSchalter(host) {
    if (!darfFaelle()) { host.innerHTML = seitenTitel(ANSICHT_TITEL.schalter) + sperre(NUR_MB); return; }
    var papier = HAUSHALTE.filter(function (h) { return h.kanal === "papier" && !h.demo; });
    if (!state.haushalt || !HH[state.haushalt] || HH[state.haushalt].kanal !== "papier" || HH[state.haushalt].demo) state.haushalt = papier.length ? papier[0].haushalt_id : null;
    var html = seitenTitel("Enregistrer une personne au guichet", "Ville-Exemple, service des résidents · demande pour les personnes sans smartphone, approvisionnement via la carte de rationnement (papier)");
    html += exportMeldung();
    html += "<div class='korb'><div class='karte'><h2>Foyers sans smartphone</h2><table id='schalter-tabelle'><thead><tr><th>Foyer</th><th>Adresse</th><th>Statut</th></tr></thead><tbody>";
    if (!papier.length) html += "<tr><td colspan='3'>Aucun foyer.</td></tr>";
    papier.forEach(function (h) {
      var erfasst = h.person_ids.some(function (pid) { return antrag(pid); });
      html += "<tr class='wahl" + (h.haushalt_id === state.haushalt ? " aktiv" : "") + "' data-haushalt='" + esc(h.haushalt_id) + "'><td>" + esc(haushaltName(h)) + "<br><span class='klein'>" + h.groesse + (h.groesse === 1 ? " personne" : " personnes") + "</span></td><td>" + esc(anschrift(PERS[h.vorstand])) + "</td><td>" + (erfasst ? "<span class='status bestaetigt'>enregistré</span>" : "<span class='status offen'>non enregistré</span>") + "</td></tr>";
    });
    html += "</tbody></table></div><div class='karte' id='erfassung'>";
    var hh = state.haushalt ? HH[state.haushalt] : null;
    if (hh) {
      var v = PERS[hh.vorstand];
      var erfasst = hh.person_ids.filter(function (pid) { return antrag(pid); });
      html += "<h2>" + esc(haushaltName(hh)) + "</h2><p class='klein'>Chef de foyer selon le registre</p><dl class='daten'>" +
        "<dt>Prénom</dt><dd>" + esc(v.vornamen) + "</dd><dt>Nom</dt><dd>" + esc(v.familienname) + "</dd>" +
        "<dt>Date de naissance</dt><dd>" + datum(v.geburtsdatum) + "</dd><dt>Numéro, rue, code postal, commune</dt><dd>" + esc(anschrift(v)) + "</dd>" +
        "<dt>Numéro de CNI / passeport</dt><dd>" + (v.ausweisnummer ? "N° " + esc(v.ausweisnummer) : "—") + "</dd><dt>Commune / Mairie compétente</dt><dd>Mairie de Ville-Exemple</dd></dl>";
      if (erfasst.length < hh.person_ids.length) html += "<div class='erf-angaben'><label for='erf-mail'>Adresse e-mail (facultatif)</label><input id='erf-mail' type='email' autocomplete='off' placeholder='nom@exemple.fr'>" +
        "<fieldset class='erf-nutzung'><legend>Comment souhaitez-vous utiliser FoodAllo ?</legend>" +
        "<label><input type='radio' name='erf-kanal' value='app'> En application</label>" +
        "<label><input type='radio' name='erf-kanal' value='papier' checked> En carte de rationnement imprimée</label>" +
        "<div id='erf-zustellung' class='erf-zustellung'><label><input type='radio' name='erf-zust' value='abholung' checked> Retrait en mairie</label>" +
        "<label><input type='radio' name='erf-zust' value='post'> Envoi postal</label></div></fieldset></div>";
      html += "<h3>Personnes du foyer</h3><table><thead><tr><th></th><th>Nom</th><th>Date de naissance</th><th>Position</th><th>Statut</th></tr></thead><tbody>";
      hh.person_ids.forEach(function (pid) {
        var e = PERS[pid], ist = !!antrag(pid);
        html += "<tr><td><input type='checkbox' class='erf-person' value='" + esc(pid) + "'" + (ist ? " checked disabled" : " checked") + " aria-label='Enregistrer " + esc(vollerName(e)) + "'></td><td>" + esc(vollerName(e)) + ergaenztTag(e) + "</td><td>" + datum(e.geburtsdatum) + "</td><td>" + esc(e.rolle_im_haushalt || "") + "</td><td>" + statusPill(aktuellerStatus(pid).status) + "</td></tr>";
      });
      html += "</tbody></table>";
      if (erfasst.length < hh.person_ids.length) {
        html += "<div class='entscheidung'><label><input type='checkbox' id='erf-ausweis'> CNI / passeport présenté au guichet et vérifié par rapport au registre</label>" +
          "<div class='knoepfe'><button type='button' class='primaer' id='btn-erfassen'>Enregistrer l’inscription</button></div><p class='klein' id='erf-fehler'></p></div>";
      } else {
        html += "<div class='entscheidung'><p>Enregistré le " + datumZeit(antrag(hh.person_ids[0]).zeit) + ". La vérification d’identité se fait dans la <a href='#arbeitskorb' id='zum-korb'>liste de contrôle</a>.</p>";
        var lokal = schalterLokal().some(function (s) { return s.haushalt_id === hh.haushalt_id && !s.exportiert_am; });
        var entschieden = hh.person_ids.some(function (pid) { return ["bestaetigt", "abgelehnt"].indexOf(aktuellerStatus(pid).status) !== -1; });
        if (lokal && !entschieden) html += "<div class='knoepfe'><button type='button' id='btn-erf-zurueck'>Annuler l’inscription</button></div>";
        html += "</div>";
      }
    } else html += "<p class='klein'>Aucun foyer sélectionné.</p>";
    html += "</div></div>";
    host.innerHTML = html;
    exportBinden();
    host.querySelectorAll("tr[data-haushalt]").forEach(function (tr) { tr.onclick = function () { state.haushalt = tr.getAttribute("data-haushalt"); render(); }; });
    if ($("btn-erfassen")) $("btn-erfassen").onclick = function () {
      var pids = Array.prototype.filter.call(host.querySelectorAll(".erf-person"), function (c) { return c.checked && !c.disabled; }).map(function (c) { return c.value; });
      if (!$("erf-ausweis").checked) { $("erf-fehler").textContent = "Veuillez confirmer la vérification de la pièce d’identité par rapport au registre."; return; }
      if (!pids.length) { $("erf-fehler").textContent = "Veuillez sélectionner au moins une personne."; return; }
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
    if (e && e.art === "inaktiv") return "La synchronisation avec le serveur n’est pas active sur cet appareil (vue locale). Rien n’a été réinitialisé.";
    if (e && e.art === "offline") return "Le serveur de démonstration est injoignable (" + (e.meldung || "pas de connexion") + "). Rien n’a été réinitialisé. Veuillez vérifier la connexion et réessayer.";
    if (e && e.status === 429) return "Une réinitialisation n’est possible que toutes les 5 minutes. Veuillez réessayer dans " + (e.wartezeit ? e.wartezeit + " secondes" : "quelques minutes") + ". Rien n’a été réinitialisé.";
    return "Le serveur a refusé la réinitialisation (HTTP " + (e && e.status ? e.status : "?") + "). Rien n’a été réinitialisé.";
  }
  function resetZustand() {
    var sv = ABG && ABG.server ? ABG.server() : { aktiv: false };
    return !sv.aktiv ? "Synchronisation avec le serveur inactive sur cet appareil" : (sv.verbunden ? "connecté" + (sv.generation != null ? " · génération " + sv.generation : "") : "actuellement non connecté");
  }
  function renderDemoReset(host) {
    var aktiv = !!(ABG && ABG.server && ABG.server().aktiv), zustand = resetZustand();
    var html = seitenTitel(ANSICHT_TITEL.demoreset, "Uniquement pour les démonstrations · données fictives");
    html += "<div class='karte' id='demoreset'><p>Remet les données de démonstration du serveur de démonstration dans leur état initial. Ensuite, les cartes de rationnement de démonstration déjà utilisées " +
      "(aujourd’hui par exemple Meier et Becker) sont de nouveau ouvertes et peuvent être présentées une nouvelle fois.</p>" +
      "<ul class='reset-liste'><li>Seules les données de démonstration (données fictives, Ville-Exemple) du serveur de démonstration de cette version linguistique sont concernées. Aucune donnée réelle n’est touchée.</li>" +
      "<li>Avant la réinitialisation, le serveur crée automatiquement une sauvegarde (les 20 dernières sont conservées).</li>" +
      "<li>La Retail App et la Customer App détectent elles-mêmes la réinitialisation lors de la prochaine synchronisation et suppriment leurs enregistrements locaux. Cette version Desktop relit ensuite les données du serveur.</li>" +
      "<li>Il n’y a pas de réinitialisation automatique ; le serveur autorise au plus une réinitialisation toutes les 5 minutes.</li></ul>" +
      "<p><strong>Synchronisation avec le serveur :</strong> <span id='demoreset-zustand'>" + esc(zustand) + "</span></p>" +
      "<p><button type='button' class='primaer' id='demoreset-start'" + (aktiv ? "" : " disabled") + ">Réinitialiser les données de démonstration …</button></p>" +
      "<div id='demoreset-ergebnis' role='status' aria-live='polite'>" + (resetErgebnis ? "<div class='reset-meldung " + resetErgebnis.art + "'><strong>" + esc(resetErgebnis.text) + "</strong>" + (resetErgebnis.detail ? "<br><span class='klein'>" + esc(resetErgebnis.detail) + "</span>" : "") + "</div>" : "") + "</div></div>" +
      "<div class='reset-dialog-hintergrund' id='demoreset-dialog' role='dialog' aria-modal='true' aria-labelledby='demoreset-dialog-titel' hidden><div class='reset-dialog'>" +
      "<h2 id='demoreset-dialog-titel'>Vraiment réinitialiser les données de démonstration ?</h2>" +
      "<p>Tous les enregistrements et retraits de démonstration sur le serveur seront réinitialisés. Une sauvegarde est créée automatiquement. Cela concerne tous les appareils connectés à ce serveur de démonstration.</p>" +
      "<label class='reset-haken'><input type='checkbox' id='demoreset-haken'> Oui, je veux réinitialiser maintenant les données de démonstration sur le serveur.</label>" +
      "<p class='reset-knoepfe'><button type='button' id='demoreset-abbruch'>Annuler</button> <button type='button' class='primaer' id='demoreset-ok' disabled>Réinitialiser</button></p></div></div>";
    host.innerHTML = html;
    var dlg = $("demoreset-dialog"), haken = $("demoreset-haken"), ok = $("demoreset-ok"), start = $("demoreset-start");
    function zu() { dlg.hidden = true; haken.checked = false; ok.disabled = true; start.focus(); }
    start.onclick = function () { dlg.hidden = false; haken.checked = false; ok.disabled = true; haken.focus(); };
    haken.onchange = function () { ok.disabled = !haken.checked; };
    $("demoreset-abbruch").onclick = zu;
    dlg.onkeydown = function (ev) { if (ev.key === "Escape") zu(); };
    ok.onclick = function () {
      if (!haken.checked) return;
      ok.disabled = true; $("demoreset-abbruch").disabled = true; ok.textContent = "Réinitialisation …";
      ABG.zuruecksetzen().then(function (r) {
        resetErgebnis = { art: "ok", text: "Réinitialisé à " + abgUhr(r.zeit) + ", génération " + r.generation, detail: "Le serveur a créé une sauvegarde au préalable. La Retail App et la Customer App prennent en compte la réinitialisation lors de la prochaine synchronisation." };
      }, function (e) { resetErgebnis = { art: "fehler", text: resetFehlerText(e), detail: "" }; }).then(function () { if (state.ansicht === "demoreset") render(); });
    };
  }

  /* ---------- Haushalte ---------- */
  function renderHaushalte(host) {
    if (!darfFaelle()) { host.innerHTML = seitenTitel(ANSICHT_TITEL.haushalte) + sperre(NUR_MB); return; }
    var p = periodeObj(PERIODE_LAUFEND);
    var html = seitenTitel("Vue d’ensemble des foyers", "Ville-Exemple, service des résidents · période d’attribution " + periodeText(p));
    html += "<div class='werkzeug'><input id='hh-suche' type='search' placeholder='Nom ou adresse' value='" + esc(state.suche) + "' style='min-width:320px'><span class='klein'>" + HAUSHALTE.length + " foyers, " + PERSONEN.length + " personnes</span></div>";
    html += "<div class='karte'><table id='hh-tabelle'><thead><tr><th>Foyer</th><th>Adresse</th><th>Personnes</th><th>Canal d’approvisionnement</th><th>Attribution de la semaine en cours</th></tr></thead><tbody>";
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
      var zusatz = gsh.stoerung.map(function (g) { return "Eau potable supplémentaire : " + fmtZahl(wasserMenge(g)) + " litres" + (stoerungAktiv(g.stoerung_id) ? "" : " (expirée à la fin de la perturbation)"); });
      if (hh.kanal === "papier") zut = ks.length ? ks.map(function (k) { return esc(kartenartName(k.art)) + ": " + esc(kartenStatus(k)); }).join("<br>") + "<br><span class='klein'>" + ks[0].berechtigt.length + (ks[0].berechtigt.length === 1 ? " personne ayant droit" : " personnes ayant droit") + "</span>" : "<span class='klein'>pas encore de carte (aucune personne confirmée)</span>";
      else zut = hh.person_ids.some(function (pid) { return aktuellerStatus(pid).status === "bestaetigt"; }) ? "Bon dans l’application FoodAllo" + (zusatz.length ? "<br>" + zusatz.join("<br>") : "") + (ks.length ? "<br><span class='klein'>Carte de rationnement dans l’application, imprimable sur demande</span>" : "") : "<span class='klein'>pas encore d’attribution (aucune personne confirmée) · carte après la vérification</span>";
      html += "<tr><td>" + esc(haushaltName(hh)) + "<br><span class='klein'>" + hh.groesse + (hh.groesse === 1 ? " personne" : " personnes") + "</span></td><td>" + esc(anschrift(v)) + "</td><td>" + pers + "</td><td>" + esc(KANAL_DE[hh.kanal] || "") + "</td><td>" + zut + abholungenText(hh.haushalt_id) + "</td></tr>";
    });
    html += "</tbody></table><p class='klein'>" + (ABG && ABG.server && ABG.server().verbunden ? "Les retraits de la Retail App apparaissent ici en continu dès qu’ils sont enregistrés et transmis au serveur de démonstration. " : "Les retraits de la Retail App apparaissent ici s’ils ont été enregistrés dans le même navigateur. ") + ABG_HINWEIS + ".</p></div>";
    host.innerHTML = html;
    sucheBinden("hh-suche");
    personLinksBinden(host);
  }

  /* ---------- Lebensmittelkarten ---------- */
  function kartenStatus(k) {
    var v = lesen(SPEICHER.druck, {}), id = k.karte ? k.karte.papierkarte_id : k.papierkarte_id;
    if (v[id]) return "imprimée le " + datumZeit(v[id]);
    if (k.art === "stoerung" && k.aktiv === false) return "expirée à la fin de la perturbation";
    if (k.gutschein && k.gutschein.kanal === "app") return "carte dans l’application, imprimable sur demande";
    return k.entwurf ? "brouillon, à imprimer" : "à imprimer";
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
      titel: zusatz ? kartenartName("stoerung") : kraft ? kartenartName("kraftstoff") : (KST ? ksName(kartenstufe()) : ""), vermerk: "", /* wie Customer App (public-17): eigene Zusatzkarte mit eigenem Titel */ gueltigHinweis: zusatz ? "uniquement pendant la perturbation de l’approvisionnement" :kraft ? "50 litres d’essence ou de diesel par semaine (contingent commun)" : "",
      spalteMenge: (zusatz || kraft) && KST ? (kartenstufe() === 2 ? "Quantité attribuée" : "Quantité maximale") : null,
      format: state.format, karte: k.karte, gutschein: ab.gutschein, haushalt: hh, periode: periodeObj(PERIODE_LAUFEND), katalog: D.artikel,
      haushaltName: haushaltName(hh), personen: k.berechtigt.map(personName), anschrift: anschrift(PERS[hh.vorstand]),
      ausgabestellen: kraft ? ["Station-service Total Ville-Exemple"] : ausgabestellen().filter(istKern).map(stelleName), logo: "assets/logos/dark_logo_transparent_background.png"
    });
  }
  function druckstandSetzen() { document.querySelectorAll("[data-druckstand]").forEach(function (el) { el.textContent = "Imprimé le : " + datumZeit(jetztBerlin()); }); }
  function renderKarten(host) {
    if (!darfKarten()) { host.innerHTML = seitenTitel(ANSICHT_TITEL.karten) + sperre("Les cartes de rationnement sont imprimées uniquement par le service des résidents de Ville-Exemple."); return; }
    var papier = HAUSHALTE.filter(function (h) { return h.kanal === "papier"; }).concat(HAUSHALTE.filter(function (h) { return h.kanal !== "papier"; }));
    var mitKarte = papier.filter(function (h) { return kartenHH(h).length; });
    if (!state.haushalt || !HH[state.haushalt]) state.haushalt = mitKarte.length ? mitKarte[0].haushalt_id : (papier.length ? papier[0].haushalt_id : null);
    var hh = state.haushalt ? HH[state.haushalt] : null, ks = hh ? kartenHH(hh) : [];
    var k = ks.filter(function (x) { return x.art === (state.kartenArt || "regulaer"); })[0] || ks[0] || null;
    seitenformat();
    if (state.druck && k) { host.innerHTML = "<div class='druckbereich'>" + karteHtml(hh, k) + "</div>"; return; }
    var html = seitenTitel("Imprimer les cartes de rationnement", "Ville-Exemple, service des résidents · période d’attribution " + periodeText(periodeObj(PERIODE_LAUFEND)));
    html += "<div class='korb'><div class='karte no-print'><table id='karten-tabelle'><thead><tr><th>Foyer</th><th>Carte</th><th>Statut</th></tr></thead><tbody>";
    if (!papier.length) html += "<tr><td colspan='3'>Aucun foyer.</td></tr>";
    papier.forEach(function (h) {
      var l = kartenHH(h);
      if (!l.length) html += "<tr class='wahl" + (h.haushalt_id === state.haushalt ? " aktiv" : "") + "' data-haushalt='" + esc(h.haushalt_id) + "' data-art='regulaer'><td>" + esc(haushaltName(h)) + "<br><span class='klein'>" + h.groesse + (h.groesse === 1 ? " personne" : " personnes") + "</span></td><td>—</td><td><span class='status grau'>carte après la vérification</span></td></tr>";
      l.forEach(function (kk) {
        var stt = kartenStatus(kk), aktiv = h.haushalt_id === state.haushalt && k && kk.art === k.art;
        html += "<tr class='wahl" + (aktiv ? " aktiv" : "") + "' data-haushalt='" + esc(h.haushalt_id) + "' data-art='" + kk.art + "'><td>" + esc(haushaltName(h)) + "<br><span class='klein'>" + esc(kk.berechtigt.map(personName).join(", ")) + "</span></td><td>" + esc(kartenartName(kk.art)) + "<br><span class='kartenart'>" + (kk.art === "stoerung" ? fmtZahl(wasserMenge(kk.gutschein)) + " litres d’eau potable" : kk.art === "kraftstoff" ? fmtZahl(KRAFTSTOFF.menge) + " litres d’essence ou de diesel, uniquement Station-service Total Ville-Exemple" : "attribution de la semaine en cours") + "</span></td><td><span class='status " + (/^(brouillon, )?à imprimer/.test(stt) ? "offen" : "grau") + "'>" + esc(stt) + "</span></td></tr>";
      });
    });
    html += "</tbody></table><p class='klein'>Une carte de rationnement par foyer pour la période d’attribution et, pendant une perturbation de l’approvisionnement, une carte d’eau potable distincte. Les foyers équipés de l’application FoodAllo ont la carte dans l’application et peuvent aussi la faire imprimer ici.</p></div><div>";
    if (k) {
      html += "<div class='werkzeug no-print'><label for='kformat'>Format</label><select id='kformat'><option value='a4'" + (state.format === "a4" ? " selected" : "") + ">A4</option><option value='a6'" + (state.format === "a6" ? " selected" : "") + ">A6</option></select>" +
        "<button type='button' class='primaer' id='btn-druck'>Imprimer</button></div><div class='druckbereich'>" + karteHtml(hh, k) + "</div>";
    } else if (hh) {
      html += "<div class='karte'><p>Carte après la vérification : aucune personne du " + esc(haushaltName(hh)) + " n’a encore été confirmée.</p>" +
        "<p>" + (hh.kanal === "papier" ? "<a href='#schalter' id='zur-erfassung'>Vers l’enregistrement au guichet</a> · " : "") + "<a href='#arbeitskorb' id='zum-korb'>Vers la liste de contrôle</a></p></div>";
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
    var html = seitenTitel("Registre de la population de Ville-Exemple", PERSONEN.length + " entrées dans " + HAUSHALTE.length + " foyers · liste des résidents du " + datum(REG.importiert_am));
    html += "<div class='werkzeug'><input id='reg-liste-suche' type='search' placeholder='Nom, date de naissance, adresse' value='" + esc(state.suche) + "' style='min-width:320px'></div>";
    html += "<div class='karte'><table id='register-tabelle'><thead><tr><th>Numéro au registre</th><th>Nom</th><th>Prénoms</th><th>Date de naissance</th><th>Adresse</th><th>Position dans le foyer</th><th>Pièce d’identité</th><th>Dossier</th></tr></thead><tbody>";
    var q = (state.suche || "").toLowerCase();
    PERSONEN.forEach(function (e) {
      if (q && (e.register_nr + " " + vollerName(e) + " " + datum(e.geburtsdatum) + " " + anschrift(e)).toLowerCase().indexOf(q) === -1) return;
      html += "<tr><td>" + esc(e.register_nr) + "</td><td>" + esc(e.familienname) + "</td><td>" + esc(e.vornamen) + ergaenztTag(e) + "</td><td>" + datum(e.geburtsdatum) + "</td><td>" + esc(anschrift(e)) + "</td><td>" + esc(e.rolle_im_haushalt || "") + "</td><td>" + (e.ausweisnummer ? "N° " + esc(e.ausweisnummer) + (e.online_ausweis ? "<br><span class='klein'>identité en ligne</span>" : "") : "—") + "</td><td>" +
        "<a href='#arbeitskorb' data-person='" + esc(e.person_id) + "'>" + esc(vorgangsnummer(e.person_id)) + "</a> " + statusPill(aktuellerStatus(e.person_id).status) + "</td></tr>";
    });
    html += "</tbody></table><p class='hinweis'>Les informations signalées « ajouté » ne proviennent pas de la liste des résidents.</p></div>";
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
    var bw = iw / series.length, svg = "<svg class='chart' viewBox='0 0 " + w + " " + h + "' role='img' aria-label='Distribution par jour'>";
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
  var ENG_T = { titel: "Pénuries aux points de distribution", kpi: "Points de distribution en pénurie", keine: "Aucune pénurie : tous les stocks signalés suffisent, par calcul, pour au moins 3 jours.",
    ware: "Marchandise", gesamt: "Points de distribution déclarant un stock", leer: "sans stock", krit: "Autonomie inférieure à 1,5 jour", gering: "Autonomie inférieure à 3 jours",
    nur: "Afficher uniquement les points de distribution en pénurie", anzahl: "points de distribution en pénurie", tage: "jours",
    hinweis: "Autonomie par point de distribution : stock divisé par une part égale de la distribution journalière moyenne du 10 au 17 novembre 2026 (approximation, données de scénario). Chaque point de distribution n’est compté par article qu’à son niveau le plus grave.",
    legende: "En surbrillance : sans stock ou autonomie inférieure à 1,5 jour (rouge), autonomie inférieure à 3 jours (jaune), quantité suffisante (vert). Carburant : besoin journalier indicatif de 800 litres par type." };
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
    var html = seitenTitel("Vue d’ensemble des stocks et des distributions " + d.gebiet, esc(d.name) + " · état au " + datumZeit(jetztBerlin()));
    if (aktiv.length) {
      html += "<div class='meldung krit'><strong>" + aktiv.length + (aktiv.length === 1 ? " perturbation active de l’approvisionnement" : " perturbations actives de l’approvisionnement") + "</strong> dans le domaine de compétence : " +
        aktiv.map(function (s) { return esc(STOERUNG_DE[s.p.art] || s.p.art) + " depuis le " + datumZeit(s.p.beginn); }).join("; ") + ". <a href='#stoerungen' id='zu-stoerungen'>Vers les perturbations de l’approvisionnement</a></div>";
    }
    var ew = r.ebene === "kreis" ? 259516 : r.ebene === "land" ? A.land.einwohner : null, k = "";
    if (ew) k += kz(fmtZahl(ew, 0), "Population " + d.gebiet + " (31/12/2025)");
    k += kz(fallzahl(c.haushalte), "Foyers participants");
    k += kz(fallzahl(c.personen), "Personnes enregistrées");
    k += kz(fallzahl(c.bestaetigt), "Identité confirmée", "ok");
    k += kz(fallzahl(c.offen + c.ausstehend), "Vérification ouverte ou demande en attente", (c.offen + c.ausstehend) ? "warn" : "");
    k += kz(fallzahl(c.karten), "Cartes de rationnement (papier)");
    k += kz(String(aktiv.length), "Perturbations actives de l’approvisionnement", aktiv.length ? "krit" : "");
    var eng = engpaesse(), engStellen = {}, engKrit = false;
    eng.forEach(function (e) { engStellen[e.st.ausgabestelle_id] = 1; if (e.stufe !== "gering") engKrit = true; });
    k += kz(String(Object.keys(engStellen).length), ENG_T.kpi, engKrit ? "krit" : eng.length ? "warn" : "");
    if (r.ebene === "bund" && r.darf_kreis_als_kennzahl && darfKennzahl(Z.AGS_LK_LEIPZIG, "kreis")) k += kz(fallzahl(c.haushalte, Z.AGS_LK_LEIPZIG), "Département-Exemple : foyers participants");
    html += "<div class='kennzahlen'>" + k + "</div>";

    html += "<div class='karte'><h2>" + (r.aggregationsebene === "gemeinde" ? "Communes du Département-Exemple" : r.aggregationsebene === "kreis" ? "Départements et villes de la Région-Exemple" : "Régions") + "</h2>";
    html += "<table id='lage-tabelle'><thead><tr><th>Territoire</th><th class='num'>Population</th><th class='num'>Foyers</th><th class='num'>Personnes</th><th class='num'>Identité confirmée</th><th class='num'>Vérification ouverte</th><th class='num'>Refusées</th><th class='num'>Cartes de rationnement</th><th class='num'>Perturbations</th></tr></thead><tbody>";
    function zeile(name, einw, ags) {
      if (!ags) return "<tr class='ohne'><td>" + esc(name) + "</td><td class='num'>" + (einw == null ? "—" : fmtZahl(einw, 0)) + "</td><td class='num' colspan='7'>aucune donnée</td></tr>";
      return "<tr><td>" + esc(name) + "</td><td class='num'>" + (einw == null ? "—" : fmtZahl(einw, 0)) + "</td><td class='num'>" + fallzahl(c.haushalte, ags) + "</td><td class='num'>" + fallzahl(c.personen, ags) + "</td><td class='num'>" + fallzahl(c.bestaetigt, ags) + "</td><td class='num'>" + fallzahl(c.offen + c.ausstehend, ags) + "</td><td class='num'>" + fallzahl(c.abgelehnt, ags) + "</td><td class='num'>" + fallzahl(c.karten, ags) + "</td><td class='num'>" + aktiv.length + "</td></tr>";
    }
    if (r.aggregationsebene === "gemeinde" && darfAggregat(Z.AGS_LK_LEIPZIG, "gemeinde")) A.gemeinden_landkreis_leipzig.forEach(function (g) { html += zeile(g.name, g.ew, g.ags === Z.AGS_FROHBURG ? g.ags : null); });
    else if (r.aggregationsebene === "kreis" && darfAggregat(Z.AGS_SACHSEN, "kreis")) A.kreise_sachsen.forEach(function (kr) { html += zeile(kr.name, kr.ew, kr.ags === Z.AGS_LK_LEIPZIG ? kr.ags : null); });
    else if (darfAggregat(null, "land")) A.laender.forEach(function (l) { html += zeile(l.name, l.code === "14" ? A.land.einwohner : null, l.code === "14" ? "14" : null); });
    html += "</tbody></table><p class='hinweis'>Les effectifs inférieurs à " + Z.KLEINZAHL_STANDARD + " ne sont pas affichés. Les chiffres de population sont des valeurs de scénario illustratives, état au 31/12/2025.</p></div>";

    html += "<div class='spalten'><div class='karte'><h2>Vue d’ensemble des stocks et des distributions</h2><table><thead><tr><th>Marchandise</th><th class='num'>Distribué cette semaine</th><th class='num'>Stock</th><th class='num'>Autonomie</th></tr></thead><tbody>";
    var lauf = buchungen(PERIODE_LAUFEND);
    ["wheat_flour", "rice", "oil", "toilet_paper", "insulin"].forEach(function (id) {
      var a = artikel(id), rw = reichweite(id);
      html += "<tr><td>" + esc(a.bezeichnung_de) + "</td><td class='num'>" + esc(K.fmtMenge(r3(summe(lauf, id) + retailAusgabeSumme(id)), a.einheit)) + "</td><td class='num'>" + esc(K.fmtMenge(bestand(id), a.einheit)) + "</td><td class='num'>" + (rw == null ? "—" : fmtZahl(rw, 1) + " jours") + "</td></tr>";
    });
    var ra = {}, rb = {}, rn = 0;
    retailAusgaben().forEach(function (x) { rn++; x.positionen.forEach(function (q) { ra[q.artikel_id] = r3((ra[q.artikel_id] || 0) + q.menge); }); });
    Object.keys(retailBewegungen().ware).forEach(function (id) { rb[id] = retailBewegungen().ware[id]; });
    var rids = Object.keys(ra); Object.keys(rb).forEach(function (id) { if (rids.indexOf(id) === -1) rids.push(id); });
    html += "<tr class='retail-kopf'><td colspan='4'><strong>Retail App, distribution " + (ABG && ABG.server && ABG.server().verbunden ? "de tous les appareils" : "sur cet appareil") + "</strong> <span class='klein'>(" + ABG_HINWEIS + ")</span></td></tr>";
    if (!rids.length) html += "<tr class='retail-zeile'><td colspan='4' class='klein'>Aucune distribution de la Retail App dans ce navigateur pour l’instant.</td></tr>";
    rids.forEach(function (id) { var a = artikel(id), c = rb[id] || 0; html += "<tr class='retail-zeile'><td>" + esc(a.bezeichnung_de) + " (Retail App)</td><td class='num'>" + esc(K.fmtMenge(ra[id] || 0, a.einheit)) + "</td><td class='num'>" + (c > 0 ? "+" : "") + esc(K.fmtMenge(c, a.einheit)) + "</td><td class='num'>—</td></tr>"; });
    html += "</tbody></table><p class='hinweis'>Données de scénario issues de foyers synthétiques, et non des personnes et foyers ci-dessus. Les lignes ci-dessous indiquent la part de la Retail App : distribution et variation du stock (réceptions moins distribution) ; les deux sont déjà incluses dans les valeurs ci-dessus. Autonomie : stock divisé par la distribution journalière moyenne des sept jours précédents.</p></div>";
    html += "<div class='karte'><h2>Distribution par jour</h2>" + (darfKennzahl(Z.AGS_FROHBURG, r.aggregationsebene) ? chart(zeitreihe()) + "<p class='hinweis'>Données de scénario.</p>" : "<p class='klein'>Non disponible.</p>") + "</div></div>";

    html += engpassKarte(eng);
    var hinw = [];
    ["wheat_flour", "rice", "oil", "toilet_paper", "insulin"].forEach(function (id) {
      var rw = reichweite(id);
      if (rw != null && rw < 3) hinw.push({ krit: rw < 1.5, t: artikel(id).bezeichnung_de + " : autonomie inférieure à 3 jours (" + fmtZahl(rw, 1) + " jours)." });
    });
    var leer = {};
    bestaendeAkt().forEach(function (b) { if (b.menge <= 0) leer[b.artikel_id] = (leer[b.artikel_id] || 0) + 1; });
    Object.keys(leer).forEach(function (id) { hinw.push({ krit: true, t: artikel(id).bezeichnung_de + ": " + leer[id] + (leer[id] === 1 ? " point de distribution" : " points de distribution") + " sans stock." }); });
    html += "<div class='karte'><h2>Remarques</h2>" + (hinw.length ? "<ul class='liste-hinweis'>" + hinw.map(function (x) { return "<li class='" + (x.krit ? "krit" : "") + "'>" + esc(x.t) + "</li>"; }).join("") + "</ul>" : "<p class='klein'>Aucune remarque.</p>") + "</div>";
    host.innerHTML = html;
    if ($("zu-stoerungen")) $("zu-stoerungen").onclick = function (ev) { ev.preventDefault(); geheZu("stoerungen"); };
  }


  /* ---------- Meldungen des Handels zu kommenden Versorgungsstörungen (Retail App) ----------
     Lesen und Stichwortregeln: assets/versorgungsstoerungen.js. Hier nur Anzeige, Regionsfilter und Zusammenfassung. */
  var VS = window.FOODALLO_VERSORGUNGSSTOERUNGEN || null;
  var VS_SCHWELLE = 3; /* flächendeckend: mindestens 3 verschiedene Filialen derselben Kommune melden dieselbe Warengruppe */
  var vsRegion = "";
  function vsFilialSchluessel(m) { return m.filiale.id || ("name:" + m.filiale.name.toLowerCase()); }
  function vsRegionsSchluessel(m) { return m.region.ags || m.region.kommune || m.region.kreis || m.region.land || "sans région"; }
  function vsRegionsName(m) {
    var r = m.region, t = r.kommune || r.kreis || r.land || "sans région";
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
    if (r.ebene === "kommune") return /^ville-exemple$/i.test(g.kommune) || /^musterstadt$/i.test(g.kommune);
    if (r.ebene === "kreis") return /landkreis leipzig|musterkreis|département-exemple/i.test(g.kreis) || /^musterstadt$/i.test(g.kommune) || /^ville-exemple$/i.test(g.kommune);
    return !g.land || /^musterland$/i.test(g.land) || /^région-exemple$/i.test(g.land) || (/sachsen/i.test(g.land) && !/anhalt/i.test(g.land));
  }
  function vsDatum(iso) { return iso ? datum(iso) : "—"; }
  function vsZeit(iso) { return iso ? datumZeit(iso) : "—"; }
  function meldungenHandelHtml() {
    if (!VS) return "";
    var st = VS.stand(), namenZeigen = darfStellen();
    var html = "<div class='karte' id='vs-handel'><h2>Signalements du commerce sur les perturbations à venir de l’approvisionnement</h2>";
    if (!st.geladen) return html + "<p class='klein' id='vs-laden'>Chargement des signalements …</p></div>";
    var alle = st.meldungen.filter(vsImRaum);
    var regionen = [], gesehen = {};
    alle.forEach(function (m) { var k = vsRegionsSchluessel(m); if (!gesehen[k]) { gesehen[k] = vsRegionsName(m); regionen.push(k); } });
    regionen.sort(function (a, b) { return gesehen[a].localeCompare(gesehen[b], "fr-FR"); });
    if (vsRegion && regionen.indexOf(vsRegion) === -1) vsRegion = "";
    var liste = alle.filter(function (m) { return !vsRegion || vsRegionsSchluessel(m) === vsRegion; });
    html += "<p class='klein' id='vs-quelle' data-quelle='" + esc(st.quelle) + "'>" + (st.quelle === "server" ? "Signalements du commerce sur le serveur de démonstration" + (st.generation != null ? " · génération " + esc(st.generation) : "") : "Signalements fictifs d’exemple (aucun signalement du commerce sur le serveur de démonstration)") + " · " + liste.length + (liste.length === 1 ? " signalement" : " signalements") + "</p>";
    html += "<p class='filterzeile'><label for='vs-region'>Région : </label><select id='vs-region'><option value=''>Toutes les régions</option>" +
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
    reihe.sort(function (a, b) { var x = gruppen[a], y = gruppen[b]; return ordnung.indexOf(x.gid) - ordnung.indexOf(y.gid) || x.region.localeCompare(y.region, "fr-FR"); });
    html += "<h3>Synthèse par groupe de produits et par région</h3><table id='vs-zusammenfassung'><thead><tr><th>Groupe de produits</th><th>Région</th><th class='num'>Points de vente déclarants</th><th class='num'>Signalements</th><th>Classification</th><th>Alimentaire/Non alimentaire</th></tr></thead><tbody>";
    if (!reihe.length) html += "<tr><td colspan='6'>Aucun signalement.</td></tr>";
    reihe.forEach(function (k) {
      var g = gruppen[k], n = Object.keys(g.filialen).length, flaechig = n >= VS_SCHWELLE;
      var arten = [g.arten.food ? "Alimentaire" : "", g.arten.nonfood ? "Non alimentaire" : ""].filter(Boolean).join(", ") || "—";
      html += "<tr data-gruppe='" + g.gid + "' data-region='" + esc(g.region) + "' data-filialen='" + n + "' data-umfang='" + (flaechig ? "flaechendeckend" : "lokal") + "'><td>" + esc(VS.gruppenName(g.gid)) + "</td><td>" + esc(g.region) + "</td><td class='num'>" + n + "</td><td class='num'>" + g.meldungen + "</td><td><span class='status " + (flaechig ? "abgelehnt" : "grau") + "'>" + (flaechig ? "généralisé" : "local") + "</span></td><td>" + arten + "</td></tr>";
    });
    html += "</tbody></table><p class='hinweis' id='vs-schwelle'>Classification : « généralisé » si au moins " + VS_SCHWELLE + " points de vente différents de la même commune signalent le même groupe de produits ; sinon « local ». Seuls les points de vente différents sont comptés ; plusieurs signalements d’un même point de vente ne comptent qu’une fois. Les groupes de produits sont déterminés à partir des textes libres au moyen de listes de mots-clés fixes.</p>";
    /* Einzelmeldungen, neueste zuerst */
    html += "<h3>Signalements individuels</h3><table id='vs-meldungen'><thead><tr><th>Signalé le</th><th>Type</th><th>Région</th>" + (namenZeigen ? "<th>Point de vente</th>" : "") + "<th>Groupe de produits</th><th>Prévu à partir du</th><th>Signalement</th></tr></thead><tbody>";
    if (!liste.length) html += "<tr><td colspan='" + (namenZeigen ? 7 : 6) + "'>Aucun signalement.</td></tr>";
    liste.slice().sort(function (a, b) { return a.zeitpunkt < b.zeitpunkt ? 1 : a.zeitpunkt > b.zeitpunkt ? -1 : 0; }).forEach(function (m) {
      var kz = m.art === "food" ? "<span class='status bestaetigt'>Alimentaire</span>" : m.art === "nonfood" ? "<span class='status offen'>Non alimentaire</span>" : "—";
      var reg = [m.region.kommune, m.region.kreis && m.region.kreis !== m.region.kommune ? m.region.kreis : "", m.region.land].filter(Boolean).join(", ") || "—";
      html += "<tr data-id='" + esc(m.id) + "'><td>" + esc(vsZeit(m.zeitpunkt)) + "</td><td>" + kz + "</td><td>" + esc(reg) + "</td>" + (namenZeigen ? "<td>" + esc(m.filiale.name || m.filiale.id || "—") + "</td>" : "") +
        "<td>" + esc(VS.gruppenVon(m.text).map(VS.gruppenName).join(", ")) + "</td><td>" + esc(m.erwartetAb ? vsDatum(m.erwartetAb) : "non indiqué") + "</td>" +
        "<td><details class='vs-text'><summary>Afficher le texte d’origine</summary><p>" + esc(m.text || "—") + "</p></details></td></tr>";
    });
    html += "</tbody></table>" + (namenZeigen ? "" : "<p class='hinweis'>Les points de vente individuels ne sont pas affichés à ce niveau ; seuls des nombres sont indiqués.</p>") + "</div>";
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
    var html = seitenTitel("Perturbations de l’approvisionnement", esc(d.name) + " · domaine de compétence " + d.gebiet);
    html += meldungenHandelHtml();
    html += "<div class='karte' id='vs-festgestellt'><h2>Perturbations de l’approvisionnement constatées (scénario)</h2><table id='stoerung-tabelle'><thead><tr><th>Type</th><th>Territoire</th><th>Début</th><th>Fin</th><th>Statut</th><th class='num'>Population du territoire</th><th class='num'>Foyers participants</th><th>Attribution spéciale</th></tr></thead><tbody>";
    if (!liste.length) html += "<tr><td colspan='8'>Aucune perturbation de l’approvisionnement signalée.</td></tr>";
    liste.forEach(function (s) {
      var gebiet = (r.aggregationsebene === "fall" || r.aggregationsebene === "gemeinde") ? gemeindeName(s.p.ags) + ", Département-Exemple" : r.aggregationsebene === "kreis" ? "Département-Exemple (1 commune)" : "Région-Exemple (1 commune)";
      var ew = 0; A.gemeinden_landkreis_leipzig.forEach(function (g) { if (g.ags === s.p.ags) ew = g.ew; });
      var hh = HAUSHALTE.filter(function (h) { return h.ags === s.p.ags; }).length;
      html += "<tr><td>" + esc(STOERUNG_DE[s.p.art] || s.p.art) + " <span class='status grau'>scénario</span></td><td>" + esc(gebiet) + "</td><td>" + datumZeit(s.p.beginn) + "</td><td>" + (s.ende ? datumZeit(s.ende) : "—") + "</td><td>" +
        (s.ende ? "<span class='status grau'>terminée</span>" : "<span class='status abgelehnt'>en cours</span>") + "</td><td class='num'>" + fmtZahl(ew, 0) + "</td><td class='num'>" + fallzahl(hh, s.p.ags) + "</td><td>" + (s.p.art === "trinkwasser" ? "Eau potable : bon supplémentaire ou carte d’eau potable, 14 litres par personne" : "—") + "</td></tr>";
    });
    html += "</tbody></table><p class='hinweis'>Les effectifs inférieurs à " + Z.KLEINZAHL_STANDARD + " ne sont pas affichés.</p></div>";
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
    var html = seitenTitel("Points de distribution", esc(dsVoll()) + " · " + d.gebiet);
    var liste = ausgabestellen().filter(function (s) { return s.aktiv !== false; });
    if (darfStellen()) {
      html += "<div class='karte'><table id='stellen-tabelle'><thead><tr><th>Point de distribution</th><th>Type</th><th>Adresse</th><th class='schmal'>Alimentation<br>de secours<br>oui/non</th><th class='schmal'>Internet<br>satellite<br>oui/non</th><th>Distribution</th>" +
        STELLEN_ARTIKEL.map(function (id) { return "<th class='num'>" + esc(artikel(id).bezeichnung_de) + "</th>"; }).join("") + "</tr></thead><tbody>";
      var engMap = {}, engIds = {}, engListe = engpaesse();
      engListe.forEach(function (e) { engMap[e.st.ausgabestelle_id + "|" + e.art] = e.stufe; engIds[e.st.ausgabestelle_id] = 1; });
      html = html.replace("<div class='karte'>", "<div class='karte'><p class='filterzeile'><label><input type='checkbox' id='engpass-nur'" + (engNur ? " checked" : "") + "> " + ENG_T.nur + "</label> <span class='klein' id='engpass-anzahl'>" +
        Object.keys(engIds).length + " " + ENG_T.anzahl + "</span></p><p class='hinweis'>" + ENG_T.legende + "</p>");
      liste.filter(function (st) { return !engNur || engIds[st.ausgabestelle_id]; }).sort(function (a, b) { return (istKern(b) ? 1 : 0) - (istKern(a) ? 1 : 0) || stelleName(a).localeCompare(stelleName(b), "fr"); }).forEach(function (st) {
        var adr = st.adresse ? ((st.adresse.strasse || "") + " " + (st.adresse.hausnummer || "")).trim() + (st.adresse.plz ? ", " + st.adresse.plz + " " + (st.adresse.ort || "") + ((st.adresse.ortsteil && st.adresse.ortsteil !== st.adresse.ort) ? " (" + st.adresse.ortsteil + ")" : "") : "") : "";
        html += "<tr" + (istKern(st) ? "" : " class='ohne'") + "><td>" + esc(stelleName(st)) + "</td><td>" + esc((st.typ === "fuel" ? "Station-service" : typLabel(st.typ))) + "</td><td>" + esc(adr || "—") + "</td><td class='schmal'>" + (st.notstromversorgung === true ? "oui" : st.notstromversorgung === false ? "non" : "—") + "</td><td class='schmal'>" + (st.sat_internet === true ? "oui" : st.sat_internet === false ? "non" : "—") + "</td><td>" + (st.typ === "fuel" ? "Carburant (essence, diesel)" : st.rolle === "kern_insulin" ? "Insuline" : istKern(st) ? "Denrées alimentaires et articles d’hygiène" : "non inclus") + "</td>" +
          STELLEN_ARTIKEL.map(function (id) {
            var b = bestaendeAkt().filter(function (x) { return x.ausgabestelle_id === st.ausgabestelle_id && x.artikel_id === id; })[0];
            var sf = b ? (engMap[st.ausgabestelle_id + "|" + id] || "ok") : "";
            return "<td class='num" + (sf ? " engpass-" + sf : "") + "' data-stufe='" + sf + "'>" + (b ? esc(K.fmtMenge(b.menge, b.einheit)) : "") + "</td>";
          }).join("") + "</tr>";
      });
      html += "</tbody></table><p class='hinweis'>Stocks : données de scénario. Points de distribution : noms et adresses fictifs. Aucun partenariat avec une entreprise.</p></div>";
      host.innerHTML = html;
      $("engpass-nur").onchange = function () { engNur = $("engpass-nur").checked; renderAusgabestellen(host); };
      return;
    }
    var typen = {}, kern = 0;
    liste.forEach(function (s) { typen[typLabel(s.typ)] = (typen[typLabel(s.typ)] || 0) + 1; if (istKern(s)) kern++; });
    var spalten = Object.keys(typen).sort();
    html += "<div class='karte'><table id='stellen-tabelle'><thead><tr><th>Territoire</th><th class='num'>Points de distribution au total</th><th class='num'>dont inclus</th>" + spalten.map(function (t) { return "<th class='num'>" + esc(t) + "</th>"; }).join("") + "</tr></thead><tbody>";
    function zeile(name, mit) {
      if (!mit) return "<tr class='ohne'><td>" + esc(name) + "</td><td class='num' colspan='" + (2 + spalten.length) + "'>aucune donnée</td></tr>";
      return "<tr><td>" + esc(name) + "</td><td class='num'>" + liste.length + "</td><td class='num'>" + kern + "</td>" + spalten.map(function (t) { return "<td class='num'>" + typen[t] + "</td>"; }).join("") + "</tr>";
    }
    if (r.aggregationsebene === "gemeinde") A.gemeinden_landkreis_leipzig.forEach(function (g) { html += zeile(g.name, g.ags === Z.AGS_FROHBURG); });
    else if (r.aggregationsebene === "kreis") A.kreise_sachsen.forEach(function (k) { html += zeile(k.name, k.ags === Z.AGS_LK_LEIPZIG); });
    else A.laender.forEach(function (l) { html += zeile(l.name, l.code === "14"); });
    html += "</tbody></table><p class='hinweis'>Les points de distribution individuels ne sont pas affichés à ce niveau. Points de distribution : noms et adresses fictifs. Aucun partenariat avec une entreprise.</p></div>";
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
    var html = seitenTitel("Stocks", esc(d.name) + " · " + d.gebiet + " · données de scénario");
    var gebiet = r.aggregationsebene === "gemeinde" ? "Ville-Exemple" : r.aggregationsebene === "kreis" ? "Département-Exemple" : "Région-Exemple";
    html += "<div class='karte'><table id='bestand-tabelle'><thead><tr><th>Territoire</th><th>Marchandise</th><th class='num'>Stock</th><th class='num'>Distribué cette semaine</th><th class='num'>Autonomie</th></tr></thead><tbody>";
    var lauf = buchungen(PERIODE_LAUFEND);
    BESTAND_ARTIKEL.forEach(function (id) {
      var a = artikel(id), rw = reichweite(id);
      html += "<tr><td>" + esc(gebiet) + "</td><td>" + esc(a.bezeichnung_de) + "</td><td class='num'>" + esc(K.fmtMenge(bestand(id), a.einheit)) + "</td><td class='num'>" + esc(K.fmtMenge(r3(summe(lauf, id) + retailAusgabeSumme(id)), a.einheit)) + "</td><td class='num'>" + (rw == null ? "—" : fmtZahl(rw, 1) + " jours") + "</td></tr>";
    });
    KRAFTSTOFF_ARTIKEL.forEach(function (id) {
      var a = artikel(id), k = kraftstoffAggregat(id);
      if (!k.n) return;
      html += "<tr class='kraftstoff-zeile' data-ware='" + id + "'><td>" + esc(gebiet) + "</td><td>" + esc(a.bezeichnung_de) + " <span class='klein'>(Carburant, stations-service : " + k.n + ")</span></td><td class='num engpass-" + k.stufe + "' data-stufe='" + k.stufe + "'>" + esc(K.fmtMenge(k.summe, a.einheit)) + "</td><td class='num'>" + esc(K.fmtMenge(k.ausgegeben, a.einheit)) + "</td><td class='num'>" + (k.rw == null ? "—" : fmtZahl(k.rw, 1) + " jours") + "</td></tr>";
    });
    html += "</tbody></table>" + (r.aggregationsebene !== "gemeinde" ? "<p class='hinweis'>Autres territoires : aucune donnée.</p>" : "") + "<p class='hinweis'>Les stocks sont des données de scénario, pas un inventaire. Aucun lieu de stockage. Les distributions, annulations, réceptions de marchandises et corrections de stock de la Retail App sont prises en compte ; la Retail App part de ces stocks de scénario.</p><p class='hinweis'>Carburant (essence, diesel) : somme des stations-service dans la zone, en surbrillance comme au niveau communal : sans stock ou autonomie inférieure à 1,5 jour (rouge), autonomie inférieure à 3 jours (jaune), quantité suffisante (vert). Autonomie : stock divisé par le besoin journalier indicatif de 800 litres par type et par station-service. Les stations-service individuelles ne sont pas affichées à ce niveau.</p></div>";
    if (r.aggregationsebene === "gemeinde") {
      html += "<div class='karte'><h2>Par type de point de distribution (Ville-Exemple)</h2><table><thead><tr><th>Type</th><th>Marchandise</th><th class='num'>Stock</th></tr></thead><tbody>";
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
    document.title = "Connexion · FoodAllo, gestion de l’approvisionnement alimentaire (bêta)";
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
  function ksName(s) { return s === 2 ? "Carte de rationnement alimentaire – bon d’approvisionnement" : "Carte de rationnement alimentaire – certificat d’autorisation"; }
  function ksZusatzName(basis) { return basis + " – " + ksEndung(); }
  function ksBand() {
    var b = $("ks-band"); if (!b || !KST) return;
    var s = kartenstufe();
    b.hidden = false;
    b.innerHTML = "<strong>" + "Niveau de carte" + " " + s + ": " + esc(ksName(s)) + "</strong> · " + (s === 2 ? "Les groupes de produits rationnés sont remis contre le bon d’approvisionnement, sans paiement, jusqu’à la quantité attribuée." : "Les groupes de produits rationnés peuvent être achetés et payés jusqu’à la quantité maximale.") + " Les produits non rationnés restent librement achetables." +
      " Cartes complémentaires : " + esc(ksZusatzName("Carte d’eau potable")) + ", " + esc(ksZusatzName("Carte complémentaire carburant")) + ".";
  }
  function ksBund() { var r = Z.rolle(state.rolle); return !!r && r.ebene === "bund"; }
  function renderKartenstufe(host) {
    if (!ksBund()) { host.innerHTML = seitenTitel("Niveau de carte") + sperre("Seul le niveau national peut changer le niveau de carte."); return; }
    var s = kartenstufe();
    var html = seitenTitel("Niveau de carte", "Niveau national · s’applique à la Customer App, à la Retail App et à tous les services");
    html += "<div class='karte' id='ks-karte'><p>" + "Lorsque la crise d’approvisionnement est constatée, l’un des deux niveaux de carte s’applique :" + "</p>" +
      "<ol><li><strong>" + "Carte de rationnement alimentaire – certificat d’autorisation" + ":</strong> " + "Les citoyens peuvent acheter des quantités maximales de certains groupes de produits. Les produits rationnés sont achetés et payés. Tout ce qui n’est pas rationné peut être acquis librement." + "</li>" +
      "<li><strong>" + "Carte de rationnement alimentaire – bon d’approvisionnement" + ":</strong> " + "lorsque le rationnement doit être si strict parce que l’État ne fonctionne plus en raison d’une guerre ou d’une crise, ou que la faim est utilisée comme arme. Les produits rationnés sont remis sans paiement, bon contre marchandise, jusqu’à la quantité attribuée. Les autres produits non rationnés peuvent toujours être achetés." + "</li></ol>" +
      "<p>" + "La crise d’approvisionnement est constatée. Le niveau de départ est le niveau 1." + "</p>" +
      "<p id='ks-aktuell'><strong>" + "Niveau de carte actuel : " + " " + s + ". " + esc(ksName(s)) + "</strong></p>" +
      "<div class='ks-wahl'><button type='button' id='ks-1' class='" + (s === 1 ? "aktiv" : "") + "'" + (s === 1 ? " aria-pressed='true'" : " aria-pressed='false'") + ">" + "1. Certificat d’autorisation" + "</button>" +
      "<button type='button' id='ks-2' class='" + (s === 2 ? "aktiv" : "") + "'" + (s === 2 ? " aria-pressed='true'" : " aria-pressed='false'") + ">" + "2. Bon d’approvisionnement" + "</button></div>" +
      "<div id='ks-meldung' role='status' aria-live='polite'>" + (ksMeldung ? "<p>" + esc(ksMeldung) + "</p>" : "") + "</div></div>";
    host.innerHTML = html;
    [1, 2].forEach(function (n) {
      var b = $("ks-" + n); if (!b) return;
      b.onclick = function () {
        if (kartenstufe() === n) { ksMeldung = "Ce niveau de carte s’applique déjà."; render(); return; }
        if (!window.confirm("Passer le niveau de carte à " + n + ". " + ksName(n) + " ? Ce changement atteint la Customer App, la Retail App et tous les services par la synchronisation.")) return;
        b.disabled = true;
        KST.setzen(n).then(function (r) {
          ksMeldung = "Passé à " + n + ". " + ksName(n) + ". " + (r.server === "gesendet" ? "Transmis au serveur de démonstration." : (r.server === "aus" ? "Transmis dans le même navigateur ; le serveur de démonstration n’est pas connecté d’ici." : "Transmis dans le même navigateur ; la transmission au serveur de démonstration sera renouvelée."));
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
    if (ds().ansichten.indexOf(v) === -1) host.innerHTML = seitenTitel(ANSICHT_TITEL[v] || "Domaine") + sperre("Ce domaine n’est pas disponible pour le poste de travail « " + state.arbeitsplatz + " » de " + dsVoll() + ".");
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
      vorgaengeImDom: (document.body.innerHTML.match(/Dossier 2026\//g) || []).length,
      kleinzahlImDom: document.querySelectorAll(".kleinzahl").length,
      offeneEreignisse: offeneEreignisse().length, status: st, title: document.title
    };
  };
  window.__FA_EXPORT = function () { return jsonl(alleEreignisse()); };

  init();
})();
