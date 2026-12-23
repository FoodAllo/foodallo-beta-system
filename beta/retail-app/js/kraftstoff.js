/* FoodAllo Retail App (Deutsch) – Total-Tankstelle Musterstadt und Zusatzkarte Kraft- und Brennstoffe (Familie Becker), seit 23.12.2026.
   Ausgabestellen wie in der Desktopversion (526fefb): Tante Enso Kohren-Sahlis (0005), Lebensmittelgeschäft Fischer (0006) und
   Kohrener Land-Apotheke (0009) entfallen aus der Auswahl; neu ist die Total-Tankstelle (FA-R-14729140-0029) mit Benzin und Diesel.
   Die gemeinsame Datei ../kern/stammdaten-ausgabestellen.json bleibt unverändert (Customer App und andere Sprachen lesen sie);
   die Anpassung gilt nur in dieser App und nur im Speicher. Entfallene Stellen bleiben für alte Buchungen bekannt (Anzeige, Nachspielen).

   Warum eigene Buchungen: Das verbindliche Schema v1.2 kennt nur die Artikel wheat_flour, rice, oil, water, toilet_paper, insulin und
   die Ausgabestellen-Typen ohne „fuel“. Kraftstoffbuchungen werden deshalb nicht als Kern-Ereignisse gespeichert, sondern in einem
   eigenen Gerätespeicher (KRAFT_SPEICHER) und im Abgleich foodallo.abgleich.retail v1 mit denselben Feldern wie Lebensmittelkarten.
   Schema und Upload-Rumpf bleiben unverändert.

   Kennungen (Retail-Vorschlag, mit Customer App und Desktop abzustimmen):
   - Zusatzkarte Kraft- und Brennstoffe Becker: papierkarte_id FA-PK-14729140-900002 (Kartennummer FA-PK-14729140-900002-74,
     Strichcode FAPK1472914090000274), Haushalt FA-HH-14729140-900001, Laufzeit-Gutschein FA-V-<Montag>-900002, anlass „kraftstoff“.
   - Abgleich: typ ausgabe/storno, papierkarte_id FA-PK-14729140-900002, gutschein_id FA-V-<Montag>-900002, haushalt_id FA-HH-14729140-900001,
     periode_id FA-PER-<Montag>, weg „lebensmittelkarte“, positionen [{ artikel_id „benzin“|„diesel“, menge, einheit „L“ }], demo false.
   Wochenanspruch: 50 Liter Benzin ODER Diesel zusammen je Woche (Mo–So, Europe/Berlin), über alle Geräte (eigene Buchungen und
   Einträge anderer Geräte aus dem Abgleich), Stornos zählen nicht. */
