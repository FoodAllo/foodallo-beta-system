/* Meldungen des Handels zu kommenden Versorgungsstörungen (Retail App), Desktop AR.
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
    SERVER = github ? "https://demo.foodallo.com/ar/v1" : "/ar/v1"; /* lokal: gleicher lokaler Server, fehlt der Endpunkt (404), gelten die Beispielmeldungen */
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
    { id: "FA-VS-BEISPIEL-01", tag: 0, std: "08:15", art: "food", text: "دقيق القمح بدأ ينفد؛ ومن المتوقع أن تتأخر الشحنة القادمة نحو أسبوع.", erw: 2, filiale: { id: "FA-R-99101001-0001", name: "إيديكا" }, region: {"ags": "99101001", "kommune": "مدينة نموذجية", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-02", tag: 0, std: "09:40", art: "food", text: "يعلن المورّد عن نقص في الدقيق ومنتجات المخابز.", erw: 3, filiale: { id: "FA-R-99101001-0002", name: "ليدل" }, region: {"ags": "99101001", "kommune": "مدينة نموذجية", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-03", tag: 0, std: "11:05", art: "food", text: "اعتباراً من منتصف الأسبوع لن يمكن توريد الخبز والصمون إلا بكميات محدودة.", erw: 3, filiale: { id: "FA-R-99101001-0003", name: "نيتو ماركن-ديسكاونت" }, region: {"ags": "99101001", "kommune": "مدينة نموذجية", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-04", tag: 1, std: "07:50", art: "food", text: "لن تصل شحنة الدقيق إلى المخبز في الأسبوع القادم.", erw: 7, filiale: { id: "FA-R-99101001-0018", name: "المخبز الفاخر" }, region: {"ags": "99101001", "kommune": "مدينة نموذجية", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-05", tag: 1, std: "10:20", art: "nonfood", text: "ورق المرحاض والحفاضات: تم تأجيل التوريد.", erw: 4, filiale: { id: "FA-R-99101001-0026", name: "محل مستحضرات العناية" }, region: {"ags": "99101001", "kommune": "مدينة نموذجية", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-06", tag: 1, std: "14:10", art: "food", text: "من المتوقع أن تصل المياه المعدنية والعصائر في وقت متأخر عما هو مخطط له.", erw: 5, filiale: { id: "FA-R-99101001-0022", name: "مخزن المشروبات" }, region: {"ags": "99101001", "kommune": "مدينة نموذجية", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-07", tag: 2, std: "08:30", art: "food", text: "سيُورَّد الحليب والزبدة بكميات أقل خلال الأيام القادمة.", erw: 4, filiale: { id: "FA-R-99101001-0004", name: "نورما" }, region: {"ags": "99101001", "kommune": "مدينة نموذجية", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-08", tag: 2, std: "09:00", art: "food", text: "يعلن مصنع الألبان عن تعثر توريد الحليب واللبن الرائب والجبن.", erw: 4, filiale: { id: "FA-R-99101002-9001", name: "سوق القرية النموذجية" }, region: {"ags": "99101002", "kommune": "قرية نموذجية أولى", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-09", tag: 2, std: "12:45", art: "food", text: "من المتوقع ألا تُورَّد منتجات الألبان (الحليب، الجبن الطري) بالكامل.", erw: 5, filiale: { id: "FA-R-99101002-9002", name: "متجر القرية النموذجية" }, region: {"ags": "99101002", "kommune": "قرية نموذجية أولى", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-10", tag: 2, std: "15:30", art: "food", text: "يصل الجبن واللبن الرائب متأخراً.", erw: 5, filiale: { id: "FA-R-99101002-9003", name: "متجر تخفيضات القرية النموذجية" }, region: {"ags": "99101002", "kommune": "قرية نموذجية أولى", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-11", tag: 3, std: "08:05", art: "food", text: "اللحوم الطازجة والنقانق: يورّد المسلخ كميات أقل.", erw: 6, filiale: { id: "FA-R-99101003-9001", name: "ملحمة البلدة النموذجية" }, region: {"ags": "99101003", "kommune": "بلدة نموذجية", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-12", tag: 3, std: "10:55", art: "food", text: "ستصل البطاطا والخضروات من المنطقة في وقت متأخر.", erw: 6, filiale: { id: "FA-R-99101003-9002", name: "متجر مزرعة البلدة النموذجية" }, region: {"ags": "99101003", "kommune": "بلدة نموذجية", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-13", tag: 3, std: "13:25", art: "food", text: "المعلبات والمعكرونة متوفرة لدى تاجر الجملة بكميات محدودة فقط.", erw: 8, filiale: { id: "FA-R-99102001-9001", name: "سوق المدينة النموذجية الثانية" }, region: {"ags": "99102001", "kommune": "مدينة نموذجية ثانية", "kreis": "منطقة نموذجية ثانية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-14", tag: 3, std: "16:00", art: "nonfood", text: "تتأخر شحنة الديزل إلى محطة الوقود.", erw: 5, filiale: { id: "FA-R-99101001-0029", name: "محطة وقود توتال مدينة نموذجية" }, region: {"ags": "99101001", "kommune": "مدينة نموذجية", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-15", tag: 4, std: "09:35", art: "nonfood", text: "الإنسولين وأدوية أخرى: أعلن تاجر الجملة عن نقص.", erw: 9, filiale: { id: "FA-R-99101001-0007", name: "صيدلية ساحة السوق" }, region: {"ags": "99101001", "kommune": "مدينة نموذجية", "kreis": "المنطقة النموذجية", "land": "الولاية النموذجية"} },
    { id: "FA-VS-BEISPIEL-16", tag: 4, std: "11:15", art: "nonfood", text: "ملح الطرق والبطاريات بدأت تنفد.", erw: null, filiale: { id: "FA-R-99201001-9001", name: "محل مستحضرات القرية النموذجية" }, region: {"ags": "99201001", "kommune": "قرية نموذجية", "kreis": "منطقة نموذجية ثالثة", "land": "ولاية نموذجية ثانية"} }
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
    { id: "mehl", name: "الدقيق/المخبوزات", stamm: ["دقيق", "مخبز", "مخابز", "خبز", "صمون", "معجنات", "خميرة"] },
    { id: "milch", name: "منتجات الألبان", stamm: ["حليب", "ألبان", "البان", "زبدة", "لبن", "جبن", "قشطة"] },
    { id: "hygiene", name: "النظافة", stamm: ["نظافة", "ورق المرحاض", "ورق التواليت", "حفاض", "صابون", "معجون أسنان", "شامبو", "منظف", "مناديل"] },
    { id: "getraenke", name: "المشروبات/المياه", stamm: ["مشروب", "مشروبات", "مياه", "ماء", "عصير", "عصائر"] },
    { id: "obst", name: "الفواكه/الخضروات", stamm: ["فواكه", "فاكهة", "خضروات", "خضار", "بطاطا", "بطاطس", "تفاح", "موز", "طماطم", "بصل"] },
    { id: "fleisch", name: "اللحوم/النقانق", stamm: ["لحم", "لحوم", "نقانق", "مسلخ", "دواجن", "دجاج"] },
    { id: "konserven", name: "المعلبات/المواد الجافة", stamm: ["معلب", "معكرونة", "مكرونة", "شوفان", "بقول", "سكر", "مواد جافة"], wort: ["أرز", "ارز", "رز"] },
    { id: "medizin", name: "الأدوية/الصيدلية", stamm: ["دواء", "أدوية", "ادوية", "صيدل", "إنسولين", "انسولين", "وصفة"] },
    { id: "kraftstoff", name: "الوقود والمحروقات", stamm: ["وقود", "محروق", "بنزين", "ديزل", "سولار", "كريات", "حطب", "محطة"] },
    { id: "sonstiges", name: "أخرى", stamm: [] }
  ];
  function normText(s) {
    return String(s || "").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627").replace(/\u0649/g, "\u064A").replace(/\u0629/g, "\u0647");
  }
  function gruppenVon(t) {
    var n = normText(t), woerter = n.split(/[^\u0600-\u06FFa-z0-9]+/).filter(Boolean), treffer = [];
    GRUPPEN.forEach(function (g) {
      if (g.id === "sonstiges") return;
      var hit = (g.stamm || []).some(function (s) { s = normText(s); return s.indexOf(" ") !== -1 ? n.indexOf(s) !== -1 : woerter.some(function (w) { return w.indexOf(s) === 0 || (s.length >= 4 && w.indexOf(s) > 0) || (s.length >= 3 && /^(?:\u0648|\u0641)?(?:\u0628|\u0644|\u0643)?(?:\u0627\u0644)?/.test(w) && w.replace(/^(?:\u0648|\u0641)?(?:\u0628|\u0644|\u0643)?(?:\u0627\u0644)?/, "").indexOf(s) === 0); }); }) ||
        (g.wort || []).some(function (s) { return woerter.indexOf(normText(s)) !== -1; });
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
