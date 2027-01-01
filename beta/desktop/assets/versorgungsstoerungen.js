/* Meldungen des Handels zu kommenden Versorgungsstörungen (Retail App), Desktop DE.
 * Lesen an einer Stelle: Adresse, Feldnamen und Normalisierung stehen nur in dieser Datei.
 * Endpunkt (mit Retail abgestimmt): GET /de/v1/versorgungsstoerungen -> { versorgungsstoerungen: [...], generation? }, neueste zuerst.
 * Je Meldung: { id, zeitpunkt (ISO mit Zone), art: "food"|"nonfood", text, erwartetAb?: "YYYY-MM-DD",
 *   filiale: { id: "FA-R-...", name }, region: { ags: "14729140", kommune: "Musterstadt", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } }
 * Tolerant: auch "meldungen" statt "versorgungsstoerungen", "gemeldetAm" statt "zeitpunkt"; filiale und region dürfen Text sein; Felder dürfen fehlen.
 * Fehlt der Endpunkt (404), gibt es einen Netzfehler oder ist die Liste leer, gelten die fiktiven Beispielmeldungen unten.
 * Adresse wie beim Abgleich (abgleich.js): auf github.io der Demo-Server, sonst gleicher Ursprung /v1/... (/de/v1/... bzw. /v1/... für Deutsch). */
