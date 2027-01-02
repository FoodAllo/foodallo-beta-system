/* व्यापारियों द्वारा आगामी आपूर्ति व्यवधानों की सूचनाएँ (Retail App), Desktop HI। */
(function (global) {
  "use strict";
  var PFAD = "/versorgungsstoerungen";
  var SERVER = "https://demo.foodallo.com/hi/v1", ZEITLIMIT = 8000;
  try {
    var github = global.location.origin === "https://foodallo.github.io";
    SERVER = github ? "https://demo.foodallo.com/hi/v1" : "/hi/v1";
  } catch (e) { /* default */ }

  var FELD = {
    listen: ["versorgungsstoerungen", "meldungen"],
    zeit: ["zeitpunkt", "gemeldetAm"],
    id: "id", art: "art", text: "text", erwartetAb: "erwartetAb", filiale: "filiale", region: "region", generation: "generation"
  };

  function text(v) { return v == null ? "" : String(v).trim(); }
  function ersterWert(o, namen) { for (var i = 0; i < namen.length; i++) if (o && o[namen[i]] != null && o[namen[i]] !== "") return o[namen[i]]; return null; }

  function regionAusText(s) {
    var teile = String(s).split(/[,;\/]/).map(function (x) { return x.trim(); }).filter(Boolean), r = { ags: "", kommune: "", kreis: "", land: "" };
    teile.forEach(function (t) {
      if (/जिला|district|kreis/i.test(t) && !r.kreis) r.kreis = t;
      else if (/राज्य|state|land/i.test(t) && !r.land) r.land = t;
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

  var BEISPIELE = [
    { id: "FA-VS-BEISPIEL-01", tag: 0, std: "08:15", art: "food", text: "गेहूं का आटा समाप्त होने वाला है; अगली खेप लगभग एक सप्ताह देरी से आने की संभावना है।", erw: 2, filiale: { id: "FA-R-99101001-0001", name: "हरित बाज़ार" }, region: { ags: "99101001", kommune: "नमूना नगर", kreis: "नमूना जिला", land: "नमूना राज्य" } },
    { id: "FA-VS-BEISPIEL-02", tag: 0, std: "09:40", art: "food", text: "आपूर्तिकर्ता ने चावल और दाल की डिलीवरी में देरी की सूचना दी है।", erw: 3, filiale: { id: "FA-R-99101001-0002", name: "घाटी किराना स्टोर" }, region: { ags: "99101001", kommune: "नमूना नगर", kreis: "नमूना जिला", land: "नमूना राज्य" } },
    { id: "FA-VS-BEISPIEL-03", tag: 0, std: "11:05", art: "food", text: "सप्ताह के मध्य से आटा, चावल और खाद्य तेल सीमित मात्रा में ही उपलब्ध रहेंगे।", erw: 3, filiale: { id: "FA-R-99101001-0003", name: "सब्ज़ी और अनाज भंडार" }, region: { ags: "99101001", kommune: "नमूना नगर", kreis: "नमूना जिला", land: "नमूना राज्य" } },
    { id: "FA-VS-BEISPIEL-04", tag: 1, std: "07:50", art: "food", text: "बेकरी में गेहूं के आटे और ब्रेड की आपूर्ति अगले सप्ताह बाधित रहने की आशंका है।", erw: 7, filiale: { id: "FA-R-99101001-0018", name: "बरगद बेकरी" }, region: { ags: "99101001", kommune: "नमूना नगर", kreis: "नमूना जिला", land: "नमूना राज्य" } },
    { id: "FA-VS-BEISPIEL-05", tag: 1, std: "10:20", art: "nonfood", text: "साबुन, टॉयलेट पेपर और डायपर: डिलीवरी स्थगित कर दी गई है।", erw: 4, filiale: { id: "FA-R-99101001-0026", name: "दैनिक उपयोग भंडार" }, region: { ags: "99101001", kommune: "नमूना नगर", kreis: "नमूना जिला", land: "नमूना राज्य" } },
    { id: "FA-VS-BEISPIEL-06", tag: 1, std: "14:10", art: "food", text: "बोतलबंद पेयजल और पानी की आपूर्ति निर्धारित समय से देरी से पहुँचने की संभावना है।", erw: 5, filiale: { id: "FA-R-99101001-0022", name: "पेयजल एवं पेय भंडार" }, region: { ags: "99101001", kommune: "नमूना नगर", kreis: "नमूना जिला", land: "नमूना राज्य" } },
    { id: "FA-VS-BEISPIEL-07", tag: 2, std: "08:30", art: "food", text: "आने वाले दिनों में दूध, दही और मक्खन की आपूर्ति कम रहेगी।", erw: 4, filiale: { id: "FA-R-99101001-0004", name: "उत्तर सुपरमार्केट" }, region: { ags: "99101001", kommune: "नमूना नगर", kreis: "नमूना जिला", land: "नमूना राज्य" } },
    { id: "FA-VS-BEISPIEL-08", tag: 2, std: "09:00", art: "food", text: "चीनी और नमक की थोक खेप परिवहन व्यवधान के कारण अस्थायी रूप से रुकी हुई है।", erw: 4, filiale: { id: "FA-R-99101002-9001", name: "आदर्श ग्राम किराना बाजार" }, region: { ags: "99101002", kommune: "आदर्श ग्राम", kreis: "नमूना जिला", land: "नमूना राज्य" } }
  ];

  function montagLaufend() {
    var d = new Date(), tag = (d.getDay() + 6) % 7;
    var m = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() - tag));
    return m.toISOString().slice(0, 10);
  }
  function plusTage(iso, n) {
    var t = iso.split("-").map(Number), d = new Date(Date.UTC(t[0], t[1] - 1, t[2] + n));
    return d.toISOString().slice(0, 10);
  }
  function beispiele() {
    var mo = montagLaufend();
    return BEISPIELE.map(function (b, i) {
      return normalisiere({ id: b.id, zeitpunkt: plusTage(mo, b.tag) + "T" + b.std + ":00+05:30", art: b.art, text: b.text, erwartetAb: b.erw == null ? null : plusTage(mo, b.erw), filiale: b.filiale, region: b.region }, i);
    }).sort(function (a, b) { return a.zeitpunkt < b.zeitpunkt ? 1 : -1; });
  }

  var stand = { geladen: false, laeuft: false, quelle: "", generation: null, meldungen: [], hinweis: "", beiNeu: [] };
  function setzen(quelle, meldungen, generation, hinweis) {
    stand.geladen = true; stand.laeuft = false; stand.quelle = quelle; stand.meldungen = meldungen; stand.generation = generation; stand.hinweis = hinweis;
    stand.beiNeu.forEach(function (f) { try { f(stand); } catch (e) { /* display */ } });
  }
  function beispieleSetzen(hinweis) { setzen("beispiel", beispiele(), null, hinweis); }
  function laden() {
    if (stand.laeuft) return;
    stand.laeuft = true;
    if (typeof global.fetch !== "function") { beispieleSetzen("एंडपॉइंट उपलब्ध नहीं"); return; }
    var ac = typeof global.AbortController === "function" ? new global.AbortController() : null, tm = ac ? global.setTimeout(function () { ac.abort(); }, ZEITLIMIT) : 0;
    global.fetch(SERVER + PFAD, { cache: "no-store", credentials: "omit", signal: ac ? ac.signal : undefined }).then(function (r) {
      if (tm) global.clearTimeout(tm);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (daten) {
      var liste = aufbereiten(daten);
      var g = daten && typeof daten === "object" && typeof daten[FELD.generation] === "number" ? daten[FELD.generation] : null;
      if (!liste || !liste.length) beispieleSetzen(liste ? "व्यापारियों से अभी कोई सूचना नहीं" : "सूची उपलब्ध नहीं");
      else setzen("server", liste, g, "");
    }, function () { if (tm) global.clearTimeout(tm); beispieleSetzen("एंडपॉइंट उपलब्ध नहीं"); })
      .catch(function () { beispieleSetzen("प्रतिक्रिया पठनीय नहीं"); });
  }

  /* हिन्दी मुख्य खाद्यान्न और आवश्यक वस्तुओं के लिए नियम-आधारित वर्गीकरण */
  var GRUPPEN = [
    { id: "mehl", name: "आटा / गेहूं / बेकरी", stamm: ["आटा", "आटे", "गेहूं", "गेहूँ", "बेकरी", "रोटी", "ब्रेड", "पाव", "मैदा", "सूजी", "खमीर", "flour", "wheat", "bread"] },
    { id: "konserven", name: "चावल / दाल / तेल / अनाज", stamm: ["चावल", "दाल", "दालें", "अनाज", "खाद्य तेल", "सरसों तेल", "तेल", "चीनी", "शक्कर", "नमक", "मसाल", "ओट्स", "पास्ता", "डिब्बाबंद", "बाजरा", "ज्वार", "मक्का", "पोहा", "rice", "oil", "sugar", "salt", "pulses"] },
    { id: "milch", name: "दूध / डेयरी उत्पाद", stamm: ["दूध", "डेयरी", "मक्खन", "घी", "दही", "पनीर", "क्रीम", "छाछ", "milk", "dairy"] },
    { id: "getraenke", name: "पेयजल / पेय पदार्थ", stamm: ["पानी", "पेयजल", "जल", "पीने का पानी", "बोतलबंद", "पेय", "जूस", "रस", "water"] },
    { id: "hygiene", name: "स्वच्छता / दैनिक उपयोग", stamm: ["स्वच्छता", "टॉयलेट पेपर", "डायपर", "साबुन", "टूथपेस्ट", "शैम्पू", "सैनिटरी", "डिटर्जेंट", "सफाई", "hygiene", "soap"] },
    { id: "obst", name: "फल / सब्ज़ियाँ", stamm: ["फल", "सब्जी", "सब्ज़ी", "सब्जियां", "सब्ज़ियाँ", "आलू", "प्याज", "प्याज़", "टमाटर", "केला", "सेब"] },
    { id: "fleisch", name: "मांस / अंडे / पोल्ट्री", stamm: ["मांस", "चिकन", "अंडे", "मछली", "पोल्ट्री"] },
    { id: "medizin", name: "दवाइयाँ / फार्मेसी", stamm: ["दवा", "दवाई", "दवाइयाँ", "दवाइयां", "औषधि", "फार्मेसी", "इंसुलिन", "प्रिस्क्रिप्शन", "medicine", "insulin"] },
    { id: "kraftstoff", name: "ईंधन / पेट्रोल / डीज़ल", stamm: ["ईंधन", "पेट्रोल", "डीजल", "डीज़ल", "एलपीजी", "गैस", "मिट्टी का तेल", "लकड़ी", "fuel", "petrol", "diesel"] },
    { id: "sonstiges", name: "अन्य", stamm: [] }
  ];
  function normText(s) {
    return String(s || "").toLowerCase().normalize("NFC");
  }
  function gruppenVon(t) {
    var n = normText(t), woerter = n.split(/[^\u0900-\u097Fa-z0-9]+/).filter(Boolean), treffer = [];
    GRUPPEN.forEach(function (g) {
      if (g.id === "sonstiges") return;
      var hit = (g.stamm || []).some(function (s) {
        s = normText(s);
        return s.indexOf(" ") !== -1 ? n.indexOf(s) !== -1 : woerter.some(function (w) { return w.indexOf(s) === 0 || (s.length >= 3 && w.indexOf(s) >= 0); });
      }) || (g.wort || []).some(function (s) { return woerter.indexOf(normText(s)) !== -1; });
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
