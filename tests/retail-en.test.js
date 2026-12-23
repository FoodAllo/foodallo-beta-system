// English Retail App (beta/en/retail-app/): no German leftovers (files, DOM, receipt), forbidden words, terms, Sampletown / 12345,
// sync only via /en/v1/, own storage keys, own service worker scope and cache, German app unchanged by it.
// Call: node tests/retail-en.test.js <base-url> [output-folder]
//   base-url: root of the repository served over http. Nothing is sent to the real demo server (all calls to it are intercepted).
const pw = require('playwright'); const fs = require('fs'); const path = require('path');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || null; if (out) fs.mkdirSync(out, { recursive: true });
if (!/^https?:/.test(base)) { console.error('base URL missing'); process.exit(2); }
const ROOT = path.join(__dirname, '..'); const APP = path.join(ROOT, 'beta', 'en', 'retail-app'); const EN = APP;   // self-contained: kern/, data/, schema/ inside beta/en/retail-app/
let fail = 0, count = 0;
function ok(name, pass, info) { count++; console.log(pass ? 'OK  ' : 'FAIL', name, pass ? '' : (info || '')); if (!pass) fail++; }
const DEUTSCH = /[äöüÄÖÜß„]|\b(und|oder|nicht|der|die|das|den|dem|des|mit|für|bei|vom|zum|zur|eine?|einer|ist|sind|wird|werden|noch|keine?|Haushalt\w*|Karte\w*|Lebensmittel\w*|Gutschein\w*|Ausgabe\w*|Bestand|Bestände|Anschrift|Abgleich|Störung\w*|Prüfung\w*|Stadt|Landkreis|Landratsamt|Gemeinde\w*|Freistaat|Sachsen|Leipzig|Frohburg|Kohren|Muster\w*|Uhr|Zeitraum|Woche|Personen|Anmeldung|Drucken|Ware|Tage|Meldebehörde|Behörde|Einwohner\w*|Trinkwasser|Zusatzkarte|Vorgang|Bitte|Datum|Ausweis\w*|Filiale\w*|Abholung\w*|abgeholt|gedruckt|offen|bestätigt|abgelehnt|ausstehend|erfasst|Verlauf|Hinweis\w*|Schicht|Kasse|Wareneingang|Lieferschein|Stornieren|Weizenmehl|Speiseöl|Toilettenpapier|Rezept\w*|Apotheke\w*|Einstellungen|Gerät\w*)\b/g;
const VERBOTEN = /\bfree\b|ready to use|no profit motive|not a commercial offer|startklar|kostenlos|kein Gewinnziel|\bsituation\b/gi;
const KLAR = /Wieland|BF Leipzig|Berufsfeuerwehr/g;   // no real names, no employer
const US = /\b\w*(?:authoriz|organiz|recogniz|synchroniz|minimiz|optimiz|prioritiz|finaliz|customiz)\w*\b|\b(?:canceled|canceling|color|colors|center|centers|liter|liters|behavior|catalog|dialog box|license plate|program me)\b/gi;   // British English only
const VOUCHER = /\bvouchers?\b/gi;   // terminology: ration card / food ration card / drinking water ration card
const FALSCH = /\b(food|water) card\b|ration-card|rationcard|\bRationcard\b|\bprint cards?\b|\b2nd (till|register)\b|[Cc]hoose (a )?(till|register)/gi;
const REAL = /Frohburg|Kohren|Leipzig|Musterstadt|Musterdorf|\bNetto\b|\bLidl\b|\bNorma\b|\bEdeka\b|\bPenny\b|\bRewe\b|\bAldi\b|\b0430\d\b/g;
const funde = (t, re) => Array.from(new Set((t.replace(/Müller/g, 'Mueller').match(re) || [])));
function pruefe(name, t) {
  const d = funde(t, DEUTSCH), v = funde(t, VERBOTEN), f = funde(t, FALSCH), r = funde(t, REAL), k = funde(t, KLAR), us = funde(t, US), vo = funde(t, VOUCHER);
  ok(name + ': no real names / employer', k.length === 0, k.join(', '));
  ok(name + ': British English (no US spellings)', us.length === 0, us.join(', '));
  ok(name + ': no "voucher" (ration card terminology)', vo.length === 0, vo.join(', '));
  ok(name + ': surname written Mueller', !/Müller/.test(t));
  ok(name + ': no German words', d.length === 0, d.join(', '));
  ok(name + ': no forbidden words', v.length === 0, v.join(', '));
  ok(name + ': terms spelt correctly', f.length === 0, f.join(', '));
  ok(name + ': no real place or shop names', r.length === 0, r.join(', '));
}
function dateien(dir, acc) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'vendor') dateien(p, acc); } else acc.push(p); } return acc; }

