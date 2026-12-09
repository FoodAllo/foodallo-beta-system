// GENERATED from retail-kamera-scan.test.js for the English Retail App (beta/en/retail-app/). Do not edit by hand.
// The Customer App (German) is only used as the source of real barcodes; scanner and Retail App under test are the English ones.
// Kamerascan der Retail App gegen echte, gerenderte Strichcodes der Customer App (Familie Meier und Familie Becker).
// node tests/retail-kamera-scan.test.js <basis-url> [ausgabeordner]
//   A) Customer-Strichcodes (Karte und „Groß anzeigen“) in Chrome und Firefox rendern, als Kamerabild nachbilden (verkleinert,
//      unscharf, leicht schräg, Rauschen, flauer Kontrast; Hoch- und Querformat; Ausdruck) und mit js/scanner.js (zxing) dekodieren.
//   B) Scanschleife FAScanner.starte mit nachgebildeten Browser-Detektoren: keiner, ohne Code 39, leere Formatliste, liefert nichts,
//      wirft, hängt, Fehllesung, liest richtig, Konstruktor wirft, getSupportedFormats hängt (z. B. Samsung Internet).
//   C) Retail App mit nachgebildeter Kamera (Telefon mit mehreren Rückkameras wie Samsung Galaxy S25): Hauptkamera statt
//      Ultraweitwinkel, 1920×1080, Dauerfokus, Zoom 1× (Knopf 1,5×/2×), Karten Meier und Becker werden gelesen; Knopf „Kamera wechseln“ und Zoom.
//   D) Rückfall Handeingabe: ohne Kamera-API und bei verweigerter Freigabe bleibt das Feld sichtbar und die Nummer funktioniert.
// Nichts wird an einen Server gesendet (alle Nicht-GET-Anfragen werden abgebrochen). Nur lokale Basis-URL.
'use strict';
const pw = require('playwright'); const fs = require('fs'); const path = require('path');
const base = (process.argv[2] || '').replace(/\/$/, ''), aus = process.argv[3] || null;
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(base)) { console.error('Nur lokale Basis-URL (keine Einlösung auf dem Demo-Server).'); process.exit(2); }
if (aus) fs.mkdirSync(aus, { recursive: true });
let fail = 0, okc = 0; const ok = (n, p, i) => { console.log(p ? 'OK  ' : 'FAIL', n, p ? '' : (i || '')); if (p) okc++; else fail++; return p; };
const n = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const KARTEN = {
  meier: { pfad: '/beta/customer-app/', knopf: '#btn-besucher-meier', nummer: 'FA-PK-14729140-000123-07', code: 'FAPK1472914000012307', haushalt: 'Meier' },
  becker: { pfad: '/beta/customer-app/#lebensmittelkarte', knopf: null, nummer: 'FA-PK-14729140-900001-77', code: 'FAPK1472914090000177', haushalt: 'Becker' }
};
const HARNESS = '<!doctype html><meta charset=utf-8><script src="../kern/foodallo_kern.js"></script><script src="js/scanner.js"></script><body>';

// Kamerabild im Browser nachbilden: Bild (data-URL) -> Canvas fw×fh. f = Kamerapixel je Gerätepixel des Bildschirmfotos.
const RAHMEN = `window.__rahmen = async function (url, o) {
  const i = new Image(); i.src = url; await i.decode();
  const c = document.createElement('canvas'); c.width = o.fw; c.height = o.fh; const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#ebebeb'; x.fillRect(0, 0, o.fw, o.fh); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.save(); x.translate(o.fw / 2, o.fh / 2); x.rotate(((o.winkel || 0) + (o.dreh90 ? 90 : 0)) * Math.PI / 180);
  const w = i.naturalWidth * o.f, h = i.naturalHeight * o.f; x.drawImage(i, -w / 2, -h / 2, w, h); x.restore();
  const d = x.getImageData(0, 0, o.fw, o.fh), p = d.data, W = o.fw, H = o.fh;
  let lum = new Float32Array(W * H); for (let k = 0, j = 0; k < W * H; k++, j += 4) lum[k] = (p[j] * 299 + p[j + 1] * 587 + p[j + 2] * 114) / 1000;
  if (o.blur) { const r = Math.ceil(o.blur * 3), g = []; let s = 0; for (let t = -r; t <= r; t++) { const v = Math.exp(-t * t / (2 * o.blur * o.blur)); g.push(v); s += v; } for (let t = 0; t < g.length; t++) g[t] /= s;
    const tmp = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { let a = 0; for (let t = -r; t <= r; t++) { const q = Math.min(W - 1, Math.max(0, xx + t)); a += lum[y * W + q] * g[t + r]; } tmp[y * W + xx] = a; }
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { let a = 0; for (let t = -r; t <= r; t++) { const q = Math.min(H - 1, Math.max(0, y + t)); a += tmp[q * W + xx] * g[t + r]; } lum[y * W + xx] = a; } }
  let z = 12345; const rnd = () => { z = (z * 1103515245 + 12345) & 0x7fffffff; return z / 0x7fffffff; };
  for (let k = 0, j = 0; k < W * H; k++, j += 4) { const u = rnd() + rnd() + rnd() - 1.5; const v = Math.max(0, Math.min(255, 128 + (lum[k] - 128) * (o.kontrast || 1) + u * 2 * (o.rauschen || 0))); p[j] = p[j + 1] = p[j + 2] = v; p[j + 3] = 255; }
  x.putImageData(d, 0, 0); return c;
};`;

