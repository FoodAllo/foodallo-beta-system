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
    kg: "kilogrammes",
    IU: "unités internationales",
    IE: "unités internationales",
    rolle: "rouleaux",
    Rollen: "rouleaux"
  };

  var ALTERSGRUPPE = {
    adult: "Adultes",
    elderly: "Personnes âgées",
    child: "Enfants",
    infant: "Nourrissons"
  };

  var SHOP_TYP = {
    supermarket: "Supermarché",
    grocery: "Épicerie",
    convenience: "Épicerie",
    pharmacy: "Pharmacie",
    chemist: "Droguerie",
    kiosk: "Kiosque",
    butcher: "Boucherie",
    bakery: "Boulangerie",
    beverages: "Magasin de boissons",
    farm: "Magasin de ferme",
    wholesale: "Commerce de gros"
  };

  var STATUS = {
    ausgestellt: "Prêt au retrait",
    teilweise_eingeloest: "Partiellement retiré",
    ausgeschoepft: "Tout retiré",
    storniert: "N’est plus valable",
    abgelaufen: "La semaine est terminée",
    offen: "En cours de vérification",
    bestaetigt: "Confirmé",
    abgelehnt: "Non confirmé",
    verfallen: "Expirée"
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
    if (!p) return "Votre compte";
    var v = String(p.vorname || "").trim();
    var n = String(p.nachname || "").trim();
    var full = (v + " " + n).trim();
    if (full) return full;
    if (p.anzeigename && String(p.anzeigename).trim()) return String(p.anzeigename).trim();

    return "Votre compte";
  }

  function begruessung(p) {
    if (!p) return "Bonjour";
    var nach = String(p.nachname || "").trim();
    var anrede = String(p.anrede || "").trim();
    if (anrede && nach) return "Bonjour, " + anrede + " " + nach;
    var full = personAnzeigeName(p);
    if (full && full !== "Votre compte") return "Bonjour, " + full;
    return "Bonjour";
  }

  var EINHEIT_EINZAHL = { litres: "litre", kilogrammes: "kilogramme", rouleaux: "rouleau", "unités internationales": "unité internationale" };

  function einheitLabel(einheit, n) {
    if (!einheit) return "";
    var l = EINHEIT_LABEL[einheit] || String(einheit);
    return Number(n) === 1 && EINHEIT_EINZAHL[l] ? EINHEIT_EINZAHL[l] : l;
  }

  function formatMenge(n, einheit) {
    if (n === null || n === undefined) return "en attente";
    var s = Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2, minimumFractionDigits: 0 });
    var e = einheitLabel(einheit, n);
    return e ? s + "\u00a0" + e : s;
  }

  function formatDateEn(isoDate) {
    var m = String(isoDate || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return isoDate || "";
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }

  function statusLabel(status) {
    return STATUS[status] || "Ouvert";
  }

  function altersgruppeLabel(v) {
    return ALTERSGRUPPE[v] || "Adultes";
  }

  function shopTypLabel(typ) {
    return SHOP_TYP[typ] || "Magasin";
  }

  function buergercode(obj) {
    if (!obj) return "";
    var c = obj.code_anzeige || (obj.papierkarte && obj.papierkarte.code_anzeige);
    c = c == null ? "" : String(c).trim();
    return c;
  }

  var MELDEBEHOERDE_ANSCHRIFT = "13–15 place du Marché, 12345 Ville-Exemple";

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
    if (!periode) return "Ces quantités valent pour une semaine, du lundi au dimanche.";
    return "Ces quantités valent à partir du " + formatDateEn(periode.start_iso_date) +
      " au " + formatDateEn(periode.ende_iso_date) + " (une semaine, du lundi au dimanche).";
  }

  function renderWarten(opts) {
    opts = opts || {};
    var html = '<section class="card info" aria-live="polite">';
    html += "<h2>Vos données sont en cours de vérification</h2>";
    if (opts.begruessung) {
      html += "<p>" + escapeHtml(opts.begruessung) + ".</p>";
    }
    if (opts.weg === "eid") {
      html += "<p>Vous vous êtes connecté avec un exercice de carte d’identité en ligne. Aucun service d’identité réel n’a été appelé.</p>";
      html += "<p>Le service des résidents de Ville-Exemple doit encore confirmer votre identité. L’application ne confirme pas elle-même votre identité. Veuillez revenir plus tard.</p>";
    } else if (opts.weg === "meldebehoerde") {
      html += "<p>Votre inscription a été enregistrée. Veuillez vous rendre au service des résidents de Ville-Exemple, 13–15 place du Marché, 12345 Ville-Exemple, pour faire vérifier votre identité. Apportez une pièce d’identité.</p>";
      html += "<p>Veuillez consulter de nouveau l’application plus tard. Dès que la vérification est terminée, votre carte de rationnement apparaît ici.</p>";
    } else {
      html += "<p>Le service des résidents de Ville-Exemple vérifie votre identité.</p>";
      html += "<p>Cela peut prendre un certain temps. Veuillez revenir plus tard.</p>";
      html += "<p>Dès que la vérification est terminée, votre carte de rationnement apparaît ici.</p>";
    }
    if (opts.haushaltHtml) html += opts.haushaltHtml;
    html += "</section>";
    return html;
  }

  function renderHaushaltMitglieder(namen) {
    var list = (namen || []).filter(Boolean);
    if (!list.length) return "";
    var html = '<section class="card haushalt-karten">';
    html += "<h2>Personnes de votre foyer</h2>";
    html += "<p>Ces personnes font partie de votre foyer :</p>";
    html += '<ul class="haushalt-liste">';
    list.forEach(function (n) {
      html += "<li>" + escapeHtml(n) + "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function renderAbgelehnt() {
    return '<section class="card warn" aria-live="polite">' +
      "<h2>Votre identité n’a pas pu être confirmée</h2>" +
      "<p>Vous ne pouvez pas utiliser de carte de rationnement pour le moment.</p>" +
      "<p>Veuillez vous adresser au service des résidents de Ville-Exemple, 13–15 place du Marché, 12345 Ville-Exemple. " +
      "Apportez une pièce d’identité.</p>" +
      "<p>Si la vérification aboutit plus tard, votre carte de rationnement apparaîtra ici.</p>" +
      "</section>";
  }

  function renderKeinGutschein() {
    return '<section class="card info" aria-live="polite">' +
      "<h2>Votre carte de rationnement n’est pas encore disponible</h2>" +
      "<p>Votre identité a été confirmée. La carte de rationnement de votre foyer est en cours d’émission.</p>" +
      "<p>Dans cette démonstration, les cartes de rationnement émises valent toujours pour la semaine en cours, du lundi au dimanche.</p>" +
      "<p>Veuillez revenir plus tard. Vous n’avez rien d’autre à faire.</p>" +
      "</section>";
  }

  function renderRegistriert() {
    return "<p>Votre inscription a été enregistrée. Le service des résidents de Ville-Exemple vérifie maintenant vos données. " +
      "Veuillez revenir plus tard pour voir si votre carte de rationnement est prête. Retenez bien votre code PIN.</p>";
  }

  function renderPapierhinweis(gutschein) {
    var html = '<section class="card info">';
    html += "<h2>Vous utilisez une carte de rationnement papier</h2>";
    html += "<p>Les quantités sur la carte de rationnement papier sont les mêmes que dans l’application. " +
      "Vous pouvez obtenir la carte au service des résidents de Ville-Exemple, 13–15 place du Marché, 12345 Ville-Exemple.</p>";
    var code = buergercode(gutschein);
    if (code) {
      html += "<p>Votre numéro de carte est : <strong>" + escapeHtml(code) + "</strong></p>";
    }
    html += "</section>";
    return html;
  }

  function renderPosition(pos, art, opts) {
    opts = opts || {};
    var waterOff = pos.artikel_id === "water" && !(pos.zugeteilt_max > 0);
    if (waterOff) return "";
    var name = (art && art.bezeichnung_en) || "Article";
    var einheit = art && art.einheit;
    var html = '<li class="pos">';
    html += '<div class="pos-top">';
    html += "<h3>" + escapeHtml(name);
    if (pos.artikel_id === "water" && opts.stoerungAktiv) {
      html += ' <span class="typ">Supplément dû à une perturbation de l’approvisionnement</span>';
    }
    html += "</h3></div>";
    html += '<dl class="mengen">';
    html += "<div><dt>Vous pouvez retirer</dt><dd>" + escapeHtml(formatMenge(pos.zugeteilt_max, einheit)) + "</dd></div>";
    html += "<div><dt>Déjà retiré</dt><dd>" + escapeHtml(formatMenge(pos.eingeloest, einheit)) + "</dd></div>";
    html += "<div><dt>Reste</dt><dd><strong>" + escapeHtml(formatMenge(pos.rest, einheit)) + "</strong></dd></div>";
    html += "</dl>";
    if (isFinite(Number(pos.zugeteilt_max)) && pos.zugeteilt_max > 0) {
      var pct = Math.min(100, Math.round((Number(pos.eingeloest || 0) / pos.zugeteilt_max) * 100));
      html += '<div class="bar" role="progressbar" aria-label="Déjà retiré : ' + pct +
        ' pour cent" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct +
        '"><span style="width:' + pct + '%"></span></div>';
    }
    html += "</li>";
    return html;
  }

  function gutscheinTitel(gutschein, v12) {
    var anlass = (gutschein && gutschein.anlass) || "regulaer";
    if (v12 && anlass === "stoerung") return "Carte d’eau potable supplémentaire due à une perturbation de l’approvisionnement";
    return "Carte de rationnement de votre foyer";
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
      html += "<p>Votre numéro de carte de rationnement : <strong>" + escapeHtml(code) + "</strong></p>";
    }
    var status = ctx.verfallen ? "verfallen" : (gutschein.status || "");
    html += '<p>Statut : <span class="pill status-' + escapeHtml(status) + '">' +
      escapeHtml(statusLabel(status)) + "</span></p>";
    if (ctx.personenZahl) {
      html += "<p>Les quantités valent pour tout votre foyer (" +
        escapeHtml(String(ctx.personenZahl)) + " personnes). Chaque personne confirmée du foyer peut effectuer le retrait.</p>";
    } else {
      html += "<p>Les quantités valent pour tout votre foyer. Chaque personne confirmée du foyer peut effectuer le retrait.</p>";
    }
    html += "<p>Les quantités valent par personne et par semaine, par exemple un rouleau de papier toilette par personne. " +
      "L’eau potable n’est disponible que pendant une perturbation de l’approvisionnement : 2 litres par personne et par jour (14 litres par personne et par semaine), sur une carte d’eau potable supplémentaire.</p>";
    html += "</header>";

    if (ctx.v12 && gutschein.anlass === "stoerung") {
      if (ctx.verfallen) {
        html += '<p class="stoerung">Cette carte d’eau potable a expiré car la perturbation de l’approvisionnement est terminée.</p>';
      } else {
        html += '<p class="stoerung">Cette carte d’eau potable s’applique en plus, car l’approvisionnement en eau potable est actuellement restreint.</p>';
        if (ctx.gueltigBis) {
          html += "<p>Valable jusqu’au " + escapeHtml(formatDateEn(ctx.gueltigBis)) + ".</p>";
        } else {
          html += "<p>Valable jusqu’à la fin de la perturbation de l’approvisionnement.</p>";
        }
      }
    } else if (ctx.stoerungAktiv && !ctx.v12) {
      html += '<p class="stoerung">En raison d’une perturbation de l’approvisionnement en eau potable, vous pouvez retirer de l’eau potable supplémentaire.</p>';
    }

    html += '<ul class="positionen">';
    (gutschein.positionen || []).forEach(function (pos) {
      var art = (ctx.artikelById && ctx.artikelById(pos.artikel_id)) || { bezeichnung_en: "Article" };
      html += renderPosition(pos, art, { stoerungAktiv: ctx.stoerungAktiv });
    });
    html += "</ul></section>";
    return html;
  }

  function renderInsulin(opts) {
    opts = opts || {};
    var html = '<section class="card">';
    html += "<h2>Insuline et ordonnance</h2>";
    if (opts.hatGueltigesRezept) {
      html += "<p>Vous avez une ordonnance valable. Vous ne pouvez obtenir de l’insuline que dans une pharmacie de Ville-Exemple ou de Village-Exemple. " +
        "Vous seul pouvez utiliser l’ordonnance, pas les autres personnes de votre foyer.</p>";
      if (opts.menge != null) {
        html += "<p>Quantité : " + escapeHtml(formatMenge(opts.menge, "IU")) + "</p>";
      }
      if (opts.gueltigVon || opts.gueltigBis) {
        html += "<p>L’ordonnance est valable du " + escapeHtml(formatDateEn(opts.gueltigVon)) +
          " au " + escapeHtml(formatDateEn(opts.gueltigBis)) + ".</p>";
      }
    } else {
      html += "<p>Vous ne pouvez obtenir de l’insuline qu’avec une ordonnance et uniquement en pharmacie. " +
        "Aucune ordonnance valable n’est actuellement enregistrée pour vous.</p>";
    }
    html += "</section>";
    return html;
  }

  function renderStellen(opts) {
    opts = opts || {};
    var html = '<section class="card stellen">';
    html += "<h2>Où retirer</h2>";
    html += "<p>Vous pouvez obtenir des denrées alimentaires et du papier toilette dans ces magasins de Ville-Exemple et de Village-Exemple :</p>";
    html += "<ul class='stellen-list'>";
    (opts.einzelhandel || []).forEach(function (s) {
      html += "<li><strong>" + escapeHtml(s.name) + "</strong>";
      if (s.typLabel) html += " <span class='typ'>" + escapeHtml(s.typLabel) + "</span>";
      if (s.adresse) html += "<br>" + escapeHtml(s.adresse);
      html += "</li>";
    });
    html += "</ul>";
    html += "<h3>Pharmacies</h3>";
    html += "<p>Vous ne pouvez obtenir de l’insuline qu’en pharmacie et uniquement avec une ordonnance :</p>";
    html += "<ul class='stellen-list'>";
    (opts.apotheken || []).forEach(function (s) {
      html += "<li class='" + (opts.rezeptHervorheben ? "hl" : "") + "'><strong>" +
        escapeHtml(s.name) + "</strong> <span class='typ'>Pharmacie</span>";
      if (s.adresse) html += "<br>" + escapeHtml(s.adresse);
      html += "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function renderHilfe() {
    return '<section class="card help">' +
      "<h2>Aide et questions fréquentes</h2>" +
      "<h3>Comment me connecter ?</h3>" +
      "<p>Saisissez votre numéro de connexion et votre code PIN. Vous recevez le numéro de connexion du service des résidents. " +
      "Si vous n’avez pas encore de compte, choisissez « Première inscription » sur l’écran de connexion.</p>" +
      "<h3>Pourquoi ne vois-je pas de carte de rationnement ?</h3>" +
      "<p>Le service des résidents de Ville-Exemple vérifie d’abord votre identité. " +
      "Cela peut prendre un certain temps. Ensuite, la carte de rationnement de votre foyer est émise. Veuillez revenir plus tard.</p>" +
      "<p>Dans cette démonstration, les cartes de rationnement émises valent toujours pour la semaine en cours, du lundi au dimanche.</p>" +
      "<h3>Mon identité n’a pas été confirmée. Que puis-je faire ?</h3>" +
      "<p>Rendez-vous au service des résidents de Ville-Exemple, 13–15 place du Marché, 12345 Ville-Exemple. Apportez une pièce d’identité.</p>" +
      "<h3>Où retirer les denrées alimentaires ?</h3>" +
      "<p>Dans les magasins indiqués dans l’application sous « Où retirer ». " +
      "Présentez-y votre carte de rationnement dans l’application (votre numéro de carte) ou votre carte de rationnement papier. C’est le magasin qui enregistre le retrait, pas cette application.</p>" +
      "<h3>Comment obtenir de l’insuline ?</h3>" +
      "<p>L’insuline n’est disponible qu’en pharmacie et uniquement avec une ordonnance. Seule la personne pour qui l’ordonnance a été établie peut l’utiliser.</p>" +
      "<h3>Comment les quantités sont-elles calculées ?</h3>" +
      "<p>Les quantités valent pour tout le foyer et pour une semaine, du lundi au dimanche. " +
      "Papier toilette, par exemple : un rouleau par personne et par semaine. " +
      "L’eau potable n’est disponible que pendant une perturbation de l’approvisionnement, sur une carte d’eau potable supplémentaire : 2 litres par personne et par jour, soit 14 litres par personne et par semaine.</p>" +
      "<h3>Pourquoi l’eau potable figure-t-elle sur la carte de rationnement ?</h3>" +
      "<p>L’eau potable n’est disponible que pendant une perturbation de l’approvisionnement, sur une carte d’eau potable supplémentaire. " +
      "La quantité est de 2 litres par personne et par jour, soit 14 litres par personne et par semaine. " +
      "S’il n’y a pas d’eau potable sur une carte de rationnement, aucun supplément n’est prévu actuellement.</p>" +
      "<h3>Je n’ai pas l’application, seulement une carte de rationnement papier.</h3>" +
      "<p>Les quantités sont les mêmes que dans l’application. Vous pouvez obtenir la carte de rationnement papier au service des résidents de Ville-Exemple, 13–15 place du Marché, 12345 Ville-Exemple.</p>" +
      "<h3>L’application ne se connecte pas.</h3>" +
      "<p>Vos dernières données enregistrées restent visibles. Vous pouvez toujours effectuer un retrait au magasin. " +
      "Les nouvelles vérifications et les nouvelles cartes de rationnement apparaissent dès que la connexion est rétablie.</p>" +
      "<h3>Comment me connecter avec la carte d’identité en ligne ?</h3>" +
      "<p>Si votre carte d’identité dispose de la fonction d’identité en ligne, vous pouvez utiliser le parcours d’exercice dans l’application. " +
      "Il s’agit d’un exercice local. Aucun service d’identité réel n’est appelé. Le service des résidents doit ensuite encore confirmer votre identité.</p>" +
      "<h3>Ma carte d’identité n’a pas de fonction en ligne.</h3>" +
      "<p>Inscrivez-vous alors auprès du service des résidents. Rendez-vous au service des résidents de Ville-Exemple, 13–15 place du Marché, 12345 Ville-Exemple, avec une pièce d’identité.</p>" +
      "<h3>J’utilise une carte de rationnement papier et pas d’application.</h3>" +
      "<p>Cette application n’est alors pas prévue pour vous. Vous pouvez obtenir la carte de rationnement papier au service des résidents de Ville-Exemple, 13–15 place du Marché, 12345 Ville-Exemple.</p>" +
      "</section>";
  }

  function offlineText() {
    return "Vous êtes actuellement hors ligne. Vos dernières données enregistrées restent visibles. Vous pouvez toujours effectuer un retrait au magasin.";
  }

  function loginFehlerUnbekannt() {
    return "La connexion a échoué. Veuillez vérifier votre numéro de connexion et votre code PIN.";
  }

  function loginFehlerGeheimzahl() {
    return "Le code PIN est incorrect. Veuillez vérifier votre saisie.";
  }

  function loginFehlerWohnort() {
    return "Cette application ne s’applique actuellement qu’aux personnes résidant à Ville-Exemple.";
  }

  function datenFehler() {
    return "Les données n’ont pas pu être chargées. Veuillez ouvrir l’application via le serveur local. Les remarques se trouvent dans le guide.";
  }

  function datenHinweisStellen() {
    return "La liste des magasins n’a pas pu être chargée entièrement. Une copie enregistrée est utilisée.";
  }

  function datenHinweisLog() {
    return "L’état actuel n’a pas pu être chargé entièrement. Les dernières données enregistrées sont affichées.";
  }

  function eidStandinHinweis() {
    return "Il s’agit d’un exercice local. Aucun service d’identité réel n’est appelé. Vos données restent sur cet appareil.";
  }

  function eidErfolgHinweis() {
    return "L’exercice a réussi. Le service des résidents doit encore confirmer votre identité. L’application ne confirme pas elle-même votre identité.";
  }

  function keinOnlineAusweisHinweis() {
    return "Votre carte d’identité n’a pas de fonction d’identité en ligne. Veuillez vous inscrire auprès du service des résidents. Rendez-vous au service des résidents de Ville-Exemple, 13–15 place du Marché, 12345 Ville-Exemple, avec une pièce d’identité.";
  }

  function analogKeinAppKonto() {
    return "Vous utilisez une carte de rationnement papier. Cette application n’est pas prévue pour vous. Vous pouvez obtenir la carte au service des résidents de Ville-Exemple, 13–15 place du Marché, 12345 Ville-Exemple.";
  }

  function registerUnbekannt() {
    return "Aucune personne trouvée pour ces données. Veuillez vérifier le nom et le numéro de carte d’identité ou vous adresser au service des résidents de Ville-Exemple.";
  }

  function wartendOhneAmtlicheId() {
    return "Votre inscription a été enregistrée. Aucun identifiant officiel ne figure encore au registre de la population. L’application ne peut donc pas encore attribuer de carte de rationnement.";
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