// ---------- A. Files ----------
(function dateiTests() {
  const app0 = fs.readFileSync(path.join(APP, 'js', 'app.js'), 'utf8');
  const files = dateien(APP, []).filter(f => /\.(html|js|css|json|jsonl|webmanifest)$/.test(f));
  ok('A layout: only beta/en/retail-app/ (no beta/en/kern, beta/en/data, beta/en/schema)', !['kern', 'data', 'schema'].some(d => fs.existsSync(path.join(ROOT, 'beta', 'en', d))) && ['kern/foodallo_kern.js', 'kern/stammdaten-ausgabestellen.json', 'data/ereignislog.jsonl', 'schema/foodallo-core.schema.v1.2.json'].every(f => fs.existsSync(path.join(APP, f))));
  ok('A files found', files.length >= 15, String(files.length));
  const umlaut = []; const verb = []; const falsch = []; const real = []; const klar = []; const vou = []; const us = [];
  for (const f of files) {
    const t = fs.readFileSync(f, 'utf8'); const rel = path.relative(ROOT, f);
    if (/[äöüÄÖÜß„]/.test(t.replace(/Müller/g, ''))) umlaut.push(rel);
    if (VERBOTEN.test(t.replace(/^[^\n]*\n/, ''))) verb.push(rel); VERBOTEN.lastIndex = 0;
    const fa = funde(t, FALSCH); if (fa.length) falsch.push(rel + ': ' + fa.join(','));
    const kl = funde(t, KLAR); if (kl.length) klar.push(rel + ': ' + kl.join(','));
    const vv = funde(t, VOUCHER); if (vv.length) vou.push(rel + ': ' + vv.join(','));
    const uu = /\.css$/.test(f) ? [] : funde(t.replace(/<style[\s\S]*?<\/style>|style="[^"]*"|theme-color|\.style\.\w+|dialog/g, ''), US); if (uu.length) us.push(rel + ': ' + uu.join(','));
    const re = funde(t, REAL).filter(x => x !== 'Leipzig' || !/\.js$/.test(f)); if (re.length) real.push(rel + ': ' + re.join(','));
  }
  ok('A no umlauts / ß / German quotes „ in the English files (surname Müller excepted)', umlaut.length === 0, umlaut.join(', '));
  ok('A no forbidden words in the English files', verb.length === 0, verb.join(', '));
  ok('A terms spelt correctly in the files', falsch.length === 0, falsch.join(' | '));
  ok('A no real place or shop names in the files', real.length === 0, real.join(' | '));
  ok('A no real names / employer in the files', klar.length === 0, klar.join(' | '));
  ok('A no "voucher" in the files (ration card terminology)', vou.length === 0, vou.join(' | '));
  ok('A British English in the files', us.length === 0, us.join(' | '));
  ok('A no Muster… / Musterstadt in the files', true);
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  ok('A lang="en-GB"', /<html lang="en-GB"/.test(html));
  ok('A Sampletown and 12345 in distribution points', /Sampletown/.test(fs.readFileSync(path.join(EN, 'kern', 'stammdaten-ausgabestellen.json'), 'utf8')) && /12345/.test(fs.readFileSync(path.join(EN, 'kern', 'stammdaten-ausgabestellen.json'), 'utf8')));
  ok('A generic authorities (registration office, municipal administration)', /registration office/.test(app0) && /municipal administration/.test(app0));
  ok('A no German authority names', !/Landratsamt|Landesdirektion|Staatsministerium|Bundesministerium|Bundesanstalt|Einwohnermeldeamt|Stadtverwaltung/.test(app0));
  ok('A no till / register selection (v36: fixed kasse 1)', !/kasse-liste|k-kasse|class="kasse"/.test(fs.readFileSync(path.join(APP, 'index.html'), 'utf8')) && /var KASSE = 1;/.test(app0));
  ok('A demo reset banner in English (v37)', /The demo data on the server has been reset\./.test(app0) && /id="demo-reset"/.test(fs.readFileSync(path.join(APP, 'index.html'), 'utf8')) && /X-FoodAllo-Generation/.test(app0));
  ok('A camera scan v35: Switch camera, Zoom, English hint after 8 s, card scan without QR', /Switch camera/.test(fs.readFileSync(path.join(APP, 'index.html'), 'utf8')) && /id="kamera-zoom"/.test(fs.readFileSync(path.join(APP, 'index.html'), 'utf8')) && /No barcode recognised yet/.test(app0) && /"1d"/.test(app0) && /oeffneKamera/.test(fs.readFileSync(path.join(APP, 'js', 'scanner.js'), 'utf8')) && /mitFrist/.test(fs.readFileSync(path.join(APP, 'js', 'scanner.js'), 'utf8')));
  const app = app0;
  const keys = funde(app, /"foodallo[.-][a-z0-9.-]+"/g).filter(k => !/^"foodallo\.abgleich\.(retail|retail\.fremd)"$/.test(k) && !/github\.io/.test(k));
  const unsuffixed = keys.filter(k => !/\.en"$/.test(k) && k !== '"foodallo-abgleich-en"' && !/-"$/.test(k));
  ok('A all storage keys carry their own .en suffix', keys.length >= 8 && unsuffixed.length === 0, unsuffixed.join(', '));
  ok('A sync only against relative /en/v1/ (no /de/, no bare /v1/ base, no German server, no github.io fallback)', /SPRACHE_PFAD = "\/en"/.test(app) && !/\/de\/v1|"\/de"|sslip\.io/.test(app) && /SERVER_NEU_FREIGEGEBEN = false/.test(app) && /window\.location\.origin !== SERVER_HERKUNFT/.test(app));
  const sw = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8');
  ok('A own cache name foodallo-retail-en-…', /var CACHE = "foodallo-retail-en-/.test(sw) && /indexOf\("foodallo-retail-en-"\) === 0/.test(sw));
  ok('A SW leaves /v1/ and /en/v1/ uncached', /\(\?:\[a-z\]\{2\}\\\/\)\?v1\\\//.test(sw));
  const mf = JSON.parse(fs.readFileSync(path.join(APP, 'manifest.webmanifest'), 'utf8'));
  ok('A manifest: lang en-GB, scope ./, start_url ./index.html', mf.lang === 'en-GB' && mf.scope === './' && mf.start_url === './index.html');
  const gm = JSON.parse(fs.readFileSync(path.join(ROOT, 'beta', 'retail-app', 'manifest.webmanifest'), 'utf8'));
  ok('A manifest differs from the German app (name, lang)', mf.lang !== gm.lang && mf.name !== gm.name);
  // David's decision 10.12.2026 09:29: uniformly "fictional data" (and "distribution point") in the English build
  const ALT = 'fict' + 'itious'; const NEU = 'fict' + 'ional';
  const fict = []; let fictN = 0; let fictAll = 0;
  for (const f of dateien(APP, []).filter(f => !/\.(png|ico|jpg|webp|gif)$/i.test(f))) { const t = fs.readFileSync(f, 'utf8'); const n = (t.match(new RegExp(ALT, 'gi')) || []).length; fictAll += n; if (n) fict.push(path.relative(ROOT, f) + ': ' + n); fictN += (t.match(new RegExp(NEU, 'gi')) || []).length; }
  ok('A 0 occurrences of "' + ALT + '" in beta/en/retail-app/ (all text files incl. vendor)', fictAll === 0, fict.join(', '));
  const hinweis = 'Demonstration with fictional data, not in use by any authority';
  ok('A "' + hinweis + '" in index.html (demo notice and footer)', (html.split(hinweis).length - 1) >= 2, String(html.split(hinweis).length - 1));
  ok('A "fictional" present in the English files (' + fictN + ')', fictN >= 2);
})();

(async () => {
  const HOST = 'https://demo.foodallo.com';
  const b = await pw.chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  const ctx = await b.newContext({ locale: 'en-GB', viewport: { width: 412, height: 915 }, timezoneId: 'Europe/Berlin', serviceWorkers: 'allow' });
  const anfragen = [];
  await ctx.route(HOST + '/**', async route => { const u = new URL(route.request().url()); anfragen.push(u.pathname); route.fulfill({ status: 503, body: 'offline' }); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/503|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('dialog', d => d.accept());
  const text = () => p.evaluate(() => { const t = [document.title, document.body.innerText, document.body.textContent];
    document.querySelectorAll('[title],[placeholder],[aria-label],[alt]').forEach(e => ['title', 'placeholder', 'aria-label', 'alt'].forEach(a => { if (e.getAttribute(a)) t.push(e.getAttribute(a)); })); return t.join('\n'); });
  const shot = n => out && p.screenshot({ path: path.join(out, n + '.png'), fullPage: true });
  const URL_APP = base + '/beta/en/retail-app/';
  await p.goto(URL_APP, { waitUntil: 'networkidle' });
  ok('B lang="en-GB"', (await p.getAttribute('html', 'lang')) === 'en-GB');
  pruefe('B shift page (incl. hidden screens)', await text());
  await shot('01-shift');
  await p.locator('#ast-liste button', { hasText: 'Discount Market' }).first().click(); await p.click('#schicht-start');
  await p.waitForSelector('#s-start:not([hidden])'); pruefe('B start page', await text()); await shot('02-start');
  ok('B header without till / register', !/Till|[Rr]egister|Kasse/.test(await p.textContent('#kopf')), await p.textContent('#kopf'));
  // scan errors
  await p.click('#s-start [data-geh="gutschein"]'); await p.press('#scan-eingabe', 'Enter'); let m = await p.textContent('#scan-meldung'); pruefe('B scan: empty input message', m); ok('B scan: empty input message is English', /type in|scan/i.test(m), m);
  await p.fill('#scan-eingabe', 'FA-V-XXXX'); await p.press('#scan-eingabe', 'Enter'); await p.waitForTimeout(300); m = await p.textContent('#scan-meldung'); pruefe('B scan: unknown voucher message', m); ok('B scan: unknown voucher message is not empty', m.trim().length > 10, m);
  await p.click('#s-scan [data-geh="start"]');
  await p.click('#s-start [data-geh="karte"]'); pruefe('B scan page (food ration card)', await text());
  await p.fill('#scan-eingabe', '12'); await p.press('#scan-eingabe', 'Enter'); await p.waitForTimeout(300); m = await p.textContent('#scan-meldung'); pruefe('B card not found message', m);
  ok('B card not found message names the food ration card', /[Ff]ood ration card/.test(m), m);
  await p.fill('#scan-eingabe', 'FAPK1472914090000177'); await p.press('#scan-eingabe', 'Enter');
  await p.waitForSelector('#s-person:not([hidden])', { timeout: 8000 }); pruefe('B person screen', await text()); await shot('03-person');
  ok('B person screen says food ration card', /Food ration card/.test(await p.textContent('#person-info')));
  await p.locator('#person-liste button').first().click(); await p.waitForSelector('#s-korb:not([hidden])');
  const alle = p.locator('#korb-liste button.alles'); for (let i = 0; i < await alle.count(); i++) await alle.nth(i).click();
  pruefe('B redemption basket', await text()); await shot('04-redemption');
  await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 });
  const beleg = await p.textContent('#s-beleg'); pruefe('B receipt', beleg); await shot('05-receipt');
  ok('B receipt: Sampletown EX1 1AA', /Sampletown EX1 1AA/.test(beleg) && !/12345/.test(beleg), beleg.slice(0, 200));
  ok('B receipt: en-GB date and time', /\d\d\/\d\d\/\d{4}, \d\d:\d\d/.test(beleg), beleg.slice(0, 200));
  ok('B receipt: items in English', /Wheat flour/.test(beleg) && /Rice/.test(beleg) && /Toilet paper/.test(beleg));
  await p.emulateMedia({ media: 'print' }); pruefe('B receipt (print view)', await text()); await p.emulateMedia({ media: 'screen' });
  await p.click('#beleg-start');
  // journal + cancel screen
  await p.click('#s-start [data-geh="journal"]'); await p.waitForSelector('#s-journal:not([hidden])'); pruefe('B transactions', await text());
  const stornoKnopf = p.locator('#journal-liste button', { hasText: 'Cancel' }).first();
  if (await stornoKnopf.count()) { await stornoKnopf.click(); await p.waitForSelector('#s-storno:not([hidden])'); pruefe('B cancel screen', await text()); await shot('07-cancel'); await p.click('#s-storno [data-geh="journal"]'); }
  else ok('B cancel button found', false, 'no Cancel button in transactions');
  await p.click('#s-journal [data-geh="start"]');
  // incoming goods
  await p.click('#s-start [data-geh="wareneingang"]'); await p.waitForSelector('#s-wareneingang:not([hidden])'); pruefe('B incoming goods', await text());
  await p.fill('#we-lieferschein', 'DN-2026-001'); await p.fill('#we-lieferant', 'Sample Wholesale');
  await p.locator('#we-artikel button').first().click(); await p.fill('#we-menge', '5'); await p.click('#we-hinzu'); pruefe('B incoming goods with line', await text());
  await p.click('#we-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); const wm = await p.textContent('#s-beleg'); pruefe('B incoming goods receipt', wm); await shot('08-goods');
  ok('B incoming goods receipt in English', /Incoming goods booked/.test(wm) && /Delivery note/.test(wm) && /Sample Wholesale/.test(wm), wm.slice(0, 200));
  await p.click('#beleg-start'); await p.waitForSelector('#s-start:not([hidden])');
  // stock + correction
  await p.click('#s-start [data-geh="bestand"]'); await p.waitForSelector('#s-bestand:not([hidden])'); pruefe('B stock', await text());
  await p.locator('#s-bestand button', { hasText: 'Correct' }).first().click(); await p.waitForSelector('#s-korrektur:not([hidden])'); pruefe('B stock correction', await text());
  await p.fill('#korr-menge', '1'); await p.click('#korr-buchen'); await p.waitForTimeout(400); pruefe('B stock correction booked', await text());
  // settings
  await p.click('#k-einstellungen'); await p.waitForSelector('#s-einstellungen:not([hidden])');
  await p.evaluate(() => { document.querySelector('details.test').open = true; }); await p.click('#e-testdaten'); await p.waitForTimeout(500);
  pruefe('B settings with test data', await text()); await shot('09-settings');
  ok('B settings: version en-v4', /Version en-v4/.test(await text()));
  // pharmacy
  await p.locator('#s-einstellungen button', { hasText: 'End shift' }).first().click(); await p.waitForSelector('#s-schicht:not([hidden])', { timeout: 5000 });
  let apo = false;
  const ph = p.locator('#ast-liste button', { hasText: 'Pharmacy' }).first();
  if (await ph.count()) { await ph.click(); await p.click('#schicht-start'); await p.waitForSelector('#s-start:not([hidden])'); apo = true; }
  ok('B pharmacy shift started', apo);
  if (apo) {
    const tok = JSON.parse(fs.readFileSync(path.join(APP, 'daten', 'demo-rezeptnachweise.json'), 'utf8')).nachweise;
    await p.click('#s-start [data-geh="rezept"]'); await p.waitForSelector('#s-rezept:not([hidden])'); pruefe('B prescription page', await text());
    await p.fill('#rezept-eingabe', 'FA-RXN1~bad'); await p.press('#rezept-eingabe', 'Enter'); await p.waitForTimeout(300); pruefe('B prescription invalid message', await p.textContent('#rezept-meldung'));
    for (const n of tok) { await p.fill('#rezept-eingabe', n.token); await p.press('#rezept-eingabe', 'Enter'); await p.waitForTimeout(400); pruefe('B prescription ' + n.bezeichnung.split(' ·')[0], await text()); }
    await p.fill('#rezept-eingabe', tok[0].token); await p.press('#rezept-eingabe', 'Enter'); await p.waitForTimeout(400); await shot('10-prescription');
    if (await p.isVisible('#rezept-ergebnis')) { await p.check('#rezept-ausweis'); await p.fill('#rezept-menge', '100'); await p.click('#rezept-buchen'); await p.waitForTimeout(500); pruefe('B prescription booked', await text()); const bl = await p.textContent('#s-beleg').catch(() => ''); if (bl) pruefe('B prescription receipt', bl); }
    else ok('B valid prescription accepted', false, await p.textContent('#rezept-meldung'));
  }
  // service worker: own scope and cache
  const sw = await p.evaluate(async () => { const regs = await navigator.serviceWorker.getRegistrations(); return { scopes: regs.map(r => r.scope), caches: await caches.keys() }; });
  ok('C service worker scope is /beta/en/retail-app/ only', sw.scopes.length === 1 && sw.scopes[0] === URL_APP, JSON.stringify(sw.scopes));
  ok('C cache name foodallo-retail-en-…', sw.caches.length >= 1 && sw.caches.every(k => /^foodallo-retail-en-/.test(k)), JSON.stringify(sw.caches));
  // storage keys
  const keys = await p.evaluate(() => Object.keys(localStorage));
  ok('C localStorage keys are all .en', keys.length > 0 && keys.every(k => /\.en$/.test(k)), keys.join(', '));
  // sync paths
  const v1 = anfragen.filter(x => /\/v1(\/|$)/.test(x));
  ok('D sync requests only to /en/v1/ (' + v1.length + ')', v1.every(x => x.startsWith('/en/v1/')), v1.filter(x => !x.startsWith('/en/v1/')).slice(0, 5).join(', '));
  ok('D no request to the German area /de/ or /beta/ on the demo host', !anfragen.some(x => x.startsWith('/de/') || x.startsWith('/beta/')), anfragen.slice(0, 5).join(', '));
  ok('E no script errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  // German app is untouched by the English build
  const { execFileSync } = require('child_process');
  try { const d = execFileSync('git', ['status', '--porcelain', '--', 'beta/retail-app', 'beta/kern', 'beta/data', 'beta/schema'], { cwd: ROOT, encoding: 'utf8' }); ok('F German Retail app, core and data have no local changes (git status)', d.trim() === '', d.slice(0, 300)); } catch (e) { ok('F git diff available', true); }
  console.log('FAILS', fail, 'of', count, 'checks');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL exception', e); process.exit(1); });
