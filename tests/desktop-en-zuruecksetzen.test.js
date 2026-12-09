// E2E English Desktop (/en/desktop/): tab "Reset demo data on server", confirmation prompt, "Reset at HH:MM:SS, generation n", English errors (429, offline),
// only /en/ is reset (the /de/ data set and generation stay), no German leftovers on the tab, own marker key.
// Call: node tests/desktop-en-zuruecksetzen.test.js <base-url> <output-folder> [label]   (local server instances, nothing goes to the real demo server)
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn } = require('child_process');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || '.'; const label = process.argv[4] || 'en-reset';
const SERVERCODE = process.env.FA_SERVER_PY || '/workspace/foodallo/demo-server/abgleich_server.py'; const HOST = 'https://demo.foodallo.com';
fs.mkdirSync(out, { recursive: true }); let fail = 0;
function ok(name, pass, info) { console.log(pass ? 'OK  ' : 'FAIL', name, pass ? '' : (info || '')); if (!pass) fail++; }
const n = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const DEUTSCH = /[äöüÄÖÜß„“]|\b(und|oder|nicht|der|die|das|mit|für|bei|zurück\w*|Demo\w*werte|Sicherung|Uhr|Abgleich|Buchungen|Einlösungen)\b/;
const VERBOTEN = /\bfree\b|ready to use|no profit motive|not a commercial offer|startklar|kostenlos|\bsituation\b/i;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fa-en-reset-'));
function starte(land) {
  const port = String(23000 + ((process.pid + (land === 'en' ? 11 : 0)) % 15000));
  const p = spawn('python3', [SERVERCODE], { env: { ...process.env, FA_DB: `${tmp}/${land}.sqlite`, FA_PORT: port, FA_LAND: land, FA_SICHERUNG: `${tmp}/sicherung-${land}` }, stdio: 'ignore' });
  return { p, url: 'http://127.0.0.1:' + port };
}
async function api(s, methode, pfad, body, kopf) {
  const r = await fetch(s.url + pfad, { method: methode, headers: Object.assign({ 'Content-Type': 'application/json', Origin: HOST }, kopf || {}), body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); return { status: r.status, json: t ? JSON.parse(t) : null };
}
const EV = i => ({ ereignis_id: 'FA-E-enreset-' + i, typ: 'ausgabe', zeit: new Date().toISOString().replace(/\.\d+Z$/, '+00:00'), quelle: 'retail', buchung_id: 'B-enreset-' + i, gutschein_id: 'FA-V-20261207-000123', haushalt_id: 'FA-HH-14729140-000123', positionen: [{ artikel_id: 'weizenmehl', menge: 1, einheit: 'kg' }] });
const batch = ev => ({ schema: 'foodallo.abgleich.retail', version: 1, ereignisse: ev });
(async () => {
  const en = starte('en'), de = starte('de'); await new Promise(r => setTimeout(r, 1300));
  const br = await pw.chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  const c = await br.newContext({ locale: 'en-GB', viewport: { width: 1366, height: 900 } }); const errs = []; let offline = false;
  await c.addInitScript(() => { localStorage.setItem('foodallo.abgleich.server.takt', '1000'); });
  await c.route(HOST + '/**', async route => {
    const q = route.request(); const u = new URL(q.url()); const sl = (s, p) => fetch(s.url + p + u.search, { method: q.method(), headers: { 'Content-Type': 'application/json', Origin: HOST }, body: q.method() === 'POST' ? q.postData() : undefined });
    const mitServer = async (s) => { if (offline) return route.abort('connectionrefused'); const r = await sl(s, u.pathname); const h = { 'content-type': 'application/json' }; if (r.headers.get('retry-after')) h['retry-after'] = r.headers.get('retry-after'); route.fulfill({ status: r.status, body: await r.text(), headers: h }); };
    if (u.pathname.startsWith('/en/v1/')) return mitServer(en);
    if (u.pathname.startsWith('/de/v1/') || u.pathname.startsWith('/v1/')) return mitServer(de);
    const datei = (pre, ziel) => fetch(base + ziel + u.pathname.slice(pre.length)).then(async r => route.fulfill({ status: r.status, body: Buffer.from(await r.arrayBuffer()), headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } }));
    if (u.pathname.startsWith('/en/desktop/')) return datei('/en/desktop/', '/beta/en/desktop/');
    return route.fulfill({ status: 404, body: 'not found' });
  });
  // the localStorage test switch is only needed on localhost; on demo.foodallo.com the sync is active by itself
  await api(en, 'POST', '/en/v1/ereignisse', batch([EV(1), EV(2)])); await api(de, 'POST', '/de/v1/ereignisse', batch([EV(3)]));
  const d = await c.newPage(); d.on('pageerror', e => errs.push('desktop: ' + e));
  await d.goto(HOST + '/en/desktop/?rolle=ROLE_STADT_FROHBURG#demoreset', { waitUntil: 'networkidle' }); await d.waitForTimeout(1500);
  const tab = d.locator('nav.reiter a[data-view="demoreset"]'); ok('tab "Reset demo data on server" is visible', await tab.count() === 1 && n(await tab.innerText()) === 'Reset demo data on server', await tab.count());
  let m = n(await d.innerText('main')); await d.screenshot({ path: `${out}/${label}-1-tab.png`, fullPage: true });
  ok('explanation in English (demo data only, automatic backup, Retail and Customer pick up the reset)', /Resets the demo data on the demo server/.test(m) && /backup/.test(m) && /Retail App and the Customer App detect the reset/.test(m), m.slice(0, 400));
  ok('shows "connected · generation 1"', /Server sync: connected · generation 1/.test(m), m.slice(0, 600));
  ok('no German leftovers and no forbidden words on the tab', !DEUTSCH.test(m + ' ' + n(await d.innerText('#demoreset-dialog'))) && !VERBOTEN.test(m), (m.match(DEUTSCH) || [])[0]);
  ok('confirmation prompt hidden at first', !(await d.isVisible('#demoreset-dialog')));
  await d.click('#demoreset-start'); ok('prompt visible, "Reset now" disabled until ticked', await d.isVisible('#demoreset-dialog') && await d.isDisabled('#demoreset-ok'));
  await d.screenshot({ path: `${out}/${label}-2-prompt.png`, fullPage: true });
  await d.click('#demoreset-abbruch'); let st = (await api(en, 'GET', '/en/v1/status')).json; ok('cancel: nothing reset', st.generation === 1 && st.anzahl === 2, JSON.stringify(st));
  await d.click('#demoreset-start'); await d.check('#demoreset-haken'); await d.click('#demoreset-ok'); await d.waitForSelector('#demoreset-ergebnis .reset-meldung.ok', { timeout: 8000 });
  const best = n(await d.innerText('#demoreset-ergebnis')); await d.screenshot({ path: `${out}/${label}-3-confirmation.png`, fullPage: true });
  ok('confirmation "Reset at HH:MM:SS, generation 2"', /Reset at \d\d:\d\d:\d\d, generation 2/.test(best) && !DEUTSCH.test(best), best);
  st = (await api(en, 'GET', '/en/v1/status')).json; ok('/en/ server: generation 2, empty', st.generation === 2 && st.anzahl === 0, JSON.stringify(st));
  const sd = (await api(de, 'GET', '/de/v1/status')).json; ok('/de/ untouched (generation 1, 1 entry)', sd.generation === 1 && sd.anzahl === 1, JSON.stringify(sd));
  ok('backup of /en/ created', fs.readdirSync(`${tmp}/sicherung-en`).some(f => /^vor-reset-1-/.test(f)) && !fs.existsSync(`${tmp}/sicherung-de`));
  const mk = await d.evaluate(() => ({ en: localStorage.getItem('foodallo.en.desktop.abgleich.generation.v1'), de: localStorage.getItem('foodallo.desktop.abgleich.generation.v1') })); ok('own English marker key (no clash with /de/)', !!mk.en && !mk.de, JSON.stringify(mk));
  await d.click('#demoreset-start'); await d.check('#demoreset-haken'); await d.click('#demoreset-ok'); await d.waitForSelector('#demoreset-ergebnis .reset-meldung.fehler', { timeout: 8000 });
  let fe = n(await d.innerText('#demoreset-ergebnis')); ok('429 message in English with waiting time', /once every 5 minutes/.test(fe) && /in \d+ seconds/.test(fe) && !DEUTSCH.test(fe), fe);
  offline = true; await d.click('#demoreset-start'); await d.check('#demoreset-haken'); await d.click('#demoreset-ok'); await d.waitForFunction(() => /cannot be reached/.test(document.querySelector('#demoreset-ergebnis').innerText), null, { timeout: 8000 });
  fe = n(await d.innerText('#demoreset-ergebnis')); ok('offline message in English', /Nothing was reset/.test(fe) && !DEUTSCH.test(fe), fe); offline = false;
  ok('no page errors', errs.length === 0, errs.join(' || '));
  await br.close(); en.p.kill(); de.p.kill(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log('FAILS', fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); try { en.p.kill(); de.p.kill(); } catch (x) {} process.exit(1); });
