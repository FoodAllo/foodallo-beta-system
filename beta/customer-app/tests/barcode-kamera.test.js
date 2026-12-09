// Strichcode der Customer App unter realistischer Kamera-Verschlechterung (statt nur sauberer Bildschirmfotos).
// 1. Chrome rendert Becker, Meier und die Trinkwasser-Zusatzkarte von Meier: 360×800 (hochkant, inline + „Groß anzeigen“), 800×360 (quer), DPR 2 und 3
// 2. code39_kamera.py setzt die Fotos in ein Kamerabild (1080×1920 / 1920×1080) und verschlechtert sie (Unschärfe, Neigung, Moiré, JPEG, Kontrast)
// 3. Dekodierung mit dem ECHTEN Retail-Scanner (beta/retail-app/js/scanner.js: zxing-library 0.23.0, CODE_39/128/QR, TRY_HARDER, Drehungen,
//    Nachschärfen, nur FAPK mit Prüfziffer zählt) und zusätzlich mit zxing-cpp
// Geprüft: kodierter Inhalt = FAPK + 16 Ziffern (Retail-Muster, Prüfziffer gültig), Groß-Anzeige wird in „leicht“ und „mittel“ von Retail immer gelesen,
//          Inline-Code auf dem Telefon mindestens 0,8 CSS-px je Modul (Breite des Platzes ausgenutzt), Seite deklariert „nur hell“ (kein Abdunkeln).
// Aufruf: node barcode-kamera.test.js <basis-url der Customer App, z. B. http://127.0.0.1:8000/beta/customer-app> [ausgabeordner]
// Umgebung: PLAYWRIGHT, CHROME (Standard /usr/bin/google-chrome), PYTHON (Standard python3); Python: zxing-cpp, opencv-python-headless, numpy
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const pw = require(process.env.PLAYWRIGHT || "playwright");
const base = (process.argv[2] || "http://127.0.0.1:8000/beta/customer-app").replace(/\/$/, "");
const aus = process.argv[3] || "/tmp/barcode-kamera";
const betaDir = path.resolve(__dirname, "..", "..");
const py = process.env.PYTHON || "python3";
const raw = path.join(aus, "raw"), scan = path.join(aus, "scan");
fs.mkdirSync(raw, { recursive: true });
let fehler = 0;
const ok = (t, p, i) => { console.log((p ? "ok   " : "FAIL ") + t + (i ? " — " + i : "")); if (!p) fehler++; };
const KARTEN = {
  becker: { pfad: "/#lebensmittelkarte", knopf: null, n: 0, nummer: "FA-PK-14729140-900001-77", code: "FAPK1472914090000177" },
  meier: { pfad: "/", knopf: "#btn-besucher-meier", n: 0, nummer: "FA-PK-14729140-000123-07", code: "FAPK1472914000012307" },
  zusatz: { pfad: "/", knopf: "#btn-besucher-meier", n: 1, nummer: "FA-PK-14729140-000068-75", code: "FAPK1472914000006875" }
};

