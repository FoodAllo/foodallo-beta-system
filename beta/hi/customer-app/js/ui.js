/* FoodAllo Customer App, English variant. Same logic as the file of the same name in beta/customer-app/; user-facing text in British English. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.FoodAlloUI = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var EINHEIT_LABEL = {
    L: "litres",
    l: "litres",
    kg: "kilograms",
    IU: "अंतर्राष्ट्रीय इकाइयाँ",
    IE: "अंतर्राष्ट्रीय इकाइयाँ",
    rolle: "rolls",
    Rollen: "rolls"
  };

  var ALTERSGRUPPE = {
    adult: "वयस्क",
    elderly: "वरिष्ठ नागरिक",
    child: "बच्चे",
    infant: "शिशु"
  };

  var SHOP_TYP = {
    supermarket: "सुपरमार्केट",
    grocery: "किराना दुकान",
    convenience: "किराना दुकान",
    pharmacy: "फार्मेसी",
    chemist: "दैनिक उपयोग दुकान",
    kiosk: "कियोस्क",
    butcher: "खाद्य भंडार",
    bakery: "बेकरी",
    beverages: "पेय भंडार",
    farm: "किसान हाट",
    wholesale: "थोक भंडार"
  };

  var STATUS = {
    ausgestellt: "प्राप्त करने हेतु उपलब्ध",
    teilweise_eingeloest: "आंशिक रूप से प्राप्त",
    ausgeschoepft: "पूर्णतः प्राप्त",
    storniert: "अब मान्य नहीं",
    abgelaufen: "सप्ताह समाप्त हो गया है",
    offen: "समीक्षाधीन",
    bestaetigt: "सत्यापित",
    abgelehnt: "असत्यापित",
    verfallen: "समाप्त"
  };

  var INTERNE_ID = /\bFA-(?:P|HH|V|E|R|S|PK|PER|SD|RX|X|AUTH)-[A-Z0-9-]+\b/i;
  var EREIGNIS_NAMEN = /\b(?:IDENTITY_VERIFIED|PERSON_REGISTERED|PERSON_VERIFIED|VOUCHER_ISSUED|REDEMPTION_POSTED|SUPPLY_DISRUPTION(?:_DECLARED|_ENDED)?|STOCK_ADJUSTED|ALLOCATION_RUN_COMPLETED|PAPER_CARD_(?:RENDERED|PRINTED|CREATED)|PERIOD_CLOSED|PRESCRIPTION_CHECKED)\b/;
  var FACHFELDER = /\b(?:person_id|gutschein_id|haushalt_id|periode_id|stoerung_id|rezept_id|papierkarte_id|ausstellungsort|zugeteilt_max|basiskontingent|schema_version|ereignis_id|ags_wohnsitz)\b/;
  var KUERZEL_IE = /(?:^|[^A-Za-z])IU(?:[^A-Za-z]|$)/;
  var DEMO_MARKEN = /\b(?:DEMO\s*—|Demo-PIN|Demo-Anmeldung|synthetisch(?:e|er|es)? Person|PIN\s*=\s*laufende Nummer)\b/;

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function personAnzeigeName(p) {
    if (!p) return "आपका खाता";
    var v = String(p.vorname || "").trim();
    var n = String(p.nachname || "").trim();
    var full = (v + " " + n).trim();
    if (full) return full;
    if (p.anzeigename && String(p.anzeigename).trim()) return String(p.anzeigename).trim();

    return "आपका खाता";
  }

  function begruessung(p) {
    if (!p) return "नमस्ते";
    var nach = String(p.nachname || "").trim();
    var anrede = String(p.anrede || "").trim();
    if (anrede && nach) return "Hello, " + anrede + " " + nach;
    var full = personAnzeigeName(p);
    if (full && full !== "आपका खाता") return "Hello, " + full;
    return "नमस्ते";
  }

  var EINHEIT_EINZAHL = { litres: "litre", kilograms: "kilogram", rolls: "roll", "अंतर्राष्ट्रीय इकाइयाँ": "अंतर्राष्ट्रीय इकाई" };

  function einheitLabel(einheit, n) {
    if (!einheit) return "";
    var l = EINHEIT_LABEL[einheit] || String(einheit);
    return Number(n) === 1 && EINHEIT_EINZAHL[l] ? EINHEIT_EINZAHL[l] : l;
  }

  function formatMenge(n, einheit) {
    if (n === null || n === undefined) return "pending";
    var s = Number(n).toLocaleString("hi-IN", { maximumFractionDigits: 2, minimumFractionDigits: 0 });
    var e = einheitLabel(einheit, n);
    return e ? s + "\u00a0" + e : s;
  }

  function formatDateEn(isoDate) {
    var m = String(isoDate || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return isoDate || "";
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("hi-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }

  function statusLabel(status) {
    return STATUS[status] || "खोलें";
  }

  function altersgruppeLabel(v) {
    return ALTERSGRUPPE[v] || "वयस्क";
  }

  function shopTypLabel(typ) {
    return SHOP_TYP[typ] || "दुकान";
  }

  function buergercode(obj) {
    if (!obj) return "";
    var c = obj.code_anzeige || (obj.papierkarte && obj.papierkarte.code_anzeige);
    c = c == null ? "" : String(c).trim();
    return c;
  }

  var MELDEBEHOERDE_ANSCHRIFT = "13–15 Market Square, नमूना नगर 123456";

  function adresseText(s) {
    if (!s || !s.adresse) return "";
    var a = s.adresse;
    var line = [a.hausnummer, a.strasse].filter(Boolean).join(" ");
    var plz = a.plz == null ? "" : String(a.plz).trim();
    if (!plz || plz === "123456") plz = "123456";
    var ort = [a.ort, plz].filter(Boolean).join(" ");
    if (a.ortsteil && a.ortsteil !== a.ort) ort += " (" + a.ortsteil + ")";
    return [line, ort].filter(Boolean).join(", ");
  }

  function interneTreffer(html) {
    var text = String(html || "");
    var hits = [];
    var m;
    var reId = new RegExp(INTERNE_ID.source, "gi");
    while ((m = reId.exec(text))) hits.push(m[0]);
    var reEv = new RegExp(EREIGNIS_NAMEN.source, "g");
    while ((m = reEv.exec(text))) hits.push(m[0]);
    var reF = new RegExp(FACHFELDER.source, "g");
    while ((m = reF.exec(text))) hits.push(m[0]);
    if (KUERZEL_IE.test(text)) hits.push("IU");
    var reD = new RegExp(DEMO_MARKEN.source, "g");
    while ((m = reD.exec(text))) hits.push(m[0]);
    return hits;
  }

  function istBuergertext(html, erlaubteCodes) {
    var text = String(html || "");
    var allow = (erlaubteCodes || []).filter(Boolean);
    allow.forEach(function (c) {
      text = text.split(String(c)).join("");
    });
    return interneTreffer(text).length === 0;
  }

  function periodeSatz(periode) {
    if (!periode) return "ये मात्राएँ एक सप्ताह (सोमवार से रविवार) के लिए मान्य हैं।";
    return "ये मात्राएँ इस तिथि से मान्य हैं: " + formatDateEn(periode.start_iso_date) +
      " to " + formatDateEn(periode.ende_iso_date) + " (एक सप्ताह, सोमवार से रविवार)।";
  }

  function renderWarten(opts) {
    opts = opts || {};
    var html = '<section class="card info" aria-live="polite">';
    html += "<h2>आपके विवरण की जांच की जा रही है</h2>";
    if (opts.begruessung) {
      html += "<p>" + escapeHtml(opts.begruessung) + ".</p>";
    }
    var kommune = String(opts.kommune || "").trim() || "नगर पालिका नमूना नगर";
    html += "<p>Your registration has been saved and is now being checked against the population register by your responsible council (" + escapeHtml(kommune) + ").</p>";
    html += '<div class="reg-erklaerung"><h3>How to sign in later</h3>';
    html += "<p>After your details have been checked, you will receive your food ration card and security code separately – depending on your choice, in two separate letters to your registered address or in person at your council on presentation of photo ID (with Digital ID / eID, activation takes place directly online).</p>";
    html += "<p>You can then sign in to the app with your email address, the PIN from your council and the security code. You can also use a printed food card directly without a smartphone.</p></div>";
    if (opts.haushaltHtml) html += opts.haushaltHtml;
    html += "</section>";
    return html;
  }

  function renderHaushaltMitglieder(namen) {
    var list = (namen || []).filter(Boolean);
    if (!list.length) return "";
    var html = '<section class="card haushalt-karten">';
    html += "<h2>आपके परिवार के सदस्य</h2>";
    html += "<p>आपके परिवार में निम्नलिखित सदस्य शामिल हैं:</p>";
    html += '<ul class="haushalt-liste">';
    list.forEach(function (n) {
      html += "<li>" + escapeHtml(n) + "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function renderAbgelehnt() {
    return '<section class="card warn" aria-live="polite">' +
      "<h2>आपकी पहचान सत्यापित नहीं हो सकी</h2>" +
      "<p>आप फिलहाल राशन कार्ड का उपयोग नहीं कर सकते।</p>" +
      "<p>Please contact the नमूना नगर registration office, 13–15 Market Square, नमूना नगर 123456. " +
      "अपना पहचान पत्र साथ लाएँ।</p>" +
      "<p>बाद में सत्यापन सफल होने पर आपका राशन कार्ड यहाँ दिखाई देगा।</p>" +
      "</section>";
  }

  function renderKeinGutschein() {
    return '<section class="card info" aria-live="polite">' +
      "<h2>आपका राशन कार्ड अभी जारी नहीं हुआ है</h2>" +
      "<p>आपकी पहचान सत्यापित हो गई है। आपके परिवार का राशन कार्ड जारी किया जा रहा है।</p>" +
      "<p>इस प्रदर्शन में जारी राशन कार्ड हमेशा चालू सप्ताह (सोमवार से रविवार) के लिए मान्य होते हैं।</p>" +
      "<p>कृपया बाद में पुनः जांचें। आपको और कुछ करने की आवश्यकता नहीं है।</p>" +
      "</section>";
  }

  function renderRegistriert() {
    return "<p>आपका पंजीकरण सहेजा गया है। नमूना नगर कार्यालय अब आपके विवरण की जांच कर रहा है। " +
      "कृपया बाद में जांचें कि आपका राशन कार्ड जारी हुआ या नहीं। अपना पिन याद रखें।</p>";
  }

  function renderPapierhinweis(gutschein) {
    var html = '<section class="card info">';
    html += "<h2>आप कागज़ी खाद्य राशन कार्ड उपयोग करते हैं</h2>";
    html += "<p>कागज़ी खाद्य राशन कार्ड पर मात्राएँ ऐप के समान ही होती हैं। " +
      "You can get the card at the नमूना नगर registration office, 13–15 Market Square, नमूना नगर 123456.</p>";
    var code = buergercode(gutschein);
    if (code) {
      html += "<p>आपकी कार्ड संख्या है: <strong>" + escapeHtml(code) + "</strong></p>";
    }
    html += "</section>";
    return html;
  }

  function renderPosition(pos, art, opts) {
    opts = opts || {};
    var waterOff = pos.artikel_id === "water" && !(pos.zugeteilt_max > 0);
    if (waterOff) return "";
    var name = (art && art.bezeichnung_en) || "वस्तु";
    var einheit = art && art.einheit;
    var html = '<li class="pos">';
    html += '<div class="pos-top">';
    html += "<h3>" + escapeHtml(name);
    if (pos.artikel_id === "water" && opts.stoerungAktiv) {
      html += ' <span class="typ">आपूर्ति व्यवधान के कारण अतिरिक्त</span>';
    }
    html += "</h3></div>";
    html += '<dl class="mengen">';
    html += "<div><dt>अनुमत मात्रा</dt><dd>" + escapeHtml(formatMenge(pos.zugeteilt_max, einheit)) + "</dd></div>";
    html += "<div><dt>पहले ही लिया गया</dt><dd>" + escapeHtml(formatMenge(pos.eingeloest, einheit)) + "</dd></div>";
    html += "<div><dt>शेष</dt><dd><strong>" + escapeHtml(formatMenge(pos.rest, einheit)) + "</strong></dd></div>";
    html += "</dl>";
    if (isFinite(Number(pos.zugeteilt_max)) && pos.zugeteilt_max > 0) {
      var pct = Math.min(100, Math.round((Number(pos.eingeloest || 0) / pos.zugeteilt_max) * 100));
      html += '<div class="bar" role="progressbar" aria-label="पहले ही लिया गया: ' + pct +
        ' प्रतिशत" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct +
        '"><span style="width:' + pct + '%"></span></div>';
    }
    html += "</li>";
    return html;
  }

  function gutscheinTitel(gutschein, v12) {
    var anlass = (gutschein && gutschein.anlass) || "regulaer";
    if (v12 && anlass === "stoerung") return "आपूर्ति व्यवधान के कारण अतिरिक्त पेयजल राशन कार्ड";
    return "आपके परिवार के लिए खाद्य राशन कार्ड";
  }

  function renderEinGutschein(gutschein, ctx) {
    ctx = ctx || {};
    var periode = ctx.periode;
    var html = '<section class="card voucher">';
    html += '<header class="voucher-head">';
    html += "<h2>" + escapeHtml(gutscheinTitel(gutschein, ctx.v12)) + "</h2>";
    html += '<p class="periode">' + escapeHtml(periodeSatz(periode)) + "</p>";
    var code = buergercode(gutschein);
    if (code) {
      html += "<p>आपकी राशन कार्ड संख्या: <strong>" + escapeHtml(code) + "</strong></p>";
    }
    var status = ctx.verfallen ? "verfallen" : (gutschein.status || "");
    html += '<p>स्थिति: <span class="pill status-' + escapeHtml(status) + '">' +
      escapeHtml(statusLabel(status)) + "</span></p>";
    if (ctx.personenZahl) {
      html += "<p>ये मात्राएँ आपके पूरे परिवार (" +
        escapeHtml(String(ctx.personenZahl)) + " सदस्य) के लिए हैं। परिवार का कोई भी सत्यापित सदस्य सामान ले सकता है।</p>";
    } else {
      html += "<p>ये मात्राएँ आपके पूरे परिवार के लिए हैं। परिवार का कोई भी सत्यापित सदस्य सामान ले सकता है।</p>";
    }
    html += "<p>मात्राएँ प्रति व्यक्ति प्रति सप्ताह निर्धारित हैं, जैसे प्रति व्यक्ति एक रोल टॉयलेट पेपर। " +
      "पेयजल केवल आपूर्ति व्यवधान के दौरान अतिरिक्त पेयजल राशन कार्ड पर उपलब्ध है: प्रति व्यक्ति प्रति दिन 2 लीटर (प्रति सप्ताह 14 लीटर)।</p>";
    html += "</header>";

    if (ctx.v12 && gutschein.anlass === "stoerung") {
      if (ctx.verfallen) {
        html += '<p class="stoerung">आपूर्ति व्यवधान समाप्त होने के कारण यह पेयजल राशन कार्ड समाप्त हो गया है।</p>';
      } else {
        html += '<p class="stoerung">पेयजल आपूर्ति सीमित होने के कारण यह अतिरिक्त पेयजल राशन कार्ड वर्तमान में मान्य है।</p>';
        if (ctx.gueltigBis) {
          html += "<p>मान्य अवधि: " + escapeHtml(formatDateEn(ctx.gueltigBis)) + ".</p>";
        } else {
          html += "<p>आपूर्ति व्यवधान समाप्त होने तक मान्य।</p>";
        }
      }
    } else if (ctx.stoerungAktiv && !ctx.v12) {
      html += '<p class="stoerung">पेयजल आपूर्ति में व्यवधान के कारण आप अतिरिक्त पेयजल प्राप्त कर सकते हैं।</p>';
    }

    html += '<ul class="positionen">';
    (gutschein.positionen || []).forEach(function (pos) {
      var art = (ctx.artikelById && ctx.artikelById(pos.artikel_id)) || { bezeichnung_en: "वस्तु" };
      html += renderPosition(pos, art, { stoerungAktiv: ctx.stoerungAktiv });
    });
    html += "</ul></section>";
    return html;
  }

  function renderInsulin(opts) {
    opts = opts || {};
    var html = '<section class="card">';
    html += "<h2>इंसुलिन और प्रिस्क्रिप्शन</h2>";
    if (opts.hatGueltigesRezept) {
      html += "<p>आपके पास वैध प्रिस्क्रिप्शन है। आप इंसुलिन केवल नमूना नगर या आदर्श ग्राम की किसी फार्मेसी से प्राप्त कर सकते हैं। " +
        "केवल आप ही इस प्रिस्क्रिप्शन पर दवा ले सकते हैं, परिवार का अन्य कोई सदस्य नहीं।</p>";
      if (opts.menge != null) {
        html += "<p>मात्रा: " + escapeHtml(formatMenge(opts.menge, "IU")) + "</p>";
      }
      if (opts.gueltigVon || opts.gueltigBis) {
        html += "<p>प्रिस्क्रिप्शन मान्य है: " + escapeHtml(formatDateEn(opts.gueltigVon)) +
          " to " + escapeHtml(formatDateEn(opts.gueltigBis)) + ".</p>";
      }
    } else {
      html += "<p>इंसुलिन केवल प्रिस्क्रिप्शन के साथ और केवल फार्मेसी से ही मिलता है। " +
        "वर्तमान में आपके नाम पर कोई वैध प्रिस्क्रिप्शन दर्ज नहीं है।</p>";
    }
    html += "</section>";
    return html;
  }

  function renderStellen(opts) {
    opts = opts || {};
    var html = '<section class="card stellen">';
    html += "<h2>सामान कहाँ से प्राप्त करें</h2>";
    html += "<p>आप नमूना नगर और आदर्श ग्राम की इन दुकानों से खाद्यान्न और टॉयलेट पेपर ले सकते हैं:</p>";
    html += "<ul class='stellen-list'>";
    (opts.einzelhandel || []).forEach(function (s) {
      html += "<li><strong>" + escapeHtml(s.name) + "</strong>";
      if (s.typLabel) html += " <span class='typ'>" + escapeHtml(s.typLabel) + "</span>";
      if (s.adresse) html += "<br>" + escapeHtml(s.adresse);
      html += "</li>";
    });
    html += "</ul>";
    html += "<h3>Pharmacies</h3>";
    html += "<p>आप इंसुलिन केवल फार्मेसी से और प्रिस्क्रिप्शन के साथ ले सकते हैं:</p>";
    html += "<ul class='stellen-list'>";
    (opts.apotheken || []).forEach(function (s) {
      html += "<li class='" + (opts.rezeptHervorheben ? "hl" : "") + "'><strong>" +
        escapeHtml(s.name) + "</strong> <span class='typ'>फार्मेसी</span>";
      if (s.adresse) html += "<br>" + escapeHtml(s.adresse);
      html += "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function renderHilfe() {
    return '<section class="card help">' +
      "<h2>सहायता और सामान्य प्रश्न</h2>" +
      "<h3>मैं लॉग इन कैसे करूँ?</h3>" +
      "<p>अपनी लॉगिन संख्या और पिन दर्ज करें। लॉगिन संख्या आपको स्थानीय पंजीकरण कार्यालय से मिलती है। " +
      "यदि आपका खाता अभी नहीं बना है, तो लॉगिन स्क्रीन पर “पहली बार पंजीकरण करें” चुनें।</p>" +
      "<h3>मुझे राशन कार्ड क्यों नहीं दिख रहा है?</h3>" +
      "<p>सबसे पहले नमूना नगर कार्यालय आपकी पहचान सत्यापित करता है। " +
      "इसमें थोड़ा समय लग सकता है। इसके बाद आपके परिवार का राशन कार्ड जारी होता है। कृपया बाद में पुनः देखें।</p>" +
      "<p>इस प्रदर्शन में जारी राशन कार्ड हमेशा चालू सप्ताह (सोमवार से रविवार) के लिए मान्य होते हैं।</p>" +
      "<h3>मेरी पहचान सत्यापित नहीं हुई। मैं क्या करूँ?</h3>" +
      "<p>Go to the नमूना नगर registration office, 13–15 Market Square, नमूना नगर 123456. Bring an identity document.</p>" +
      "<h3>मैं खाद्यान्न कहाँ से प्राप्त करूँ?</h3>" +
      "<p>ऐप में “सामान कहाँ से प्राप्त करें” के अंतर्गत सूचीबद्ध दुकानों से। " +
      "वहाँ ऐप में अपना राशन कार्ड (कार्ड संख्या) या कागज़ी खाद्य राशन कार्ड दिखाएँ। वितरण दुकान में दर्ज होता है, इस ऐप में नहीं।</p>" +
      "<h3>मुझे इंसुलिन कैसे मिलेगा?</h3>" +
      "<p>इंसुलिन केवल फार्मेसी से और वैध प्रिस्क्रिप्शन पर ही मिलता है। केवल वही व्यक्ति इसे ले सकता है जिसके नाम प्रिस्क्रिप्शन है।</p>" +
      "<h3>मात्राओं की गणना कैसे होती है?</h3>" +
      "<p>मात्राएँ पूरे परिवार और एक सप्ताह (सोमवार से रविवार) के लिए निर्धारित होती हैं। " +
      "उदाहरण के लिए टॉयलेट पेपर: प्रति व्यक्ति प्रति सप्ताह एक रोल। " +
      "पेयजल केवल आपूर्ति व्यवधान के दौरान अतिरिक्त पेयजल राशन कार्ड पर मिलता है: प्रति व्यक्ति प्रति दिन 2 लीटर (प्रति सप्ताह 14 लीटर)।</p>" +
      "<h3>राशन कार्ड पर पेयजल क्यों है?</h3>" +
      "<p>पेयजल केवल आपूर्ति व्यवधान के दौरान अतिरिक्त पेयजल राशन कार्ड पर उपलब्ध होता है। " +
      "मात्रा प्रति व्यक्ति प्रति दिन 2 लीटर (प्रति सप्ताह 14 लीटर) है। " +
      "यदि कार्ड पर पेयजल नहीं है, तो वर्तमान में कोई अतिरिक्त आवंटन निर्धारित नहीं है।</p>" +
      "<h3>मेरे पास ऐप नहीं है, केवल कागज़ी खाद्य राशन कार्ड है।</h3>" +
      "<p>The quantities are the same as in the app. You can get the food ration card at the नमूना नगर registration office, 13–15 Market Square, नमूना नगर 123456.</p>" +
      "<h3>ऐप ऑनलाइन नहीं हो रहा है।</h3>" +
      "<p>आपके अंतिम सहेजे गए विवरण दिखाई देते रहते हैं। आप फिर भी दुकान से सामान ले सकते हैं। " +
      "कनेक्शन लौटने पर नए सत्यापन और नए राशन कार्ड दिखाई देंगे।</p>" +
      "<h3>ऑनलाइन पहचान पत्र से लॉग इन कैसे करें?</h3>" +
      "<p>यदि आपके पहचान पत्र में ऑनलाइन सुविधा है, तो आप ऐप में अभ्यास मार्ग का उपयोग कर सकते हैं। " +
      "यह एक स्थानीय अभ्यास है। कोई वास्तविक पहचान सेवा उपयोग नहीं होती। स्थानीय कार्यालय को बाद में पहचान सत्यापित करनी होती है।</p>" +
      "<h3>मेरे पहचान पत्र में ऑनलाइन सुविधा नहीं है।</h3>" +
      "<p>Then register via the registration office. Go to the नमूना नगर registration office, 13–15 Market Square, नमूना नगर 123456, with an identity document.</p>" +
      "<h3>मैं केवल कागज़ी खाद्य राशन कार्ड उपयोग करता हूँ, ऐप नहीं।</h3>" +
      "<p>Then this app is not intended for you. You can get the food ration card at the नमूना नगर registration office, 13–15 Market Square, नमूना नगर 123456.</p>" +
      "</section>";
  }

  function offlineText() {
    return "आप वर्तमान में ऑफ़लाइन हैं। आपके अंतिम सहेजे गए विवरण दिखाई देते रहते हैं। आप दुकान से सामान ले सकते हैं।";
  }

  function loginFehlerUnbekannt() {
    return "लॉग इन विफल रहा। कृपया अपनी लॉगिन संख्या और पिन जांचें।";
  }

  function loginFehlerGeheimzahl() {
    return "पिन गलत है। कृपया अपनी प्रविष्टि जांचें।";
  }

  function loginFehlerWohnort() {
    return "यह ऐप वर्तमान में केवल नमूना नगर के निवासियों के लिए है।";
  }

  function datenFehler() {
    return "डेटा लोड नहीं हो सका। कृपया स्थानीय सर्वर से ऐप खोलें।";
  }

  function datenHinweisStellen() {
    return "दुकानों की सूची पूरी लोड नहीं हो सकी। सहेजी गई प्रति उपयोग की जा रही है।";
  }

  function datenHinweisLog() {
    return "वर्तमान स्थिति पूरी लोड नहीं हो सकी। अंतिम सहेजे गए विवरण दिखाए जा रहे हैं।";
  }

  function eidStandinHinweis() {
    return "यह एक स्थानीय अभ्यास है। कोई वास्तविक पहचान सेवा उपयोग नहीं होती। आपका डेटा इसी डिवाइस पर रहता है।";
  }

  function eidErfolgHinweis() {
    return "अभ्यास सफल रहा। स्थानीय कार्यालय द्वारा पहचान सत्यापन अभी शेष है। ऐप स्वयं पहचान सत्यापित नहीं करता।";
  }

  function keinOnlineAusweisHinweis() {
    return "Your ID card has no online ID function. Please register via the registration office. Go to the नमूना नगर registration office, 13–15 Market Square, नमूना नगर 123456, with an identity document.";
  }

  function analogKeinAppKonto() {
    return "You use a food ration card. This app is not intended for you. You can get the card at the नमूना नगर registration office, 13–15 Market Square, नमूना नगर 123456.";
  }

  function registerUnbekannt() {
    return "इस विवरण के लिए कोई रिकॉर्ड नहीं मिला। कृपया उपनाम और पहचान पत्र संख्या जांचें या नमूना नगर कार्यालय से संपर्क करें।";
  }

  function wartendOhneAmtlicheId() {
    return "आपका पंजीकरण सहेजा गया है। आधिकारिक पहचान अभी जनसंख्या रजिस्टर में दर्ज नहीं है, इसलिए अभी राशन कार्ड जारी नहीं किया जा सकता।";
  }

  return {
    EINHEIT_LABEL: EINHEIT_LABEL,
    INTERNE_ID: INTERNE_ID,
    escapeHtml: escapeHtml,
    personAnzeigeName: personAnzeigeName,
    einheitLabel: einheitLabel,
    formatMenge: formatMenge,
    formatDateEn: formatDateEn,
    statusLabel: statusLabel,
    altersgruppeLabel: altersgruppeLabel,
    shopTypLabel: shopTypLabel,
    buergercode: buergercode,
    adresseText: adresseText,
    MELDEBEHOERDE_ANSCHRIFT: MELDEBEHOERDE_ANSCHRIFT,
    interneTreffer: interneTreffer,
    istBuergertext: istBuergertext,
    periodeSatz: periodeSatz,
    gutscheinTitel: gutscheinTitel,
    renderWarten: renderWarten,
    renderHaushaltMitglieder: renderHaushaltMitglieder,
    renderAbgelehnt: renderAbgelehnt,
    renderKeinGutschein: renderKeinGutschein,
    renderRegistriert: renderRegistriert,
    renderPapierhinweis: renderPapierhinweis,
    renderPosition: renderPosition,
    renderEinGutschein: renderEinGutschein,
    renderInsulin: renderInsulin,
    renderStellen: renderStellen,
    renderHilfe: renderHilfe,
    offlineText: offlineText,
    loginFehlerUnbekannt: loginFehlerUnbekannt,
    loginFehlerGeheimzahl: loginFehlerGeheimzahl,
    loginFehlerWohnort: loginFehlerWohnort,
    datenFehler: datenFehler,
    datenHinweisStellen: datenHinweisStellen,
    datenHinweisLog: datenHinweisLog,
    begruessung: begruessung,
    eidStandinHinweis: eidStandinHinweis,
    eidErfolgHinweis: eidErfolgHinweis,
    keinOnlineAusweisHinweis: keinOnlineAusweisHinweis,
    analogKeinAppKonto: analogKeinAppKonto,
    registerUnbekannt: registerUnbekannt,
    wartendOhneAmtlicheId: wartendOhneAmtlicheId
  };
});
