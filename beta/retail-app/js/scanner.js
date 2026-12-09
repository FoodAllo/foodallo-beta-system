/* FoodAllo Retail App – Kamerascan (Strichcode Code 39 der Lebensmittelkarte, QR des Rezeptnachweises).
   1. BarcodeDetector des Browsers, aber nur mit Formaten, die getSupportedFormats() meldet (sonst Fehler oder keine Treffer).
   2. Rückfall zxing (js/vendor, lokal): wenn BarcodeDetector fehlt, Code 39 nicht kann oder ~2 s nichts findet.
      Je Bild abwechselnd: mittleres Querband (auch um ±3/5/8° gedreht), ganzes Bild, um 90° gedreht – Hybrid-/GlobalHistogram-Binarisierer,
      teils waagerecht nachgeschärft. Nur plausible Codes zählen (FAPK mit Prüfziffer, FA-V/FA-PK, Rezept-QR).
   Ergebnis wird normalisiert (Start-/Stoppzeichen * und Leerzeichen am Rand entfernt).
   3. Kamera (oeffneKamera): Hauptkamera hinten statt Ultraweitwinkel (Telefone mit mehreren Rückkameras, z. B. Samsung Galaxy),
      ca. 1920×1080, Dauerfokus nur, wenn die Kamera es meldet, Zoom 1× (Knopf für 1,5× und 2×). Kartenscan liest nur Strichcodes (Code 39/128),
      QR nur im Rezeptweg. */