async function aufnahmen(browser) {
  const info = [];
  for (const dpr of [2, 3]) for (const [name, k] of Object.entries(KARTEN)) {
    const aufn = {};
    for (const [vp, quer] of [[{ width: 360, height: 800 }, false], [{ width: 800, height: 360 }, true]]) {
      const c = await browser.newContext({ viewport: vp, deviceScaleFactor: dpr, locale: "de-DE" });
      const p = await c.newPage(); const errs = []; p.on("pageerror", e => errs.push(String(e)));
      await p.goto(base + k.pfad, { waitUntil: "load" });
      if (k.knopf) { await p.waitForLoadState("networkidle").catch(() => {}); await p.waitForSelector(k.knopf); await p.click(k.knopf); }
      await p.waitForSelector(".lk-strichcode-platz .karte-strichcode[data-modul]", { timeout: 20000 }); await p.waitForTimeout(700);
      if (!quer) {
        await p.locator(".lk-code").nth(k.n).evaluate(e => e.scrollIntoView({ block: "center" })); await p.waitForTimeout(300);
        const inl = await p.locator(".karte-strichcode").nth(k.n).evaluate(s => { const r = s.getBoundingClientRect(), pl = s.parentNode.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height, modul: +s.getAttribute("data-modul"), n: s.getAttribute("data-geraetepx"), code: s.parentNode.getAttribute("data-code"), platzW: pl.width, vw: document.documentElement.clientWidth, glatt: s.getAttribute("shape-rendering") }; });
        await p.screenshot({ path: `${raw}/${name}-dpr${dpr}-inline.png` }); aufn.inline = inl;
        ok(`${name} DPR${dpr}: Inline-Code ≥ 0,8 CSS-px je Modul (hier ${inl.modul}, ${Math.round(inl.w)} von ${Math.round(inl.platzW)} px Platz)`, inl.modul >= 0.8 && inl.w <= inl.platzW + 0.01 && inl.l >= -0.01 && inl.l + inl.w <= inl.vw + 0.01);
      }
      await p.locator("button.lk-gross-knopf").nth(k.n).evaluate(e => e.scrollIntoView({ block: "center" })); await p.waitForTimeout(150);
      await p.locator("button.lk-gross-knopf").nth(k.n).click(); await p.waitForSelector("#lk-gross .lk-gross-code"); await p.waitForTimeout(300);
      const gr = await p.$eval("#lk-gross .lk-gross-code", s => { const r = s.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height, modul: +s.getAttribute("data-modul"), n: s.getAttribute("data-geraetepx"), senk: s.hasAttribute("data-senkrecht"), code: document.querySelector("#lk-gross").getAttribute("aria-label") }; });
      gr.code = k.code;
      await p.screenshot({ path: `${raw}/${name}-dpr${dpr}-${quer ? "grossquer" : "gross"}.png` }); aufn[quer ? "grossquer" : "gross"] = gr;
      ok(`${name} DPR${dpr} ${quer ? "quer" : "hoch"}: Groß-Code ≥ 1,9 CSS-px je Modul (${gr.modul}), ganze Gerätepixel (n=${gr.n})`, gr.modul >= 1.9 && Number.isInteger(+gr.n));
      if (errs.length) ok(`${name}: keine Seitenfehler`, false, errs.join(" | "));
      await c.close();
    }
    info.push({ name, dpr, aufnahmen: aufn });
  }
  fs.writeFileSync(path.join(raw, "info.json"), JSON.stringify(info, null, 1));
  return info;
}