(function (global) {
  "use strict";
  var PFAD = "/versorgungsstoerungen";
  var SERVER = "https://128-140-40-181.sslip.io/v1", ZEITLIMIT = 8000;
  try {
    var github = global.location.origin === "https://foodallo.github.io";
    var lokal = !/^https?:$/.test(global.location.protocol) || /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0)$/.test(global.location.hostname);
    if (!github) SERVER = "/v1"; /* lokal: gleicher lokaler Server, fehlt der Endpunkt (404), gelten die Beispielmeldungen */
  } catch (e) { /* Standardadresse */ }

  /* ---------- Feldnamen (nur hier anpassen) ---------- */
  var FELD = {
    listen: ["versorgungsstoerungen", "meldungen"],
    zeit: ["zeitpunkt", "gemeldetAm"],
    id: "id", art: "art", text: "text", erwartetAb: "erwartetAb", filiale: "filiale", region: "region", generation: "generation"
  };

  function text(v) { return v == null ? "" : String(v).trim(); }
  function ersterWert(o, namen) { for (var i = 0; i < namen.length; i++) if (o && o[namen[i]] != null && o[namen[i]] !== "") return o[namen[i]]; return null; }

  /* Region als Text: "Musterstadt, Landkreis Leipzig" oder nur ein Name. */
  function regionAusText(s) {
    var teile = String(s).split(/[,;\/]/).map(function (x) { return x.trim(); }).filter(Boolean), r = { ags: "", kommune: "", kreis: "", land: "" };
    teile.forEach(function (t) {
      if (/landkreis|kreis|stadt leipzig|stadt dresden|stadt chemnitz/i.test(t) && !r.kreis) r.kreis = t;
      else if (/^(freistaat|land |bundesland)|sachsen|bayern|thüringen|brandenburg|berlin|hamburg|bremen|hessen|niedersachsen|westfalen|anhalt|vorpommern|pfalz|saarland|schleswig/i.test(t) && !r.land) r.land = t;
      else if (!r.kommune) r.kommune = t;
      else if (!r.kreis) r.kreis = t;
    });
    if (!r.kommune && !r.kreis && teile.length) r.kommune = teile[0];
    return r;
  }

  function normalisiere(m, i) {
    if (!m || typeof m !== "object") return null;
    var f = m[FELD.filiale], r = m[FELD.region];
    var filiale = typeof f === "string" ? { id: "", name: f.trim() } : { id: text(f && (f.id || f.ausgabestelle_id)), name: text(f && f.name) };
    var region = typeof r === "string" ? regionAusText(r) : { ags: text(r && r.ags), kommune: text(r && (r.kommune || r.gemeinde || r.ort)), kreis: text(r && (r.kreis || r.landkreis)), land: text(r && r.land) };
    if (!region.ags && /^FA-R-(\d{8})-/.test(filiale.id)) region.ags = filiale.id.slice(5, 13);
    var art = text(m[FELD.art]).toLowerCase();
    art = art === "nonfood" || art === "non-food" || art === "non_food" ? "nonfood" : art === "food" ? "food" : "";
    var erw = text(m[FELD.erwartetAb]); if (!/^\d{4}-\d{2}-\d{2}/.test(erw)) erw = "";
    var t = text(m[FELD.text]);
    if (!t && !filiale.name && !filiale.id) return null;
    return {
      id: text(m[FELD.id]) || ("ohne-id-" + i),
      zeitpunkt: text(ersterWert(m, FELD.zeit)),
      art: art, text: t, erwartetAb: erw.slice(0, 10),
      filiale: filiale, region: region
    };
  }

  function listeAus(daten) {
    if (Array.isArray(daten)) return daten;
    if (!daten || typeof daten !== "object") return null;
    for (var i = 0; i < FELD.listen.length; i++) if (Array.isArray(daten[FELD.listen[i]])) return daten[FELD.listen[i]];
    return null;
  }

  function aufbereiten(daten) {
    var roh = listeAus(daten);
    if (!roh) return null;
    var out = [], ids = {};
    roh.forEach(function (m, i) { var n = normalisiere(m, i); if (n && !ids[n.id]) { ids[n.id] = 1; out.push(n); } });
    return out;
  }

  /* ---------- Fiktive Beispielmeldungen (nur wenn der Endpunkt fehlt oder leer ist) ----------
     Tage relativ zum Montag der laufenden Woche (Europe/Berlin). */
  var BEISPIELE = [
    { id: "FA-VS-BEISPIEL-01", tag: 0, std: "08:15", art: "food", text: "Weizenmehl wird knapp, Nachlieferung verzögert sich voraussichtlich um eine Woche.", erw: 2, filiale: { id: "FA-R-14729140-0001", name: "Edeka" }, region: { ags: "14729140", kommune: "Musterstadt", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-02", tag: 0, std: "09:40", art: "food", text: "Lieferant kündigt Engpass bei Mehl und Backwaren an.", erw: 3, filiale: { id: "FA-R-14729140-0002", name: "Lidl" }, region: { ags: "14729140", kommune: "Musterstadt", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-03", tag: 0, std: "11:05", art: "food", text: "Brot und Brötchen können ab Wochenmitte nur eingeschränkt geliefert werden.", erw: 3, filiale: { id: "FA-R-14729140-0003", name: "Netto Marken-Discount" }, region: { ags: "14729140", kommune: "Musterstadt", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-04", tag: 1, std: "07:50", art: "food", text: "Mehllieferung für die Backstube fällt in der kommenden Woche aus.", erw: 7, filiale: { id: "FA-R-14729140-0018", name: "Feinbäckerei Grieser" }, region: { ags: "14729140", kommune: "Musterstadt", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-05", tag: 1, std: "10:20", art: "nonfood", text: "Toilettenpapier und Windeln: Lieferung verschiebt sich.", erw: 4, filiale: { id: "FA-R-14729140-0026", name: "Rossmann" }, region: { ags: "14729140", kommune: "Musterstadt", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-06", tag: 1, std: "14:10", art: "food", text: "Mineralwasser und Säfte kommen voraussichtlich später als geplant.", erw: 5, filiale: { id: "FA-R-14729140-0022", name: "Getränkescheune" }, region: { ags: "14729140", kommune: "Musterstadt", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-07", tag: 2, std: "08:30", art: "food", text: "Milch und Butter werden in den nächsten Tagen nur in kleineren Mengen geliefert.", erw: 4, filiale: { id: "FA-R-14729140-0004", name: "Norma" }, region: { ags: "14729140", kommune: "Musterstadt", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-08", tag: 2, std: "09:00", art: "food", text: "Molkerei meldet Lieferausfall bei Milch, Joghurt und Käse.", erw: 4, filiale: { id: "FA-R-14729160-9001", name: "Beispielmarkt Grimma" }, region: { ags: "14729160", kommune: "Stadt Grimma", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-09", tag: 2, std: "12:45", art: "food", text: "Milchprodukte (Milch, Quark) voraussichtlich nicht vollständig lieferbar.", erw: 5, filiale: { id: "FA-R-14729160-9002", name: "Beispiel-Supermarkt Grimma" }, region: { ags: "14729160", kommune: "Stadt Grimma", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-10", tag: 2, std: "15:30", art: "food", text: "Kaese und Jogurt kommen verspätet.", erw: 5, filiale: { id: "FA-R-14729160-9003", name: "Beispiel-Discounter Grimma" }, region: { ags: "14729160", kommune: "Stadt Grimma", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-11", tag: 3, std: "08:05", art: "food", text: "Frischfleisch und Wurst: Schlachthof liefert weniger.", erw: 6, filiale: { id: "FA-R-14729050-9001", name: "Beispiel-Fleischerei Borna" }, region: { ags: "14729050", kommune: "Stadt Borna", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-12", tag: 3, std: "10:55", art: "food", text: "Kartoffeln und Gemüse aus der Region kommen später.", erw: 6, filiale: { id: "FA-R-14729050-9002", name: "Beispiel-Hofladen Borna" }, region: { ags: "14729050", kommune: "Stadt Borna", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-13", tag: 3, std: "13:25", art: "food", text: "Konserven und Nudeln sind beim Großhandel nur begrenzt verfügbar.", erw: 8, filiale: { id: "FA-R-14713000-9001", name: "Beispielmarkt Leipzig" }, region: { ags: "14713000", kommune: "Stadt Leipzig", kreis: "Stadt Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-14", tag: 3, std: "16:00", art: "nonfood", text: "Diesel-Lieferung an die Tankstelle verzögert sich.", erw: 5, filiale: { id: "FA-R-14729140-0029", name: "Total-Tankstelle Musterstadt" }, region: { ags: "14729140", kommune: "Musterstadt", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-15", tag: 4, std: "09:35", art: "nonfood", text: "Insulin und weitere Arzneimittel: Engpass beim Großhandel angekündigt.", erw: 9, filiale: { id: "FA-R-14729140-0007", name: "Apotheke \"Am Markt\"" }, region: { ags: "14729140", kommune: "Musterstadt", kreis: "Landkreis Leipzig", land: "Freistaat Sachsen" } },
    { id: "FA-VS-BEISPIEL-16", tag: 4, std: "11:15", art: "nonfood", text: "Streusalz und Batterien werden knapp.", erw: null, filiale: { id: "FA-R-14612000-9001", name: "Beispiel-Drogerie Dresden" }, region: { ags: "14612000", kommune: "Stadt Dresden", kreis: "Stadt Dresden", land: "Freistaat Sachsen" } }
  ];

  function montagLaufend() {
    var p = "";
    try { p = String(global.FOODALLO_DATEN.meta.periode_aktuell || "").replace("FA-PER-", ""); } catch (e) { p = ""; }
    if (/^\d{8}$/.test(p)) return new Date(Date.UTC(+p.slice(0, 4), +p.slice(4, 6) - 1, +p.slice(6, 8)));
    var d = new Date(), wd = (d.getDay() + 6) % 7; return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() - wd));
  }
  function plusTage(d, n) { var x = new Date(d.getTime() + n * 86400000); return x.toISOString().slice(0, 10); }
  function beispiele() {
    var mo = montagLaufend();
    return BEISPIELE.map(function (b, i) {
      return normalisiere({ id: b.id, zeitpunkt: plusTage(mo, b.tag) + "T" + b.std + ":00+01:00", art: b.art, text: b.text, erwartetAb: b.erw == null ? null : plusTage(mo, b.erw), filiale: b.filiale, region: b.region }, i);
    }).sort(function (a, b) { return a.zeitpunkt < b.zeitpunkt ? 1 : -1; });
  }

  /* ---------- Laden ---------- */
  var stand = { geladen: false, laeuft: false, quelle: "", generation: null, meldungen: [], hinweis: "", beiNeu: [] };
  function setzen(quelle, meldungen, generation, hinweis) {
    stand.geladen = true; stand.laeuft = false; stand.quelle = quelle; stand.meldungen = meldungen; stand.generation = generation; stand.hinweis = hinweis;
    stand.beiNeu.forEach(function (f) { try { f(stand); } catch (e) { /* Anzeige */ } });
  }
  function beispieleSetzen(hinweis) { setzen("beispiel", beispiele(), null, hinweis); }
  function laden() {
    if (stand.laeuft) return;
    stand.laeuft = true;
    if (typeof global.fetch !== "function") { beispieleSetzen("Endpunkt nicht verfügbar"); return; }
    var ac = typeof global.AbortController === "function" ? new global.AbortController() : null, tm = ac ? global.setTimeout(function () { ac.abort(); }, ZEITLIMIT) : 0;
    global.fetch(SERVER + PFAD, { cache: "no-store", credentials: "omit", signal: ac ? ac.signal : undefined }).then(function (r) {
      if (tm) global.clearTimeout(tm);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (daten) {
      var liste = aufbereiten(daten);
      var g = daten && typeof daten === "object" && typeof daten[FELD.generation] === "number" ? daten[FELD.generation] : null;
      if (!liste || !liste.length) beispieleSetzen(liste ? "Noch keine Meldungen vom Handel" : "Antwort ohne Meldungsliste");
      else setzen("server", liste, g, "");
    }, function (e) { if (tm) global.clearTimeout(tm); beispieleSetzen("Endpunkt nicht erreichbar"); })
      .catch(function () { beispieleSetzen("Antwort nicht lesbar"); });
  }

  /* ---------- Warengruppen über Stichworte (regelbasiert, keine externen Dienste) ----------
     Vergleich auf normalisiertem Text: Kleinschreibung, ä/ae, ö/oe, ü/ue, ß/ss.
     "stamm" trifft Wortanfang und einfache Wortformen (Mehle, Backwaren, Lieferungen ...), "wort" nur ganze Wörter. */
  var GRUPPEN = [
    { id: "mehl", name: "Mehl/Backwaren", stamm: ["mehl", "backware", "baecker", "backstube", "broetchen", "gebaeck", "toast", "hefe"], wort: ["brot", "brote", "broten"] },
    { id: "milch", name: "Milchprodukte", stamm: ["milch", "molkerei", "butter", "joghurt", "jogurt", "jogurt", "quark", "sahne", "frischkaese", "milchprodukt"], wort: ["kaese"] },
    { id: "hygiene", name: "Hygiene", stamm: ["hygiene", "toilettenpapier", "klopapier", "windel", "seife", "zahnpasta", "duschgel", "waschmittel", "taschentuecher", "damenhygiene"] },
    { id: "getraenke", name: "Getränke/Wasser", stamm: ["getraenk", "mineralwasser", "trinkwasser", "sprudel", "limonade", "fruchtsaft"], wort: ["wasser", "saft", "saefte", "saeften"] },
    { id: "obst", name: "Obst/Gemüse", stamm: ["obst", "gemuese", "kartoffel", "apfel", "aepfel", "banane", "tomate", "zwiebel", "salat"] },
    { id: "fleisch", name: "Fleisch/Wurst", stamm: ["fleisch", "wurst", "schinken", "schlacht", "gefluegel", "hackfleisch", "aufschnitt"] },
    { id: "konserven", name: "Konserven/Trockenwaren", stamm: ["konserve", "trockenware", "nudel", "teigware", "haferflocke", "huelsenfr", "zucker", "dauerbackware"], wort: ["reis"] },
    { id: "medizin", name: "Medikamente/Apotheke", stamm: ["medikament", "arznei", "apotheke", "insulin", "rezept"] },
    { id: "kraftstoff", name: "Kraft- und Brennstoffe", stamm: ["kraftstoff", "brennstoff", "benzin", "diesel", "heizoel", "pellets", "brennholz", "tankstelle"] },
    { id: "sonstiges", name: "Sonstiges", stamm: [] }
  ];
  function normText(s) {
    return String(s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  }
  function gruppenVon(t) {
    var n = normText(t), woerter = n.split(/[^a-z0-9]+/).filter(Boolean), treffer = [];
    GRUPPEN.forEach(function (g) {
      if (g.id === "sonstiges") return;
      var hit = (g.stamm || []).some(function (s) { return woerter.some(function (w) { return w.indexOf(s) === 0 || (s.length >= 4 && w.indexOf(s) > 0); }); }) ||
        (g.wort || []).some(function (s) { return woerter.indexOf(s) !== -1; });
      if (hit) treffer.push(g.id);
    });
    return treffer.length ? treffer : ["sonstiges"];
  }
  function gruppenName(id) { for (var i = 0; i < GRUPPEN.length; i++) if (GRUPPEN[i].id === id) return GRUPPEN[i].name; return id; }

  global.FOODALLO_VERSORGUNGSSTOERUNGEN = {
    PFAD: PFAD, FELD: FELD, GRUPPEN: GRUPPEN,
    laden: laden, stand: function () { return stand; }, beobachte: function (f) { stand.beiNeu.push(f); },
    aufbereiten: aufbereiten, normalisiere: normalisiere, beispiele: beispiele,
    gruppenVon: gruppenVon, gruppenName: gruppenName, normText: normText
  };
})(window);
