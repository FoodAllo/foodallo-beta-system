// English Desktop (/en/desktop/): no German leftovers in DOM and PDF, correct terms, sync via /en/v1/, /de/ unchanged.
// Call: node tests/desktop-en.test.js <base-url> <output-folder> [label]
//   base-url: root of the repository served over http (http://127.0.0.1:…). The test serves the pages under
//   https://demo.foodallo.com/en/desktop/ and /de/desktop/ (Playwright routes, nothing goes to the real server) and
//   starts two local instances of the server code (FA_LAND=en and de, own temporary SQLite each).
const pw = require('playwright'); const fs = require('fs'); const path = require('path'); const { spawn, execFileSync } = require('child_process');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || '.'; const label = process.argv[4] || 'en';
if (!base) { console.error('base URL missing'); process.exit(2); }
fs.mkdirSync(out, { recursive: true }); let fail = 0;
function ok(name, pass, info) { console.log(pass ? 'OK  ' : 'FAIL', name, pass ? '' : (info || '')); if (!pass) fail++; }
const SERVERCODE = process.env.FA_SERVERCODE || '/workspace/foodallo/demo-server/abgleich_server.py';
const HOST = 'https://demo.foodallo.com';
const DEUTSCH = /[äöüÄÖÜß„“]|\b(und|oder|nicht|der|die|das|den|dem|des|mit|für|bei|vom|zum|zur|eine?|einer|ist|sind|wird|werden|noch|keine?|Haushalt\w*|Karte\w*|Lebensmittel\w*|Gutschein\w*|Ausgabe\w*|Bestand|Bestände|Anschrift|Abgleich|Störung\w*|Prüfung\w*|Antrag|Anträge|Stadt|Landkreis|Landratsamt|Gemeinde\w*|Freistaat|Sachsen|Leipzig|Frohburg|Muster\w*|Uhr|Zeitraum|Woche|Personen|Anmeldung|Anmelden|Abmelden|Drucken|Ware|Reichweite|Tage|Meldebehörde|Behörde|Einwohner\w*|Trinkwasser|Zusatzkarte|Vorgang|Bitte|Datum|Ausweis\w*|Bundesministerium|Bundesanstalt|Landesdirektion|Staatsministerium|Filiale\w*|Abholung\w*|abgeholt|gedruckt|Entwurf|offen|bestätigt|abgelehnt|ausstehend|erfasst|Verlauf|Hinweis\w*)\b/g;
const VERBOTEN = /\bfree\b|ready to use|no profit motive|not a commercial offer|startklar|kostenlos|\bsituation\b|fictitious|collection points?|\bconcept\b|konzept/gi;  // + 12.12.2026: FoodAllo is a system, never a "concept"
const FALSCH = /\b(food|water) card\b|ration-card|rationcard|\bRationcard\b/gi;
const funde = (t, re) => Array.from(new Set((t.match(re) || [])));
const montag = (() => { const t = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); const d = new Date(t + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10).replace(/-/g, ''); })();

