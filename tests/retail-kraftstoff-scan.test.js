// Retail App DE: Strichcode der Zusatzkarte Kraft- und Brennstoffe (Familie Becker) über den echten Scanweg.
// Strichcode FAPK1472914090000274, Kartennummer FA-PK-14729140-900002-74, Karte FA-PK-14729140-900002, nur an FA-R-14729140-0029.
//   A) Customer App rendern: Karte (inline), „Groß anzeigen“ (senkrecht), Druckansicht, PDF (Seite 2). Bilder als Kamerabild
//      nachbilden und mit js/scanner.js (zxing) dekodieren; Handeingabe der gelesenen Codes in der Retail App.
//   B) Desktop-Druck der Zusatzkarte (A4 quer, A6 senkrecht, Bildschirm und PDF) dekodieren.
//   C) Retail App an der Total-Tankstelle mit nachgebildeter Kamera (Galaxy-artige Mehrfachkamera): jedes Bild führt zur
//      Personenseite „Zusatzkarte Kraft- und Brennstoffe“; mit und ohne Browser-Detektor, hängender Detektor, Detektor ohne Code 39.
//   D) Andere Ausgabestelle (Netto): Karte wird gelesen, aber abgelehnt. An der Tankstelle: Becker-Lebensmittelkarte abgelehnt.
//   E) Handeingabe an der Tankstelle: Strichcode, Kartennummer, Kurzformen; falsche Prüfziffer abgelehnt.
// Nur lokale Basis-URL. Nichts wird gesendet (alle Nicht-GET-Anfragen werden abgebrochen). Nie live einlösen.
// Aufruf: node tests/retail-kraftstoff-scan.test.js <basis-url> [ausgabeordner]
'use strict';
const pw = require('playwright'); const fs = require('fs'); const path = require('path'); const cp = require('child_process');
const base = (process.argv[2] || '').replace(/\/$/, ''), aus = process.argv[3] || null;
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(base)) { console.error('Nur lokale Basis-URL (keine Einlösung auf dem Demo-Server).'); process.exit(2); }
if (aus) fs.mkdirSync(aus, { recursive: true });
let fail = 0, okc = 0; const ok = (n, p, i) => { console.log(p ? 'OK  ' : 'FAIL', n, p ? '' : (i || '')); if (p) okc++; else fail++; return p; };
const n = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const CODE = 'FAPK1472914090000274', NUMMER = 'FA-PK-14729140-900002-74', BECKER = 'FAPK1472914090000177', WORT = 'Zusatzkarte Kraft- und Brennstoffe';
const src = fs.readFileSync(path.join(__dirname, 'retail-kamera-scan.test.js'), 'utf8');
function teil(name) { const a = src.indexOf('const ' + name + ' = `') + ('const ' + name + ' = `').length; return src.slice(a, src.indexOf('`;', a)); }
const RAHMEN = teil('RAHMEN'), KAMERA = teil('KAMERA');
const HARNESS = '<!doctype html><meta charset=utf-8><script src="../kern/foodallo_kern.js"></script><script src="js/scanner.js"></script><body>';
const nurGet = c => c.route('**/*', r => r.request().method() === 'GET' ? r.continue() : r.abort());
const du = buf => 'data:image/png;base64,' + buf.toString('base64');
const sichtbar = p => p.$$eval('.screen:not([hidden])', x => x.map(e => e.id));
const tmp = fs.mkdtempSync('/tmp/kraftscan-');