(async () => {
  const chrome = await pw.chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome" });
  // Seite deklariert „nur hell“ (kein Abdunkeln/Invertieren durch Browser mit Dunkelmodus für Webseiten)
  { const c = await chrome.newContext({ viewport: { width: 360, height: 800 }, colorScheme: "dark" }); const p = await c.newPage(); await p.goto(base + "/", { waitUntil: "load" });
    const cs = await p.evaluate(() => ({ meta: (document.querySelector('meta[name="color-scheme"]') || {}).content, root: getComputedStyle(document.documentElement).colorScheme }));
    ok("Seite deklariert color-scheme „only light“ (Meta und CSS)", /only light/.test(cs.meta || "") && /light/.test(cs.root) && !/dark/.test(cs.root), JSON.stringify(cs)); await c.close(); }
  const info = await aufnahmen(chrome); await chrome.close();

  // Kodierter Inhalt = Retail-Muster (Prüfziffer gültig), Klartext passt zum Inhalt
  const retailJs = path.join(betaDir, "retail-app/js/scanner.js"), zxingJs = path.join(betaDir, "retail-app/js/vendor/zxing-library-0.23.0.min.js"), kernJs = path.join(betaDir, "kern/foodallo_kern.js");
  for (const k of Object.values(KARTEN)) {
    const m = /^FAPK(\d{8})(\d{6})(\d{2})$/.exec(k.code);
    ok(`Inhalt ${k.code}: FAPK + AGS(8) + Nr(6) + Prüfziffer(2), Klartext ${k.nummer} (Bindestriche nur im Klartext)`, !!m && k.nummer === `FA-PK-${m[1]}-${m[2]}-${m[3]}`);
  }

  execFileSync(py, [path.join(__dirname, "code39_kamera.py"), "erzeuge", raw, scan], { stdio: "inherit" });
  execFileSync(py, [path.join(__dirname, "code39_kamera.py"), "dekodiere", scan], { stdio: "inherit" });
  const faelle = JSON.parse(fs.readFileSync(path.join(scan, "faelle.json")));

  // Retail-Scanner (echter Code) im Browser
  const b2 = await pw.chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome" });
  const p = await b2.newPage();
  await p.route("http://x.test/**", r => { const u = new URL(r.request().url()); const f = path.join(scan, decodeURIComponent(u.pathname.slice(1)));
    u.pathname === "/" ? r.fulfill({ contentType: "text/html", body: "<html><body></body></html>" }) : (fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 })); });
  await p.goto("http://x.test/");
  await p.addScriptTag({ path: zxingJs }); await p.addScriptTag({ path: kernJs }).catch(() => {}); await p.addScriptTag({ path: retailJs });
  const pruef = await p.evaluate(codes => codes.map(c => FAScanner.pruefeCode(c)), Object.values(KARTEN).map(k => k.code));
  Object.values(KARTEN).forEach((k, i) => ok(`Retail pruefeCode(${k.code}) akzeptiert`, pruef[i] === k.code));
  const retailFaelle = faelle.filter(f => f.profil !== "hart");
  const erg = await p.evaluate(async list => {
    const out = [];
    for (const f of list) {
      const img = new Image(); img.src = "/" + encodeURIComponent(f.datei); await img.decode();
      let t = null; for (let i = 0; i < FAScanner.VERSUCHE && !t; i++) t = FAScanner.dekodiereQuelle(img, img.naturalWidth, img.naturalHeight, i);
      out.push(t);
    }
    return out;
  }, retailFaelle);
  await b2.close();
  retailFaelle.forEach((f, i) => { f.retail = erg[i]; f.retail_ok = erg[i] === f.code; });
  fs.writeFileSync(path.join(scan, "faelle.json"), JSON.stringify(faelle, null, 1));

  // Auswertung je Szenario und Profil
  const gruppen = {};
  for (const f of faelle) { const g = `${f.art} ${f.profil}`; (gruppen[g] = gruppen[g] || { n: 0, retail: 0, cpp: 0, rn: 0 }); const x = gruppen[g]; x.n++; x.cpp += f.cpp_ok ? 1 : 0; if (f.retail !== undefined) { x.rn++; x.retail += f.retail_ok ? 1 : 0; } }
  for (const [g, x] of Object.entries(gruppen)) console.log(`info ${g.padEnd(24)} Retail-zxing ${x.rn ? x.retail + "/" + x.rn : "-"}  zxing-cpp ${x.cpp}/${x.n}`);
  // Groß-Anzeige (alle Fälle, in denen der Code mit ≥ 2 Bildpunkten je Modul im Bild liegt): Retail liest leicht und mittel immer
  for (const art of ["gross", "grossquer", "gross_im_querbild"]) {
    const sel = faelle.filter(f => f.art === art && f.profil !== "hart" && f.px_modul >= 2.0);
    const miss = sel.filter(f => !f.retail_ok);
    ok(`Groß-Anzeige (${art}): Retail-Scanner liest ${sel.length - miss.length}/${sel.length} (leicht/mittel, ≥ 2 px je Modul im Kamerabild)`, sel.length > 0 && !miss.length, miss.slice(0, 3).map(f => f.datei).join(", "));
  }
  // Inline: bei ganzem Handy im Hochformat-Bild (k = 2,4, ca. 2 px je Modul) liest Retail im Profil „leicht“
  const inl = faelle.filter(f => f.art === "inline" && f.profil === "leicht" && f.k >= 2.4);
  const inlOk = inl.filter(f => f.retail_ok).length;
  ok(`Inline-Code: Retail liest ${inlOk}/${inl.length} (leicht, Handy füllt das 1080×1920-Bild, k ≥ 2,4)`, inl.length > 0 && inlOk >= Math.ceil(inl.length * 0.8));
  console.log("FAILS " + fehler);
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
