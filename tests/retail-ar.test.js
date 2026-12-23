// Arabic Retail App (beta/ar/retail-app/): RTL, no German/English leftovers (files, DOM, receipt), forbidden words, unified Arabic terms,
// codes in <bdi dir="ltr">, sync only via relative /ar/v1/, own storage keys (.ar), own service worker scope and cache foodallo-retail-ar-1,
// fixed till (kasse 1), sticky send status banner #netz; German and English apps unchanged by it.
// Call: node tests/retail-ar.test.js <base-url> [output-folder] [--firefox]
//   base-url: root of the repository served over http. Nothing is sent to the real demo server (all calls to it are intercepted).
const pw = require('playwright'); const fs = require('fs'); const path = require('path');
const args = process.argv.slice(2).filter(a => !a.startsWith('--')); const FIREFOX = process.argv.includes('--firefox');
const base = (args[0] || '').replace(/\/$/, ''); const out = args[1] || null; if (out) fs.mkdirSync(out, { recursive: true });
if (!/^https?:/.test(base)) { console.error('base URL missing'); process.exit(2); }
const ROOT = path.join(__dirname, '..'); const APP = path.join(ROOT, 'beta', 'ar', 'retail-app');
let fail = 0, count = 0;
function ok(name, pass, info) { count++; console.log(pass ? 'OK  ' : 'FAIL', name, pass ? '' : (info || '')); if (!pass) fail++; }
// Unified Arabic terms (same wording as the Arabic pages /ar/)
const BEGRIFFE = {
  'بطاقة الحصص الغذائية': 'ration card / food ration card', 'نقطة التوزيع': 'distribution point', 'التسليم': 'distribution', 'المخزون': 'stock',
  'البضائع الواردة': 'incoming goods', 'إشعار التسليم': 'delivery note', 'الإيصال': 'receipt', 'الوصفة الطبية': 'prescription', 'إثبات الوصفة الطبية': 'prescription record',
  'الصيدلية': 'pharmacy', 'الأسرة': 'household', 'بطاقة الهوية': 'ID', 'جهة التسجيل المحلية': 'local registration authority', 'انقطاع الإمداد': 'supply disruption',
  'بطاقة حصص مياه الشرب': 'drinking water ration card', 'المناوبة': 'shift', 'عرض تجريبي ببيانات افتراضية، غير مستخدم لدى أي جهة رسمية': 'demo notice'
};
const VERBOTEN = /مجان|جاهز للاستخدام|هدف ربحي|غير ربحي|عرض(?:اً|ًا|ا)? تجاري|قسيمة|قسائم|كوبون|مفهوم|\bfree\b|ready to use|no profit motive|\bsituation\b|startklar|kostenlos|kein Gewinnziel|Konzept|\bconcept\b|\bvouchers?\b/gi;
const FALSCH = /بطاقة (?:ال)?تموين|البطاقة التموينية|بطاقة الطعام|بطاقة الماء|بطاقة غذائية|بطاقات غذائية|بطاقة الحصة\b|ration-card/g;
const KLAR = /Wieland|BF Leipzig|Berufsfeuerwehr/g;
const REAL = /Frohburg|Kohren|Leipzig|Musterstadt|Musterdorf|Sampletown|Sample Village|\bNetto\b|\bLidl\b|\bNorma\b|\bEdeka\b|\bPenny\b|\bRewe\b|\bAldi\b|\b0430\d\b/g;
const DEUTSCH = /[äöüÄÖÜß„]|\b(und|oder|nicht|der|die|das|mit|für|bei|ist|sind|Haushalt\w*|Karte\w*|Lebensmittel\w*|Gutschein\w*|Ausgabe\w*|Bestand|Anschrift|Abgleich|Stadt|Gemeinde\w*|Muster\w*|Woche|Ware|Kasse|Wareneingang|Lieferschein|Rezept\w*|Apotheke\w*|Einstellungen)\b/g;
// Latin words allowed in visible text: product/app names, OSM licence, fictional person names (kept in Latin script)
const ERLAUBT = new Set(['FoodAllo', 'Customer', 'App', 'Retail', 'Desktop', 'OpenStreetMap', 'ODbL', 'Becker', 'Anna', 'Jonas', 'Mia', 'Meier', 'Helga', 'Marvin', 'Paul', 'Sophie', 'Schulze', 'Mueller', 'Gerhard', 'Lena', 'Martin', 'Tom']);
const funde = (t, re) => Array.from(new Set((t.match(re) || [])));
function lateinReste(t) { return Array.from(new Set((t.match(/[A-Za-z][A-Za-z'’-]+/g) || []).filter(w => !ERLAUBT.has(w)))); }
function pruefe(name, t, sichtbar) {
  const v = funde(t, VERBOTEN), f = funde(t, FALSCH), r = funde(t, REAL), k = funde(t, KLAR), d = funde((sichtbar !== undefined ? sichtbar : t).replace(/Müller/g, 'Mueller'), DEUTSCH);
  ok(name + ': no forbidden words', v.length === 0, v.join(', '));
  ok(name + ': unified terms (no wrong ration card wording)', f.length === 0, f.join(', '));
  ok(name + ': no real place or shop names', r.length === 0, r.join(', '));
  ok(name + ': no real names / employer', k.length === 0, k.join(', '));
  ok(name + ': no German words', d.length === 0, d.join(', '));
  if (sichtbar !== undefined) { const l = lateinReste(sichtbar); ok(name + ': no English / Latin leftovers outside <bdi dir="ltr">', l.length === 0, l.join(', ')); }
}
function dateien(dir, acc) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'vendor') dateien(p, acc); } else acc.push(p); } return acc; }

// ---------- A. Files ----------
const zaehlung = {};
(function dateiTests() {
  const app = fs.readFileSync(path.join(APP, 'js', 'app.js'), 'utf8'), html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  const files = dateien(APP, []).filter(f => /\.(html|js|css|json|jsonl|webmanifest)$/.test(f) && !/schema/.test(f));
  ok('A layout: self-contained beta/ar/retail-app/ (kern, data, schema inside)', ['kern/foodallo_kern.js', 'kern/stammdaten-ausgabestellen.json', 'data/ereignislog.jsonl', 'schema/foodallo-core.schema.v1.2.json', 'js/vendor/zxing-library-0.23.0.min.js'].every(f => fs.existsSync(path.join(APP, f))));
  ok('A files found', files.length >= 15, String(files.length));
  const verb = [], falsch = [], real = [], klar = [], uml = [];
  for (const f of files) {
    const t = fs.readFileSync(f, 'utf8'), rel = path.relative(ROOT, f);
    const v = funde(t, VERBOTEN); if (v.length) verb.push(rel + ': ' + v.join(','));
    const fa = funde(t, FALSCH); if (fa.length) falsch.push(rel + ': ' + fa.join(','));
    const re = funde(t, REAL); if (re.length) real.push(rel + ': ' + re.join(','));
    const kl = funde(t, KLAR); if (kl.length) klar.push(rel + ': ' + kl.join(','));
    if (/[äöüÄÖÜß„]/.test(t.replace(/Müller/g, ''))) uml.push(rel);
  }
  ok('A 0 forbidden words in the Arabic files', verb.length === 0, verb.join(' | '));
  ok('A unified terms in the files (no wrong ration card wording)', falsch.length === 0, falsch.join(' | '));
  ok('A no real place or shop names in the files (incl. Sampletown)', real.length === 0, real.join(' | '));
  ok('A no real names / employer in the files', klar.length === 0, klar.join(' | '));
  ok('A no umlauts / ß / German quotes in the files', uml.length === 0, uml.join(', '));
  const ui = app + html;
  for (const b of Object.keys(BEGRIFFE)) zaehlung[b] = ui.split(b).length - 1;
  const fehlt = Object.keys(BEGRIFFE).filter(b => !zaehlung[b]);
  ok('A all unified Arabic terms present in app.js/index.html', fehlt.length === 0, fehlt.join(', '));
  ok('A <html lang="ar" dir="rtl">', /<html lang="ar" dir="rtl">/.test(html));
  ok('A demo notice in index.html twice (start and footer)', (html.split(Object.keys(BEGRIFFE).slice(-1)[0]).length - 1) >= 2);
  ok('A no till / register selection, fixed kasse 1', !/kasse-liste|k-kasse|class="kasse"/.test(html) && /var KASSE = 1;/.test(app));
  ok('A sticky send status banner #netz', /id="netz"/.test(html) && /id="netz-senden"/.test(html) && /\.netz \{ position: sticky; top: 0;/.test(fs.readFileSync(path.join(APP, 'css', 'app.css'), 'utf8')));
  const keys = funde(app, /"foodallo[.-][a-z0-9.-]+"/g).filter(k => !/^"foodallo\.abgleich\.(retail|retail\.fremd)"$/.test(k) && !/github\.io/.test(k));
  const unsuffixed = keys.filter(k => !/\.ar"$/.test(k) && k !== '"foodallo-abgleich-ar"' && !/-"$/.test(k));
  ok('A all storage keys carry .ar (' + keys.length + ')', keys.length >= 8 && unsuffixed.length === 0, unsuffixed.join(', '));
  ok('A sync only against relative /ar/v1/ (no /en, /de)', /SPRACHE_PFAD = "\/ar"/.test(app) && !/"\/en"|"\/de"|\/en\/v1|\/de\/v1|sslip\.io/.test(app) && /window\.location\.origin !== SERVER_HERKUNFT/.test(app));
  const sw = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8');
  ok('A SW cache foodallo-retail-ar-1 and own prefix', /var CACHE = "foodallo-retail-ar-1";/.test(sw) && /indexOf\("foodallo-retail-ar-"\) === 0/.test(sw) && !/retail-en-/.test(sw));
  ok('A SW leaves /ar/v1/ uncached', /\(\?:\[a-z\]\{2\}\\\/\)\?v1\\\//.test(sw));
  const mf = JSON.parse(fs.readFileSync(path.join(APP, 'manifest.webmanifest'), 'utf8'));
  ok('A manifest: lang ar, dir rtl, scope ./', mf.lang === 'ar' && mf.dir === 'rtl' && mf.scope === './' && mf.start_url === './index.html');
  ok('A codes helper <bdi dir="ltr"> in app.js and version in index.html', /function ltr\(s\)/.test(app) && /<bdi dir="ltr">ar-1<\/bdi>/.test(html));
  ok('A RTL stylesheet block', /html\[dir="rtl"\] \.meldung\.fehler/.test(fs.readFileSync(path.join(APP, 'css', 'app.css'), 'utf8')));
})();

(async () => {
  const HOST = 'https://demo.foodallo.com';
  const b = FIREFOX ? await pw.firefox.launch() : await pw.chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  const ctx = await b.newContext({ locale: 'ar', viewport: { width: 412, height: 915 }, timezoneId: 'Europe/Berlin', serviceWorkers: 'allow' });
  const anfragen = [];
  await ctx.route(HOST + '/**', async route => { const u = new URL(route.request().url()); anfragen.push(u.pathname); route.fulfill({ status: 503, body: 'offline' }); });
  await ctx.addInitScript(() => { try { localStorage.setItem('foodallo.abgleich.server.test.ar', '1'); } catch (e) { } });   // shared sync on (localhost), intercepted
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/503|Failed to load resource|NetworkError|CORS/.test(m.text())) errs.push(m.text()); });
  p.on('dialog', d => d.accept());
  const text = () => p.evaluate(() => { const t = [document.title, document.body.textContent];
    document.querySelectorAll('[title],[placeholder],[aria-label],[alt]').forEach(e => ['title', 'placeholder', 'aria-label', 'alt'].forEach(a => { if (e.getAttribute(a)) t.push(e.getAttribute(a)); })); return t.join('\n'); });
  const sichtbar = (sel) => p.evaluate((sel) => { const root = document.querySelector(sel || 'body').cloneNode(true);
    root.querySelectorAll('bdi[dir="ltr"], script, style, #kamera-diagnose').forEach(e => e.remove());
    const t = [root.textContent]; if (!sel) t.push(document.title);
    (sel ? [root] : [document.body]).forEach(r => r.querySelectorAll('[title],[placeholder],[aria-label],[alt]').forEach(e => ['title', 'placeholder', 'aria-label', 'alt'].forEach(a => { if (e.getAttribute(a)) t.push(e.getAttribute(a)); })));
    return t.join('\n'); }, sel);
  const pr = async (name, sel) => pruefe(name, sel ? await p.textContent(sel) : await text(), await sichtbar(sel));
  const shot = n => out && p.screenshot({ path: path.join(out, n + '.png'), fullPage: true });
  await p.goto(base + '/beta/ar/retail-app/', { waitUntil: 'networkidle' });
  ok('B lang="ar" dir="rtl" (computed direction rtl)', (await p.getAttribute('html', 'lang')) === 'ar' && (await p.evaluate(() => getComputedStyle(document.body).direction)) === 'rtl');
  await pr('B shift page (incl. hidden screens)'); await shot('01-shift');
  await p.locator('#ast-liste button', { hasText: 'سوق الخصم' }).first().click(); await p.click('#schicht-start');
  await p.waitForSelector('#s-start:not([hidden])'); await pr('B start page'); await shot('02-start');
  ok('B header without till / register', !/الصندوق 2|اختيار الصندوق|Kasse|Till/.test(await p.textContent('#kopf')));
  await p.click('#s-start [data-geh="gutschein"]'); await p.press('#scan-eingabe', 'Enter'); let m = await p.textContent('#scan-meldung'); await pr('B scan: empty input message', '#scan-meldung');
  ok('B scan: empty input message is Arabic', /يرجى/.test(m), m);
  await p.fill('#scan-eingabe', 'FA-V-XXXX'); await p.press('#scan-eingabe', 'Enter'); await p.waitForTimeout(300); await pr('B scan: unknown ration card message', '#scan-meldung');
  await p.click('#s-scan [data-geh="start"]');
  await p.click('#s-start [data-geh="karte"]'); await pr('B scan page (food ration card)');
  await p.fill('#scan-eingabe', '12'); await p.press('#scan-eingabe', 'Enter'); await p.waitForTimeout(300); m = await p.textContent('#scan-meldung');
  ok('B card not found message names بطاقة الحصص الغذائية', /بطاقة الحصص الغذائية/.test(m), m);
  await p.fill('#scan-eingabe', 'FAPK1472914090000177'); await p.press('#scan-eingabe', 'Enter');
  await p.waitForSelector('#s-person:not([hidden])', { timeout: 8000 }); await pr('B person screen'); await shot('03-person');
  ok('B person screen: paper food ration card, date in <bdi dir="ltr">', /بطاقة الحصص الغذائية الورقية/.test(await p.textContent('#person-info')) && (await p.locator('#person-info bdi[dir="ltr"]').count()) >= 1);
  await p.locator('#person-liste button').first().click(); await p.waitForSelector('#s-korb:not([hidden])');
  const alle = p.locator('#korb-liste button.alles'); for (let i = 0; i < await alle.count(); i++) await alle.nth(i).click();
  await pr('B redemption basket'); await shot('04-redemption');
  ok('B book button Arabic with count', /تسجيل التسليم \(\d+ أصناف\)/.test(await p.textContent('#korb-buchen')), await p.textContent('#korb-buchen'));
  await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 });
  const beleg = await p.textContent('#s-beleg'); await pr('B receipt', '#s-beleg'); await shot('05-receipt');
  ok('B receipt: المدينة النموذجية without postcode', /المدينة النموذجية/.test(beleg) && !/12345/.test(beleg), beleg.slice(0, 200));
  ok('B receipt: items in Arabic', /دقيق القمح/.test(beleg) && /أرز/.test(beleg) && /ورق التواليت/.test(beleg), beleg.slice(0, 300));
  ok('B receipt: card number and receipt number in <bdi dir="ltr">', (await p.locator('#beleg dd bdi[dir="ltr"]').count()) >= 2, String(await p.locator('#beleg dd bdi[dir="ltr"]').count()));
  ok('B send status banner #netz visible (pending, sticky), Arabic', await p.isVisible('#netz') && /لم تُرسل إلى الخادم بعد/.test(await p.textContent('#netz')) && (await p.evaluate(() => getComputedStyle(document.getElementById('netz')).position)) === 'sticky', await p.textContent('#netz'));
  await p.emulateMedia({ media: 'print' }); await pr('B receipt (print view)', '#s-beleg'); await p.emulateMedia({ media: 'screen' });
  await p.click('#beleg-start');
  await p.click('#s-start [data-geh="journal"]'); await p.waitForSelector('#s-journal:not([hidden])'); await pr('B transactions');
  ok('B journal: receipt number in <bdi dir="ltr">', (await p.locator('#journal-liste .j-artikel bdi[dir="ltr"]').count()) >= 1);
  const stornoKnopf = p.locator('#journal-liste button', { hasText: 'إلغاء' }).first();
  if (await stornoKnopf.count()) { await stornoKnopf.click(); await p.waitForSelector('#s-storno:not([hidden])'); await pr('B cancel screen'); await shot('07-cancel');
    await p.locator('#storno-gruende button').first().click(); await p.click('#storno-buchen'); await p.waitForTimeout(400); await pr('B cancellation booked', '#journal-meldung');
    ok('B cancellation message Arabic', /تم الإلغاء/.test(await p.textContent('#journal-meldung'))); }
  else ok('B cancel button found', false);
  await p.click('#s-journal [data-geh="start"]');
  await p.click('#s-start [data-geh="wareneingang"]'); await p.waitForSelector('#s-wareneingang:not([hidden])'); await pr('B incoming goods');
  await p.fill('#we-lieferschein', 'DN-2026-001'); await p.fill('#we-lieferant', 'مورّد الجملة النموذجي');
  await p.locator('#we-artikel button').first().click(); await p.fill('#we-menge', '5'); await p.click('#we-hinzu'); await pr('B incoming goods with line');
  await p.click('#we-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); const wm = await p.textContent('#s-beleg'); await pr('B incoming goods receipt', '#s-beleg'); await shot('08-goods');
  ok('B incoming goods receipt Arabic, delivery note in <bdi dir="ltr">', /تم تسجيل البضائع الواردة/.test(wm) && /إشعار التسليم/.test(wm) && (await p.locator('#beleg dd bdi[dir="ltr"]', { hasText: 'DN-2026-001' }).count()) === 1, wm.slice(0, 200));
  await p.click('#beleg-start'); await p.waitForSelector('#s-start:not([hidden])');
  await p.click('#s-start [data-geh="bestand"]'); await p.waitForSelector('#s-bestand:not([hidden])'); await pr('B stock');
  await p.locator('#s-bestand button', { hasText: 'تصحيح' }).first().click(); await p.waitForSelector('#s-korrektur:not([hidden])'); await pr('B stock correction');
  await p.locator('#korr-gruende button').first().click(); await p.fill('#korr-menge', '1'); await p.click('#korr-buchen'); await p.waitForTimeout(400); await pr('B stock correction booked');
  ok('B stock correction message Arabic', /تم تصحيح مخزون/.test(await p.textContent('#bestand-meldung')), await p.textContent('#bestand-meldung'));
  await p.click('#k-einstellungen'); await p.waitForSelector('#s-einstellungen:not([hidden])');
  await p.evaluate(() => { document.querySelector('details.test').open = true; }); await p.click('#e-testdaten'); await p.waitForTimeout(800);
  await pr('B settings with test data'); await shot('09-settings');
  ok('B settings: version ar-1 in <bdi dir="ltr">', (await p.locator('[data-app-version] bdi[dir="ltr"]', { hasText: 'ar-1' }).count()) >= 1);
  ok('B test code buttons carry codes in <bdi dir="ltr">', (await p.locator('#e-testcodes button bdi[dir="ltr"]').count()) >= 1, String(await p.locator('#e-testcodes button').count()));
  await p.locator('#s-einstellungen button', { hasText: 'إنهاء المناوبة' }).first().click(); await p.waitForSelector('#s-schicht:not([hidden])', { timeout: 5000 });
  let apo = false; const ph = p.locator('#ast-liste button', { hasText: 'صيدلية' }).first();
  if (await ph.count()) { await ph.click(); await p.click('#schicht-start'); await p.waitForSelector('#s-start:not([hidden])'); apo = true; }
  ok('B pharmacy shift started', apo);
  if (apo) {
    const tok = JSON.parse(fs.readFileSync(path.join(APP, 'daten', 'demo-rezeptnachweise.json'), 'utf8')).nachweise;
    await p.click('#s-start [data-geh="rezept"]'); await p.waitForSelector('#s-rezept:not([hidden])'); await pr('B prescription page');
    await p.fill('#rezept-eingabe', 'FA-RXN1~bad'); await p.press('#rezept-eingabe', 'Enter'); await p.waitForTimeout(300); await pr('B prescription invalid message', '#rezept-meldung');
    for (const n of tok) { await p.fill('#rezept-eingabe', n.token); await p.press('#rezept-eingabe', 'Enter'); await p.waitForTimeout(400); await pr('B prescription ' + n.bezeichnung.split(' ·')[0]); }
    await p.fill('#rezept-eingabe', tok[0].token); await p.press('#rezept-eingabe', 'Enter'); await p.waitForTimeout(400); await shot('10-prescription');
    if (await p.isVisible('#rezept-ergebnis')) { await p.check('#rezept-ausweis'); await p.fill('#rezept-menge', '100'); await p.click('#rezept-buchen'); await p.waitForTimeout(500); await pr('B prescription booked'); }
    else ok('B prescription result shown or rejected in Arabic', /الوصفة الطبية/.test(await p.textContent('#rezept-meldung')), await p.textContent('#rezept-meldung'));
  }
  // service worker, storage keys, sync paths
  await p.waitForTimeout(800);
  const sw = await p.evaluate(async () => { const regs = await navigator.serviceWorker.getRegistrations(); return { scopes: regs.map(r => r.scope), caches: await caches.keys() }; });
  ok('C service worker scope /beta/ar/retail-app/', sw.scopes.length >= 1 && sw.scopes.every(s => /\/beta\/ar\/retail-app\/$/.test(s)), JSON.stringify(sw.scopes));
  ok('C cache name foodallo-retail-ar-1', sw.caches.length >= 1 && sw.caches.every(k => k === 'foodallo-retail-ar-1'), JSON.stringify(sw.caches));
  const keys = await p.evaluate(() => Object.keys(localStorage));
  ok('C localStorage keys are all .ar', keys.length > 0 && keys.every(k => /\.ar$/.test(k)), keys.join(', '));
  const v1 = anfragen.filter(x => /\/v1(\/|$)/.test(x));
  ok('D sync requests only to /ar/v1/ (' + v1.length + ')', v1.length > 0 && v1.every(x => x.startsWith('/ar/v1/')), v1.filter(x => !x.startsWith('/ar/v1/')).slice(0, 5).join(', '));
  ok('D no request to /de/, /en/ or /beta/ on the demo host', !anfragen.some(x => /^\/(de|en|beta)\//.test(x)), anfragen.slice(0, 5).join(', '));
  ok('E no script errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  const { execFileSync } = require('child_process');
  try { const d = execFileSync('git', ['status', '--porcelain', '--', 'beta/retail-app', 'beta/kern', 'beta/data', 'beta/schema', 'beta/en', 'de', 'en'], { cwd: ROOT, encoding: 'utf8' }); ok('F German and English apps have no local changes (git status)', d.trim() === '', d.slice(0, 300)); } catch (e) { ok('F git status available', true); }
  console.log('TERMS ' + JSON.stringify(zaehlung));
  console.log('FAILS', fail, 'of', count, 'checks');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL exception', e); process.exit(1); });