async function customerBilder(b) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'de-DE' }); await nurGet(c);
  const p = await c.newPage(); await p.goto(base + '/beta/customer-app/#lebensmittelkarte', { waitUntil: 'networkidle' });
  await p.waitForSelector('.lk-zusatzkarte .lk-strichcode-platz svg'); await p.waitForTimeout(400);
  const platz = p.locator('.lk-zusatzkarte .lk-strichcode-platz').first(); await platz.scrollIntoViewIfNeeded();
  const r = { code: await platz.getAttribute('data-code'), nummer: await platz.getAttribute('data-nummer'), inlineBox: await platz.locator('svg').boundingBox() };
  r.karte = du(await platz.screenshot());
  await p.locator('.lk-zusatzkarte button.lk-gross-knopf').first().click(); await p.waitForSelector('.lk-gross-box svg'); await p.waitForTimeout(400);
  const g = p.locator('.lk-gross-box svg').first(); r.grossLabel = await g.getAttribute('aria-label'); r.grossBox = await g.boundingBox();
  r.gross = du(await g.screenshot());
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  if (await p.isVisible('.lk-gross-box')) await p.locator('.lk-gross-box button').first().click().catch(() => {});
  await p.waitForTimeout(300);
  const pdf = await p.pdf({ format: 'A4', printBackground: true }); fs.writeFileSync(path.join(tmp, 'cust.pdf'), pdf);
  await p.emulateMedia({ media: 'print' }); await p.waitForTimeout(300);
  r.druck = du(await platz.screenshot());
  await c.close();
  cp.execFileSync('pdftoppm', ['-r', '200', '-png', path.join(tmp, 'cust.pdf'), path.join(tmp, 'cust')]);
  const seiten = fs.readdirSync(tmp).filter(f => /^cust-\d+\.png$/.test(f)).sort();
  r.pdfSeiten = seiten.map(f => du(fs.readFileSync(path.join(tmp, f))));
  if (aus) { fs.writeFileSync(path.join(aus, 'kraft-karte.png'), Buffer.from(r.karte.split(',')[1], 'base64')); fs.writeFileSync(path.join(aus, 'kraft-gross.png'), Buffer.from(r.gross.split(',')[1], 'base64')); }
  return r;
}


async function customerBilderBecker(b) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'de-DE' }); await nurGet(c);
  const p = await c.newPage(); await p.goto(base + '/beta/customer-app/#lebensmittelkarte', { waitUntil: 'networkidle' });
  await p.waitForSelector('.lebensmittelkarte:not(.lk-zusatzkarte) .lk-strichcode-platz svg'); await p.waitForTimeout(400);
  const platz = p.locator('.lebensmittelkarte:not(.lk-zusatzkarte) .lk-strichcode-platz').first(); await platz.scrollIntoViewIfNeeded();
  const u = du(await platz.screenshot()); await c.close(); return u;
}

async function desktopBilder(b) {
  const r = {};
  for (const fmt of ['a4', 'a6']) {
    const c = await b.newContext({ viewport: { width: 1280, height: 1000 }, locale: 'de-DE', deviceScaleFactor: 3 }); await nurGet(c);
    const p = await c.newPage();
    await p.goto(base + '/beta/desktop/', { waitUntil: 'networkidle' });
    await p.selectOption('#dienststelle', 'ROLE_STADT_FROHBURG'); await p.selectOption('#arbeitsplatz', 'Ausgabe Lebensmittelkarten');
    await p.fill('#kennung', 'ausgabe1'); await p.click('text=Anmelden'); await p.waitForTimeout(1200);
    await p.locator('nav a, nav button', { hasText: 'Lebensmittelkarten' }).first().click(); await p.waitForTimeout(1200);
    await p.selectOption('#kformat', fmt); await p.waitForTimeout(600);
    await p.locator('tr.wahl[data-art=kraftstoff]').first().click(); await p.waitForTimeout(1000);
    const bl = p.locator('.kartenblatt').first();
    r[fmt + '-label'] = await bl.locator('.barcode-wrap svg').getAttribute('aria-label');
    r[fmt + '-klasse'] = await bl.getAttribute('class');
    r[fmt + '-schirm'] = du(await bl.locator('.barcode-wrap').screenshot());
    r[fmt + '-blatt'] = du(await bl.screenshot());
    fs.writeFileSync(path.join(tmp, 'desk-' + fmt + '.pdf'), await p.pdf({ format: fmt.toUpperCase(), printBackground: true, preferCSSPageSize: true }));
    cp.execFileSync('pdftoppm', ['-r', '300', '-png', path.join(tmp, 'desk-' + fmt + '.pdf'), path.join(tmp, 'deskpdf-' + fmt)], { stdio: 'ignore' });
    const f = fs.readdirSync(tmp).filter(x => x.startsWith('deskpdf-' + fmt)).sort()[0];
    r[fmt + '-pdf'] = du(fs.readFileSync(path.join(tmp, f)));
    await c.close();
  }
  return r;
}