async function customerBilder(b, br) {
  const r = {};
  for (const [k, v] of Object.entries(KARTEN)) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'de-DE' }); const p = await c.newPage();
    await p.goto(base + v.pfad, { waitUntil: 'networkidle' }); if (v.knopf) await p.click(v.knopf);
    await p.waitForSelector('.lebensmittelkarte .lk-strichcode-platz svg'); await p.waitForTimeout(300);
    const svg = p.locator('.lebensmittelkarte .lk-strichcode-platz svg').first(); await svg.scrollIntoViewIfNeeded();
    const label = await svg.getAttribute('aria-label');
    // Gerätepixel je schmalem Modul (DPR 3), aus der gemessenen Länge: Code 39 mit 20 Zeichen = 371 Module inkl. Ruhezone
    const lang = el => el.evaluate(x => { const r = x.getBoundingClientRect(); return Math.max(r.width, r.height); });
    const MODULE = (v.code.length + 2) * 16 - 1 + 20;
    const mKarte = (await lang(svg)) * 3 / MODULE;
    ok(`${br} Customer ${k}: Strichcode enthält ${v.code}`, label === 'Strichcode ' + v.code, label);
    const karte = await p.locator('.lebensmittelkarte .lk-strichcode-platz').first().screenshot();
    await p.locator('button.lk-gross-knopf').first().click(); await p.waitForSelector('.lk-gross-box svg'); await p.waitForTimeout(300);
    const gross = await p.locator('.lk-gross-box svg').first().screenshot();
    const glabel = await p.locator('.lk-gross-box svg').first().getAttribute('aria-label');
    const mGross = (await lang(p.locator('.lk-gross-box svg').first())) * 3 / MODULE;
    console.log(`INFO ${br} ${k}: Karte ${mKarte.toFixed(2)} Gerätepixel je Modul, Groß ${mGross.toFixed(2)}`);
    ok(`${br} Customer ${k}: Groß-Anzeige enthält ${v.code}`, glabel === 'Strichcode ' + v.code, glabel);
    if (aus) { fs.writeFileSync(path.join(aus, `${br}-${k}-karte.png`), karte); fs.writeFileSync(path.join(aus, `${br}-${k}-gross.png`), gross); }
    r[k] = { karte: 'data:image/png;base64,' + karte.toString('base64'), gross: 'data:image/png;base64,' + gross.toString('base64'), modul: { karte: mKarte, gross: mGross } };
    await c.close();
  }
  return r;
}
// Kamerabilder: ziel = Kamerapixel je schmalem Modul (f wird aus der gemessenen Modulbreite des Customer-Bilds berechnet) – Telefon ca. 12–20 cm
const mitF = (o, m) => Object.assign({}, o, { f: o.ziel / m });
const FAELLE = [
  { name: 'Karte am Bildschirm, Kamera hoch', bild: 'karte', o: { fw: 1080, fh: 1920, ziel: 1.9, blur: 0.8, winkel: 2, kontrast: 0.75, rauschen: 5 } },
  { name: 'Karte am Bildschirm, Kamera quer', bild: 'karte', o: { fw: 1920, fh: 1080, ziel: 1.9, blur: 0.8, winkel: -2, kontrast: 0.75, rauschen: 5 } },
  { name: 'Karte am Bildschirm, kleiner (Modul 1,4 px)', bild: 'karte', o: { fw: 1920, fh: 1080, ziel: 1.4, blur: 0.6, winkel: 1, kontrast: 0.8, rauschen: 4 } },
  { name: 'Groß-Anzeige senkrecht, Kamera hoch', bild: 'gross', o: { fw: 1080, fh: 1920, ziel: 3, blur: 1.0, winkel: 2, kontrast: 0.75, rauschen: 5 } },
  { name: 'Groß-Anzeige, Telefon gedreht, Kamera quer', bild: 'gross', o: { fw: 1920, fh: 1080, ziel: 2.7, blur: 1.0, winkel: 1, dreh90: true, kontrast: 0.75, rauschen: 5 } },
  { name: 'Ausdruck der Karte, Kamera hoch', bild: 'karte', o: { fw: 1080, fh: 1920, ziel: 2.5, blur: 1.2, winkel: 3, kontrast: 0.85, rauschen: 6 } },
];

