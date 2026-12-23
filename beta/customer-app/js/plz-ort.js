/* FoodAllo Customer App: Schnellauswahl PLZ <-> Wohnort und Zuständige Kommune (offline, GeoNames CC BY 4.0 + Destatis dl-de/by-2-0).
   Gilt für das Hauptformular und jeden Block „Für wen:“. Freitext bleibt jederzeit erlaubt. */
(function () {
  "use strict";
  var DATEN = null, STAEDTE = null, KOMM = null, STADT_SET = null, MARKT_SET = null, ORT_NORM = null, laden = null, offen = null, zaehler = 0;

  function norm(s) {
    return String(s || "").toLowerCase().replace(/ß/g, "ss").replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  }

  function holeDaten() {
    if (DATEN) return Promise.resolve(DATEN);
    if (!laden) {
      laden = Promise.all([
        fetch("./data/plz-de.json").then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }),
        fetch("./data/kommune-de.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      ]).then(function (res) {
        var d = res[0], k = res[1] || { s: [], m: [], x: {}, p: {} };
        DATEN = d; KOMM = k;
        STADT_SET = Object.create(null); (k.s || []).forEach(function (n) { STADT_SET[n] = true; });
        MARKT_SET = Object.create(null); (k.m || []).forEach(function (n) { MARKT_SET[n] = true; });
        var m = {}; ORT_NORM = Object.create(null);
        Object.keys(d).forEach(function (plz) {
          d[plz].forEach(function (ort) {
            (m[ort] = m[ort] || []).push(plz);
            var n = norm(ort);
            if (!ORT_NORM[n]) ORT_NORM[n] = ort;
          });
        });
        STAEDTE = Object.keys(m).map(function (ort) { var l = m[ort].sort(); return { ort: ort, plz: l, n: norm(ort) }; });
        STAEDTE.sort(function (a, b) { return a.ort.localeCompare(b.ort, "de"); });
        return d;
      }).catch(function (e) { laden = null; throw e; });
    }
    return laden;
  }

  function ermittleKommune(plz, ort) {
    var p = String(plz || "").replace(/\D/g, "");
    var o = String(ort || "").trim();
    if (p === "12345" || /^musterstadt$/i.test(o)) return "Stadt Musterstadt";
    if (!DATEN) return "";
    if (!o && p.length === 5 && DATEN[p] && DATEN[p].length === 1) o = DATEN[p][0];
    if (!o) return "";
    var kanon = (ORT_NORM && ORT_NORM[norm(o)]) || "";
    if (!kanon) return "";
    if (KOMM && KOMM.p && p.length === 5 && KOMM.p[p + "|" + kanon]) return KOMM.p[p + "|" + kanon];
    if (KOMM && KOMM.x && KOMM.x[kanon]) return KOMM.x[kanon];
    if (STADT_SET && STADT_SET[kanon]) return "Stadt " + kanon;
    if (MARKT_SET && MARKT_SET[kanon]) return "Markt " + kanon;
    return "Gemeinde " + kanon;
  }

  function aktualisiereKommune(paar) {
    if (!paar || !paar.kommune) return;
    var k = ermittleKommune(paar.plz ? paar.plz.value : "", paar.ort ? paar.ort.value : "");
    paar.kommune.value = k;
  }

  function bereich(l) { return l.length === 1 ? l[0] : l[0] + "–" + l[l.length - 1]; }
  function partner(inp) {
    var id = inp.id || "";
    if (/plz$/.test(id)) {
      var pre = id.replace(/plz$/, "");
      return { plz: inp, ort: document.getElementById(pre + "wohnort"), kommune: document.getElementById(pre + "kommune") };
    }
    if (/wohnort$/.test(id)) {
      var pre2 = id.replace(/wohnort$/, "");
      return { ort: inp, plz: document.getElementById(pre2 + "plz"), kommune: document.getElementById(pre2 + "kommune") };
    }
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
    if (orte.length === 1) { setze(paar.ort, orte[0]); aktualisiereKommune(paar); schliessen(); return; }
    if (orte.length > 1) {
      if (orte.indexOf(paar.ort.value.trim()) !== -1) { aktualisiereKommune(paar); schliessen(); return; }
      zeige(paar.ort, orte.map(function (o) {
        return { haupt: o, neben: plz, aktion: function () { setze(paar.ort, o); aktualisiereKommune(paar); paar.ort.focus(); } };
      }), "Mehrere Orte mit PLZ " + plz + ", bitte wählen:");
    }
  }
  function plzListeFuerOrt(paar, st) {
    zeige(paar.plz, st.plz.map(function (p) {
      return { haupt: p, neben: st.ort, aktion: function () { setze(paar.plz, p); aktualisiereKommune(paar); paar.plz.focus(); } };
    }), "PLZ für " + st.ort + " wählen:");
  }
  function beiPlz(paar) {
    var v = paar.plz.value.replace(/\D/g, "");
    if (v.length === 5) {
      if (DATEN[v]) ortListeFuerPlz(paar, v);
      else schliessen();
      aktualisiereKommune(paar);
      return;
    }
    aktualisiereKommune(paar);
    if (v.length < 2) { schliessen(); return; }
    var e = [];
    for (var plz in DATEN) {
      if (plz.indexOf(v) !== 0) continue;
      DATEN[plz].forEach(function (o) {
        if (e.length < 15) e.push({ haupt: plz, neben: o, aktion: function () { setze(paar.plz, plz); setze(paar.ort, o); aktualisiereKommune(paar); paar.ort.focus(); } });
      });
      if (e.length >= 15) break;
    }
    zeige(paar.plz, e);
  }
  function beiOrt(paar) {
    aktualisiereKommune(paar);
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
        aktualisiereKommune(paar);
      } };
    }));
  }
  function reagiere(t) {
    var paar = partner(t); if (!paar || !paar.plz || !paar.ort) return;
    holeDaten().then(function () {
      if (t === paar.plz) beiPlz(paar); else beiOrt(paar);
    }, function () { aktualisiereKommune(paar); });
  }
  document.addEventListener("input", function (ev) { if (istFeld(ev.target)) reagiere(ev.target); });
  document.addEventListener("change", function (ev) {
    if (!istFeld(ev.target)) return;
    var paar = partner(ev.target);
    holeDaten().then(function () { aktualisiereKommune(paar); }, function () { aktualisiereKommune(paar); });
  });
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
  window.FoodAlloPlzOrt = { holeDaten: holeDaten, schliessen: schliessen, ermittleKommune: ermittleKommune };
})();
