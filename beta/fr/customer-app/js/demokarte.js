/* FoodAllo Customer App, English variant. Same logic as the file of the same name in beta/customer-app/; user-facing text in British English. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FoodAlloDemoKarte = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function C39() {
    return (typeof window !== "undefined" && window.FoodAlloCode39) ||
      (typeof require === "function" ? require("./code39.js") : null);
  }
  function code39Svg(text) {
    return C39().svg(text, { klasse: "karte-strichcode", hoehe: 60 });
  }

  function dichte() {
    var d = typeof window !== "undefined" && window.devicePixelRatio;
    return d > 0 ? d : 1;
  }

  function modulGeraet(code, laenge, dpr) {
    dpr = dpr > 0 ? dpr : 1;
    var z = C39().module(code), n = Math.floor((laenge * dpr + 1e-6) / z);
    var css = n >= 1 ? n / dpr : Math.max(0, laenge) / z;
    return { n: n >= 1 ? n : 0, css: css, modulzahl: z, laenge: z * css };
  }

  function modulFuer(code, laenge, dpr) {
    return modulGeraet(code, laenge, dpr || 1).css;
  }

  function aufGeraetePixel(el, rahmen) {
    if (!el || !el.getBoundingClientRect) return;

    el.style.position = "relative"; el.style.left = "0px"; el.style.top = "0px";
    var d = dichte(), r = el.getBoundingClientRect();
    var vw = document.documentElement.clientWidth || window.innerWidth;

    var lo = 0, hi = vw;
    if (rahmen && rahmen.getBoundingClientRect) { var q = rahmen.getBoundingClientRect(); lo = Math.max(lo, q.left); hi = Math.min(hi, q.right); }
    var zx = Math.round(r.left * d) / d, zy = Math.round(r.top * d) / d;
    if (zx < lo) zx = Math.ceil(lo * d - 1e-6) / d;
    if (zx + r.width > hi) zx = Math.floor((hi - r.width) * d + 1e-6) / d;
    if (zx < lo) zx = lo;
    var dx = zx - r.left, dy = zy - r.top;
    if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) { el.style.left = dx + "px"; el.style.top = dy + "px"; }
  }

  function anpassen(root) {
    if (typeof document === "undefined") return;
    var plaetze = (root || document).querySelectorAll(".lk-strichcode-platz");
    Array.prototype.forEach.call(plaetze, function (platz) {
      var code = platz.getAttribute("data-code");
      if (!code) return;
      platz.innerHTML = "";
      var r = platz.getBoundingClientRect(), vw = document.documentElement.clientWidth || window.innerWidth;
      var cs = window.getComputedStyle ? window.getComputedStyle(platz) : null;
      var innen = (platz.clientWidth || r.width) - (cs ? (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) : 0);
      var verfuegbar = Math.min(innen, r.width, Math.min(r.right, vw) - Math.max(r.left, 0));
      verfuegbar = Math.max(0, Math.floor((verfuegbar - 1) * 100) / 100);
      var mg = modulGeraet(code, verfuegbar, dichte());
      // Camera image: on phones (DPR >= 1.5, fewer than 4 device pixels per module) use the full available width instead of rounding
      // down to whole device pixels (DPR 2: 0.5 instead of 0.84 CSS px per module, code only 185 instead of 310 CSS px wide); smooth edges instead.
      var glatt = false;
      if (mg.n < 4 && dichte() >= 1.5 && verfuegbar > 0) { mg = { n: 0, css: verfuegbar / mg.modulzahl, modulzahl: mg.modulzahl, laenge: verfuegbar }; glatt = true; }
      var hoehe = Math.max(60, Math.min(140, Math.round(mg.laenge * 0.2)));
      platz.innerHTML = C39().svgPx(code, { modul: mg.css, hoehe: hoehe, klasse: "karte-strichcode", geraetepx: mg.n || "eingepasst", glatt: glatt });
      aufGeraetePixel(platz.firstChild, platz);
    });
  }

  var beobachtet = false;
  function beobachten(root) {
    if (beobachtet || typeof window === "undefined") return;
    beobachtet = true;
    var timer = null;
    function neu() {
      clearTimeout(timer);
      timer = setTimeout(function () {
        anpassen(root || document);
        if (gross) grossLayout();
      }, 100);
    }
    window.addEventListener("resize", neu);
    window.addEventListener("orientationchange", neu);
    (function aufZoom() {
      if (!window.matchMedia) return;
      var mq = window.matchMedia("(resolution: " + dichte() + "dppx)");
      var einmal = function () {
        if (mq.removeEventListener) mq.removeEventListener("change", einmal); else if (mq.removeListener) mq.removeListener(einmal);
        neu();
        aufZoom();
      };
      if (mq.addEventListener) mq.addEventListener("change", einmal); else if (mq.addListener) mq.addListener(einmal);
    })();
  }

  var gross = null;
  var RAND = 8;
  var KNOPF = 44;
  var TEXT = 52;

  function grossMasse(code, W, H, dpr) {
    var hoch = H > W;
    var laengeVerf = hoch ? H - KNOPF - RAND : W - 2 * RAND;
    var mg = modulGeraet(code, laengeVerf, dpr);
    var quer = hoch ? W - 2 * RAND : H - KNOPF - RAND;
    var hoehe = Math.max(60, Math.min(quer - TEXT, Math.round(mg.laenge * 0.35)));
    return { hoch: hoch, n: mg.n, css: mg.css, laenge: mg.laenge, hoehe: hoehe, modulzahl: mg.modulzahl };
  }

  function grossLayout() {
    if (!gross) return;
    var W = document.documentElement.clientWidth || window.innerWidth, H = window.innerHeight, d = dichte();
    var g = grossMasse(gross.code, W, H, d);
    var box = gross.box;
    box.className = "lk-gross-box " + (g.hoch ? "hoch" : "quer");
    box.innerHTML = C39().svgPx(gross.code, { modul: g.css, hoehe: g.hoehe, klasse: "lk-gross-code", senkrecht: g.hoch, geraetepx: g.n || "eingepasst" }) +
      '<p class="lk-gross-nummer">' + esc(gross.nummer) + '</p>';
    var svg = box.firstChild;
    var sw = g.hoch ? g.hoehe : g.laenge, sh = g.hoch ? g.laenge : g.hoehe;

    var oben = g.hoch ? KNOPF : KNOPF + Math.max(0, (H - KNOPF - RAND - sh - TEXT) / 2);
    var links = g.hoch ? (W - sw - TEXT) / 2 + TEXT : (W - sw) / 2;
    if (g.hoch) oben = KNOPF + Math.max(0, (H - KNOPF - RAND - sh) / 2);
    links = Math.round(links * d) / d; oben = Math.round(oben * d) / d;
    box.style.left = "0px"; box.style.top = "0px"; box.style.width = W + "px"; box.style.height = H + "px";
    svg.style.position = "absolute"; svg.style.left = links + "px"; svg.style.top = oben + "px";
    var nr = box.lastChild;
    if (g.hoch) {
      nr.style.left = Math.max(RAND, links - TEXT) + "px"; nr.style.top = oben + "px"; nr.style.height = sh + "px"; nr.style.width = TEXT - 8 + "px";
    } else {
      nr.style.left = "0px"; nr.style.width = W + "px"; nr.style.top = (oben + sh + 6) + "px";
    }
    gross.el.setAttribute("data-modul", String(g.css));
    gross.el.setAttribute("data-geraetepx", String(g.n));
    gross.el.setAttribute("data-ausrichtung", g.hoch ? "gedreht" : "quer");
  }

  function grossSchliessen() {
    if (!gross) return;
    var g = gross;
    gross = null;
    window.removeEventListener("resize", grossLayout);
    document.removeEventListener("keydown", g.taste);
    if (g.sicht) document.removeEventListener("visibilitychange", g.sicht);
    (g.hintergrund || []).forEach(function (c) { c.inert = false; });
    if (g.sperre && g.sperre.release) g.sperre.release().catch(function () {});
    if (g.el.parentNode) g.el.parentNode.removeChild(g.el);
    document.documentElement.classList.remove("lk-gross-offen");
    if (g.zurueck && g.zurueck.focus) g.zurueck.focus();
  }

  function grossAnzeigen(code, nummer, ausloeser) {
    if (typeof document === "undefined" || !code) return;
    grossSchliessen();
    var el = document.createElement("div");
    el.className = "lk-gross";
    el.id = "lk-gross";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "Grand code-barres, numéro de carte " + nummer);
    el.innerHTML = '<button type="button" class="lk-gross-zu" aria-label="Fermer">✕ Fermer</button>' +
      '<p class="lk-gross-tipp">Augmentez la luminosité de l’écran · Touchez pour fermer</p><div class="lk-gross-box"></div>';
    document.body.appendChild(el);
    // Block the background for keyboard and screen readers while the barcode is shown large
    var hintergrund = [];
    if ("inert" in HTMLElement.prototype) Array.prototype.forEach.call(document.body.children, function (x) { if (x !== el && !x.inert) { x.inert = true; hintergrund.push(x); } });
    document.documentElement.classList.add("lk-gross-offen");
    gross = { el: el, box: el.querySelector(".lk-gross-box"), code: code, nummer: nummer || "", zurueck: ausloeser, sperre: null, hintergrund: hintergrund };
    gross.taste = function (ev) {
      if (ev.key === "Escape" || ev.key === "Esc") { ev.preventDefault(); grossSchliessen(); return; }
      if (ev.key !== "Tab" || !gross) return;
      // Keep focus inside the dialog (only button: "Fermer")
      var liste = Array.prototype.filter.call(gross.el.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'), function (x) { return !x.disabled; });
      if (!liste.length) { ev.preventDefault(); return; }
      var erste = liste[0], letzte = liste[liste.length - 1], aktiv = document.activeElement;
      if (!gross.el.contains(aktiv)) { ev.preventDefault(); (ev.shiftKey ? letzte : erste).focus(); }
      else if (ev.shiftKey && aktiv === erste) { ev.preventDefault(); letzte.focus(); }
      else if (!ev.shiftKey && aktiv === letzte) { ev.preventDefault(); erste.focus(); }
    };
    el.addEventListener("click", grossSchliessen);
    document.addEventListener("keydown", gross.taste);
    window.addEventListener("resize", grossLayout);
    grossLayout();
    el.querySelector(".lk-gross-zu").focus();
    var g = gross;
    // The browser releases the wake lock when the page is hidden: request it again when the page returns
    g.sicht = function () {
      if (!gross || gross !== g || document.hidden) return;
      try {
        if (navigator.wakeLock && navigator.wakeLock.request) {
          navigator.wakeLock.request("screen").then(function (s) { if (gross === g) g.sperre = s; else s.release(); }).catch(function () {});
        }
      } catch (e) { /* ohne Wake Lock weiter */ }
    };
    document.addEventListener("visibilitychange", g.sicht);
    try {
      if (navigator.wakeLock && navigator.wakeLock.request) {
        navigator.wakeLock.request("screen").then(function (s) { if (gross === g) g.sperre = s; else s.release(); }).catch(function () {});
      }
    } catch (e) {  }
  }

  function papierCode(pkId) {
    if (typeof window !== "undefined" && window.FAKern && typeof window.FAKern.papierkartenCode === "function") {
      var k = window.FAKern.papierkartenCode(pkId);
      if (k) return k;
    }
    var m = /^FA-PK-(\d{8})-(\d{6})$/.exec(String(pkId || ""));
    if (!m) return null;
    var z = m[1] + m[2], r = 0;
    for (var i = 0; i < z.length; i++) r = (r * 10 + Number(z[i])) % 97;
    var pz = ("0" + (98 - (r * 100) % 97)).slice(-2);
    return { code_anzeige: pkId + "-" + pz, code_barcode: "FAPK" + z + pz };
  }

  var RETAIL_SPEICHER = "foodallo.retail.fr.ereignisse.v1";

  function gutscheinIdFuer(demo, periode) {
    var ymd = String(periode && periode.start_ymd || "");
    var vorlage = (demo && demo.gutschein_id_vorlage) || "FA-V-{MONTAG_YYYYMMDD}-900001";
    return vorlage.replace("{MONTAG_YYYYMMDD}", ymd);
  }

  function lokalEingeloest(demo, periode) {
    var summe = {};
    var evs;
    try { evs = JSON.parse(localStorage.getItem(RETAIL_SPEICHER) || "[]"); } catch (e) { evs = []; }
    if (!Array.isArray(evs)) return summe;
    var gid = gutscheinIdFuer(demo, periode), buchungen = {}, storniert = {};
    evs.forEach(function (ev) {
      if (!ev || !ev.payload) return;
      if (ev.typ === "REDEMPTION_REVERSED" && ev.payload.buchung_id) storniert[ev.payload.buchung_id] = true;
      if (ev.typ !== "REDEMPTION_POSTED") return;
      var b = ev.payload.ausgabebuchung;
      if (!b || b.gutschein_id !== gid || b.status === "storniert") return;
      buchungen[b.buchung_id || ev.ereignis_id] = b;
    });
    Object.keys(buchungen).forEach(function (id) {
      if (storniert[id]) return;
      var b = buchungen[id];
      summe[b.artikel_id] = Math.round(((summe[b.artikel_id] || 0) + Number(b.menge || 0)) * 1000) / 1000;
    });
    return summe;
  }

  function positionen(artikel, personenZahl, demo) {
    if (demo && Array.isArray(demo.positionen) && demo.positionen.length) {
      var namen = {};
      (artikel || []).forEach(function (a) { namen[a.artikel_id] = a.bezeichnung_en; });
      return demo.positionen.map(function (p) {
        return { artikel_id: p.artikel_id, bezeichnung: namen[p.artikel_id] || p.artikel_id, einheit: p.einheit, je_person: p.je_person,
          zugeteilt_max: p.zugeteilt_max, eingeloest: 0, rest: p.zugeteilt_max };
      });
    }
    return (artikel || []).filter(function (a) {
      return a.periode_basis_vorschlag && a.artikel_id !== "water" && a.artikel_id !== "insulin" && !a.nur_bei_stoerung;
    }).map(function (a) {
      var menge = Math.round(a.periode_basis_vorschlag * personenZahl * 1000) / 1000;
      return { artikel_id: a.artikel_id, bezeichnung: a.bezeichnung_en, einheit: a.einheit, je_person: a.periode_basis_vorschlag, zugeteilt_max: menge, eingeloest: 0, rest: menge };
    });
  }

  function anschriftText(a) {
    if (!a) return "";
    var teil = a.ortsteil && a.ortsteil !== a.ort ? " (" + a.ortsteil + ")" : "";
    return [[a.hausnummer, a.strasse].filter(Boolean).join(" "), ((a.plz || "12345") + " " + (a.ort || "Ville-Exemple") + teil).trim()].filter(Boolean).join(", ");
  }

  function render(opts) {
    var d = opts.demo || {}, UI = opts.UI, periode = opts.periode;
    var personen = d.personen || [];
    var n = personen.length;
    var code = papierCode(d.papierkarte_id) || { code_anzeige: "", code_barcode: "" };

    var ausGutschein = Array.isArray(opts.positionen);
    var pos = ausGutschein ? opts.positionen.map(function (p) { return Object.assign({}, p); }) : positionen(opts.artikel, n, d);
    var abgeholt = ausGutschein ? (opts.lokal || {}) : lokalEingeloest(d, periode);

    if (opts.extern) {
      var basisLokal = abgeholt; abgeholt = {};
      [basisLokal, opts.extern].forEach(function (m) { Object.keys(m).forEach(function (k) { abgeholt[k] = Math.max(abgeholt[k] || 0, Number(m[k] || 0)); }); });
    }
    var irgendwas = false;
    pos.forEach(function (p) {
      var basis = ausGutschein ? Number(p.eingeloest || 0) : 0;
      var e = Math.min(basis + Number(abgeholt[p.artikel_id] || 0), Number(p.zugeteilt_max));
      if (e > 0) irgendwas = true;
      p.eingeloest = e;
      p.rest = Math.round((Number(p.zugeteilt_max) - e) * 1000) / 1000;
    });
    var alles = pos.length && pos.every(function (p) { return p.rest <= 0.0005; });

    var fk = function (v, e) {
      var n = Number(v || 0).toLocaleString("fr-FR", { maximumFractionDigits: 3 });
      var u = e === "kg" ? "kg" : (e === "L" || e === "l") ? (Number(v) === 1 ? "litre" : "litres") : (e === "rolle" || e === "Rollen") ? (Number(v) === 1 ? "rouleau" : "rouleaux") : (e || "");
      return u ? n + "\u00a0" + u : n;
    };
    var fm = function (v, e) {
      if ((e === "rolle" || e === "Rollen") && Number(v) === 1) return "1\u00a0rouleau";
      return UI ? UI.formatMenge(v, e) : String(v);
    };
    var dat = function (iso) { return UI ? UI.formatDateEn(iso) : iso; };

    var suffix = opts.idSuffix || "";
    var html = '<section class="card lebensmittelkarte' + (opts.zusatzkarte ? " lk-zusatzkarte" : "") + '" aria-labelledby="lk-titel' + suffix + '"' + Object.keys(opts.attribute || {}).map(function (k) { return " " + k + '=\"' + esc(opts.attribute[k]) + '\"'; }).join("") + ">";
    html += '<header class="lk-kopf">';
    html += '<h2 id="lk-titel' + suffix + '">' + esc(opts.titel || "Carte de rationnement") + ' <span class="lk-vermerk">Démonstration</span></h2>';
    html += '<p class="lk-amt">Ville-Exemple · Service des résidents</p>';
    html += "</header>";
    html += '<p class="lk-status">Statut : ' + (opts.statusText ? '<span class="pill status-gueltig">' + esc(opts.statusText) + "</span>" : '<span class="pill status-gueltig">Valable</span>') +
      (alles ? ' <span class="pill status-ausgeschoepft">Tout retiré</span>' : (irgendwas ? ' <span class="pill status-teilweise_eingeloest">Partiellement retiré</span>' : "")) + "</p>";
    html += '<p class="lk-gueltig">Valable cette semaine : du lundi ' + esc(dat(periode.start_iso_date)) +
      " au dimanche " + esc(dat(periode.ende_iso_date)) + ".</p>";
    html += '<p class="hint">Dans cette démonstration, la carte vaut toujours pour la semaine en cours, du lundi au dimanche.</p>';
    if (opts.formHinweis) html += '<p class="lk-form">' + esc(opts.formHinweis) + "</p>";

    html += '<dl class="lk-meta">';
    html += "<div><dt>Foyer</dt><dd>" + "famille " + esc(d.familie) + "</dd></div>";
    html += "<div><dt>Adresse</dt><dd>" + esc(anschriftText(d.anschrift)) + "</dd></div>";
    html += "<div><dt>Personnes du foyer</dt><dd>" + esc(String(n)) + " (" +
      personen.map(function (p) { return esc((p.vornamen + " " + p.familienname).trim()); }).join(", ") + ")</dd></div>";
    (opts.metaZusatz || []).forEach(function (m) { html += "<div><dt>" + esc(m.dt) + "</dt><dd>" + esc(m.dd) + "</dd></div>"; });
    html += "</dl>";

    html += '<div class="lk-code">';
    html += '<p class="lk-code-label">Numéro de carte</p>';
    html += '<div class="lk-strichcode-platz" data-gross-anzeigen data-code="' + esc(code.code_barcode) + '" data-nummer="' + esc(code.code_anzeige) +
      '" title="Afficher en grand">' + code39Svg(code.code_barcode) + "</div>";
    html += '<button type="button" class="btn lk-gross-knopf" data-gross-anzeigen data-code="' + esc(code.code_barcode) +
      '" data-nummer="' + esc(code.code_anzeige) + '"><span class="lk-gross-knopf-titel">Afficher en grand</span>' +
      '<span class="lk-scan-hinweis">Pour scanner, touchez \u00ab\u00a0Afficher en grand\u00a0\u00bb</span></button>';
    html += '<p class="lk-nummer">' + esc(code.code_anzeige) + "</p>";
    html += "</div>";

    html += '<h3 class="lk-h3">Quantités pour cette semaine</h3>';
    if (irgendwas) {
      html += '<p class="hint">' + esc(opts.abgeholtHinweis || "\u00ab\u00a0Déjà retiré\u00a0\u00bb indique les retraits enregistrés dans ce navigateur dans la Retail App.") + "</p>";
    }
    if (opts.stufeHinweis) html += '<p class="lk-stufe" role="note"><strong>' + esc(opts.stufeHinweis[0]) + '</strong> ' + esc(opts.stufeHinweis[1]) + '</p>';
    html += '<table class="lk-tabelle' + (irgendwas ? " mit-abgeholt" : "") + '"><thead><tr><th scope="col">Article</th><th scope="col" class="num">' + esc(opts.spalteMenge || "Vous pouvez retirer") + '</th>' +
      '<th scope="col" class="num">Déjà retiré</th><th scope="col" class="num">Reste</th></tr></thead><tbody>';
    pos.forEach(function (p) {
      html += "<tr><th scope=\"row\">" + esc(p.bezeichnung) + (p.jeHinweis != null ? (p.jeHinweis ? "<span class=\"lk-je\">" + esc(p.jeHinweis) + "</span>" : "") : "<span class=\"lk-je\">" + esc(fk(p.je_person, p.einheit)) + " par personne</span>") + "</th>" +
        '<td class="num">' + esc(fk(p.zugeteilt_max, p.einheit)) + "</td>" +
        '<td class="num">' + esc(fk(p.eingeloest, p.einheit)) + "</td>" +
        '<td class="num"><strong>' + esc(fk(p.rest, p.einheit)) + "</strong></td></tr>";
    });
    html += "</tbody></table>";
    html += (opts.mengenHinweis != null ? '<p class="hint">' + esc(opts.mengenHinweis) + "</p>" :
      '<p class="hint">Les quantités valent pour tout le foyer et par semaine, par exemple un rouleau de papier toilette par personne. ' +
      esc(opts.trinkwasserHinweis || "L’eau potable n’est disponible que pendant une perturbation de l’approvisionnement : 2 litres par personne et par jour (14 litres par personne et par semaine), sur une carte d’eau potable distincte.") + "</p>");
    html += "<p>" + esc(opts.nutzungHinweis || "Utilisation de la carte : montrez la carte au magasin. Le magasin scanne le code-barres ou saisit le numéro de carte.") + "</p>";
    html += '<p class="hint">' + esc(opts.schlussHinweis || "Cette carte appartient à une famille fictive et sert uniquement à la démonstration. La Retail App enregistre les retraits sur cette carte uniquement sur l’appareil concerné, pas dans le jeu de données partagé.") + "</p>";
    html += "</section>";
    return html;
  }

  return { anpassen: anpassen, beobachten: beobachten, grossAnzeigen: grossAnzeigen, grossSchliessen: grossSchliessen, modulFuer: modulFuer, modulGeraet: modulGeraet, grossMasse: grossMasse, render: render, positionen: positionen, gutscheinIdFuer: gutscheinIdFuer, lokalEingeloest: lokalEingeloest, papierCode: papierCode, code39Svg: code39Svg };
});
