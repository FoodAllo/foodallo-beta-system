/* FoodAllo Customer App (AR): اختيار سريع دون اتصال للمحافظات والبلديات والأحياء/المخيمات في قطاع غزة. */
(function () {
  "use strict";
  var DATEN = null, laden = null, offen = null, zaehler = 0;

  function normAr(s) {
    return String(s || "")
      .replace(/[\u064B-\u065F\u0670]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function holeDaten() {
    if (DATEN) return Promise.resolve(DATEN);
    if (!laden) {
      laden = fetch("./data/gaza-municipalities.json")
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (arr) {
          DATEN = (Array.isArray(arr) ? arr : []).map(function (x) {
            return {
              g: x.g, m: x.m, c: x.c, n: Array.isArray(x.n) ? x.n : [],
              gn: normAr(x.g), mn: normAr(x.m), cn: normAr(x.c),
              nn: (Array.isArray(x.n) ? x.n : []).map(normAr)
            };
          });
          return DATEN;
        })
        .catch(function (e) { laden = null; throw e; });
    }
    return laden;
  }

  function ermittleKommune(_plz, ort) {
    var on = normAr(ort);
    if (!on) return "";
    if (on.indexOf(normAr("مدينة نموذجية")) !== -1) return "بلدية مدينة نموذجية";
    if (!DATEN) return "";
    var hit = DATEN.find(function (d) { return d.mn === on || d.cn === on || normAr(d.g + " - " + d.m) === on; });
    if (hit) return hit.c;
    var sub = DATEN.find(function (d) { return on.indexOf(d.mn) !== -1; });
    return sub ? sub.c : "";
  }

  function aktualisiereKommune(paar) {
    if (!paar || !paar.kommune) return;
    paar.kommune.value = ermittleKommune("", paar.ort ? paar.ort.value : "");
  }

  function partner(inp) {
    var id = inp.id || "";
    if (/wohnort$/.test(id)) {
      var pre = id.replace(/wohnort$/, "");
      return { ort: inp, stadtteil: document.getElementById(pre + "stadtteil"), kommune: document.getElementById(pre + "kommune") };
    }
    if (/stadtteil$/.test(id)) {
      var pre2 = id.replace(/stadtteil$/, "");
      return { ort: document.getElementById(pre2 + "wohnort"), stadtteil: inp, kommune: document.getElementById(pre2 + "kommune") };
    }
    return null;
  }
  function istFeld(t) { return t && t.tagName === "INPUT" && t.closest && t.closest("#register-form") && /(wohnort|stadtteil)$/.test(t.id || ""); }

  function schliessen() {
    if (!offen) return;
    offen.liste.remove();
    offen.eingabe.setAttribute("aria-expanded", "false");
    offen.eingabe.removeAttribute("aria-activedescendant");
    offen = null;
  }

  function zeige(eingabe, eintraege) {
    schliessen();
    if (!eintraege.length) return;
    var box = eingabe.closest(".reg-row-plz-ort") || eingabe.parentNode;
    var ul = document.createElement("ul");
    ul.className = "plz-ort-liste";
    ul.setAttribute("role", "listbox");
    ul.id = "plz-ort-liste-" + (++zaehler);
    eintraege.forEach(function (e, i) {
      var li = document.createElement("li");
      li.setAttribute("role", "option");
      li.id = ul.id + "-" + i;
      li.setAttribute("aria-selected", "false");
      li.innerHTML = "<span class='po-haupt'></span><span class='po-neben'></span>";
      li.firstChild.textContent = e.haupt;
      li.lastChild.textContent = e.neben || "";
      li.addEventListener("mousedown", function (ev) { ev.preventDefault(); });
      li.addEventListener("click", function () { waehle(i); });
      ul.appendChild(li);
    });
    box.appendChild(ul);
    eingabe.setAttribute("aria-controls", ul.id);
    eingabe.setAttribute("aria-expanded", "true");
    offen = { eingabe: eingabe, liste: ul, eintraege: eintraege, aktiv: -1 };
  }

  function markiere(i) {
    if (!offen) return;
    var opts = offen.liste.querySelectorAll("[role=option]");
    if (!opts.length) return;
    i = (i + opts.length) % opts.length;
    offen.aktiv = i;
    opts.forEach(function (o, k) {
      o.setAttribute("aria-selected", k === i ? "true" : "false");
      o.classList.toggle("aktiv", k === i);
    });
    offen.eingabe.setAttribute("aria-activedescendant", opts[i].id);
    opts[i].scrollIntoView({ block: "nearest" });
  }

  function waehle(i) {
    if (!offen) return;
    var e = offen.eintraege[i];
    schliessen();
    if (e && e.aktion) e.aktion();
  }

  function setze(inp, wert) {
    if (!inp) return;
    inp.value = wert;
    inp.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function beiOrt(paar) {
    aktualisiereKommune(paar);
    var q = normAr(paar.ort.value);
    var hits = !q ? DATEN.slice(0, 15) : DATEN.filter(function (d) {
      return d.mn.indexOf(q) !== -1 || d.gn.indexOf(q) !== -1 || d.cn.indexOf(q) !== -1 || d.nn.some(function (n) { return n.indexOf(q) !== -1; });
    }).slice(0, 15);
    zeige(paar.ort, hits.map(function (d) {
      return {
        haupt: d.m,
        neben: d.g,
        aktion: function () {
          setze(paar.ort, d.m);
          aktualisiereKommune(paar);
        }
      };
    }));
  }

  function beiStadtteil(paar) {
    var q = normAr(paar.stadtteil.value);
    var on = normAr(paar.ort ? paar.ort.value : "");
    var basis = on ? DATEN.filter(function (d) { return d.mn === on || on.indexOf(d.mn) !== -1; }) : DATEN;
    if (!basis.length) basis = DATEN;
    var list = [];
    basis.forEach(function (d) {
      d.n.forEach(function (nb) {
        if (!q || normAr(nb).indexOf(q) !== -1) {
          if (list.length < 15) {
            list.push({
              haupt: nb,
              neben: d.m,
              aktion: function () {
                setze(paar.stadtteil, nb);
                if (paar.ort && !paar.ort.value.trim()) setze(paar.ort, d.m);
                aktualisiereKommune(paar);
              }
            });
          }
        }
      });
    });
    zeige(paar.stadtteil, list);
  }

  function reagiere(t) {
    var paar = partner(t);
    if (!paar) return;
    holeDaten().then(function () {
      if (t === paar.ort) beiOrt(paar);
      else if (t === paar.stadtteil) beiStadtteil(paar);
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
    if (istFeld(t)) {
      t.setAttribute("autocomplete", "off");
      t.setAttribute("role", "combobox");
      t.setAttribute("aria-autocomplete", "list");
      if (!t.hasAttribute("aria-expanded")) t.setAttribute("aria-expanded", "false");
      reagiere(t);
    } else if (offen && !offen.liste.contains(t)) {
      schliessen();
    }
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