async function dekodiere(q, u, streifen) {
  return q.evaluate(async ([u, streifen]) => {
    const i = new Image(); i.src = u; await i.decode(); const W = i.naturalWidth, H = i.naturalHeight;
    const ganz = document.createElement('canvas'); ganz.width = W; ganz.height = H; ganz.getContext('2d').drawImage(i, 0, 0);
    const d0 = await FAScanner.dekodiereQuelle(ganz, W, H, null, '1d'); if (d0 || !streifen) return d0;
    // ganze Seite: in überlappenden Streifen suchen
    for (let y = 0; y < H; y += Math.floor(H / 8)) { const h = Math.min(H - y, Math.floor(H / 4));
      const cv = document.createElement('canvas'); cv.width = W; cv.height = h; const x = cv.getContext('2d'); x.drawImage(i, 0, y, W, h, 0, 0, W, h);
      const d = await FAScanner.dekodiereQuelle(cv, W, h, null, '1d'); if (d) return d; }
    return null; }, [u, !!streifen]);
}

async function retail(b, stelle, extra) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'de-DE', serviceWorkers: 'block' }); await nurGet(c);
  await c.addInitScript(RAHMEN); await c.addInitScript(KAMERA); if (extra) await c.addInitScript(extra);
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(base + '/beta/retail-app/', { waitUntil: 'networkidle' });
  await p.locator('#ast-liste button', { hasText: stelle }).first().click(); await p.click('#schicht-start');
  await p.click('#s-start [data-geh="karte"]');
  return { c, p, errs };
}
async function kameraLauf(b, stelle, bild, o, extra, warten) {
  const { c, p, errs } = await retail(b, stelle, extra);
  await p.evaluate(async ([u, o]) => { window.__frame = await window.__rahmen(u, o); }, [bild, o]);
  await p.click('#scan-kamera');
  const t0 = Date.now();
  await p.waitForFunction(() => [...document.querySelectorAll('.screen:not([hidden])')].some(e => e.id === 's-person') || ((document.getElementById('scan-meldung') || {}).textContent || '').trim().length > 0, null, { timeout: warten || 15000 }).catch(() => {});
  await p.waitForTimeout(300);
  const r = { screens: await sichtbar(p), info: n(await p.textContent('#person-info').catch(() => '')), meldung: n(await p.textContent('#scan-meldung').catch(() => '')),
    status: n(await p.textContent('#kamera-status').catch(() => '')), feld: await p.inputValue('#scan-eingabe').catch(() => ''), ms: Date.now() - t0, errs };
  await c.close(); return r;
}
async function handLauf(b, stelle, eingabe, modus) {
  const { c, p, errs } = await retail(b, stelle);
  if (modus === 'gutschein') { await p.click('#s-scan [data-geh="start"]'); const g = p.locator('#s-start [data-geh="gutschein"]'); if (await g.isVisible()) await g.click(); else await p.click('#s-start [data-geh="karte"]'); }
  await p.fill('#scan-eingabe', eingabe); await p.press('#scan-eingabe', 'Enter'); await p.waitForTimeout(1200);
  const r = { screens: await sichtbar(p), info: n(await p.textContent('#person-info').catch(() => '')), meldung: n(await p.textContent('#scan-meldung').catch(() => '')), errs };
  await c.close(); return r;
}
const angenommen = r => r.screens.includes('s-person') && r.info.includes('Haushalt Becker') && r.info.includes(WORT);