async function teilA(b, br, bilder) {
  const c = await b.newContext(); await c.route('**/beta/en/retail-app/scanharness.html', r => r.fulfill({ contentType: 'text/html', body: HARNESS }));
  const p = await c.newPage(); await p.goto(base + '/beta/en/retail-app/scanharness.html'); await p.evaluate(RAHMEN); await p.evaluate(() => FAScanner.ladeZxing());
  for (const [k, v] of Object.entries(KARTEN)) for (const fa of FAELLE) {
    const r = await p.evaluate(async ([u, o]) => { const cv = await window.__rahmen(u, o); return FAScanner.dekodiereQuelle(cv, cv.width, cv.height, null, '1d'); }, [bilder[k][fa.bild], mitF(fa.o, bilder[k].modul[fa.bild])]);
    ok(`${br} A ${k}: ${fa.name} → ${v.code}`, r === v.code, String(r));
    if (aus && fa === FAELLE[0]) { const png = await p.evaluate(async ([u, o]) => (await window.__rahmen(u, o)).toDataURL('image/png'), [bilder[k][fa.bild], mitF(fa.o, bilder[k].modul[fa.bild])]); fs.writeFileSync(path.join(aus, `${br}-${k}-kamerabild.png`), Buffer.from(png.split(',')[1], 'base64')); }
  }
  // Prüfung des Textes (Kartennummer, Kleinschreibung, Sternchen, Leerzeichen, falsche Prüfziffer)
  const t = await p.evaluate(() => [FAScanner.pruefeCode('*FAPK1472914000012307*'), FAScanner.pruefeCode(' fapk1472914090000177 '), FAScanner.pruefeCode('FA-PK-14729140-000123-07'),
    FAScanner.pruefeCode('FA-PK-14729140-900001-77'), FAScanner.pruefeCode('FAPK1472914000012308'), FAScanner.pruefeCode('F1PK147298ZYZZ0877')]);
  ok(`${br} A Textprüfung: Sternchen, Kleinschreibung, Bindestriche ok; falsche Prüfziffer und Fehllesung verworfen`,
    JSON.stringify(t) === JSON.stringify(['FAPK1472914000012307', 'FAPK1472914090000177', 'FAPK1472914000012307', 'FAPK1472914090000177', null, null]), JSON.stringify(t));
  await c.close();
}

