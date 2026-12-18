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
    L: "літрів",
    l: "літрів",
    kg: "кілограмів",
    IU: "міжнародних одиниць",
    IE: "міжнародних одиниць",
    rolle: "рулонів",
    Rollen: "рулонів"
  };

  var ALTERSGRUPPE = {
    adult: "Дорослі",
    elderly: "Особи похилого віку",
    child: "Діти",
    infant: "Малюки"
  };

  var SHOP_TYP = {
    supermarket: "Супермаркет",
    grocery: "Продуктова крамниця",
    convenience: "Продуктова крамниця",
    pharmacy: "Аптека",
    chemist: "Господарча крамниця",
    kiosk: "Кіоск",
    butcher: "М’ясна крамниця",
    bakery: "Пекарня",
    beverages: "Крамниця напоїв",
    farm: "Фермерська крамниця",
    wholesale: "Гуртова база"
  };

  var STATUS = {
    ausgestellt: "Доступно до отримання",
    teilweise_eingeloest: "Частково отримано",
    ausgeschoepft: "Усе отримано",
    storniert: "Більше не дійсна",
    abgelaufen: "Тиждень завершився",
    offen: "На перевірці",
    bestaetigt: "Підтверджено",
    abgelehnt: "Не підтверджено",
    verfallen: "Термін дії завершився"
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
    if (!p) return "Ваш обліковий запис";
    var v = String(p.vorname || "").trim();
    var n = String(p.nachname || "").trim();
    var full = (v + " " + n).trim();
    if (full) return full;
    if (p.anzeigename && String(p.anzeigename).trim()) return String(p.anzeigename).trim();

    return "Ваш обліковий запис";
  }

  function begruessung(p) {
    if (!p) return "Добрий день";
    var nach = String(p.nachname || "").trim();
    var anrede = String(p.anrede || "").trim();
    if (anrede && nach) return "Добрий день, " + anrede + " " + nach;
    var full = personAnzeigeName(p);
    if (full && full !== "Ваш обліковий запис") return "Добрий день, " + full;
    return "Добрий день";
  }

  var EINHEIT_EINZAHL = { літрів: "літр", кілограмів: "кілограм", рулонів: "рулон", "міжнародних одиниць": "міжнародна одиниця" };

  function einheitLabel(einheit, n) {
    if (!einheit) return "";
    var l = EINHEIT_LABEL[einheit] || String(einheit);
    return Number(n) === 1 && EINHEIT_EINZAHL[l] ? EINHEIT_EINZAHL[l] : l;
  }

  function formatMenge(n, einheit) {
    if (n === null || n === undefined) return "очікує";
    var s = Number(n).toLocaleString("uk-UA", { maximumFractionDigits: 2, minimumFractionDigits: 0 });
    var e = einheitLabel(einheit, n);
    return e ? s + "\u00a0" + e : s;
  }

  function formatDateEn(isoDate) {
    var m = String(isoDate || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return isoDate || "";
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("uk-UA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }

  function statusLabel(status) {
    return STATUS[status] || "Відкрито";
  }

  function altersgruppeLabel(v) {
    return ALTERSGRUPPE[v] || "Дорослі";
  }

  function shopTypLabel(typ) {
    return SHOP_TYP[typ] || "Магазин";
  }

  function buergercode(obj) {
    if (!obj) return "";
    var c = obj.code_anzeige || (obj.papierkarte && obj.papierkarte.code_anzeige);
    c = c == null ? "" : String(c).trim();
    return c;
  }

  var MELDEBEHOERDE_ANSCHRIFT = "пл. Ринкова, 13–15, 12345 Зразкове";

  function adresseText(s) {
    if (!s || !s.adresse) return "";
    var a = s.adresse;
    var line = [a.hausnummer, a.strasse].filter(Boolean).join(" ");
    var plz = a.plz == null ? "" : String(a.plz).trim();
    var ort = [plz, a.ort].filter(Boolean).join(" ");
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
    if (!periode) return "Ці норми діють протягом одного тижня, з понеділка по неділю.";
    return "Ці норми діють з " + formatDateEn(periode.start_iso_date) +
      " – " + formatDateEn(periode.ende_iso_date) + " (один тиждень, з понеділка по неділю).";
  }

  function renderWarten(opts) {
    opts = opts || {};
    var html = '<section class="card info" aria-live="polite">';
    html += "<h2>Ваші дані перевіряються</h2>";
    if (opts.begruessung) {
      html += "<p>" + escapeHtml(opts.begruessung) + ".</p>";
    }
    if (opts.weg === "eid") {
      html += "<p>Ви увійшли через навчальний режим онлайн-ідентифікації. Жоден реальний сервіс ідентифікації не викликався.</p>";
      html += "<p>Служба обліку мешканців м. Зразкове ще має підтвердити вашу особу. Сам застосунок не підтверджує особу. Перевірте пізніше.</p>";
    } else if (opts.weg === "meldebehoerde") {
      html += "<p>Вашу реєстрацію збережено. Зверніться до служби обліку мешканців м. Зразкове (пл. Ринкова, 13–15, 12345 Зразкове) для підтвердження особи. Візьміть із собою посвідчення особи.</p>";
      html += "<p>Перевірте застосунок пізніше. Щойно перевірку буде завершено, тут з’явиться ваша продовольча картка.</p>";
    } else {
      html += "<p>Служба обліку мешканців м. Зразкове перевіряє вашу особу.</p>";
      html += "<p>Це може зайняти деякий час. Перевірте пізніше.</p>";
      html += "<p>Щойно перевірку буде завершено, тут з’явиться ваша продовольча картка.</p>";
    }
    if (opts.haushaltHtml) html += opts.haushaltHtml;
    html += "</section>";
    return html;
  }

  function renderHaushaltMitglieder(namen) {
    var list = (namen || []).filter(Boolean);
    if (!list.length) return "";
    var html = '<section class="card haushalt-karten">';
    html += "<h2>Особи у вашому домогосподарстві</h2>";
    html += "<p>До вашого домогосподарства належать такі особи:</p>";
    html += '<ul class="haushalt-liste">';
    list.forEach(function (n) {
      html += "<li>" + escapeHtml(n) + "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function renderAbgelehnt() {
    return '<section class="card warn" aria-live="polite">' +
      "<h2>Вашу особу не вдалося підтвердити</h2>" +
      "<p>Наразі ви не можете користуватися продовольчою карткою.</p>" +
      "<p>Зверніться до служби обліку мешканців м. Зразкове, пл. Ринкова, 13–15, 12345 Зразкове. " +
      "Візьміть із собою посвідчення особи.</p>" +
      "<p>Якщо перевірка згодом пройде успішно, ваша продовольча картка з’явиться тут.</p>" +
      "</section>";
  }

  function renderKeinGutschein() {
    return '<section class="card info" aria-live="polite">' +
      "<h2>Вашої продовольчої картки ще немає</h2>" +
      "<p>Вашу особу підтверджено. Продовольча картка для вашого домогосподарства ще оформлюється.</p>" +
      "<p>У цій демонстрації видані продовольчі картки завжди діють на поточний тиждень, з понеділка по неділю.</p>" +
      "<p>Перевірте пізніше. Вам більше нічого не потрібно робити.</p>" +
      "</section>";
  }

  function renderRegistriert() {
    return "<p>Вашу реєстрацію збережено. Служба обліку мешканців м. Зразкове зараз перевіряє ваші дані. " +
      "Перевірте пізніше, чи сформовано вашу продовольчу картку. Запам’ятайте свій PIN-код.</p>";
  }

  function renderPapierhinweis(gutschein) {
    var html = '<section class="card info">';
    html += "<h2>Ви користуєтеся паперовою продовольчою карткою</h2>";
    html += "<p>Норми на паперовій продовольчій картці такі самі, як у застосунку. " +
      "Отримати картку можна в службі обліку мешканців м. Зразкове, пл. Ринкова, 13–15, 12345 Зразкове.</p>";
    var code = buergercode(gutschein);
    if (code) {
      html += "<p>Номер вашої картки: <strong>" + escapeHtml(code) + "</strong></p>";
    }
    html += "</section>";
    return html;
  }

  function renderPosition(pos, art, opts) {
    opts = opts || {};
    var waterOff = pos.artikel_id === "water" && !(pos.zugeteilt_max > 0);
    if (waterOff) return "";
    var name = (art && art.bezeichnung_en) || "Товар";
    var einheit = art && art.einheit;
    var html = '<li class="pos">';
    html += '<div class="pos-top">';
    html += "<h3>" + escapeHtml(name);
    if (pos.artikel_id === "water" && opts.stoerungAktiv) {
      html += ' <span class="typ">Додатково через перебій із постачанням</span>';
    }
    html += "</h3></div>";
    html += '<dl class="mengen">';
    html += "<div><dt>Дозволено отримати</dt><dd>" + escapeHtml(formatMenge(pos.zugeteilt_max, einheit)) + "</dd></div>";
    html += "<div><dt>Уже отримано</dt><dd>" + escapeHtml(formatMenge(pos.eingeloest, einheit)) + "</dd></div>";
    html += "<div><dt>Залишок</dt><dd><strong>" + escapeHtml(formatMenge(pos.rest, einheit)) + "</strong></dd></div>";
    html += "</dl>";
    if (isFinite(Number(pos.zugeteilt_max)) && pos.zugeteilt_max > 0) {
      var pct = Math.min(100, Math.round((Number(pos.eingeloest || 0) / pos.zugeteilt_max) * 100));
      html += '<div class="bar" role="progressbar" aria-label="Уже отримано: ' + pct +
        ' відсотків" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct +
        '"><span style="width:' + pct + '%"></span></div>';
    }
    html += "</li>";
    return html;
  }

  function gutscheinTitel(gutschein, v12) {
    var anlass = (gutschein && gutschein.anlass) || "regulaer";
    if (v12 && anlass === "stoerung") return "Додаткова картка на питну воду через перебій із постачанням";
    return "Продовольча картка вашого домогосподарства";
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
      html += "<p>Номер вашої продовольчої картки: <strong>" + escapeHtml(code) + "</strong></p>";
    }
    var status = ctx.verfallen ? "verfallen" : (gutschein.status || "");
    html += '<p>Статус: <span class="pill status-' + escapeHtml(status) + '">' +
      escapeHtml(statusLabel(status)) + "</span></p>";
    if (ctx.personenZahl) {
      html += "<p>Норми діють на все ваше домогосподарство (" +
        escapeHtml(String(ctx.personenZahl)) + " осіб). Отримувати продукти може кожен підтверджений член домогосподарства.</p>";
    } else {
      html += "<p>Норми діють на все ваше домогосподарство. Отримувати продукти може кожен підтверджений член домогосподарства.</p>";
    }
    html += "<p>Норми діють на особу на тиждень, наприклад один рулон туалетного паперу на особу. " +
      "Питна вода надається лише під час перебою з водопостачанням: 2 літри на особу на день (14 літрів на особу на тиждень) за додатковою карткою на питну воду.</p>";
    html += "</header>";

    if (ctx.v12 && gutschein.anlass === "stoerung") {
      if (ctx.verfallen) {
        html += '<p class="stoerung">Термін дії цієї картки на питну воду завершився, оскільки перебій із водопостачанням усунуто.</p>';
      } else {
        html += '<p class="stoerung">Ця картка на питну воду діє додатково, оскільки наразі обмежено постачання питної води.</p>';
        if (ctx.gueltigBis) {
          html += "<p>Дійсна до " + escapeHtml(formatDateEn(ctx.gueltigBis)) + ".</p>";
        } else {
          html += "<p>Дійсна до завершення перебою з водопостачанням.</p>";
        }
      }
    } else if (ctx.stoerungAktiv && !ctx.v12) {
      html += '<p class="stoerung">Через перебій із постачанням питної води ви можете додатково отримати питну воду.</p>';
    }

    html += '<ul class="positionen">';
    (gutschein.positionen || []).forEach(function (pos) {
      var art = (ctx.artikelById && ctx.artikelById(pos.artikel_id)) || { bezeichnung_en: "Товар" };
      html += renderPosition(pos, art, { stoerungAktiv: ctx.stoerungAktiv });
    });
    html += "</ul></section>";
    return html;
  }

  function renderInsulin(opts) {
    opts = opts || {};
    var html = '<section class="card">';
    html += "<h2>Інсулін і рецепт</h2>";
    if (opts.hatGueltigesRezept) {
      html += "<p>У вас є дійсний рецепт. Інсулін можна отримати лише в аптеці в м. Зразкове або Зразківка. " +
        "Отримати інсулін за рецептом можете лише ви особисто, а не інші члени домогосподарства.</p>";
      if (opts.menge != null) {
        html += "<p>Кількість: " + escapeHtml(formatMenge(opts.menge, "IU")) + "</p>";
      }
      if (opts.gueltigVon || opts.gueltigBis) {
        html += "<p>Рецепт дійсний з " + escapeHtml(formatDateEn(opts.gueltigVon)) +
          " – " + escapeHtml(formatDateEn(opts.gueltigBis)) + ".</p>";
      }
    } else {
      html += "<p>Інсулін видається лише за рецептом і лише в аптеці. " +
        "Наразі для вас немає чинного рецепта в системі.</p>";
    }
    html += "</section>";
    return html;
  }

  function renderStellen(opts) {
    opts = opts || {};
    var html = '<section class="card stellen">';
    html += "<h2>Де можна отримати продукти</h2>";
    html += "<p>Продукти харчування та туалетний папір можна отримати в цих магазинах у м. Зразкове та Зразківка:</p>";
    html += "<ul class='stellen-list'>";
    (opts.einzelhandel || []).forEach(function (s) {
      html += "<li><strong>" + escapeHtml(s.name) + "</strong>";
      if (s.typLabel) html += " <span class='typ'>" + escapeHtml(s.typLabel) + "</span>";
      if (s.adresse) html += "<br>" + escapeHtml(s.adresse);
      html += "</li>";
    });
    html += "</ul>";
    html += "<h3>Pharmacies</h3>";
    html += "<p>Інсулін можна отримати лише в аптеці та лише за рецептом:</p>";
    html += "<ul class='stellen-list'>";
    (opts.apotheken || []).forEach(function (s) {
      html += "<li class='" + (opts.rezeptHervorheben ? "hl" : "") + "'><strong>" +
        escapeHtml(s.name) + "</strong> <span class='typ'>Аптека</span>";
      if (s.adresse) html += "<br>" + escapeHtml(s.adresse);
      html += "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function renderHilfe() {
    return '<section class="card help">' +
      "<h2>Довідка та поширені запитання</h2>" +
      "<h3>Як увійти?</h3>" +
      "<p>Введіть номер входу та PIN-код. Номер входу ви отримуєте в службі обліку мешканців. " +
      "Якщо у вас ще немає облікового запису, оберіть «Зареєструватися вперше» на екрані входу.</p>" +
      "<h3>Чому я не бачу продовольчу картку?</h3>" +
      "<p>Спершу служба обліку мешканців м. Зразкове перевіряє вашу особу. " +
      "Це може зайняти деякий час. Після цього оформлюється продовольча картка для вашого домогосподарства. Перевірте пізніше.</p>" +
      "<p>У цій демонстрації видані продовольчі картки завжди діють на поточний тиждень, з понеділка по неділю.</p>" +
      "<h3>Мою особу не підтвердили. Що робити?</h3>" +
      "<p>Зверніться до служби обліку мешканців м. Зразкове, пл. Ринкова, 13–15, 12345 Зразкове. Візьміть із собою посвідчення особи.</p>" +
      "<h3>Де отримувати продукти?</h3>" +
      "<p>У магазинах, зазначених у застосунку в розділі «Де можна отримати продукти». " +
      "Покажіть там продовольчу картку в застосунку (номер картки) або паперову картку. Видачу фіксує магазин, а не цей застосунок.</p>" +
      "<h3>Як отримати інсулін?</h3>" +
      "<p>Інсулін видається лише в аптеці та лише за рецептом. Отримати його може лише особа, на ім’я якої виписано рецепт.</p>" +
      "<h3>Як розраховуються норми?</h3>" +
      "<p>Норми діють на все домогосподарство протягом одного тижня, з понеділка по неділю. " +
      "Наприклад, туалетний папір: один рулон на особу на тиждень. " +
      "Питна вода надається лише під час перебою з водопостачанням за додатковою карткою на питну воду: 2 літри на особу на день, тобто 14 літрів на особу на тиждень.</p>" +
      "<h3>Чому на картці є питна вода?</h3>" +
      "<p>Питна вода надається лише під час перебою з водопостачанням за додатковою карткою на питну воду. " +
      "Норма становить 2 літри на особу на день, тобто 14 літрів на особу на тиждень. " +
      "Якщо питної води на картці немає, додаткової видачі наразі не передбачено.</p>" +
      "<h3>У мене немає застосунку, лише паперова продовольча картка.</h3>" +
      "<p>Норми такі самі, як у застосунку. Отримати паперову продовольчу картку можна в службі обліку мешканців м. Зразкове, пл. Ринкова, 13–15, 12345 Зразкове.</p>" +
      "<h3>Застосунок не підключається до мережі.</h3>" +
      "<p>Ваші останні збережені дані залишаються видимими. Ви й надалі можете отримувати продукти в магазині. " +
      "Нові перевірки та нові картки з’являться, щойно з’єднання відновиться.</p>" +
      "<h3>Як увійти через онлайн-ідентифікацію?</h3>" +
      "<p>Якщо ваше посвідчення особи має функцію онлайн-ідентифікації, ви можете скористатися навчальним режимом у застосунку. " +
      "Це локальний навчальний режим. Жоден реальний сервіс ідентифікації не викликається. Після цього служба обліку мешканців усе одно має підтвердити вашу особу.</p>" +
      "<h3>Моє посвідчення особи не має онлайн-функції.</h3>" +
      "<p>Тоді зареєструйтеся через службу обліку мешканців. Зверніться до служби обліку мешканців м. Зразкове, пл. Ринкова, 13–15, 12345 Зразкове, із посвідченням особи.</p>" +
      "<h3>Я користуюся паперовою продовольчою карткою без застосунку.</h3>" +
      "<p>Тоді цей застосунок не призначений для вас. Отримати паперову продовольчу картку можна в службі обліку мешканців м. Зразкове, пл. Ринкова, 13–15, 12345 Зразкове.</p>" +
      "</section>";
  }

  function offlineText() {
    return "Ви зараз офлайн. Останні збережені дані залишаються видимими. Ви й надалі можете отримувати продукти в магазині.";
  }

  function loginFehlerUnbekannt() {
    return "Не вдалося увійти. Перевірте номер входу та PIN-код.";
  }

  function loginFehlerGeheimzahl() {
    return "Неправильний PIN-код. Перевірте введені дані.";
  }

  function loginFehlerWohnort() {
    return "Цей застосунок наразі діє лише для мешканців м. Зразкове.";
  }

  function datenFehler() {
    return "Не вдалося завантажити дані. Відкрийте застосунок через локальний сервер. Вказівки наведено в інструкції.";
  }

  function datenHinweisStellen() {
    return "Список магазинів не вдалося завантажити повністю. Використовується збережена копія.";
  }

  function datenHinweisLog() {
    return "Поточний стан не вдалося завантажити повністю. Показано останні збережені дані.";
  }

  function eidStandinHinweis() {
    return "Це локальний навчальний режим. Жоден реальний сервіс ідентифікації не викликається. Ваші дані залишаються на цьому пристрої.";
  }

  function eidErfolgHinweis() {
    return "Навчальну перевірку пройдено успішно. Служба обліку мешканців усе одно має підтвердити вашу особу. Сам застосунок не підтверджує особу.";
  }

  function keinOnlineAusweisHinweis() {
    return "Ваше посвідчення особи не має функції онлайн-ідентифікації. Зареєструйтеся через службу обліку мешканців. Зверніться до служби обліку мешканців м. Зразкове, пл. Ринкова, 13–15, 12345 Зразкове, із посвідченням особи.";
  }

  function analogKeinAppKonto() {
    return "Ви користуєтеся паперовою продовольчою карткою. Цей застосунок не призначений для вас. Отримати картку можна в службі обліку мешканців м. Зразкове, пл. Ринкова, 13–15, 12345 Зразкове.";
  }

  function registerUnbekannt() {
    return "За цими даними нікого не знайдено. Перевірте прізвище та номер посвідчення особи або зверніться до служби обліку мешканців м. Зразкове.";
  }

  function wartendOhneAmtlicheId() {
    return "Вашу реєстрацію збережено. Офіційного ідентифікатора ще немає в реєстрі мешканців. Тому застосунок поки що не може призначити продовольчу картку.";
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
