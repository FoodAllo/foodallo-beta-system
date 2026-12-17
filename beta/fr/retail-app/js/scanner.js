/* FoodAllo Retail App (English) – barcode scanner (camera, BarcodeDetector with zxing fallback). */
(function (root) {
  "use strict";
  var WUNSCH = ["code_39", "code_128", "qr_code", "data_matrix", "ean_13"];
  var ZXING_DATEI = "js/vendor/zxing-library-0.23.0.min.js";
  var zxingLaden = null, leser = {}, cv = null, zxFormate = "alle";

  function normalisiere(t) { return String(t == null ? "" : t).replace(/^[\s*]+|[\s*]+$/g, ""); }

  function pzPruefen(ags, nr, pz) {
    var K = root.FAKern;
    if (K && typeof K.papierkartenCode === "function") { var c = K.papierkartenCode("FA-PK-" + ags + "-" + nr); return !!c && c.code_barcode === "FAPK" + ags + nr + pz; }
    var z = ags + nr, r = 0; for (var i = 0; i < z.length; i++) r = (r * 10 + Number(z[i])) % 97;
    return ("0" + (98 - (r * 100) % 97)).slice(-2) === pz;
  }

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

  function zeichne(quelle, w, h, modus) {
    cv = cv || document.createElement("canvas");
    var max = 1280, sx = 0, sy = 0, sw = w, sh = h;

    if (modus === "band") { sh = Math.round(h * 0.4); sy = Math.round((h - sh) / 2); max = 1920; }
    if (modus === "gedreht") max = 1920;
    var f = Math.min(1, max / Math.max(sw, sh)), zw = Math.max(1, Math.round(sw * f)), zh = Math.max(1, Math.round(sh * f));
    var ctx = cv.getContext("2d", { willReadFrequently: true });
    var schraeg = /^band@(-?\d+)$/.exec(modus);
    if (schraeg) {

      var a = Number(schraeg[1]) * Math.PI / 180, fg = Math.min(1, 1920 / w);
      cv.width = Math.round(w * fg); cv.height = Math.round(h * 0.4 * fg);
      ctx.save(); ctx.translate(cv.width / 2, cv.height / 2); ctx.rotate(a); ctx.drawImage(quelle, 0, 0, w, h, -w * fg / 2, -h * fg / 2, w * fg, h * fg); ctx.restore();
    } else if (modus === "gedreht") {
      cv.width = zh; cv.height = zw;
      ctx.save(); ctx.translate(zh, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(quelle, sx, sy, sw, sh, 0, 0, zw, zh); ctx.restore();
    } else { cv.width = zw; cv.height = zh; ctx.drawImage(quelle, sx, sy, sw, sh, 0, 0, zw, zh); }
    return ctx.getImageData(0, 0, cv.width, cv.height);
  }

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

  var VERSUCHE = [["band", "hybrid"], ["gedreht", "hybrid"], ["band", "hybrid", 1], ["gedreht", "hybrid", 1], ["band@-5", "hybrid", 1], ["ganz", "hybrid"],
    ["band@5", "hybrid", 1], ["gedreht", "global", 1], ["band", "global", 1], ["band@-3", "hybrid"], ["band@3", "hybrid"], ["band@-8", "hybrid", 1], ["band@8", "hybrid", 1], ["band", "global"], ["ganz", "hybrid", 1]];

  function dekodiereQuelle(quelle, w, h, i, formate) {
    if (!root.ZXing || !w || !h) return null;
    zxFormate = formate || "alle";
    var liste = i == null ? VERSUCHE : [VERSUCHE[i % VERSUCHE.length]];
    for (var k = 0; k < liste.length; k++) { var t = dekodiereBilddaten(zeichne(quelle, w, h, liste[k][0]), liste[k][1], liste[k][2]); if (t) return t; }
    return null;
  }

  function mitFrist(p, ms) {
    return new Promise(function (ok, fehler) {
      var t = setTimeout(function () { fehler(new Error("timeout")); }, ms);
      Promise.resolve(p).then(function (x) { clearTimeout(t); ok(x); }, function (e) { clearTimeout(t); fehler(e); });
    });
  }
  function nativerDetektor(formate1d) {
    if (!("BarcodeDetector" in root) || typeof root.BarcodeDetector !== "function") return Promise.resolve({ d: null, grund: "pas de détecteur du navigateur" });
    var BD = root.BarcodeDetector, wunsch = formate1d ? ["code_39", "code_128"] : WUNSCH;
    var formate;
    try { formate = typeof BD.getSupportedFormats === "function" ? mitFrist(BD.getSupportedFormats(), 1500) : Promise.resolve(wunsch); }
    catch (e) { return Promise.resolve({ d: null, grund: "reconnaissance du navigateur défectueuse" }); }
    return formate.then(function (f) {
      var nutz = wunsch.filter(function (x) { return (f || []).indexOf(x) >= 0; });
      if (root.console) console.info("FAScanner : formats BarcodeDetector", f);
      if (nutz.indexOf("code_39") < 0) return { d: null, grund: "navigateur sans Code 39" };
      return { d: new BD({ formats: nutz }), grund: "" };
    }).catch(function () { return { d: null, grund: "reconnaissance du navigateur défectueuse" }; });
  }

  var BESTAETIGUNG = 2;

  var NATIV_FRIST = 800, ZX_NACH = 1500;
  function starte(video, treffer, status, opts) {
    opts = opts || {}; var formate = opts.formate === "alle" ? "alle" : "1d";
    var aktiv = true, nativ = null, nativFehler = 0, beginn = Date.now(), runde = 0, zxBereit = false, zxSofort = false;
    var kandidat = null, gleich = 0, verworfen = 0;
    status = status || function () {};
    var erkennung = "";
    function melde(e) { if (e !== erkennung) { erkennung = e; status("erkennung", e); } }
    nativerDetektor(formate === "1d").then(function (r) { if (!aktiv) return; nativ = r.d; melde(r.d ? "navigateur (Code 39)" : "zxing (" + r.grund + ")"); });
    function zx() { if (zxBereit) return; ladeZxing().then(function () { zxBereit = true; }).catch(function () { status("zxing-fehlt"); }); }
    zx();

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
        if (roh != null) zxSofort = true;
        return roh; }).catch(function () { nativFehler++; if (nativFehler >= 5) { nativ = null; melde("zxing (reconnaissance du navigateur défectueuse)"); } return null; }) : Promise.resolve(null);
      p.then(function (t) {
        if (lies(t)) return;
        if (!aktiv) return;

        if (zxBereit && (!nativ || zxSofort || Date.now() - beginn > ZX_NACH)) { if (nativ) melde("navigateur + zxing"); var zt = dekodiereQuelle(video, w, h, runde, formate); if (!zt) runde++; if (lies(zt)) return; }
        setTimeout(tick, nativ ? 100 : 50);
      });
    }
    tick();
    return function stop() { aktiv = false; };
  }

  var NEBENKAMERA = /ultra|wide[\s-]?angle|weitwinkel|0[.,]5\s*x?\b|\btele|makro|macro|depth|tiefe|infra|\bir\b|\btof\b/i;
  var RUECKSEITE = /back|rear|environment|r\u00fcck|rueck|hinten|world/i;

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
  var AUFLOESUNG = { width: { ideal: 1920 }, height: { ideal: 1080 } }, ZOOM_ZIEL = 1;
  function videoVorgabe(deviceId) {
    var v = { width: AUFLOESUNG.width, height: AUFLOESUNG.height };
    if (deviceId) v.deviceId = { exact: deviceId }; else v.facingMode = { ideal: "environment" };
    return { audio: false, video: v };
  }

  function kameraEinstellen(spur, zoom) {
    var kann = {}, extra = {};
    try { kann = spur && typeof spur.getCapabilities === "function" ? (spur.getCapabilities() || {}) : {}; } catch (e) { kann = {}; }
    if (Array.isArray(kann.focusMode) && kann.focusMode.indexOf("continuous") >= 0) extra.focusMode = "continuous";
    if (kann.zoom && typeof kann.zoom.max === "number" && kann.zoom.max > 1) {
      var z = zoom == null ? ZOOM_ZIEL : zoom;
      extra.zoom = Math.max(kann.zoom.min || 1, Math.min(z, kann.zoom.max));
    }
    if ((extra.focusMode || extra.zoom) && spur && typeof spur.applyConstraints === "function") {
      try { var p = spur.applyConstraints({ advanced: [extra] }); if (p && p.catch) p.catch(function () {}); } catch (e) {   }
    }
    return { kann: kann, extra: extra };
  }

  function oeffneKamera(opts) {
    opts = opts || {};
    var md = root.navigator && root.navigator.mediaDevices;
    if (!md || typeof md.getUserMedia !== "function") return Promise.reject(new Error("pas de caméra"));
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

        strom.getTracks().forEach(function (t) { t.stop(); });
        return auf(ziel).then(function (s2) { return fertig(s2, geraete); }, function () { return auf(null).then(function (s3) { return fertig(s3, geraete); }); });
      });
    });
  }

  root.FAScanner = { starte: starte, oeffneKamera: oeffneKamera, waehleRueckkamera: waehleRueckkamera, rueckkameras: rueckkameras, kameraEinstellen: kameraEinstellen, videoVorgabe: videoVorgabe, ZOOM_ZIEL: ZOOM_ZIEL, normalisiere: normalisiere, plausibel: plausibel, pruefeCode: pruefeCode, BESTAETIGUNG: BESTAETIGUNG, ladeZxing: ladeZxing, dekodiereQuelle: dekodiereQuelle, VERSUCHE: VERSUCHE.length };
})(typeof self !== "undefined" ? self : this);
