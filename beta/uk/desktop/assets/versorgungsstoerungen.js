/* Meldungen des Handels zu kommenden Versorgungsstörungen (Retail App), Desktop UK.
 * Lesen an einer Stelle: Adresse, Feldnamen und Normalisierung stehen nur in dieser Datei.
 * Endpunkt (mit Retail abgestimmt): GET /de/v1/versorgungsstoerungen -> { versorgungsstoerungen: [...], generation? }, neueste zuerst.
 * Je Meldung: { id, zeitpunkt (ISO mit Zone), art: "food"|"nonfood", text, erwartetAb?: "YYYY-MM-DD",
 *   filiale: { id: "FA-R-...", name }, region: { ags: "99101001", kommune: "Musterstadt", kreis: "Musterkreis", land: "Musterland" } }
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
    SERVER = github ? "https://demo.foodallo.com/uk/v1" : "/uk/v1"; /* lokal: gleicher lokaler Server, fehlt der Endpunkt (404), gelten die Beispielmeldungen */
  } catch (e) { /* Standardadresse */ }

  /* ---------- Feldnamen (nur hier anpassen) ---------- */
  var FELD = {
    listen: ["versorgungsstoerungen", "meldungen"],
    zeit: ["zeitpunkt", "gemeldetAm"],
    id: "id", art: "art", text: "text", erwartetAb: "erwartetAb", filiale: "filiale", region: "region", generation: "generation"
  };

  function text(v) { return v == null ? "" : String(v).trim(); }
  function ersterWert(o, namen) { for (var i = 0; i < namen.length; i++) if (o && o[namen[i]] != null && o[namen[i]] !== "") return o[namen[i]]; return null; }

  /* Region als Text: "Musterstadt, Musterkreis" oder nur ein Name. Echte Servermeldungen können dieselben Angaben mit amtlichen Gebietsnamen enthalten. */
  function regionAusText(s) {
    var teile = String(s).split(/[,;\/]/).map(function (x) { return x.trim(); }).filter(Boolean), r = { ags: "", kommune: "", kreis: "", land: "" };
    teile.forEach(function (t) {
      if (/landkreis|kreis|stadt leipzig|stadt dresden|stadt chemnitz/i.test(t) && !r.kreis) r.kreis = t;
      else if (/^(freistaat|land |bundesland|musterland$|beispielland$)|sachsen|bayern|thüringen|brandenburg|berlin|hamburg|bremen|hessen|niedersachsen|westfalen|anhalt|vorpommern|pfalz|saarland|schleswig/i.test(t) && !r.land) r.land = t;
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
    { id: "FA-VS-BEISPIEL-01", tag: 0, std: "08:15", art: "food", text: "Пшеничне борошно закінчується; наступна поставка, ймовірно, затримається приблизно на тиждень.", erw: 2, filiale: { id: "FA-R-99101001-0001", name: "Луговий маркет" }, region: {"ags": "99101001", "kommune": "Зразкове", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-02", tag: 0, std: "09:40", art: "food", text: "Постачальник повідомляє про дефіцит борошна та хлібобулочних виробів.", erw: 3, filiale: { id: "FA-R-99101001-0002", name: "Продукти Долини" }, region: {"ags": "99101001", "kommune": "Зразкове", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-03", tag: 0, std: "11:05", art: "food", text: "Із середини тижня хліб і булочки можна буде постачати лише обмежено.", erw: 3, filiale: { id: "FA-R-99101001-0003", name: "Овочева крамниця" }, region: {"ags": "99101001", "kommune": "Зразкове", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-04", tag: 1, std: "07:50", art: "food", text: "Поставка борошна для пекарні наступного тижня не відбудеться.", erw: 7, filiale: { id: "FA-R-99101001-0018", name: "Кондитерська на Дубовій" }, region: {"ags": "99101001", "kommune": "Зразкове", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-05", tag: 1, std: "10:20", art: "nonfood", text: "Туалетний папір і підгузки: поставку перенесено.", erw: 4, filiale: { id: "FA-R-99101001-0026", name: "Господарча крамниця" }, region: {"ags": "99101001", "kommune": "Зразкове", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-06", tag: 1, std: "14:10", art: "food", text: "Мінеральна вода та соки, ймовірно, надійдуть пізніше, ніж заплановано.", erw: 5, filiale: { id: "FA-R-99101001-0022", name: "Склад напоїв" }, region: {"ags": "99101001", "kommune": "Зразкове", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-07", tag: 2, std: "08:30", art: "food", text: "Молоко та масло найближчими днями постачатимуться лише в менших обсягах.", erw: 4, filiale: { id: "FA-R-99101001-0004", name: "Північний гастроном" }, region: {"ags": "99101001", "kommune": "Зразкове", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-08", tag: 2, std: "09:00", art: "food", text: "Молокозавод повідомляє про зрив поставки молока, йогурту та сиру.", erw: 4, filiale: { id: "FA-R-99101002-9001", name: "Маркет Прикладівка" }, region: {"ags": "99101002", "kommune": "Прикладівка", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-09", tag: 2, std: "12:45", art: "food", text: "Молочні продукти (молоко, кисломолочний сир), ймовірно, не будуть поставлені в повному обсязі.", erw: 5, filiale: { id: "FA-R-99101002-9002", name: "Супермаркет Прикладівка" }, region: {"ags": "99101002", "kommune": "Прикладівка", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-10", tag: 2, std: "15:30", art: "food", text: "Сир і йогурт надходять із запізненням.", erw: 5, filiale: { id: "FA-R-99101002-9003", name: "Дискаунтер Прикладівка" }, region: {"ags": "99101002", "kommune": "Прикладівка", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-11", tag: 3, std: "08:05", art: "food", text: "Свіже м’ясо та ковбаса: м’ясокомбінат постачає менше.", erw: 6, filiale: { id: "FA-R-99101003-9001", name: "М’ясна крамниця Взірцеве" }, region: {"ags": "99101003", "kommune": "Взірцеве", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-12", tag: 3, std: "10:55", art: "food", text: "Картопля та овочі з регіону надійдуть пізніше.", erw: 6, filiale: { id: "FA-R-99101003-9002", name: "Фермерська крамниця Взірцеве" }, region: {"ags": "99101003", "kommune": "Взірцеве", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-13", tag: 3, std: "13:25", art: "food", text: "Консерви та макаронні вироби доступні в оптовика лише обмежено.", erw: 8, filiale: { id: "FA-R-99102001-9001", name: "Маркет Зразковий Городок" }, region: {"ags": "99102001", "kommune": "Зразковий Городок", "kreis": "Прикладний район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-14", tag: 3, std: "16:00", art: "nonfood", text: "Поставка дизельного пального на АЗС затримується.", erw: 5, filiale: { id: "FA-R-99101001-0029", name: "АЗС Тотал Зразкове" }, region: {"ags": "99101001", "kommune": "Зразкове", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-15", tag: 4, std: "09:35", art: "nonfood", text: "Інсулін та інші ліки: оптовий постачальник повідомив про дефіцит.", erw: 9, filiale: { id: "FA-R-99101001-0007", name: "Аптека на Ринку" }, region: {"ags": "99101001", "kommune": "Зразкове", "kreis": "Зразковий район", "land": "Зразкова область"} },
    { id: "FA-VS-BEISPIEL-16", tag: 4, std: "11:15", art: "nonfood", text: "Дорожня сіль і батарейки закінчуються.", erw: null, filiale: { id: "FA-R-99201001-9001", name: "Господарча крамниця Зразківка" }, region: {"ags": "99201001", "kommune": "Зразківка", "kreis": "Взірцевий район", "land": "Прикладна область"} }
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
    { id: "mehl", name: "Борошно/хлібобулочні вироби", stamm: ["борошн", "хліб", "булк", "пекар", "випічк", "дріждж", "батон"] },
    { id: "milch", name: "Молочні продукти", stamm: ["молок", "молоч", "йогурт", "сир", "вершк", "сметан"] },
    { id: "hygiene", name: "Гігієна", stamm: ["гігієн", "туалетн", "підгуз", "мило", "мила", "зубн", "шампун", "пральн", "серветк"] },
    { id: "getraenke", name: "Напої/вода", stamm: ["напо", "мінеральн", "питн", "лимонад", "сік", "сок", "вода", "води", "воду"] },
    { id: "obst", name: "Фрукти/овочі", stamm: ["фрукт", "овоч", "картопл", "яблук", "банан", "помідор", "цибул", "салат"] },
    { id: "fleisch", name: "М’ясо/ковбаса", stamm: ["м’яс", "м'яс", "мяс", "ковбас", "шинк", "птиц", "фарш", "курятин", "свинин", "яловичин"] },
    { id: "konserven", name: "Консерви/бакалія", stamm: ["консерв", "макарон", "локшин", "пластівц", "круп", "бобов", "цукор", "цукр", "бакалі"], wort: ["рис", "рису"] },
    { id: "medizin", name: "Ліки/аптека", stamm: ["ліки", "ліків", "лікарськ", "аптек", "інсулін", "рецепт", "медикамент"] },
    { id: "kraftstoff", name: "Пальне і паливо", stamm: ["пальн", "палив", "бензин", "дизел", "мазут", "пелет", "дров", "азс", "заправ"] },
    { id: "sonstiges", name: "Інше", stamm: [] }
  ];
  function normText(s) {
    return String(s || "").toLowerCase().replace(/[\u2019\u02BC\u0060\u00B4]/g, "'");
  }
  function gruppenVon(t) {
    var n = normText(t), woerter = n.split(/[^a-z\u0400-\u04FF']+/).filter(Boolean), treffer = [];
    GRUPPEN.forEach(function (g) {
      if (g.id === "sonstiges") return;
      var hit = (g.stamm || []).some(function (s) { return s.indexOf(" ") !== -1 ? n.indexOf(s) !== -1 : woerter.some(function (w) { return w.indexOf(s) === 0 || (s.length >= 4 && w.indexOf(s) > 0); }); }) ||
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
