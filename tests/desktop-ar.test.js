// Arabic Desktop (/ar/desktop/, RTL): build up to date, lang/dir, Arabic terms, no German/English UI leftovers, no forbidden words,
// shortage overview, demo-reset tab, printable cards (PDF, Arabic shaped by the browser), sync via /ar/v1/, current week; /de/ and /en/ unchanged.
// Call: node tests/desktop-ar.test.js <base-url> <output-folder> [label]
//   base-url: root of the repository served over http (http://127.0.0.1:…). The test serves the pages under
//   https://demo.foodallo.com/ar/desktop/, /de/desktop/ and /en/desktop/ (Playwright routes, nothing goes to the real server) and
//   starts three local instances of the server code (FA_LAND=ar, en, de; own temporary SQLite each).
const pw = require('playwright'); const fs = require('fs'); const path = require('path'); const { spawn, execFileSync } = require('child_process');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || '.'; const label = process.argv[4] || 'ar';
if (!base) { console.error('base URL missing'); process.exit(2); }
fs.mkdirSync(out, { recursive: true }); let fail = 0;
function ok(name, pass, info) { console.log(pass ? 'OK  ' : 'FAIL', name, pass ? '' : (info || '')); if (!pass) fail++; }
const SERVERCODE = process.env.FA_SERVERCODE || '/workspace/foodallo/demo-server/abgleich_server.py';
const HOST = 'https://demo.foodallo.com';
const DEUTSCH = /[äöüÄÖÜß„“]|\b(und|oder|nicht|der|die|das|den|dem|des|mit|für|bei|vom|zum|zur|eine?|einer|ist|sind|wird|werden|noch|keine?|Haushalt\w*|Karte\w*|Lebensmittel\w*|Gutschein\w*|Ausgabe\w*|Bestand|Bestände|Anschrift|Abgleich|Störung\w*|Prüfung\w*|Antrag|Anträge|Stadt|Landkreis|Landratsamt|Gemeinde\w*|Freistaat|Sachsen|Leipzig|Frohburg|Muster\w*|Uhr|Zeitraum|Woche|Personen|Anmeldung|Anmelden|Abmelden|Drucken|Ware|Reichweite|Tage|Meldebehörde|Behörde|Einwohner\w*|Trinkwasser|Zusatzkarte|Vorgang|Bitte|Datum|Ausweis\w*|Bundesministerium|Bundesanstalt|Landesdirektion|Staatsministerium|Filiale\w*|Abholung\w*|abgeholt|gedruckt|Entwurf|offen|bestätigt|abgelehnt|ausstehend|erfasst|Verlauf|Hinweis\w*)\b/g;
// Latin words allowed in the Arabic UI: product names, version marker, unit symbol, paper sizes, HTTP, the example user ID, fictional personal names
const ERLAUBT = new Set(['FoodAllo', 'Retail', 'Customer', 'App', 'Apps', 'Desktop', 'Beta', 'BETA', 'kg', 'A4', 'A6', 'HTTP', 'caseworker1', 'caseworker', 'index', 'html', 'FA-PK-', 'FAPK', 'KPAF', 'eID', 'PIN', 'martin', 'mueller', 'marvin', 'meier', 'tom', 'schulze', 'example', 'ps',
  'c', 'Meier', 'Schulze', 'Mueller', 'Becker', 'Martin', 'Lena', 'Paul', 'Tom', 'Gerhard', 'Marvin', 'Sophie', 'Helga', 'Anna', 'Jonas', 'Mia']);
const VERBOTEN = /\bfree\b|ready to use|no profit motive|not a commercial offer|startklar|kostenlos|kein Gewinnziel|مجاني|مفهوم|\bconcept\b|konzept|\bsituation\b|fictitious|collection points?|Lage\b/gi;
const funde = (t, re) => Array.from(new Set((t.match(re) || [])));
function latein(t) { return Array.from(new Set((t.match(/[A-Za-z][A-Za-z\-]*/g) || []).filter(w => !ERLAUBT.has(w) && !/^[A-Z]{1,2}$/.test(w)))); }  // 1-2 capital letters: BETA watermark
const iso = d => d.toISOString().slice(0, 10);
const montag = (() => { const t = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); const d = new Date(t + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10).replace(/-/g, ''); })();
const sonntag = (() => { const d = new Date(montag.slice(0, 4) + '-' + montag.slice(4, 6) + '-' + montag.slice(6, 8) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 6); return iso(d).replace(/-/g, ''); })();
const dmy = s => s.slice(6, 8) + '/' + s.slice(4, 6) + '/' + s.slice(0, 4);