(async () => {
  const b = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const cu = await customerBilder(b);
  ok('Customer: Strichcode der Zusatzkarte trägt ' + CODE, cu.code === CODE, cu.code);
  ok('Customer: Kartennummer ' + NUMMER, cu.nummer === NUMMER, cu.nummer);
  ok('Customer: Strichcode auf der Karte breit genug (≥ 300 px)', cu.inlineBox && cu.inlineBox.width >= 300, JSON.stringify(cu.inlineBox));
  ok('Customer: Groß-Anzeige senkrecht und mit ' + CODE, cu.grossLabel === 'Strichcode ' + CODE && cu.grossBox.height > cu.grossBox.width, cu.grossLabel + ' ' + JSON.stringify(cu.grossBox));

  const c0 = await b.newContext(); await c0.route('**/beta/retail-app/scanharness.html', r => r.fulfill({ contentType: 'text/html', body: HARNESS }));
  const q = await c0.newPage(); await q.goto(base + '/beta/retail-app/scanharness.html'); await q.evaluate(RAHMEN); await q.evaluate(() => FAScanner.ladeZxing());
  const bilder = { 'Customer Karte (inline)': cu.karte, 'Customer Groß anzeigen (senkrecht)': cu.gross, 'Customer Druckansicht': cu.druck };
  for (const [k, u] of Object.entries(bilder)) { const d = await dekodiere(q, u); ok('A zxing liest ' + k + ' → ' + CODE, d === CODE, String(d)); }
  let pdfTreffer = [];
  for (let i = 0; i < cu.pdfSeiten.length; i++) { const d = await dekodiere(q, cu.pdfSeiten[i], true); if (d) pdfTreffer.push('S' + (i + 1) + ':' + d); }
  ok('A Customer-PDF enthält ' + CODE, pdfTreffer.some(x => x.endsWith(CODE)), pdfTreffer.join(' '));
  ok('A Customer-PDF enthält auch die Becker-Lebensmittelkarte ' + BECKER, pdfTreffer.some(x => x.endsWith(BECKER)), pdfTreffer.join(' '));
  // Kamerabilder: verkleinert, unscharf, leicht schräg, Rauschen
  for (const [k, u] of [['karte', cu.karte], ['gross', cu.gross], ['druck', cu.druck]]) {
    for (const [nm, o] of [['Kamera hoch', { fw: 1080, fh: 1920, f: 0.5, blur: 0.6, winkel: 2, kontrast: 0.8, rauschen: 4 }], ['um 90° gedreht', { fw: 1080, fh: 1920, f: 0.5, blur: 0.5, winkel: 90, kontrast: 0.85, rauschen: 3 }]]) {
      const r = await q.evaluate(async ([u, o]) => { const cv = await window.__rahmen(u, o); return FAScanner.dekodiereQuelle(cv, cv.width, cv.height, null, '1d'); }, [u, o]);
      ok('A Kamerabild ' + k + ', ' + nm + ' → ' + CODE, r === CODE, String(r));
    }
  }
  const t = await q.evaluate(() => [FAScanner.pruefeCode('FAPK1472914090000274'), FAScanner.pruefeCode('*fapk1472914090000274*'), FAScanner.pruefeCode('FA-PK-14729140-900002-74'),
    FAScanner.pruefeCode('FAPK1472914090000275'), FAScanner.pruefeCode('FAPK1472914090000274'.replace('FAPK', 'F1PK'))]);
  ok('A Prüfziffer/Präfix: FAPK…74, Sternchen, Kartennummer gültig; …75 und F1PK verworfen', t[0] === CODE && t[1] === CODE && t[2] === CODE && t[3] === null && t[4] === null, JSON.stringify(t));

  const dk = await desktopBilder(b);
  ok('B Desktop: Strichcode der Zusatzkarte A4 trägt ' + CODE, dk['a4-label'] === 'Strichcode ' + CODE, dk['a4-label']);
  ok('B Desktop: Strichcode der Zusatzkarte A6 trägt ' + CODE, dk['a6-label'] === 'Strichcode ' + CODE && /a6/.test(dk['a6-klasse']), dk['a6-label'] + ' ' + dk['a6-klasse']);
  for (const k of ['a4-schirm', 'a6-schirm', 'a4-pdf', 'a6-pdf']) { const d = await dekodiere(q, dk[k], /pdf/.test(k)); ok('B zxing liest Desktop ' + k + ' → ' + CODE, d === CODE, String(d)); }
  await c0.close();

  const O = { fw: 1080, fh: 1920, f: 0.5, blur: 0.5, winkel: 1, kontrast: 0.85, rauschen: 3 };
  const DET = {
    'ohne Browser-Detektor': 'delete window.BarcodeDetector;',
    'Detektor hängt': 'window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve(["code_39"]); } detect() { return new Promise(function () {}); } };',
    'Detektor ohne Code 39': 'window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve(["qr_code"]); } detect() { return Promise.resolve([]); } };',
    'Detektor liest richtig': 'window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve(["code_39","qr_code"]); } detect() { return Promise.resolve([{ rawValue: "' + CODE + '" }]); } };'
  };
  const kameraFaelle = [['Customer Karte (inline)', cu.karte, O], ['Customer Groß anzeigen (senkrecht)', cu.gross, O], ['Customer Druckansicht', cu.druck, O],
    ['Customer Karte, um 90° gedreht', cu.karte, Object.assign({}, O, { winkel: 90 })], ['Desktop A6 (senkrecht, ganzes Blatt)', dk['a6-pdf'], O], ['Desktop A4 (ganzes Blatt)', dk['a4-pdf'], Object.assign({}, O, { f: 0.5 })]];
  for (const [k, u, o] of kameraFaelle) for (const [bd, js] of Object.entries(DET)) {
    if (bd !== 'ohne Browser-Detektor' && !/inline/.test(k)) continue;
    const r = await kameraLauf(b, 'Total', u, o, js);
    ok('C Total, Kamera, ' + k + ' (' + bd + '): Personenseite ' + WORT, angenommen(r), JSON.stringify(r.screens) + ' ' + r.info + ' | ' + r.meldung + ' | ' + r.status);
    ok('C keine Seitenfehler (' + k + ', ' + bd + ')', r.errs.length === 0, r.errs.join(' | '));
  }
  { const r = await kameraLauf(b, 'Netto', cu.karte, O, DET['ohne Browser-Detektor']);
    ok('D Netto, Kamera, Zusatzkarte: gelesen, aber abgelehnt „nur an der Total-Tankstelle Musterstadt“', !r.screens.includes('s-person') && /nur an der Total-Tankstelle Musterstadt/.test(r.meldung), r.meldung); }
  const hand = ['FAPK1472914090000274', 'fapk1472914090000274', 'FAPK 14729140 900002 74', '*FAPK1472914090000274*', '1472914090000274', NUMMER, 'FA-PK-14729140-900002', '900002'];
  for (const e of hand) { const r = await handLauf(b, 'Total', e); ok('E Total, Handeingabe ' + JSON.stringify(e) + ': angenommen', angenommen(r), JSON.stringify(r.screens) + ' ' + r.meldung); }
  for (const e of ['FA-PK-14729140-900002-75', 'FAPK1472914090000275']) { const r = await handLauf(b, 'Total', e); ok('E Total, Handeingabe ' + e + ' (falsche Prüfziffer): nicht angenommen', !r.screens.includes('s-person'), JSON.stringify(r.screens) + ' ' + r.meldung); }
  { const c = await customerBilderBecker(b); const r = await kameraLauf(b, 'Total', c, O, DET['ohne Browser-Detektor']);
    ok('D Total, Kamera, Becker-Lebensmittelkarte: gelesen, aber abgelehnt „nur die Zusatzkarte“', !r.screens.includes('s-person') && /nur die Zusatzkarte/.test(r.meldung), r.meldung + ' ' + r.feld); }
  { const r = await handLauf(b, 'Netto', CODE); ok('D Netto, Handeingabe Zusatzkarte: abgelehnt „nur an der Total-Tankstelle Musterstadt“', !r.screens.includes('s-person') && /nur an der Total-Tankstelle Musterstadt/.test(r.meldung), r.meldung); }
  { const r = await handLauf(b, 'Total', BECKER); ok('D Total, Handeingabe Becker-Lebensmittelkarte: abgelehnt', !r.screens.includes('s-person') && /nur die Zusatzkarte/.test(r.meldung), r.meldung); }

  await b.close();
  console.log(`\n${okc} OK, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