// B: Scanschleife mit nachgebildeten Browser-Detektoren. Quelle = Canvas mit Video-Eigenschaften.
const DETEKTOREN = {
  'kein BarcodeDetector': 'delete window.BarcodeDetector;',
  'Detektor ohne Code 39': 'window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve(["qr_code"]); } detect() { return Promise.resolve([]); } };',
  'Detektor mit leerer Formatliste': 'window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve([]); } detect() { return Promise.resolve([]); } };',
  'Detektor liefert nie etwas': 'window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve(["code_39","code_128","qr_code"]); } detect() { return Promise.resolve([]); } };',
  'Detektor wirft': 'window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve(["code_39"]); } detect() { return Promise.reject(new Error("kaputt")); } };',
  'Detektor hängt': 'window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve(["code_39"]); } detect() { return new Promise(function () {}); } };',
  'Detektor liest falsch (Moiré)': 'window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve(["code_39"]); } detect() { return Promise.resolve([{ rawValue: "F1PK147298ZYZZ0877" }]); } };',
  'Konstruktor wirft': 'window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve(["code_39"]); } constructor() { throw new Error("nicht unterstützt"); } };',
  'getSupportedFormats hängt': 'window.BarcodeDetector = class { static getSupportedFormats() { return new Promise(function () {}); } detect() { return Promise.resolve([]); } };',
  'Detektor liest richtig': 'window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve(["code_39","qr_code"]); } constructor(o) { window.__bdFormate = o && o.formats; } detect() { return Promise.resolve([{ rawValue: window.__soll }]); } };',
};
async function teilB(b, br, bilder) {
  for (const [name, js] of Object.entries(DETEKTOREN)) for (const k of (name === 'kein BarcodeDetector' || name === 'Detektor liefert nie etwas' ? ['meier', 'becker'] : ['meier'])) {
    const v = KARTEN[k];
    const c = await b.newContext(); await c.route('**/beta/en/retail-app/scanharness.html', r => r.fulfill({ contentType: 'text/html', body: HARNESS }));
    await c.addInitScript(js);
    const p = await c.newPage(); await p.goto(base + '/beta/en/retail-app/scanharness.html'); await p.evaluate(RAHMEN);
    const r = await p.evaluate(async ([u, o, soll]) => {
      window.__soll = soll;
      const cv = await window.__rahmen(u, o);
      Object.defineProperty(cv, 'readyState', { value: 4 }); Object.defineProperty(cv, 'videoWidth', { value: cv.width }); Object.defineProperty(cv, 'videoHeight', { value: cv.height });
      const st = []; const t0 = Date.now();
      return await new Promise(res => {
        const stop = FAScanner.starte(cv, code => res({ code, ms: Date.now() - t0, st, formate: window.__bdFormate || null }), (s, w) => st.push(s + ':' + w));
        setTimeout(() => { stop(); res({ code: null, ms: Date.now() - t0, st }); }, 20000);
      });
    }, [bilder[k].gross, mitF(FAELLE[3].o, bilder[k].modul.gross), v.code]);
    ok(`${br} B ${name} (${k}): Treffer ${v.code}`, r.code === v.code, JSON.stringify(r).slice(0, 300));
    if (name === 'Detektor liest richtig') ok(`${br} B Kartenscan fragt den Browser nur nach Strichcodes (kein QR)`, JSON.stringify(r.formate) === '["code_39"]', JSON.stringify(r.formate));
    await c.close();
  }
}

