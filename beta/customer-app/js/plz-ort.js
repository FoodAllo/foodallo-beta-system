/* FoodAllo Customer App: Schnellauswahl PLZ <-> Wohnort für ganz Deutschland (offline, data/plz-de.json, GeoNames CC BY 4.0).
   Gilt für das Hauptformular und jeden Block „Für wen:“. Freitext bleibt jederzeit erlaubt. */
(function () {
  "use strict";
  var DATEN = null, STAEDTE = null, laden = null, offen = null, zaehler = 0;
  function holeDaten() {
    if (DATEN) return Promise.resolve(DATEN);
    if (!laden) laden = fetch("./data/plz-de.json").then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(function (d) {
      DATEN = d; var m = {};
      Object.keys(d).forEach(function (plz) { d[plz].forEach(function (ort) { (m[ort] = m[ort] || []).push(plz); }); });
      STAEDTE = Object.keys(m).map(function (ort) { var l = m[ort].sort(); return { ort: ort, plz: l, n: norm(ort) }; });
      STAEDTE.sort(function (a, b) { return a.ort.localeCompare(b.ort, "de"); });
      return d;
    }).catch(function (e) { laden = null; throw e; });
    return laden;
  }
  function norm(s) {
    return String(s || "").toLowerCase().replace(/ß/g, "ss").replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  }
  function bereich(l) { return l.length === 1 ? l[0] : l[0] + "–" + l[l.length - 1]; }
  function partner(inp) {
    var id = inp.id || "";
    if (/plz$/.test(id)) return { plz: inp, ort: document.getElementById(id.replace(/plz$/, "wohnort")) };
    if (/wohnort$/.test(id)) return { ort: inp, plz: document.getElementById(id.replace(/wohnort$/, "plz")) };
    return null;
  }
  function istFeld(t) { return t && t.tagName === "INPUT" && t.closest && t.closest("#register-form") && /(plz|wohnort)$/.test(t.id || ""); }
  function schliessen() {
    if (!offen) return;
    offen.liste.remove();
    offen.eingabe.setAttribute("aria-expanded", "false");
    offen.eingabe.removeAttribute("aria-activedescendant");
    offen = null;
  }
  function zeige(eingabe, eintraege, titel) {
    schliessen();
    if (!eintraege.length) return;
    var box = eingabe.closest(".reg-row-plz-ort") || eingabe.parentNode;
    var ul = document.createElement("ul");
    ul.className = "plz-ort-liste"; ul.setAttribute("role", "listbox");
    ul.id = "plz-ort-liste-" + (++zaehler);
    if (titel) ul.setAttribute("aria-label", titel);
    eintraege.forEach(function (e, i) {
      var li = document.createElement("li");
      li.setAttribute("role", "option"); li.id = ul.id + "-" + i; li.setAttribute("aria-selected", "false");
      li.innerHTML = "<span class='po-haupt'></span><span class='po-neben'></span>";
      li.firstChild.textContent = e.haupt; li.lastChild.textContent = e.neben || "";
      li.addEventListener("mousedown", function (ev) { ev.preventDefault(); });
      li.addEventListener("click", function () { waehle(i); });
      ul.appendChild(li);
    });
    if (titel) { var h = document.createElement("li"); h.className = "po-titel"; h.setAttribute("role", "presentation"); h.textContent = titel; ul.insertBefore(h, ul.firstChild); }
    box.appendChild(ul);
    eingabe.setAttribute("aria-controls", ul.id); eingabe.setAttribute("aria-expanded", "true");
    offen = { eingabe: eingabe, liste: ul, eintraege: eintraege, aktiv: -1 };
  }
  function markiere(i) {
    if (!offen) return;
    var opts = offen.liste.querySelectorAll("[role=option]");
    if (!opts.length) return;
    i = (i + opts.length) % opts.length; offen.aktiv = i;
    opts.forEach(function (o, k) { o.setAttribute("aria-selected", k === i ? "true" : "false"); o.classList.toggle("aktiv", k === i); });
    offen.eingabe.setAttribute("aria-activedescendant", opts[i].id);
    opts[i].scrollIntoView({ block: "nearest" });
  }
  function waehle(i) { if (!offen) return; var e = offen.eintraege[i]; schliessen(); if (e && e.aktion) e.aktion(); }
  function setze(inp, wert) { if (!inp) return; inp.value = wert; inp.dispatchEvent(new Event("change", { bubbles: true })); }
  function ortListeFuerPlz(paar, plz) {
    var orte = DATEN[plz] || [];
    if (orte.length === 1) { setze(paar.ort, orte[0]); schliessen(); return; }
    if (orte.length > 1) {
      if (orte.indexOf(paar.ort.value.trim()) !== -1) { schliessen(); return; }
      zeige(paar.ort, orte.map(function (o) { return { haupt: o, neben: plz, aktion: function () { setze(paar.ort, o); paar.ort.focus(); } }; }), "Mehrere Orte mit PLZ " + plz + ", bitte wählen:");
    }
  }
  function plzListeFuerOrt(paar, st) {
    zeige(paar.plz, st.plz.map(function (p) { return { haupt: p, neben: st.ort, aktion: function () { setze(paar.plz, p); paar.plz.focus(); } }; }), "PLZ für " + st.ort + " wählen:");
  }
  function beiPlz(paar) {
    var v = paar.plz.value.replace(/\D/g, "");
    if (v.length === 5) { if (DATEN[v]) ortListeFuerPlz(paar, v); else schliessen(); return; }
    if (v.length < 2) { schliessen(); return; }
    var e = [];
    for (var plz in DATEN) {
      if (plz.indexOf(v) !== 0) continue;
      DATEN[plz].forEach(function (o) { if (e.length < 15) e.push({ haupt: plz, neben: o, aktion: function () { setze(paar.plz, plz); setze(paar.ort, o); paar.ort.focus(); } }); });
      if (e.length >= 15) break;
    }
    zeige(paar.plz, e);
  }
  function beiOrt(paar) {
    var q = norm(paar.ort.value);
    if (q.length < 2) { schliessen(); return; }
    var q2 = q.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");
    var vorn = [], drin = [];
    STAEDTE.forEach(function (s) {
      if (s.n.indexOf(q) === 0 || s.n.indexOf(q2) === 0) vorn.push(s);
      else if (s.n.indexOf(q) !== -1 || s.n.indexOf(q2) !== -1) drin.push(s);
    });
    vorn.sort(function (a, b) { return b.plz.length - a.plz.length || a.ort.length - b.ort.length || a.ort.localeCompare(b.ort, "de"); });
    var treffer = vorn.concat(drin).slice(0, 15);
    zeige(paar.ort, treffer.map(function (s) {
      return { haupt: s.ort, neben: "(" + bereich(s.plz) + ")", aktion: function () {
        setze(paar.ort, s.ort);
        var p = paar.plz.value.trim();
        if (s.plz.length === 1) setze(paar.plz, s.plz[0]);
        else if (s.plz.indexOf(p) === -1) { if (p) setze(paar.plz, ""); plzListeFuerOrt(paar, s); paar.plz.focus(); }
      } };
    }));
  }
  function reagiere(t) {
    var paar = partner(t); if (!paar || !paar.plz || !paar.ort) return;
    holeDaten().then(function () {
      if (document.activeElement !== t && !(offen && offen.eingabe !== t)) { /* Eingabe nicht mehr aktiv: nichts aufdrängen */ }
      if (t === paar.plz) beiPlz(paar); else beiOrt(paar);
    }, function () { /* Daten fehlen: Freitext bleibt möglich */ });
  }
  document.addEventListener("input", function (ev) { if (istFeld(ev.target)) reagiere(ev.target); });
  document.addEventListener("focusin", function (ev) {
    var t = ev.target;
    if (istFeld(t)) { t.setAttribute("autocomplete", "off"); t.setAttribute("role", "combobox"); t.setAttribute("aria-autocomplete", "list"); if (!t.hasAttribute("aria-expanded")) t.setAttribute("aria-expanded", "false"); holeDaten().catch(function () {}); }
    else if (offen && !offen.liste.contains(t)) schliessen();
  });
  document.addEventListener("keydown", function (ev) {
    if (!offen || ev.target !== offen.eingabe) return;
    if (ev.key === "ArrowDown") { ev.preventDefault(); markiere(offen.aktiv + 1); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); markiere(offen.aktiv - 1); }
    else if (ev.key === "Enter" && offen.aktiv >= 0) { ev.preventDefault(); waehle(offen.aktiv); }
    else if (ev.key === "Escape") { ev.preventDefault(); schliessen(); }
    else if (ev.key === "Tab") schliessen();
  });
  document.addEventListener("pointerdown", function (ev) {
    if (offen && !offen.liste.contains(ev.target) && ev.target !== offen.eingabe) schliessen();
  });
  window.FoodAlloPlzOrt = { holeDaten: holeDaten, schliessen: schliessen };
})();