function starte(land, off) {
  const port = String(21000 + ((process.pid + off) % 20000)); const db = '/tmp/fa-ar-test-' + land + '-' + process.pid + '.sqlite';
  const p = spawn('python3', [SERVERCODE], { env: { ...process.env, FA_DB: db, FA_PORT: port, FA_LAND: land }, stdio: 'ignore' });
  return { p, url: 'http://127.0.0.1:' + port, db };
}
async function weiter(route, ziel) {
  const q = route.request();
  const r = await fetch(ziel, { method: q.method(), headers: { 'Content-Type': 'application/json', Origin: HOST }, body: q.method() === 'POST' ? q.postData() : undefined });
  route.fulfill({ status: r.status, body: Buffer.from(await r.arrayBuffer()), headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } });
}
async function textAlles(p) {
  return p.evaluate(() => {
    const t = [document.title, document.body.innerText];
    document.querySelectorAll('[title],[placeholder],[aria-label],[alt]').forEach(e => ['title', 'placeholder', 'aria-label', 'alt'].forEach(a => { if (e.getAttribute(a)) t.push(e.getAttribute(a)); }));
    document.querySelectorAll('option').forEach(o => t.push(o.textContent));
    return t.join('\n');
  });
}
const norm = t => t.normalize('NFKC').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, '');
function pruefeText(name, t) {
  const d = funde(t, DEUTSCH), v = funde(t, VERBOTEN), l = latein(t);
  ok(name + ': no German words', d.length === 0, d.join(', '));
  ok(name + ': no forbidden words', v.length === 0, v.join(', '));
  ok(name + ': no English/Latin UI leftovers', l.length === 0, l.join(', '));
}

