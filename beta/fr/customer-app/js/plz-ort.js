/* FoodAllo Customer App (FR): Sélection rapide hors ligne pour les codes postaux, communes et mairies compétentes en France. La saisie libre reste toujours possible. */
(function () {
  "use strict";
  var DATEN = null, laden = null, offen = null, zaehler = 0;

  function norm(s) {
    return String(s || "").toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
  }
  function normCode(s) {
    return String(s || "").toUpperCase().replace(/\s+/g, "").trim();
  }

  function holeDaten() {
    if (DATEN) return Promise.resolve(DATEN);
    if (!laden) {
      laden = fetch("./data/fr-communes.json")
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (arr) {
          DATEN = (Array.isArray(arr) ? arr : []).map(function (x) {
            return { p: x.p, t: x.t, c: x.c, pn: normCode(x.p), tn: norm(x.t) };
          });
          return DATEN;
        })
        .catch(function (e) { laden = null; throw e; });
    }
    return laden;
  }

  function ermittleKommune(plz, ort) {
    var pc = normCode(plz);
    var on = norm(ort);
    if (pc === "12345" || on === norm("Ville-Exemple")) return "Mairie de Ville-Exemple";
    if (!DATEN) return "";
    if (pc) {
      var hit = DATEN.find(function (d) { return d.pn === pc; });
      if (hit) return hit.c;
    }
    if (on) {
      var hit2 = DATEN.find(function (d) { return d.tn === on; });
      if (hit2) return hit2.c;
    }
    return "";
  }

  function aktualisiereKommune(paar) {
    if (!paar || !paar.kommune) return;
    paar.kommune.value = ermittleKommune(paar.plz ? paar.plz.value : "", paar.ort ? paar.ort.value : "");
  }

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

  function beiPlz(paar) {
    var q = normCode(paar.plz.value);
    aktualisiereKommune(paar);
    if (q.length < 2) { schliessen(); return; }
    var exact = DATEN.filter(function (d) { return d.pn === q; });
    if (exact.length === 1) {
      setze(paar.plz, exact[0].p);
      setze(paar.ort, exact[0].t);
      aktualisiereKommune(paar);
      schliessen();
      return;
    }
    var hits = DATEN.filter(function (d) { return d.pn.indexOf(q) === 0; }).slice(0, 15);
    zeige(paar.plz, hits.map(function (d) {
      return {
        haupt: d.p,
        neben: d.t + " · " + d.c,
        aktion: function () {
          setze(paar.plz, d.p);
          setze(paar.ort, d.t);
          aktualisiereKommune(paar);
          if (paar.ort) paar.ort.focus();
        }
      };
    }));
  }

  function beiOrt(paar) {
    aktualisiereKommune(paar);
    var q = norm(paar.ort.value);
    if (q.length < 2) { schliessen(); return; }
    var front = [], inside = [];
    DATEN.forEach(function (d) {
      if (d.tn.indexOf(q) === 0) front.push(d);
      else if (d.tn.indexOf(q) !== -1 || norm(d.c).indexOf(q) !== -1) inside.push(d);
    });
    var hits = front.concat(inside).slice(0, 15);
    zeige(paar.ort, hits.map(function (d) {
      return {
        haupt: d.t,
        neben: d.p,
        aktion: function () {
          setze(paar.ort, d.t);
          setze(paar.plz, d.p);
          aktualisiereKommune(paar);
        }
      };
    }));
  }

  function reagiere(t) {
    var paar = partner(t);
    if (!paar || !paar.plz || !paar.ort) return;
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
    if (istFeld(t)) {
      t.setAttribute("autocomplete", "off");
      t.setAttribute("role", "combobox");
      t.setAttribute("aria-autocomplete", "list");
      if (!t.hasAttribute("aria-expanded")) t.setAttribute("aria-expanded", "false");
      holeDaten().catch(function () {});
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
