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
    IU: "international units",
    IE: "international units",
    rolle: "rolls",
    Rollen: "rolls"
  };

  var ALTERSGRUPPE = {
    adult: "Adults",
    elderly: "Older people",
    child: "Children",
    infant: "Infants"
  };

  var SHOP_TYP = {
    supermarket: "Supermarket",
    grocery: "Grocery shop",
    convenience: "Grocery shop",
    pharmacy: "Pharmacy",
    chemist: "Drugstore",
    kiosk: "Kiosk",
    butcher: "Butcher",
    bakery: "Bakery",
    beverages: "Beverage shop",
    farm: "Farm shop",
    wholesale: "Wholesale"
  };

  var STATUS = {
    ausgestellt: "Ready to collect",
    teilweise_eingeloest: "Partly collected",
    ausgeschoepft: "All collected",
    storniert: "No longer valid",
    abgelaufen: "The week is over",
    offen: "Under review",
    bestaetigt: "Confirmed",
    abgelehnt: "Not confirmed",
    verfallen: "Expired"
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
    if (!p) return "Your account";
    var v = String(p.vorname || "").trim();
    var n = String(p.nachname || "").trim();
    var full = (v + " " + n).trim();
    if (full) return full;
    if (p.anzeigename && String(p.anzeigename).trim()) return String(p.anzeigename).trim();

    return "Your account";
  }

  function begruessung(p) {
    if (!p) return "Hello";
    var nach = String(p.nachname || "").trim();
    var anrede = String(p.anrede || "").trim();
    if (anrede && nach) return "Hello, " + anrede + " " + nach;
    var full = personAnzeigeName(p);
    if (full && full !== "Your account") return "Hello, " + full;
    return "Hello";
  }

  var EINHEIT_EINZAHL = { litres: "litre", kilograms: "kilogram", rolls: "roll", "international units": "international unit" };

  function einheitLabel(einheit, n) {
    if (!einheit) return "";
    var l = EINHEIT_LABEL[einheit] || String(einheit);
    return Number(n) === 1 && EINHEIT_EINZAHL[l] ? EINHEIT_EINZAHL[l] : l;
  }

  function formatMenge(n, einheit) {
    if (n === null || n === undefined) return "pending";
    var s = Number(n).toLocaleString("en-GB", { maximumFractionDigits: 2, minimumFractionDigits: 0 });
    var e = einheitLabel(einheit, n);
    return e ? s + "\u00a0" + e : s;
  }

  function formatDateEn(isoDate) {
    var m = String(isoDate || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return isoDate || "";
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }

  function statusLabel(status) {
    return STATUS[status] || "Open";
  }

  function altersgruppeLabel(v) {
    return ALTERSGRUPPE[v] || "Adults";
  }

  function shopTypLabel(typ) {
    return SHOP_TYP[typ] || "Shop";
  }

  function buergercode(obj) {
    if (!obj) return "";
    var c = obj.code_anzeige || (obj.papierkarte && obj.papierkarte.code_anzeige);
    c = c == null ? "" : String(c).trim();
    return c;
  }

  var MELDEBEHOERDE_ANSCHRIFT = "13–15 Market Square, Sampletown 12345";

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
    if (!periode) return "These quantities apply for one week, Monday to Sunday.";
    return "These quantities apply from " + formatDateEn(periode.start_iso_date) +
      " to " + formatDateEn(periode.ende_iso_date) + " (one week, Monday to Sunday).";
  }

  function renderWarten(opts) {
    opts = opts || {};
    var html = '<section class="card info" aria-live="polite">';
    html += "<h2>Your details are being checked</h2>";
    if (opts.begruessung) {
      html += "<p>" + escapeHtml(opts.begruessung) + ".</p>";
    }
    if (opts.weg === "eid") {
      html += "<p>You signed in using an online ID card practice run. No real ID card service was called.</p>";
      html += "<p>The Sampletown registration office still has to confirm your identity. The app itself does not confirm your identity. Please check again later.</p>";
    } else if (opts.weg === "meldebehoerde") {
      html += "<p>Your registration has been saved. Please go to the Sampletown registration office, 13–15 Market Square, Sampletown 12345, to have your identity checked. Bring an identity document.</p>";
      html += "<p>Please check the app again later. Once the check is complete, your ration card will appear here.</p>";
    } else {
      html += "<p>The Sampletown registration office is checking your identity.</p>";
      html += "<p>This may take a while. Please check again later.</p>";
      html += "<p>Once the check is complete, your ration card will appear here.</p>";
    }
    if (opts.haushaltHtml) html += opts.haushaltHtml;
    html += "</section>";
    return html;
  }

  function renderHaushaltMitglieder(namen) {
    var list = (namen || []).filter(Boolean);
    if (!list.length) return "";
    var html = '<section class="card haushalt-karten">';
    html += "<h2>People in your household</h2>";
    html += "<p>These people belong to your household:</p>";
    html += '<ul class="haushalt-liste">';
    list.forEach(function (n) {
      html += "<li>" + escapeHtml(n) + "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function renderAbgelehnt() {
    return '<section class="card warn" aria-live="polite">' +
      "<h2>Your identity could not be confirmed</h2>" +
      "<p>You cannot use a ration card at the moment.</p>" +
      "<p>Please contact the Sampletown registration office, 13–15 Market Square, Sampletown 12345. " +
      "Bring an identity document.</p>" +
      "<p>If the check succeeds later, your ration card will appear here.</p>" +
      "</section>";
  }

  function renderKeinGutschein() {
    return '<section class="card info" aria-live="polite">' +
      "<h2>Your ration card is not here yet</h2>" +
      "<p>Your identity has been confirmed. The ration card for your household is still being issued.</p>" +
      "<p>In this demonstration, issued ration cards always apply to the current week, Monday to Sunday.</p>" +
      "<p>Please check again later. You do not need to do anything else.</p>" +
      "</section>";
  }

  function renderRegistriert() {
    return "<p>Your registration has been saved. The Sampletown registration office is now checking your details. " +
      "Please check again later to see whether your ration card is ready. Remember your PIN.</p>";
  }

  function renderPapierhinweis(gutschein) {
    var html = '<section class="card info">';
    html += "<h2>You use a food ration card</h2>";
    html += "<p>The quantities on the food ration card are the same as in the app. " +
      "You can get the card at the Sampletown registration office, 13–15 Market Square, Sampletown 12345.</p>";
    var code = buergercode(gutschein);
    if (code) {
      html += "<p>Your card number is: <strong>" + escapeHtml(code) + "</strong></p>";
    }
    html += "</section>";
    return html;
  }

  function renderPosition(pos, art, opts) {
    opts = opts || {};
    var waterOff = pos.artikel_id === "water" && !(pos.zugeteilt_max > 0);
    if (waterOff) return "";
    var name = (art && art.bezeichnung_en) || "Item";
    var einheit = art && art.einheit;
    var html = '<li class="pos">';
    html += '<div class="pos-top">';
    html += "<h3>" + escapeHtml(name);
    if (pos.artikel_id === "water" && opts.stoerungAktiv) {
      html += ' <span class="typ">Additional because of a supply disruption</span>';
    }
    html += "</h3></div>";
    html += '<dl class="mengen">';
    html += "<div><dt>You may collect</dt><dd>" + escapeHtml(formatMenge(pos.zugeteilt_max, einheit)) + "</dd></div>";
    html += "<div><dt>Already collected</dt><dd>" + escapeHtml(formatMenge(pos.eingeloest, einheit)) + "</dd></div>";
    html += "<div><dt>Remaining</dt><dd><strong>" + escapeHtml(formatMenge(pos.rest, einheit)) + "</strong></dd></div>";
    html += "</dl>";
    if (isFinite(Number(pos.zugeteilt_max)) && pos.zugeteilt_max > 0) {
      var pct = Math.min(100, Math.round((Number(pos.eingeloest || 0) / pos.zugeteilt_max) * 100));
      html += '<div class="bar" role="progressbar" aria-label="Already collected: ' + pct +
        ' per cent" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct +
        '"><span style="width:' + pct + '%"></span></div>';
    }
    html += "</li>";
    return html;
  }

  function gutscheinTitel(gutschein, v12) {
    var anlass = (gutschein && gutschein.anlass) || "regulaer";
    if (v12 && anlass === "stoerung") return "Additional drinking water ration card because of a supply disruption";
    return "Food ration card for your household";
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
      html += "<p>Your ration card number: <strong>" + escapeHtml(code) + "</strong></p>";
    }
    var status = ctx.verfallen ? "verfallen" : (gutschein.status || "");
    html += '<p>Status: <span class="pill status-' + escapeHtml(status) + '">' +
      escapeHtml(statusLabel(status)) + "</span></p>";
    if (ctx.personenZahl) {
      html += "<p>The quantities apply to your whole household (" +
        escapeHtml(String(ctx.personenZahl)) + " people). Every confirmed person in the household may collect.</p>";
    } else {
      html += "<p>The quantities apply to your whole household. Every confirmed person in the household may collect.</p>";
    }
    html += "<p>The quantities apply per person and week, for example one roll of toilet paper per person. " +
      "Drinking water is only available during a supply disruption: 2 litres per person per day (14 litres per person per week), on an additional drinking water ration card.</p>";
    html += "</header>";

    if (ctx.v12 && gutschein.anlass === "stoerung") {
      if (ctx.verfallen) {
        html += '<p class="stoerung">This drinking water ration card has expired because the supply disruption has ended.</p>';
      } else {
        html += '<p class="stoerung">This drinking water ration card applies in addition because the drinking water supply is currently restricted.</p>';
        if (ctx.gueltigBis) {
          html += "<p>Valid until " + escapeHtml(formatDateEn(ctx.gueltigBis)) + ".</p>";
        } else {
          html += "<p>Valid until the end of the supply disruption.</p>";
        }
      }
    } else if (ctx.stoerungAktiv && !ctx.v12) {
      html += '<p class="stoerung">Because of a disruption to the drinking water supply, you can collect additional drinking water.</p>';
    }

    html += '<ul class="positionen">';
    (gutschein.positionen || []).forEach(function (pos) {
      var art = (ctx.artikelById && ctx.artikelById(pos.artikel_id)) || { bezeichnung_en: "Item" };
      html += renderPosition(pos, art, { stoerungAktiv: ctx.stoerungAktiv });
    });
    html += "</ul></section>";
    return html;
  }

  function renderInsulin(opts) {
    opts = opts || {};
    var html = '<section class="card">';
    html += "<h2>Insulin and prescription</h2>";
    if (opts.hatGueltigesRezept) {
      html += "<p>You have a valid prescription. You can only get insulin at a pharmacy in Sampletown or Sampleville. " +
        "Only you may redeem the prescription, not other people in your household.</p>";
      if (opts.menge != null) {
        html += "<p>Quantity: " + escapeHtml(formatMenge(opts.menge, "IU")) + "</p>";
      }
      if (opts.gueltigVon || opts.gueltigBis) {
        html += "<p>The prescription is valid from " + escapeHtml(formatDateEn(opts.gueltigVon)) +
          " to " + escapeHtml(formatDateEn(opts.gueltigBis)) + ".</p>";
      }
    } else {
      html += "<p>You can only get insulin with a prescription and only at a pharmacy. " +
        "There is currently no valid prescription on file for you.</p>";
    }
    html += "</section>";
    return html;
  }

  function renderStellen(opts) {
    opts = opts || {};
    var html = '<section class="card stellen">';
    html += "<h2>Where you can collect</h2>";
    html += "<p>You can get food and toilet paper at these shops in Sampletown and Sampleville:</p>";
    html += "<ul class='stellen-list'>";
    (opts.einzelhandel || []).forEach(function (s) {
      html += "<li><strong>" + escapeHtml(s.name) + "</strong>";
      if (s.typLabel) html += " <span class='typ'>" + escapeHtml(s.typLabel) + "</span>";
      if (s.adresse) html += "<br>" + escapeHtml(s.adresse);
      html += "</li>";
    });
    html += "</ul>";
    html += "<h3>Pharmacies</h3>";
    html += "<p>You can only get insulin at a pharmacy and only with a prescription:</p>";
    html += "<ul class='stellen-list'>";
    (opts.apotheken || []).forEach(function (s) {
      html += "<li class='" + (opts.rezeptHervorheben ? "hl" : "") + "'><strong>" +
        escapeHtml(s.name) + "</strong> <span class='typ'>Pharmacy</span>";
      if (s.adresse) html += "<br>" + escapeHtml(s.adresse);
      html += "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function renderHilfe() {
    return '<section class="card help">' +
      "<h2>Help and frequently asked questions</h2>" +
      "<h3>How do I sign in?</h3>" +
      "<p>Enter your sign-in number and your PIN. You get the sign-in number from the registration office. " +
      "If you do not have an account yet, choose “Register for the first time” on the sign-in screen.</p>" +
      "<h3>Why can I not see a ration card?</h3>" +
      "<p>First, the Sampletown registration office checks your identity. " +
      "This may take a while. After that, the ration card for your household is issued. Please check again later.</p>" +
      "<p>In this demonstration, issued ration cards always apply to the current week, Monday to Sunday.</p>" +
      "<h3>My identity was not confirmed. What can I do?</h3>" +
      "<p>Go to the Sampletown registration office, 13–15 Market Square, Sampletown 12345. Bring an identity document.</p>" +
      "<h3>Where do I collect food?</h3>" +
      "<p>At the shops listed in the app under “Where you can collect”. " +
      "Show your ration card in the app (your ration card number) or your food ration card there. The shop books the collection, not this app.</p>" +
      "<h3>How do I get insulin?</h3>" +
      "<p>Insulin is only available at a pharmacy and only with a prescription. Only the person the prescription was issued for may redeem it.</p>" +
      "<h3>How are the quantities calculated?</h3>" +
      "<p>The quantities apply to the whole household and for one week, Monday to Sunday. " +
      "Toilet paper, for example: one roll per person per week. " +
      "Drinking water is only available during a supply disruption, on an additional drinking water ration card: 2 litres per person per day, so 14 litres per person per week.</p>" +
      "<h3>Why is drinking water on the ration card?</h3>" +
      "<p>Drinking water is only available during a supply disruption, on an additional drinking water ration card. " +
      "The quantity is 2 litres per person per day, so 14 litres per person per week. " +
      "If there is no drinking water on a ration card, nothing additional is currently planned.</p>" +
      "<h3>I do not have the app, only a food ration card.</h3>" +
      "<p>The quantities are the same as in the app. You can get the food ration card at the Sampletown registration office, 13–15 Market Square, Sampletown 12345.</p>" +
      "<h3>The app will not go online.</h3>" +
      "<p>Your most recently saved details remain visible. You can still collect at the shop. " +
      "New checks and new ration cards appear as soon as the connection is back.</p>" +
      "<h3>How do I sign in with the online ID card?</h3>" +
      "<p>If your ID card has the online ID function, you can use the practice route in the app. " +
      "This is a local practice run. No real ID card service is called. The registration office still has to confirm your identity afterwards.</p>" +
      "<h3>My ID card has no online function.</h3>" +
      "<p>Then register via the registration office. Go to the Sampletown registration office, 13–15 Market Square, Sampletown 12345, with an identity document.</p>" +
      "<h3>I use a food ration card and no app.</h3>" +
      "<p>Then this app is not intended for you. You can get the food ration card at the Sampletown registration office, 13–15 Market Square, Sampletown 12345.</p>" +
      "</section>";
  }

  function offlineText() {
    return "You are currently offline. Your most recently saved details remain visible. You can still collect at the shop.";
  }

  function loginFehlerUnbekannt() {
    return "Sign-in failed. Please check your sign-in number and your PIN.";
  }

  function loginFehlerGeheimzahl() {
    return "The PIN is incorrect. Please check what you entered.";
  }

  function loginFehlerWohnort() {
    return "This app currently applies only to people resident in Sampletown.";
  }

  function datenFehler() {
    return "The data could not be loaded. Please open the app via the local server. Notes are in the guide.";
  }

  function datenHinweisStellen() {
    return "The list of shops could not be loaded completely. A saved copy is being used.";
  }

  function datenHinweisLog() {
    return "The current state could not be loaded completely. The most recently saved details are shown.";
  }

  function eidStandinHinweis() {
    return "This is a local practice run. No real ID card service is called. Your details stay on this device.";
  }

  function eidErfolgHinweis() {
    return "The practice run was successful. The registration office still has to confirm your identity. The app itself does not confirm your identity.";
  }

  function keinOnlineAusweisHinweis() {
    return "Your ID card has no online ID function. Please register via the registration office. Go to the Sampletown registration office, 13–15 Market Square, Sampletown 12345, with an identity document.";
  }

  function analogKeinAppKonto() {
    return "You use a food ration card. This app is not intended for you. You can get the card at the Sampletown registration office, 13–15 Market Square, Sampletown 12345.";
  }

  function registerUnbekannt() {
    return "No one was found for these details. Please check the surname and ID card number or contact the Sampletown registration office.";
  }

  function wartendOhneAmtlicheId() {
    return "Your registration has been saved. An official identifier is not yet in the population register. The app therefore cannot yet assign a ration card.";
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