(async () => {
  try { execFileSync('python3', [path.join(__dirname, '..', 'tools', 'desktop-ar', 'bauen.py'), '--aktuell'], { stdio: 'pipe' }); ok('beta/ar/desktop generated from beta/desktop (up to date)', true); }
  catch (e) { ok('beta/ar/desktop generated from beta/desktop (up to date)', false, String(e.stdout || e)); }
  const idx = fs.readFileSync(path.join(__dirname, '..', 'beta', 'ar', 'desktop', 'index.html'), 'utf8');
  const assets = Array.from(idx.matchAll(/(?:src|href)="(assets\/[^"]+)"/g)).map(m => m[1]).filter(a => /\.(css|js)(\?|$)/.test(a));
  ok('index.html: every asset has cache key ?v=20261223-ebenen', assets.length >= 12 && assets.every(a => a.endsWith('?v=20261223-ebenen')), assets.join(' '));
  const ar = starte('ar', 13), en = starte('en', 7), de = starte('de', 0); await new Promise(r => setTimeout(r, 1200));
  const chrome = await pw.chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  const anfragen = [];
  async function kontext(locale) {
    const c = await chrome.newContext({ locale: locale || 'ar', viewport: { width: 1366, height: 900 }, timezoneId: 'Europe/Berlin' });
    await c.addInitScript(() => { window.print = function () {}; try { localStorage.setItem('foodallo.abgleich.server.test', '1'); localStorage.setItem('foodallo.abgleich.server.takt', '1500'); } catch (e) {} });
    await c.route(HOST + '/**', async route => {
      const u = new URL(route.request().url()); anfragen.push(u.pathname);
      if (u.pathname.startsWith('/ar/v1/')) return weiter(route, ar.url + u.pathname + u.search);
      if (u.pathname.startsWith('/en/v1/')) return weiter(route, en.url + u.pathname + u.search);
      if (u.pathname.startsWith('/de/v1/') || u.pathname.startsWith('/v1/')) return weiter(route, de.url + u.pathname + u.search);
      if (u.pathname.startsWith('/ar/desktop/')) return weiter(route, base + '/beta/ar/desktop/' + u.pathname.slice('/ar/desktop/'.length));
      if (u.pathname.startsWith('/en/desktop/')) return weiter(route, base + '/beta/en/desktop/' + u.pathname.slice('/en/desktop/'.length));
      if (u.pathname.startsWith('/de/desktop/')) return weiter(route, base + '/beta/desktop/' + u.pathname.slice('/de/desktop/'.length));
      return route.fulfill({ status: 404, body: 'not found' });
    });
    return c;
  }
  const c = await kontext(); const p = await c.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(HOST + '/ar/desktop/', { waitUntil: 'networkidle' });
  ok('lang="ar" and dir="rtl"', (await p.getAttribute('html', 'lang')) === 'ar' && (await p.getAttribute('html', 'dir')) === 'rtl');
  ok('computed direction is rtl', (await p.evaluate(() => getComputedStyle(document.body).direction)) === 'rtl');
  pruefeText('sign-in page', await textAlles(p));
  const login = await textAlles(p);
  ok('system name "FoodAllo – نظام للتأهب الغذائي في حالات الطوارئ"', login.includes('FoodAllo – نظام للتأهب الغذائي في حالات الطوارئ'));
  ok('demo notice "عرض تجريبي ببيانات افتراضية، غير مستخدم لدى أي جهة رسمية."', login.includes('عرض تجريبي ببيانات افتراضية، غير مستخدم لدى أي جهة رسمية.'));
  const rollen = await p.$$eval('#dienststelle option', o => o.map(x => x.value));
  ok('six authorities in the sign-in list', rollen.length === 6, String(rollen.length));
  ok('authorities named generically in Arabic', /مدينة نموذجية/.test(login) && /إدارة المنطقة، المنطقة النموذجية/.test(login) && /وزارة الداخلية في الولاية/.test(login) && /الوزارة الاتحادية/.test(login), login.slice(0, 300));
  let alleTexte = '';
  for (const r of rollen) {
    await p.goto(HOST + '/ar/desktop/?rolle=' + r, { waitUntil: 'networkidle' });
    const views = await p.$$eval('nav.reiter a[data-view]', a => a.map(x => x.getAttribute('data-view')));
    if (r === rollen[0]) ok('demo-reset tab present', views.includes('demoreset'), views.join(','));
    for (const v of views) {
      await p.click('nav.reiter a[data-view="' + v + '"]'); await p.waitForTimeout(150);
      if (v === 'arbeitskorb') {
        for (const f of ['offen', 'ausstehend', 'erledigt', 'alle']) { await p.click('[data-filter="' + f + '"]'); await p.waitForTimeout(80); pruefeText(r + ' worklist ' + f, await textAlles(p)); }
        await p.click('[data-filter="offen"]');
        if (await p.$('#btn-bestaetigen')) { await p.click('#btn-bestaetigen'); }
        if (await p.$('#btn-ablehnen')) { await p.click('#btn-ablehnen'); await p.waitForTimeout(80); if (await p.$('#btn-ablehnen-ok')) await p.click('#btn-ablehnen-ok'); }
      }
      if (v === 'schalter' && await p.$('#btn-erfassen')) { await p.click('#erf-ausweis').catch(() => {}); await p.click('#btn-erfassen'); }
      const t = await textAlles(p); alleTexte += t; pruefeText(r + ' ' + v, t);
      await p.screenshot({ path: out + '/' + label + '-' + r + '-' + v + '.png', fullPage: true });
      if (v === 'uebersicht' && r === 'ROLE_LRA_LK_LEIPZIG') {
        ok('shortage overview "نقص في نقاط التوزيع" shown', /نقص في نقاط التوزيع/.test(t) && (await p.$('#engpass-karte')) !== null);
        const rtlTab = await p.evaluate(() => { const th = document.querySelector('table th'); if (!th) return null; const tb = th.closest('table').getBoundingClientRect(); const b = th.getBoundingClientRect(); return b.right > tb.left + tb.width / 2; });
        ok('tables run right-to-left (first header cell on the right)', rtlTab === true, String(rtlTab));
        const navRtl = await p.evaluate(() => { const a = document.querySelectorAll('nav.reiter a[data-view]'); return a.length > 1 && a[0].getBoundingClientRect().right > a[a.length - 1].getBoundingClientRect().right; });
        ok('navigation runs right-to-left (first tab on the right)', navRtl);
      }
    }
  }
  ok('مدينة نموذجية shown, no Musterstadt/Sampletown', /مدينة نموذجية/.test(alleTexte) && !/Musterstadt|Musterdorf|Sampletown|Sample District/.test(alleTexte));
  ok('"نظرة عامة على المخزون والكميات المسلَّمة" used', /نظرة عامة على المخزون والكميات المسلَّمة/.test(alleTexte));
  ok('"نقاط التوزيع" used', /نقاط التوزيع/.test(alleTexte));
  ok('no NaN in any view', !/NaN/.test(alleTexte));
  ok('western digits (no Arabic-Indic digits)', !/[\u0660-\u0669]/.test(alleTexte));
  await p.goto(HOST + '/ar/desktop/?rolle=ROLE_STADT_FROHBURG#haushalte', { waitUntil: 'networkidle' });
  const hh0 = await textAlles(p);
  ok('always shows the current week (' + dmy(montag) + ' – ' + dmy(sonntag) + ')', hh0.includes(dmy(montag)) && hh0.includes(dmy(sonntag)) && /الأسبوع الحالي/.test(hh0), hh0.slice(0, 600));
  await p.goto(HOST + '/ar/desktop/?rolle=ROLE_STADT_FROHBURG#karten', { waitUntil: 'networkidle' });
  const kt = await textAlles(p);
  ok('cards view: "بطاقة حصص غذائية" and "بطاقة حصص مياه الشرب"', /بطاقة حصص غذائية/.test(kt) && /بطاقة حصص مياه الشرب/.test(kt), kt.slice(0, 400));
  const pdfs = [];
  for (const [art, format] of [['regulaer', 'a4'], ['regulaer', 'a6'], ['stoerung', 'a4'], ['stoerung', 'a6']]) {
    await p.goto(HOST + '/ar/desktop/?rolle=ROLE_STADT_FROHBURG#karten', { waitUntil: 'networkidle' });
    await p.click('#karten-tabelle tr[data-art="' + art + '"]'); await p.waitForSelector('#kformat');
    await p.selectOption('#kformat', format); await p.waitForSelector('.kartenblatt.' + format);
    const blatt = await p.evaluate(() => { const b = document.querySelector('.kartenblatt'); return { dir: getComputedStyle(b).direction, text: b.innerText }; });
    ok('card ' + art + ' ' + format + ': sheet is RTL', blatt.dir === 'rtl', blatt.dir);
    pruefeText('card ' + art + ' ' + format + ' (DOM)', blatt.text);
    await p.emulateMedia({ media: 'print' });
    const datei = out + '/' + label + '-karte-' + art + '-' + format + '.pdf';
    await p.pdf(format === 'a6' ? { path: datei, width: '105mm', height: '148mm', printBackground: true, preferCSSPageSize: true } : { path: datei, format: 'A4', printBackground: true, preferCSSPageSize: true });
    await p.emulateMedia({ media: 'screen' });
    const txtRoh = execFileSync('pdftotext', ['-layout', datei, '-']).toString(); const txt = norm(txtRoh); pdfs.push(datei);  // NFKC: Arabic presentation forms -> base letters
    pruefeText('PDF ' + art + ' ' + format, txtRoh.normalize('NFKC'));
    ok('PDF ' + art + ' ' + format + ': Arabic text present', /[\u0600-\u06FF]/.test(txt));
    ok('PDF ' + art + ' ' + format + ': title', art === 'regulaer' ? txt.includes(norm('بطاقة حصص غذائية')) : txt.includes(norm('بطاقة حصص مياه الشرب')), txt.slice(0, 300));
    ok('PDF ' + art + ' ' + format + ': card number and Arabic labels', /FA-PK-14729140-\d{6}-\d\d/.test(txt) && txt.includes(norm('المتاح بعد')) && txt.includes(norm('صالحة')), txt.slice(0, 300));
    ok('PDF ' + art + ' ' + format + ': demo notice', ['عرض', 'تجريبي', 'ببيانات', 'افتراضية', 'مستخدم', 'جهة', 'رسمية'].every(w => txt.includes(w)));
    const fonts = execFileSync('pdffonts', [datei]).toString();
    ok('PDF ' + art + ' ' + format + ': fonts embedded', /yes/.test(fonts), fonts);
  }
  fs.writeFileSync(out + '/' + label + '-pdfs.txt', pdfs.join('\n') + '\n');
  await p.goto(HOST + '/ar/desktop/?rolle=ROLE_STADT_FROHBURG#haushalte', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => /المزامنة: متصل/.test((document.getElementById('kopf-abgleich') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
  const kopf = await p.textContent('#kopf-abgleich');
  ok('header: "المزامنة: متصل"', /المزامنة: متصل/.test(kopf), kopf);
  const url = await p.evaluate(() => window.FOODALLO_ABGLEICH.server().url);
  ok('sync URL is /ar/v1', url === HOST + '/ar/v1', url);
  const ev = { ereignis_id: 'FA-E-ar-test-' + process.pid, typ: 'ausgabe', zeit: new Date().toISOString().slice(0, 19) + 'Z', quelle: 'retail', ausgabestelle_id: 'FA-R-14729140-0003', kasse: 1,
    buchung_id: 'FA-X-ar-test-' + process.pid, gutschein_id: 'FA-V-' + montag + '-000229', haushalt_id: 'FA-HH-14729140-000123', periode_id: 'FA-PER-' + montag, weg: 'lebensmittelkarte', positionen: [{ artikel_id: 'rice', menge: 1, einheit: 'kg' }] };
  const post = await fetch(ar.url + '/ar/v1/ereignisse', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: HOST }, body: JSON.stringify({ schema: 'foodallo.abgleich.retail', version: 1, ereignisse: [ev] }) });
  ok('local ar server accepts a Retail entry on /ar/v1/ereignisse', post.status === 200, String(post.status));
  await p.waitForFunction(() => /تم الاستلام في/.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {});
  const hh = (await p.textContent('#hh-tabelle').catch(() => '')).replace(/\u00a0/g, ' ').replace(/[\u2066-\u2069]/g, '');
  ok('households view shows the collection from /ar/v1/ (أغذية الوادي, 1 kg أرز)', /تم الاستلام في [^\n]*أغذية الوادي/.test(hh) && /1\s*kg أرز/.test(hh), hh.slice(0, 500));
  pruefeText('households view after sync', await textAlles(p));
  const arPfade = anfragen.filter(x => /\/v1\//.test(x));
  ok('Arabic Desktop calls only /ar/v1/', arPfade.length > 0 && arPfade.every(x => x.startsWith('/ar/v1/')), Array.from(new Set(arPfade)).join(' '));
  ok('no page errors (Arabic)', errs.length === 0, errs.join(' | '));
  await c.close();
  for (const [pfad, lang, verbunden, wort] of [['/de/desktop/', 'de', /Abgleich: verbunden/, /Musterstadt/], ['/en/desktop/', 'en', /Sync: connected/, /Sampletown/]]) {
    anfragen.length = 0;
    const c2 = await kontext(lang); const p2 = await c2.newPage(); const errs2 = []; p2.on('pageerror', e => errs2.push(String(e)));
    await p2.goto(HOST + pfad + '?rolle=ROLE_STADT_FROHBURG#haushalte', { waitUntil: 'networkidle' });
    await p2.waitForFunction(re => new RegExp(re).test((document.getElementById('kopf-abgleich') || {}).textContent || ''), verbunden.source, { timeout: 20000 }).catch(() => {});
    ok(pfad + ': lang="' + lang + '"', (await p2.getAttribute('html', 'lang')) === lang);
    ok(pfad + ': connected', verbunden.test(await p2.textContent('#kopf-abgleich')), await p2.textContent('#kopf-abgleich'));
    const pf = anfragen.filter(x => /\/v1\//.test(x));
    ok(pfad + ' does not call /ar/v1/', pf.length > 0 && !pf.some(x => x.startsWith('/ar/')), Array.from(new Set(pf)).join(' '));
    const body = await p2.textContent('body');
    ok(pfad + ': own place name unchanged, no Arabic entry', wort.test(body) && !/أغذية الوادي/.test(body));
    ok(pfad + ': no page errors', errs2.length === 0, errs2.join(' | '));
    await c2.close();
  }
  await chrome.close(); ar.p.kill(); en.p.kill(); de.p.kill();
  for (const x of [ar.db, en.db, de.db]) for (const s of ['', '-wal', '-shm']) try { fs.unlinkSync(x + s); } catch (e) {}
  console.log(fail ? 'FAILS ' + fail : 'all OK'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL exception', e && e.stack || e); process.exit(1); });