// C/D: Retail App mit nachgebildeter Kamera
const KAMERA = `(() => {
  window.__gum = []; window.__ac = [];
  const geraete = [
    { kind: 'videoinput', deviceId: 'cam-uw', groupId: 'g', label: 'camera2 2, facing back' },
    { kind: 'videoinput', deviceId: 'cam-front', groupId: 'g', label: 'camera2 1, facing front' },
    { kind: 'videoinput', deviceId: 'cam-main', groupId: 'g', label: 'camera2 0, facing back' },
    { kind: 'videoinput', deviceId: 'cam-tele', groupId: 'g', label: 'camera2 3, facing back' }];
  const md = navigator.mediaDevices;
  md.enumerateDevices = () => Promise.resolve(geraete.map(d => Object.assign({ toJSON() { return this; } }, d)));
  md.getUserMedia = async (v) => {
    window.__gum.push(JSON.parse(JSON.stringify(v)));
    if (window.__gumVerweigert) { const e = new Error('Permission denied'); e.name = 'NotAllowedError'; throw e; }
    while (!window.__frame) await new Promise(r => setTimeout(r, 50));
    const c = document.createElement('canvas'); c.width = window.__frame.width; c.height = window.__frame.height;
    const x = c.getContext('2d'); const mal = () => x.drawImage(window.__frame, 0, 0); mal(); setInterval(mal, 100);
    const s = c.captureStream(10), t = s.getVideoTracks()[0];
    const id = v.video && v.video.deviceId ? v.video.deviceId.exact : 'cam-uw';   // ohne Wahl nimmt der Browser die Ultraweitwinkelkamera
    t.getSettings = () => ({ deviceId: id, width: c.width, height: c.height });
    t.getCapabilities = () => ({ deviceId: id, focusMode: ['continuous', 'manual'], zoom: { min: 1, max: 8, step: 0.1 } });
    t.applyConstraints = (k) => { window.__ac.push({ id, k: JSON.parse(JSON.stringify(k)) }); return Promise.resolve(); };
    s.getVideoTracks = () => [t]; s.getTracks = () => [t];
    return s;
  };
})();`;
async function retailKontext(b, extra) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'en-GB', serviceWorkers: 'block' });
  await c.route('**/*', r => r.request().method() === 'GET' ? r.continue() : r.abort());
  await c.addInitScript(RAHMEN); if (extra) await c.addInitScript(extra);
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(base + '/beta/en/retail-app/', { waitUntil: 'networkidle' });
  await p.locator('#ast-liste button', { hasText: 'Discount Market' }).first().click(); await p.click('#schicht-start');
  await p.click('[data-geh="karte"]');
  return { c, p, errs };
}
async function warteHaushalt(p, h, ms) {
  try { await p.waitForFunction(e => ((document.getElementById('person-info') || {}).textContent || '').includes(e), h, { timeout: ms }); return n(await p.textContent('#person-info')); }
  catch (e) { return 'nicht erkannt: ' + n(await p.textContent('#kamera-status').catch(() => '')) + ' | ' + n(await p.textContent('#kamera-diagnose').catch(() => '')) + ' | ' + n(await p.textContent('#scan-meldung').catch(() => '')); }
}
async function teilC(b, br, bilder) {
  for (const [k, v] of Object.entries(KARTEN)) for (const [bd, js] of [['ohne Browser-Detektor', 'delete window.BarcodeDetector;'], ['Detektor liefert nie etwas', DETEKTOREN['Detektor liefert nie etwas']]]) {
    const { c, p, errs } = await retailKontext(b, KAMERA + js);
    await p.evaluate(async ([u, o]) => { window.__frame = await window.__rahmen(u, o); }, [bilder[k].gross, mitF(FAELLE[3].o, bilder[k].modul.gross)]);
    await p.click('#scan-kamera');
    const info = await warteHaushalt(p, v.haushalt, 30000);
    ok(`${br} C ${k} (${bd}): Retail liest den Customer-Strichcode über die Kamera`, info.includes(v.haushalt), info);
    const gum = await p.evaluate(() => window.__gum), ac = await p.evaluate(() => window.__ac);
    ok(`${br} C ${k}: erst Rückkamera (facingMode environment, 1920×1080)`, gum[0] && gum[0].video.facingMode && gum[0].video.facingMode.ideal === 'environment' && gum[0].video.width.ideal === 1920 && gum[0].video.height.ideal === 1080, JSON.stringify(gum[0]));
    ok(`${br} C ${k}: dann Hauptkamera camera2 0 statt Ultraweitwinkel`, gum.length === 2 && gum[1].video.deviceId && gum[1].video.deviceId.exact === 'cam-main' && gum[1].video.width.ideal === 1920, JSON.stringify(gum));
    ok(`${br} C ${k}: Dauerfokus und Zoom 1× (nichts abgeschnitten) auf der Hauptkamera`, ac.some(a => a.id === 'cam-main' && a.k.advanced[0].focusMode === 'continuous' && a.k.advanced[0].zoom === 1), JSON.stringify(ac));
    ok(`${br} C ${k}: keine Skriptfehler`, errs.length === 0, errs.join(' | '));
    if (k === 'meier' && bd === 'ohne Browser-Detektor') {
      // Knöpfe Zoom und Kamera wechseln (zweiter Scan auf neuer Seite)
      await p.click('[data-geh="scan-zurueck"]').catch(() => {}); await p.goto(base + '/beta/en/retail-app/', { waitUntil: 'networkidle' });
      await p.evaluate(async ([u, o]) => { window.__frame = await window.__rahmen(u, o); }, [bilder[k].gross, mitF(FAELLE[3].o, bilder[k].modul.gross)]);
      if (await p.isVisible('#s-schicht')) { await p.locator('#ast-liste button', { hasText: 'Discount Market' }).first().click(); await p.click('#schicht-start'); }
      await p.click('[data-geh="karte"]');
      await p.evaluate(() => { window.__gum = []; window.__ac = []; window.__frame = null; });   // Kamera bleibt offen, ohne Bild
      await p.click('#scan-kamera'); await p.evaluate(async ([u]) => { const i = document.createElement('canvas'); i.width = 640; i.height = 480; const x = i.getContext('2d'); x.fillStyle = '#888'; x.fillRect(0, 0, 640, 480); window.__frame = i; }, [null]);
      await p.waitForFunction(() => !document.getElementById('kamera-wechseln').hidden && !document.getElementById('kamera-zoom').hidden, null, { timeout: 5000 }).catch(() => {});
      ok(`${br} C Knöpfe „Zoom“ und „Kamera wechseln“ sichtbar, Eingabefeld sichtbar`, await p.isVisible('#kamera-wechseln') && await p.isVisible('#kamera-zoom') && await p.isVisible('#scan-eingabe'), '');
      { const g = await p.evaluate(() => window.__gum); ok(`${br} C zweiter Start: wieder Hauptkamera camera2 0`, g.some(x => x.video.deviceId && x.video.deviceId.exact === 'cam-main'), JSON.stringify(g)); }
      await p.click('#kamera-zoom'); await p.waitForTimeout(100);
      ok(`${br} C Zoom-Knopf: 1× → 1,5× → 2×`, (await p.evaluate(() => window.__ac)).some(a => a.k.advanced[0].zoom === 1.5) && (await p.click('#kamera-zoom'), n(await p.textContent('#kamera-zoom')) === 'Zoom 2×') && (await p.evaluate(() => window.__ac)).some(a => a.k.advanced[0].zoom === 2), n(await p.textContent('#kamera-zoom')));
      await p.evaluate(() => { window.__gum = []; }); await p.click('#kamera-wechseln'); await p.waitForTimeout(500);
      const g2 = await p.evaluate(() => window.__gum);
      ok(`${br} C „Kamera wechseln“ öffnet die nächste Rückkamera`, g2.length >= 1 && g2[0].video.deviceId && g2[0].video.deviceId.exact === 'cam-tele', JSON.stringify(g2));
      ok(`${br} C von Hand gewählte Kamera wird gemerkt`, (await p.evaluate(() => localStorage.getItem('foodallo.retail.kamera.v1.en'))) === 'cam-tele', '');
      await p.click('#kamera-stop'); await p.evaluate(() => { window.__gum = []; }); await p.click('#scan-kamera'); await p.waitForTimeout(500);
      { const g = await p.evaluate(() => window.__gum); ok(`${br} C gemerkte Kamera wird beim nächsten Start direkt geöffnet`, g.length >= 1 && g[0].video.deviceId && g[0].video.deviceId.exact === 'cam-tele', JSON.stringify(g)); }
      await p.click('#kamera-stop');
    }
    if (aus && k === 'meier') await p.screenshot({ path: path.join(aus, `${br}-retail-${k}-${bd.replace(/\s+/g, '-')}.png`) });
    await c.close();
  }
}
async function teilD(b, br) {
  for (const [fall, js] of [['ohne Kamera-API', 'try { Object.defineProperty(Navigator.prototype, "mediaDevices", { get() { return undefined; }, configurable: true }); } catch (e) {}'],
    ['Freigabe verweigert', KAMERA + 'window.__gumVerweigert = true;']]) {
    for (const [k, v] of Object.entries(KARTEN)) {
      const { c, p, errs } = await retailKontext(b, js);
      if (fall === 'ohne Kamera-API') ok(`${br} D ${fall}: Kameraknopf verborgen, Eingabefeld sichtbar`, !(await p.isVisible('#scan-kamera')) && await p.isVisible('#scan-eingabe'), '');
      else {
        await p.click('#scan-kamera'); await p.waitForTimeout(300);
        const m = n(await p.textContent('#scan-meldung'));
        ok(`${br} D ${fall}: Hinweis „Kamera nicht verfügbar“, Kamerabild zu, Eingabefeld sichtbar`, /Camera not available/.test(m) && !(await p.isVisible('#kamera')) && await p.isVisible('#scan-eingabe'), m);
      }
      await p.fill('#scan-eingabe', v.nummer); await p.press('#scan-eingabe', 'Enter');
      const info = await warteHaushalt(p, v.haushalt, 8000);
      ok(`${br} D ${fall}: Handeingabe ${v.nummer} → ${v.haushalt}`, info.includes(v.haushalt), info);
      ok(`${br} D ${fall} ${k}: keine Skriptfehler`, errs.length === 0, errs.join(' | '));
      await c.close();
    }
  }
}

(async () => {
  for (const [br, bt, opts] of [['chrome', pw.chromium, (fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {})], ['firefox', pw.firefox, {}]]) {
    const b = await bt.launch(opts);
    try {
      const bilder = await customerBilder(b, br);
      await teilA(b, br, bilder); await teilB(b, br, bilder); await teilC(b, br, bilder); await teilD(b, br);
    } catch (e) { ok(`${br} Ablauf`, false, String(e && e.stack || e)); }
    await b.close();
  }
  console.log(`ERGEBNIS OK ${okc} FAIL ${fail}`); process.exit(fail ? 1 : 0);
})();