(function () {
  "use strict";
  var A = null;
  var ENTFALLEN = ["FA-R-14729140-0005", "FA-R-14729140-0006", "FA-R-14729140-0009"];
  var TANK = "FA-R-14729140-0029";
  var TANKSTELLE = { ausgabestelle_id: TANK, ags: "14729140", name: "Total-Tankstelle Musterstadt", typ: "fuel", abgabekanal: "tankstelle", aktiv: true, rolle: "kern",
    adresse: { strasse: "Musterstraße", hausnummer: "12", plz: "12345", ort: "Musterstadt" } };
  var KRAFT_ARTIKEL = [
    { artikel_id: "benzin", bezeichnung_de: "Benzin", einheit: "L", gruppe: "kraftstoff", abgabekanal: "tankstelle", rezeptpflicht: false },
    { artikel_id: "diesel", bezeichnung_de: "Diesel", einheit: "L", gruppe: "kraftstoff", abgabekanal: "tankstelle", rezeptpflicht: false }
  ];
  var KRAFT_START = { benzin: 600, diesel: 1800 };   // Beispielmengen der Desktopversion (daten.js, FA-S-FA-R-14729140-0029-benzin/-diesel)
  var KARTE = { familie: "Becker", haushalt_id: "FA-HH-14729140-900001", papierkarte_id: "FA-PK-14729140-900002", art: "kraftstoff",
    gutschein_vorlage: "900002", limit: 50 };
  var KRAFT_SPEICHER = "foodallo.retail.kraftstoff.v1";
  var ABGLEICH_SPEICHER = "foodallo.abgleich.retail.v1";
  var WOCHE_L = "Liter", KARTENWORT = "Zusatzkarte Kraft- und Brennstoffe";

  function K() { return window.FAKern; }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function istTankstelle() { return !!(A.schicht && A.schicht.ast === TANK); }
  function istKraftArtikel(id) { return id === "benzin" || id === "diesel"; }
  function istKraftWare(id) { return istKraftArtikel(id) || id === "kraftstoff"; }   // Desktop 24b3303 zählt auch Positionen mit artikel_id "kraftstoff"

  /* ---------- Stammdaten (nur im Speicher) ---------- */
  function stammAnpassen(stamm) {
    stamm.ausgabestellen.forEach(function (a) { if (ENTFALLEN.indexOf(a.ausgabestelle_id) >= 0) a.retail_entfallen = true; });
    if (!stamm.ausgabestellen.some(function (a) { return a.ausgabestelle_id === TANK; })) stamm.ausgabestellen.push(JSON.parse(JSON.stringify(TANKSTELLE)));
    KRAFT_ARTIKEL.forEach(function (k) { if (!stamm.artikel.some(function (a) { return a.artikel_id === k.artikel_id; })) stamm.artikel.push(JSON.parse(JSON.stringify(k))); });
  }
  function waehlbar(a) { return a.aktiv !== false && !a.retail_entfallen && (a.rolle === "kern" || a.rolle === "kern_insulin"); }
  function schichtGueltig(sch) { return !!sch && !!A.zustand.ausgabestellen[sch.ast] && ENTFALLEN.indexOf(sch.ast) < 0; }

  /* ---------- Karte (Laufzeit-Gutschein der laufenden Woche) ---------- */
  function gsId() { return "FA-V-" + A.montagBerlin() + "-" + KARTE.gutschein_vorlage; }
  function kartenEintrag() { return { familie: KARTE.familie, haushalt_id: KARTE.haushalt_id, art: "kraftstoff", papierkarte_id: KARTE.papierkarte_id, gutschein_id: gsId() }; }
  function gutscheinBauen() {
    return { gutschein_id: gsId(), periode_id: "FA-PER-" + A.montagBerlin(), bezug: "haushalt", person_id: null, haushalt_id: KARTE.haushalt_id, kanal: "papier",
      status: "ausgestellt", papierkarte_id: KARTE.papierkarte_id, ausstellungsort: "FA-AUTH-FROHBURG-MELDEBEHOERDE", anlass: "kraftstoff", ags: "14729140",
      positionen: KRAFT_ARTIKEL.map(function (k) { return { artikel_id: k.artikel_id, bedarf: KARTE.limit, basiskontingent: KARTE.limit, zugeteilt_max: KARTE.limit, eingeloest: 0, rest: KARTE.limit, personen_anzahl: 3 }; }) };
  }
  function istKraftGutschein(g) { return !!g && (g.anlass === "kraftstoff" || /^FA-V-\d{8}-900002$/.test(g.gutschein_id || "")); }
  function istKraftEintrag(x) {
    if (!x) return false;
    if (x.papierkarte_id === KARTE.papierkarte_id || x.alias_von === KARTE.papierkarte_id) return true;
    if (/^FA-V-\d{8}-900002$/.test(x.gutschein_id || "")) return true;
    return (x.positionen || []).some(function (q) { return istKraftWare(q.artikel_id); });
  }

  /* ---------- Gerätespeicher ---------- */
  function laden() {
    var d = A.ladeJson(KRAFT_SPEICHER, null);
    if (!d || !Array.isArray(d.buchungen)) d = { version: 1, buchungen: [], bewegungen: [] };
    if (!Array.isArray(d.bewegungen)) d.bewegungen = [];
    return d;
  }
  function sichern(d) { try { localStorage.setItem(KRAFT_SPEICHER, JSON.stringify(d)); } catch (e) { /* Speicher voll */ } }
  function abgleichLesen() { var d = A.ladeJson(ABGLEICH_SPEICHER, null); return d && Array.isArray(d.ereignisse) ? d : { schema: "foodallo.abgleich.retail", version: 1, aktualisiert: null, ereignisse: [] }; }
  function abgleichAnhaengen(eintraege) {
    if (!eintraege.length) return;
    var d = abgleichLesen(), da = {};
    d.ereignisse.forEach(function (x) { if (x && x.ereignis_id) da[x.ereignis_id] = true; });
    var neu = eintraege.filter(function (x) { return !da[x.ereignis_id]; });
    if (!neu.length) return;
    d.schema = "foodallo.abgleich.retail"; d.version = 1; d.aktualisiert = K().zeitBerlin(); d.ereignisse = d.ereignisse.concat(neu);
    try {
      localStorage.setItem(ABGLEICH_SPEICHER, JSON.stringify(d));
      if (typeof BroadcastChannel === "function") { var c = new BroadcastChannel("foodallo-abgleich"); c.postMessage({ schema: "foodallo.abgleich.retail", version: 1, schluessel: ABGLEICH_SPEICHER, neu: neu, anzahl: d.ereignisse.length }); c.close(); }
    } catch (e) { /* Speicher voll */ }
    A.serverPlanen(); A.netz();
  }
  function basis(id, typ, zeit, ast) {
    var x = { ereignis_id: id, typ: typ, zeit: zeit, ausgabestelle_id: ast, kasse: null, quelle: "retail" };
    if (A.schicht && ast === A.schicht.ast) x.kasse = 1;
    return x;
  }

  /* Alle Abgleicheinträge (Server-Lesestand anderer Geräte und eigener Abgleichspeicher), ohne Doppelte */
  function alleEintraege() {
    var liste = [], gesehen = {};
    ((A.srv.aktiv ? A.fremd.ereignisse : []) || []).concat(abgleichLesen().ereignisse).forEach(function (x) {
      if (!x || !x.ereignis_id || gesehen[x.ereignis_id]) return;
      gesehen[x.ereignis_id] = true; liste.push(x);
    });
    return liste;
  }
  function inWoche(zeit, montag) { try { return A.montagBerlin(Date.parse(zeit)) === montag; } catch (e) { return false; } }

  /* Verbrauch der laufenden Woche: eigene Buchungen (Gerätespeicher) + Ausgaben anderer Geräte auf diese Karte, ohne Stornos */
  function verbraucht() {
    var mo = A.montagBerlin(), d = laden(), summe = 0, eigene = {}, storniert = {}, alle = alleEintraege();
    d.buchungen.forEach(function (b) { eigene[b.buchung_id] = true; if (b.storno_ereignis_id) eigene[b.storno_ereignis_id] = true; });
    alle.forEach(function (x) { if (x.typ === "storno") storniert[x.storno_von || x.buchung_id] = true; });
    d.buchungen.forEach(function (b) { if (!b.storniert && !storniert[b.buchung_id] && inWoche(b.zeit, mo)) summe += Number(b.menge) || 0; });
    alle.forEach(function (x) {
      if (x.typ !== "ausgabe" || eigene[x.ereignis_id] || eigene[x.buchung_id] || storniert[x.buchung_id] || !istKraftEintrag(x)) return;
      if (x.ausgabestelle_id && x.ausgabestelle_id !== TANK) return;   // Kraftstoff zählt nur, wenn an der Total-Tankstelle gebucht (wie Desktop 24b3303)
      var per = x.periode_id ? x.periode_id === "FA-PER-" + mo : inWoche(x.zeit, mo);
      if (!per) return;
      (x.positionen || []).forEach(function (q) { if (istKraftWare(q.artikel_id)) summe += Number(q.menge) || 0; });
    });
    return r3(summe);
  }
  function rest() { return Math.max(0, r3(KARTE.limit - verbraucht())); }

  /* Bestand an der Tankstelle: Beispielmenge + eigene Bewegungen + Bewegungen anderer Geräte aus dem Abgleich, nie unter 0 */
  function bestandMenge(artId) {
    var d = laden(), m = KRAFT_START[artId] || 0, eigene = {}, storniert = {};
    d.buchungen.forEach(function (b) { eigene[b.buchung_id] = true; eigene[b.ereignis_id] = true; if (b.storno_ereignis_id) eigene[b.storno_ereignis_id] = true;
      if (b.artikel_id === artId) m += b.storniert ? 0 : -b.menge; });
    d.bewegungen.forEach(function (w) { eigene[w.ereignis_id] = true; if (w.artikel_id === artId) m += w.delta; });
    var alle = alleEintraege();
    alle.forEach(function (x) { if (x.typ === "storno") storniert[x.storno_von || x.buchung_id] = true; });
    alle.forEach(function (x) {
      if (x.ausgabestelle_id !== TANK || eigene[x.ereignis_id]) return;
      var vz = x.typ === "ausgabe" ? (storniert[x.buchung_id] ? 0 : -1) : (x.typ === "wareneingang" || x.typ === "bestandskorrektur" ? 1 : 0);
      if (!vz) return;
      (x.positionen || []).forEach(function (q) { if (q.artikel_id === artId && isFinite(Number(q.menge))) m += vz * Number(q.menge); });
    });
    return Math.max(0, r3(m));
  }
  function bestand(artId) { return { menge: bestandMenge(artId), stand: K().zeitBerlin() }; }

  /* ---------- Zustand: Laufzeit-Gutschein einhängen, fremde Kraftstoff-Ausgaben nicht auf Lebensmittelkarten rechnen ---------- */
  function nachNeuBerechnen() {
    var st = A.zustand; if (!st) return;
    var g = gutscheinBauen();
    if (!st.gutscheine[g.gutschein_id]) st.gutscheine[g.gutschein_id] = g;
  }

  /* ---------- Ausgabe ---------- */
  function korbZeilen() {
    var frei = rest();
    return KRAFT_ARTIKEL.map(function (k) {
      var b = bestandMenge(k.artikel_id), grund = null;
      var moeglich = Math.min(frei, b);
      if (frei <= 0.0005) grund = "Diese Woche bereits abgeholt";
      else if (b <= 0.0005) grund = "Ausverkauft";
      return { artikel: A.art(k.artikel_id), frei: r3(moeglich), rest: frei, bestand: b, grund: grund, fehler: grund === "Ausverkauft" ? "Restbestand" : "Grundquote" };
    });
  }
  function pruefeSumme(mengen) {
    var s = 0; Object.keys(mengen).forEach(function (k) { s += Number(mengen[k]) || 0; });
    return r3(s);
  }
  function buchen(mengen, vorgang) {
    var ids = Object.keys(mengen).filter(function (k) { return mengen[k] > 0 && istKraftArtikel(k); });
    if (!ids.length) return { ok: false, m: ["Keine Menge gewählt.", "Bitte Menge eintragen."] };
    if (!istTankstelle()) return { ok: false, m: [KARTENWORT + " nur an der Total-Tankstelle Musterstadt", "Diese Karte kann nur an der Total-Tankstelle Musterstadt eingelöst werden. Hier ist keine Ausgabe möglich."] };
    var summe = pruefeSumme(mengen), frei = rest();
    if (summe > frei + 0.0005) return { ok: false, gekuerzt: true, m: ["Höchstens " + A.menge(frei, "L") + " Benzin oder Diesel diese Woche.", "Benzin und Diesel zählen zusammen: " + KARTE.limit + " Liter pro Woche. Bereits abgeholt: " + A.menge(verbraucht(), "L") + "."] };
    for (var i = 0; i < ids.length; i++) if (mengen[ids[i]] > bestandMenge(ids[i]) + 0.0005) return { ok: false, meldung: true };
    var d = laden(), jetzt = K().zeitBerlin(), posten = [], eintraege = [];
    ids.forEach(function (id) {
      var bid = "FA-X-" + jetzt.slice(0, 10).replace(/-/g, "") + "-" + K().neueEreignisId().slice(5, 13), eid = K().neueEreignisId();
      var b = { buchung_id: bid, ereignis_id: eid, zeit: jetzt, ausgabestelle_id: TANK, artikel_id: id, menge: r3(mengen[id]), einheit: "L",
        person_id: vorgang.person_id, haushalt_id: KARTE.haushalt_id, papierkarte_id: KARTE.papierkarte_id, gutschein_id: gsId(), periode_id: "FA-PER-" + A.montagBerlin(), storniert: false };
      d.buchungen.push(b);
      var x = basis(eid, "ausgabe", jetzt, TANK);
      x.buchung_id = bid; x.gutschein_id = b.gutschein_id; x.rezept_id = null; x.papierkarte_id = KARTE.papierkarte_id; x.haushalt_id = KARTE.haushalt_id;
      x.periode_id = b.periode_id; x.weg = "lebensmittelkarte"; x.positionen = [{ artikel_id: id, menge: b.menge, einheit: "L" }]; x.demo = false;
      eintraege.push(x);
      posten.push({ artikel_id: id, menge: b.menge, einheit: "L", buchung_id: bid });
    });
    sichern(d); abgleichAnhaengen(eintraege);
    return { ok: true, posten: posten, zeit: jetzt };
  }
  function stornieren(buchungId, grund) {
    var d = laden(), b = d.buchungen.filter(function (x) { return x.buchung_id === buchungId; })[0];
    if (!b) return { ok: false, fehler: "Buchung unbekannt." };
    if (b.storniert) return { ok: false, fehler: "Buchung bereits storniert." };
    if (String(grund || "").trim().length < 3) return { ok: false, fehler: "Storno ohne Begründung." };
    b.storniert = true; b.storno_grund = grund; b.storno_zeit = K().zeitBerlin(); b.storno_ereignis_id = K().neueEreignisId();
    var x = basis(b.storno_ereignis_id, "storno", b.storno_zeit, b.ausgabestelle_id);
    x.buchung_id = b.buchung_id; x.storno_von = b.buchung_id; x.gutschein_id = b.gutschein_id; x.rezept_id = null; x.papierkarte_id = b.papierkarte_id;
    x.haushalt_id = b.haushalt_id; x.periode_id = b.periode_id; x.weg = "lebensmittelkarte"; x.positionen = [{ artikel_id: b.artikel_id, menge: b.menge, einheit: "L" }]; x.demo = false;
    sichern(d); abgleichAnhaengen([x]);
    return { ok: true };
  }

  /* ---------- Wareneingang / Bestand an der Tankstelle ---------- */
  function bewegung(artId, delta, typ, hinweis, mengeNeu) {
    var d = laden(), jetzt = K().zeitBerlin(), eid = K().neueEreignisId();
    d.bewegungen.push({ ereignis_id: eid, typ: typ, zeit: jetzt, ausgabestelle_id: TANK, artikel_id: artId, delta: r3(delta), menge_neu: mengeNeu, hinweis: hinweis || null });
    sichern(d);
    var x = basis(eid, typ, jetzt, TANK);
    if (typ === "wareneingang") x.wareneingang_id = "FA-W-" + jetzt.slice(0, 10).replace(/-/g, "") + "-" + K().neueEreignisId().slice(5, 13);
    x.gutschein_id = null; x.papierkarte_id = null; x.haushalt_id = null; x.periode_id = null;
    x.positionen = [{ artikel_id: artId, menge: r3(delta), einheit: "L" }]; x.demo = false;
    abgleichAnhaengen([x]);
    return { zeit: jetzt };
  }
  function journal() {
    var d = laden(), liste = [];
    d.buchungen.filter(function (b) { return b.ausgabestelle_id === A.schicht.ast; }).forEach(function (b) {
      liste.push({ art: "kraftstoff", zeit: b.zeit, artikel_id: b.artikel_id, menge: b.menge, einheit: "L", buchung_id: b.buchung_id, storniert: !!b.storniert, hinweis: b.storniert ? b.storno_grund : null });
    });
    d.bewegungen.filter(function (w) { return w.ausgabestelle_id === A.schicht.ast; }).forEach(function (w) {
      liste.push({ art: w.typ === "wareneingang" ? "wareneingang" : "korrektur", zeit: w.zeit, artikel_id: w.artikel_id, menge: w.typ === "wareneingang" ? w.delta : w.menge_neu, einheit: "L", hinweis: w.hinweis });
    });
    return liste;
  }
  /* Für „Buchungen als PDF speichern“: eigene Kraftstoffbuchungen und -bewegungen mit ihren Ereigniskennungen */
  function exportListe() {
    var d = laden(), liste = [];
    d.buchungen.forEach(function (b) {
      liste.push({ art: "kraftstoff", zeit: b.zeit, artikel_id: b.artikel_id, menge: b.menge, buchung_id: b.buchung_id, ereignis_id: b.ereignis_id, ausgabestelle_id: b.ausgabestelle_id,
        storniert: !!b.storniert, storno_grund: b.storno_grund || null, storno_zeit: b.storno_zeit || null, storno_ereignis_id: b.storno_ereignis_id || null });
    });
    d.bewegungen.forEach(function (w) {
      liste.push({ art: w.typ === "wareneingang" ? "wareneingang" : "korrektur", zeit: w.zeit, artikel_id: w.artikel_id, menge: w.typ === "wareneingang" ? w.delta : w.menge_neu, ereignis_id: w.ereignis_id, ausgabestelle_id: w.ausgabestelle_id, hinweis: w.hinweis });
    });
    return liste;
  }
  function zuruecksetzen() { try { localStorage.removeItem(KRAFT_SPEICHER); } catch (e) { /* ohne Speicher */ } }

  window.FAKraftstoff = {
    init: function (api) { A = api; }, TANK: TANK, ENTFALLEN: ENTFALLEN, KARTE: KARTE, KARTENWORT: KARTENWORT, WOCHE_L: WOCHE_L,
    stammAnpassen: stammAnpassen, waehlbar: waehlbar, schichtGueltig: schichtGueltig, istTankstelle: istTankstelle, istKraftArtikel: istKraftArtikel,
    kartenEintrag: kartenEintrag, istKraftGutschein: istKraftGutschein, istKraftEintrag: istKraftEintrag, nachNeuBerechnen: nachNeuBerechnen,
    verbraucht: verbraucht, rest: rest, bestand: bestand, bestandMenge: bestandMenge, korbZeilen: korbZeilen, pruefeSumme: pruefeSumme,
    buchen: buchen, stornieren: stornieren, bewegung: bewegung, journal: journal, exportListe: exportListe, zuruecksetzen: zuruecksetzen, gsId: gsId
  };
})();