(function (root) {
  "use strict";
  var WUNSCH = ["code_39", "code_128", "qr_code", "data_matrix", "ean_13"];
  var ZXING_DATEI = "js/vendor/zxing-library-0.23.0.min.js";
  var zxingLaden = null, leser = {}, cv = null, zxFormate = "alle";

  function normalisiere(t) { return String(t == null ? "" : t).replace(/^[\s*]+|[\s*]+$/g, ""); }
  /* Nur FoodAllo-Codes annehmen (alle Scanwege, alle Erkenner). Code 39 hat keine eigene Prüfziffer: Teilstücke („177“) und
     Moiré-Fehllesungen am Handybildschirm („F1PK147298 ZYZZ0877“) würden sonst als Treffer gelten.
     - Lebensmittelkarte: FAPK + 16 Ziffern bzw. FA-PK-AGS-NR-PZ, Prüfziffer ISO 7064 Mod 97-10 über den Kern (FAKern.papierkartenCode)
     - Gutschein: FA-V-JJJJMMTT-NNNNNN
     - Rezeptnachweis: FA-RXN1~… (Prüfung danach im Rezeptweg)
     Leerzeichen, Bindestriche und Kleinschreibung bei Kartencodes werden toleriert; alles andere wird verworfen. */
  function pzPruefen(ags, nr, pz) {
    var K = root.FAKern;
    if (K && typeof K.papierkartenCode === "function") { var c = K.papierkartenCode("FA-PK-" + ags + "-" + nr); return !!c && c.code_barcode === "FAPK" + ags + nr + pz; }
    var z = ags + nr, r = 0; for (var i = 0; i < z.length; i++) r = (r * 10 + Number(z[i])) % 97;
    return ("0" + (98 - (r * 100) % 97)).slice(-2) === pz;
  }
  /* Liefert den kanonischen Code (z. B. FAPK1472914090000177) oder null */
  function pruefeCode(t) {
    var s = String(t == null ? "" : t).trim();
    if (!s) return null;
    if (/^FA-RXN1~[^\s]+$/.test(s)) return s;
    var v = /^FA-V-(\d{8})-(\d{6})$/i.exec(s);
    if (v) return "FA-V-" + v[1] + "-" + v[2];
    var k = s.toUpperCase().replace(/[\s*-]/g, ""), m = /^FAPK(\d{8})(\d{6})(\d{2})$/.exec(k);
    if (m && pzPruefen(m[1], m[2], m[3])) return "FAPK" + m[1] + m[2] + m[3];
    return null;
  }
  function plausibel(t) { return pruefeCode(t) !== null; }

  function ladeZxing() {
    if (root.ZXing) return Promise.resolve(root.ZXing);
    if (zxingLaden) return zxingLaden;
    zxingLaden = new Promise(function (ok, fehler) {
      var s = document.createElement("script"); s.src = ZXING_DATEI; s.async = true;
      s.onload = function () { root.ZXing ? ok(root.ZXing) : fehler(new Error("zxing")); };
      s.onerror = function () { zxingLaden = null; fehler(new Error("zxing")); };
      document.head.appendChild(s);
    });
    return zxingLaden;
  }

  /* formate "1d": nur Strichcodes (Lebensmittelkarte, Gutschein) – schneller, keine QR-Suche je Bild; "alle": auch QR (Rezeptnachweis) */
  function zxLeser(formate) {
    var Z = root.ZXing; if (!Z) return null;
    var f = formate === "1d" ? "1d" : "alle";
    if (leser[f]) return leser[f];
    var h = new Map(), liste = [Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.CODE_128];
    if (f === "alle") liste.push(Z.BarcodeFormat.QR_CODE);
    h.set(Z.DecodeHintType.POSSIBLE_FORMATS, liste);
    h.set(Z.DecodeHintType.TRY_HARDER, true);
    leser[f] = new Z.MultiFormatReader(); leser[f].setHints(h);
    return leser[f];
  }

  /* Ausschnitt einer Quelle (Video, Bild, Canvas) in ein Arbeits-Canvas zeichnen. modus: "ganz" | "band" | "gedreht" */
  function zeichne(quelle, w, h, modus) {
    cv = cv || document.createElement("canvas");
    var max = 1280, sx = 0, sy = 0, sw = w, sh = h;
    // Querband in voller Auflösung (bis 1920 px), damit schmale Striche des Code 39 nicht weggerechnet werden
    if (modus === "band") { sh = Math.round(h * 0.4); sy = Math.round((h - sh) / 2); max = 1920; }
    if (modus === "gedreht") max = 1920;   // hochkant gehaltener Strichcode: ebenfalls volle Auflösung
    var f = Math.min(1, max / Math.max(sw, sh)), zw = Math.max(1, Math.round(sw * f)), zh = Math.max(1, Math.round(sh * f));
    var ctx = cv.getContext("2d", { willReadFrequently: true });
    var schraeg = /^band@(-?\d+)$/.exec(modus);
    if (schraeg) {
      // Querband aus dem um a Grad gedrehten Gesamtbild: gegen schräg gehaltene Karten mit flachem Strichcode (z. B. Druck A4)
      var a = Number(schraeg[1]) * Math.PI / 180, fg = Math.min(1, 1920 / w);
      cv.width = Math.round(w * fg); cv.height = Math.round(h * 0.4 * fg);
      ctx.save(); ctx.translate(cv.width / 2, cv.height / 2); ctx.rotate(a); ctx.drawImage(quelle, 0, 0, w, h, -w * fg / 2, -h * fg / 2, w * fg, h * fg); ctx.restore();
    } else if (modus === "gedreht") {
      cv.width = zh; cv.height = zw;
      ctx.save(); ctx.translate(zh, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(quelle, sx, sy, sw, sh, 0, 0, zw, zh); ctx.restore();
    } else { cv.width = zw; cv.height = zh; ctx.drawImage(quelle, sx, sy, sw, sh, 0, 0, zw, zh); }
    return ctx.getImageData(0, 0, cv.width, cv.height);
  }

  /* Waagerecht nachschärfen (gegen Unschärfe von Kamera und Bildschirm): l + 1,5·(2l − links − rechts) */
  function schaerfe(lum, w, h) {
    var o = new Uint8ClampedArray(lum.length);
    for (var y = 0; y < h; y++) { var z = y * w; o[z] = lum[z]; o[z + w - 1] = lum[z + w - 1];
      for (var x = 1; x < w - 1; x++) { var i = z + x; o[i] = lum[i] + 1.5 * (2 * lum[i] - lum[i - 1] - lum[i + 1]); } }
    return o;
  }
  function dekodiereBilddaten(bild, binarisierer, scharf) {
    var Z = root.ZXing, r = zxLeser(zxFormate); if (!r) return null;
    var d = bild.data, n = bild.width * bild.height, lum = new Uint8ClampedArray(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) lum[i] = (d[j] * 299 + d[j + 1] * 587 + d[j + 2] * 114) / 1000;
    if (scharf) lum = schaerfe(lum, bild.width, bild.height);
    try {
      var src = new Z.RGBLuminanceSource(lum, bild.width, bild.height);
      var bin = binarisierer === "global" ? new Z.GlobalHistogramBinarizer(src) : new Z.HybridBinarizer(src);
      var res = r.decodeWithState(new Z.BinaryBitmap(bin));
      return res ? pruefeCode(normalisiere(res.getText())) : null;
    } catch (e) { return null; } finally { try { r.reset(); } catch (e2) {} }
  }

  /* Waagerechte und senkrechte Versuche abwechselnd: die Groß-Anzeige der Customer App steht im Hochformat senkrecht
     (Strichcode ~14 cm lang) und soll genauso schnell gelesen werden wie die waagerechte Karte. */
  var VERSUCHE = [["band", "hybrid"], ["gedreht", "hybrid"], ["band", "hybrid", 1], ["gedreht", "hybrid", 1], ["band@-5", "hybrid", 1], ["ganz", "hybrid"],
    ["band@5", "hybrid", 1], ["gedreht", "global", 1], ["band", "global", 1], ["band@-3", "hybrid"], ["band@3", "hybrid"], ["band@-8", "hybrid", 1], ["band@8", "hybrid", 1], ["band", "global"], ["ganz", "hybrid", 1]];
  /* Ein Versuch (Index i) oder alle Versuche über eine Quelle; liefert Text oder null */
  function dekodiereQuelle(quelle, w, h, i, formate) {
    if (!root.ZXing || !w || !h) return null;
    zxFormate = formate || "alle";
    var liste = i == null ? VERSUCHE : [VERSUCHE[i % VERSUCHE.length]];
    for (var k = 0; k < liste.length; k++) { var t = dekodiereBilddaten(zeichne(quelle, w, h, liste[k][0]), liste[k][1], liste[k][2]); if (t) return t; }
    return null;
  }

  /* Promise mit Zeitlimit: hängende Browser-Aufrufe (getSupportedFormats, detect) blockieren den Scan nicht */
  function mitFrist(p, ms) {
    return new Promise(function (ok, fehler) {
      var t = setTimeout(function () { fehler(new Error("Zeitlimit")); }, ms);
      Promise.resolve(p).then(function (x) { clearTimeout(t); ok(x); }, function (e) { clearTimeout(t); fehler(e); });
    });
  }
  function nativerDetektor(formate1d) {
    if (!("BarcodeDetector" in root) || typeof root.BarcodeDetector !== "function") return Promise.resolve({ d: null, grund: "kein Browser-Detektor" });
    var BD = root.BarcodeDetector, wunsch = formate1d ? ["code_39", "code_128"] : WUNSCH;
    var formate;
    try { formate = typeof BD.getSupportedFormats === "function" ? mitFrist(BD.getSupportedFormats(), 1500) : Promise.resolve(wunsch); }
    catch (e) { return Promise.resolve({ d: null, grund: "Browser-Erkennung fehlerhaft" }); }
    return formate.then(function (f) {
      var nutz = wunsch.filter(function (x) { return (f || []).indexOf(x) >= 0; });
      if (root.console) console.info("FAScanner: BarcodeDetector-Formate", f);
      if (nutz.indexOf("code_39") < 0) return { d: null, grund: "Browser ohne Code 39" };   // -> zxing
      return { d: new BD({ formats: nutz }), grund: "" };
    }).catch(function () { return { d: null, grund: "Browser-Erkennung fehlerhaft" }; });
  }

  /* Laufender Scan auf einem <video>. treffer(code) genau einmal, und nur mit geprüftem Code, der BESTAETIGUNG-mal hintereinander
     gleich gelesen wurde (gleich, von welchem Erkenner). Ungeprüftes wird still verworfen, der Scan läuft weiter, ins Eingabefeld
     kommt nichts davon. Liefert der Browser-Detektor Ungeprüftes, wird zxing sofort zugeschaltet. Rückgabe: stop() */
  var BESTAETIGUNG = 2;
  /* opts.formate: "1d" (Lebensmittelkarte/Gutschein, Standard) oder "alle" (Rezeptnachweis mit QR) */
  var NATIV_FRIST = 800, ZX_NACH = 1500;
  function starte(video, treffer, status, opts) {
    opts = opts || {}; var formate = opts.formate === "alle" ? "alle" : "1d";
    var aktiv = true, nativ = null, nativFehler = 0, beginn = Date.now(), runde = 0, zxBereit = false, zxSofort = false;
    var kandidat = null, gleich = 0, verworfen = 0;
    status = status || function () {};
    var erkennung = "";
    function melde(e) { if (e !== erkennung) { erkennung = e; status("erkennung", e); } }
    nativerDetektor(formate === "1d").then(function (r) { if (!aktiv) return; nativ = r.d; melde(r.d ? "Browser (Code 39)" : "zxing (" + r.grund + ")"); });
    function zx() { if (zxBereit) return; ladeZxing().then(function () { zxBereit = true; }).catch(function () { status("zxing-fehlt"); }); }
    zx();
    /* Rohtext eines Erkenners prüfen und zählen; true, wenn bestätigt und abgegeben */
    function lies(roh) {
      if (!aktiv || roh == null || roh === "") return false;
      var c = pruefeCode(normalisiere(roh));
      if (!c) { verworfen++; status("verworfen", verworfen); return false; }
      if (c === kandidat) gleich++; else { kandidat = c; gleich = 1; }
      if (gleich < BESTAETIGUNG) return false;
      aktiv = false; treffer(c); return true;
    }
    function tick() {
      if (!aktiv) return;
      var w = video.videoWidth, h = video.videoHeight;
      if (video.readyState < 2 || !w) return setTimeout(tick, 200);
      var p = nativ ? mitFrist(nativ.detect(video), NATIV_FRIST).then(function (c) {
        var roh = null;
        for (var k = 0; c && k < c.length; k++) { if (pruefeCode(normalisiere(c[k].rawValue))) return c[k].rawValue; roh = c[k].rawValue; }
        if (roh != null) zxSofort = true;          // Browser liest etwas Ungeprüftes (z. B. Moiré): zxing sofort mitlaufen lassen
        return roh; }).catch(function () { nativFehler++; if (nativFehler >= 5) { nativ = null; melde("zxing (Browser-Erkennung fehlerhaft)"); } return null; }) : Promise.resolve(null);
      p.then(function (t) {
        if (lies(t)) return;
        if (!aktiv) return;
        // zxing läuft immer mit, sobald der Browser-Detektor fehlt, Ungeprüftes liefert oder ZX_NACH ms lang nichts findet (z. B. Samsung Internet)
        if (zxBereit && (!nativ || zxSofort || Date.now() - beginn > ZX_NACH)) { if (nativ) melde("Browser + zxing"); var zt = dekodiereQuelle(video, w, h, runde, formate); if (!zt) runde++; if (lies(zt)) return; }   // nach einem Treffer denselben Versuch wiederholen (Bestätigung)
        setTimeout(tick, nativ ? 100 : 50);
      });
    }
    tick();
    return function stop() { aktiv = false; };
  }

  /* ---------- Kamera wählen und öffnen ---------- */
  var NEBENKAMERA = /ultra|wide[\s-]?angle|weitwinkel|0[.,]5\s*x?\b|\btele|makro|macro|depth|tiefe|infra|\bir\b|\btof\b/i;
  var RUECKSEITE = /back|rear|environment|rück|rueck|hinten|world/i;
  /* Aus enumerateDevices() die Hauptkamera hinten wählen. Rückgabe deviceId oder null (dann bleibt facingMode environment).
     - nur Kameras mit Rückseiten-Bezeichnung (Android: "camera2 0, facing back"), ohne Ultraweitwinkel/Tele/Makro/Tiefe
     - bei Android-Bezeichnungen "camera2 N": kleinstes N (camera2 0 ist die Hauptkamera; weitere Rückkameras haben höhere N)
     - ohne Bezeichnungen (vor der Freigabe) oder ohne eindeutige Rückkamera: null */
  function waehleRueckkamera(geraete) {
    var v = (geraete || []).filter(function (d) { return d && d.kind === "videoinput" && d.deviceId; });
    var hinten = v.filter(function (d) { return RUECKSEITE.test(d.label || ""); });
    if (!hinten.length) return null;
    var haupt = hinten.filter(function (d) { return !NEBENKAMERA.test(d.label || ""); });
    if (!haupt.length) haupt = hinten;
    function nr(d) { var m = /camera2\s+(\d+)/i.exec(d.label || ""); return m ? Number(m[1]) : 1e6; }
    haupt = haupt.slice().sort(function (a, b) { return nr(a) - nr(b); });
    return haupt[0].deviceId;
  }
  function rueckkameras(geraete) {
    return (geraete || []).filter(function (d) { return d && d.kind === "videoinput" && d.deviceId && !/front|user|vorne|facing front/i.test(d.label || ""); });
  }
  var AUFLOESUNG = { width: { ideal: 1920 }, height: { ideal: 1080 } }, ZOOM_ZIEL = 1;   // Zoom 1×: lange Strichcodes (Groß-Anzeige ~14 cm) werden nicht abgeschnitten; Zoom-Knopf optional
  function videoVorgabe(deviceId) {
    var v = { width: AUFLOESUNG.width, height: AUFLOESUNG.height };
    if (deviceId) v.deviceId = { exact: deviceId }; else v.facingMode = { ideal: "environment" };
    return { audio: false, video: v };
  }
  /* Dauerfokus und Zoom nur, wenn getCapabilities() sie meldet. zoom: gewünschter Faktor (Standard 1×), begrenzt auf min/max. */
  function kameraEinstellen(spur, zoom) {
    var kann = {}, extra = {};
    try { kann = spur && typeof spur.getCapabilities === "function" ? (spur.getCapabilities() || {}) : {}; } catch (e) { kann = {}; }
    if (Array.isArray(kann.focusMode) && kann.focusMode.indexOf("continuous") >= 0) extra.focusMode = "continuous";
    if (kann.zoom && typeof kann.zoom.max === "number" && kann.zoom.max > 1) {
      var z = zoom == null ? ZOOM_ZIEL : zoom;
      extra.zoom = Math.max(kann.zoom.min || 1, Math.min(z, kann.zoom.max));
    }
    if ((extra.focusMode || extra.zoom) && spur && typeof spur.applyConstraints === "function") {
      try { var p = spur.applyConstraints({ advanced: [extra] }); if (p && p.catch) p.catch(function () {}); } catch (e) { /* Kamera ohne diese Einstellung */ }
    }
    return { kann: kann, extra: extra };
  }
  /* Kamera öffnen: zuerst facingMode environment (gibt die Freigabe und die Bezeichnungen), dann – wenn eine andere Rückkamera die
     Hauptkamera ist – auf diese wechseln. opts.deviceId: gewünschte Kamera (z. B. vom Knopf „Kamera wechseln“ oder gespeichert).
     Rückgabe Promise { strom, spur, extra, kann, geraete, deviceId }. Fehler (keine Freigabe, keine Kamera) werden weitergereicht. */
  function oeffneKamera(opts) {
    opts = opts || {};
    var md = root.navigator && root.navigator.mediaDevices;
    if (!md || typeof md.getUserMedia !== "function") return Promise.reject(new Error("keine Kamera"));
    function auf(id) { return md.getUserMedia(videoVorgabe(id)); }
    function liste() { return typeof md.enumerateDevices === "function" ? md.enumerateDevices().catch(function () { return []; }) : Promise.resolve([]); }
    function fertig(strom, geraete) {
      var spur = strom.getVideoTracks()[0], e = kameraEinstellen(spur, opts.zoom), s = {};
      try { s = spur && spur.getSettings ? spur.getSettings() || {} : {}; } catch (x) { s = {}; }
      return { strom: strom, spur: spur, extra: e.extra, kann: e.kann, geraete: geraete || [], deviceId: s.deviceId || opts.deviceId || null };
    }
    var start = opts.deviceId ? auf(opts.deviceId).catch(function () { return auf(null); }) : auf(null);
    return start.then(function (strom) {
      return liste().then(function (geraete) {
        if (opts.deviceId) return fertig(strom, geraete);
        var spur = strom.getVideoTracks()[0], jetzt = null;
        try { jetzt = spur && spur.getSettings ? (spur.getSettings() || {}).deviceId : null; } catch (x) { jetzt = null; }
        var ziel = waehleRueckkamera(geraete);
        if (!ziel || ziel === jetzt) return fertig(strom, geraete);
        // Auf die Hauptkamera wechseln. Android kann meist nur eine Kamera gleichzeitig öffnen: erst schließen, dann neu öffnen.
        strom.getTracks().forEach(function (t) { t.stop(); });
        return auf(ziel).then(function (s2) { return fertig(s2, geraete); }, function () { return auf(null).then(function (s3) { return fertig(s3, geraete); }); });
      });
    });
  }

  root.FAScanner = { starte: starte, oeffneKamera: oeffneKamera, waehleRueckkamera: waehleRueckkamera, rueckkameras: rueckkameras, kameraEinstellen: kameraEinstellen, videoVorgabe: videoVorgabe, ZOOM_ZIEL: ZOOM_ZIEL, normalisiere: normalisiere, plausibel: plausibel, pruefeCode: pruefeCode, BESTAETIGUNG: BESTAETIGUNG, ladeZxing: ladeZxing, dekodiereQuelle: dekodiereQuelle, VERSUCHE: VERSUCHE.length };
})(typeof self !== "undefined" ? self : this);
