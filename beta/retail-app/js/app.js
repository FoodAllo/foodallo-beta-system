/* FoodAllo Ausgabe (Retail App, Beta) – Oberfläche für das Verkaufspersonal.
   Fachlogik: gemeinsamer Kern ../kern/foodallo_kern.js (FAKern) und js/retail.js (FARetail), Ereignisse nach verbindlichem Schema v1.1.
   Interne Kennungen (Gutschein-, Personen-, Buchungsnummern, Ereignisarten) bleiben intern und werden nie angezeigt. */
(function () {
  "use strict";
  var K = window.FAKern, R = window.FARetail, KS = window.FAKraftstoff || null;
  if (KS) KS.init({
    get schicht() { return schicht; }, get zustand() { return zustand; }, get srv() { return srv; }, get fremd() { return fremd; },
    montagBerlin: function (t) { return montagBerlin(t); }, ladeJson: function (k, d) { return ladeJson(k, d); },
    serverPlanen: function () { serverPlanen(); }, netz: function () { netz(); }, art: function (id) { return art(id); }, menge: function (x, e) { return menge(x, e); }
  });
  var APP_VERSION = "v51";   // gleich der Cache-Kennung in sw.js (foodallo-retail-v24), sichtbar in Fußzeile und Einstellungen
  var SPEICHER = "foodallo.retail.ereignisse.v1";
  var EXPORTIERT = "foodallo.retail.exportiert.v1";
  var SCHICHT = "foodallo.retail.schicht.v2";
  var KASSE = 1;   // feste Kassennummer im Ereignis (Demo: eine Kasse, keine Auswahl)
  var NAMEN = "foodallo.retail.einwohner.v1";
  var ABGLEICH = "foodallo.retail.abgleich.v1";
  var SCHEMA_DATEI = "../schema/foodallo-core.schema.v1.2.json";   // verbindliches Prüfschema v1.2
  var LOG_DATEI = "../data/ereignislog.jsonl";
  var REGISTER_DATEI = "../data/melderegister/melderegister_musterstadt.json";   // fiktives Melderegister (nur lesen)
  var ZUORDNUNG_DATEI = "daten/melderegister-zuordnung.json";                 // Export der Desktop-Zuordnung (Herkunft in der Datei)
  /* Demonstrationskarte Familie Becker (gemeinsamer Datensatz, Spezifikation ../data/DEMO-BECKER-RETAIL.md): gilt immer für die
     laufende Woche (Mo–So, Datum in Europe/Berlin). Sie steht weder im Melderegister noch im gemeinsamen Log. Ihre Einlösungen
     liegen nur in SPEICHER auf diesem Gerät (die Customer App liest sie dort) und gehen nicht in die Datei „Buchungen als Datei speichern“. */
  var DEMO_DATEI = "../data/demo-becker.json";
  var KARTEN_DATEI = "daten/desktop-karten.json", MEIER_DATEI = "../data/demo-meier.json";   // Lebensmittelkarten der Desktopversion (Laufzeitzuordnung)
  var DEMO_GUTSCHEIN = /^FA-V-\d{8}-900001$/;
  var DEMO_AST = "FA-R-14729140-0003";                                          // Netto Marken-Discount: Demo-Anfangsbestand für die Becker-Karte
  var DEMO_BESTAND = "Demo-Anfangsbestand Lebensmittelkarte Becker";            // Kennzeichen im Lieferhinweis, nur lokal, nicht im Export
  var DEMO_BESTAND_KARTEN = "Demo-Anfangsbestand Lebensmittelkarten Meier und Schulze";   // dito für die Desktop-Karten
  function istDemoBestand(t) { t = String(t || ""); return t.indexOf(DEMO_BESTAND) === 0 || t.indexOf(DEMO_BESTAND_KARTEN) === 0; }

  var stamm = null, seedGutscheine = [], personenSeed = [], schema = null, testRezepte = [], ereignisse = [], zustand = null;
  var schicht = null, wahl = { ast: null }, namen = {};
  var vorgang = null, rezeptVorgang = null, wePositionen = [], weArtikel = null, korrektur = null, stornoBuchung = null, journalAlle = false;
  var kameraStrom = null, kameraZiel = null;
  var demo = null, demoNamen = [];
  var fremdKarten = [], laufzeitEreignisse = [], laufzeitGutscheine = {}, gescanntJeBuchung = {};

  /* ---------- Texte ---------- */
  var EINHEIT = { kg: "kg", L: "Liter", rolle: "Rollen", IE: "Einheiten", pack: "Packungen" };
  var EINHEIT_1 = { rolle: "Rolle", pack: "Packung", IE: "Einheit" };
  var SCHRITT = { kg: 0.5, L: 0.5, rolle: 1, IE: 100, pack: 1 };
  var TYP = { supermarket: "Supermarkt", convenience: "Lebensmittelgeschäft", pharmacy: "Apotheke", fuel: "Tankstelle" };
  var WOCHENTAG = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  var KORREKTUR_GRUENDE = [
    { anlass: "inventur", text: "Inventur – nachgezählt" },
    { anlass: "korrektur", text: "Bruch oder Verderb" },
    { anlass: "korrektur", text: "Schwund oder Diebstahl" },
    { anlass: "korrektur", text: "Fehlbuchung berichtigen" },
    { anlass: "sonstige", text: "Sonstiges" }
  ];
  var STORNO_GRUENDE = ["Falsche Menge gebucht", "Falscher Artikel gebucht", "Ware zurückgegeben", "Falscher Gutschein oder falsche Person"];

  var M = {
    leer: ["Bitte Code scannen oder Nummer eintippen.", "Der Code steht in der App der Kundin oder des Kunden unter „Gutschein für Ihren Haushalt“ (Ihre Gutscheinnummer)."],
    karteLeer: ["Bitte Kartennummer eintippen oder Strichcode scannen.", "Die Nummer steht unten auf der Lebensmittelkarte."],
    nichtGefunden: ["Gutschein nicht gefunden.", "Nummer prüfen oder Code erneut scannen. Bleibt es dabei, die Kundin oder den Kunden an die Pass- und Meldebehörde der Musterstadt verweisen."],
    karteNichtGefunden: ["Lebensmittelkarte nicht gefunden.", "Kartennummer prüfen und erneut eintippen. Bleibt es dabei, an die Pass- und Meldebehörde der Musterstadt verweisen."],
    karteMehrdeutig: ["Diese Lebensmittelkarte ist nicht eindeutig zugeordnet.", "Bitte keine Ware ausgeben und an die Pass- und Meldebehörde der Musterstadt verweisen."],
    mehrdeutig: ["Die Nummer passt zu mehreren Gutscheinen.", "Bitte den Code scannen oder die vollständige Nummer eintippen."],
    eingeloest: ["Gutschein bereits vollständig eingelöst.", "Diese Woche ist keine weitere Ausgabe möglich. Der nächste Gutschein gilt ab Montag."],
    gesperrt: ["Dieser Gutschein ist storniert und nicht mehr gültig.", "Bitte keine Ware ausgeben. Die Kundin oder den Kunden an die Pass- und Meldebehörde der Musterstadt verweisen."],
    rezeptStattGutschein: ["Das ist ein Rezeptnachweis, kein Gutschein.", "Insulin gibt es nur in der Apotheke. Bitte die Kundin oder den Kunden dorthin verweisen."],
    nichtImHaushalt: ["Diese Person gehört nicht zum Haushalt – bitte Ausweis prüfen.", "Abholen dürfen nur Personen aus dem Haushalt. Andere Personen brauchen einen eigenen Gutschein."],
    nichtBestaetigt: ["Identität dieser Person ist noch nicht bestätigt.", "Bitte keine Ware ausgeben. Die Person kann sich bei der Pass- und Meldebehörde der Musterstadt bestätigen lassen."],
    keinMitglied: ["Für diesen Haushalt ist noch niemand bestätigt.", "Bitte keine Ware ausgeben und an die Pass- und Meldebehörde der Musterstadt verweisen."],
    wasser: ["Trinkwasser ist nur während einer gemeldeten Versorgungsstörung erhältlich.", "Derzeit ist keine Störung gemeldet. Bitte kein Trinkwasser über den Gutschein ausgeben."],
    nichtsGewaehlt: ["Noch keine Menge gewählt.", "Mit + die Menge je Artikel eintragen, dann „" + (window.FoodAlloKartenstufe ? (window.FoodAlloKartenstufe.aktuell() === 2 ? "Bezug buchen" : "Kauf buchen") : "Ausgabe buchen") + "“ tippen."],
    allesAbgeholt: ["Für diesen Haushalt ist diese Woche nichts mehr frei.", "Keine weitere Ausgabe möglich. Der nächste Gutschein gilt ab Montag."],
    nichtsVorraetig: ["Gerade ist nichts davon vorrätig.", "Bitte Wareneingang buchen oder die Kundin bzw. den Kunden an eine andere Ausgabestelle verweisen."],
    rezeptLeer: ["Bitte Rezeptnachweis scannen.", "Der Code steht auf dem Rezeptnachweis, den die Kundin oder der Kunde mitbringt."],
    rezeptUngueltig: ["Rezeptnachweis ist nicht gültig.", "Bitte erneut scannen. Bleibt es dabei, kein Insulin abgeben und an die Arztpraxis verweisen."],
    rezeptBeliefert: ["Rezept wurde bereits vollständig beliefert.", "Kein weiteres Insulin auf dieses Rezept. Für mehr ist ein neues Rezept nötig."],
    rezeptPerson: ["Insulin nur an die Person, auf die das Rezept ausgestellt ist.", "Bitte Ausweis prüfen. Abholung durch andere Personen ist nicht möglich."],
    ausweisFehlt: ["Bitte zuerst den Ausweis prüfen.", "Haken setzen, wenn die abholende Person die Rezeptinhaberin bzw. der Rezeptinhaber ist."],
    insulinKeinBestand: ["Insulin ist gerade nicht vorrätig.", "Bitte Wareneingang buchen oder an eine andere Apotheke verweisen."],
    lieferschein: ["Bitte Lieferscheinnummer eintragen.", "Sie steht oben auf dem Lieferschein."],
    keinePosition: ["Noch keine Position erfasst.", "Artikel antippen, gelieferte Menge eintragen und „Position übernehmen“ tippen."],
    mengeFehlt: ["Bitte eine Menge größer als 0 eintragen.", "Mit + oder über die Tastatur eintragen."],
    sonstigesNotiz: ["Bitte eine Bemerkung eintragen.", "Bei „Sonstiges“ kurz notieren, warum korrigiert wird."],
    grundFehlt: ["Bitte einen Grund wählen.", "Den passenden Grund antippen, dann erneut buchen."],
    offline: ["Abgleich gerade nicht möglich.", "Die Daten für den Abgleich sind nicht erreichbar. Buchungen bleiben auf dem Gerät gespeichert. Später erneut abgleichen."],
    nurZusatz: ["Trinkwasser gibt es nur mit dem Zusatzgutschein Trinkwasser.", "Die Versorgungsstörung ist gemeldet. Bitte den Zusatzgutschein bzw. die Zusatzkarte für Trinkwasser scannen. In der App der Kundin bzw. des Kunden heißt er „Zusätzlicher Gutschein wegen einer Versorgungsstörung“."],
    zusatzVerfallen: ["Der Zusatzgutschein für Trinkwasser ist abgelaufen.", "Die Versorgungsstörung ist beendet, damit verfällt der Rest. Bitte kein Trinkwasser mehr darauf ausgeben."],
    kameraFehlt: ["Kamera nicht verfügbar.", "Bitte die Nummer eintippen oder den Handscanner verwenden."],
    allgemein: ["Buchung nicht möglich.", "Bitte erneut versuchen. Passiert es wieder, die Marktleitung informieren."]
  };

  /* Meldungen aus dem Kern in verständliche Sätze mit nächstem Schritt übersetzen (Rohtext wird nie angezeigt). */
  function uebersetze(f) {
    f = String(f || "");
    var t = [
      [/Basiskontingent.*offen/, ["Für diesen Artikel ist diese Woche noch keine Menge freigegeben.", "Bitte später erneut versuchen."]],
      [/Anfangsbestand/, ["Für diesen Artikel ist noch kein Bestand erfasst.", "Unter „Bestand“ den Startbestand eintragen, dann erneut buchen."]],
      [/^zusatz$/, M.nurZusatz],
      [/verfallen|beendet/, M.zusatzVerfallen],
      [/Versorgungsstörung|Störung|nur_bei_stoerung/, M.wasser],
      [/nicht als bestätigtes Mitglied|nicht bestätigtes Haushaltsmitglied/, M.nichtImHaushalt],
      [/Person.*nicht.*bestätigt/, M.nichtBestaetigt],
      [/Rezeptinhaber/, M.rezeptPerson],
      [/vollständig beliefert|übersteigt Rezeptrest/, M.rezeptBeliefert],
      [/noch nicht gültig/, ["Rezept ist noch nicht gültig.", "Bitte am angegebenen Datum wiederkommen lassen."]],
      [/Rezept.*abgelaufen|zum Buchungszeitpunkt nicht gültig/, ["Rezept ist abgelaufen.", "Kein Insulin abgeben. Die Kundin oder der Kunde braucht ein neues Rezept."]],
      [/Rezeptnachweis|Prüfsumme|Rezept-ID|Verordnete Menge|Gültigkeitszeitraum/, M.rezeptUngueltig],
      [/Rezeptpflichtig/, ["Insulin nur gegen Rezeptnachweis.", "Bitte den Rezeptnachweis scannen."]],
      [/Apotheke/, ["Dieser Artikel wird nur in der Apotheke abgegeben.", "Bitte die Kundin oder den Kunden an eine Apotheke verweisen."]],
      [/hier nicht (abgegeben|geführt)/, ["Dieser Artikel wird hier nicht geführt.", "Bitte einen anderen Artikel wählen."]],
      [/Gutschein ist storniert/, M.gesperrt],
      [/abgelaufen|Periode.*geschlossen/, ["Dieser Gutschein gilt nicht für diese Woche.", "Keine Ausgabe auf diesen Gutschein."]],
      [/Gutschein.*unbekannt/, M.nichtGefunden],
      [/Grundquote.*ausgeschöpft|übersteigt Gutscheinrest/, M.allesAbgeholt],
      [/Restbestand/, ["Nicht genug im Bestand.", "Menge verringern oder Wareneingang buchen."]],
      [/keine Position|Position fehlt/, ["Dieser Artikel ist auf dem Gutschein nicht enthalten.", "Nur die angezeigten Artikel ausgeben."]],
      [/Einheit/, ["Falsche Einheit.", "Menge in der angezeigten Einheit eintragen."]],
      [/bereits storniert/, ["Diese Buchung wurde schon storniert.", "Nichts weiter zu tun."]],
      [/Menge/, M.mengeFehlt],
      [/anderen Ausgabestelle/, ["Diese Buchung gehört zu einer anderen Ausgabestelle.", "Stornieren nur dort, wo gebucht wurde."]],
      [/Begründung/, M.grundFehlt],
      [/Papierkarte.*mehreren/, M.karteMehrdeutig],
      [/Papierkarte/, M.karteNichtGefunden]
    ];
    for (var i = 0; i < t.length; i++) if (t[i][0].test(f)) return t[i][1];
    return M.allgemein;
  }

  /* ---------- Hilfen ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function zahl(x) { return Number(x).toLocaleString("de-DE", { maximumFractionDigits: 3 }); }
  function einheit(e, n) { return (n === 1 && EINHEIT_1[e]) || EINHEIT[e] || ""; }
  function menge(x, e) { return zahl(x) + " " + einheit(e, Number(x)); }
  function runde3(x) { return Math.round(x * 1000) / 1000; }
  function zahlEin(v) { var n = parseFloat(String(v || "").replace(",", ".")); return isFinite(n) ? n : 0; }
  function datum(d) { return WOCHENTAG[d.getDay()] + ", " + ("0" + d.getDate()).slice(-2) + "." + ("0" + (d.getMonth() + 1)).slice(-2) + "."; }
  function uhrzeit(z) { var d = new Date(z); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function datumLang(z) { return new Date(z).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }); }
  function heute(z) { return new Date(z).toDateString() === new Date().toDateString(); }
  function zeitText(z) { return (heute(z) ? "heute" : datumLang(z)) + ", " + uhrzeit(z) + " Uhr"; }
  function kurzNr(id) { return String(id || "").replace(/[^0-9A-Za-z]/g, "").slice(-6); }
  function belegNr(bid) { return String(bid || "").slice(-4).toUpperCase(); }
  function art(id) { return zustand.artikel[id]; }
  function ast() { return zustand.ausgabestellen[schicht.ast]; }
  function istApotheke() { return ast().typ === "pharmacy"; }
  function passt(a) { var s = ast(); return a.abgabekanal === "beide" || a.abgabekanal === s.abgabekanal; }
  function adresse(a) { return K.formatiereOrt(a); }
  function stellenName(a) { return K.anzeigeNameEindeutig(a, (stamm && stamm.ausgabestellen) || []); }
  function bestand(artikelId) { if (KS && KS.istTankstelle() && KS.istKraftArtikel(artikelId)) return KS.bestand(artikelId); return zustand.bestand[K.bestandId(schicht.ast, artikelId)] || null; }
  function insulinArtikel() { var ks = Object.keys(zustand.artikel).filter(function (k) { return zustand.artikel[k].rezeptpflicht; }); return ks.length ? zustand.artikel[ks[0]] : null; }
  function istZusatz(g) { return K.gutscheinAnlass(g) === "stoerung"; }
  /* Zusatzkarten mit Stufenendung (Nachbesserung 24.12.2026) */
  function ksEndung() { return KS_STUFE ? (kartenstufe() === 2 ? "-Bezugsgutschein" : "-Berechtigungsschein") : ""; }
  function kraftKartenName() { return (KS ? KS.KARTENWORT : "Zusatzkarte Kraft- und Brennstoffe") + ksEndung(); }
  function wasserKartenName() { return "Zusatzkarte Trinkwasser" + ksEndung(); }
  function gutscheinWort(g) { if (KS && KS.istKraftGutschein(g)) return kraftKartenName(); return vorgang && vorgang.modus === "karte" ? (istZusatz(g) ? wasserKartenName() : (KS_STUFE ? ksText().name : "Lebensmittelkarte")) : (istZusatz(g) ? "Zusatzgutschein Trinkwasser" : "Gutschein"); }

  function meldung(id, m, artTxt) {
    var el = $(id);
    if (!m) { el.innerHTML = ""; el.className = "meldung"; return; }
    el.className = "meldung " + (artTxt || "fehler");
    el.innerHTML = "<strong>" + esc(m[0]) + "</strong>" + (m[1] ? "<span>" + esc(m[1]) + "</span>" : "");
  }

  /* Wochenzeitraum des Gutscheins (Montag bis Sonntag) aus der Periode */
  function zeitraum(g) {
    var m = /(\d{4})(\d{2})(\d{2})$/.exec(g.periode_id || "");
    if (!m) return null;
    var von = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0), bis = new Date(von.getTime());
    bis.setDate(bis.getDate() + 6); bis.setHours(23, 59, 59);
    return { von: von, bis: bis };
  }

  /* ---------- Speicher / Ereignisse ---------- */
  function ladeJson(k, d) { try { return JSON.parse(localStorage.getItem(k) || "") || d; } catch (e) { return d; } }
  function speichere() { localStorage.setItem(SPEICHER, JSON.stringify(ereignisse)); abgleichSchreiben(); }

  /* ---------- Abgleich Retail → Desktop (gleicher Browser, gleiche Herkunft, ohne Server) ----------
     Spezifikation: ../data/ABGLEICH-RETAIL-DESKTOP.md. Schlüssel ABGLEICH_SPEICHER, nur anhängen, je ereignis_id höchstens einmal,
     keine Namen. Inhalt: eigene Ausgaben (auch Lebensmittelkarte Becker, gekennzeichnet demo), Stornos und Wareneingänge.
     Nicht enthalten: Ereignisse aus dem gemeinsamen Log/Anfangsbestand, Bestandskorrekturen, automatischer Demo-Anfangsbestand.
     Neue Einträge zusätzlich per BroadcastChannel ABGLEICH_KANAL („storage“ feuert nur in anderen Tabs). */
  var ABGLEICH_SPEICHER = "foodallo.abgleich.retail.v1", ABGLEICH_KANAL = "foodallo-abgleich", ABGLEICH_SCHEMA = "foodallo.abgleich.retail", ABGLEICH_VERSION = 1;
  var gemeinsamIds = {}, abgleichKanal = null;
  /* Gutscheinnummer, die Desktopversion und Customer App für die Lebensmittelkarte eines Haushalts führen (daten/desktop-karten.json, desktop_gutschein_id),
     falls sie von der Nummer in der Retail App abweicht. Meier: FA-V-<Montag>-000229 statt FA-V-<Montag>-000123; Schulze: FA-V-<Montag>-000230 statt
     FA-V-<Montag>-000124 (die Nummern -000123/-000124 gehören in den Logs von Desktop und Customer zu den Haushalten FA-HH-14729140-000014/-000015).
     Zuordnung intern weiter über haushalt_id. */
  var DESKTOP_GUTSCHEIN_HAUSHALTE = ["FA-HH-14729140-000123", "FA-HH-14729140-000124"];   // Meier (Desktop -000229), Schulze (Desktop -000230)
  function desktopGutschein(g) {
    if (!g || !g.gutschein_id || DESKTOP_GUTSCHEIN_HAUSHALTE.indexOf(g.haushalt_id) < 0 || K.gutscheinAnlass(g) !== "regulaer") return null;
    for (var i = 0; i < fremdKarten.length; i++) {
      var e = fremdKarten[i];
      if (e.art === "regulaer" && e.haushalt_id === g.haushalt_id && e.desktop_gutschein_id) { var d = wocheText(e.desktop_gutschein_id); return d !== g.gutschein_id ? d : null; }
    }
    return null;
  }
  function abgleichEintrag(e) {
    var p = e.payload || {}, b, g;
    function basis(typ, zeit, ast) { return { ereignis_id: e.ereignis_id, typ: typ, zeit: zeit || e.zeit_ereignis, ausgabestelle_id: ast, kasse: null, quelle: "retail" }; }
    function bezug(x, buchung) {
      g = buchung.gutschein_id ? zustand.gutscheine[buchung.gutschein_id] : null;
      x.buchung_id = buchung.buchung_id; x.gutschein_id = buchung.gutschein_id || null; x.rezept_id = buchung.rezept_id || null;
      var gk = gescanntJeBuchung[buchung.buchung_id], eigen = g && g.papierkarte_id ? g.papierkarte_id : null;
      x.papierkarte_id = gk || eigen; x.haushalt_id = buchung.haushalt_id || (g && g.haushalt_id) || null;
      if (gk && eigen && gk !== eigen) x.alias_von = eigen;   // Karte der Desktopversion, in der Retail App unter anderer Nummer geführt
      var dg = desktopGutschein(g); if (dg) x.gutschein_id = dg;   // Meier Lebensmittelkarte: Gutscheinnummer der Desktopversion/Customer (FA-V-<Montag>-000229) statt der Nummer aus dem gemeinsamen Log (-000123)
      x.periode_id = g ? g.periode_id : null; x.weg = buchung.rezept_id ? "rezept" : (buchung.kanal === "papier_abgleich" ? "lebensmittelkarte" : "gutschein");
      x.positionen = [{ artikel_id: buchung.artikel_id, menge: buchung.menge, einheit: buchung.einheit }];
      x.demo = istDemoGutschein(buchung.gutschein_id);
      return x;
    }
    if (e.typ === "REDEMPTION_POSTED") { b = p.ausgabebuchung; return bezug(basis("ausgabe", b.zeit, b.ausgabestelle_id), b); }
    if (e.typ === "REDEMPTION_REVERSED") {
      b = zustand.buchungen[p.buchung_id]; if (!b) return null;
      var x = bezug(basis("storno", e.zeit_ereignis, b.ausgabestelle_id), b); x.storno_von = p.buchung_id; return x;
    }
    if (e.typ === "STOCK_RECEIPT_POSTED") {
      var w = p.wareneingang; if (istDemoBestand(w.lieferhinweis)) return null;
      var y = basis("wareneingang", w.zeit, w.ausgabestelle_id);
      y.wareneingang_id = w.wareneingang_id; y.gutschein_id = null; y.papierkarte_id = null; y.haushalt_id = null; y.periode_id = null;
      y.positionen = [{ artikel_id: w.artikel_id, menge: w.menge, einheit: w.einheit }]; y.demo = false; return y;
    }
    if (e.typ === "STOCK_ADJUSTED") {   // Bestandskorrektur dieses Geräts: Mengenänderung (neu − zuvor angezeigt), Startbestand aus der Szenariodatei nie
      var dl = korrekturDelta[e.ereignis_id]; if (typeof dl !== "number" || !dl) return null;
      var k = basis("bestandskorrektur", p.stand || e.zeit_ereignis, p.ausgabestelle_id);
      k.gutschein_id = null; k.papierkarte_id = null; k.haushalt_id = null; k.periode_id = null;
      k.positionen = [{ artikel_id: p.artikel_id, menge: dl, einheit: p.einheit }]; k.demo = false; return k;
    }
    return null;
  }
  function abgleichLesen() {
    var d = ladeJson(ABGLEICH_SPEICHER, null);
    return d && d.schema === ABGLEICH_SCHEMA && Array.isArray(d.ereignisse) ? d : { schema: ABGLEICH_SCHEMA, version: ABGLEICH_VERSION, aktualisiert: null, ereignisse: [] };
  }
  function abgleichSchreiben() { abgleichLokal(); serverPlanen(); netz(); }
  function abgleichLokal() {
    if (!zustand) return;
    try {
      var d = abgleichLesen(), da = {}, neu = [];
      d.ereignisse.forEach(function (x) { da[x.ereignis_id] = true; if (x.typ === "ausgabe" && x.buchung_id && x.papierkarte_id && !gescanntJeBuchung[x.buchung_id]) gescanntJeBuchung[x.buchung_id] = x.papierkarte_id; });
      ereignisse.forEach(function (e) {
        if (da[e.ereignis_id] || gemeinsamIds[e.ereignis_id] || e.quelle_system !== R.QUELLE) return;
        var x = abgleichEintrag(e); if (!x) return;
        // feste Kasse nur bei neuen Buchungen aus der laufenden Schicht, bei übernommenen Altbuchungen null
        if (schicht && x.ausgabestelle_id === schicht.ast && Date.parse(x.zeit) >= Date.parse(schicht.beginn)) x.kasse = KASSE;
        da[e.ereignis_id] = true; neu.push(x);
      });
      if (!neu.length) return;
      d.version = ABGLEICH_VERSION; d.aktualisiert = K.zeitBerlin(); d.ereignisse = d.ereignisse.concat(neu);
      localStorage.setItem(ABGLEICH_SPEICHER, JSON.stringify(d));
      if (typeof BroadcastChannel === "function") {
        abgleichKanal = abgleichKanal || new BroadcastChannel(ABGLEICH_KANAL);
        abgleichKanal.postMessage({ schema: ABGLEICH_SCHEMA, version: ABGLEICH_VERSION, schluessel: ABGLEICH_SPEICHER, neu: neu, anzahl: d.ereignisse.length });
      }
    } catch (err) { /* Speicher voll o. Ä.: Retail bucht trotzdem weiter */ }
  }

  /* ---------- Abgleich Retail → Demo-Server (Vertrag: ../data/ABGLEICH-SERVER.md) ----------
     Die noch nicht bestätigten Einträge aus ABGLEICH_SPEICHER gehen unverändert (gleiches Format, keine neuen Felder) per
     POST an den Demo-Server. Bestätigt sind „angenommen“ und „doppelt“. Der Bestätigungsstand liegt getrennt in SERVER_ZUSTAND,
     nicht in den Einträgen. Ohne Verbindung bleibt alles wie bisher im Browser (localStorage, BroadcastChannel); gesendet wird
     erneut beim Start, bei „online“, bei „focus“ und zeitgesteuert. Erneutes Senden ist wegen ereignis_id unschädlich.
     Aktiv auf https://foodallo.github.io und auf jedem anderen ausgelieferten Host (Demo-Server selbst, gleicher Ursprung), sonst (localhost, Datei) nur mit localStorage foodallo.abgleich.server.test = 1.
     Adressen stehen nur in SERVER_NEU und SERVER_URL. */
  var SERVER_NEU = "https://demo.foodallo.com";         // Hauptadresse des Demo-Servers (eigener DNS-Name)
  var SERVER_URL = "https://128-140-40-181.sslip.io";   // bisherige Adresse; von github.io aus noch genutzt, bis SERVER_NEU gültiges Zertifikat und CORS für github.io hat
  var SERVER_NEU_FREIGEGEBEN = true;                     // true: https://demo.foodallo.com/v1/status liefert gültiges Zertifikat (Let's Encrypt, geprüft 7.12. 22:06) und CORS für https://foodallo.github.io
  var SERVER_HERKUNFT = "https://foodallo.github.io", SERVER_TEST = "foodallo.abgleich.server.test";
  var SERVER_ZUSTAND = "foodallo.abgleich.retail.server.v1";
  var SERVER_STAPEL = 100, SERVER_TAKT = 60000, SERVER_PAUSE_MIN = 30000, SERVER_PAUSE_MAX = 900000, SERVER_ZEITLIMIT = 15000;
  var resetEpoche = 0;   // zählt Demo-Zurücksetzungen: Antworten aus einer früheren Epoche werden verworfen
  var GEN_KOPF = "X-FoodAllo-Generation";
  var srv = { aktiv: false, laeuft: false, pause: 0, stufe: 0, stapel: SERVER_STAPEL, gesperrt: null, plan: null, timer: null };
  function srvZustand() {
    var z = ladeJson(SERVER_ZUSTAND, null);
    if (!z || typeof z !== "object") z = {};
    z.bestaetigt = z.bestaetigt && typeof z.bestaetigt === "object" ? z.bestaetigt : {};
    z.abgelehnt = z.abgelehnt && typeof z.abgelehnt === "object" ? z.abgelehnt : {};
    return z;
  }
  function srvSpeichern(z) { try { localStorage.setItem(SERVER_ZUSTAND, JSON.stringify(z)); } catch (e) { /* Speicher voll: später erneut senden ist unschädlich */ } }
  function srvOffen(z) {
    return abgleichLesen().ereignisse.filter(function (x) { return x && x.ereignis_id && !z.bestaetigt[x.ereignis_id] && !z.abgelehnt[x.ereignis_id]; });
  }
  /* ---------- Demo-Zurücksetzung auf dem Server (Vertrag: ABGLEICH-SERVER.md, „Demowerte zurücksetzen“) ----------
     GET /v1/status liefert „generation“ (ganze Zahl ab 1). Die zuletzt gesehene Generation liegt in SERVER_ZUSTAND (je Sprache ein eigener Schlüssel).
     Erste gesehene Generation = Ausgangswert, es wird nichts verworfen; fehlt „generation“ (älterer Server), wird nichts verworfen.
     Nur wenn eine gespeicherte Generation vorhanden ist und der Server eine andere meldet (oder POST mit 409 antwortet), werden eigene Buchungen,
     Warteschlange, Bestätigungsstand und Zwischenspeicher dieser Sprache verworfen und neu ab seit=0 gelesen. Alte Buchungen werden nie erneut gesendet. */
  function istGen(g) { return typeof g === "number" && isFinite(g) && g >= 1 && Math.floor(g) === g; }
  function srvGeneration() { var g = srvZustand().generation; return istGen(g) ? g : null; }
  function generationPruefen(g) {   // true, wenn dadurch zurückgesetzt wurde
    if (!istGen(g)) return false;
    var z = srvZustand();
    if (!istGen(z.generation)) { z.generation = g; srvSpeichern(z); return false; }
    if (z.generation === g) return false;
    demoZuruecksetzen(g); return true;
  }
  function demoZuruecksetzen(neueGen) {
    resetEpoche++;
    if (srv.plan) { clearTimeout(srv.plan); srv.plan = null; }
    srv.laeuft = false; srv.pause = 0; srv.stufe = 0; srv.stapel = SERVER_STAPEL; srv.gesperrt = null;
    var z = { bestaetigt: {}, abgelehnt: {} }; if (istGen(neueGen)) z.generation = neueGen;
    try { localStorage.removeItem(ABGLEICH_SPEICHER); localStorage.removeItem(EXPORTIERT); localStorage.removeItem(ABGLEICH); } catch (e) { /* ohne Speicher */ }
    srvSpeichern(z);
    if (KS) KS.zuruecksetzen();
    vsZuruecksetzen();
    ereignisse = []; gescanntJeBuchung = {}; fremd.fehlerZeit = 0; fremd.pause = 0; fremd.laeuft = null; fremd.statusPruefung = 0;
    fremdZuruecksetzen();
    vorgang = null; rezeptVorgang = null; wePositionen = []; weArtikel = null; korrektur = null; stornoBuchung = null;
    try { localStorage.setItem(SPEICHER, "[]"); } catch (e) { /* ohne Speicher */ }
    if (zustand) neuBerechnen();
    var ep = resetEpoche;
    var hinweis = $("demo-reset");
    if (hinweis) { hinweis.hidden = false; hinweis.textContent = "Die Demodaten auf dem Server wurden zurückgesetzt. Lokale Buchungen dieses Geräts wurden verworfen."; setTimeout(function () { if (ep === resetEpoche) hinweis.hidden = true; }, 20000); }
    var fertig = function () {
      if (ep !== resetEpoche || !zustand) return;
      if (fremd.ereignisse.length) neuBerechnen();
      if (schicht) { kopf(); if (!$("s-schicht").hidden) { /* Schichtbeginn bleibt */ } else geh("start", true); }
      srvAnzeige(); fremdHolen();
    };
    if (!zustand) return;
    startbestandSicherstellen().then(function () { return abgleichen(true); }).then(fertig, fertig);
    if (schicht) { kopf(); if ($("s-schicht").hidden) geh("start", true); }
  }
  function srvAnzeige() {
    netz();
    var el = $("e-server"); if (!el) return;
    if (!srv.aktiv) { el.textContent = ""; return; }
    var z = srvZustand(), off = srvOffen(z).length, best = Object.keys(z.bestaetigt).length, abg = Object.keys(z.abgelehnt).length;
    el.textContent = "Gemeinsamer Abgleich (Demo-Server): " + best + " bestätigt, " + off + " offen" + (abg ? ", " + abg + " abgelehnt" : "") +
      (srv.gesperrt ? ". Senden pausiert bis zum Neuladen (Antwort " + srv.gesperrt + ")." : (off && navigator.onLine === false ? ". Wird gesendet, sobald das Gerät wieder online ist." : ".")) +
      " Andere Geräte: " + fremd.zaehlt + " Einlösung(en) berücksichtigt" + (fremd.aktualisiert ? ", Stand " + uhrzeit(fremd.aktualisiert) : "") + "." +
      (fremd.ueberzogen.length ? " Achtung: " + fremd.ueberzogen.length + " Position(en) wurden auf mehreren Geräten ohne Verbindung überzogen eingelöst (zur Klärung markiert)." : "");
  }
  function srvPause(retryAfter) {
    srv.stufe = Math.min(srv.stufe + 1, 10);
    var ms = Math.min(SERVER_PAUSE_MAX, SERVER_PAUSE_MIN * Math.pow(2, srv.stufe - 1));
    if (retryAfter && isFinite(Number(retryAfter))) ms = Math.min(SERVER_PAUSE_MAX, Math.max(ms, Number(retryAfter) * 1000));
    srv.pause = Date.now() + ms; srvAnzeige();
  }
  function srvAntwort(a, stapel) {
    var s = a.status, z, ids = {}, n = 0;
    if (s === 409 && a.json && typeof a.json === "object" && a.json.fehler === "generation") {   // Server wurde zurückgesetzt: nichts erneut senden
      var gen = istGen(a.json.generation) ? a.json.generation : null;
      if (gen !== null && srvGeneration() === gen) { srvPause(null); return; }   // schon auf diesem Stand: nicht in Schleife senden
      demoZuruecksetzen(gen); return;
    }
    z = srvZustand();
    stapel.forEach(function (x) { ids[x.ereignis_id] = true; });
    if ((s === 200 || s === 207 || s === 422) && a.json && typeof a.json === "object") {
      (Array.isArray(a.json.angenommen) ? a.json.angenommen : []).concat(Array.isArray(a.json.doppelt) ? a.json.doppelt : []).forEach(function (id) {
        if (ids[id] && !z.bestaetigt[id]) { z.bestaetigt[id] = 1; n++; }
      });
      (Array.isArray(a.json.abgelehnt) ? a.json.abgelehnt : []).forEach(function (o) {
        if (o && ids[o.ereignis_id] && !z.bestaetigt[o.ereignis_id]) { z.abgelehnt[o.ereignis_id] = { grund: String(o.grund || "abgelehnt").slice(0, 200), status: s, zeit: K.zeitBerlin() }; n++; }
      });
      srvSpeichern(z);
      if (n === 0) { srvPause(null); return; }                     // Antwort ohne verwertbares Ergebnis: nicht in Schleife senden
      srv.stufe = 0; srv.pause = 0; srvAnzeige();
      if (n < stapel.length) srvPause(null); else setTimeout(function () { serverSenden("weiter"); }, 0);
      return;
    }
    if (s === 413 || s === 400) {
      if (stapel.length > 1) { srv.stapel = Math.max(1, Math.floor(stapel.length / 2)); setTimeout(function () { serverSenden("weiter"); }, 0); return; }
      srv.gesperrt = s; srvAnzeige(); return;                      // einzelner Eintrag abgewiesen: nicht endlos wiederholen
    }
    if (s === 403 || s === 415 || (s >= 400 && s < 500 && s !== 429)) { srv.gesperrt = s; srvAnzeige(); return; }
    srvPause(a.retry);                                             // 429, 507, 5xx: Rückstau
  }
  function serverSenden(grund) {
    if (!srv.aktiv || srv.laeuft || srv.gesperrt) return;
    if (grund === "online") { srv.pause = 0; srv.stufe = 0; }
    if (Date.now() < srv.pause || navigator.onLine === false) { srvAnzeige(); return; }
    var z = srvZustand(), offen = srvOffen(z);
    if (!offen.length) { srvAnzeige(); return; }
    var stapel = offen.slice(0, srv.stapel), ctl = typeof AbortController === "function" ? new AbortController() : null, t = null;
    srv.laeuft = true;
    var ep = resetEpoche, gen = srvGeneration(), kopfZeilen = { "Content-Type": "application/json" };
    if (gen !== null) kopfZeilen[GEN_KOPF] = String(gen);
    if (ctl) t = setTimeout(function () { ctl.abort(); }, SERVER_ZEITLIMIT);
    fetch(serverBasis() + "/v1/ereignisse", {
      method: "POST", headers: kopfZeilen, cache: "no-store", credentials: "omit", signal: ctl ? ctl.signal : undefined,
      body: JSON.stringify({ schema: ABGLEICH_SCHEMA, version: ABGLEICH_VERSION, ereignisse: stapel })
    }).then(function (r) {
      return r.text().then(function (txt) { var j = null; try { j = JSON.parse(txt); } catch (e) { j = null; } return { status: r.status, json: j, retry: r.headers.get("Retry-After") }; });
    }).then(function (a) { clearTimeout(t); if (ep !== resetEpoche) return; srv.laeuft = false; srvAntwort(a, stapel); },
      function () { clearTimeout(t); if (ep !== resetEpoche) return; srv.laeuft = false; srvPause(null); });
  }
  function serverPlanen() {   // nach neuen Einträgen kurz bündeln, dann senden
    if (!srv.aktiv || srv.plan) return;
    srv.plan = setTimeout(function () { srv.plan = null; serverSenden("neu"); }, 300);
  }
  /* Auf jedem Host außer foodallo.github.io (Demo-Server unter demo.foodallo.com oder sslip.io, unter /de/ oder alten Pfaden) geht der Abgleich
     über relative Adressen /v1/ zum gleichen Ursprung (kein CORS nötig, keine Weiterleitung über einen anderen Host).
     Auf foodallo.github.io und localhost (Testschalter) die volle Adresse: SERVER_NEU, sobald freigegeben, sonst SERVER_URL. */
  function istLokalerHost() { var h = window.location.hostname; return window.location.protocol === "file:" || h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1" || /\.localhost$/.test(h); }
  /* github.io: neue Hauptadresse, sobald freigegeben. localhost mit Testschalter: weiterhin die bisherige Adresse (Tests fangen diese ab, nie das Netz). */
  function serverFernZiel() { return SERVER_NEU_FREIGEGEBEN && window.location.origin === SERVER_HERKUNFT ? SERVER_NEU : SERVER_URL; }
  function serverBasis() {
    var o = window.location.origin;
    if (o === SERVER_HERKUNFT || istLokalerHost()) return serverFernZiel();
    return "";
  }
  function serverAktivSetzen() {
    try {
      var test = localStorage.getItem(SERVER_TEST) === "1";
      srv.aktiv = istLokalerHost() ? test : true;   // ausgelieferte Hosts immer; localhost/Datei nur mit Testschalter
    } catch (e) { srv.aktiv = false; }
    if (typeof fetch !== "function") srv.aktiv = false;
  }
  function serverStart() {
    if (!srv.aktiv) return;
    window.addEventListener("online", function () { serverSenden("online"); vsSenden(); fremdHolen(); srvAnzeige(); });
    window.addEventListener("offline", function () { srvAnzeige(); fremdAnzeige(); });
    window.addEventListener("focus", function () { serverSenden("focus"); vsSenden(); fremdHolen(); });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) fremdHolen(); });
    srv.timer = setInterval(function () { serverSenden("takt"); vsSenden(); }, SERVER_TAKT);
    fremd.timer = setInterval(function () { if (!document.hidden) fremdHolen(); }, FREMD_TAKT);
    serverSenden("start"); vsSenden(); fremdHolen();
  }

  /* ---------- Einlösungen anderer Geräte (GET /v1/ereignisse?seit=N) ----------
     Fremde Einträge (Ausgabe und Storno anderer Geräte) liegen getrennt in FREMD_SPEICHER mit dem Lesestand „seit“. Sie werden nie in
     ABGLEICH_SPEICHER geschrieben und nie gesendet. Eigene Einträge (gleiche ereignis_id, gleiche buchung_id) zählen nicht doppelt.
     Sie mindern nur die Restmengen der Gutscheine (Überlagerung nach dem Nachspielen, Funktion fremdAnwenden). Der Server ist nie
     Voraussetzung: vor einer Einlösung wird höchstens FREMD_ZEITLIMIT_KURZ gewartet, danach gilt der zuletzt bekannte Stand. */
  var FREMD_SPEICHER = "foodallo.abgleich.retail.fremd.v1", FREMD_SCHEMA = "foodallo.abgleich.retail.fremd";
  var FREMD_TAKT = 20000, FREMD_ZEITLIMIT = 6000, FREMD_ZEITLIMIT_KURZ = 1800, FREMD_SEITEN = 10, FREMD_SPERRE = 15000, FREMD_RESET_PRUEFUNG = 300000;
  var fremd = { seit: 0, aktualisiert: null, ereignisse: [], ids: {}, laeuft: null, fehlerZeit: 0, pause: 0, letzteOk: 0, statusPruefung: 0, ueberzogen: [], zaehlt: 0, timer: null };
  function fremdLaden() {
    fremd.seit = 0; fremd.aktualisiert = null; fremd.ereignisse = []; fremd.ids = {};
    if (!srv.aktiv) return;
    var d = ladeJson(FREMD_SPEICHER, null);
    if (!d || d.schema !== FREMD_SCHEMA || !Array.isArray(d.ereignisse)) return;
    fremd.seit = d.typen === 2 ? Math.max(0, Number(d.seit) || 0) : 0; fremd.aktualisiert = d.aktualisiert || null; fremd.ereignisse = d.ereignisse;   // ohne Marke „typen“: alter Zwischenspeicher kennt keine Wareneingänge, neu ab 0 lesen
    d.ereignisse.forEach(function (x) { if (x && x.ereignis_id) fremd.ids[x.ereignis_id] = true; });
  }
  function fremdSpeichern() {
    try { localStorage.setItem(FREMD_SPEICHER, JSON.stringify({ schema: FREMD_SCHEMA, version: 1, typen: 2, seit: fremd.seit, aktualisiert: fremd.aktualisiert, ereignisse: fremd.ereignisse })); } catch (e) { /* Speicher voll: Lesestand bleibt im Arbeitsspeicher */ }
  }
  function fremdZuruecksetzen() { fremd.seit = 0; fremd.ereignisse = []; fremd.ids = {}; fremd.aktualisiert = null; fremdSpeichern(); }
  function fremdKompakt(x) {
    var o = { ereignis_id: x.ereignis_id, typ: x.typ, zeit: x.zeit, ausgabestelle_id: x.ausgabestelle_id || null, buchung_id: x.buchung_id,
      gutschein_id: x.gutschein_id || null, papierkarte_id: x.papierkarte_id || null, haushalt_id: x.haushalt_id || null, periode_id: x.periode_id || null,
      quelle: x.quelle || null, positionen: (Array.isArray(x.positionen) ? x.positionen : []).map(function (q) { return { artikel_id: q.artikel_id, menge: Number(q.menge), einheit: q.einheit || null }; }) };
    if (x.storno_von) o.storno_von = x.storno_von;
    if (x.alias_von) o.alias_von = x.alias_von;
    return o;
  }
  function fremdAufnehmen(d) {   // true, wenn neue fremde Einträge dazukamen
    var eigene = {}, neu = false;
    abgleichLesen().ereignisse.forEach(function (x) { if (x && x.ereignis_id) eigene[x.ereignis_id] = true; });
    d.ereignisse.forEach(function (x) {
      if (!x || typeof x !== "object" || typeof x.ereignis_id !== "string" || fremd.ids[x.ereignis_id] || eigene[x.ereignis_id] || gemeinsamIds[x.ereignis_id]) return;
      if (!(((x.typ === "ausgabe" || x.typ === "storno") && typeof x.buchung_id === "string") || ((x.typ === "wareneingang" || x.typ === "bestandskorrektur") && typeof x.ausgabestelle_id === "string"))) return;
      fremd.ids[x.ereignis_id] = true; fremd.ereignisse.push(fremdKompakt(x)); neu = true;
    });
    return neu;
  }
  /* Desktop-Gutscheinnummer (Meier -000229) -> Gutschein der Retail App desselben Haushalts */
  function fremdDesktopZiel(st, x) {
    if (!x.gutschein_id) return null;
    for (var i = 0; i < fremdKarten.length; i++) {
      var e = fremdKarten[i];
      if (e.art !== "regulaer" || !e.desktop_gutschein_id || wocheText(e.desktop_gutschein_id) !== x.gutschein_id) continue;
      if (x.haushalt_id && x.haushalt_id !== e.haushalt_id) return null;
      var z = zielGutschein(e); return z && st.gutscheine[z] ? st.gutscheine[z] : null;
    }
    return null;
  }
  function fremdGutschein(st, x) {
    if (x.gutschein_id && st.gutscheine[x.gutschein_id]) {
      var direkt = st.gutscheine[x.gutschein_id];
      // Gleicher Gutschein, aber anderer Haushalt im Eintrag (z. B. FA-V-…-000123 gehört im gemeinsamen Log zu Meier, in den Logs von Desktop/Customer zu
      // Haushalt 000014): dann entscheidet der Haushalt, nie die Gutscheinnummer allein
      if (!x.haushalt_id || !direkt.haushalt_id || x.haushalt_id === direkt.haushalt_id) return direkt;
    }
    var dz = fremdDesktopZiel(st, x); if (dz) return dz;
    if (!x.periode_id) return null;
    var kand = Object.keys(st.gutscheine).map(function (k) { return st.gutscheine[k]; }).filter(function (g) { return g.periode_id === x.periode_id; });
    var pk = kand.filter(function (g) { return g.papierkarte_id && (g.papierkarte_id === x.papierkarte_id || g.papierkarte_id === x.alias_von) && (!x.haushalt_id || !g.haushalt_id || x.haushalt_id === g.haushalt_id); });
    if (pk.length === 1) return pk[0];
    var hh = kand.filter(function (g) {
      return x.haushalt_id && g.haushalt_id === x.haushalt_id && (x.positionen || []).every(function (q) { return !!K.position(g, q.artikel_id); });
    });
    return hh.length === 1 ? hh[0] : null;
  }
  /* Überlagerung: fremde Ausgaben (ohne Storno, ohne eigene Buchungen) mindern den Gutscheinrest. Rest unter 0 (Einlösung auf zwei Geräten
     ohne Verbindung): Rest 0 und Eintrag in fremd.ueberzogen (Markierung in der Oberfläche); die Menge selbst bleibt als eingelöst gezählt. */
  function fremdAnwenden(st) {
    fremd.ueberzogen = []; fremd.zaehlt = 0;
    if (!srv.aktiv || !fremd.ereignisse.length) return;
    var storniert = {}, beruehrt = {};
    fremd.ereignisse.forEach(function (x) { if (x.typ === "storno") storniert[x.storno_von || x.buchung_id] = true; });
    fremd.ereignisse.forEach(function (x) {
      if (x.typ !== "ausgabe" || storniert[x.buchung_id] || st.buchungen[x.buchung_id]) return;
      var g = fremdGutschein(st, x), treffer = false;
      if (!g) return;
      (x.positionen || []).forEach(function (q) {
        var pos = K.position(g, q.artikel_id), m = Number(q.menge);
        if (!pos || pos.rest === null || !(m > 0)) return;
        pos.eingeloest = K.r3(pos.eingeloest + m); pos.rest = K.r3(pos.rest - m); treffer = true;
      });
      if (treffer) { fremd.zaehlt++; beruehrt[g.gutschein_id] = true; }
    });
    Object.keys(beruehrt).forEach(function (gid) {
      var g = st.gutscheine[gid];
      g.positionen.forEach(function (q) { if (q.rest !== null && q.rest < -0.0005) { fremd.ueberzogen.push({ gutschein_id: gid, artikel_id: q.artikel_id, menge: K.r3(-q.rest) }); q.rest = 0; } });
      g.status = K.gutscheinStatus(g);
    });
  }
  function fremdAnzeige() {
    var el = $("fremd-stand"); if (!el) return;
    var alt = !!fremd.fehlerZeit || navigator.onLine === false;
    if (!srv.aktiv || !alt) { el.hidden = true; el.textContent = ""; }
    else { el.hidden = false; el.textContent = fremd.aktualisiert ? "Stand von " + uhrzeit(fremd.aktualisiert) + " (Einlösungen anderer Geräte)" : "Stand: noch kein Abgleich mit anderen Geräten"; }
    srvAnzeige();
  }
  function fremdSeite(grenze) {
    var ctl = typeof AbortController === "function" ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, grenze) : null;
    return fetch(serverBasis() + "/v1/ereignisse?seit=" + fremd.seit, { cache: "no-store", credentials: "omit", signal: ctl ? ctl.signal : undefined }).then(function (r) {
      if (r.status === 429) fremd.pause = Date.now() + 60000;
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (d) {
      clearTimeout(t);
      if (!d || d.schema !== ABGLEICH_SCHEMA || d.version !== ABGLEICH_VERSION || !Array.isArray(d.ereignisse) || typeof d.stand !== "number") throw new Error("Format");
      return d;
    }, function (e) { clearTimeout(t); throw e; });
  }
  /* Vor jedem Lesen: GET /v1/status. Neue Generation = Demo-Zurücksetzung (siehe oben). Ohne „generation“ (älterer Server): Stand kleiner als der
     eigene Lesestand = Datenbank zurückgesetzt, dann nur der Zwischenspeicher (wie bisher). */
  function fremdStatusPruefen(grenze) {
    fremd.statusPruefung = Date.now();
    var ctl = typeof AbortController === "function" ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, grenze) : null;
    return fetch(serverBasis() + "/v1/status", { cache: "no-store", credentials: "omit", signal: ctl ? ctl.signal : undefined }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        clearTimeout(t);
        if (!d || typeof d !== "object") return false;
        if (istGen(d.generation)) { if (generationPruefen(d.generation)) return true; }
        if (typeof d.stand === "number" && fremd.seit && d.stand < fremd.seit) { fremdZuruecksetzen(); return true; }
        return false;
      }, function () { clearTimeout(t); return false; });
  }
  function fremdLauf(grenze) {
    var seiten = 0, geaendert = false, ep = resetEpoche;
    function weiter() {
      return fremdSeite(grenze).then(function (d) {
        if (ep !== resetEpoche) throw new Error("Zurückgesetzt");   // Antwort gehört zur Zeit vor einer Demo-Zurücksetzung
        if (fremdAufnehmen(d)) geaendert = true;
        if (d.stand > fremd.seit) fremd.seit = d.stand;
        fremd.aktualisiert = K.zeitBerlin(); fremdSpeichern();
        if (d.weitere && ++seiten < FREMD_SEITEN) return weiter();
      });
    }
    return fremdStatusPruefen(grenze).then(function (zurueck) { ep = resetEpoche; if (zurueck) geaendert = true; return weiter(); }).then(function () {
      fremd.fehlerZeit = 0; fremd.letzteOk = Date.now();
      if (geaendert && zustand) neuBerechnen();
      fremdAnzeige(); return { ok: true, geaendert: geaendert };
    }, function () {
      if (ep !== resetEpoche) return { ok: false, zurueckgesetzt: true };
      fremd.fehlerZeit = Date.now();
      if (geaendert && zustand) neuBerechnen();
      fremdAnzeige(); return { ok: false };
    });
  }
  /* Einlesen: grenze = Zeitlimit des Abrufs, kurz = true: höchstens FREMD_ZEITLIMIT_KURZ warten (vor einer Einlösung) */
  function fremdHolen(kurz) {
    if (!srv.aktiv) return Promise.resolve({ ok: false, aus: true });
    if (navigator.onLine === false) { fremdAnzeige(); return Promise.resolve({ ok: false }); }
    if (!fremd.laeuft && Date.now() < fremd.pause) return Promise.resolve({ ok: false });
    if (!fremd.laeuft) {
      var lauf = fremdLauf(kurz ? FREMD_ZEITLIMIT_KURZ : FREMD_ZEITLIMIT).then(function (r) { if (fremd.laeuft === lauf) fremd.laeuft = null; return r; }, function () { if (fremd.laeuft === lauf) fremd.laeuft = null; return { ok: false }; });
      fremd.laeuft = lauf;
    }
    if (!kurz) return fremd.laeuft;
    return Promise.race([fremd.laeuft, new Promise(function (res) { setTimeout(function () { res({ ok: false, zeit: true }); }, FREMD_ZEITLIMIT_KURZ); })]);
  }
  /* Vor jeder Einlösung (Karte erkannt, vor dem Buchen): aktuellen Stand holen, nie länger als FREMD_ZEITLIMIT_KURZ warten. Antwortet immer. */
  function vorEinloesung(nurWennAlt) {
    if (!srv.aktiv || navigator.onLine === false) { fremdAnzeige(); return Promise.resolve({ ok: false }); }
    if (fremd.fehlerZeit && Date.now() - fremd.fehlerZeit < FREMD_SPERRE) return Promise.resolve({ ok: false });   // Server gerade nicht erreichbar: letzter Stand
    if (nurWennAlt && Date.now() - fremd.letzteOk < 5000) return Promise.resolve({ ok: true });
    return fremdHolen(true).then(function (r) { if (!r.ok && !r.aus && !fremd.fehlerZeit) fremd.fehlerZeit = Date.now(); fremdAnzeige(); return r; });   // Zeitlimit: weiter mit letztem Stand, Hinweis zeigen
  }

  /* ---------- Demonstrationskarte Familie Becker ---------- */
  /* Montag der laufenden Woche nach dem Kalenderdatum in Europe/Berlin, als JJJJMMTT */
  function montagBerlin(jetzt) {
    var t = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(jetzt || Date.now()));
    var d = new Date(Date.UTC(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1, Number(t.slice(8, 10))));
    d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
    return d.toISOString().slice(0, 10).replace(/-/g, "");
  }
  /* Wochensprung (Entscheidung David, 27.11.2026: „alle Systeme springen in die aktuelle Woche“). Die Demodaten (Gutscheine aus
     daten/demo-gutscheine.json, Ereignisse aus ../data/ereignislog.jsonl und daten/anfangsbestand.jsonl) sind für die Woche ab
     Montag 16.11.2026 geschrieben. Beim Laden werden sie – nur im Speicher, die Dateien bleiben unverändert – um ganze Wochen in die
     laufende Woche Mo–So (Europe/Berlin) verschoben: Versatz = Montag der laufenden Woche − 16.11.2026.
     Regel: FA-PER-20261116 → FA-PER-<Montag>, FA-V-20261116-NNNNNN → FA-V-<Montag>-NNNNNN, Zeitstempel 16.–22.11.2026 → gleiche Uhrzeit
     am entsprechenden Tag der laufenden Woche (UTC-Versatz neu für Europe/Berlin). Gleiches Schema wie Customer (js/woche.js) und
     Desktop (assets/woche.js): nur das Datum in FA-PER-/FA-V- wird ersetzt, die laufende Nummer bleibt; FA-PK/FA-HH/FA-P/FA-R bleiben. */
  var BASIS_MONTAG = "20261116";
  function utcTag(s) { return Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8))); }
  function wochenVersatzTage(jetzt) { return Math.round((utcTag(montagBerlin(jetzt)) - utcTag(BASIS_MONTAG)) / 864e5); }
  function zwei(n) { return (n < 10 ? "0" : "") + n; }
  function berlinVersatz(d) {
    try {
      var t = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", timeZoneName: "longOffset" }).formatToParts(d)
        .filter(function (x) { return x.type === "timeZoneName"; })[0].value, m = /GMT([+-]\d{2}:\d{2})/.exec(t);
      return m ? m[1] : "+00:00";
    } catch (e) { return null; }
  }
  function wocheText(text, jetzt) {
    var tage = wochenVersatzTage(jetzt); if (!tage) return text;
    var mo = montagBerlin(jetzt);
    return String(text).replace(/FA-(PER|V)-20261116/g, function (_, a) { return "FA-" + a + "-" + mo; })
      .replace(/2026-11-(1[6-9]|2[0-2])T(\d{2}):(\d{2}):(\d{2})(\.\d+)?([+-]\d{2}:\d{2}|Z)/g, function (_, tag, hh, mi, ss, ms, off) {
        var d = new Date(Date.UTC(2026, 10, Number(tag) + tage)), y = d.getUTCFullYear(), mo2 = d.getUTCMonth() + 1, t = d.getUTCDate();
        if (off !== "Z") { var neu = berlinVersatz(new Date(Date.UTC(y, mo2 - 1, t, Number(hh) - 1, Number(mi)))); if (neu) off = neu; }
        return y + "-" + zwei(mo2) + "-" + zwei(t) + "T" + hh + ":" + mi + ":" + ss + (ms || "") + off;
      });
  }
  function inLaufendeWoche(obj) { return wochenVersatzTage() ? JSON.parse(wocheText(JSON.stringify(obj))) : obj; }
  /* Aus der Demo-Datei einen Gutschein der laufenden Woche (Papierweg) und die bestätigten Personen bilden */
  function baueDemo(d) {
    if (!d || !/^FA-PK-\d{8}-\d{6}$/.test(d.papierkarte_id || "") || !/^FA-HH-\d{8}-\d{6}$/.test(d.haushalt_id || "")) return null;
    var personen = (d.personen || (d.haushalt && d.haushalt.personen) || []).filter(function (p) { return p && p.person_id; });
    if (!personen.length) return null;
    var mo = montagBerlin(), n = personen.length, mengen = {}, reihe = [];
    (d.positionen || []).forEach(function (p) {
      var m = p.menge != null ? p.menge : (p.zugeteilt_max != null ? p.zugeteilt_max : p.rest);
      if (p.artikel_id && m != null && isFinite(Number(m))) { if (!(p.artikel_id in mengen)) reihe.push(p.artikel_id); mengen[p.artikel_id] = Number(m); }
    });
    if (!reihe.length) stamm.artikel.forEach(function (a) {
      if (a.periode_basis_vorschlag && !a.nur_bei_stoerung && !a.rezeptpflicht) { reihe.push(a.artikel_id); mengen[a.artikel_id] = K.r3(a.periode_basis_vorschlag * n); }
    });
    var g = { gutschein_id: "FA-V-" + mo + "-" + d.haushalt_id.slice(-6), periode_id: "FA-PER-" + mo, bezug: "haushalt", person_id: null,
      haushalt_id: d.haushalt_id, kanal: "papier", status: "ausgestellt", papierkarte_id: d.papierkarte_id, ausstellungsort: "FA-AUTH-FROHBURG-MELDEBEHOERDE",
      positionen: reihe.map(function (k) { var m = mengen[k]; return { artikel_id: k, bedarf: m, basiskontingent: m, zugeteilt_max: m, eingeloest: 0, rest: m, personen_anzahl: n }; }) };
    return {
      gutschein: g, gutschein_id: g.gutschein_id, periode_id: g.periode_id,
      ausgabestellen: (d.ausgabestellen && d.ausgabestellen.length ? d.ausgabestellen : [DEMO_AST]).slice(),
      personen: personen.map(function (p) { return { person_id: p.person_id, haushalt_id: d.haushalt_id, verifikation: p.verifikation || { status: "bestaetigt", verfahren: "synthetisch" } }; }),
      namen: personen.map(function (p) { return { person_id: p.person_id, vornamen: p.vornamen || p.vorname || "", familienname: p.familienname || p.nachname || d.familie || "" }; })
    };
  }
  /* Ereignisse in normale und Demo-Ereignisse (Einlösungen auf die Demo-Karte FA-V-…-900001 und deren Stornos) trennen */
  function teileDemo(liste) {
    var t = { normal: [], demo: [], buchungen: {} };
    (liste || []).forEach(function (e) {
      var p = e.payload || {}, b = p.ausgabebuchung;
      var ist = (e.typ === "REDEMPTION_POSTED" && b && istDemoGutschein(b.gutschein_id)) || (e.typ === "REDEMPTION_REVERSED" && !!t.buchungen[p.buchung_id]) ||
        (e.typ === "STOCK_RECEIPT_POSTED" && p.wareneingang && istDemoBestand(p.wareneingang.lieferhinweis)) ||
        (e.typ === "STOCK_ADJUSTED" && istDemoBestand(p.begruendung));
      if (ist && b) t.buchungen[b.buchung_id] = true;
      (ist ? t.demo : t.normal).push(e);
    });
    return t;
  }
  function wocheAb() { var m = /(\d{4})(\d{2})(\d{2})$/.exec(montagBerlin()); return ", Woche ab " + m[3] + "." + m[2] + "." + m[1]; }
  function demoBestandHinweis() { var m = /(\d{4})(\d{2})(\d{2})$/.exec(demo.periode_id); return DEMO_BESTAND + ", Woche ab " + m[3] + "." + m[2] + "." + m[1]; }
  function kartenBestandHinweis() { return DEMO_BESTAND_KARTEN + wocheAb(); }
  function aktuellerHinweis(t) { return (demo && t === demoBestandHinweis()) || (fremdKarten.length && t === kartenBestandHinweis()); }
  /* Demo-Einlösungen und Demo-Anfangsbestand früherer Wochen verwerfen: am Montag ist die Karte wieder voll */
  function ohneAlteDemo(liste) {
    var alt = {};
    teileDemo(liste).demo.forEach(function (e) {
      var b = e.payload.ausgabebuchung, w = e.payload.wareneingang;
      if (b && !((demo && b.gutschein_id === demo.gutschein_id) || laufzeitGutscheine[b.gutschein_id])) alt[b.buchung_id] = true;
      if (w && !aktuellerHinweis(w.lieferhinweis)) alt[e.ereignis_id] = true;
      if (e.typ === "STOCK_ADJUSTED" && !aktuellerHinweis(e.payload.begruendung)) alt[e.ereignis_id] = true;
    });
    return liste.filter(function (e) { var p = e.payload || {}, b = p.ausgabebuchung; return !alt[b ? b.buchung_id : (e.typ === "REDEMPTION_REVERSED" ? p.buchung_id : e.ereignis_id)]; });
  }
  /* Einmal je Woche: Wareneingang in Höhe der Becker-Mengen bei Netto (nur lokal, nicht im Export, im Lieferhinweis als Demo gekennzeichnet) */
  /* Einmal je Woche an jeder Ausgabestelle der Spezifikation (demo-becker.json: ausgabestellen, FA-R-…-0001 bis -0006):
     Ware in Höhe der Becker-Mengen. Mit vorhandenem Bestand als Wareneingang, sonst als Anfangsbestand. Nur lokal, nicht im
     Export, im Lieferhinweis bzw. in der Begründung als Demo gekennzeichnet. So ist die Karte überall einlösbar, wo sie gilt. */
  function demoBestandSicherstellen() {
    if (demo) bestandFuer(demoBestandHinweis(), demo.ausgabestellen, demo.gutschein.positionen);
    if (fremdKarten.length) bestandFuer(kartenBestandHinweis(), DEMO_STELLEN, kartenMengen());
  }
  /* Summe der Mengen aller zugeordneten Desktop-Karten der laufenden Woche (reguläre Karte und Zusatzkarte Trinkwasser) */
  function kartenMengen() {
    var m = {}, reihe = [];
    fremdKarten.forEach(function (e) {
      var id = zielGutschein(e), g = id && zustand.gutscheine[id]; if (!g) return;
      g.positionen.forEach(function (p) { if (!(p.zugeteilt_max > 0)) return; if (!(p.artikel_id in m)) { reihe.push(p.artikel_id); m[p.artikel_id] = 0; } m[p.artikel_id] = K.r3(m[p.artikel_id] + p.zugeteilt_max); });
    });
    return reihe.map(function (k) { return { artikel_id: k, zugeteilt_max: m[k] }; });
  }
  var DEMO_STELLEN = ["FA-R-14729140-0001", "FA-R-14729140-0002", "FA-R-14729140-0003", "FA-R-14729140-0004", "FA-R-14729140-0005", "FA-R-14729140-0006"];
  function bestandFuer(hinweis, stellen, positionen) {
    stellen.forEach(function (ast) {
      var a = zustand.ausgabestellen[ast];
      if (!a || a.abgabekanal !== "einzelhandel") return;
      positionen.forEach(function (p) {
        if (!(p.zugeteilt_max > 0) || BASIS_KEYS[ast + "|" + p.artikel_id]) return;   // Szenario-Artikel: Bestand wie Desktopversion, kein Zuschlag
        var schon = ereignisse.some(function (e) {
          var pl = e.payload || {}, w = pl.wareneingang;
          return (w && w.lieferhinweis === hinweis && w.ausgabestelle_id === ast && w.artikel_id === p.artikel_id) ||
            (e.typ === "STOCK_ADJUSTED" && pl.begruendung === hinweis && pl.ausgabestelle_id === ast && pl.artikel_id === p.artikel_id);
        });
        if (schon) return;
        var r = zustand.bestand[K.bestandId(ast, p.artikel_id)]
          ? R.erzeugeWareneingang(zustand, { ausgabestelle_id: ast, artikel_id: p.artikel_id, menge: p.zugeteilt_max, lieferhinweis: hinweis })
          : R.erzeugeBestandskorrektur(zustand, { ausgabestelle_id: ast, artikel_id: p.artikel_id, menge_neu: p.zugeteilt_max, anlass: "anfangsbestand", begruendung: hinweis });
        if (r.ok) uebernimmAlle(r.ereignisse, true);
      });
    });
  }
  /* ---------- Bestandsabgleich mit der Desktopversion (seit 20.12.2026) ----------
     Ziel: Bestand je Ausgabestelle und Artikel ist in Retail App und Desktopversion gleich.
     1. Startbestand = Szenariobestand der Desktopversion (daten/anfangsbestand.jsonl, je Ausgabestelle und Artikel). Der frühere Demo-Zuschlag
        (Wareneingang in Höhe der Kartenmengen) entfällt für diese Artikel (BASIS_KEYS), er würde den Bestand von der Desktopversion abweichen lassen.
     2. Bewegungen aller Geräte (Ausgabe, Storno, Wareneingang, Bestandskorrektur) liegen im Abgleich (Server, sonst gleicher Browser). Eigene
        Ereignisse wirken über das Nachspielen; alle übrigen Einträge des Abgleichs (andere Geräte, eigene nach „Buchungen löschen“) werden danach als
        Mengenänderung auf den Bestand gelegt (bestandUeberlagern), genau wie die Desktopversion rechnet: Bestand = Szenario + Wareneingang + Korrektur − Ausgabe
        (Storno hebt die Ausgabe auf), je Ausgabestelle und Artikel nie unter 0.
     3. Bestandskorrekturen sind Mengenänderungen (Typ „bestandskorrektur“ im Abgleich, Änderung = neu − zuvor angezeigt), sie werden nicht nachgespielt, sondern nur überlagert.
     4. Zurücksetzen der Demowerte (neue Generation): lokale Ereignisse, Abgleichspeicher und Zwischenspeicher werden verworfen, der Startbestand wird neu gelegt. */
  var BASIS_KEYS = {}, BASIS_IDS = {}, korrekturDelta = {};
  var ALT_BASIS_IDS = ["FA-E-fb12d487-0022-5c44-b752-507b38346e1a", "FA-E-fdadf1df-8a3b-5140-ba7f-d3959c1b44dc", "FA-E-86d2f9d4-6abc-5a3d-9151-2188e03d511f", "FA-E-882b19d4-c142-5a9b-afc2-a33299c40c54", "FA-E-2d1b60d7-eeb0-5d24-b6e4-2bc10c4ac1b7"];
  function basisLesen(text) {
    BASIS_KEYS = {}; BASIS_IDS = {};
    K.ausJsonl(text || "").forEach(function (e) { var p = e.payload || {}; BASIS_IDS[e.ereignis_id] = true; if (p.ausgabestelle_id && p.artikel_id) BASIS_KEYS[p.ausgabestelle_id + "|" + p.artikel_id] = true; });
  }
  function istKorrektur(e) { return !!e && e.typ === "STOCK_ADJUSTED" && !!e.payload && e.payload.anlass !== "anfangsbestand"; }
  /* Einmal beim Laden: frühere Startbestände (ohne Desktop-Szenario), Demo-Zuschläge auf Szenario-Artikel und alte, nie abgeglichene Korrekturen entfernen */
  function altesBereinigen(liste) {
    var eig = {}; abgleichLesen().ereignisse.forEach(function (x) { if (x && x.ereignis_id) eig[x.ereignis_id] = true; });
    return liste.filter(function (e) {
      var p = e.payload || {}, w = p.wareneingang;
      if (e.typ === "STOCK_ADJUSTED" && p.anlass === "anfangsbestand") {
        if (BASIS_IDS[e.ereignis_id]) return true;
        if (ALT_BASIS_IDS.indexOf(e.ereignis_id) >= 0 || (istDemoBestand(p.begruendung) && BASIS_KEYS[p.ausgabestelle_id + "|" + p.artikel_id])) return false;
        return true;
      }
      if (e.typ === "STOCK_RECEIPT_POSTED" && w && istDemoBestand(w.lieferhinweis) && BASIS_KEYS[w.ausgabestelle_id + "|" + w.artikel_id]) return false;
      if (istKorrektur(e) && !eig[e.ereignis_id]) return false;
      return true;
    });
  }
  /* Einträge des Abgleichs, die nicht nachgespielt wurden, als Mengenänderung auf den Bestand legen (Regeln wie Desktopversion, retailBewegungen) */
  function bestandUeberlagern(st, ids) {
    var liste = [], gesehen = {}, storniert = {}, d = {};
    (srv.aktiv ? fremd.ereignisse : []).concat(abgleichLesen().ereignisse).forEach(function (x) {
      if (!x || !x.ereignis_id || gesehen[x.ereignis_id] || ids[x.ereignis_id]) return;
      gesehen[x.ereignis_id] = true; liste.push(x);
    });
    liste.forEach(function (x) { if (x.typ === "storno") storniert[x.storno_von || x.buchung_id] = true; });
    liste.forEach(function (x) {
      var vz = x.typ === "ausgabe" ? (storniert[x.buchung_id] ? 0 : -1) : (x.typ === "wareneingang" || x.typ === "bestandskorrektur" ? 1 : 0);
      if (!vz || !x.ausgabestelle_id) return;
      (x.positionen || []).forEach(function (q) { var m = Number(q.menge), k = K.bestandId(x.ausgabestelle_id, q.artikel_id); if (isFinite(m)) d[k] = K.r3((d[k] || 0) + vz * m); });
    });
    Object.keys(d).forEach(function (k) { var b = st.bestand[k]; if (b && d[k]) { b.menge = Math.max(0, K.r3(b.menge + d[k])); } });
  }
  function neuBerechnen() {
    var basis = [], rest = [], ids = {};
    ereignisse.forEach(function (e) { if (istKorrektur(e)) return; ids[e.ereignis_id] = true; (e.typ === "STOCK_ADJUSTED" ? basis : rest).push(e); });
    zustand = K.nachspielen(stamm, seedGutscheine, personenSeed, laufzeitEreignisse.concat(basis, rest), { v12: true }).zustand;
    fremdAnwenden(zustand); bestandUeberlagern(zustand, ids);
    if (KS) KS.nachNeuBerechnen();
  }

  /* ---------- Lebensmittelkarten der Desktopversion (Laufzeitzuordnung, nur im Speicher) ----------
     daten/desktop-karten.json (aus der Desktopversion gelesen) und ../data/demo-meier.json. Reguläre Karten zeigen auf den regulären
     Gutschein des Haushalts in der laufenden Woche (Retail kennt ihn aus dem gemeinsamen Log, ggf. unter eigener Kartennummer, z. B.
     Schulze FA-PK-14729140-000124 ↔ Desktop FA-PK-14729140-000067). Zusatzkarten Trinkwasser bringen ihren Gutschein (Meier FA-V-<Montag>-000227, Schulze -000228)
     und die Störung FA-SD-14729140-000001 der Desktopversion mit (nicht im gemeinsamen Log). Einlösungen darauf werden wie bei Lebensmittelkarten
     abgeglichen (Upload, Lesen anderer Geräte), nicht als Demo gekennzeichnet. */
  /* Nur Becker ist „Demo“ (nur lokal). Die Zusatzkarten Trinkwasser der Desktopversion (Meier, Schulze) laufen wie Lebensmittelkarten: Abgleich mit dem Server, kein Sonderhinweis. */
  function istDemoGutschein(id) { return !!id && DEMO_GUTSCHEIN.test(id); }
  function baueFremdKarten(map, meier, logText) {
    var liste = [], pk = {};
    function dazu(e) {
      if (!e || !/^FA-PK-\d{8}-\d{6}$/.test(e.papierkarte_id || "") || !/^FA-HH-\d{8}-\d{6}$/.test(e.haushalt_id || "") || pk[e.papierkarte_id]) return;
      if (!K.papierkartenCode(e.papierkarte_id)) return;                       // Prüfziffer über den Kern
      pk[e.papierkarte_id] = true; liste.push(e);
    }
    ((map && map.karten) || []).forEach(function (e) { dazu(JSON.parse(JSON.stringify(e))); });
    if (meier && meier.haushalt_id) {
      dazu({ familie: meier.familie, haushalt_id: meier.haushalt_id, art: "regulaer", papierkarte_id: meier.papierkarte_id });
      if (meier.zusatz_papierkarte_id && !pk[meier.zusatz_papierkarte_id]) dazu({ familie: meier.familie, haushalt_id: meier.haushalt_id, art: "stoerung", papierkarte_id: meier.zusatz_papierkarte_id });
    }
    var gutscheine = [], evs = [];
    liste.forEach(function (e) {
      if (e.art !== "stoerung") return;
      if (!e.gutschein || !e.gutschein.gutschein_id || e.gutschein.haushalt_id !== e.haushalt_id) { e.art = "ohne"; return; }
      var g = inLaufendeWoche(e.gutschein); g.papierkarte_id = e.papierkarte_id;
      if (String(logText || "").indexOf('"' + e.gutschein.gutschein_id + '"') >= 0) { e.art = "ohne"; return; }   // gemeinsamer Log führt ihn selbst
      e.gutschein_id = g.gutschein_id; gutscheine.push(g);
    });
    // Störung der Desktopversion (Beginn wie dort, Ende offen) – nicht in die laufende Woche verschoben, sie läuft seit dem Beginn
    ((map && map.stoerungen) || []).forEach(function (ev) { if (ev && ev.typ === "SUPPLY_DISRUPTION_DECLARED") evs.push(ev); });
    return { karten: liste.filter(function (e) { return e.art !== "ohne"; }), gutscheine: gutscheine, ereignisse: evs };
  }
  /* Gutschein der laufenden Woche zu einer Desktop-Karte */
  function zielGutschein(e) {
    if (e.art === "kraftstoff") return KS && zustand.gutscheine[KS.gsId()] ? KS.gsId() : null;
    if (e.art === "stoerung") return e.gutschein_id && zustand.gutscheine[e.gutschein_id] ? e.gutschein_id : null;
    var gs = zustand.gutscheine, t = Object.keys(gs).filter(function (k) {
      var g = gs[k]; return g.haushalt_id === e.haushalt_id && K.gutscheinAnlass(g) === "regulaer" && g.status !== "storniert" && gueltigJetzt(g);
    });
    return t.length === 1 ? t[0] : null;
  }
  function fremdKarte(s) {
    for (var i = 0; i < fremdKarten.length; i++) {
      var e = fremdKarten[i], c = K.papierkartenCode(e.papierkarte_id) || {};
      if (s === e.papierkarte_id || s === c.code_anzeige || s === c.code_barcode) return e;
    }
    return null;
  }

  /* Ereignisse prüfen (Schema v1.2 + Kernregeln) und nur gemeinsam übernehmen – alles oder nichts */
  function uebernimmAlle(evs, ohneSpeichern) {
    var neu = evs.filter(function (e) { return !zustand.angewendet[e.ereignis_id]; });
    if (!neu.length) return { ok: true, doppelt: true };
    var r = R.wendeAlleAn(zustand, schema, neu);
    if (!r.ok) return r;
    zustand = r.zustand;
    Array.prototype.push.apply(ereignisse, neu);
    if (fremd.ueberzogen.length && neu.some(function (e) { return e.typ === "REDEMPTION_REVERSED"; })) neuBerechnen();   // Rest nach Storno neu aus Eigenem und Fremdem
    if (!ohneSpeichern) speichere();
    return { ok: true };
  }

  function ereignisStelle(e) {
    var p = e.payload || {};
    if (e.typ === "REDEMPTION_REVERSED") {
      var bid = p.buchung_id;
      for (var i = 0; i < ereignisse.length; i++) {
        var q = ereignisse[i], b = q.payload && q.payload.ausgabebuchung;
        if (q.typ === "REDEMPTION_POSTED" && b && b.buchung_id === bid) return b.ausgabestelle_id;
      }
      return null;
    }
    return (p.ausgabebuchung && p.ausgabebuchung.ausgabestelle_id) || (p.wareneingang && p.wareneingang.ausgabestelle_id) || p.ausgabestelle_id || null;
  }
  /* Noch nicht als PDF gespeicherte eigene Ereignisse nur dieser Ausgabestelle */
  function offeneBuchungenStelle(astId) {
    return offeneBuchungen().filter(function (e) { return ereignisStelle(e) === astId; });
  }
  /* Kraftstoffbuchungen der Tankstelle (eigener Gerätespeicher), noch nicht als PDF gespeichert.
     Storno einer schon gespeicherten Buchung kommt als eigene Zeile „Stornierung“ dazu. */
  function kraftstoffOffen(astId, exp) {
    if (!KS || astId !== KS.TANK || !KS.exportListe) return { zeilen: [], ids: [], anzahl: 0 };
    var zeilen = [], ids = [], anzahl = 0;
    KS.exportListe().forEach(function (x) {
      if (x.art === "kraftstoff") {
        var neu = !exp[x.ereignis_id], stornoNeu = x.storniert && x.storno_ereignis_id && !exp[x.storno_ereignis_id];
        if (neu) {
          zeilen.push({ art: "kraftstoff", zeit: x.zeit, artikel_id: x.artikel_id, menge: x.menge, einheit: "L", buchung_id: x.buchung_id, storniert: !!x.storniert, hinweis: x.storniert ? x.storno_grund : null, ast_id: astId });
          ids.push(x.ereignis_id); anzahl++;
          if (x.storniert && x.storno_ereignis_id) ids.push(x.storno_ereignis_id);
        } else if (stornoNeu) {
          zeilen.push({ art: "storno", zeit: x.storno_zeit || x.zeit, artikel_id: x.artikel_id, menge: x.menge, einheit: "L", buchung_id: x.buchung_id, hinweis: x.storno_grund || "", ast_id: astId });
          ids.push(x.storno_ereignis_id); anzahl++;
        }
      } else if (!exp[x.ereignis_id]) {
        zeilen.push({ art: x.art, zeit: x.zeit, artikel_id: x.artikel_id, menge: x.menge, einheit: "L", hinweis: x.hinweis, ast_id: astId });
        ids.push(x.ereignis_id); anzahl++;
      }
    });
    return { zeilen: zeilen, ids: ids, anzahl: anzahl };
  }
  function offeneBuchungen() {
    var exp = ladeJson(EXPORTIERT, {});
    return R.eigeneEreignisse(teileDemo(ereignisse).normal).filter(function (e) { return !e.zeit_empfang && !exp[e.ereignis_id]; });
  }

  /* ---------- Personen / Melderegister ----------
     Namen kommen aus dem fiktiven Melderegister (nur lesen). Die Zuordnung Register-Eintrag -> person_id/haushalt_id
     liefert die Desktopversion (Feld person_id/haushalt_id im Eintrag oder Zuordnungsliste über die Personalausweisnummer).
     Ohne Zuordnung wird nichts erfunden: neutrale Anzeige „Name nicht hinterlegt“. */
  function mitglieder(haushaltId) {
    return Object.keys(zustand.personen).filter(function (p) { return zustand.personen[p].haushalt_id === haushaltId; }).sort();
  }
  function personName(pid, nr) {
    var n = namen[pid];
    if (n && (n.vorname || n.nachname)) return [n.vorname, n.nachname].filter(Boolean).join(" ");
    return nr ? "Person " + nr + " (Name nicht hinterlegt)" : "Rezeptinhaberin bzw. Rezeptinhaber (Name nicht hinterlegt)";
  }
  function personZusatz(pid) {
    var n = namen[pid], t = [];
    if (n && n.geburtsdatum) t.push("geb. " + datumLang(n.geburtsdatum));
    if (n && n.ausweis) t.push("Ausweis endet auf " + String(n.ausweis).slice(-4));
    return t.join(" · ");
  }
  function haushaltName(hid) {
    var zaehl = {}, best = null, ms = mitglieder(hid);
    ms.forEach(function (p) { var n = namen[p]; if (n && n.nachname) zaehl[n.nachname] = (zaehl[n.nachname] || 0) + 1; });
    Object.keys(zaehl).forEach(function (k) { if (!best || zaehl[k] > zaehl[best]) best = k; });
    if (!best) return "Haushalt (Name nicht hinterlegt)";
    return "Haushalt " + best + ", " + ms.length + (ms.length === 1 ? " Person" : " Personen");
  }
  /* Register-Einträge (Felder vorname, nachname, geburtsdatum, personalausweisnummer, optional person_id/haushalt_id)
     plus optionale Zuordnungsliste [{person_id, personalausweisnummer}] -> Namen je person_id */
  function baueNamen(eintraege, zuordnung) {
    var m = {}, nachAusweis = {};
    (eintraege || []).forEach(function (e) {
      var n = { vorname: e.vorname || e.vornamen || "", nachname: e.nachname || e.familienname || "", geburtsdatum: e.geburtsdatum || "", ausweis: e.personalausweisnummer || "" };
      if (n.ausweis) nachAusweis[String(n.ausweis)] = n;
      if (e.person_id) m[e.person_id] = n;
    });
    (zuordnung || []).forEach(function (z) { var n = z && nachAusweis[String(z.personalausweisnummer)]; if (n && z.person_id) m[z.person_id] = n; });
    return m;
  }
  function listeAus(j) { return Array.isArray(j) ? j : (j && (j.personen || j.eintraege || j.einwohner || j.zuordnung)) || []; }
  /* Datei aus den Einstellungen: JSON (Register oder Zuordnung) oder CSV mit Kopfzeile */
  function leseListe(text) {
    var t = String(text).trim();
    if (t.charAt(0) === "{" || t.charAt(0) === "[") return listeAus(JSON.parse(t));
    var zeilen = t.split(/\r?\n/).filter(function (z) { return z.trim(); }), tr = zeilen[0].indexOf(";") >= 0 ? ";" : ",";
    var kopf = zeilen[0].split(tr).map(function (s) { return s.trim().toLowerCase(); });
    return zeilen.slice(1).map(function (z) { var w = z.split(tr), o = {}; kopf.forEach(function (k, i) { o[k] = (w[i] || "").trim(); }); return o; });
  }

  /* ---------- Navigation ---------- */
  function geh(name, ohneVerlauf) {
    document.querySelectorAll(".screen").forEach(function (s) { s.hidden = s.id !== "s-" + name; });
    $("kopf").hidden = name === "schicht";
    window.scrollTo(0, 0);
    if (!ohneVerlauf) { try { history.pushState({ s: name }, ""); } catch (e) {} }
    var auf = { start: zeigeStart, wareneingang: zeigeWareneingang, bestand: zeigeBestand, journal: zeigeJournal, einstellungen: zeigeEinstellungen, versorgungsstoerung: vsZeigeFormular };
    if (auf[name]) auf[name]();
    if (name !== "start") ksAnwenden();
    var f = document.querySelector("#s-" + name + " .gross-eingabe");
    if (f && (name === "scan" || name === "rezept")) setTimeout(function () { f.focus(); }, 50);
    if (name !== "scan" && name !== "rezept") kameraStop();
  }

  function kopf() {
    $("k-name").textContent = stellenName(ast());
    $("stoerung").hidden = !(!istApotheke() && !(KS && KS.istTankstelle()) && K.stoerungAktiv(zustand, ast().ags, "trinkwasser", K.zeitBerlin()));
  }

  function netz() {   // sichtbarer Sendestatus: offline / noch nicht gesendet (mit Knopf) / pausiert; verborgen, wenn alles gesendet ist
    var el = $("netz"), tx = $("netz-text"), kn = $("netz-senden"); if (!el || !tx || !kn) return;
    var on = navigator.onLine !== false, n = 0;
    try { if (srv.aktiv) n = srvOffen(srvZustand()).length; } catch (e) { n = 0; }
    var text = "", knopf = false, warn = false, v = 0;
    try { if (srv.aktiv) v = vsOffen().length; } catch (e) { v = 0; }
    var vt = v ? " " + v + " Meldung(en) zur Versorgungsstörung noch nicht an den Server gesendet." : "";
    if (!on) { text = "Offline – Buchungen werden auf dem Gerät gespeichert." + (n ? " " + n + " Buchung(en) noch nicht an den Server gesendet." : "") + vt; }
    else if (v && !n) { text = vt.trim(); knopf = true; warn = true; }
    else if (srv.gesperrt && n) { text = "Senden pausiert (Antwort " + srv.gesperrt + "). Seite neu laden. Offen: " + n; warn = true; }
    else if (n) { text = n + " Buchung(en) noch nicht an den Server gesendet." + vt; knopf = true; warn = true; }
    el.hidden = !text; el.classList.toggle("offen", warn && on);
    tx.textContent = text; kn.hidden = !knopf;
  }

  /* ---------- Schichtbeginn ---------- */
  function zeigeSchicht() {
    var aktive = stamm.ausgabestellen.filter(KS ? KS.waehlbar : function (a) { return a.aktiv !== false && (a.rolle === "kern" || a.rolle === "kern_insulin"); });
    var box = $("ast-liste"); box.innerHTML = "";
    aktive.forEach(function (a) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "wahl"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", wahl.ast === a.ausgabestelle_id ? "true" : "false");
      b.innerHTML = "<strong>" + esc(stellenName(a)) + "</strong><span>" + esc(TYP[a.typ] || "Ausgabestelle") + " · " + esc(adresse(a)) + "</span>";
      b.addEventListener("click", function () { wahl.ast = a.ausgabestelle_id; zeigeSchicht(); });
      box.appendChild(b);
    });
    $("schicht-start").disabled = !wahl.ast;
  }

  function schichtBeginnen() {
    if (!wahl.ast) { meldung("schicht-meldung", ["Bitte Ausgabestelle wählen.", "Antippen, dann „Schicht beginnen“."]); return; }
    schicht = { ast: wahl.ast, beginn: K.zeitBerlin() };
    localStorage.setItem(SCHICHT, JSON.stringify(schicht));
    kopf(); geh("start");
  }

  function schichtBeenden() {
    var offen = offeneBuchungen().length;
    if (offen && !confirm(offen + " Buchungen sind noch nicht als PDF gespeichert. Sie bleiben auf dem Gerät gespeichert. Schicht trotzdem beenden?")) return;
    localStorage.removeItem(SCHICHT); schicht = null; wahl = { ast: null };
    zeigeSchicht(); geh("schicht");
  }

  /* ---------- Startseite ---------- */
  function zeigeStart() {
    kopf();
    var apo = istApotheke();
    document.querySelectorAll("#s-start [data-nur]").forEach(function (b) { b.hidden = (b.dataset.nur === "apotheke") !== apo; });
    ksAnwenden();
    var kt = document.querySelector('#s-start [data-geh="karte"] small'), gt = document.querySelector('#s-start [data-geh="gutschein"]');
    kachelWort(!!(KS && KS.istTankstelle()));
    if (KS && KS.istTankstelle()) { if (gt) gt.hidden = true; if (kt) kt.textContent = kraftKartenName() + " erfassen"; }
    else if (kt) kt.textContent = (KS_STUFE ? ksText().name : "Lebensmittelkarte") + " (Papier) erfassen";
  }

  /* Startkachel der Karte: an der Tankstelle „Zusatzkarte Kraft- und Brennstoffe“, sonst „Lebensmittelkarte“ */
  function kachelWort(tank) {
    var kb = document.querySelector('#s-start [data-geh="karte"]'); if (!kb) return;
    for (var i = 0; i < kb.childNodes.length; i++) { var n = kb.childNodes[i];
      if (n.nodeType === 3 && n.nodeValue.trim()) { n.nodeValue = tank ? kraftKartenName() : (KS_STUFE ? ksText().name : "Lebensmittelkarte"); return; } }
  }
  function tankJetzt() { return !!(KS && KS.istTankstelle()); }
  function nichtGefunden() { return tankJetzt() ? [kraftKartenName() + " nicht gefunden."].concat(M.karteNichtGefunden.slice(1)) : M.karteNichtGefunden; }

  /* ---------- Gutschein / Lebensmittelkarte erfassen ---------- */

  /* ---------- Kartenstufen (Freigabe 23.12.2026) ----------
     Stufe 1 „Lebensmittelkarte-Berechtigungsschein“ (Standard): rationierte Warengruppen bis zur Höchstmenge prüfen, normaler Kauf, wird bezahlt.
     Stufe 2 „Lebensmittelkarte-Bezugsgutschein“: rationierte Warengruppen als Bezug gegen den Gutschein buchen, unentgeltlich, ohne Preis.
     Nicht rationierte Waren sind in beiden Stufen ein normaler Verkauf. Umschalten auf der Bundesebene in der Desktopversion (../kartenstufe.js). */
  var KS_STUFE = window.FoodAlloKartenstufe || null;
  function kartenstufe() { try { return KS_STUFE ? KS_STUFE.aktuell([fremd && fremd.ereignisse ? fremd.ereignisse : []]) : 1; } catch (e) { return 1; } }
  function ksText() {
    var s = kartenstufe();
    if (s === 2) return { stufe: 2, name: "Lebensmittelkarte-Bezugsgutschein", scan: "Bezugsgutschein einlösen", buchen: "Bezug buchen", korb: "Bezug gegen Gutschein", beleg: "Bezug gebucht",
      hinweis: "Stufe 2: Lebensmittelkarte-Bezugsgutschein. Die rationierten Warengruppen werden als Bezug gegen den Gutschein gebucht, unentgeltlich und ohne Preis, bis zum zugeteilten Bezug. Nicht rationierte Waren werden normal verkauft." };
    return { stufe: 1, name: "Lebensmittelkarte-Berechtigungsschein", scan: "Berechtigungsschein prüfen", buchen: "Kauf buchen", korb: "Kauf", beleg: "Kauf gebucht",
      hinweis: "Stufe 1: Lebensmittelkarte-Berechtigungsschein. Die rationierten Warengruppen werden nur gegen die Höchstmenge geprüft und als normaler Kauf abgerechnet und bezahlt. Nicht rationierte Waren werden normal verkauft." };
  }
  function ksAnwenden() {
    if (!KS_STUFE) return;
    var t = ksText();
    var kachel = document.querySelector('.kachel[data-geh="gutschein"]');
    if (kachel) { var kl = kachel.querySelector("small"); kachel.innerHTML = '<span class="k-icon" aria-hidden="true">&#9638;</span>' + esc(t.scan) + (kl ? kl.outerHTML : "<small>Code in der App scannen</small>"); }
    var kk = document.querySelector('.kachel[data-geh="karte"] small');
    if (kk && !tankJetzt()) kk.textContent = t.name + " (Papier) erfassen";
    var box = $("ks-stufe"); if (box) box.innerHTML = "<strong>Kartenstufe " + t.stufe + ": " + esc(t.name) + "</strong><span>" + esc(t.hinweis.replace(/^Stufe \d: [^.]+\. /, "")) + "</span>" +
      (tankJetzt() ? "<span>Zusatzkarte hier: " + esc(kraftKartenName()) + "</span>" : "<span>Zusatzkarte Trinkwasser: " + esc(wasserKartenName()) + "</span>");
    var kb = $("ks-korb"); if (kb) kb.textContent = ksKorbText(t);
    if (vorgang && $("s-scan") && !$("s-scan").hidden) { var karte = vorgang.modus === "karte"; $("scan-titel").textContent = karte ? kartenWortScan() : t.scan; }
    if ($("korb-buchen")) korbKnopfStufe(t);
  }
  function ksKorbText(t) {
    var g = vorgang && vorgang.gutschein_id && zustand ? zustand.gutscheine[vorgang.gutschein_id] : null;
    var name = g && KS && KS.istKraftGutschein(g) ? kraftKartenName() : (g && istZusatz(g) ? wasserKartenName() : null);
    if (!name) return t.hinweis;
    var regel = g && KS && KS.istKraftGutschein(g) ? " Es gilt: 50 Liter Benzin oder Diesel je Woche zusammen, nur an der Total-Tankstelle Musterstadt." : " Trinkwasser gibt es nur während der gemeldeten Versorgungsstörung.";
    if (t.stufe === 2) return "Stufe 2: " + name + ". Die Menge wird als Bezug gegen den Gutschein gebucht, unentgeltlich und ohne Preis, bis zum zugeteilten Bezug." + regel;
    return "Stufe 1: " + name + ". Die Menge wird nur gegen die Höchstmenge geprüft und als normaler Kauf abgerechnet und bezahlt." + regel;
  }
  function korbKnopfStufe(t) {
    var n = Object.keys((vorgang && vorgang.mengen) || {}).filter(function (k) { return vorgang.mengen[k] > 0; }).length;
    $("korb-buchen").textContent = n ? t.buchen + " (" + n + " Artikel)" : t.buchen;
  }

  function scanStarten(modus) {
    vorgang = { modus: modus, gutschein_id: null, karte: null, person_id: null, mengen: {} };
    var karte = modus === "karte";
    $("scan-titel").textContent = karte ? kartenWortScan() : (KS_STUFE ? ksText().scan : "Gutschein einlösen");
    $("scan-anleitung").textContent = karte ? "Strichcode der " + kartenWortScan() + " scannen oder die Kartennummer unten auf der Karte eintippen." : "Code in der App der Kundin oder des Kunden scannen oder Gutscheinnummer eintippen.";
    $("scan-label").textContent = karte ? "Kartennummer" : "Gutscheinnummer";
    $("scan-eingabe").value = ""; meldung("scan-meldung", null);
    geh("scan");
  }

  function kartenWortScan() { return tankJetzt() ? kraftKartenName() : (KS_STUFE ? ksText().name : "Lebensmittelkarte"); }
  function istKartenEingabe(s) {
    var k = String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
    return /^FAPK\d{14,16}$/.test(k) || /^\d{16}$/.test(k);
  }
  /* Laufenden Vorgang auf „Lebensmittelkarte“ umstellen, ohne die Eingabe zu verlieren */
  function aufKarteUmstellen() {
    vorgang.modus = "karte";
    $("scan-titel").textContent = kartenWortScan();
    $("scan-anleitung").textContent = "Strichcode der " + kartenWortScan() + " scannen oder die Kartennummer unten auf der Karte eintippen.";
    $("scan-label").textContent = "Kartennummer";
  }
  function gueltigJetzt(g) { var z = zeitraum(g), t = Date.now(); return z && z.von.getTime() <= t && t <= z.bis.getTime(); }

  function findeGutschein(eingabe) {
    var s = String(eingabe || "").trim(), gs = zustand.gutscheine;
    var voll = /FA-V-\d{8}-\d{6}/i.exec(s);
    if (voll) {
      var id = wocheText(voll[0].toUpperCase()); if (gs[id]) return { id: id };
      // Gutscheinnummer der Desktop/Customer-Daten zu einer zugeordneten Karte (z. B. Meier FA-V-<Montag>-000229)
      for (var i = 0; i < fremdKarten.length; i++) if (fremdKarten[i].desktop_gutschein_id && wocheText(fremdKarten[i].desktop_gutschein_id) === id) { var z = zielGutschein(fremdKarten[i]); if (z) return { id: z }; }
      return { m: M.nichtGefunden };
    }
    if (/^\d{1,6}$/.test(s)) {
      var nr = ("000000" + s).slice(-6);
      var t = Object.keys(gs).filter(function (k) { return k.slice(-6) === nr && gueltigJetzt(gs[k]); });
      if (t.length === 1) return { id: t[0] };
      return { m: t.length ? M.mehrdeutig : M.nichtGefunden };
    }
    return { m: M.nichtGefunden };
  }

  /* Papierkarte: Kartennummer, aufgedruckter Code oder Strichcode -> genau ein Gutschein (Kern gutscheinZurPapierkarte) */
  function findeKarte(eingabe) {
    var s = String(eingabe || "").trim().toUpperCase().replace(/\s+/g, "");
    // Kartennummer mit oder ohne Bindestriche (FA-PK-…-PZ) bzw. Strichcode FAPK + 16 Ziffern, Groß-/Kleinschreibung egal
    var kompakt = s.replace(/[^0-9A-Z]/g, "");
    if (/^\d{16}$/.test(kompakt)) s = "FAPK" + kompakt; else if (/^FAPK\d{16}$/.test(kompakt)) s = kompakt;
    var r = K.gutscheinZurPapierkarte(zustand, s);
    if (r.gutschein_id) return { id: r.gutschein_id, karte: s };
    if (/mehreren/.test(r.fehler || "")) return { m: M.karteMehrdeutig };
    var fk = fremdKarte(s);   // Karte der Desktopversion (Nummer weicht ab oder Gutschein ohne Kartennummer)
    if (fk) { var zid = zielGutschein(fk); if (zid) return { id: zid, karte: null, gescannt: fk.papierkarte_id }; }
    if (/^\d{1,6}$/.test(s)) {
      var nr = ("000000" + s).slice(-6), gs = zustand.gutscheine;
      var t = Object.keys(gs).filter(function (k) { return gs[k].papierkarte_id && gs[k].papierkarte_id.slice(-6) === nr && gueltigJetzt(gs[k]); });
      if (t.length === 1) return { id: t[0], karte: gs[t[0]].papierkarte_id };
      if (t.length > 1) return { m: M.karteMehrdeutig };
    }
    return { m: nichtGefunden() };
  }

  function verarbeiteScan(code) {
    var s = String(code || "").trim();
    if (!s) return meldung("scan-meldung", vorgang.modus === "karte" ? M.karteLeer : M.leer);
    if (/^FA-RXN1~/i.test(s)) return meldung("scan-meldung", M.rezeptStattGutschein);
    // Ein Weg für Karten: FAPK-Strichcode oder Kartennummer FA-PK-… (auch mit Leerzeichen/Bindestrichen) wird auch auf
    // „Gutschein einlösen“ als Lebensmittelkarte erkannt und dort weitergeführt
    if (vorgang.modus !== "karte" && istKartenEingabe(s)) aufKarteUmstellen();
    var r = vorgang.modus === "karte" ? findeKarte(s) : findeGutschein(s);
    if (!r.id && vorgang.modus !== "karte") { var k = findeKarte(s); if (k.id) { r = k; aufKarteUmstellen(); } }
    if (!r.id) return meldung("scan-meldung", r.m);
    if (!srv.aktiv) return scanWeiter(r);
    if (scanWartet) return;
    scanWartet = true; meldung("scan-meldung", ["Stand wird mit anderen Geräten abgeglichen …"], "hinweis");   // höchstens FREMD_ZEITLIMIT_KURZ
    var ep0 = resetEpoche;   // Demo-Zurücksetzung während des Abgleichs: Vorgang ist verworfen, nicht weiterführen
    function weiter() { scanWartet = false; if (ep0 !== resetEpoche || !vorgang) return; scanWeiter(r); }
    vorEinloesung().then(weiter, weiter);
  }
  var scanWartet = false, korbWartet = false;
  function scanWeiter(r) {
    meldung("scan-meldung", null);
    var g = zustand.gutscheine[r.id], z = zeitraum(g), jetzt = Date.now();
    if (KS && KS.istKraftGutschein(g) && !KS.istTankstelle())
      return meldung("scan-meldung", [kraftKartenName() + " nur an der Total-Tankstelle Musterstadt", "Diese Karte kann nur an der Total-Tankstelle Musterstadt eingelöst werden. Hier ist keine Ausgabe möglich."]);
    if (KS && KS.istTankstelle() && !KS.istKraftGutschein(g))
      return meldung("scan-meldung", ["An der Total-Tankstelle Musterstadt nur die " + kraftKartenName(), "Lebensmittelkarten und Gutscheine für Lebensmittel werden hier nicht eingelöst."]);
    if (KS && KS.istKraftGutschein(g) && KS.rest() <= 0.0005)
      return meldung("scan-meldung", [kraftKartenName() + " diese Woche bereits vollständig eingelöst.", "Benzin und Diesel zählen zusammen: 50 Liter pro Woche. Die nächste Woche beginnt am Montag."]);
    if (g.status === "storniert") return meldung("scan-meldung", M.gesperrt);
    if (istZusatz(g) && K.stoerungsgutscheinVerfallen(zustand, g, K.zeitBerlin())) return meldung("scan-meldung", M.zusatzVerfallen);
    if (g.status === "abgelaufen" || zustand.perioden_geschlossen[g.periode_id] || (z && jetzt > z.bis.getTime()))
      return meldung("scan-meldung", ["Dieser Gutschein gilt nicht für diese Woche.", (z ? "Er galt bis " + datum(z.bis) + ". " : "") + "Keine Ausgabe auf diesen Gutschein."]);
    if (z && jetzt < z.von.getTime()) return meldung("scan-meldung", ["Gutschein gilt erst ab " + datum(z.von) + ".", "Bitte ab diesem Tag wiederkommen lassen."]);
    var offen = g.positionen.some(function (p) { return p.rest !== null && p.rest > 0.0005; });
    if (g.status === "ausgeschoepft" || !offen) return meldung("scan-meldung", vorgang.modus === "karte" ? ["Lebensmittelkarte bereits vollständig eingelöst.", "Diese Woche ist keine weitere Ausgabe möglich. Die nächste Karte gilt ab Montag."] : M.eingeloest);
    $("scan-eingabe").value = "";
    vorgang.gutschein_id = r.id; vorgang.karte = r.karte || null; vorgang.gescannt = r.gescannt || null;
    zeigePersonen(); geh("person");
  }

  /* ---------- Wer holt ab? ---------- */
  function zeigePersonen() {
    var g = zustand.gutscheine[vorgang.gutschein_id], z = zeitraum(g), ms = mitglieder(g.haushalt_id);
    var pz = document.querySelector('#s-person [data-geh="scan-zurueck"]'); if (pz) pz.innerHTML = tankJetzt() ? "&#8592; Andere Karte" : "&#8592; Anderer Gutschein";
    $("person-info").innerHTML = "<strong>" + esc(haushaltName(g.haushalt_id)) + "</strong><span>" + esc(gutscheinWort(g) + (z ? " · gültig bis " + datum(z.bis) : "") + (istDemoGutschein(g.gutschein_id) ? " · Demonstrationskarte, Einlösung nur auf diesem Gerät" : "")) + "</span>";
    var box = $("person-liste"); box.innerHTML = ""; meldung("person-meldung", null);
    if (!ms.length) { meldung("person-meldung", M.keinMitglied); return; }
    ms.forEach(function (pid, i) {
      var p = zustand.personen[pid], b = document.createElement("button");
      b.type = "button"; b.className = "wahl person" + (p.verifiziert ? "" : " offen");
      var zus = personZusatz(pid);
      b.innerHTML = "<strong>" + esc(personName(pid, i + 1)) + "</strong><span>" + esc((zus ? zus + " · " : "") + (p.verifiziert ? "Identität bestätigt" : "Identität noch nicht bestätigt")) + "</span>";
      b.addEventListener("click", function () {
        if (!p.verifiziert) { meldung("person-meldung", M.nichtBestaetigt); return; }
        vorgang.person_id = pid; vorgang.person_nr = i + 1; vorgang.mengen = {};
        zeigeKorb(); geh("korb");
      });
      box.appendChild(b);
    });
  }

  /* ---------- Ausgabe zusammenstellen ---------- */
  function korbZeilen() {
    if (KS && vorgang && KS.istKraftGutschein(zustand.gutscheine[vorgang.gutschein_id])) return KS.korbZeilen();
    var g = zustand.gutscheine[vorgang.gutschein_id], jetzt = K.zeitBerlin();
    return g.positionen.filter(function (p) { return art(p.artikel_id) && passt(art(p.artikel_id)); }).map(function (p) {
      var a = art(p.artikel_id), f;
      var plan = K.planeEinloesung(zustand, { ausgabestelle_id: schicht.ast, gutschein_id: g.gutschein_id, einloesende_person_id: vorgang.person_id,
        artikel_id: a.artikel_id, angefragt: 1e9, zeit: jetzt });
      var grund = null; f = plan.fehler || "";
      if (!plan.ok) {
        var stoerung = K.stoerungAktiv(zustand, ast().ags, a.nur_bei_stoerung || "trinkwasser", jetzt);
        if (/verfallen|beendet/.test(f)) grund = "Zusatzgutschein abgelaufen";
        else if (a.nur_bei_stoerung && !istZusatz(g)) { grund = stoerung ? "Nur mit Zusatzgutschein Trinkwasser" : "Nur bei gemeldeter Versorgungsstörung"; f = stoerung ? "zusatz" : "Störung"; }
        else if (p.zugeteilt_max === 0 && !(p.eingeloest > 0)) grund = "Diese Woche nicht vorgesehen";
        else if (p.rest !== null && p.rest <= 0.0005) grund = "Diese Woche bereits abgeholt";
        else if (/Anfangsbestand/.test(f)) grund = "Nicht vorrätig – kein Bestand erfasst";
        else if (/Restbestand/.test(f)) grund = "Ausverkauft";
        else if (/offen/.test(f)) grund = "Diese Woche noch nicht freigegeben";
        else grund = uebersetze(f)[0];
      }
      return { artikel: a, frei: plan.ok ? plan.zugeteilt : 0, rest: p.rest, bestand: plan.restbestand, grund: grund, fehler: f };
    });
  }

  function zeigeKorb() {
    var g = zustand.gutscheine[vorgang.gutschein_id];
    $("korb-info").innerHTML = "<strong>" + esc(personName(vorgang.person_id, vorgang.person_nr)) + "</strong><span>" + esc(haushaltName(g.haushalt_id) + " · " + gutscheinWort(g)) + "</span>";
    var ul = $("korb-liste"); ul.innerHTML = ""; meldung("korb-meldung", null);
    var zeilen = korbZeilen(), irgendwas = false, kraftKorb = !!(KS && KS.istKraftGutschein(g));
    if (kraftKorb) {
      var kf = document.createElement("li"); kf.className = "kraft-frei";
      kf.textContent = "Benzin oder Diesel, zusammen noch frei: " + menge(KS.rest(), "L");
      ul.appendChild(kf);
    }
    zeilen.forEach(function (z) {
      var a = z.artikel, li = document.createElement("li"), m = vorgang.mengen[a.artikel_id] || 0;
      li.className = "posten" + (z.grund ? " gesperrt" : "");
      if (z.grund) {
        li.innerHTML = "<div class='p-name'><strong>" + esc(a.bezeichnung_de) + "</strong><span>" + esc(z.grund) + "</span></div>";
        li.addEventListener("click", function () { meldung("korb-meldung", uebersetze(z.fehler)); });
      } else {
        irgendwas = true;
        var begrenzt = z.bestand !== null && z.rest !== null && z.bestand < z.rest - 0.0005;
        li.innerHTML = "<div class='p-name'><strong>" + esc(a.bezeichnung_de) + "</strong><span>" + (kraftKorb ? (begrenzt ? "nur " + esc(menge(z.frei, a.einheit)) + " vorrätig" : "") : "frei: " + esc(menge(z.frei, a.einheit)) + (begrenzt ? " (mehr nicht vorrätig)" : "")) + "</span></div>" +
          "<div class='p-eingabe'><div class='stepper'><button type='button' data-d='-1' aria-label='weniger " + esc(a.bezeichnung_de) + "'>&minus;</button>" +
          "<input type='number' inputmode='decimal' min='0' step='any' value='" + (m || "") + "' placeholder='0' aria-label='Menge " + esc(a.bezeichnung_de) + " in " + esc(einheit(a.einheit)) + "'>" +
          "<button type='button' data-d='1' aria-label='mehr " + esc(a.bezeichnung_de) + "'>+</button></div><span class='p-einheit'>" + esc(einheit(a.einheit)) + "</span>" +
          "<button type='button' class='alles'>alles</button></div>";
        var inp = li.querySelector("input");
        var setze = function (v) {
          v = Math.max(0, Math.round(v * 1000) / 1000);
          if (v > z.frei + 0.0005) { v = z.frei; meldung("korb-meldung", ["Höchstens " + menge(z.frei, a.einheit) + " " + a.bezeichnung_de + " möglich.", "Mehr ist für diesen Haushalt diese Woche nicht frei oder nicht vorrätig."], "hinweis"); }
          var vorherMenge = vorgang.mengen[a.artikel_id] || 0;
          vorgang.mengen[a.artikel_id] = v;
          if (KS && KS.istKraftGutschein(g)) {
            var summe = KS.pruefeSumme(vorgang.mengen), freiGesamt = KS.rest();
            if (summe > freiGesamt + 0.0005) {
              v = Math.max(0, runde3(v - (summe - freiGesamt))); vorgang.mengen[a.artikel_id] = v;
              meldung("korb-meldung", ["Höchstens " + menge(freiGesamt, "L") + " Benzin oder Diesel diese Woche.", "Benzin und Diesel zählen zusammen: 50 Liter pro Woche."], "hinweis");
            } else if (v !== vorherMenge && /Benzin oder Diesel diese Woche/.test($("korb-meldung").textContent || "")) meldung("korb-meldung", null);   // Summe passt wieder: Hinweis löschen
          }
          inp.value = v ? String(v) : ""; korbKnopf();
        };
        li.querySelectorAll("[data-d]").forEach(function (b) {
          b.addEventListener("click", function () {
            var s = a.nur_bei_stoerung ? 1 : (SCHRITT[a.einheit] || 1), cur = vorgang.mengen[a.artikel_id] || 0, hoch = Number(b.dataset.d) > 0;
            setze(hoch ? (cur >= z.frei - 0.0005 ? cur + s : Math.min(z.frei, cur + s)) : Math.max(0, cur - s));
          });
        });
        inp.addEventListener("change", function () { setze(zahlEin(inp.value)); });
        li.querySelector(".alles").addEventListener("click", function () { setze(z.frei); });
      }
      ul.appendChild(li);
    });
    if (!irgendwas) {
      var abgeholt = zeilen.every(function (z) { return z.rest === null || z.rest <= 0.0005 || z.artikel.nur_bei_stoerung; });
      meldung("korb-meldung", abgeholt ? M.allesAbgeholt : M.nichtsVorraetig);
    }
    korbKnopf();
  }

  function korbKnopf() {
    var n = Object.keys(vorgang.mengen).filter(function (k) { return vorgang.mengen[k] > 0; }).length;
    $("korb-buchen").disabled = !n;
    var kb = KS_STUFE ? ksText().buchen : "Ausgabe buchen";
    $("korb-buchen").textContent = n ? kb + " (" + n + " Artikel)" : kb;
    if (KS_STUFE) { var kz = $("ks-korb"); if (kz) kz.textContent = ksText().hinweis; var kh = document.querySelector("#s-korb h1"); if (kh) kh.textContent = ksText().korb; }
  }

  function korbBuchen() {
    var ids = Object.keys(vorgang.mengen).filter(function (k) { return vorgang.mengen[k] > 0; });
    if (!ids.length) return meldung("korb-meldung", M.nichtsGewaehlt);
    if (!srv.aktiv) return korbBuchenJetzt();
    if (korbWartet) return;
    korbWartet = true; $("korb-buchen").disabled = true;
    var ep0 = resetEpoche;   // Demo-Zurücksetzung während des Abgleichs: Vorgang ist verworfen, nicht buchen
    function weiter() { korbWartet = false; if (ep0 !== resetEpoche || !vorgang) return; korbKnopf(); korbBuchenJetzt(); }
    vorEinloesung(true).then(weiter, weiter);
  }
  function korbBuchenJetzt() {
    if (KS && vorgang && KS.istKraftGutschein(zustand.gutscheine[vorgang.gutschein_id])) return kraftBuchenJetzt();
    var ids = Object.keys(vorgang.mengen).filter(function (k) { return vorgang.mengen[k] > 0; });
    if (!ids.length) return meldung("korb-meldung", M.nichtsGewaehlt);
    // Zwischenzeitlich auf einem anderen Gerät eingelöst: Mengen auf den aktuellen Rest kürzen und neu prüfen lassen, nicht still weniger buchen
    var zl = korbZeilen(), gekuerzt = false, nochFrei = false;
    ids.forEach(function (id) {
      var zz = zl.filter(function (x) { return x.artikel.artikel_id === id; })[0], frei = zz ? zz.frei : 0;
      if (vorgang.mengen[id] > frei + 0.0005) { vorgang.mengen[id] = frei; gekuerzt = true; }
    });
    if (gekuerzt) {
      zeigeKorb(); nochFrei = Object.keys(vorgang.mengen).some(function (k) { return vorgang.mengen[k] > 0; });
      if (nochFrei) meldung("korb-meldung", ["Zwischenzeitlich wurde auf einem anderen Gerät eingelöst.", "Die Mengen wurden an den aktuellen Rest angepasst. Bitte prüfen und erneut buchen."], "hinweis");
      return;
    }
    var g = zustand.gutscheine[vorgang.gutschein_id], jetzt = K.zeitBerlin(), evs = [], posten = [], karte = vorgang.modus === "karte";
    for (var i = 0; i < ids.length; i++) {
      // Papierkarte: Buchung läuft gegen genau diese Karte (retail.js löst die Karte auf, Kanal Papierabgleich)
      var ein = { ausgabestelle_id: schicht.ast, einloesende_person_id: vorgang.person_id, artikel_id: ids[i], angefragt: vorgang.mengen[ids[i]] };
      if (karte && vorgang.gescannt && !vorgang.karte) { ein.gutschein_id = g.gutschein_id; ein.kanal = "papier_abgleich"; }   // Desktop-Karte: direkt auf den zugeordneten Gutschein
      else if (karte) ein.papierkarte = vorgang.karte || g.papierkarte_id; else { ein.gutschein_id = g.gutschein_id; ein.kanal = "retail_app"; }
      var r = R.erzeugeEinloesung(zustand, ein, jetzt);
      if (!r.ok) return meldung("korb-meldung", uebersetze(r.fehler));
      evs = evs.concat(r.ereignisse);
      posten.push({ artikel_id: ids[i], menge: r.plan.zugeteilt, einheit: r.plan.einheit, buchung_id: r.ereignisse[r.ereignisse.length - 1].payload.ausgabebuchung.buchung_id });
    }
    if (karte && vorgang.gescannt) posten.forEach(function (x) { gescanntJeBuchung[x.buchung_id] = vorgang.gescannt; });   // Abgleich: gescannte Kartennummer
    var u = uebernimmAlle(evs);
    if (!u.ok) return meldung("korb-meldung", uebersetze(u.fehler));
    var gn = zustand.gutscheine[g.gutschein_id];
    // Restmengen wie im Ausgabe-Bildschirm: Trinkwasser nur über den Zusatzgutschein und nur während der gemeldeten Störung (Kern 1.8.0)
    var wasserFrei = K.stoerungAktiv(zustand, ast().ags, "trinkwasser", K.zeitBerlin());
    var rest = gn.positionen.filter(function (p) { return p.rest > 0.0005 && art(p.artikel_id) && passt(art(p.artikel_id)) && (istZusatz(gn) ? wasserFrei : !art(p.artikel_id).nur_bei_stoerung); })
      .map(function (p) { return menge(p.rest, art(p.artikel_id).einheit) + " " + art(p.artikel_id).bezeichnung_de; });
    zeigeBeleg({
      titel: KS_STUFE ? ksText().beleg : "Ausgabe gebucht", zeit: jetzt, posten: posten,
      zeilen: [["Abgeholt von", personName(vorgang.person_id, vorgang.person_nr)], ["Haushalt", haushaltName(gn.haushalt_id).replace(/^Haushalt /, "")],
        [gutscheinWort(gn), "Nr. " + kurzNr(karte ? (vorgang.gescannt || gn.papierkarte_id) : gn.gutschein_id)],
        ["Beleg", belegNr(posten[0].buchung_id)]],
      fuss: rest.length ? "Diese Woche noch frei: " + rest.join(", ") + "." : "Für diese Woche ist alles abgeholt.",
      hinweis: istDemoGutschein(gn.gutschein_id) ? "Demonstrationskarte: Die Einlösung ist nur auf diesem Gerät gespeichert." : (karte ? "Bitte die ausgegebenen Mengen auf der " + (KS_STUFE ? ksText().name : "Lebensmittelkarte") + " abzeichnen." : null),
      weiter: ["Nächste Kundin / nächster Kunde", function () { scanStarten(karte ? "karte" : "gutschein"); }]
    });
  }

  /* ---------- Kraftstoff (Total-Tankstelle, Zusatzkarte Kraft- und Brennstoffe) ---------- */
  function kraftBuchenJetzt() {
    var r = KS.buchen(vorgang.mengen, vorgang);
    if (!r.ok) { if (r.gekuerzt) zeigeKorb(); return meldung("korb-meldung", r.m || ["Nicht genug Bestand.", "Bitte Menge prüfen."]); }
    var frei = KS.rest(), karte = vorgang.modus === "karte";
    zeigeBeleg({
      titel: KS_STUFE ? ksText().beleg : "Ausgabe gebucht", zeit: r.zeit, posten: r.posten,
      zeilen: [["Abgeholt von", personName(vorgang.person_id, vorgang.person_nr)], ["Haushalt", haushaltName(KS.KARTE.haushalt_id).replace(/^Haushalt /, "")],
        [kraftKartenName(), "Nr. " + kurzNr(KS.KARTE.papierkarte_id)], ["Beleg", belegNr(r.posten[0].buchung_id)]],
      fuss: frei > 0.0005 ? "Diese Woche noch frei: " + menge(frei, "L") + " Benzin oder Diesel." : "Für diese Woche sind die 50 Liter Benzin oder Diesel abgeholt.",
      hinweis: "Bitte die ausgegebene Menge auf der " + kraftKartenName() + " abzeichnen.",
      weiter: ["Nächste Kundin / nächster Kunde", function () { scanStarten(karte ? "karte" : "gutschein"); }]
    });
  }
  function kraftWeBuchen() {
    var ls = $("we-lieferschein").value.trim(), lf = $("we-lieferant").value.trim();
    if (!ls) { meldung("we-meldung", M.lieferschein); $("we-lieferschein").focus(); return; }
    if (!wePositionen.length) return meldung("we-meldung", M.keinePosition);
    var vorher = {}, hinweis = ("Lieferschein " + ls + (lf ? " · " + lf : "")).slice(0, 200), jetzt = null;
    wePositionen.forEach(function (p) { vorher[p.artikel_id] = KS.bestandMenge(p.artikel_id); });
    wePositionen.forEach(function (p) { jetzt = KS.bewegung(p.artikel_id, p.menge, "wareneingang", hinweis).zeit; });
    var posten = wePositionen.map(function (p) { return { artikel_id: p.artikel_id, menge: p.menge, einheit: "L", plus: true }; });
    var neu = wePositionen.map(function (p) { return art(p.artikel_id).bezeichnung_de + " " + menge(vorher[p.artikel_id], "L") + " → " + menge(KS.bestandMenge(p.artikel_id), "L"); });
    wePositionen = []; weArtikel = null; $("we-lieferschein").value = ""; $("we-lieferant").value = ""; meldung("we-meldung", null);
    zeigeBeleg({ titel: "Wareneingang gebucht", zeit: jetzt, posten: posten, zeilen: [["Lieferschein", ls]].concat(lf ? [["Lieferant", lf]] : []),
      fuss: "Bestand jetzt: " + neu.join(", ") + ".", weiter: ["Weitere Lieferung erfassen", function () { geh("wareneingang"); }] });
  }
  function kraftKorrekturBuchen() {
    var a = art(korrektur.artikel_id), roh = $("korr-menge").value, m = zahlEin(roh), notiz = $("korr-notiz").value.trim();
    if (roh === "" || m < 0) return meldung("korr-meldung", ["Bitte die Menge eintragen.", "Auch 0 ist möglich, wenn nichts mehr da ist."]);
    if (korrektur.grund === null) return meldung("korr-meldung", M.grundFehlt);
    var g = korrekturGruende()[korrektur.grund];
    if (g.anlass === "sonstige" && notiz.length < 3) return meldung("korr-meldung", M.sonstigesNotiz);
    var vor = KS.bestandMenge(a.artikel_id);
    KS.bewegung(a.artikel_id, m - vor, "bestandskorrektur", g.text + (notiz ? ": " + notiz : ""), m);
    geh("bestand");
    meldung("bestand-meldung", ["Bestand " + a.bezeichnung_de + " korrigiert: " + menge(vor, "L") + " → " + menge(m, "L") + ".", "Grund: " + g.text + "."], "ok");
  }

  /* ---------- Beleg ---------- */
  function zeigeBeleg(b) {
    var a = ast();
    var html = "<div class='beleg-kopf'><img src='icons/logo-farbe-900.png' alt='FoodAllo' width='180' height='39'>" +
      "<p><strong>" + esc(stellenName(a)) + "</strong><br>" + esc(adresse(a)) + "<br>" + esc(datumLang(b.zeit)) + ", " + esc(uhrzeit(b.zeit)) + " Uhr</p></div>" +
      "<h1 class='beleg-titel'><span class='haken-ok' aria-hidden='true'>&#10003;</span> " + esc(b.titel) + "</h1><ul class='beleg-posten'>" +
      b.posten.map(function (p) { return "<li><span>" + esc(art(p.artikel_id).bezeichnung_de) + "</span><strong>" + esc((p.plus ? "+" : "") + menge(p.menge, p.einheit)) + "</strong></li>"; }).join("") + "</ul>" +
      "<dl class='beleg-daten'>" + (b.zeilen || []).map(function (z) { return "<dt>" + esc(z[0]) + "</dt><dd>" + esc(z[1]) + "</dd>"; }).join("") + "</dl>" +
      (b.fuss ? "<p class='beleg-fuss'>" + esc(b.fuss) + "</p>" : "") + (b.hinweis ? "<p class='beleg-hinweis'>" + esc(b.hinweis) + "</p>" : "");
    $("beleg").innerHTML = html;
    $("beleg-weiter").textContent = b.weiter[0];
    $("beleg-weiter").onclick = b.weiter[1];
    geh("beleg");
  }

  /* ---------- Insulin auf Rezept ---------- */
  function rezeptStarten() {
    rezeptVorgang = null; $("rezept-eingabe").value = ""; $("rezept-ergebnis").hidden = true; $("rezept-ausweis").checked = false;
    meldung("rezept-meldung", null); geh("rezept");
  }

  function rezeptPruefen(token) {
    token = String(token || "").trim();
    $("rezept-ergebnis").hidden = true; rezeptVorgang = null;
    if (!token) return meldung("rezept-meldung", M.rezeptLeer);
    var pr = K.pruefeRezeptnachweis(token, K.zeitBerlin());
    if (!pr.ok) {
      var m = /abgelaufen \(bis ([^)]+)\)/.exec(pr.fehler || ""), v = /noch nicht gültig \(ab ([^)]+)\)/.exec(pr.fehler || "");
      if (m) return meldung("rezept-meldung", ["Rezept ist abgelaufen (gültig bis " + datumLang(m[1]) + ").", "Kein Insulin abgeben. Die Kundin oder der Kunde braucht ein neues Rezept."]);
      if (v) return meldung("rezept-meldung", ["Rezept gilt erst ab " + datumLang(v[1]) + ".", "Bitte ab diesem Tag wiederkommen lassen."]);
      return meldung("rezept-meldung", M.rezeptUngueltig);
    }
    var r = pr.rezept, ins = insulinArtikel(), rest = K.rezeptRest(zustand, r), b = bestand(ins.artikel_id);
    if (!K.personBestaetigt(zustand, r.person_id)) return meldung("rezept-meldung", ["Identität der Rezeptinhaberin bzw. des Rezeptinhabers ist noch nicht bestätigt.", "Bitte kein Insulin abgeben. Die Person kann sich bei der Pass- und Meldebehörde der Musterstadt bestätigen lassen."]);
    if (rest <= 0) return meldung("rezept-meldung", M.rezeptBeliefert);
    meldung("rezept-meldung", null);
    $("rezept-eingabe").value = "";
    rezeptVorgang = { token: token, rezept: r, rest: rest };
    var zus = personZusatz(r.person_id);
    $("rezept-karte").innerHTML = "<p class='ok-zeile'>&#10003; Rezept gültig bis " + esc(datumLang(r.gueltig_bis)) + "</p><dl class='beleg-daten'>" +
      "<dt>Für</dt><dd>" + esc(personName(r.person_id) + (zus ? " (" + zus + ")" : "")) + "</dd>" +
      "<dt>Verordnet</dt><dd>" + esc(menge(r.menge, r.einheit)) + "</dd>" +
      "<dt>Noch offen</dt><dd><strong>" + esc(menge(rest, r.einheit)) + "</strong></dd>" +
      "<dt>Im Bestand</dt><dd>" + esc(b ? menge(b.menge, b.einheit) : "nicht erfasst") + "</dd></dl>";
    if (!b || b.menge <= 0) meldung("rezept-meldung", M.insulinKeinBestand);
    $("rezept-menge").value = String(Math.max(0, Math.min(rest, b ? b.menge : 0)));
    $("rezept-ausweis").checked = false;
    $("rezept-ergebnis").hidden = false;
    rezeptKnopf();
  }

  function rezeptKnopf() { $("rezept-buchen").disabled = !(rezeptVorgang && zahlEin($("rezept-menge").value) > 0); }

  function rezeptBuchen() {
    if (!rezeptVorgang) return meldung("rezept-meldung", M.rezeptLeer);
    if (!$("rezept-ausweis").checked) return meldung("rezept-meldung", M.ausweisFehlt);
    var mng = zahlEin($("rezept-menge").value);
    if (!(mng > 0)) return meldung("rezept-meldung", M.mengeFehlt);
    var ins = insulinArtikel(), jetzt = K.zeitBerlin(), r = rezeptVorgang.rezept;
    var e = R.erzeugeEinloesung(zustand, { ausgabestelle_id: schicht.ast, einloesende_person_id: r.person_id, artikel_id: ins.artikel_id,
      angefragt: mng, rezeptnachweis: rezeptVorgang.token }, jetzt);
    if (!e.ok) return meldung("rezept-meldung", uebersetze(e.fehler));
    var u = uebernimmAlle(e.ereignisse);
    if (!u.ok) return meldung("rezept-meldung", uebersetze(u.fehler));
    var bu = e.ereignisse[e.ereignisse.length - 1].payload.ausgabebuchung, rest = zustand.rezepte[r.rezept_id].rest;
    zeigeBeleg({ titel: "Abgabe gebucht", zeit: jetzt, posten: [{ artikel_id: ins.artikel_id, menge: bu.menge, einheit: bu.einheit }],
      zeilen: [["Abgegeben an", personName(r.person_id)], ["Rezept gültig bis", datumLang(r.gueltig_bis)], ["Beleg", belegNr(bu.buchung_id)]],
      fuss: rest > 0 ? "Auf dieses Rezept noch offen: " + menge(rest, bu.einheit) + "." : "Rezept ist damit vollständig beliefert.",
      hinweis: bu.menge < mng ? "Abgegeben wurde weniger als gewünscht, weil nicht mehr offen oder vorrätig war." : null,
      weiter: ["Nächste Kundin / nächster Kunde", rezeptStarten] });
  }

  /* ---------- Wareneingang ---------- */
  function zeigeWareneingang() {
    var box = $("we-artikel"); box.innerHTML = "";
    Object.keys(zustand.artikel).map(art).filter(passt).forEach(function (a) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "artikel-knopf"; b.setAttribute("aria-pressed", weArtikel === a.artikel_id ? "true" : "false"); b.setAttribute("data-artikel", a.artikel_id);
      b.innerHTML = esc(a.bezeichnung_de) + "<small>" + esc(einheit(a.einheit)) + "</small>";
      b.addEventListener("click", function () { weArtikel = a.artikel_id; $("we-menge").value = ""; meldung("we-meldung", null); zeigeWareneingang(); $("we-menge").focus(); });
      box.appendChild(b);
    });
    $("we-eingabe").hidden = !weArtikel;
    if (weArtikel) {
      $("we-menge-label").textContent = "Gelieferte Menge " + art(weArtikel).bezeichnung_de + " (" + einheit(art(weArtikel).einheit) + ")";
      $("we-menge").step = String(SCHRITT[art(weArtikel).einheit] || 1);
    }
    var ul = $("we-positionen"); ul.innerHTML = "";
    wePositionen.forEach(function (p, i) {
      var li = document.createElement("li");
      li.innerHTML = "<span>" + esc(art(p.artikel_id).bezeichnung_de) + "</span><strong>+" + esc(menge(p.menge, art(p.artikel_id).einheit)) + "</strong><button type='button' aria-label='Position entfernen'>&times;</button>";
      li.querySelector("button").addEventListener("click", function () { wePositionen.splice(i, 1); zeigeWareneingang(); });
      ul.appendChild(li);
    });
    $("we-buchen").disabled = !wePositionen.length;
    $("we-buchen").textContent = wePositionen.length ? "Wareneingang buchen (" + wePositionen.length + (wePositionen.length === 1 ? " Position)" : " Positionen)") : "Wareneingang buchen";
  }

  function wePositionHinzu() {
    var m = zahlEin($("we-menge").value);
    if (!weArtikel) return;
    if (!(m > 0)) return meldung("we-meldung", M.mengeFehlt);
    if (!bestand(weArtikel)) return meldung("we-meldung", ["Für " + art(weArtikel).bezeichnung_de + " ist noch kein Bestand erfasst.", "Zuerst unter „Bestand“ den Startbestand eintragen, dann die Lieferung buchen."]);
    var vorh = wePositionen.filter(function (p) { return p.artikel_id === weArtikel; })[0];
    if (vorh) vorh.menge = Math.round((vorh.menge + m) * 1000) / 1000; else wePositionen.push({ artikel_id: weArtikel, menge: m });
    weArtikel = null; meldung("we-meldung", null); zeigeWareneingang();
  }

  function weBuchen() {
    if (KS && KS.istTankstelle()) return kraftWeBuchen();
    var ls = $("we-lieferschein").value.trim(), lf = $("we-lieferant").value.trim();
    if (!ls) { meldung("we-meldung", M.lieferschein); $("we-lieferschein").focus(); return; }
    if (!wePositionen.length) return meldung("we-meldung", M.keinePosition);
    var jetzt = K.zeitBerlin(), evs = [], vorher = {};
    var hinweis = ("Lieferschein " + ls + (lf ? " · " + lf : "")).slice(0, 200);
    for (var i = 0; i < wePositionen.length; i++) {
      var p = wePositionen[i]; vorher[p.artikel_id] = bestand(p.artikel_id).menge;
      var r = R.erzeugeWareneingang(zustand, { ausgabestelle_id: schicht.ast, artikel_id: p.artikel_id, menge: p.menge, einheit: art(p.artikel_id).einheit, lieferhinweis: hinweis }, jetzt);
      if (!r.ok) return meldung("we-meldung", uebersetze(r.fehler));
      evs = evs.concat(r.ereignisse);
    }
    var u = uebernimmAlle(evs);
    if (!u.ok) return meldung("we-meldung", uebersetze(u.fehler));
    var posten = wePositionen.map(function (p) { return { artikel_id: p.artikel_id, menge: p.menge, einheit: art(p.artikel_id).einheit, plus: true }; });
    var neu = wePositionen.map(function (p) { var e = art(p.artikel_id).einheit; return art(p.artikel_id).bezeichnung_de + " " + menge(vorher[p.artikel_id], e) + " → " + menge(bestand(p.artikel_id).menge, e); });
    wePositionen = []; weArtikel = null; $("we-lieferschein").value = ""; $("we-lieferant").value = ""; meldung("we-meldung", null);
    zeigeBeleg({ titel: "Wareneingang gebucht", zeit: jetzt, posten: posten,
      zeilen: [["Lieferschein", ls]].concat(lf ? [["Lieferant", lf]] : []), fuss: "Bestand jetzt: " + neu.join(", ") + ".",
      weiter: ["Weitere Lieferung erfassen", function () { geh("wareneingang"); }] });
  }

  /* ---------- Bestand ---------- */
  function zeigeBestand() {
    var ul = $("bestand-liste"); ul.innerHTML = "";
    Object.keys(zustand.artikel).map(art).filter(passt).forEach(function (a) {
      var b = bestand(a.artikel_id), li = document.createElement("li");
      li.className = "b-zeile" + (b && b.menge <= 0 ? " leer" : ""); li.setAttribute("data-artikel", a.artikel_id);
      if (b) {
        li.innerHTML = "<div class='b-text'><strong>" + esc(a.bezeichnung_de) + "</strong><span>Stand: " + esc(zeitText(b.stand)) + "</span></div><div class='b-menge'>" + esc(menge(b.menge, a.einheit)) + (b.menge <= 0 ? "<small>ausverkauft</small>" : "") + "</div><button type='button' class='zweit klein-knopf'>Korrigieren</button>";
        li.querySelector("button").addEventListener("click", function () { korrekturStarten(a.artikel_id, false); });
      } else {
        li.innerHTML = "<div class='b-text'><strong>" + esc(a.bezeichnung_de) + "</strong><span>Noch nicht erfasst</span></div><div class='b-menge leise'>–</div><button type='button' class='zweit klein-knopf'>Startbestand erfassen</button>";
        li.querySelector("button").addEventListener("click", function () { korrekturStarten(a.artikel_id, true); });
      }
      ul.appendChild(li);
    });
  }

  /* An der Tankstelle statt „Bruch oder Verderb“: „Verlust oder Leckage“ (Benzin, Diesel) */
  function korrekturGruende() {
    if (!tankJetzt()) return KORREKTUR_GRUENDE;
    return KORREKTUR_GRUENDE.map(function (g) { return g.text === "Bruch oder Verderb" ? { anlass: g.anlass, text: "Verlust oder Leckage" } : g; });
  }

  function korrekturStarten(artikelId, start) {
    korrektur = { artikel_id: artikelId, start: start, grund: null };
    var a = art(artikelId), b = bestand(artikelId);
    $("korr-titel").textContent = start ? "Startbestand erfassen" : "Bestand korrigieren";
    $("korr-info").textContent = a.bezeichnung_de + (b ? " · im System: " + menge(b.menge, a.einheit) : " · noch nicht erfasst");
    $("korr-menge-label").textContent = (start ? "Vorhandene Menge" : "Gezählte Menge") + " (" + einheit(a.einheit) + ")";
    $("korr-menge").value = b ? String(b.menge) : ""; $("korr-menge").step = String(SCHRITT[a.einheit] || 1);
    $("korr-notiz").value = ""; meldung("korr-meldung", null); meldung("bestand-meldung", null);
    var fs = $("korr-gruende"); fs.innerHTML = "<legend>Grund</legend>"; fs.hidden = start;
    if (!start) korrekturGruende().forEach(function (g, i) {
      var b2 = document.createElement("button"); b2.type = "button"; b2.className = "grund"; b2.textContent = g.text; b2.setAttribute("aria-pressed", "false");
      b2.addEventListener("click", function () { korrektur.grund = i; fs.querySelectorAll(".grund").forEach(function (x) { x.setAttribute("aria-pressed", x === b2 ? "true" : "false"); }); });
      fs.appendChild(b2);
    });
    $("korr-buchen").textContent = start ? "Startbestand buchen" : "Korrektur buchen";
    geh("korrektur");
  }

  function korrekturBuchen() {
    if (KS && KS.istTankstelle()) return kraftKorrekturBuchen();
    var a = art(korrektur.artikel_id), roh = $("korr-menge").value, m = zahlEin(roh), notiz = $("korr-notiz").value.trim(), b = bestand(a.artikel_id);
    if (roh === "" || m < 0) return meldung("korr-meldung", ["Bitte die Menge eintragen.", "Auch 0 ist möglich, wenn nichts mehr da ist."]);
    if (!korrektur.start && korrektur.grund === null) return meldung("korr-meldung", M.grundFehlt);
    var g = korrektur.start ? { anlass: "anfangsbestand", text: "Startbestand gezählt" } : KORREKTUR_GRUENDE[korrektur.grund];
    if (g.anlass === "sonstige" && notiz.length < 3) return meldung("korr-meldung", M.sonstigesNotiz);
    var vor = b ? b.menge : null;
    var r = R.erzeugeBestandskorrektur(zustand, { ausgabestelle_id: schicht.ast, artikel_id: a.artikel_id, menge_neu: m, anlass: g.anlass, begruendung: g.text + (notiz ? ": " + notiz : "") });
    if (!r.ok) return meldung("korr-meldung", uebersetze(r.fehler));
    r.ereignisse.forEach(function (ev) { korrekturDelta[ev.ereignis_id] = K.r3(m - (vor || 0)); });   // Mengenänderung für den Abgleich (Desktopversion)
    var u = uebernimmAlle(r.ereignisse);
    if (!u.ok) return meldung("korr-meldung", uebersetze(u.fehler));
    geh("bestand");
    meldung("bestand-meldung", korrektur.start ? ["Startbestand " + a.bezeichnung_de + ": " + menge(m, a.einheit) + " gebucht.", "Ab jetzt kann dieser Artikel ausgegeben und geliefert werden."]
      : ["Bestand " + a.bezeichnung_de + " korrigiert: " + menge(vor, a.einheit) + " → " + menge(m, a.einheit) + ".", "Grund: " + g.text + "."], "ok");
  }

  /* ---------- Buchungen heute / Storno ---------- */
  function journalWort(e) {
    if (!KS_STUFE || !e) return JOURNAL_TEXT[e && e.art];
    var zwei = kartenstufe() === 2, vor = zwei ? "Bezug" : "Kauf", end = ksEndung();
    if (e.art === "kraftstoff") return vor + " (Zusatzkarte Kraft- und Brennstoffe" + end + ")";
    if (e.art === "karte") return e.artikel_id === "water" ? vor + " (Zusatzkarte Trinkwasser" + end + ")" : vor + " (Lebensmittelkarte" + end + ")";
    return JOURNAL_TEXT[e.art];
  }
  var JOURNAL_TEXT = { ausgabe: "Ausgabe (Gutschein)", karte: "Ausgabe (Lebensmittelkarte)", kraftstoff: "Ausgabe (Zusatzkarte Kraft- und Brennstoffe)", rezept: "Insulin auf Rezept", wareneingang: "Wareneingang", korrektur: "Bestandskorrektur", startbestand: "Startbestand" };
  function zeigeJournal() {
    var ul = $("journal-liste"); ul.innerHTML = "";
    var alle = R.journal(zustand, ereignisse, schicht.ast);
    if (KS && KS.istTankstelle()) alle = KS.journal().sort(function (a, b) { return Date.parse(b.zeit) - Date.parse(a.zeit); });
    var liste = journalAlle ? alle.slice(0, 100) : alle.filter(function (e) { return heute(e.zeit); });
    $("journal-aelter").hidden = journalAlle || alle.length === liste.length;
    if (!liste.length) { ul.innerHTML = "<li class='leise'>Heute noch keine Buchungen.</li>"; return; }
    liste.forEach(function (e) {
      var a = art(e.artikel_id), li = document.createElement("li"), e2 = a ? a.einheit : e.einheit;
      var was = e.art === "wareneingang" ? "+" + menge(e.menge, e2) : (e.art === "korrektur" || e.art === "startbestand" ? "auf " + menge(e.menge, e2) : menge(e.menge, e2));
      li.className = "j-zeile" + (e.storniert ? " storniert" : "");
      // Raster: Uhrzeit (bei älteren Buchungen mit Datum darüber) | Art, Artikel, Beleg, Hinweis | Menge rechtsbündig
      li.innerHTML = "<div class='j-zeit'>" + (journalAlle && !heute(e.zeit) ? "<span class='j-datum'>" + esc(datumLang(e.zeit)) + "</span>" : "") + "<span>" + esc(uhrzeit(e.zeit)) + "</span></div>" +
        "<div class='j-text'><strong>" + esc(journalWort(e)) + "</strong><span class='j-artikel'>" + esc(a ? a.bezeichnung_de : "") + (e.buchung_id ? " · Beleg " + esc(belegNr(e.buchung_id)) : "") + "</span>" +
        (e.storniert ? "<span class='badge'>storniert</span>" : "") + (e.hinweis && e.art !== "startbestand" ? "<span class='leise j-hinweis'>" + esc(e.hinweis) + "</span>" : "") + "</div>" +
        "<div class='j-menge'>" + esc(was) + "</div>";
      if (e.buchung_id && !e.storniert) {
        var b = document.createElement("button"); b.type = "button"; b.className = "zweit klein-knopf"; b.textContent = "Stornieren";
        b.addEventListener("click", function () { stornoStarten(e); });
        li.appendChild(b);
      }
      ul.appendChild(li);
    });
  }

  function stornoStarten(e) {
    stornoBuchung = { buchung_id: e.buchung_id, grund: null, was: menge(e.menge, e.einheit) + " " + art(e.artikel_id).bezeichnung_de };
    $("storno-info").textContent = stornoBuchung.was + " · " + uhrzeit(e.zeit) + " Uhr · Beleg " + belegNr(e.buchung_id);
    var fs = $("storno-gruende"); fs.innerHTML = "<legend>Grund</legend>"; meldung("storno-meldung", null); meldung("journal-meldung", null);
    STORNO_GRUENDE.forEach(function (g) {
      var b = document.createElement("button"); b.type = "button"; b.className = "grund"; b.textContent = g; b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { stornoBuchung.grund = g; fs.querySelectorAll(".grund").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); });
      fs.appendChild(b);
    });
    geh("storno");
  }

  function stornoBuchen() {
    if (!stornoBuchung.grund) return meldung("storno-meldung", M.grundFehlt);
    if (KS && KS.istTankstelle()) {
      var rk = KS.stornieren(stornoBuchung.buchung_id, stornoBuchung.grund);
      if (!rk.ok) return meldung("storno-meldung", [rk.fehler]);
      var wasK = stornoBuchung.was; geh("journal");
      meldung("journal-meldung", ["Storniert: " + wasK + ".", "Die Menge ist wieder frei und zurück im Bestand. Ware von der Kundin bzw. dem Kunden zurücknehmen."], "ok");
      return;
    }
    var r = R.erzeugeStorno(zustand, { buchung_id: stornoBuchung.buchung_id, begruendung: stornoBuchung.grund, ausgabestelle_id: schicht.ast });
    if (!r.ok) return meldung("storno-meldung", uebersetze(r.fehler));
    var u = uebernimmAlle(r.ereignisse);
    if (!u.ok) return meldung("storno-meldung", uebersetze(u.fehler));
    geh("journal");
    meldung("journal-meldung", ["Storniert: " + stornoBuchung.was + ".", "Die Menge ist wieder frei und zurück im Bestand. Ware von der Kundin bzw. dem Kunden zurücknehmen."], "ok");
  }

  /* ---------- Einstellungen ---------- */
  var register = [], zuordnung = [];
  function namenNeu() { var imp = ladeJson(NAMEN, []); namen = baueNamen(register.concat(imp).concat(demoNamen), zuordnung.concat(imp)); }

  function zeigeEinstellungen() {
    var a = ast(), ab = localStorage.getItem(ABGLEICH), offen = schicht ? offeneBuchungenStelle(schicht.ast).length + kraftstoffOffen(schicht.ast, ladeJson(EXPORTIERT, {})).anzahl : 0;
    $("e-ast").innerHTML = "<strong>" + esc(stellenName(a)) + "</strong>";
    $("e-adresse").textContent = (TYP[a.typ] || "Ausgabestelle") + " · " + adresse(a) + " · Schicht seit " + uhrzeit(schicht.beginn) + " Uhr";
    $("e-sync").textContent = (ab ? "Letzter Abgleich: " + zeitText(ab) : "Noch nicht abgeglichen") + " · " + (offen ? offen + (offen === 1 ? " Buchung" : " Buchungen") + " noch nicht als PDF gespeichert" : "alle Buchungen als PDF gespeichert");
  }

  function abgleichen(still) {
    return fetch(LOG_DATEI, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("offline");
      return r.text();
    }).then(function (t) {
      var liste = K.ausJsonl(t).map(function (e) { gemeinsamIds[e.ereignis_id] = true; return inLaufendeWoche(e); }), abgelehnt = 0;
      liste.forEach(function (ev) { var r = uebernimmAlle([ev], true); if (!r.ok) abgelehnt++; });
      demoBestandSicherstellen();   // Desktop-Karten zeigen auf Gutscheine aus dem Log: Demo-Ware erst danach vollständig
      // Gutscheine aus dem gemeinsamen Log (z. B. Meier) gibt es erst jetzt: Einlösungen anderer Geräte darauf neu überlagern
      if (srv.aktiv && fremd.ereignisse.length) neuBerechnen();
      speichere();
      localStorage.setItem(ABGLEICH, K.zeitBerlin());
      if (!still) { meldung("e-meldung", ["Abgleich abgeschlossen.", abgelehnt ? "Einige Daten konnten nicht übernommen werden. Bitte die Marktleitung informieren." : "Alle Daten sind aktuell."], abgelehnt ? "hinweis" : "ok"); zeigeEinstellungen(); }
      if (schicht) kopf();
    }).catch(function () { if (!still) meldung("e-meldung", M.offline); });
  }

  /* PDF export only (no JSONL/CSV/blob in a foreign format): list of the transactions not yet saved, laid out like the transactions screen.
     PDF writer: js/pdfexport.js (FAPdf); download as application/pdf with the extension .pdf. */
  var PDF_T = {"titel":"Buchungen der Ausgabestelle","ast":"Ausgabestelle","erstellt":"Erstellt am","spalten":["Datum und Uhrzeit","Vorgang","Artikel","Menge","Beleg","Hinweis","Ausgabestelle"],"storno":"storniert","stornoZeile":"Stornierung","auf":"auf","seite":"Seite {n} von {m}","fuss":"FoodAllo Retail App · Demonstration mit fiktiven Daten","summe1":"1 Buchung","summeN":"Buchungen","schluss":"Die Buchungen bleiben zusätzlich auf diesem Gerät gespeichert.","datei":"foodallo-buchungen-","msg":["Buchung","Buchungen","als PDF gespeichert.","Das PDF liegt in den Downloads des Geräts. In dieser Beta wird es von keiner anderen Stelle eingelesen. Die Buchungen bleiben zusätzlich auf diesem Gerät gespeichert."]};
  function pdfZeilen(offen, zusatz) {
    var ids = {}, zeilen = [], gesehen = {};
    offen.forEach(function (e) { var p = e.payload || {}; var id = (p.ausgabebuchung && p.ausgabebuchung.ausgabestelle_id) || (p.wareneingang && p.wareneingang.ausgabestelle_id) || p.ausgabestelle_id; if (id) ids[id] = true; });
    Object.keys(ids).forEach(function (id) { R.journal(zustand, offen, id).forEach(function (e) { e.ast_id = id; if (e.buchung_id) gesehen[e.buchung_id] = true; zeilen.push(e); }); });
    offen.forEach(function (e) { var p = e.payload || {}; if (e.typ === "REDEMPTION_REVERSED" && !gesehen[p.buchung_id]) zeilen.push({ art: "storno", zeit: e.zeit_ereignis, buchung_id: p.buchung_id, hinweis: p.begruendung || "", ast_id: null }); });
    (zusatz || []).forEach(function (z) { if (z.ast_id) ids[z.ast_id] = true; zeilen.push(z); });
    zeilen.sort(function (a, b) { return Date.parse(a.zeit) - Date.parse(b.zeit); });
    return { ids: Object.keys(ids), zeilen: zeilen };
  }
  function pdfBlob(offen, zusatz, astId) {
    var d = pdfZeilen(offen, zusatz), mehrere = d.ids.length > 1, T = PDF_T;
    var sp = [{ t: T.spalten[0], b: 2.7 }, { t: T.spalten[1], b: 2.8 }, { t: T.spalten[2], b: 3 }, { t: T.spalten[3], b: 1.7, a: "r" }, { t: T.spalten[4], b: 1.2 }, { t: T.spalten[5], b: 2.6 }];
    if (mehrere) sp.push({ t: T.spalten[6], b: 2.4 });
    var zeilen = d.zeilen.map(function (e) {
      var a = art(e.artikel_id), e2 = a ? a.einheit : e.einheit;
      var was = e.art === "storno" ? "" : (e.art === "wareneingang" ? "+" + menge(e.menge, e2) : (e.art === "korrektur" || e.art === "startbestand" ? T.auf + " " + menge(e.menge, e2) : menge(e.menge, e2)));
      var z = [datumLang(e.zeit) + " " + uhrzeit(e.zeit), e.art === "storno" ? T.stornoZeile : journalWort(e) + (e.storniert ? " (" + T.storno + ")" : ""), a ? a.bezeichnung_de : "", was,
        e.buchung_id ? belegNr(e.buchung_id) : "", e.hinweis && e.art !== "startbestand" ? e.hinweis : ""];
      if (mehrere) z.push(e.ast_id && zustand.ausgabestellen[e.ast_id] ? stellenName(zustand.ausgabestellen[e.ast_id]) : "");
      return z;
    });
    var namen = d.ids.map(function (id) { return zustand.ausgabestellen[id] ? stellenName(zustand.ausgabestellen[id]) : ""; }).filter(Boolean);
    var jetzt = K.zeitBerlin(), kopf = [];
    if (!mehrere && !namen.length && astId && zustand.ausgabestellen[astId]) namen = [stellenName(zustand.ausgabestellen[astId])];
    if (!mehrere && namen.length) kopf.push(T.ast + ": " + namen[0]);
    kopf.push(T.erstellt + ": " + datumLang(jetzt) + " " + uhrzeit(jetzt));
    return FAPdf.erstellen({ titel: T.titel, kopf: kopf, spalten: sp, zeilen: zeilen, schluss: [zeilen.length === 1 ? T.summe1 : zeilen.length + " " + T.summeN, T.schluss], fuss: T.fuss, seite: T.seite, rtl: document.documentElement.dir === "rtl", sprache: document.documentElement.lang || "en" });
  }
  function exportieren() {
    if (!schicht || !schicht.ast) return meldung("e-meldung", ["Bitte zuerst eine Ausgabestelle wählen.", "Buchungen als PDF speichern ist nur möglich, solange eine Schicht an einer Ausgabestelle läuft."]);
    var astId = schicht.ast, name = zustand.ausgabestellen[astId] ? stellenName(zustand.ausgabestellen[astId]) : "diese Ausgabestelle";
    var offen = offeneBuchungenStelle(astId), expVor = ladeJson(EXPORTIERT, {}), kraft = kraftstoffOffen(astId, expVor);
    var anzahl = offen.length + kraft.anzahl;
    if (!anzahl) return meldung("e-meldung", ["Keine neuen Buchungen.", "Alle Buchungen von " + name + " sind bereits als PDF gespeichert."], "ok");
    var blob;
    try { blob = pdfBlob(offen, kraft.zeilen, astId); } catch (err) { return meldung("e-meldung", ["Buchungen von " + name + ": PDF", String(err && err.message || err)]); }
    FAPdf.speichern(blob, PDF_T.datei + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + K.zeitBerlin().slice(0, 16).replace(/[:T]/g, "-"));
    var exp = ladeJson(EXPORTIERT, {});
    offen.forEach(function (e) { exp[e.ereignis_id] = true; });   // nur Ereignisse dieser Ausgabestelle
    kraft.ids.forEach(function (id) { exp[id] = true; });
    localStorage.setItem(EXPORTIERT, JSON.stringify(exp));
    zeigeEinstellungen();
    meldung("e-meldung", [anzahl + " " + (anzahl === 1 ? PDF_T.msg[0] : PDF_T.msg[1]) + " von " + name + " " + PDF_T.msg[2], PDF_T.msg[3]], "ok");
  }

  /* Startbestände (Szenario) einmalig je Ausgabestelle und Artikel, wenn noch kein Bestand vorhanden ist */
  function startbestandSicherstellen() {
    return fetch("daten/anfangsbestand.jsonl").then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var evs = K.ausJsonl(t).map(function (e) { return inLaufendeWoche(e); }).filter(function (e) { return !zustand.angewendet[e.ereignis_id] && !zustand.bestand[K.bestandId(e.payload.ausgabestelle_id, e.payload.artikel_id)]; });
      evs.forEach(function (e) { uebernimmAlle([e], true); });
      demoBestandSicherstellen();
      if (evs.length) neuBerechnen();   // Bewegungen anderer Geräte auf den neuen Startbestand legen
      speichere();
    }).catch(function () {});
  }

  /* ---------- Kamera (wo der Browser Codes erkennen kann) ---------- */
  /* Kamera: Hauptkamera hinten (nicht Ultraweitwinkel), ca. 1920×1080, Dauerfokus wo die Kamera es meldet, Zoom 1× (Knopf 1,5×/2×)
     (js/scanner.js oeffneKamera). Erkennung in js/scanner.js (BarcodeDetector nur mit unterstützten Formaten, sonst bzw. nach
     ~1,5 s ohne Treffer zxing aus js/vendor). Das Eingabefeld für die Nummer bleibt immer sichtbar und nutzbar. */
  var kameraStopScan = null, kameraTipp = null, kameraLauf = 0, KAMERA_SPEICHER = "foodallo.retail.kamera.v1";
  function kameraGespeichert() { try { return localStorage.getItem(KAMERA_SPEICHER) || null; } catch (e) { return null; } }
  function kameraMerken(id) { try { if (id) localStorage.setItem(KAMERA_SPEICHER, id); else localStorage.removeItem(KAMERA_SPEICHER); } catch (e) { /* ohne Speicher */ } }
  function kameraStart(zielInput, absenden, meldeId, wahl) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.FAScanner) return meldung(meldeId, M.kameraFehlt);
    var formate = zielInput && zielInput.id === "rezept-eingabe" ? "alle" : "1d";
    kameraStop();
    var lauf = ++kameraLauf;
    kameraZiel = { input: zielInput, absenden: absenden, meldeId: meldeId };
    var box = $("kamera"); zielInput.parentNode.insertBefore(box, zielInput.nextSibling); box.hidden = false;
    $("kamera-status").textContent = "Kamera wird gestartet …"; $("kamera-diagnose").textContent = "";
    $("kamera-wechseln").hidden = true; $("kamera-zoom").hidden = true;
    wahl = wahl || {};
    var gewuenscht = wahl.deviceId || kameraGespeichert();
    window.FAScanner.oeffneKamera({ deviceId: gewuenscht, zoom: wahl.zoom }).then(function (k) {
      if (box.hidden || lauf !== kameraLauf) { k.strom.getTracks().forEach(function (t) { t.stop(); }); return; }
      kameraStrom = k.strom; kameraZiel.kamera = k;
      if (wahl.deviceId) kameraMerken(wahl.deviceId);
      var hinten = window.FAScanner.rueckkameras(k.geraete);
      $("kamera-wechseln").hidden = hinten.length < 2;
      var zk = k.kann && k.kann.zoom;
      if (zk && zk.max > 1) { $("kamera-zoom").hidden = false; $("kamera-zoom").textContent = "Zoom " + String(Math.round((k.extra.zoom || 1) * 10) / 10).replace(".", ",") + "×"; }
      var v = $("kamera-video"); v.srcObject = k.strom; var pl = v.play(); if (pl && pl.catch) pl.catch(function () {});
      $("kamera-status").textContent = "Suche Strichcode …";
      kameraTipp = setTimeout(function () {
        if (lauf === kameraLauf && !box.hidden) $("kamera-status").textContent = "Noch kein Strichcode erkannt – in der Customer App „Groß anzeigen“ antippen, Abstand 15–25 cm, ggf. Zoom oder Kamera wechseln. Oder die Nummer oben eintippen.";
      }, 8000);
      // Nur geprüfte und zweimal gleich gelesene Codes kommen hier an (js/scanner.js); Fehllesungen landen nie im Eingabefeld
      kameraStopScan = window.FAScanner.starte(v, function (w) {
        var z = kameraZiel; if (!z || !window.FAScanner.plausibel(w)) return;
        kameraStop(); z.input.value = w; z.absenden(w);
      }, function (st, wert) {
        if (st === "zxing-fehlt") $("kamera-status").textContent = "Erkennung nicht verfügbar – bitte Nummer eintippen.";
        if (st === "verworfen" && wert >= 3) $("kamera-status").textContent = "Strichcode noch nicht sicher gelesen – ruhig halten, etwas Abstand ändern oder „Groß anzeigen“ nutzen.";
        if (st === "erkennung") kameraDiagnose(k.spur, v, wert, k.extra);
      }, { formate: formate });
    }).catch(function () { if (lauf !== kameraLauf) return; kameraStop(); meldung(meldeId, M.kameraFehlt); zielInput.focus(); });
  }
  /* Nächste Rückkamera (Telefone mit Haupt-, Ultraweitwinkel- und Telekamera); die Wahl wird auf diesem Gerät gemerkt */
  function kameraWechseln() {
    var z = kameraZiel; if (!z || !z.kamera) return;
    var hinten = window.FAScanner.rueckkameras(z.kamera.geraete); if (hinten.length < 2) return;
    var i = hinten.map(function (d) { return d.deviceId; }).indexOf(z.kamera.deviceId);
    var naechste = hinten[(i + 1) % hinten.length].deviceId;
    kameraStart(z.input, z.absenden, z.meldeId, { deviceId: naechste });
  }
  /* Zoom 1× → 1,5× → 2× → 1× (nur bis zum Höchstwert der Kamera) */
  function kameraZoom() {
    var z = kameraZiel; if (!z || !z.kamera || !z.kamera.spur) return;
    var k = z.kamera, zk = k.kann.zoom || {}, jetzt = k.extra.zoom || 1, stufen = [1, 1.5, 2].filter(function (x) { return x <= (zk.max || 1); });
    var n = stufen.filter(function (x) { return x > jetzt + 0.01; })[0] || stufen[0] || 1;
    var e = window.FAScanner.kameraEinstellen(k.spur, n); k.extra.zoom = e.extra.zoom || n;
    $("kamera-zoom").textContent = "Zoom " + String(Math.round(k.extra.zoom * 10) / 10).replace(".", ",") + "×";
    kameraDiagnose(k.spur, $("kamera-video"), "", k.extra);
  }
  /* Kleine Diagnosezeile für Tests am echten Telefon: Erkennungsweg, Bildgröße, Fokus/Zoom */
  function kameraDiagnose(spur, v, weg, extra) {
    var s = spur && spur.getSettings ? spur.getSettings() : {}, d = $("kamera-diagnose"); if (!d) return;
    if (weg) d.dataset.weg = weg; weg = d.dataset.weg || "";
    var g = (s.width && s.height) ? s.width + "×" + s.height : (v.videoWidth ? v.videoWidth + "×" + v.videoHeight : "");
    d.textContent = "Erkennung: " + weg + (g ? " · Bild " + g : "") + (extra.focusMode ? " · Dauerfokus" : "") + (extra.zoom ? " · Zoom " + extra.zoom : "");
  }
  function kameraStop() {
    kameraLauf++;
    if (kameraTipp) { clearTimeout(kameraTipp); kameraTipp = null; }
    if (kameraStopScan) { kameraStopScan(); kameraStopScan = null; }
    if (kameraStrom) kameraStrom.getTracks().forEach(function (t) { t.stop(); });
    kameraStrom = null; var k = $("kamera"); if (k) k.hidden = true;
    var v = $("kamera-video"); if (v) v.srcObject = null;
  }

  /* ---------- Stepper ---------- */
  function stepper(inputId, nachher) {
    var inp = $(inputId);
    inp.parentNode.querySelectorAll("[data-schritt]").forEach(function (b) {
      b.addEventListener("click", function () {
        var s = Number(inp.step) || Math.abs(Number(b.dataset.schritt)) || 1, d = Number(b.dataset.schritt) < 0 ? -s : s;
        inp.value = String(Math.max(0, Math.round((zahlEin(inp.value) + d) * 1000) / 1000));
        if (nachher) nachher();
      });
    });
    inp.addEventListener("input", function () { if (nachher) nachher(); });
  }

  /* ---------- Start ---------- */

  /* ---------- Versorgungsstörung melden (seit 01.01.2027, nur Deutsch; Vertrag: ../data/ABGLEICH-SERVER.md) ----------
     Neue Kachel auf der Startseite. Filiale = Ausgabestelle der laufenden Schicht, Region = fiktive Region der Demo (Musterstadt, Musterkreis, Musterland,
     AGS 99101001, wie im Desktop-Reiter Versorgungsstörungen, b6b59aa). Die Meldung geht per POST an
     /v1/versorgungsstoerungen des Demo-Servers. Ohne Verbindung bleibt sie in der eigenen Warteschlange VS_SPEICHER und wird später
     gesendet (Start, online, focus, Takt, „Jetzt senden“). Erneutes Senden ist unschädlich (Server ist je id idempotent).
     Jede Meldung trägt die Generation, unter der sie entstand; nach einer Demo-Zurücksetzung werden offene Meldungen verworfen, nie erneut gesendet. */
  var VS_SPEICHER = "foodallo.retail.versorgungsstoerungen.v1";
  var VS_MAX_TEXT = 1000;
  var VS_REGION = { ags: "99101001", kommune: "Musterstadt", kreis: "Musterkreis", land: "Musterland" };   // nur fiktive Region in den Meldungen
  var vsLaeuft = false;
  function vsLaden() { var l = ladeJson(VS_SPEICHER, []); return Array.isArray(l) ? l.filter(function (m) { return m && m.id; }) : []; }
  function vsSpeichern(l) { try { localStorage.setItem(VS_SPEICHER, JSON.stringify(l)); } catch (e) { /* Speicher voll */ } }
  function vsOffen() { return vsLaden().filter(function (m) { return m.status === "offen"; }); }
  function vsRegion() { return { ags: VS_REGION.ags, kommune: VS_REGION.kommune, kreis: VS_REGION.kreis, land: VS_REGION.land }; }
  function vsNeueId(astId) {
    var d = new Date(), p = function (n, l) { return String(n).padStart(l || 2, "0"); };
    var z = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "T" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + p(d.getMilliseconds(), 3);
    return "FA-VS-" + astId + "-" + z + "-" + Math.random().toString(36).slice(2, 6);
  }
  function vsZeigeFormular() {
    $("f-vs").hidden = false; $("vs-bestaetigung").hidden = true;
    document.querySelectorAll('input[name="vs-art"]').forEach(function (r) { r.checked = false; });
    $("vs-text").value = ""; $("vs-datum").value = "";
    meldung("vs-meldung", null);
    var a = ast(), reg = vsRegion();
    $("vs-filiale").textContent = "Filiale: " + stellenName(a) + " (" + a.ausgabestelle_id + ")";
    $("vs-region").textContent = "Region: " + reg.kommune + ", " + reg.kreis + ", " + reg.land;
  }
  function vsAbsenden(e) {
    if (e) e.preventDefault();
    var artEl = document.querySelector('input[name="vs-art"]:checked'), art = artEl ? artEl.value : "";
    var text = $("vs-text").value.trim(), datum = $("vs-datum").value;
    if (!art) { meldung("vs-meldung", ["Bitte Food oder Nonfood wählen."]); return; }
    if (!text) { meldung("vs-meldung", ["Bitte die Störung kurz beschreiben."]); $("vs-text").focus(); return; }
    if (text.length > VS_MAX_TEXT) { meldung("vs-meldung", ["Die Beschreibung ist zu lang (höchstens " + VS_MAX_TEXT + " Zeichen)."]); return; }
    if (datum && !/^\d{4}-\d\d-\d\d$/.test(datum)) { meldung("vs-meldung", ["Bitte „Erwartet ab“ als Datum angeben oder leer lassen."]); return; }
    var a = ast();
    var m = { id: vsNeueId(a.ausgabestelle_id), zeitpunkt: K.zeitBerlin(), art: art, text: text, erwartetAb: datum || null,
      filiale: { id: a.ausgabestelle_id, name: stellenName(a) }, region: vsRegion(), status: "offen", generation: srvGeneration() };
    var l = vsLaden(); l.push(m); vsSpeichern(l);
    vsBestaetigung(m.id, "wartet");
    netz();
    vsSenden().then(function () {
      var x = vsLaden().filter(function (y) { return y.id === m.id; })[0];
      if (x && !$("vs-bestaetigung").hidden) vsBestaetigung(m.id, x.status);
    });
  }
  function vsBestaetigung(id, status) {
    var el = $("vs-bestaetigung-text"), t;
    if (status === "gesendet") t = ["Meldung gesendet.", "Vielen Dank. Die Meldung wurde an den Demo-Server übermittelt."];
    else if (status === "abgelehnt") t = ["Meldung nicht angenommen.", "Der Server hat die Meldung abgelehnt. Bitte die Marktleitung informieren."];
    else if (status === "verworfen") t = ["Meldung verworfen.", "Die Demodaten auf dem Server wurden zurückgesetzt."];
    else t = ["Meldung gespeichert.", srv.aktiv ? "Sie wird an den Demo-Server gesendet, sobald eine Verbindung besteht." : "Sie ist auf diesem Gerät gespeichert."];
    el.className = "meldung " + (status === "abgelehnt" || status === "verworfen" ? "hinweis" : "ok");
    el.innerHTML = "<strong>" + esc(t[0]) + "</strong><span>" + esc(t[1]) + "</span>";
    el.dataset.id = id;
    $("f-vs").hidden = true; $("vs-bestaetigung").hidden = false;
    window.scrollTo(0, 0);
  }
  function vsSenden() {   // sendet offene Meldungen nacheinander; antwortet immer
    if (!srv.aktiv || vsLaeuft || navigator.onLine === false) return Promise.resolve();
    var offen = vsOffen(); if (!offen.length) return Promise.resolve();
    vsLaeuft = true;
    var ep = resetEpoche;
    function eins(m) {
      var kopf = { "Content-Type": "application/json" }, gen = srvGeneration();
      if (gen !== null) kopf[GEN_KOPF] = String(gen);
      var ctl = typeof AbortController === "function" ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, SERVER_ZEITLIMIT) : null;
      var rumpf = { id: m.id, zeitpunkt: m.zeitpunkt, art: m.art, text: m.text, erwartetAb: m.erwartetAb || null, filiale: m.filiale, region: m.region };
      return fetch(serverBasis() + "/v1/versorgungsstoerungen", { method: "POST", headers: kopf, cache: "no-store", credentials: "omit", signal: ctl ? ctl.signal : undefined, body: JSON.stringify(rumpf) })
        .then(function (r) { return r.text().then(function (txt) { var j = null; try { j = JSON.parse(txt); } catch (x) { j = null; } return { status: r.status, json: j }; }); })
        .then(function (a) {
          clearTimeout(t);
          if (ep !== resetEpoche) return false;
          if (a.status === 409 && a.json && a.json.fehler === "generation") {
            var g = istGen(a.json.generation) ? a.json.generation : null;
            if (!(g !== null && srvGeneration() === g)) demoZuruecksetzen(g);
            return false;
          }
          var l = vsLaden(), x = l.filter(function (y) { return y.id === m.id; })[0];
          if (!x) return true;
          if (a.status === 200 || a.status === 201) { x.status = "gesendet"; vsSpeichern(l); return true; }
          if (a.status === 409 || a.status === 400 || a.status === 413 || a.status === 422) { x.status = "abgelehnt"; x.grund = a.json && a.json.fehler ? String(a.json.fehler).slice(0, 200) : "HTTP " + a.status; vsSpeichern(l); return true; }
          return false;   // 403, 415, 429, 5xx, Netz: später erneut
        }, function () { clearTimeout(t); return false; });
    }
    function weiter(i) {
      if (i >= offen.length || ep !== resetEpoche) return Promise.resolve();
      return eins(offen[i]).then(function (ok) { return ok ? weiter(i + 1) : undefined; });
    }
    return fremdStatusPruefen(FREMD_ZEITLIMIT).then(function (zurueck) {
      if (zurueck || ep !== resetEpoche) return undefined;   // Demo-Zurücksetzung erkannt: Meldungen der alten Generation sind verworfen
      ep = resetEpoche;
      return weiter(0);
    }).then(function () { vsLaeuft = false; netz(); vsBestaetigungAktualisieren(); }, function () { vsLaeuft = false; });
  }
  function vsBestaetigungAktualisieren() {
    var box = $("vs-bestaetigung"), el = $("vs-bestaetigung-text");
    if (!box || box.hidden || !el.dataset.id) return;
    var x = vsLaden().filter(function (y) { return y.id === el.dataset.id; })[0];
    vsBestaetigung(el.dataset.id, x ? x.status : "verworfen");
  }
  function vsZuruecksetzen() { try { localStorage.removeItem(VS_SPEICHER); } catch (e) { /* ohne Speicher */ } vsLaeuft = false; }

  function verdrahte() {
    document.querySelectorAll("[data-geh]").forEach(function (b) {
      b.addEventListener("click", function () {
        var z = b.dataset.geh;
        if (z === "gutschein" || z === "karte") return scanStarten(z);
        if (z === "rezept") return rezeptStarten();
        if (z === "scan-zurueck") return scanStarten(vorgang ? vorgang.modus : "gutschein");
        if (z === "person") { zeigePersonen(); return geh("person"); }
        geh(z);
      });
    });
    $("k-start").addEventListener("click", function () { geh("start"); });
    $("k-einstellungen").addEventListener("click", function () { geh("einstellungen"); });
    $("schicht-start").addEventListener("click", schichtBeginnen);
    $("f-vs").addEventListener("submit", vsAbsenden);
    $("vs-weitere").addEventListener("click", vsZeigeFormular);
    $("f-scan").addEventListener("submit", function (e) { e.preventDefault(); verarbeiteScan($("scan-eingabe").value); });
    $("person-fremd").addEventListener("click", function () { meldung("person-meldung", tankJetzt() ? [M.nichtImHaushalt[0], M.nichtImHaushalt[1].replace("einen eigenen Gutschein", "eine eigene Karte")] : M.nichtImHaushalt); });
    $("korb-buchen").addEventListener("click", korbBuchen);
    $("f-rezept").addEventListener("submit", function (e) { e.preventDefault(); rezeptPruefen($("rezept-eingabe").value); });
    $("rezept-buchen").addEventListener("click", rezeptBuchen);
    stepper("rezept-menge", rezeptKnopf); stepper("we-menge"); stepper("korr-menge");
    document.querySelectorAll("#s-rezept [data-menge]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!rezeptVorgang) return;
        var bs = bestand(insulinArtikel().artikel_id), max = Math.min(rezeptVorgang.rest, bs ? bs.menge : 0);
        $("rezept-menge").value = String(b.dataset.menge === "max" ? max : Math.min(Number(b.dataset.menge), max)); rezeptKnopf();
      });
    });
    $("beleg-start").addEventListener("click", function () { geh("start"); });
    $("beleg-drucken").addEventListener("click", function () { window.print(); });
    $("we-hinzu").addEventListener("click", wePositionHinzu);
    $("we-buchen").addEventListener("click", weBuchen);
    $("korr-buchen").addEventListener("click", korrekturBuchen);
    $("journal-aelter").addEventListener("click", function () { journalAlle = true; zeigeJournal(); });
    $("storno-buchen").addEventListener("click", stornoBuchen);
    $("e-schicht-ende").addEventListener("click", schichtBeenden);
    $("e-abgleich").addEventListener("click", function () { abgleichen(false); });
    $("e-export").addEventListener("click", exportieren);
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.FAScanner) {
      $("scan-kamera").hidden = false; $("rezept-kamera").hidden = false;
      $("scan-kamera").addEventListener("click", function () { kameraStart($("scan-eingabe"), verarbeiteScan, "scan-meldung"); });
      $("rezept-kamera").addEventListener("click", function () { kameraStart($("rezept-eingabe"), rezeptPruefen, "rezept-meldung"); });
    }
    $("kamera-stop").addEventListener("click", kameraStop);
    $("kamera-tippen").addEventListener("click", function () { var z = kameraZiel; kameraStop(); if (z) z.input.focus(); });
    $("kamera-wechseln").addEventListener("click", kameraWechseln);
    $("kamera-zoom").addEventListener("click", kameraZoom);
    window.addEventListener("online", netz); window.addEventListener("offline", netz); if ($("netz-senden")) $("netz-senden").addEventListener("click", function () { serverSenden("online"); vsSenden(); fremdHolen(); });
    window.addEventListener("popstate", function (e) {
      var s = e.state && e.state.s;
      if (!schicht) return geh("schicht", true);
      geh(s && s !== "schicht" ? s : "start", true);
    });
  }

  function start() {
    function j(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); }); }
    function optional(u) { return fetch(u, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
    function optionalText(u) { return fetch(u, { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).catch(function () { return ""; }); }
    Promise.all([j("../kern/stammdaten-ausgabestellen.json"), j("daten/artikel.json"), j("daten/demo-gutscheine.json"), j(SCHEMA_DATEI),
      optional("daten/demo-rezeptnachweise.json"), j("daten/demo-personen.json"), optional(REGISTER_DATEI), optional(ZUORDNUNG_DATEI),
      optional(DEMO_DATEI), optionalText(LOG_DATEI), optionalText("daten/anfangsbestand.jsonl"), optional(KARTEN_DATEI), optional(MEIER_DATEI)]).then(function (x) {
      stamm = { ausgabestellen: x[0].ausgabestellen, artikel: x[1].artikel };
      if (KS) KS.stammAnpassen(stamm);   // Total-Tankstelle dazu, drei entfallene Stellen nur aus der Auswahl (Speicher, Datei unverändert)
      seedGutscheine = inLaufendeWoche(x[2].gutscheine); schema = x[3]; testRezepte = (x[4] && x[4].nachweise) || []; personenSeed = x[5].personen;
      try { demo = baueDemo(x[8]); } catch (e) { demo = null; }
      if (demo) { seedGutscheine = seedGutscheine.concat([demo.gutschein]); personenSeed = personenSeed.concat(demo.personen); demoNamen = demo.namen; }
      try {
        var fk = baueFremdKarten(x[11], x[12], x[9]);
        fremdKarten = fk.karten; laufzeitEreignisse = fk.ereignisse; seedGutscheine = seedGutscheine.concat(fk.gutscheine);
        fk.gutscheine.forEach(function (g) { laufzeitGutscheine[g.gutschein_id] = true; });
      } catch (e) { fremdKarten = []; laufzeitEreignisse = []; }
      if (KS) fremdKarten = fremdKarten.filter(function (e) { return e.papierkarte_id !== KS.KARTE.papierkarte_id; }).concat([KS.kartenEintrag()]);
      register = listeAus(x[6]).concat(listeAus(x[7])); zuordnung = listeAus(x[7]); namenNeu();
      // Gespeicherte Kopien gemeinsamer Demo-Ereignisse (gleiche ereignis_id) durch die Fassung der laufenden Woche ersetzen
      var gemeinsam = {};
      K.ausJsonl(x[9] || "").concat(K.ausJsonl(x[10] || "")).forEach(function (e) { gemeinsam[e.ereignis_id] = inLaufendeWoche(e); gemeinsamIds[e.ereignis_id] = true; });
      // Eigene Buchungen mit IDs der Bezugswoche (FA-V-20261116-…, FA-PER-20261116) werden wie bei Customer und Desktop ebenfalls
      // abgebildet und zählen gegen den Gutschein der laufenden Woche; spätere eigene Buchungen bleiben unverändert.
      ereignisse = ohneAlteDemo(ladeJson(SPEICHER, [])).map(function (e) { return gemeinsam[e.ereignis_id] || inLaufendeWoche(e); });
      basisLesen(x[10]); ereignisse = altesBereinigen(ereignisse);
      serverAktivSetzen(); fremdLaden(); neuBerechnen();
      verdrahte(); netz(); serverStart();
      schicht = ladeJson(SCHICHT, null);
      if (schicht && (KS ? !KS.schichtGueltig(schicht) : !zustand.ausgabestellen[schicht.ast])) { schicht = null; try { localStorage.removeItem(SCHICHT); } catch (e) {} }
      return startbestandSicherstellen().then(function () { return abgleichen(true); }).then(function () {
        if (schicht) { kopf(); geh("start", true); } else { zeigeSchicht(); geh("schicht", true); }
      });
    }).catch(function () {
      $("main").innerHTML = "<section class='screen'><div class='meldung fehler'><strong>Die Anwendung konnte nicht starten.</strong><span>Bitte Seite neu laden. Hilft das nicht, die Marktleitung informieren.</span></div></section>";
    });
    swAnmelden();
  }

  /* Service Worker: bei jedem Start und bei Rückkehr in die App nach Updates fragen; übernimmt ein neuer Worker die Seite
     (skipWaiting + clients.claim in sw.js), einmal neu laden – aber nicht mitten in einem Vorgang mit offener Kamera. */
  function swAnmelden() {
    if (!("serviceWorker" in navigator)) return;
    var hatteSteuerung = !!navigator.serviceWorker.controller, neuGeladen = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hatteSteuerung || neuGeladen) return;
      neuGeladen = true;
      if (kameraStrom) { kameraStop(); }
      location.reload();
    });
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (reg) {
      reg.update().catch(function () {});
      document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") reg.update().catch(function () {}); });
    }).catch(function () {});
  }
  function versionZeigen() {
    var t = "Version " + APP_VERSION;
    document.querySelectorAll("[data-app-version]").forEach(function (el) { el.textContent = t; });
  }
  versionZeigen();
  if (KS_STUFE) KS_STUFE.beobachten(function () { ksAnwenden(); });
  start();
})();
