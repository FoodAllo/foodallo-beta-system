/* FoodAllo Customer App، النسخة العربية. المنطق نفسه كما في الملف ذي الاسم نفسه في beta/customer-app/؛ النصوص الظاهرة للمستخدم بالعربية. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.FoodAlloUI = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var EINHEIT_LABEL = {
    L: "لتر",
    l: "لتر",
    kg: "كغ",
    IU: "وحدة دولية",
    IE: "وحدة دولية",
    rolle: "لفة",
    Rollen: "لفة"
  };

  var ALTERSGRUPPE = {
    adult: "البالغون",
    elderly: "كبار السن",
    child: "الأطفال",
    infant: "الرضّع"
  };

  var SHOP_TYP = {
    supermarket: "متجر كبير",
    grocery: "بقالة",
    convenience: "بقالة",
    pharmacy: "صيدلية",
    chemist: "متجر مستلزمات",
    kiosk: "كشك",
    butcher: "ملحمة",
    bakery: "مخبز",
    beverages: "متجر مشروبات",
    farm: "متجر مزرعة",
    wholesale: "متجر جملة"
  };

  var STATUS = {
    ausgestellt: "جاهزة للاستلام",
    teilweise_eingeloest: "تم الاستلام جزئياً",
    ausgeschoepft: "تم استلام الكل",
    storniert: "لم تعد سارية",
    abgelaufen: "انتهى الأسبوع",
    offen: "قيد المراجعة",
    bestaetigt: "مؤكدة",
    abgelehnt: "غير مؤكدة",
    verfallen: "منتهية الصلاحية"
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
    if (!p) return "حسابك";
    var v = String(p.vorname || "").trim();
    var n = String(p.nachname || "").trim();
    var full = (v + " " + n).trim();
    if (full) return full;
    if (p.anzeigename && String(p.anzeigename).trim()) return String(p.anzeigename).trim();

    return "حسابك";
  }

  function begruessung(p) {
    if (!p) return "مرحباً";
    var nach = String(p.nachname || "").trim();
    var anrede = String(p.anrede || "").trim();
    if (anrede && nach) return "مرحباً، " + anrede + " " + nach;
    var full = personAnzeigeName(p);
    if (full && full !== "حسابك") return "مرحباً، " + full;
    return "مرحباً";
  }

  var EINHEIT_EINZAHL = { لتر: "لتر", kilograms: "kilogram", rolls: "لفة", "وحدة دولية": "وحدة دولية" };

  function einheitLabel(einheit, n) {
    if (!einheit) return "";
    var l = EINHEIT_LABEL[einheit] || String(einheit);
    return Number(n) === 1 && EINHEIT_EINZAHL[l] ? EINHEIT_EINZAHL[l] : l;
  }

  function formatMenge(n, einheit) {
    if (n === null || n === undefined) return "قيد التحديد";
    var s = Number(n).toLocaleString("ar-u-nu-latn", { maximumFractionDigits: 2, minimumFractionDigits: 0 });
    var e = einheitLabel(einheit, n);
    return e ? s + "\u00a0" + e : s;
  }

  function formatDateEn(isoDate) {
    var m = String(isoDate || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return isoDate || "";
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("ar-u-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }

  function statusLabel(status) {
    return STATUS[status] || "مفتوحة";
  }

  function altersgruppeLabel(v) {
    return ALTERSGRUPPE[v] || "البالغون";
  }

  function shopTypLabel(typ) {
    return SHOP_TYP[typ] || "متجر";
  }

  function buergercode(obj) {
    if (!obj) return "";
    var c = obj.code_anzeige || (obj.papierkarte && obj.papierkarte.code_anzeige);
    c = c == null ? "" : String(c).trim();
    return c;
  }

  var MELDEBEHOERDE_ANSCHRIFT = "ساحة السوق 13–15، مدينة نموذجية 12345";

  function adresseText(s) {
    if (!s || !s.adresse) return "";
    var a = s.adresse;
    var line = [a.strasse, a.hausnummer].filter(Boolean).join(" ");
    var plz = a.plz == null ? "" : String(a.plz).trim();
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
    if (!periode) return "تنطبق هذه الكميات لمدة أسبوع واحد، من الاثنين إلى الأحد.";
    return "تنطبق هذه الكميات من " + formatDateEn(periode.start_iso_date) +
      " to " + formatDateEn(periode.ende_iso_date) + " (أسبوع واحد، من الاثنين إلى الأحد).";
  }

  function renderWarten(opts) {
    opts = opts || {};
    var html = '<section class="card info" aria-live="polite">';
    html += "<h2>بياناتك قيد المراجعة</h2>";
    if (opts.begruessung) {
      html += "<p>" + escapeHtml(opts.begruessung) + ".</p>";
    }
    if (opts.weg === "eid") {
      html += "<p>سجّلت الدخول عبر تشغيل تجريبي لبطاقة الهوية الإلكترونية. لم يتم الاتصال بأي خدمة حقيقية لبطاقة الهوية.</p>";
      html += "<p>لا يزال على مكتب التسجيل المدني في مدينة نموذجية تأكيد هويتك. التطبيق نفسه لا يؤكد هويتك. يرجى المراجعة مرة أخرى لاحقاً.</p>";
    } else if (opts.weg === "meldebehoerde") {
      html += "<p>تم حفظ تسجيلك. يرجى التوجه إلى مكتب التسجيل المدني في مدينة نموذجية، ساحة السوق 13–15، مدينة نموذجية 12345، للتحقق من هويتك. أحضر وثيقة هوية.</p>";
      html += "<p>يرجى مراجعة التطبيق مرة أخرى لاحقاً. بعد اكتمال التحقق ستظهر بطاقة الحصص الخاصة بك هنا.</p>";
    } else {
      html += "<p>تتحقق مكتب التسجيل المدني في مدينة نموذجية من هويتك.</p>";
      html += "<p>قد يستغرق ذلك بعض الوقت. يرجى المراجعة مرة أخرى لاحقاً.</p>";
      html += "<p>بعد اكتمال التحقق ستظهر بطاقة الحصص الخاصة بك هنا.</p>";
    }
    if (opts.haushaltHtml) html += opts.haushaltHtml;
    html += "</section>";
    return html;
  }

  function renderHaushaltMitglieder(namen) {
    var list = (namen || []).filter(Boolean);
    if (!list.length) return "";
    var html = '<section class="card haushalt-karten">';
    html += "<h2>أفراد أسرتك</h2>";
    html += "<p>ينتمي هؤلاء الأشخاص إلى أسرتك:</p>";
    html += '<ul class="haushalt-liste">';
    list.forEach(function (n) {
      html += "<li>" + escapeHtml(n) + "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function renderAbgelehnt() {
    return '<section class="card warn" aria-live="polite">' +
      "<h2>تعذّر تأكيد هويتك</h2>" +
      "<p>لا يمكنك استخدام بطاقة حصص في الوقت الحالي.</p>" +
      "<p>يرجى التواصل مع مكتب التسجيل المدني في مدينة نموذجية، ساحة السوق 13–15، مدينة نموذجية 12345. " +
      "أحضر وثيقة هوية.</p>" +
      "<p>إذا نجح التحقق لاحقاً، ستظهر بطاقة الحصص الخاصة بك هنا.</p>" +
      "</section>";
  }

  function renderKeinGutschein() {
    return '<section class="card info" aria-live="polite">' +
      "<h2>بطاقة الحصص الخاصة بك ليست هنا بعد</h2>" +
      "<p>تم تأكيد هويتك. ولا تزال بطاقة الحصص الخاصة بأسرتك قيد الإصدار.</p>" +
      "<p>في هذا العرض التجريبي تنطبق بطاقات الحصص الصادرة دائماً على الأسبوع الحالي، من الاثنين إلى الأحد.</p>" +
      "<p>يرجى المراجعة مرة أخرى لاحقاً. لا يلزمك فعل أي شيء آخر.</p>" +
      "</section>";
  }

  function renderRegistriert() {
    return "<p>تم حفظ تسجيلك. وتتحقق مكتب التسجيل المدني في مدينة نموذجية الآن من بياناتك. " +
      "يرجى المراجعة مرة أخرى لاحقاً لمعرفة ما إذا كانت بطاقة الحصص الخاصة بك جاهزة. تذكّر رمز \u2066PIN\u2069 الخاص بك.</p>";
  }

  function renderPapierhinweis(gutschein) {
    var html = '<section class="card info">';
    html += "<h2>أنت تستخدم بطاقة الحصص الغذائية</h2>";
    html += "<p>الكميات في بطاقة الحصص الغذائية هي نفسها الموجودة في التطبيق. " +
      "يمكنك الحصول على البطاقة لدى مكتب التسجيل المدني في مدينة نموذجية، ساحة السوق 13–15، مدينة نموذجية 12345.</p>";
    var code = buergercode(gutschein);
    if (code) {
      html += "<p>رقم بطاقتك هو: <strong>" + escapeHtml(code) + "</strong></p>";
    }
    html += "</section>";
    return html;
  }

  function renderPosition(pos, art, opts) {
    opts = opts || {};
    var waterOff = pos.artikel_id === "water" && !(pos.zugeteilt_max > 0);
    if (waterOff) return "";
    var name = (art && art.bezeichnung_en) || "صنف";
    var einheit = art && art.einheit;
    var html = '<li class="pos">';
    html += '<div class="pos-top">';
    html += "<h3>" + escapeHtml(name);
    if (pos.artikel_id === "water" && opts.stoerungAktiv) {
      html += ' <span class="typ">إضافي بسبب انقطاع الإمدادات</span>';
    }
    html += "</h3></div>";
    html += '<dl class="mengen">';
    html += "<div><dt>يمكنك استلام</dt><dd>" + escapeHtml(formatMenge(pos.zugeteilt_max, einheit)) + "</dd></div>";
    html += "<div><dt>تم استلامه</dt><dd>" + escapeHtml(formatMenge(pos.eingeloest, einheit)) + "</dd></div>";
    html += "<div><dt>المتاح بعد</dt><dd><strong>" + escapeHtml(formatMenge(pos.rest, einheit)) + "</strong></dd></div>";
    html += "</dl>";
    if (isFinite(Number(pos.zugeteilt_max)) && pos.zugeteilt_max > 0) {
      var pct = Math.min(100, Math.round((Number(pos.eingeloest || 0) / pos.zugeteilt_max) * 100));
      html += '<div class="bar" role="progressbar" aria-label="تم استلامه: ' + pct +
        ' بالمئة" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct +
        '"><span style="width:' + pct + '%"></span></div>';
    }
    html += "</li>";
    return html;
  }

  function gutscheinTitel(gutschein, v12) {
    var anlass = (gutschein && gutschein.anlass) || "regulaer";
    if (v12 && anlass === "stoerung") return "بطاقة حصص مياه الشرب إضافية بسبب انقطاع الإمدادات";
    return "بطاقة الحصص الغذائية لأسرتك";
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
      html += "<p>رقم بطاقة الحصص الخاصة بك: <strong>" + escapeHtml(code) + "</strong></p>";
    }
    var status = ctx.verfallen ? "verfallen" : (gutschein.status || "");
    html += '<p>الحالة: <span class="pill status-' + escapeHtml(status) + '">' +
      escapeHtml(statusLabel(status)) + "</span></p>";
    if (ctx.personenZahl) {
      html += "<p>تنطبق الكميات على أسرتك كلها (" +
        escapeHtml(String(ctx.personenZahl)) + " أشخاص). ويمكن لكل شخص مؤكد في الأسرة الاستلام.</p>";
    } else {
      html += "<p>تنطبق الكميات على أسرتك كلها. ويمكن لكل شخص مؤكد في الأسرة الاستلام.</p>";
    }
    html += "<p>تنطبق الكميات لكل شخص ولكل أسبوع، مثلاً لفة واحدة من ورق المرحاض لكل شخص. " +
      "لا تتوفر مياه الشرب إلا عند انقطاع إمدادات المياه: لتران لكل شخص في اليوم (14 لتراً لكل شخص في الأسبوع)، في بطاقة حصص مياه الشرب إضافية.</p>";
    html += "</header>";

    if (ctx.v12 && gutschein.anlass === "stoerung") {
      if (ctx.verfallen) {
        html += '<p class="stoerung">انتهت صلاحية بطاقة حصص مياه الشرب هذه لأن انقطاع الإمدادات قد انتهى.</p>';
      } else {
        html += '<p class="stoerung">تنطبق بطاقة حصص مياه الشرب هذه إضافةً إلى ذلك لأن إمدادات مياه الشرب مقيدة حالياً.</p>';
        if (ctx.gueltigBis) {
          html += "<p>سارية حتى " + escapeHtml(formatDateEn(ctx.gueltigBis)) + ".</p>";
        } else {
          html += "<p>سارية حتى انتهاء انقطاع الإمدادات.</p>";
        }
      }
    } else if (ctx.stoerungAktiv && !ctx.v12) {
      html += '<p class="stoerung">بسبب انقطاع في إمدادات مياه الشرب، يمكنك استلام مياه الشرب إضافية.</p>';
    }

    html += '<ul class="positionen">';
    (gutschein.positionen || []).forEach(function (pos) {
      var art = (ctx.artikelById && ctx.artikelById(pos.artikel_id)) || { bezeichnung_en: "صنف" };
      html += renderPosition(pos, art, { stoerungAktiv: ctx.stoerungAktiv });
    });
    html += "</ul></section>";
    return html;
  }

  function renderInsulin(opts) {
    opts = opts || {};
    var html = '<section class="card">';
    html += "<h2>الإنسولين والوصفة الطبية</h2>";
    if (opts.hatGueltigesRezept) {
      html += "<p>لديك وصفة طبية سارية. لا يمكنك الحصول على الإنسولين إلا في صيدلية في مدينة نموذجية أو قرية نموذجية. " +
        "لا يجوز إلا لك صرف الوصفة الطبية، وليس لأشخاص آخرين في أسرتك.</p>";
      if (opts.menge != null) {
        html += "<p>الكمية: " + escapeHtml(formatMenge(opts.menge, "IU")) + "</p>";
      }
      if (opts.gueltigVon || opts.gueltigBis) {
        html += "<p>الوصفة الطبية سارية من " + escapeHtml(formatDateEn(opts.gueltigVon)) +
          " to " + escapeHtml(formatDateEn(opts.gueltigBis)) + ".</p>";
      }
    } else {
      html += "<p>لا يمكنك الحصول على الإنسولين إلا بوصفة طبية وفي الصيدلية فقط. " +
        "لا توجد حالياً وصفة طبية سارية مسجلة لك.</p>";
    }
    html += "</section>";
    return html;
  }

  function renderStellen(opts) {
    opts = opts || {};
    var html = '<section class="card stellen">';
    html += "<h2>أين يمكنك الاستلام</h2>";
    html += "<p>يمكنك الحصول على الأغذية وورق المرحاض في نقاط التوزيع هذه في مدينة نموذجية وقرية نموذجية:</p>";
    html += "<ul class='stellen-list'>";
    (opts.einzelhandel || []).forEach(function (s) {
      html += "<li><strong>" + escapeHtml(s.name) + "</strong>";
      if (s.typLabel) html += " <span class='typ'>" + escapeHtml(s.typLabel) + "</span>";
      if (s.adresse) html += "<br>" + escapeHtml(s.adresse);
      html += "</li>";
    });
    html += "</ul>";
    html += "<h3>الصيدليات</h3>";
    html += "<p>لا يمكنك الحصول على الإنسولين إلا في الصيدلية وبوصفة طبية فقط:</p>";
    html += "<ul class='stellen-list'>";
    (opts.apotheken || []).forEach(function (s) {
      html += "<li class='" + (opts.rezeptHervorheben ? "hl" : "") + "'><strong>" +
        escapeHtml(s.name) + "</strong> <span class='typ'>صيدلية</span>";
      if (s.adresse) html += "<br>" + escapeHtml(s.adresse);
      html += "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function renderHilfe() {
    return '<section class="card help">' +
      "<h2>المساعدة والأسئلة الشائعة</h2>" +
      "<h3>كيف أسجّل الدخول؟</h3>" +
      "<p>أدخل رقم التسجيل ورمز \u2066PIN\u2069 الخاص بك. تحصل على رقم التسجيل من مكتب التسجيل المدني. " +
      "إذا لم يكن لديك حساب بعد، فاختر «التسجيل لأول مرة» في شاشة تسجيل الدخول.</p>" +
      "<h3>لماذا لا أرى بطاقة حصص؟</h3>" +
      "<p>أولاً تتحقق مكتب التسجيل المدني في مدينة نموذجية من هويتك. " +
      "قد يستغرق ذلك بعض الوقت. بعد ذلك تُصدر بطاقة الحصص الخاصة بأسرتك. يرجى المراجعة مرة أخرى لاحقاً.</p>" +
      "<p>في هذا العرض التجريبي تنطبق بطاقات الحصص الصادرة دائماً على الأسبوع الحالي، من الاثنين إلى الأحد.</p>" +
      "<h3>لم يتم تأكيد هويتي. ماذا يمكنني أن أفعل؟</h3>" +
      "<p>توجّه إلى مكتب التسجيل المدني في مدينة نموذجية، ساحة السوق 13–15، مدينة نموذجية 12345. أحضر وثيقة هوية.</p>" +
      "<h3>أين أستلم الأغذية؟</h3>" +
      "<p>في نقاط التوزيع المدرجة في التطبيق تحت «أين يمكنك الاستلام». " +
      "اعرض هناك بطاقة الحصص في التطبيق (رقم بطاقة الحصص الخاصة بك) أو بطاقة الحصص الغذائية الخاصة بك. تسجّل نقطة التوزيع عملية الاستلام، وليس هذا التطبيق.</p>" +
      "<h3>كيف أحصل على الإنسولين؟</h3>" +
      "<p>لا يتوفر الإنسولين إلا في الصيدلية وبوصفة طبية فقط. ولا يجوز صرفه إلا للشخص الذي صدرت الوصفة الطبية باسمه.</p>" +
      "<h3>كيف تُحسب الكميات؟</h3>" +
      "<p>تنطبق الكميات على الأسرة كلها ولمدة أسبوع واحد، من الاثنين إلى الأحد. " +
      "ورق المرحاض مثلاً: لفة واحدة لكل شخص في الأسبوع. " +
      "لا تتوفر مياه الشرب إلا عند انقطاع إمدادات المياه، في بطاقة حصص مياه الشرب إضافية: لتران لكل شخص في اليوم، أي 14 لتراً لكل شخص في الأسبوع.</p>" +
      "<h3>لماذا توجد مياه الشرب في بطاقة الحصص؟</h3>" +
      "<p>لا تتوفر مياه الشرب إلا عند انقطاع إمدادات المياه، في بطاقة حصص مياه الشرب إضافية. " +
      "الكمية لتران لكل شخص في اليوم، أي 14 لتراً لكل شخص في الأسبوع. " +
      "إذا لم تكن هناك مياه الشرب في بطاقة الحصص، فلا شيء إضافي مخطط له حالياً.</p>" +
      "<h3>ليس لدي التطبيق، بل بطاقة الحصص الغذائية فقط.</h3>" +
      "<p>الكميات هي نفسها الموجودة في التطبيق. يمكنك الحصول على بطاقة الحصص الغذائية لدى مكتب التسجيل المدني في مدينة نموذجية، ساحة السوق 13–15، مدينة نموذجية 12345.</p>" +
      "<h3>التطبيق غير متصل بالإنترنت.</h3>" +
      "<p>تبقى آخر بيانات محفوظة لديك ظاهرة. ولا يزال بإمكانك الاستلام من نقطة التوزيع. " +
      "تظهر عمليات التحقق الجديدة وبطاقات الحصص الجديدة فور عودة الاتصال.</p>" +
      "<h3>كيف أسجّل الدخول ببطاقة الهوية الإلكترونية؟</h3>" +
      "<p>إذا كانت بطاقة هويتك مزودة بوظيفة الهوية الإلكترونية، يمكنك استخدام المسار التجريبي في التطبيق. " +
      "هذا تشغيل تجريبي محلي. لا يتم الاتصال بأي خدمة حقيقية لبطاقة الهوية. ويجب على مكتب التسجيل المدني تأكيد هويتك بعد ذلك.</p>" +
      "<h3>بطاقة هويتي غير مزودة بالوظيفة الإلكترونية.</h3>" +
      "<p>سجّل عندئذ عبر مكتب التسجيل المدني. وتوجّه إلى مكتب التسجيل المدني في مدينة نموذجية، ساحة السوق 13–15، مدينة نموذجية 12345، ومعك وثيقة هوية.</p>" +
      "<h3>أستخدم بطاقة الحصص الغذائية ولا أستخدم تطبيقاً.</h3>" +
      "<p>عندئذ هذا التطبيق غير مخصص لك. يمكنك الحصول على بطاقة الحصص الغذائية لدى مكتب التسجيل المدني في مدينة نموذجية، ساحة السوق 13–15، مدينة نموذجية 12345.</p>" +
      "</section>";
  }

  function offlineText() {
    return "أنت غير متصل بالإنترنت حالياً. تبقى آخر بيانات محفوظة لديك ظاهرة. ولا يزال بإمكانك الاستلام من نقطة التوزيع.";
  }

  function loginFehlerUnbekannt() {
    return "فشل تسجيل الدخول. يرجى التحقق من رقم التسجيل ورمز \u2066PIN\u2069 الخاص بك.";
  }

  function loginFehlerGeheimzahl() {
    return "رمز \u2066PIN\u2069 غير صحيح. يرجى التحقق مما أدخلته.";
  }

  function loginFehlerWohnort() {
    return "ينطبق هذا التطبيق حالياً على المقيمين في مدينة نموذجية فقط.";
  }

  function datenFehler() {
    return "تعذّر تحميل البيانات. يرجى فتح التطبيق عبر الخادم المحلي. توجد الملاحظات في الدليل.";
  }

  function datenHinweisStellen() {
    return "تعذّر تحميل قائمة نقاط التوزيع كاملة. يتم استخدام نسخة محفوظة.";
  }

  function datenHinweisLog() {
    return "تعذّر تحميل الحالة الحالية كاملة. تُعرض آخر بيانات محفوظة.";
  }

  function eidStandinHinweis() {
    return "هذا تشغيل تجريبي محلي. لا يتم الاتصال بأي خدمة حقيقية لبطاقة الهوية. وتبقى بياناتك على هذا الجهاز.";
  }

  function eidErfolgHinweis() {
    return "نجح التشغيل التجريبي. ولا يزال على مكتب التسجيل المدني تأكيد هويتك. التطبيق نفسه لا يؤكد هويتك.";
  }

  function keinOnlineAusweisHinweis() {
    return "بطاقة هويتك غير مزودة بوظيفة الهوية الإلكترونية. يرجى التسجيل عبر مكتب التسجيل المدني. وتوجّه إلى مكتب التسجيل المدني في مدينة نموذجية، ساحة السوق 13–15، مدينة نموذجية 12345، ومعك وثيقة هوية.";
  }

  function analogKeinAppKonto() {
    return "أنت تستخدم بطاقة الحصص الغذائية. هذا التطبيق غير مخصص لك. يمكنك الحصول على البطاقة لدى مكتب التسجيل المدني في مدينة نموذجية، ساحة السوق 13–15، مدينة نموذجية 12345.";
  }

  function registerUnbekannt() {
    return "لم يتم العثور على أحد بهذه البيانات. يرجى التحقق من اسم العائلة ورقم بطاقة الهوية أو التواصل مع مكتب التسجيل المدني في مدينة نموذجية.";
  }

  function wartendOhneAmtlicheId() {
    return "تم حفظ تسجيلك. لا يوجد بعد معرّف رسمي في سجل السكان. لذلك لا يمكن للتطبيق بعد تخصيص بطاقة حصص.";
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