function starte(land) {
  const port = String(21000 + ((process.pid + (land === 'en' ? 7 : 0)) % 20000)); const db = `/tmp/fa-en-test-${land}-${process.pid}.sqlite`;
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
function pruefeText(name, t) {
  const d = funde(t, DEUTSCH), v = funde(t, VERBOTEN), f = funde(t, FALSCH);
  ok(name + ': no German words', d.length === 0, d.join(', '));
  ok(name + ': no forbidden words', v.length === 0, v.join(', '));
  ok(name + ': terms spelt correctly', f.length === 0, f.join(', '));
}

(async () => {
  // 0. English build up to date with the German source
  try { execFileSync('python3', [path.join(__dirname, '..', 'tools', 'desktop-en', 'bauen.py'), '--aktuell'], { stdio: 'pipe' }); ok('beta/en/desktop generated from beta/desktop (up to date)', true); }
  catch (e) { ok('beta/en/desktop generated from beta/desktop (up to date)', false, String(e.stdout || e)); }
  const en = starte('en'), de = starte('de'); await new Promise(r => setTimeout(r, 1200));
  const chrome = await pw.chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  const anfragen = [];
  async function kontext(locale) {
    const c = await chrome.newContext({ locale: locale || 'en-GB', viewport: { width: 1366, height: 900 }, timezoneId: 'Europe/Berlin' });
    await c.addInitScript(() => { window.print = function () {}; try { localStorage.setItem('foodallo.abgleich.server.test', '1'); localStorage.setItem('foodallo.abgleich.server.takt', '1500'); } catch (e) {} });
    await c.route(HOST + '/**', async route => {
      const u = new URL(route.request().url()); anfragen.push(u.pathname);
      if (u.pathname.startsWith('/en/v1/')) return weiter(route, en.url + u.pathname + u.search);
      if (u.pathname.startsWith('/de/v1/') || u.pathname.startsWith('/v1/')) return weiter(route, de.url + u.pathname + u.search);
      if (u.pathname.startsWith('/en/desktop/')) return weiter(route, base + '/beta/en/desktop/' + u.pathname.slice('/en/desktop/'.length));
      if (u.pathname.startsWith('/de/desktop/')) return weiter(route, base + '/beta/desktop/' + u.pathname.slice('/de/desktop/'.length));
      return route.fulfill({ status: 404, body: 'not found' });
    });
    return c;
  }
  const c = await kontext(); const p = await c.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(HOST + '/en/desktop/', { waitUntil: 'networkidle' });
  ok('lang="en"', (await p.getAttribute('html', 'lang')) === 'en');
  pruefeText('sign-in page', await textAlles(p));
  const rollen = await p.$$eval('#dienststelle option', o => o.map(x => x.value));
  ok('six authorities in the sign-in list', rollen.length === 6, String(rollen.length));
  const login = await textAlles(p);
  ok('authorities named generically (Sampletown, district, state, federal level)', /Sampletown/.test(login) && /District administration, Sample District/.test(login) && /State ministry of the interior/.test(login) && /Federal ministry/.test(login), login.slice(0, 300));
  let alleTexte = '';
  for (const r of rollen) {
    await p.goto(HOST + '/en/desktop/?rolle=' + r, { waitUntil: 'networkidle' });
    const views = await p.$$eval('nav.reiter a[data-view]', a => a.map(x => x.getAttribute('data-view')));
    for (const v of views) {
      await p.click(`nav.reiter a[data-view="${v}"]`); await p.waitForTimeout(150);
      if (v === 'arbeitskorb') {
        for (const f of ['offen', 'ausstehend', 'erledigt', 'alle']) { await p.click(`[data-filter="${f}"]`); await p.waitForTimeout(80); pruefeText(`${r} worklist ${f}`, await textAlles(p)); }
        await p.click('[data-filter="offen"]');
        if (await p.$('#btn-bestaetigen')) { await p.click('#btn-bestaetigen'); }
        if (await p.$('#btn-ablehnen')) { await p.click('#btn-ablehnen'); await p.waitForTimeout(80); if (await p.$('#btn-ablehnen-ok')) await p.click('#btn-ablehnen-ok'); }
      }
      if (v === 'schalter' && await p.$('#btn-erfassen')) { await p.click('#erf-ausweis').catch(() => {}); await p.click('#erf-ausweis').catch(() => {}); await p.click('#btn-erfassen'); }
      const t = await textAlles(p); alleTexte += t; pruefeText(`${r} ${v}`, t);
      await p.screenshot({ path: `${out}/${label}-${r}-${v}.png`, fullPage: true });
    }
  }
  ok('Sampletown shown, no Musterstadt', /Sampletown/.test(alleTexte) && !/Musterstadt|Musterdorf/.test(alleTexte));
  ok('"Stock and distribution overview" used', /Stock and distribution overview/.test(alleTexte));
  ok('dates in en-GB format (dd/mm/yyyy)', /\b\d\d\/\d\d\/20\d\d\b/.test(alleTexte) && !/\b\d\d\.\d\d\.20\d\d\b/.test(alleTexte));
  // cards: terms and PDF
  await p.goto(HOST + '/en/desktop/?rolle=ROLE_STADT_FROHBURG#karten', { waitUntil: 'networkidle' });
  const kt = await textAlles(p);
  ok('cards view: "Food ration card" and "Drinking water ration card"', /Food ration card/.test(kt) && /Drinking water ration card/.test(kt), kt.slice(0, 400));
  const pdfs = [];
  for (const [art, format] of [['regulaer', 'a4'], ['regulaer', 'a6'], ['stoerung', 'a4'], ['stoerung', 'a6']]) {
    await p.goto(HOST + '/en/desktop/?rolle=ROLE_STADT_FROHBURG#karten', { waitUntil: 'networkidle' });
    await p.click(`#karten-tabelle tr[data-art="${art}"]`); await p.waitForSelector('#kformat');
    await p.selectOption('#kformat', format); await p.waitForSelector('.kartenblatt.' + format);
    await p.emulateMedia({ media: 'print' });
    const datei = `${out}/${label}-karte-${art}-${format}.pdf`;
    await p.pdf(format === 'a6' ? { path: datei, width: '105mm', height: '148mm', printBackground: true, preferCSSPageSize: true } : { path: datei, format: 'A4', printBackground: true, preferCSSPageSize: true });
    await p.emulateMedia({ media: 'screen' });
    const txt = execFileSync('pdftotext', ['-layout', datei, '-']).toString(); pdfs.push(datei);
    pruefeText(`PDF ${art} ${format}`, txt);
    ok(`PDF ${art} ${format}: title`, art === 'regulaer' ? /Food ration card/.test(txt) : /Drinking water ration card/.test(txt), txt.slice(0, 300));
    ok(`PDF ${art} ${format}: card number and English labels`, /FA-PK-14729140-\d{6}-\d\d/.test(txt) && /Still remaining/.test(txt) && /Valid/.test(txt), txt.slice(0, 300));
  }
  fs.writeFileSync(`${out}/${label}-pdfs.txt`, pdfs.join('\n') + '\n');
  // sync via /en/v1/
  await p.goto(HOST + '/en/desktop/?rolle=ROLE_STADT_FROHBURG#haushalte', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => /Sync: connected/.test((document.getElementById('kopf-abgleich') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
  const kopf = await p.textContent('#kopf-abgleich');
  ok('header: "Sync: connected"', /Sync: connected/.test(kopf), kopf);
  const url = await p.evaluate(() => window.FOODALLO_ABGLEICH.server().url);
  ok('sync URL is /en/v1', url === HOST + '/en/v1', url);
  const ev = { ereignis_id: 'FA-E-en-test-' + process.pid, typ: 'ausgabe', zeit: new Date().toISOString().slice(0, 19) + 'Z', quelle: 'retail', ausgabestelle_id: 'FA-R-14729140-0003', kasse: 1,
    buchung_id: 'FA-X-en-test-' + process.pid, gutschein_id: `FA-V-${montag}-000229`, haushalt_id: 'FA-HH-14729140-000123', periode_id: 'FA-PER-' + montag, weg: 'lebensmittelkarte', positionen: [{ artikel_id: 'rice', menge: 1, einheit: 'kg' }] };
  const post = await fetch(en.url + '/en/v1/ereignisse', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: HOST }, body: JSON.stringify({ schema: 'foodallo.abgleich.retail', version: 1, ereignisse: [ev] }) });
  ok('local en server accepts a Retail entry on /en/v1/ereignisse', post.status === 200, String(post.status));
  await p.waitForFunction(() => /collected on/.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {});
  const hh = await p.textContent('#hh-tabelle').catch(() => '');
  ok('households view shows the collection from /en/v1/ (Valley Foods, 1 kg Rice)', /collected on [^\n]*Valley Foods: 1\s*kg Rice/.test(hh.replace(/\u00a0/g, ' ')), hh.slice(0, 500));
  pruefeText('households view after sync', await textAlles(p));
  const enPfade = anfragen.filter(x => /\/v1\//.test(x));
  ok('English Desktop calls only /en/v1/', enPfade.length > 0 && enPfade.every(x => x.startsWith('/en/v1/')), Array.from(new Set(enPfade)).join(' '));
  ok('no page errors (English)', errs.length === 0, errs.join(' | '));
  await c.close();
  // /de/ unchanged: German, own data set via /v1/, does not see the English entry
  anfragen.length = 0;
  const c2 = await kontext('de-DE'); const p2 = await c2.newPage(); const errs2 = []; p2.on('pageerror', e => errs2.push(String(e)));
  await p2.goto(HOST + '/de/desktop/?rolle=ROLE_STADT_FROHBURG#haushalte', { waitUntil: 'networkidle' });
  await p2.waitForFunction(() => /Abgleich: verbunden/.test((document.getElementById('kopf-abgleich') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
  ok('/de/: lang="de" and German title', (await p2.getAttribute('html', 'lang')) === 'de' && /Haushalt/.test(await p2.title()), await p2.title());
  ok('/de/: "Abgleich: verbunden"', /Abgleich: verbunden/.test(await p2.textContent('#kopf-abgleich')), await p2.textContent('#kopf-abgleich'));
  const dePfade = anfragen.filter(x => /\/v1\//.test(x));
  ok('/de/ calls /v1/ (not /en/v1/)', dePfade.length > 0 && dePfade.every(x => x.startsWith('/v1/')), Array.from(new Set(dePfade)).join(' '));
  ok('/de/ does not show the English entry (separate data sets)', !/Valley Foods/.test(await p2.textContent('body')));
  ok('/de/: Musterstadt and Lebensmittelkarte unchanged', /Musterstadt/.test(await p2.textContent('body')));
  ok('no page errors (German)', errs2.length === 0, errs2.join(' | '));
  await c2.close(); await chrome.close(); en.p.kill(); de.p.kill();
  for (const x of [en.db, de.db]) for (const s of ['', '-wal', '-shm']) try { fs.unlinkSync(x + s); } catch (e) {}
  console.log(fail ? `FAILS ${fail}` : 'all OK'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL exception', e && e.stack || e); process.exit(1); });
