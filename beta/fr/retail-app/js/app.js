/* FoodAllo Retail App (English, beta) – user interface for till staff. Demonstration with fictional data.
   Business logic: shared core kern/foodallo_kern.js (FAKern) and js/retail.js (FARetail). Internal identifiers and field names of the
   synchronisation protocol (schema foodallo.abgleich.retail, version 1) are unchanged. Generated from the German app (beta/retail-app). */
(function () {
  "use strict";
  var K = window.FAKern, R = window.FARetail, KS = window.FAKraftstoff || null;
  if (KS) KS.init({
    get schicht() { return schicht; }, get zustand() { return zustand; }, get srv() { return srv; }, get fremd() { return fremd; },
    montagBerlin: function (t) { return montagBerlin(t); }, ladeJson: function (k, d) { return ladeJson(k, d); },
    serverPlanen: function () { serverPlanen(); }, netz: function () { netz(); }, art: function (id) { return art(id); }, menge: function (x, e) { return menge(x, e); }
  });
  var APP_VERSION = "fr-v4";
  var SPEICHER = "foodallo.retail.ereignisse.v1.fr";
  var EXPORTIERT = "foodallo.retail.exportiert.v1.fr";
  var SCHICHT = "foodallo.retail.schicht.v2.fr";
  var KASSE = 1;
  var NAMEN = "foodallo.retail.einwohner.v1.fr";
  var ABGLEICH = "foodallo.retail.abgleich.v1.fr";
  var SCHEMA_DATEI = "schema/foodallo-core.schema.v1.2.json";
  var LOG_DATEI = "data/ereignislog.jsonl";
  var REGISTER_DATEI = "data/melderegister/melderegister_sampletown.json";
  var ZUORDNUNG_DATEI = "daten/melderegister-zuordnung.json";

  var DEMO_DATEI = "data/demo-becker.json";
  var KARTEN_DATEI = "daten/desktop-karten.json", MEIER_DATEI = "data/demo-meier.json";
  var DEMO_GUTSCHEIN = /^FA-V-\d{8}-900001$/;
  var DEMO_AST = "FA-R-14729140-0003";
  var DEMO_BESTAND = "Stock initial de démonstration, carte de rationnement Becker";
  var DEMO_BESTAND_KARTEN = "Stock initial de démonstration, cartes de rationnement Meier et Schulze";
  function istDemoBestand(t) { t = String(t || ""); return t.indexOf(DEMO_BESTAND) === 0 || t.indexOf(DEMO_BESTAND_KARTEN) === 0; }

  var stamm = null, seedGutscheine = [], personenSeed = [], schema = null, testRezepte = [], ereignisse = [], zustand = null;
  var schicht = null, wahl = { ast: null }, namen = {};
  var vorgang = null, rezeptVorgang = null, wePositionen = [], weArtikel = null, korrektur = null, stornoBuchung = null, journalAlle = false;
  var kameraStrom = null, kameraZiel = null;
  var demo = null, demoNamen = [];
  var fremdKarten = [], laufzeitEreignisse = [], laufzeitGutscheine = {}, gescanntJeBuchung = {};

  var EINHEIT = { kg: "kg", L: "litres", rolle: "rouleaux", IE: "unités", pack: "paquets" };
  var EINHEIT_1 = { rolle: "rouleau", pack: "paquet", IE: "unité" };
  var SCHRITT = { kg: 0.5, L: 0.5, rolle: 1, IE: 100, pack: 1 };
  var TYP = { supermarket: "Supermarché", convenience: "Épicerie", pharmacy: "Pharmacie", fuel: "Station-service" };
  var WOCHENTAG = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
  var KORREKTUR_GRUENDE = [
    { anlass: "inventur", text: "Inventaire – recompté" },
    { anlass: "korrektur", text: "Casse ou avarie" },
    { anlass: "korrektur", text: "Démarque ou vol" },
    { anlass: "korrektur", text: "Corriger une erreur d’enregistrement" },
    { anlass: "sonstige", text: "Autre" }
  ];
  var STORNO_GRUENDE = ["Mauvaise quantité enregistrée", "Mauvais article enregistré", "Marchandise retournée", "Mauvaise carte de rationnement ou mauvaise personne"];

  var M = {
    leer: ["Veuillez scanner le code ou saisir le numéro.", "Le code s’affiche dans l’application du client sous « Carte de rationnement de votre foyer » (votre numéro de carte)."],
    karteLeer: ["Veuillez saisir le numéro de carte ou scanner le code-barres.", "Le numéro est imprimé en bas de la carte de rationnement papier."],
    nichtGefunden: ["Carte de rationnement introuvable.", "Vérifiez le numéro ou scannez de nouveau le code. Si le problème persiste, orientez le client vers le service des résidents de l’administration municipale."],
    karteNichtGefunden: ["Carte de rationnement papier introuvable.", "Vérifiez le numéro de carte et saisissez-le de nouveau. Si le problème persiste, orientez le client vers le service des résidents de l’administration municipale."],
    karteMehrdeutig: ["Cette carte de rationnement papier ne peut pas être attribuée sans ambiguïté.", "Ne distribuez aucune marchandise et orientez le client vers le service des résidents de l’administration municipale."],
    mehrdeutig: ["Le numéro correspond à plusieurs cartes de rationnement.", "Veuillez scanner le code ou saisir le numéro complet."],
    eingeloest: ["Carte de rationnement déjà entièrement utilisée.", "Aucune autre distribution n’est possible cette semaine. La prochaine carte de rationnement est valable à partir de lundi."],
    gesperrt: ["Cette carte de rationnement a été annulée et n’est plus valable.", "Ne distribuez aucune marchandise. Orientez le client vers le service des résidents de l’administration municipale."],
    rezeptStattGutschein: ["Ceci est un justificatif d’ordonnance, pas une carte de rationnement.", "L’insuline n’est disponible qu’en pharmacie. Veuillez y orienter le client."],
    nichtImHaushalt: ["Cette personne ne fait pas partie du foyer – veuillez vérifier sa pièce d’identité.", "Seuls les membres du foyer peuvent effectuer le retrait. Les autres personnes ont besoin de leur propre carte de rationnement."],
    nichtBestaetigt: ["L’identité de cette personne n’a pas encore été confirmée.", "Ne distribuez aucune marchandise. La personne peut faire confirmer son identité au service des résidents de l’administration municipale."],
    keinMitglied: ["Personne dans ce foyer n’a encore été confirmé.", "Ne distribuez aucune marchandise et orientez le client vers le service des résidents de l’administration municipale."],
    wasser: ["L’eau potable n’est disponible que pendant une perturbation de l’approvisionnement déclarée.", "Aucune perturbation n’est actuellement déclarée. Ne distribuez pas d’eau potable sur cette carte de rationnement."],
    nichtsGewaehlt: ["Aucune quantité sélectionnée pour l’instant.", "Utilisez + pour saisir la quantité par article, puis touchez « " + (window.FoodAlloKartenstufe ? (window.FoodAlloKartenstufe.aktuell() === 2 ? "Enregistrer le retrait" : "Enregistrer l’achat") : " Enregistrer la distribution ") + " »."],
    allesAbgeholt: ["Il ne reste rien pour ce foyer cette semaine.", "Aucune autre distribution possible. La prochaine carte de rationnement est valable à partir de lundi."],
    nichtsVorraetig: ["Cet article n’est pas en stock pour le moment.", "Veuillez enregistrer une réception de marchandises ou orienter le client vers un autre point de distribution."],
    rezeptLeer: ["Veuillez scanner le justificatif d’ordonnance.", "Le code est imprimé sur le justificatif d’ordonnance apporté par le client."],
    rezeptUngueltig: ["Le justificatif d’ordonnance n’est pas valable.", "Veuillez scanner de nouveau. Si le problème persiste, ne délivrez pas d’insuline et orientez le client vers son cabinet médical."],
    rezeptBeliefert: ["L’ordonnance a déjà été entièrement délivrée.", "Plus d’insuline sur cette ordonnance. Une nouvelle ordonnance est nécessaire."],
    rezeptPerson: ["Insuline uniquement pour la personne nommée sur l’ordonnance.", "Veuillez vérifier sa pièce d’identité. Le retrait par d’autres personnes n’est pas possible."],
    ausweisFehlt: ["Veuillez d’abord vérifier la pièce d’identité.", "Cochez la case si la personne qui effectue le retrait est titulaire de l’ordonnance."],
    insulinKeinBestand: ["L’insuline n’est pas en stock pour le moment.", "Veuillez enregistrer une réception de marchandises ou orienter le client vers une autre pharmacie."],
    lieferschein: ["Veuillez saisir le numéro du bon de livraison.", "Il est imprimé en haut du bon de livraison."],
    keinePosition: ["Aucune ligne saisie pour l’instant.", "Touchez un article, saisissez la quantité livrée et touchez « Ajouter la ligne »."],
    mengeFehlt: ["Veuillez saisir une quantité supérieure à 0.", "Utilisez + ou le clavier."],
    sonstigesNotiz: ["Veuillez saisir une remarque.", "Pour « Autre », indiquez brièvement pourquoi le stock est corrigé."],
    grundFehlt: ["Veuillez choisir un motif.", "Touchez le motif correspondant, puis enregistrez de nouveau."],
    offline: ["Synchronisation impossible pour le moment.", "Les données de synchronisation sont injoignables. Les opérations restent enregistrées sur l’appareil. Synchronisez de nouveau plus tard."],
    nurZusatz: ["L’eau potable n’est disponible qu’avec la carte d’eau potable supplémentaire.", "La perturbation de l’approvisionnement a été déclarée. Veuillez scanner le code dans l’application du client ou la carte d’eau potable papier. Dans l’application du client, elle s’appelle « Carte d’eau potable supplémentaire due à une perturbation de l’approvisionnement »."],
    zusatzVerfallen: ["La carte d’eau potable supplémentaire a expiré.", "La perturbation de l’approvisionnement est terminée ; le reste est donc caduc. Ne distribuez plus d’eau potable sur cette carte."],
    kameraFehlt: ["Caméra non disponible.", "Veuillez saisir le numéro ou utiliser le scanner manuel."],
    allgemein: ["Enregistrement impossible.", "Veuillez réessayer. Si cela se reproduit, informez la direction du magasin."]
  };

  function uebersetze(f) {
    f = String(f || "");
    var t = [
      [/Base allocation.*open/, ["Aucune quantité n’a encore été libérée pour cet article cette semaine.", "Veuillez réessayer plus tard."]],
      [/[Ii]nitial stock/, ["Aucun stock n’a encore été saisi pour cet article.", "Saisissez le stock initial sous « Stock », puis enregistrez de nouveau."]],
      [/^zusatz$/, M.nurZusatz],
      [/lapsed|ended/, M.zusatzVerfallen],
      [/supply disruption|[Dd]isruption|nur_bei_stoerung/, M.wasser],
      [/confirmed member|confirmed household member/, M.nichtImHaushalt],
      [/[Pp]erson.*not.*confirmed/, M.nichtBestaetigt],
      [/[Pp]rescription holder/, M.rezeptPerson],
      [/fully dispensed|exceeds prescription remainder/, M.rezeptBeliefert],
      [/not yet valid/, ["L’ordonnance n’est pas encore valable.", "Veuillez demander au client de revenir à la date indiquée."]],
      [/Prescription.*expired|not valid at the time of booking/, ["L’ordonnance a expiré.", "Ne délivrez pas d’insuline. Le client a besoin d’une nouvelle ordonnance."]],
      [/[Pp]rescription record|[Cc]hecksum|Prescription ID|Prescribed quantity|Validity period/, M.rezeptUngueltig],
      [/Prescription required/, ["Insuline uniquement sur justificatif d’ordonnance.", "Veuillez scanner le justificatif d’ordonnance."]],
      [/[Pp]harmac/, ["Cet article n’est délivré qu’en pharmacie.", "Veuillez orienter le client vers une pharmacie."]],
      [/not (dispensed|stocked) here/, ["Cet article n’est pas proposé ici.", "Veuillez choisir un autre article."]],
      [/Ration card is storniert/, M.gesperrt],
      [/abgelaufen|expired|Period.*closed/, ["Cette carte de rationnement n’est pas valable pour cette semaine.", "Aucune distribution sur cette carte de rationnement."]],
      [/Ration card.*unknown/, M.nichtGefunden],
      [/Base quota.*exhausted|exceeds ration card remainder/, M.allesAbgeholt],
      [/remaining stock/, ["Stock insuffisant.", "Réduisez la quantité ou enregistrez une réception de marchandises."]],
      [/no item|Item missing/, ["Cet article ne figure pas sur la carte de rationnement.", "Ne distribuez que les articles affichés."]],
      [/[Uu]nit/, ["Mauvaise unité.", "Saisissez la quantité dans l’unité indiquée."]],
      [/already cancelled/, ["Cette opération a déjà été annulée.", "Plus rien à faire."]],
      [/[Qq]uantity/, M.mengeFehlt],
      [/different distribution point/, ["Cette opération appartient à un autre point de distribution.", "Annulez uniquement là où elle a été enregistrée."]],
      [/[Rr]eason/, M.grundFehlt],
      [/[Pp]aper card.*several/, M.karteMehrdeutig],
      [/[Pp]aper card/, M.karteNichtGefunden]
    ];
    for (var i = 0; i < t.length; i++) if (t[i][0].test(f)) return t[i][1];
    return M.allgemein;
  }

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function zahl(x) { return Number(x).toLocaleString("fr-FR", { maximumFractionDigits: 3 }); }
  function einheit(e, n) { return (n === 1 && EINHEIT_1[e]) || EINHEIT[e] || ""; }
  function menge(x, e) { return zahl(x) + " " + einheit(e, Number(x)); }
  function zahlEin(v) { var n = parseFloat(String(v || "").replace(",", ".")); return isFinite(n) ? n : 0; }
  function datum(d) { return WOCHENTAG[d.getDay()] + ", " + ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2); }
  function uhrzeit(z) { var d = new Date(z); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function datumLang(z) { return new Date(z).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }); }
  function heute(z) { return new Date(z).toDateString() === new Date().toDateString(); }
  function zeitText(z) { return (heute(z) ? "aujourd’hui" : datumLang(z)) + ", " + uhrzeit(z) + ""; }
  function kurzNr(id) { return String(id || "").replace(/[^0-9A-Za-z]/g, "").slice(-6); }
  function belegNr(bid) { return String(bid || "").slice(-4).toUpperCase(); }
  function art(id) { return zustand.artikel[id]; }
  function ast() { return zustand.ausgabestellen[schicht.ast]; }
  function istApotheke() { return ast().typ === "pharmacy"; }
  function passt(a) { var s = ast(); return a.abgabekanal === "beide" || a.abgabekanal === s.abgabekanal; }
  function adresse(a) { return K.formatiereOrt(a); }
  function stellenName(a) { return K.anzeigeNameEindeutig(a, (stamm && stamm.ausgabestellen) || []); }
  function runde3(x) { return Math.round(x * 1000) / 1000; }
  function bestand(artikelId) { if (KS && KS.istTankstelle() && KS.istKraftArtikel(artikelId)) return KS.bestand(artikelId); return zustand.bestand[K.bestandId(schicht.ast, artikelId)] || null; }
  function insulinArtikel() { var ks = Object.keys(zustand.artikel).filter(function (k) { return zustand.artikel[k].rezeptpflicht; }); return ks.length ? zustand.artikel[ks[0]] : null; }
  function istZusatz(g) { return K.gutscheinAnlass(g) === "stoerung"; }
  /* Zusatzkarten mit Stufenbezeichnung (Übertragung des deutschen Stands 19641a5) */
  function ksEndung() { return kartenstufe() === 2 ? "bon d’approvisionnement" : "certificat d’autorisation"; }
  function stufenName(basis) { return KS_STUFE ? basis + " – " + ksEndung() : basis; }
  function kraftKartenName() { return stufenName(KS ? KS.KARTENWORT : "Carte complémentaire carburant"); }
  function wasserKartenName() { return stufenName("Carte d’eau potable"); }
  function gutscheinWort(g) { if (KS && KS.istKraftGutschein(g)) return kraftKartenName(); return vorgang && vorgang.modus === "karte" ? (istZusatz(g) ? wasserKartenName() : (KS_STUFE ? ksText().name : "Carte de rationnement papier")) : (istZusatz(g) ? "Carte d’eau potable supplémentaire" : "Carte de rationnement"); }

  function meldung(id, m, artTxt) {
    var el = $(id);
    if (!m) { el.innerHTML = ""; el.className = "meldung"; return; }
    el.className = "meldung " + (artTxt || "fehler");
    el.innerHTML = "<strong>" + esc(m[0]) + "</strong>" + (m[1] ? "<span>" + esc(m[1]) + "</span>" : "");
  }

  function zeitraum(g) {
    var m = /(\d{4})(\d{2})(\d{2})$/.exec(g.periode_id || "");
    if (!m) return null;
    var von = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0), bis = new Date(von.getTime());
    bis.setDate(bis.getDate() + 6); bis.setHours(23, 59, 59);
    return { von: von, bis: bis };
  }

  function ladeJson(k, d) { try { return JSON.parse(localStorage.getItem(k) || "") || d; } catch (e) { return d; } }
  function speichere() { localStorage.setItem(SPEICHER, JSON.stringify(ereignisse)); abgleichSchreiben(); }

  var ABGLEICH_SPEICHER = "foodallo.abgleich.retail.v1.fr", ABGLEICH_KANAL = "foodallo-abgleich-fr", ABGLEICH_SCHEMA = "foodallo.abgleich.retail", ABGLEICH_VERSION = 1;
  var gemeinsamIds = {}, abgleichKanal = null;

  var DESKTOP_GUTSCHEIN_HAUSHALTE = ["FA-HH-14729140-000123", "FA-HH-14729140-000124"];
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
      if (gk && eigen && gk !== eigen) x.alias_von = eigen;
      var dg = desktopGutschein(g); if (dg) x.gutschein_id = dg;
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
    } catch (err) {   }
  }

  var SERVER_NEU = "https://demo.foodallo.com";
  var SERVER_URL = "https://demo.foodallo.com";
  var SERVER_NEU_FREIGEGEBEN = false;
  var SERVER_HERKUNFT = "https://foodallo.github.io", SERVER_TEST = "foodallo.abgleich.server.test.fr";
  var SERVER_ZUSTAND = "foodallo.abgleich.retail.server.v1.fr";
  var SERVER_STAPEL = 100, SERVER_TAKT = 60000, SERVER_PAUSE_MIN = 30000, SERVER_PAUSE_MAX = 900000, SERVER_ZEITLIMIT = 15000;
  var resetEpoche = 0;
  var GEN_KOPF = "X-FoodAllo-Generation";
  var srv = { aktiv: false, laeuft: false, pause: 0, stufe: 0, stapel: SERVER_STAPEL, gesperrt: null, plan: null, timer: null };
  function srvZustand() {
    var z = ladeJson(SERVER_ZUSTAND, null);
    if (!z || typeof z !== "object") z = {};
    z.bestaetigt = z.bestaetigt && typeof z.bestaetigt === "object" ? z.bestaetigt : {};
    z.abgelehnt = z.abgelehnt && typeof z.abgelehnt === "object" ? z.abgelehnt : {};
    return z;
  }
  function srvSpeichern(z) { try { localStorage.setItem(SERVER_ZUSTAND, JSON.stringify(z)); } catch (e) {   } }
  function srvOffen(z) {
    return abgleichLesen().ereignisse.filter(function (x) { return x && x.ereignis_id && !z.bestaetigt[x.ereignis_id] && !z.abgelehnt[x.ereignis_id]; });
  }

  function istGen(g) { return typeof g === "number" && isFinite(g) && g >= 1 && Math.floor(g) === g; }
  function srvGeneration() { var g = srvZustand().generation; return istGen(g) ? g : null; }
  function generationPruefen(g) {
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
    try { localStorage.removeItem(ABGLEICH_SPEICHER); localStorage.removeItem(EXPORTIERT); localStorage.removeItem(ABGLEICH); } catch (e) {   }
    srvSpeichern(z);
    if (KS) KS.zuruecksetzen();
    vsZuruecksetzen();
    ereignisse = []; gescanntJeBuchung = {}; fremd.fehlerZeit = 0; fremd.pause = 0; fremd.laeuft = null; fremd.statusPruefung = 0;
    fremdZuruecksetzen();
    vorgang = null; rezeptVorgang = null; wePositionen = []; weArtikel = null; korrektur = null; stornoBuchung = null;
    try { localStorage.setItem(SPEICHER, "[]"); } catch (e) {   }
    if (zustand) neuBerechnen();
    var ep = resetEpoche;
    var hinweis = $("demo-reset");
    if (hinweis) { hinweis.hidden = false; hinweis.textContent = "Les données de démonstration sur le serveur ont été réinitialisées. Les opérations locales de cet appareil ont été supprimées."; setTimeout(function () { if (ep === resetEpoche) hinweis.hidden = true; }, 20000); }
    var fertig = function () {
      if (ep !== resetEpoche || !zustand) return;
      if (fremd.ereignisse.length) neuBerechnen();
      if (schicht) { kopf(); if (!$("s-schicht").hidden) {   } else geh("start", true); }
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
    el.textContent = "Synchronisation partagée (serveur de démonstration) : " + best + " confirmée(s), " + off + " en attente" + (abg ? ", " + abg + " refusée(s)" : "") +
      (srv.gesperrt ? ". Envoi suspendu jusqu’au rechargement (réponse " + srv.gesperrt + ")." : (off && navigator.onLine === false ? ". Envoi dès que l’appareil sera de nouveau en ligne." : ".")) +
      " Autres appareils : " + fremd.zaehlt + " retrait(s) pris en compte" + (fremd.aktualisiert ? ", état à " + uhrzeit(fremd.aktualisiert) : "") + "." +
      (fremd.ueberzogen.length ? " Attention : " + fremd.ueberzogen.length + " ligne(s) ont été dépassées sur plusieurs appareils sans connexion (signalées pour vérification)." : "");
  }
  function srvPause(retryAfter) {
    srv.stufe = Math.min(srv.stufe + 1, 10);
    var ms = Math.min(SERVER_PAUSE_MAX, SERVER_PAUSE_MIN * Math.pow(2, srv.stufe - 1));
    if (retryAfter && isFinite(Number(retryAfter))) ms = Math.min(SERVER_PAUSE_MAX, Math.max(ms, Number(retryAfter) * 1000));
    srv.pause = Date.now() + ms; srvAnzeige();
  }
  function srvAntwort(a, stapel) {
    var s = a.status, z, ids = {}, n = 0;
    if (s === 409 && a.json && typeof a.json === "object" && a.json.fehler === "generation") {
      var gen = istGen(a.json.generation) ? a.json.generation : null;
      if (gen !== null && srvGeneration() === gen) { srvPause(null); return; }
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
      if (n === 0) { srvPause(null); return; }
      srv.stufe = 0; srv.pause = 0; srvAnzeige();
      if (n < stapel.length) srvPause(null); else setTimeout(function () { serverSenden("weiter"); }, 0);
      return;
    }
    if (s === 413 || s === 400) {
      if (stapel.length > 1) { srv.stapel = Math.max(1, Math.floor(stapel.length / 2)); setTimeout(function () { serverSenden("weiter"); }, 0); return; }
      srv.gesperrt = s; srvAnzeige(); return;
    }
    if (s === 403 || s === 415 || (s >= 400 && s < 500 && s !== 429)) { srv.gesperrt = s; srvAnzeige(); return; }
    srvPause(a.retry);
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
  function serverPlanen() {
    if (!srv.aktiv || srv.plan) return;
    srv.plan = setTimeout(function () { srv.plan = null; serverSenden("neu"); }, 300);
  }

  function istLokalerHost() { var h = window.location.hostname; return window.location.protocol === "file:" || h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1" || /\.localhost$/.test(h); }

  function serverFernZiel() { return SERVER_NEU_FREIGEGEBEN && window.location.origin === SERVER_HERKUNFT ? SERVER_NEU : SERVER_URL; }
  var SPRACHE_PFAD = "/fr";
  function serverBasis() {
    if (istLokalerHost()) return SERVER_URL + SPRACHE_PFAD;
    return SPRACHE_PFAD;
  }
  function serverAktivSetzen() {
    try {
      var test = localStorage.getItem(SERVER_TEST) === "1";
      srv.aktiv = istLokalerHost() ? test : window.location.origin !== SERVER_HERKUNFT;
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
    serverSenden("start"); fremdHolen();
  }

  var FREMD_SPEICHER = "foodallo.abgleich.retail.fremd.v1.fr", FREMD_SCHEMA = "foodallo.abgleich.retail.fremd";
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
    try { localStorage.setItem(FREMD_SPEICHER, JSON.stringify({ schema: FREMD_SCHEMA, version: 1, typen: 2, seit: fremd.seit, aktualisiert: fremd.aktualisiert, ereignisse: fremd.ereignisse })); } catch (e) {   }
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
  function fremdAufnehmen(d) {
    var eigene = {}, neu = false;
    abgleichLesen().ereignisse.forEach(function (x) { if (x && x.ereignis_id) eigene[x.ereignis_id] = true; });
    d.ereignisse.forEach(function (x) {
      if (!x || typeof x !== "object" || typeof x.ereignis_id !== "string" || fremd.ids[x.ereignis_id] || eigene[x.ereignis_id] || gemeinsamIds[x.ereignis_id]) return;
      if (!(((x.typ === "ausgabe" || x.typ === "storno") && typeof x.buchung_id === "string") || ((x.typ === "wareneingang" || x.typ === "bestandskorrektur") && typeof x.ausgabestelle_id === "string"))) return;
      fremd.ids[x.ereignis_id] = true; fremd.ereignisse.push(fremdKompakt(x)); neu = true;
    });
    return neu;
  }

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
    else { el.hidden = false; el.textContent = fremd.aktualisiert ? "État au " + uhrzeit(fremd.aktualisiert) + " (retraits sur d’autres appareils)" : "État : pas encore synchronisé avec d’autres appareils"; }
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
        if (ep !== resetEpoche) throw new Error("Reset");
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

  function vorEinloesung(nurWennAlt) {
    if (!srv.aktiv || navigator.onLine === false) { fremdAnzeige(); return Promise.resolve({ ok: false }); }
    if (fremd.fehlerZeit && Date.now() - fremd.fehlerZeit < FREMD_SPERRE) return Promise.resolve({ ok: false });
    if (nurWennAlt && Date.now() - fremd.letzteOk < 5000) return Promise.resolve({ ok: true });
    return fremdHolen(true).then(function (r) { if (!r.ok && !r.aus && !fremd.fehlerZeit) fremd.fehlerZeit = Date.now(); fremdAnzeige(); return r; });
  }

  function montagBerlin(jetzt) {
    var t = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(jetzt || Date.now()));
    var d = new Date(Date.UTC(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1, Number(t.slice(8, 10))));
    d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
    return d.toISOString().slice(0, 10).replace(/-/g, "");
  }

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
  function wocheAb() { var m = /(\d{4})(\d{2})(\d{2})$/.exec(montagBerlin()); return ", semaine à partir du " + m[3] + "/" + m[2] + "/" + m[1]; }
  function demoBestandHinweis() { var m = /(\d{4})(\d{2})(\d{2})$/.exec(demo.periode_id); return DEMO_BESTAND + ", semaine à partir du " + m[3] + "/" + m[2] + "/" + m[1]; }
  function kartenBestandHinweis() { return DEMO_BESTAND_KARTEN + wocheAb(); }
  function aktuellerHinweis(t) { return (demo && t === demoBestandHinweis()) || (fremdKarten.length && t === kartenBestandHinweis()); }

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

  function demoBestandSicherstellen() {
    if (demo) bestandFuer(demoBestandHinweis(), demo.ausgabestellen, demo.gutschein.positionen);
    if (fremdKarten.length) bestandFuer(kartenBestandHinweis(), DEMO_STELLEN, kartenMengen());
  }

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

  function istDemoGutschein(id) { return !!id && DEMO_GUTSCHEIN.test(id); }
  function baueFremdKarten(map, meier, logText) {
    var liste = [], pk = {};
    function dazu(e) {
      if (!e || !/^FA-PK-\d{8}-\d{6}$/.test(e.papierkarte_id || "") || !/^FA-HH-\d{8}-\d{6}$/.test(e.haushalt_id || "") || pk[e.papierkarte_id]) return;
      if (!K.papierkartenCode(e.papierkarte_id)) return;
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
      if (String(logText || "").indexOf('"' + e.gutschein.gutschein_id + '"') >= 0) { e.art = "ohne"; return; }
      e.gutschein_id = g.gutschein_id; gutscheine.push(g);
    });

    ((map && map.stoerungen) || []).forEach(function (ev) { if (ev && ev.typ === "SUPPLY_DISRUPTION_DECLARED") evs.push(ev); });
    return { karten: liste.filter(function (e) { return e.art !== "ohne"; }), gutscheine: gutscheine, ereignisse: evs };
  }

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

  function uebernimmAlle(evs, ohneSpeichern) {
    var neu = evs.filter(function (e) { return !zustand.angewendet[e.ereignis_id]; });
    if (!neu.length) return { ok: true, doppelt: true };
    var r = R.wendeAlleAn(zustand, schema, neu);
    if (!r.ok) return r;
    zustand = r.zustand;
    Array.prototype.push.apply(ereignisse, neu);
    if (fremd.ueberzogen.length && neu.some(function (e) { return e.typ === "REDEMPTION_REVERSED"; })) neuBerechnen();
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
  function offeneBuchungenStelle(astId) {
    return offeneBuchungen().filter(function (e) { return ereignisStelle(e) === astId; });
  }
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

  function mitglieder(haushaltId) {
    return Object.keys(zustand.personen).filter(function (p) { return zustand.personen[p].haushalt_id === haushaltId; }).sort();
  }
  function personName(pid, nr) {
    var n = namen[pid];
    if (n && (n.vorname || n.nachname)) return [n.vorname, n.nachname].filter(Boolean).join(" ");
    return nr ? "Personne " + nr + " (nom non enregistré)" : "Titulaire de l’ordonnance (nom non enregistré)";
  }
  function personZusatz(pid) {
    var n = namen[pid], t = [];
    if (n && n.geburtsdatum) t.push("born " + datumLang(n.geburtsdatum));
    if (n && n.ausweis) t.push("Pièce d’identité se terminant par " + String(n.ausweis).slice(-4));
    return t.join(" · ");
  }
  function haushaltName(hid) {
    var zaehl = {}, best = null, ms = mitglieder(hid);
    ms.forEach(function (p) { var n = namen[p]; if (n && n.nachname) zaehl[n.nachname] = (zaehl[n.nachname] || 0) + 1; });
    Object.keys(zaehl).forEach(function (k) { if (!best || zaehl[k] > zaehl[best]) best = k; });
    if (!best) return "Foyer (nom non enregistré)";
    return "Foyer " + best + ", " + ms.length + (ms.length === 1 ? " personne" : " personnes");
  }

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

  function leseListe(text) {
    var t = String(text).trim();
    if (t.charAt(0) === "{" || t.charAt(0) === "[") return listeAus(JSON.parse(t));
    var zeilen = t.split(/\r?\n/).filter(function (z) { return z.trim(); }), tr = zeilen[0].indexOf(";") >= 0 ? ";" : ",";
    var kopf = zeilen[0].split(tr).map(function (s) { return s.trim().toLowerCase(); });
    return zeilen.slice(1).map(function (z) { var w = z.split(tr), o = {}; kopf.forEach(function (k, i) { o[k] = (w[i] || "").trim(); }); return o; });
  }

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
    var vt = v ? " " + v + " signalement(s) de perturbation pas encore envoyé(s) au serveur." : "";
    if (!on) { text = "Hors ligne – les opérations sont enregistrées sur l’appareil." + (n ? " " + n + " opération(s) pas encore envoyée(s) au serveur." : "") + vt; }
    else if (v && !n) { text = vt.trim(); knopf = true; warn = true; }
    else if (srv.gesperrt && n) { text = "Envoi suspendu (réponse " + srv.gesperrt + "). Rechargez la page. En attente : " + n; warn = true; }
    else if (n) { text = n + " opération(s) pas encore envoyée(s) au serveur." + vt; knopf = true; warn = true; }
    el.hidden = !text; el.classList.toggle("offen", warn && on);
    tx.textContent = text; kn.hidden = !knopf;
  }

  function zeigeSchicht() {
    var aktive = stamm.ausgabestellen.filter(KS ? KS.waehlbar : function (a) { return a.aktiv !== false && (a.rolle === "kern" || a.rolle === "kern_insulin"); });
    var box = $("ast-liste"); box.innerHTML = "";
    aktive.forEach(function (a) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "wahl"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", wahl.ast === a.ausgabestelle_id ? "true" : "false");
      b.innerHTML = "<strong>" + esc(stellenName(a)) + "</strong><span>" + esc(TYP[a.typ] || "Point de distribution") + " · " + esc(adresse(a)) + "</span>";
      b.addEventListener("click", function () { wahl.ast = a.ausgabestelle_id; zeigeSchicht(); });
      box.appendChild(b);
    });
    $("schicht-start").disabled = !wahl.ast;
  }

  function schichtBeginnen() {
    if (!wahl.ast) { meldung("schicht-meldung", ["Veuillez choisir un point de distribution.", "Touchez-le, puis touchez « Commencer le service »."]); return; }
    schicht = { ast: wahl.ast, beginn: K.zeitBerlin() };
    localStorage.setItem(SCHICHT, JSON.stringify(schicht));
    kopf(); geh("start");
  }

  function schichtBeenden() {
    var offen = offeneBuchungen().length;
    if (offen && !confirm(offen + " opérations n’ont pas encore été enregistrées dans un PDF. Elles restent enregistrées sur l’appareil. Terminer quand même le service ?")) return;
    localStorage.removeItem(SCHICHT); schicht = null; wahl = { ast: null };
    zeigeSchicht(); geh("schicht");
  }

  function zeigeStart() {
    kopf();
    var apo = istApotheke();
    document.querySelectorAll("#s-start [data-nur]").forEach(function (b) { b.hidden = (b.dataset.nur === "apotheke") !== apo; });
    var kt = document.querySelector('#s-start [data-geh="karte"] small'), gt = document.querySelector('#s-start [data-geh="gutschein"]');
    ksAnwenden();
    kachelWort(!!(KS && KS.istTankstelle()));
    if (KS && KS.istTankstelle()) { if (gt) gt.hidden = true; if (kt) kt.textContent = "Saisir : " + kraftKartenName() + ""; }
    else if (kt) kt.textContent = KS_STUFE ? "Saisir : {n} (papier)".replace("{n}", ksText().name) : "Saisir une carte de rationnement (papier)";
  }
  function kachelWort(tank) {
    var kb = document.querySelector('#s-start [data-geh="karte"]'); if (!kb) return;
    for (var i = 0; i < kb.childNodes.length; i++) { var n = kb.childNodes[i];
      if (n.nodeType === 3 && n.nodeValue.trim()) { n.nodeValue = tank ? kraftKartenName() : (KS_STUFE ? ksText().name : "Carte de rationnement papier"); return; } }
  }
  function tankJetzt() { return !!(KS && KS.istTankstelle()); }
  function nichtGefunden() { return tankJetzt() ? ["Carte introuvable : " + kraftKartenName() + "."].concat(M.karteNichtGefunden.slice(1)) : M.karteNichtGefunden; }

  /* ---------- Kartenstufen (Übertragung des deutschen Stands 19641a5, 24.12.2026) ----------
     Stufe 1 (Standard): rationierte Warengruppen bis zur Höchstmenge prüfen, normaler Kauf, wird bezahlt.
     Stufe 2: rationierte Warengruppen als Bezug gegen den Gutschein buchen, unentgeltlich, ohne Preis.
     Nicht rationierte Waren sind in beiden Stufen ein normaler Verkauf. Umschalten auf der obersten Ebene in der Desktopversion (../kartenstufe.js). */
  var KS_STUFE = window.FoodAlloKartenstufe || null;
  function kartenstufe() { try { return KS_STUFE ? KS_STUFE.aktuell([fremd && fremd.ereignisse ? fremd.ereignisse : []]) : 1; } catch (e) { return 1; } }
  function ksText() {
    var s = kartenstufe();
    if (s === 2) return { stufe: 2, name: "Carte de rationnement alimentaire – bon d’approvisionnement", scan: "Utiliser le bon d’approvisionnement", buchen: "Enregistrer le retrait", korb: "Retrait contre bon", beleg: "Retrait enregistré",
      hinweis: "Niveau 2 : Carte de rationnement alimentaire – bon d’approvisionnement. " + "Les groupes de produits rationnés sont enregistrés comme retrait contre le bon, sans paiement et sans prix, jusqu’à la quantité attribuée. Les produits non rationnés sont vendus normalement." };
    return { stufe: 1, name: "Carte de rationnement alimentaire – certificat d’autorisation", scan: "Vérifier le certificat d’autorisation", buchen: "Enregistrer l’achat", korb: "Achat", beleg: "Achat enregistré",
      hinweis: "Niveau 1 : Carte de rationnement alimentaire – certificat d’autorisation. " + "Les groupes de produits rationnés sont seulement vérifiés par rapport à la quantité maximale, puis facturés et payés comme un achat normal. Les produits non rationnés sont vendus normalement." };
  }
  function ksAnwenden() {
    if (!KS_STUFE) return;
    var t = ksText();
    var kachel = document.querySelector('.kachel[data-geh="gutschein"]');
    if (kachel) { var kl = kachel.querySelector("small"); kachel.innerHTML = '<span class="k-icon" aria-hidden="true">&#9638;</span>' + esc(t.scan) + (kl ? kl.outerHTML : "<small>" + "Scanner le code dans l’application" + "</small>"); }
    var kk = document.querySelector('.kachel[data-geh="karte"] small');
    if (kk && !tankJetzt()) kk.textContent = "Saisir : {n} (papier)".replace("{n}", t.name);
    var box = $("ks-stufe"); if (box) box.innerHTML = "<strong>" + "Niveau de carte" + " " + t.stufe + ": " + esc(t.name) + "</strong><span>" + esc(t.hinweis.replace(/^[^:]+: [^.]+\. /, "")) + "</span>" +
      (tankJetzt() ? "<span>" + "Carte complémentaire ici : " + esc(kraftKartenName()) + "</span>" : "<span>" + "Carte d’eau potable : " + esc(wasserKartenName()) + "</span>");
    var kb = $("ks-korb"); if (kb) kb.textContent = ksKorbText(t);
    if (vorgang && $("s-scan") && !$("s-scan").hidden) { var karte = vorgang.modus === "karte"; $("scan-titel").textContent = karte ? kartenWortScan() : t.scan; }
    if ($("korb-buchen")) korbKnopfStufe(t);
  }
  function ksKorbText(t) {
    var g = vorgang && vorgang.gutschein_id && zustand ? zustand.gutscheine[vorgang.gutschein_id] : null;
    var name = g && KS && KS.istKraftGutschein(g) ? kraftKartenName() : (g && istZusatz(g) ? wasserKartenName() : null);
    if (!name) return t.hinweis;
    var regel = g && KS && KS.istKraftGutschein(g) ? " Règle : 50 litres d’essence ou de diesel par semaine au total, uniquement à la Station-service Total Ville-Exemple." : " L’eau potable n’est disponible que pendant une perturbation d’approvisionnement signalée.";
    if (t.stufe === 2) return "Niveau 2 : {n}. ".replace("{n}", name) + "La quantité est enregistrée comme retrait contre le bon, sans paiement et sans prix, jusqu’à la quantité attribuée." + regel;
    return "Niveau 1 : {n}. ".replace("{n}", name) + "La quantité est seulement vérifiée par rapport à la quantité maximale, puis facturée et payée comme un achat normal." + regel;
  }
  function korbKnopfStufe(t) {
    var n = Object.keys((vorgang && vorgang.mengen) || {}).filter(function (k) { return vorgang.mengen[k] > 0; }).length;
    $("korb-buchen").textContent = n ? t.buchen + " (" + n + " " + "articles" + ")" : t.buchen;
  }
  function kartenWortScan() { return tankJetzt() ? kraftKartenName() : (KS_STUFE ? ksText().name : "Carte de rationnement papier"); }

  function scanStarten(modus) {
    vorgang = { modus: modus, gutschein_id: null, karte: null, person_id: null, mengen: {} };
    var karte = modus === "karte";
    $("scan-titel").textContent = karte ? kartenWortScan() : (KS_STUFE ? ksText().scan : "Utiliser une carte de rationnement");
    $("scan-anleitung").textContent = karte ? (tankJetzt() ? "Scannez le code-barres de la carte complémentaire carburant ou saisissez le numéro imprimé en bas de la carte." : "Scannez le code-barres de la carte de rationnement papier ou saisissez le numéro de carte imprimé en bas de la carte.") : "Scannez le code dans l’application du client ou saisissez le numéro de la carte de rationnement.";
    $("scan-label").textContent = karte ? "Numéro de carte" : "Numéro de carte de rationnement";
    $("scan-eingabe").value = ""; meldung("scan-meldung", null);
    geh("scan");
  }

  function istKartenEingabe(s) {
    var k = String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
    return /^FAPK\d{14,16}$/.test(k) || /^\d{16}$/.test(k);
  }

  function aufKarteUmstellen() {
    vorgang.modus = "karte";
    $("scan-titel").textContent = kartenWortScan();
    $("scan-anleitung").textContent = tankJetzt() ? "Scannez le code-barres de la carte complémentaire carburant ou saisissez le numéro imprimé en bas de la carte." : "Scannez le code-barres de la carte de rationnement papier ou saisissez le numéro de carte imprimé en bas de la carte.";
    $("scan-label").textContent = "Numéro de carte";
  }
  function gueltigJetzt(g) { var z = zeitraum(g), t = Date.now(); return z && z.von.getTime() <= t && t <= z.bis.getTime(); }

  function findeGutschein(eingabe) {
    var s = String(eingabe || "").trim(), gs = zustand.gutscheine;
    var voll = /FA-V-\d{8}-\d{6}/i.exec(s);
    if (voll) {
      var id = wocheText(voll[0].toUpperCase()); if (gs[id]) return { id: id };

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

  function findeKarte(eingabe) {
    var s = String(eingabe || "").trim().toUpperCase().replace(/\s+/g, "");

    var kompakt = s.replace(/[^0-9A-Z]/g, "");
    if (/^\d{16}$/.test(kompakt)) s = "FAPK" + kompakt; else if (/^FAPK\d{16}$/.test(kompakt)) s = kompakt;
    var r = K.gutscheinZurPapierkarte(zustand, s);
    if (r.gutschein_id) return { id: r.gutschein_id, karte: s };
    if (/several/.test(r.fehler || "")) return { m: M.karteMehrdeutig };
    var fk = fremdKarte(s);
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

    if (vorgang.modus !== "karte" && istKartenEingabe(s)) aufKarteUmstellen();
    var r = vorgang.modus === "karte" ? findeKarte(s) : findeGutschein(s);
    if (!r.id && vorgang.modus !== "karte") { var k = findeKarte(s); if (k.id) { r = k; aufKarteUmstellen(); } }
    if (!r.id) return meldung("scan-meldung", r.m);
    if (!srv.aktiv) return scanWeiter(r);
    if (scanWartet) return;
    scanWartet = true; meldung("scan-meldung", ["Synchronisation avec les autres appareils …"], "hinweis");
    var ep0 = resetEpoche;
    function weiter() { scanWartet = false; if (ep0 !== resetEpoche || !vorgang) return; scanWeiter(r); }
    vorEinloesung().then(weiter, weiter);
  }
  var scanWartet = false, korbWartet = false;
  function scanWeiter(r) {
    meldung("scan-meldung", null);
    var g = zustand.gutscheine[r.id], z = zeitraum(g), jetzt = Date.now();
    if (g.status === "storniert") return meldung("scan-meldung", M.gesperrt);
    if (KS && KS.istKraftGutschein(g) && !KS.istTankstelle())
      return meldung("scan-meldung", [kraftKartenName() + " uniquement à la Station-service Total Ville-Exemple", "Cette carte ne peut être utilisée qu’à la Station-service Total Ville-Exemple. Aucune distribution n’est possible ici."]);
    if (KS && KS.istTankstelle() && !KS.istKraftGutschein(g))
      return meldung("scan-meldung", ["À la Station-service Total Ville-Exemple, uniquement : " + kraftKartenName(), "Les cartes de rationnement alimentaire ne sont pas acceptées ici."]);
    if (KS && KS.istKraftGutschein(g) && KS.rest() <= 0.0005)
      return meldung("scan-meldung", ["Déjà entièrement utilisée cette semaine : " + kraftKartenName() + ".", "L’essence et le diesel comptent ensemble : 50 litres par semaine. La semaine suivante commence lundi."]);
    if (istZusatz(g) && K.stoerungsgutscheinVerfallen(zustand, g, K.zeitBerlin())) return meldung("scan-meldung", M.zusatzVerfallen);
    if (g.status === "abgelaufen" || zustand.perioden_geschlossen[g.periode_id] || (z && jetzt > z.bis.getTime()))
      return meldung("scan-meldung", ["Cette carte de rationnement n’est pas valable pour cette semaine.", (z ? "Elle était valable jusqu’au " + datum(z.bis) + ". " : "") + "Aucune distribution sur cette carte de rationnement."]);
    if (z && jetzt < z.von.getTime()) return meldung("scan-meldung", ["La carte de rationnement n’est valable qu’à partir du " + datum(z.von) + ".", "Veuillez demander au client de revenir à partir de ce jour."]);
    var offen = g.positionen.some(function (p) { return p.rest !== null && p.rest > 0.0005; });
    if (g.status === "ausgeschoepft" || !offen) return meldung("scan-meldung", vorgang.modus === "karte" ? ["Carte de rationnement papier déjà entièrement utilisée.", "Aucune autre distribution n’est possible cette semaine. La prochaine carte est valable à partir de lundi."] : M.eingeloest);
    $("scan-eingabe").value = "";
    vorgang.gutschein_id = r.id; vorgang.karte = r.karte || null; vorgang.gescannt = r.gescannt || null;
    zeigePersonen(); geh("person");
  }

  function zeigePersonen() {
    var pz = document.querySelector('#s-person [data-geh="scan-zurueck"]'); if (pz) pz.innerHTML = tankJetzt() ? "&#8592; Autre carte" : "&#8592; Autre carte de rationnement";
    var g = zustand.gutscheine[vorgang.gutschein_id], z = zeitraum(g), ms = mitglieder(g.haushalt_id);
    $("person-info").innerHTML = "<strong>" + esc(haushaltName(g.haushalt_id)) + "</strong><span>" + esc(gutscheinWort(g) + (z ? " · valable jusqu’au " + datum(z.bis) : "") + (istDemoGutschein(g.gutschein_id) ? " · carte de démonstration, retrait sur cet appareil uniquement" : "")) + "</span>";
    var box = $("person-liste"); box.innerHTML = ""; meldung("person-meldung", null);
    if (!ms.length) { meldung("person-meldung", M.keinMitglied); return; }
    ms.forEach(function (pid, i) {
      var p = zustand.personen[pid], b = document.createElement("button");
      b.type = "button"; b.className = "wahl person" + (p.verifiziert ? "" : " pending");
      var zus = personZusatz(pid);
      b.innerHTML = "<strong>" + esc(personName(pid, i + 1)) + "</strong><span>" + esc((zus ? zus + " · " : "") + (p.verifiziert ? "Identité confirmée" : "Identité pas encore confirmée")) + "</span>";
      b.addEventListener("click", function () {
        if (!p.verifiziert) { meldung("person-meldung", M.nichtBestaetigt); return; }
        vorgang.person_id = pid; vorgang.person_nr = i + 1; vorgang.mengen = {};
        zeigeKorb(); geh("korb");
      });
      box.appendChild(b);
    });
  }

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
        if (/lapsed|ended/.test(f)) grund = "Carte d’eau potable supplémentaire expirée";
        else if (a.nur_bei_stoerung && !istZusatz(g)) { grund = stoerung ? "Uniquement avec la carte d’eau potable supplémentaire" : "Uniquement pendant une perturbation de l’approvisionnement déclarée"; f = stoerung ? "zusatz" : "disruption"; }
        else if (p.zugeteilt_max === 0 && !(p.eingeloest > 0)) grund = "Non inclus cette semaine";
        else if (p.rest !== null && p.rest <= 0.0005) grund = "Déjà retiré cette semaine";
        else if (/[Ii]nitial stock/.test(f)) grund = "Pas en stock – aucun stock saisi";
        else if (/remaining stock/.test(f)) grund = "Épuisé";
        else if (/open/.test(f)) grund = "Pas encore libéré cette semaine";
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
      kf.textContent = "Essence ou diesel, reste commun : " + menge(KS.rest(), "L");
      ul.appendChild(kf);
    }
    zeilen.forEach(function (z) {
      var a = z.artikel, li = document.createElement("li"), m = vorgang.mengen[a.artikel_id] || 0;
      li.className = "posten" + (z.grund ? " gesperrt" : "");
      if (z.grund) {
        li.innerHTML = "<div class='p-name'><strong>" + esc(a.bezeichnung_de) + "</strong><span>" + (kraftKorb ? (begrenzt ? "seulement " + esc(menge(z.frei, a.einheit)) + " en stock" : "") : "disponible : " + esc(menge(z.frei, a.einheit)) + (begrenzt ? " (plus en stock)" : "")) + "</span></div>" +
        li.addEventListener("click", function () { meldung("korb-meldung", uebersetze(z.fehler)); });
      } else {
        irgendwas = true;
        var begrenzt = z.bestand !== null && z.rest !== null && z.bestand < z.rest - 0.0005;
        li.innerHTML = "<div class='p-name'><strong>" + esc(a.bezeichnung_de) + "</strong><span>available: " + esc(menge(z.frei, a.einheit)) + (begrenzt ? " (plus en stock)" : "") + "</span></div>" +
          "<div class='p-eingabe'><div class='stepper'><button type='button' data-d='-1' aria-label='moins " + esc(a.bezeichnung_de) + "'>&minus;</button>" +
          "<input type='number' inputmode='decimal' min='0' step='any' value='" + (m || "") + "' placeholder='0' aria-label='Quantité " + esc(a.bezeichnung_de) + " in " + esc(einheit(a.einheit)) + "'>" +
          "<button type='button' data-d='1' aria-label='plus " + esc(a.bezeichnung_de) + "'>+</button></div><span class='p-einheit'>" + esc(einheit(a.einheit)) + "</span>" +
          "<button type='button' class='alles'>all</button></div>";
        var inp = li.querySelector("input");
        var setze = function (v) {
          v = Math.max(0, Math.round(v * 1000) / 1000);
          if (v > z.frei + 0.0005) { v = z.frei; meldung("korb-meldung", ["Au maximum " + menge(z.frei, a.einheit) + " " + a.bezeichnung_de + " possible.", "Plus rien n’est disponible pour ce foyer cette semaine ou en stock."], "hinweis"); }
          var vorherMenge = vorgang.mengen[a.artikel_id] || 0;
          vorgang.mengen[a.artikel_id] = v;
          if (KS && KS.istKraftGutschein(g)) {
            var summe = KS.pruefeSumme(vorgang.mengen), freiGesamt = KS.rest();
            if (summe > freiGesamt + 0.0005) {
              v = Math.max(0, runde3(v - (summe - freiGesamt))); vorgang.mengen[a.artikel_id] = v;
              meldung("korb-meldung", ["Au maximum " + menge(freiGesamt, "L") + " d’essence ou de diesel cette semaine.", "L’essence et le diesel comptent ensemble : 50 litres par semaine."], "hinweis");
            } else if (v !== vorherMenge && new RegExp("essence ou de diesel cette semaine").test($("korb-meldung").textContent || "")) meldung("korb-meldung", null);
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
    var kb = KS_STUFE ? ksText().buchen : "Enregistrer la distribution";
    $("korb-buchen").textContent = n ? kb + " (" + n + " " + "articles" + ")" : kb;
    if (KS_STUFE) { var kz = $("ks-korb"); if (kz) kz.textContent = ksKorbText(ksText()); var kh = document.querySelector("#s-korb h1"); if (kh) kh.textContent = ksText().korb; }
  }

  function korbBuchen() {
    var ids = Object.keys(vorgang.mengen).filter(function (k) { return vorgang.mengen[k] > 0; });
    if (!ids.length) return meldung("korb-meldung", M.nichtsGewaehlt);
    if (!srv.aktiv) return korbBuchenJetzt();
    if (korbWartet) return;
    korbWartet = true; $("korb-buchen").disabled = true;
    var ep0 = resetEpoche;
    function weiter() { korbWartet = false; if (ep0 !== resetEpoche || !vorgang) return; korbKnopf(); korbBuchenJetzt(); }
    vorEinloesung(true).then(weiter, weiter);
  }
  function korbBuchenJetzt() {
    if (KS && vorgang && KS.istKraftGutschein(zustand.gutscheine[vorgang.gutschein_id])) return kraftBuchenJetzt();
    var ids = Object.keys(vorgang.mengen).filter(function (k) { return vorgang.mengen[k] > 0; });
    if (!ids.length) return meldung("korb-meldung", M.nichtsGewaehlt);

    var zl = korbZeilen(), gekuerzt = false, nochFrei = false;
    ids.forEach(function (id) {
      var zz = zl.filter(function (x) { return x.artikel.artikel_id === id; })[0], frei = zz ? zz.frei : 0;
      if (vorgang.mengen[id] > frei + 0.0005) { vorgang.mengen[id] = frei; gekuerzt = true; }
    });
    if (gekuerzt) {
      zeigeKorb(); nochFrei = Object.keys(vorgang.mengen).some(function (k) { return vorgang.mengen[k] > 0; });
      if (nochFrei) meldung("korb-meldung", ["Entre-temps, un retrait a été effectué sur un autre appareil.", "Les quantités ont été adaptées au reste actuel. Veuillez vérifier et enregistrer de nouveau."], "hinweis");
      return;
    }
    var g = zustand.gutscheine[vorgang.gutschein_id], jetzt = K.zeitBerlin(), evs = [], posten = [], karte = vorgang.modus === "karte";
    for (var i = 0; i < ids.length; i++) {

      var ein = { ausgabestelle_id: schicht.ast, einloesende_person_id: vorgang.person_id, artikel_id: ids[i], angefragt: vorgang.mengen[ids[i]] };
      if (karte && vorgang.gescannt && !vorgang.karte) { ein.gutschein_id = g.gutschein_id; ein.kanal = "papier_abgleich"; }
      else if (karte) ein.papierkarte = vorgang.karte || g.papierkarte_id; else { ein.gutschein_id = g.gutschein_id; ein.kanal = "retail_app"; }
      var r = R.erzeugeEinloesung(zustand, ein, jetzt);
      if (!r.ok) return meldung("korb-meldung", uebersetze(r.fehler));
      evs = evs.concat(r.ereignisse);
      posten.push({ artikel_id: ids[i], menge: r.plan.zugeteilt, einheit: r.plan.einheit, buchung_id: r.ereignisse[r.ereignisse.length - 1].payload.ausgabebuchung.buchung_id });
    }
    if (karte && vorgang.gescannt) posten.forEach(function (x) { gescanntJeBuchung[x.buchung_id] = vorgang.gescannt; });
    var u = uebernimmAlle(evs);
    if (!u.ok) return meldung("korb-meldung", uebersetze(u.fehler));
    var gn = zustand.gutscheine[g.gutschein_id];

    var wasserFrei = K.stoerungAktiv(zustand, ast().ags, "trinkwasser", K.zeitBerlin());
    var rest = gn.positionen.filter(function (p) { return p.rest > 0.0005 && art(p.artikel_id) && passt(art(p.artikel_id)) && (istZusatz(gn) ? wasserFrei : !art(p.artikel_id).nur_bei_stoerung); })
      .map(function (p) { return menge(p.rest, art(p.artikel_id).einheit) + " " + art(p.artikel_id).bezeichnung_de; });
    zeigeBeleg({
      titel: KS_STUFE ? ksText().beleg : "Distribution enregistrée", zeit: jetzt, posten: posten,
      zeilen: [["Retiré par", personName(vorgang.person_id, vorgang.person_nr)], ["Foyer", haushaltName(gn.haushalt_id).replace(/^Household /, "")],
        [gutscheinWort(gn), "No. " + kurzNr(karte ? (vorgang.gescannt || gn.papierkarte_id) : gn.gutschein_id)],
        ["Reçu", belegNr(posten[0].buchung_id)]],
      fuss: rest.length ? "Encore disponible cette semaine : " + rest.join(", ") + "." : "Tout a été retiré pour cette semaine.",
      hinweis: istDemoGutschein(gn.gutschein_id) ? "Carte de démonstration : le retrait est enregistré uniquement sur cet appareil." : (karte ? "Veuillez viser les quantités remises sur : " + (KS_STUFE ? ksText().name : "carte de rationnement papier") + "." : null),
      weiter: ["Client suivant", function () { scanStarten(karte ? "karte" : "gutschein"); }]
    });
  }

  function zeigeBeleg(b) {
    var a = ast();
    var html = "<div class='beleg-kopf'><img src='icons/logo-farbe-900.png' alt='FoodAllo' width='180' height='39'>" +
      "<p><strong>" + esc(stellenName(a)) + "</strong><br>" + esc(adresse(a)) + "<br>" + esc(datumLang(b.zeit)) + ", " + esc(uhrzeit(b.zeit)) + "</p></div>" +
      "<h1 class='beleg-titel'><span class='haken-ok' aria-hidden='true'>&#10003;</span> " + esc(b.titel) + "</h1><ul class='beleg-posten'>" +
      b.posten.map(function (p) { return "<li><span>" + esc(art(p.artikel_id).bezeichnung_de) + "</span><strong>" + esc((p.plus ? "+" : "") + menge(p.menge, p.einheit)) + "</strong></li>"; }).join("") + "</ul>" +
      "<dl class='beleg-daten'>" + (b.zeilen || []).map(function (z) { return "<dt>" + esc(z[0]) + "</dt><dd>" + esc(z[1]) + "</dd>"; }).join("") + "</dl>" +
      (b.fuss ? "<p class='beleg-fuss'>" + esc(b.fuss) + "</p>" : "") + (b.hinweis ? "<p class='beleg-hinweis'>" + esc(b.hinweis) + "</p>" : "");
    $("beleg").innerHTML = html;
    $("beleg-weiter").textContent = b.weiter[0];
    $("beleg-weiter").onclick = b.weiter[1];
    geh("beleg");
  }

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
      var m = /expired \(valid until ([^)]+)\)/.exec(pr.fehler || ""), v = /not yet valid \(from ([^)]+)\)/.exec(pr.fehler || "");
      if (m) return meldung("rezept-meldung", ["L’ordonnance a expiré (valable jusqu’au " + datumLang(m[1]) + ").", "Ne délivrez pas d’insuline. Le client a besoin d’une nouvelle ordonnance."]);
      if (v) return meldung("rezept-meldung", ["L’ordonnance n’est valable qu’à partir du " + datumLang(v[1]) + ".", "Veuillez demander au client de revenir à partir de ce jour."]);
      return meldung("rezept-meldung", M.rezeptUngueltig);
    }
    var r = pr.rezept, ins = insulinArtikel(), rest = K.rezeptRest(zustand, r), b = bestand(ins.artikel_id);
    if (!K.personBestaetigt(zustand, r.person_id)) return meldung("rezept-meldung", ["L’identité du titulaire de l’ordonnance n’a pas encore été confirmée.", "Ne délivrez pas d’insuline. La personne peut faire confirmer son identité au service des résidents de l’administration municipale."]);
    if (rest <= 0) return meldung("rezept-meldung", M.rezeptBeliefert);
    meldung("rezept-meldung", null);
    $("rezept-eingabe").value = "";
    rezeptVorgang = { token: token, kraftstoff: "Distribution (carte complémentaire carburant)", rezept: r, rest: rest };
    var zus = personZusatz(r.person_id);
    $("rezept-karte").innerHTML = "<p class='ok-zeile'>&#10003; Ordonnance valable jusqu’au " + esc(datumLang(r.gueltig_bis)) + "</p><dl class='beleg-daten'>" +
      "<dt>Pour</dt><dd>" + esc(personName(r.person_id) + (zus ? " (" + zus + ")" : "")) + "</dd>" +
      "<dt>Prescrit</dt><dd>" + esc(menge(r.menge, r.einheit)) + "</dd>" +
      "<dt>Reste à délivrer</dt><dd><strong>" + esc(menge(rest, r.einheit)) + "</strong></dd>" +
      "<dt>En stock</dt><dd>" + esc(b ? menge(b.menge, b.einheit) : "non saisi") + "</dd></dl>";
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
    zeigeBeleg({ titel: "Délivrance enregistrée", zeit: jetzt, posten: [{ artikel_id: ins.artikel_id, menge: bu.menge, einheit: bu.einheit }],
      zeilen: [["Délivré à", personName(r.person_id)], ["Ordonnance valable jusqu’au", datumLang(r.gueltig_bis)], ["Reçu", belegNr(bu.buchung_id)]],
      fuss: rest > 0 ? "Reste à délivrer sur cette ordonnance : " + menge(rest, bu.einheit) + "." : "L’ordonnance a maintenant été entièrement délivrée.",
      hinweis: bu.menge < mng ? "Moins que demandé a été délivré, car il ne restait plus rien à délivrer ou en stock." : null,
      weiter: ["Client suivant", rezeptStarten] });
  }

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
      $("we-menge-label").textContent = "Quantité livrée " + art(weArtikel).bezeichnung_de + " (" + einheit(art(weArtikel).einheit) + ")";
      $("we-menge").step = String(SCHRITT[art(weArtikel).einheit] || 1);
    }
    var ul = $("we-positionen"); ul.innerHTML = "";
    wePositionen.forEach(function (p, i) {
      var li = document.createElement("li");
      li.innerHTML = "<span>" + esc(art(p.artikel_id).bezeichnung_de) + "</span><strong>+" + esc(menge(p.menge, art(p.artikel_id).einheit)) + "</strong><button type='button' aria-label='Remove line'>&times;</button>";
      li.querySelector("button").addEventListener("click", function () { wePositionen.splice(i, 1); zeigeWareneingang(); });
      ul.appendChild(li);
    });
    $("we-buchen").disabled = !wePositionen.length;
    $("we-buchen").textContent = wePositionen.length ? "Enregistrer la réception (" + wePositionen.length + (wePositionen.length === 1 ? " line)" : " lines)") : "Enregistrer la réception";
  }

  function wePositionHinzu() {
    var m = zahlEin($("we-menge").value);
    if (!weArtikel) return;
    if (!(m > 0)) return meldung("we-meldung", M.mengeFehlt);
    if (!bestand(weArtikel)) return meldung("we-meldung", ["Pour " + art(weArtikel).bezeichnung_de + " : aucun stock saisi pour l’instant.", "Saisissez d’abord le stock initial sous « Stock », puis enregistrez la livraison."]);
    var vorh = wePositionen.filter(function (p) { return p.artikel_id === weArtikel; })[0];
    if (vorh) vorh.menge = Math.round((vorh.menge + m) * 1000) / 1000; else wePositionen.push({ artikel_id: weArtikel, menge: m });
    weArtikel = null; meldung("we-meldung", null); zeigeWareneingang();
  }

  function kraftBuchenJetzt() {
    var r = KS.buchen(vorgang.mengen, vorgang);
    if (!r.ok) { if (r.gekuerzt) zeigeKorb(); return meldung("korb-meldung", r.m || ["Stock insuffisant.", "Veuillez vérifier la quantité."]); }
    var frei = KS.rest(), karte = vorgang.modus === "karte";
    zeigeBeleg({
      titel: KS_STUFE ? ksText().beleg : "Distribution enregistrée", zeit: r.zeit, posten: r.posten,
      zeilen: [["Retiré par", personName(vorgang.person_id, vorgang.person_nr)], ["Foyer", haushaltName(KS.KARTE.haushalt_id).replace(new RegExp("^Foyer "), "")],
        [kraftKartenName(), "N° " + kurzNr(KS.KARTE.papierkarte_id)], ["Reçu", belegNr(r.posten[0].buchung_id)]],
      fuss: frei > 0.0005 ? "Reste disponible cette semaine : " + menge(frei, "L") + " d’essence ou de diesel." : "Les 50 litres d’essence ou de diesel de cette semaine ont été retirés.",
      hinweis: "Veuillez viser la quantité distribuée sur : " + kraftKartenName() + ".",
      weiter: ["Client suivant", function () { scanStarten(karte ? "karte" : "gutschein"); }]
    });
  }
  function kraftWeBuchen() {
    var ls = $("we-lieferschein").value.trim(), lf = $("we-lieferant").value.trim();
    if (!ls) { meldung("we-meldung", M.lieferschein); $("we-lieferschein").focus(); return; }
    if (!wePositionen.length) return meldung("we-meldung", M.keinePosition);
    var vorher = {}, hinweis = ("Bon de livraison " + ls + (lf ? " · " + lf : "")).slice(0, 200), jetzt = null;
    wePositionen.forEach(function (p) { vorher[p.artikel_id] = KS.bestandMenge(p.artikel_id); });
    wePositionen.forEach(function (p) { jetzt = KS.bewegung(p.artikel_id, p.menge, "wareneingang", hinweis).zeit; });
    var posten = wePositionen.map(function (p) { return { artikel_id: p.artikel_id, menge: p.menge, einheit: "L", plus: true }; });
    var neu = wePositionen.map(function (p) { return art(p.artikel_id).bezeichnung_de + " " + menge(vorher[p.artikel_id], "L") + " → " + menge(KS.bestandMenge(p.artikel_id), "L"); });
    wePositionen = []; weArtikel = null; $("we-lieferschein").value = ""; $("we-lieferant").value = ""; meldung("we-meldung", null);
    zeigeBeleg({ titel: "Réception enregistrée", zeit: jetzt, posten: posten, zeilen: [["Bon de livraison", ls]].concat(lf ? [["Fournisseur", lf]] : []),
      fuss: "Stock actuel : " + neu.join(", ") + ".", weiter: ["Saisir une autre livraison", function () { geh("wareneingang"); }] });
  }
  function kraftKorrekturBuchen() {
    var a = art(korrektur.artikel_id), roh = $("korr-menge").value, m = zahlEin(roh), notiz = $("korr-notiz").value.trim();
    if (roh === "" || m < 0) return meldung("korr-meldung", ["Veuillez saisir la quantité.", "0 est également possible s’il ne reste plus rien."]);
    if (korrektur.grund === null) return meldung("korr-meldung", M.grundFehlt);
    var g = korrekturGruende()[korrektur.grund];
    if (g.anlass === "sonstige" && notiz.length < 3) return meldung("korr-meldung", M.sonstigesNotiz);
    var vor = KS.bestandMenge(a.artikel_id);
    KS.bewegung(a.artikel_id, m - vor, "bestandskorrektur", g.text + (notiz ? ": " + notiz : ""), m);
    geh("bestand");
    meldung("bestand-meldung", ["Stock " + a.bezeichnung_de + " corrigé : " + menge(vor, "L") + " → " + menge(m, "L") + ".", "Motif : " + g.text + "."], "ok");
  }
  function korrekturGruende() {
    if (!tankJetzt()) return KORREKTUR_GRUENDE;
    return KORREKTUR_GRUENDE.map(function (g) { return g.text === "Casse ou avarie" ? { anlass: g.anlass, text: "Perte ou fuite" } : g; });
  }
  function weBuchen() {
    if (KS && KS.istTankstelle()) return kraftWeBuchen();
    var ls = $("we-lieferschein").value.trim(), lf = $("we-lieferant").value.trim();
    if (!ls) { meldung("we-meldung", M.lieferschein); $("we-lieferschein").focus(); return; }
    if (!wePositionen.length) return meldung("we-meldung", M.keinePosition);
    var jetzt = K.zeitBerlin(), evs = [], vorher = {};
    var hinweis = ("Bon de livraison " + ls + (lf ? " · " + lf : "")).slice(0, 200);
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
    zeigeBeleg({ titel: "Réception de marchandises enregistrée", zeit: jetzt, posten: posten,
      zeilen: [["Bon de livraison", ls]].concat(lf ? [["Fournisseur", lf]] : []), fuss: "Stock actuel : " + neu.join(", ") + ".",
      weiter: ["Saisir une autre livraison", function () { geh("wareneingang"); }] });
  }

  function zeigeBestand() {
    var ul = $("bestand-liste"); ul.innerHTML = "";
    Object.keys(zustand.artikel).map(art).filter(passt).forEach(function (a) {
      var b = bestand(a.artikel_id), li = document.createElement("li");
      li.className = "b-zeile" + (b && b.menge <= 0 ? " leer" : ""); li.setAttribute("data-artikel", a.artikel_id);
      if (b) {
        li.innerHTML = "<div class='b-text'><strong>" + esc(a.bezeichnung_de) + "</strong><span>État : " + esc(zeitText(b.stand)) + "</span></div><div class='b-menge'>" + esc(menge(b.menge, a.einheit)) + (b.menge <= 0 ? "<small>épuisé</small>" : "") + "</div><button type='button' class='zweit klein-knopf'>Corriger</button>";
        li.querySelector("button").addEventListener("click", function () { korrekturStarten(a.artikel_id, false); });
      } else {
        li.innerHTML = "<div class='b-text'><strong>" + esc(a.bezeichnung_de) + "</strong><span>Pas encore saisi</span></div><div class='b-menge leise'>–</div><button type='button' class='zweit klein-knopf'>Saisir le stock initial</button>";
        li.querySelector("button").addEventListener("click", function () { korrekturStarten(a.artikel_id, true); });
      }
      ul.appendChild(li);
    });
  }

  function korrekturStarten(artikelId, start) {
    korrektur = { artikel_id: artikelId, start: start, grund: null };
    var a = art(artikelId), b = bestand(artikelId);
    $("korr-titel").textContent = start ? "Saisir le stock initial" : "Corriger le stock";
    $("korr-info").textContent = a.bezeichnung_de + (b ? " · dans le système : " + menge(b.menge, a.einheit) : " · pas encore saisi");
    $("korr-menge-label").textContent = (start ? "Quantité disponible" : "Quantité comptée") + " (" + einheit(a.einheit) + ")";
    $("korr-menge").value = b ? String(b.menge) : ""; $("korr-menge").step = String(SCHRITT[a.einheit] || 1);
    $("korr-notiz").value = ""; meldung("korr-meldung", null); meldung("bestand-meldung", null);
    var fs = $("korr-gruende"); fs.innerHTML = "<legend>Motif</legend>"; fs.hidden = start;
    if (!start) korrekturGruende().forEach(function (g, i) {
      var b2 = document.createElement("button"); b2.type = "button"; b2.className = "grund"; b2.textContent = g.text; b2.setAttribute("aria-pressed", "false");
      b2.addEventListener("click", function () { korrektur.grund = i; fs.querySelectorAll(".grund").forEach(function (x) { x.setAttribute("aria-pressed", x === b2 ? "true" : "false"); }); });
      fs.appendChild(b2);
    });
    $("korr-buchen").textContent = start ? "Enregistrer le stock initial" : "Enregistrer la correction";
    geh("korrektur");
  }

  function korrekturBuchen() {
    if (KS && KS.istTankstelle()) return kraftKorrekturBuchen();
    var a = art(korrektur.artikel_id), roh = $("korr-menge").value, m = zahlEin(roh), notiz = $("korr-notiz").value.trim(), b = bestand(a.artikel_id);
    if (roh === "" || m < 0) return meldung("korr-meldung", ["Veuillez saisir la quantité.", "0 est aussi possible s’il ne reste rien."]);
    if (!korrektur.start && korrektur.grund === null) return meldung("korr-meldung", M.grundFehlt);
    var g = korrektur.start ? { anlass: "anfangsbestand", text: "Stock initial compté" } : KORREKTUR_GRUENDE[korrektur.grund];
    if (g.anlass === "sonstige" && notiz.length < 3) return meldung("korr-meldung", M.sonstigesNotiz);
    var vor = b ? b.menge : null;
    var r = R.erzeugeBestandskorrektur(zustand, { ausgabestelle_id: schicht.ast, artikel_id: a.artikel_id, menge_neu: m, anlass: g.anlass, begruendung: g.text + (notiz ? ": " + notiz : "") });
    if (!r.ok) return meldung("korr-meldung", uebersetze(r.fehler));
    r.ereignisse.forEach(function (ev) { korrekturDelta[ev.ereignis_id] = K.r3(m - (vor || 0)); });   // Mengenänderung für den Abgleich (Desktopversion)
    var u = uebernimmAlle(r.ereignisse);
    if (!u.ok) return meldung("korr-meldung", uebersetze(u.fehler));
    geh("bestand");
    meldung("bestand-meldung", korrektur.start ? ["Stock initial " + a.bezeichnung_de + ": " + menge(m, a.einheit) + " booked.", "Désormais, cet article peut être distribué et livré."]
      : ["Stock " + a.bezeichnung_de + " corrected: " + menge(vor, a.einheit) + " → " + menge(m, a.einheit) + ".", "Motif : " + g.text + "."], "ok");
  }

  function journalWort(e) {
    if (!KS_STUFE || !e) return JOURNAL_TEXT[e && e.art];
    var zwei = kartenstufe() === 2, vor = zwei ? "Retrait" : "Achat";
    if (e.art === "kraftstoff") return vor + " (" + kraftKartenName() + ")";
    if (e.art === "karte") return vor + " (" + (e.artikel_id === "water" ? wasserKartenName() : ksText().name) + ")";
    return JOURNAL_TEXT[e.art];
  }

  var JOURNAL_TEXT = { ausgabe: "Distribution (carte de rationnement)", karte: "Distribution (carte de rationnement papier)", rezept: "Insuline sur ordonnance", wareneingang: "Réception de marchandises", korrektur: "Correction de stock", startbestand: "Stock initial" };
  function zeigeJournal() {
    var ul = $("journal-liste"); ul.innerHTML = "";
    var alle = R.journal(zustand, ereignisse, schicht.ast);
    if (KS && KS.istTankstelle()) alle = KS.journal().sort(function (a, b) { return Date.parse(b.zeit) - Date.parse(a.zeit); });
    var liste = journalAlle ? alle.slice(0, 100) : alle.filter(function (e) { return heute(e.zeit); });
    $("journal-aelter").hidden = journalAlle || alle.length === liste.length;
    if (!liste.length) { ul.innerHTML = "<li class='leise'>Aucune opération aujourd’hui pour l’instant.</li>"; return; }
    liste.forEach(function (e) {
      var a = art(e.artikel_id), li = document.createElement("li"), e2 = a ? a.einheit : e.einheit;
      var was = e.art === "wareneingang" ? "+" + menge(e.menge, e2) : (e.art === "korrektur" || e.art === "startbestand" ? "à " + menge(e.menge, e2) : menge(e.menge, e2));
      li.className = "j-zeile" + (e.storniert ? " storniert" : "");

      li.innerHTML = "<div class='j-zeit'>" + (journalAlle && !heute(e.zeit) ? "<span class='j-datum'>" + esc(datumLang(e.zeit)) + "</span>" : "") + "<span>" + esc(uhrzeit(e.zeit)) + "</span></div>" +
        "<div class='j-text'><strong>" + esc(journalWort(e)) + "</strong><span class='j-artikel'>" + esc(a ? a.bezeichnung_de : "") + (e.buchung_id ? " · Reçu " + esc(belegNr(e.buchung_id)) : "") + "</span>" +
        (e.storniert ? "<span class='badge'>cancelled</span>" : "") + (e.hinweis && e.art !== "startbestand" ? "<span class='leise j-hinweis'>" + esc(e.hinweis) + "</span>" : "") + "</div>" +
        "<div class='j-menge'>" + esc(was) + "</div>";
      if (e.buchung_id && !e.storniert) {
        var b = document.createElement("button"); b.type = "button"; b.className = "zweit klein-knopf"; b.textContent = "Annuler";
        b.addEventListener("click", function () { stornoStarten(e); });
        li.appendChild(b);
      }
      ul.appendChild(li);
    });
  }

  function stornoStarten(e) {
    stornoBuchung = { buchung_id: e.buchung_id, grund: null, was: menge(e.menge, e.einheit) + " " + art(e.artikel_id).bezeichnung_de };
    $("storno-info").textContent = stornoBuchung.was + " · " + uhrzeit(e.zeit) + " · Reçu " + belegNr(e.buchung_id);
    var fs = $("storno-gruende"); fs.innerHTML = "<legend>Motif</legend>"; meldung("storno-meldung", null); meldung("journal-meldung", null);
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
      meldung("journal-meldung", ["Annulé : " + wasK + ".", "La quantité est à nouveau disponible et remise en stock. Reprenez la marchandise au client."], "ok");
      return;
    }
    var r = R.erzeugeStorno(zustand, { buchung_id: stornoBuchung.buchung_id, begruendung: stornoBuchung.grund, ausgabestelle_id: schicht.ast });
    if (!r.ok) return meldung("storno-meldung", uebersetze(r.fehler));
    var u = uebernimmAlle(r.ereignisse);
    if (!u.ok) return meldung("storno-meldung", uebersetze(u.fehler));
    geh("journal");
    meldung("journal-meldung", ["Annulé : " + stornoBuchung.was + ".", "La quantité est de nouveau disponible et remise en stock. Reprenez la marchandise au client."], "ok");
  }

  var register = [], zuordnung = [];
  function namenNeu() { var imp = ladeJson(NAMEN, []); namen = baueNamen(register.concat(imp).concat(demoNamen), zuordnung.concat(imp)); }

  function zeigeEinstellungen() {
    var a = ast(), ab = localStorage.getItem(ABGLEICH), offen = schicht ? offeneBuchungenStelle(schicht.ast).length + kraftstoffOffen(schicht.ast, ladeJson(EXPORTIERT, {})).anzahl : 0;
    $("e-ast").innerHTML = "<strong>" + esc(stellenName(a)) + "</strong>";
    $("e-adresse").textContent = (TYP[a.typ] || "Point de distribution") + " · " + adresse(a) + " · service depuis " + uhrzeit(schicht.beginn) + "";
    $("e-sync").textContent = (ab ? "Dernière synchronisation : " + zeitText(ab) : "Pas encore synchronisé") + " · " + (offen ? offen + (offen === 1 ? " opération" : " opérations") + " pas encore enregistrée(s) dans un PDF" : "toutes les opérations enregistrées dans un PDF");
  }

  function abgleichen(still) {
    return fetch(LOG_DATEI, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("offline");
      return r.text();
    }).then(function (t) {
      var liste = K.ausJsonl(t).map(function (e) { gemeinsamIds[e.ereignis_id] = true; return inLaufendeWoche(e); }), abgelehnt = 0;
      liste.forEach(function (ev) { var r = uebernimmAlle([ev], true); if (!r.ok) abgelehnt++; });
      demoBestandSicherstellen();

      if (srv.aktiv && fremd.ereignisse.length) neuBerechnen();
      speichere();
      localStorage.setItem(ABGLEICH, K.zeitBerlin());
      if (!still) { meldung("e-meldung", ["Synchronisation terminée.", abgelehnt ? "Certaines données n’ont pas pu être appliquées. Veuillez informer la direction du magasin." : "Toutes les données sont à jour."], abgelehnt ? "hinweis" : "ok"); zeigeEinstellungen(); }
      if (schicht) kopf();
    }).catch(function () { if (!still) meldung("e-meldung", M.offline); });
  }

  /* PDF export only (no JSONL/CSV/blob in a foreign format): list of the transactions not yet saved, laid out like the transactions screen.
     PDF writer: js/pdfexport.js (FAPdf); download as application/pdf with the extension .pdf. */
  var PDF_T = {"titel":"Opérations du point de distribution","ast":"Point de distribution","erstellt":"Créé le","spalten":["Date et heure","Opération","Article","Quantité","Reçu","Remarque","Point de distribution"],"storno":"annulée","stornoZeile":"Annulation","auf":"à","seite":"Page {n} sur {m}","fuss":"FoodAllo Retail App · démonstration avec des données fictives","summe1":"1 opération","summeN":"opérations","schluss":"Les opérations restent aussi enregistrées sur cet appareil.","datei":"foodallo-transactions-","msg":["opération","opérations","enregistrée(s) dans un PDF.","Le PDF se trouve dans les téléchargements de l’appareil. Dans cette version bêta, il n’est lu par aucun autre service. Les opérations restent aussi enregistrées sur cet appareil."]};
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
    if (!mehrere && !namen.length && astId && zustand.ausgabestellen[astId]) namen = [stellenName(zustand.ausgabestellen[astId])];
    var jetzt = K.zeitBerlin(), kopf = [];
    if (!mehrere && namen.length) kopf.push(T.ast + ": " + namen[0]);
    kopf.push(T.erstellt + ": " + datumLang(jetzt) + " " + uhrzeit(jetzt));
    return FAPdf.erstellen({ titel: T.titel, kopf: kopf, spalten: sp, zeilen: zeilen, schluss: [zeilen.length === 1 ? T.summe1 : zeilen.length + " " + T.summeN, T.schluss], fuss: T.fuss, seite: T.seite, rtl: document.documentElement.dir === "rtl", sprache: document.documentElement.lang || "en" });
  }
  function exportieren() {
    if (!schicht || !schicht.ast) return meldung("e-meldung", ["Veuillez d’abord sélectionner un point de distribution.", "L’enregistrement en PDF n’est possible que lorsqu’un service est actif dans un point de distribution."]);
    var astId = schicht.ast, name = zustand.ausgabestellen[astId] ? stellenName(zustand.ausgabestellen[astId]) : "ce point de distribution";
    var offen = offeneBuchungenStelle(astId), expVor = ladeJson(EXPORTIERT, {}), kraft = kraftstoffOffen(astId, expVor);
    var anzahl = offen.length + kraft.anzahl;
    if (!anzahl) return meldung("e-meldung", ["Aucune nouvelle opération.", "Toutes les opérations de " + name + " ont déjà été enregistrées dans un PDF."], "ok");
    var blob;
    try { blob = pdfBlob(offen, kraft.zeilen, astId); } catch (err) { return meldung("e-meldung", ["Opérations de " + name + ": PDF", String(err && err.message || err)]); }
    FAPdf.speichern(blob, PDF_T.datei + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + K.zeitBerlin().slice(0, 16).replace(/[:T]/g, "-"));
    var exp = ladeJson(EXPORTIERT, {});
    offen.forEach(function (e) { exp[e.ereignis_id] = true; });
    kraft.ids.forEach(function (id) { exp[id] = true; });
    localStorage.setItem(EXPORTIERT, JSON.stringify(exp));
    zeigeEinstellungen();
    meldung("e-meldung", [anzahl + " " + (anzahl === 1 ? PDF_T.msg[0] : PDF_T.msg[1]) + " de " + name + " " + PDF_T.msg[2], PDF_T.msg[3]], "ok");
  }

  function startbestandSicherstellen() {
    return fetch("daten/anfangsbestand.jsonl").then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var evs = K.ausJsonl(t).map(function (e) { return inLaufendeWoche(e); }).filter(function (e) { return !zustand.angewendet[e.ereignis_id] && !zustand.bestand[K.bestandId(e.payload.ausgabestelle_id, e.payload.artikel_id)]; });
      evs.forEach(function (e) { uebernimmAlle([e], true); });
      demoBestandSicherstellen();
      if (evs.length) neuBerechnen();   // Bewegungen anderer Geräte auf den neuen Startbestand legen
      speichere();
    }).catch(function () {});
  }

  var kameraStopScan = null, kameraTipp = null, kameraLauf = 0, KAMERA_SPEICHER = "foodallo.retail.kamera.v1.fr";
  function kameraGespeichert() { try { return localStorage.getItem(KAMERA_SPEICHER) || null; } catch (e) { return null; } }
  function kameraMerken(id) { try { if (id) localStorage.setItem(KAMERA_SPEICHER, id); else localStorage.removeItem(KAMERA_SPEICHER); } catch (e) {   } }
  function kameraStart(zielInput, absenden, meldeId, wahl) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.FAScanner) return meldung(meldeId, M.kameraFehlt);
    var formate = zielInput && zielInput.id === "rezept-eingabe" ? "alle" : "1d";
    kameraStop();
    var lauf = ++kameraLauf;
    kameraZiel = { input: zielInput, absenden: absenden, meldeId: meldeId };
    var box = $("kamera"); zielInput.parentNode.insertBefore(box, zielInput.nextSibling); box.hidden = false;
    $("kamera-status").textContent = "Démarrage de la caméra …"; $("kamera-diagnose").textContent = "";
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
      if (zk && zk.max > 1) { $("kamera-zoom").hidden = false; $("kamera-zoom").textContent = "Zoom " + String(Math.round((k.extra.zoom || 1) * 10) / 10) + "×"; }
      var v = $("kamera-video"); v.srcObject = k.strom; var pl = v.play(); if (pl && pl.catch) pl.catch(function () {});
      $("kamera-status").textContent = "Recherche du code-barres …";
      kameraTipp = setTimeout(function () {
        if (lauf === kameraLauf && !box.hidden) $("kamera-status").textContent = "Aucun code-barres reconnu pour l’instant – touchez « Afficher en grand » dans la Customer App, tenez-vous à 15–25 cm, essayez Zoom ou Changer de caméra si nécessaire. Ou saisissez le numéro ci-dessus.";
      }, 8000);

      kameraStopScan = window.FAScanner.starte(v, function (w) {
        var z = kameraZiel; if (!z || !window.FAScanner.plausibel(w)) return;
        kameraStop(); z.input.value = w; z.absenden(w);
      }, function (st, wert) {
        if (st === "zxing-fehlt") $("kamera-status").textContent = "Reconnaissance non disponible – veuillez saisir le numéro.";
        if (st === "verworfen" && wert >= 3) $("kamera-status").textContent = "Code-barres pas encore lu de façon fiable – tenez l’appareil immobile, modifiez légèrement la distance ou utilisez « Afficher en grand ».";
        if (st === "erkennung") kameraDiagnose(k.spur, v, wert, k.extra);
      }, { formate: formate });
    }).catch(function () { if (lauf !== kameraLauf) return; kameraStop(); meldung(meldeId, M.kameraFehlt); zielInput.focus(); });
  }

  function kameraWechseln() {
    var z = kameraZiel; if (!z || !z.kamera) return;
    var hinten = window.FAScanner.rueckkameras(z.kamera.geraete); if (hinten.length < 2) return;
    var i = hinten.map(function (d) { return d.deviceId; }).indexOf(z.kamera.deviceId);
    var naechste = hinten[(i + 1) % hinten.length].deviceId;
    kameraStart(z.input, z.absenden, z.meldeId, { deviceId: naechste });
  }

  function kameraZoom() {
    var z = kameraZiel; if (!z || !z.kamera || !z.kamera.spur) return;
    var k = z.kamera, zk = k.kann.zoom || {}, jetzt = k.extra.zoom || 1, stufen = [1, 1.5, 2].filter(function (x) { return x <= (zk.max || 1); });
    var n = stufen.filter(function (x) { return x > jetzt + 0.01; })[0] || stufen[0] || 1;
    var e = window.FAScanner.kameraEinstellen(k.spur, n); k.extra.zoom = e.extra.zoom || n;
    $("kamera-zoom").textContent = "Zoom " + String(Math.round(k.extra.zoom * 10) / 10) + "×";
    kameraDiagnose(k.spur, $("kamera-video"), "", k.extra);
  }

  function kameraDiagnose(spur, v, weg, extra) {
    var s = spur && spur.getSettings ? spur.getSettings() : {}, d = $("kamera-diagnose"); if (!d) return;
    if (weg) d.dataset.weg = weg; weg = d.dataset.weg || "";
    var g = (s.width && s.height) ? s.width + "×" + s.height : (v.videoWidth ? v.videoWidth + "×" + v.videoHeight : "");
    d.textContent = "Reconnaissance : " + weg + (g ? " · image " + g : "") + (extra.focusMode ? " · mise au point continue" : "") + (extra.zoom ? " · Zoom " + extra.zoom : "");
  }
  function kameraStop() {
    kameraLauf++;
    if (kameraTipp) { clearTimeout(kameraTipp); kameraTipp = null; }
    if (kameraStopScan) { kameraStopScan(); kameraStopScan = null; }
    if (kameraStrom) kameraStrom.getTracks().forEach(function (t) { t.stop(); });
    kameraStrom = null; var k = $("kamera"); if (k) k.hidden = true;
    var v = $("kamera-video"); if (v) v.srcObject = null;
  }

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

  /* ---------- Supply disruption report (since 01.01.2027; contract: ../../data/ABGLEICH-SERVER.md) ----------
     Branch = distribution point of the current shift, region = fictional region of this demo (Ville-Exemple, Département-Exemple, Région-Exemple, AGS 99101001).
     Sent by POST to /fr/v1/versorgungsstoerungen. Without a connection the report stays in VS_SPEICHER and is sent later. */
  var VS_SPEICHER = "foodallo.retail.versorgungsstoerungen.v1.fr";
  var VS_MAX_TEXT = 1000;
  var VS_REGION = { ags: "99101001", kommune: "Ville-Exemple", kreis: "Département-Exemple", land: "Région-Exemple" };
  var vsLaeuft = false;
  function vsLaden() { var l = ladeJson(VS_SPEICHER, []); return Array.isArray(l) ? l.filter(function (m) { return m && m.id; }) : []; }
  function vsSpeichern(l) { try { localStorage.setItem(VS_SPEICHER, JSON.stringify(l)); } catch (e) { /* storage full */ } }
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
    $("vs-filiale").textContent = "Point de vente : " + stellenName(a) + " (" + a.ausgabestelle_id + ")";
    $("vs-region").textContent = "Région : " + reg.kommune + ", " + reg.kreis + ", " + reg.land;
  }
  function vsAbsenden(e) {
    if (e) e.preventDefault();
    var artEl = document.querySelector('input[name="vs-art"]:checked'), art = artEl ? artEl.value : "";
    var text = $("vs-text").value.trim(), datum = $("vs-datum").value;
    if (!art) { meldung("vs-meldung", ["Veuillez choisir Alimentaire ou Non alimentaire."]); return; }
    if (!text) { meldung("vs-meldung", ["Veuillez décrire brièvement la perturbation."]); $("vs-text").focus(); return; }
    if (text.length > VS_MAX_TEXT) { meldung("vs-meldung", ["La description est trop longue (" + VS_MAX_TEXT + " caractères au maximum)."]); return; }
    if (datum && !/^\d{4}-\d\d-\d\d$/.test(datum)) { meldung("vs-meldung", ["Veuillez indiquer « Prévu à partir du » sous forme de date ou laisser le champ vide."]); return; }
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
    var el = $("vs-bestaetigung-text"), tx;
    if (status === "gesendet") tx = ["Signalement envoyé.", "Merci. Le signalement a été transmis au serveur de démonstration."];
    else if (status === "abgelehnt") tx = ["Signalement non accepté.", "Le serveur a refusé le signalement. Veuillez informer la direction du magasin."];
    else if (status === "verworfen") tx = ["Signalement abandonné.", "Les données de démonstration du serveur ont été réinitialisées."];
    else tx = ["Signalement enregistré.", srv.aktiv ? "Il sera envoyé au serveur de démonstration dès qu’une connexion sera disponible." : "Il est enregistré sur cet appareil."];
    el.className = "meldung " + (status === "abgelehnt" || status === "verworfen" ? "hinweis" : "ok");
    el.innerHTML = "<strong>" + esc(tx[0]) + "</strong><span>" + esc(tx[1]) + "</span>";
    el.dataset.id = id;
    $("f-vs").hidden = true; $("vs-bestaetigung").hidden = false;
    window.scrollTo(0, 0);
  }
  function vsSenden() {
    if (!srv.aktiv || vsLaeuft || navigator.onLine === false) return Promise.resolve();
    var offen = vsOffen(); if (!offen.length) return Promise.resolve();
    vsLaeuft = true;
    var ep = resetEpoche;
    function eins(m) {
      var kopf = { "Content-Type": "application/json" }, gen = srvGeneration();
      if (gen !== null) kopf[GEN_KOPF] = String(gen);
      var ctl = typeof AbortController === "function" ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, SERVER_ZEITLIMIT) : null;
      var rumpf = { id: m.id, zeitpunkt: m.zeitpunkt, art: m.art, text: m.text, erwartetAb: m.erwartetAb || null, filiale: m.filiale, region: m.region };
      return fetch(serverBasis() + "/v1/versorgungsstoerungen", { method: "POST", headers: kopf, cache: "no-store", credentials: "omit", signal: ctl ? ctl.signal : undefined, body: JSON.stringify(rumpf) })
        .then(function (r) { return r.text().then(function (txt) { var j = null; try { j = JSON.parse(txt); } catch (x) { j = null; } return { status: r.status, json: j }; }); })
        .then(function (a) {
          clearTimeout(tm);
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
          return false;
        }, function () { clearTimeout(tm); return false; });
    }
    function weiter(i) {
      if (i >= offen.length || ep !== resetEpoche) return Promise.resolve();
      return eins(offen[i]).then(function (ok) { return ok ? weiter(i + 1) : undefined; });
    }
    return fremdStatusPruefen(FREMD_ZEITLIMIT).then(function (zurueck) {
      if (zurueck || ep !== resetEpoche) return undefined;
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
  function vsZuruecksetzen() { try { localStorage.removeItem(VS_SPEICHER); } catch (e) { /* no storage */ } vsLaeuft = false; }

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
    $("person-fremd").addEventListener("click", function () { meldung("person-meldung", tankJetzt() ? [M.nichtImHaushalt[0], M.nichtImHaushalt[1].replace("sa propre carte de rationnement", "sa propre carte")] : M.nichtImHaushalt); });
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
    Promise.all([j("kern/stammdaten-ausgabestellen.json"), j("daten/artikel.json"), j("daten/demo-gutscheine.json"), j(SCHEMA_DATEI),
      optional("daten/demo-rezeptnachweise.json"), j("daten/demo-personen.json"), optional(REGISTER_DATEI), optional(ZUORDNUNG_DATEI),
      optional(DEMO_DATEI), optionalText(LOG_DATEI), optionalText("daten/anfangsbestand.jsonl"), optional(KARTEN_DATEI), optional(MEIER_DATEI)]).then(function (x) {
      stamm = { ausgabestellen: x[0].ausgabestellen, artikel: x[1].artikel };
      if (KS) KS.stammAnpassen(stamm);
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

      var gemeinsam = {};
      K.ausJsonl(x[9] || "").concat(K.ausJsonl(x[10] || "")).forEach(function (e) { gemeinsam[e.ereignis_id] = inLaufendeWoche(e); gemeinsamIds[e.ereignis_id] = true; });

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
      $("main").innerHTML = "<section class='screen'><div class='meldung fehler'><strong>L’application n’a pas pu démarrer.</strong><span>Veuillez recharger la page. Si cela ne suffit pas, informez la direction du magasin.</span></div></section>";
    });
    swAnmelden();
  }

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
