/* FoodAllo - small PDF writer (browser only, no third-party library, no server).
   Creates an A4 PDF with a title, header lines and a table (page breaks, header row on every page, page numbers).
   Latin text (German, English, French): real text with Helvetica (WinAnsi), searchable and copyable.
   Other scripts (Ukrainian, Arabic) and right-to-left pages: the pages are drawn with the font of the device (canvas; Arabic with joined
   letters, right to left) and placed as an image in the PDF. The download always has the type application/pdf and the extension .pdf. */
(function (g) {
  "use strict";
  var PB = 595.28, PH = 841.89;   // A4 in pt
  var WR = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,761,556,0,222,556,333,1000,556,556,333,1000,667,333,1000,0,611,0,0,222,222,333,333,350,556,1000,333,1000,500,333,944,0,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500];
  var WB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,761,556,0,278,556,500,1000,556,556,333,1000,667,333,1000,0,611,0,0,278,278,500,500,350,556,1000,333,1000,556,333,944,0,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556];
  var CP1252 = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B,
    0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99,
    0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };

  /* characters to WinAnsi (cp1252); null if a character cannot be shown */
  function winAnsi(s) {
    var o = "";
    s = String(s).replace(/\u00a0|\u202f/g, " ").replace(/[\u200e\u200f\u2066-\u2069]/g, "");
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c === 10 || c === 13 || c === 9) { o += " "; continue; }
      if (c >= 32 && c < 127) o += s.charAt(i);
      else if (c >= 0xA0 && c <= 0xFF) o += s.charAt(i);
      else if (CP1252[c]) o += String.fromCharCode(CP1252[c]);
      else return null;
    }
    return o;
  }
  function nurLatein(liste) { for (var i = 0; i < liste.length; i++) if (winAnsi(liste[i]) === null) return false; return true; }
  function breiteWin(s, fett, pt) {
    var w = fett ? WB : WR, sum = 0;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); sum += (c >= 32 && w[c - 32]) ? w[c - 32] : 556; }
    return sum * pt / 1000;
  }

  /* line breaking: by words, overlong words by characters */
  function umbrechen(text, maxB, mess) {
    var out = [], zeilen = String(text == null ? "" : text).split(/\r?\n/);
    zeilen.forEach(function (z) {
      var woerter = z.split(/\s+/).filter(function (x) { return x !== ""; }), cur = "";
      if (!woerter.length) { out.push(""); return; }
      woerter.forEach(function (w) {
        var probe = cur ? cur + " " + w : w;
        if (mess(probe) <= maxB) { cur = probe; return; }
        if (cur) { out.push(cur); cur = ""; }
        while (mess(w) > maxB && w.length > 1) {
          var n = w.length;
          while (n > 1 && mess(w.slice(0, n)) > maxB) n--;
          out.push(w.slice(0, n)); w = w.slice(n);
        }
        cur = w;
      });
      if (cur) out.push(cur);
    });
    return out;
  }

  /* page layout: returns pages with drawing commands (y from the top, in pt) */
  function seiten(opt, mess) {
    var R = 42, T = 46, Bo = 52, inner = PB - 2 * R, rtl = !!opt.rtl;
    var sp = opt.spalten, sum = 0; sp.forEach(function (c) { sum += c.b; });
    var x = 0, cols = sp.map(function (c) { var w = inner * c.b / sum, o = { l: R + x, w: w, c: c }; x += w; return o; });
    if (rtl) cols.forEach(function (o) { o.l = R + inner - (o.l - R) - o.w; });
    var PADX = 3, PADY = 3.2, LH = 11.4, ST = 9;
    var all = [], pg = null, y = 0;
    function neu() { pg = { ops: [] }; all.push(pg); y = T; }
    function text(s, xx, yy, pt, fett, ausr) { pg.ops.push({ t: "text", s: s, x: xx, y: yy, pt: pt, b: !!fett, a: ausr }); }
    function linie(y1, w, grau) { pg.ops.push({ t: "line", x1: R, x2: PB - R, y: y1, w: w, g: !!grau }); }
    function zelle(o, zeilen, y0, fett) {
      var ende = o.c.a === "r";   // "r": align at the end of the line (numbers), otherwise at the start
      var links = rtl ? ende : !ende;   // in right-to-left text the start is on the right
      zeilen.forEach(function (z, i) {
        text(z, links ? o.l + PADX : o.l + o.w - PADX, y0 + PADY + ST + i * LH - 1.5, ST, fett, links ? "l" : "r");
      });
    }
    function kopfzeile() {
      var hs = cols.map(function (o) { return umbrechen(o.c.t, o.w - 2 * PADX, function (s) { return mess(s, true, ST); }); });
      var n = Math.max.apply(null, hs.map(function (h) { return h.length; })), h = n * LH + 2 * PADY;
      cols.forEach(function (o, i) { zelle(o, hs[i], y, true); });
      linie(y + h, 0.9); y += h;
    }
    neu();
    // title block
    (opt.titel ? umbrechen(opt.titel, inner, function (s) { return mess(s, true, 15); }) : []).forEach(function (z) {
      text(z, rtl ? PB - R : R, y + 15, 15, true, rtl ? "r" : "l"); y += 19;
    });
    y += 3;
    (opt.kopf || []).forEach(function (k) {
      umbrechen(k, inner, function (s) { return mess(s, false, ST); }).forEach(function (z) { text(z, rtl ? PB - R : R, y + ST, ST, false, rtl ? "r" : "l"); y += LH; });
    });
    y += 8;
    kopfzeile();
    opt.zeilen.forEach(function (zeile) {
      var zs = cols.map(function (o, i) { return umbrechen(zeile[i], o.w - 2 * PADX, function (s) { return mess(s, false, ST); }); });
      var n = Math.max.apply(null, zs.map(function (z) { return z.length; })), h = n * LH + 2 * PADY;
      if (y + h > PH - Bo) { neu(); kopfzeile(); }
      cols.forEach(function (o, i) { zelle(o, zs[i], y, false); });
      linie(y + h, 0.3, true); y += h;
    });
    if (opt.schluss) {
      var fz = []; opt.schluss.forEach(function (k) { umbrechen(k, inner, function (s) { return mess(s, false, ST); }).forEach(function (z) { fz.push(z); }); });
      if (y + 14 + fz.length * LH > PH - Bo) neu();
      y += 14; fz.forEach(function (z) { text(z, rtl ? PB - R : R, y + ST, ST, false, rtl ? "r" : "l"); y += LH; });
    }
    all.forEach(function (p, i) {
      pg = p;
      var s = String(opt.seite || "{n} / {m}").replace("{n}", String(i + 1)).replace("{m}", String(all.length));
      text(s, rtl ? R : PB - R, PH - 30, 8, false, rtl ? "l" : "r");
      var fuss = opt.fuss || "";
      if (fuss) text(fuss, rtl ? PB - R : R, PH - 30, 8, false, rtl ? "r" : "l");
    });
    return all;
  }

  /* ---------- PDF bytes ---------- */
  function Writer() { this.teile = []; this.laenge = 0; this.offsets = []; }
  Writer.prototype.add = function (x) {
    var b;
    if (typeof x === "string") { b = new Uint8Array(x.length); for (var i = 0; i < x.length; i++) b[i] = x.charCodeAt(i) & 255; } else b = x;
    this.teile.push(b); this.laenge += b.length;
  };
  Writer.prototype.obj = function (n, kopf, strom) {
    this.offsets[n] = this.laenge;
    this.add(n + " 0 obj\n");
    if (strom) { this.add(kopf + " /Length " + strom.length + " >>\nstream\n"); this.add(strom); this.add("\nendstream\nendobj\n"); }
    else this.add(kopf + "\nendobj\n");
  };
  Writer.prototype.ende = function (root, info) {
    var xref = this.laenge, n = this.offsets.length;
    var s = "xref\n0 " + n + "\n0000000000 65535 f \n";
    for (var i = 1; i < n; i++) s += ("0000000000" + this.offsets[i]).slice(-10) + " 00000 n \n";
    s += "trailer\n<< /Size " + n + " /Root " + root + " 0 R /Info " + info + " 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
    this.add(s);
    var out = new Uint8Array(this.laenge), p = 0;
    this.teile.forEach(function (t) { out.set(t, p); p += t.length; });
    return out;
  };
  function hex(s) { var o = "<"; for (var i = 0; i < s.length; i++) o += ("0" + (s.charCodeAt(i) & 255).toString(16)).slice(-2); return o + ">"; }
  function utf16(s) { var o = "<FEFF"; for (var i = 0; i < s.length; i++) o += ("000" + s.charCodeAt(i).toString(16)).slice(-4); return o + ">"; }
  function zahl(n) { return (Math.round(n * 100) / 100).toString(); }
  function pdfDatum() {
    var d = new Date(), z = function (n) { return (n < 10 ? "0" : "") + n; };
    return "D:" + d.getUTCFullYear() + z(d.getUTCMonth() + 1) + z(d.getUTCDate()) + z(d.getUTCHours()) + z(d.getUTCMinutes()) + z(d.getUTCSeconds()) + "Z";
  }

  function textPdf(opt) {
    var all = seiten(opt, function (s, fett, pt) { return breiteWin(winAnsi(s) || "", fett, pt); });
    var w = new Writer(); w.add("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
    w.obj(1, "<< /Type /Cat" + "alog /Pages 2 0 R /Lang " + hex(opt.sprache || "de") + " >>");
    var kids = []; for (var i = 0; i < all.length; i++) kids.push((6 + i * 2) + " 0 R");
    w.obj(2, "<< /Type /Pages /Count " + all.length + " /Kids [" + kids.join(" ") + "] >>");
    w.obj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    w.obj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    w.obj(5, "<< /Title " + utf16(opt.titel || "") + " /Producer " + hex("FoodAllo") + " /CreationDate (" + pdfDatum() + ") >>");
    all.forEach(function (p, i) {
      var c = "";
      p.ops.forEach(function (o) {
        if (o.t === "line") c += (o.g ? "0.6 G " : "0 G ") + zahl(o.w) + " w " + zahl(o.x1) + " " + zahl(PH - o.y) + " m " + zahl(o.x2) + " " + zahl(PH - o.y) + " l S\n";
        else {
          var s = winAnsi(o.s); if (s === null || s === "") return;
          var bw = breiteWin(s, o.b, o.pt), x = o.a === "r" ? o.x - bw : o.x;
          c += "BT /" + (o.b ? "F2" : "F1") + " " + o.pt + " Tf 0 g " + zahl(x) + " " + zahl(PH - o.y) + " Td " + hex(s) + " Tj ET\n";
        }
      });
      w.obj(6 + i * 2, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + zahl(PB) + " " + zahl(PH) + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + (7 + i * 2) + " 0 R >>");
      w.obj(7 + i * 2, "<<", c);
    });
    return w.ende(1, 5);
  }

  function rasterPdf(opt) {
    var S = 150 / 72, FAMILIE = "'Noto Sans','Noto Sans Arabic','Segoe UI',Roboto,'Helvetica Neue',Arial,'DejaVu Sans',sans-serif";
    var cv = document.createElement("canvas"), cx = cv.getContext("2d");
    cv.width = Math.round(PB * S); cv.height = Math.round(PH * S);
    function font(fett, pt) { return (fett ? "bold " : "") + (pt * S) + "px " + FAMILIE; }
    var all = seiten(opt, function (s, fett, pt) { cx.font = font(fett, pt); cx.direction = opt.rtl ? "rtl" : "ltr"; return cx.measureText(s).width / S; });
    var w = new Writer(); w.add("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
    w.obj(1, "<< /Type /Cat" + "alog /Pages 2 0 R /Lang " + hex(opt.sprache || "en") + " >>");
    var kids = []; for (var i = 0; i < all.length; i++) kids.push((4 + i * 3) + " 0 R");
    w.obj(2, "<< /Type /Pages /Count " + all.length + " /Kids [" + kids.join(" ") + "] >>");
    w.obj(3, "<< /Title " + utf16(opt.titel || "") + " /Producer " + hex("FoodAllo") + " /CreationDate (" + pdfDatum() + ") >>");
    all.forEach(function (p, i) {
      cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
      cx.textBaseline = "alphabetic";
      p.ops.forEach(function (o) {
        if (o.t === "line") { cx.strokeStyle = o.g ? "#999" : "#000"; cx.lineWidth = Math.max(1, o.w * S); cx.beginPath(); cx.moveTo(o.x1 * S, o.y * S); cx.lineTo(o.x2 * S, o.y * S); cx.stroke(); }
        else { cx.font = font(o.b, o.pt); cx.fillStyle = "#000"; cx.direction = opt.rtl ? "rtl" : "ltr"; cx.textAlign = o.a === "r" ? "right" : "left"; cx.fillText(o.s, o.x * S, o.y * S); }
      });
      var b64 = cv.toDataURL("image/jpeg", 0.86).split(",")[1], bin = atob(b64), jpg = new Uint8Array(bin.length);
      for (var k = 0; k < bin.length; k++) jpg[k] = bin.charCodeAt(k);
      var base = 4 + i * 3;
      w.obj(base, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + zahl(PB) + " " + zahl(PH) + "] /Resources << /XObject << /Im0 " + (base + 2) + " 0 R >> >> /Contents " + (base + 1) + " 0 R >>");
      w.obj(base + 1, "<<", "q " + zahl(PB) + " 0 0 " + zahl(PH) + " 0 0 cm /Im0 Do Q");
      w.obj(base + 2, "<< /Type /XObject /Subtype /Image /Width " + cv.width + " /Height " + cv.height + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode", jpg);
    });
    return w.ende(1, 3);
  }

  /* opt: { titel, kopf:[lines], spalten:[{t, b (relative width), a:"r" for end-aligned}], zeilen:[[cells]], schluss:[lines], fuss, seite:"Сторінка {n} з {m}", rtl, sprache } */
  function bytes(opt) {
    var alle = [opt.titel || "", opt.fuss || "", opt.seite || ""].concat(opt.kopf || [], opt.schluss || []);
    opt.spalten.forEach(function (c) { alle.push(c.t); });
    opt.zeilen.forEach(function (z) { z.forEach(function (c) { alle.push(c); }); });
    return (!opt.rtl && nurLatein(alle)) ? textPdf(opt) : rasterPdf(opt);
  }
  function erstellen(opt) { return new Blob([bytes(opt)], { type: "application/pdf" }); }

  /* download with the extension .pdf and the type application/pdf */
  function speichern(blob, name) {
    name = String(name || "foodallo").replace(/\.[A-Za-z0-9]+$/, "").replace(/[^A-Za-z0-9._-]+/g, "-") + ".pdf";
    var a = document.createElement("a"), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; a.type = "application/pdf"; a.rel = "noopener"; a.style.display = "none";
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 4000);
    g.__FA_LETZTE_PDF = { name: name, groesse: blob.size, typ: blob.type };
    return name;
  }
  g.FAPdf = { bytes: bytes, erstellen: erstellen, speichern: speichern, nurLatein: nurLatein };
})(window);
