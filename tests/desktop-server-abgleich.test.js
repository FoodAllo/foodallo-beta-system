// E2E: gemeinsamer Abgleich über den Demo-Server (fiktive Daten). Retail löst die Meier-Karte in Chrome ein, die Desktopversion
// in Firefox (anderer Browser, kein gemeinsamer Speicher) zeigt „Es bleibt noch“ 0. Dazu Rückfall ohne Server.
// Aufruf: node tests/desktop-server-abgleich.test.js <basis-url> <ausgabeordner> <label> [lokal|live] [--retail-schreibt-selbst]
//  lokal: echter Servercode lokal (python3 abgleich_server.py, Port 8799), Desktop-Aufrufe an den Demo-Server werden dorthin umgeleitet.
//  live : Demo-Server https://128-140-40-181.sslip.io. Solange die Retail App noch nicht selbst hochlädt, schickt der Test die
//         Abgleich-Einträge der Retail App unverändert per POST (wie im Vertrag beta/data/ABGLEICH-SERVER.md).
const pw = require('playwright'); const fs = require('fs'); const { spawn } = require('child_process');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || '.'; const label = process.argv[4] || 'server';
const modus = process.argv[5] || 'lokal'; const retailSelbst = process.argv.includes('--retail-schreibt-selbst');
const SERVER = 'https://128-140-40-181.sslip.io'; const PORT = String(20000 + (process.pid % 20000)); const LOKAL = 'http://127.0.0.1:' + PORT; /* eigener Port je Lauf, keine Kollision mit anderen Tests */ const KEY = 'foodallo.abgleich.retail.v1';
if (modus === 'live' && process.env.FA_LIVE_SCHREIBEN !== '1') { console.error('Modus live schreibt auf den Demo-Server und ist gesperrt (nur mit FA_LIVE_SCHREIBEN=1 und Freigabe von David). Bitte lokal laufen lassen.'); process.exit(2); }
const ziel = modus === 'live' ? SERVER : LOKAL; const ORIGIN = 'https://foodallo.github.io';
fs.mkdirSync(out, { recursive: true }); let fail = 0; const res = []; const protokoll = [];
function ok(name, pass, info) { res.push({ name, pass, info: info || '' }); console.log(pass ? 'OK  ' : 'FAIL', name, pass ? '' : (info || '')); if (!pass) fail++; }
const n = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
async function api(methode, pfad, body) {
  const r = await fetch(ziel + pfad, { method: methode, headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); protokoll.push({ zeit: new Date().toISOString(), methode, url: ziel + pfad, status: r.status, antwort: t.slice(0, 3000) }); return { status: r.status, json: JSON.parse(t) };
}
async function umleiten(c, abbrechen) { // nur lokal/Rückfall: Aufrufe an den Demo-Server (auch Uploads der Retail App) an die lokale Instanz umleiten oder scheitern lassen
  await c.route(SERVER + '/**', async route => {
    if (abbrechen) return route.abort('connectionrefused');
    const q = route.request(); const u = q.url().replace(SERVER, LOKAL);
    if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'GET, POST' } });
    const r = await fetch(u, { method: q.method(), headers: { 'Content-Type': 'application/json', Origin: ORIGIN }, body: q.method() === 'POST' ? q.postData() : undefined }); const body = await r.text();
    route.fulfill({ status: r.status, body, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
  });
}
(async () => {
  let srv = null;
  if (modus === 'lokal') {
    const db = `/tmp/fa-abgleich-test-${process.pid}.sqlite`;
    srv = spawn('python3', ['/workspace/foodallo/demo-server/abgleich_server.py'], { env: { ...process.env, FA_DB: db, FA_PORT: PORT }, stdio: 'ignore' });
    await new Promise(r => setTimeout(r, 1200));
  }
  const vorher = (await api('GET', '/v1/status')).json; ok('Server erreichbar (/v1/status)', vorher.schema === 'foodallo.abgleich.retail', JSON.stringify(vorher));
  // --- Gerät 1: Chrome, Retail App löst die Meier-Karte vollständig ein ---
  const chrome = await pw.chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  const c1 = await chrome.newContext({ locale: 'de-DE', viewport: { width: 412, height: 915 }, isMobile: modus === 'live' }); const errs = [];
  if (modus === 'lokal') await umleiten(c1, false); // Retail darf (auf github.io aktiv) nur an die lokale Instanz hochladen
  const r = await c1.newPage(); r.on('pageerror', e => errs.push('retail: ' + e));
  await r.goto(base + '/beta/retail-app/', { waitUntil: 'networkidle' });
  await r.locator('#ast-liste button', { hasText: 'Netto' }).first().click(); await r.locator('#kasse-liste button').first().click(); await r.click('#schicht-start');
  await r.click('#s-start [data-geh="karte"]'); await r.fill('#scan-eingabe', 'FAPK1472914000012307'); await r.press('#scan-eingabe', 'Enter');
  await r.waitForSelector('#s-person:not([hidden]), #s-korb:not([hidden])', { timeout: 6000 });
  if (await r.isVisible('#s-person')) { await r.locator('#person-liste button').first().click(); await r.waitForSelector('#s-korb:not([hidden])', { timeout: 5000 }); }
  const a = r.locator('#korb-liste button.alles'); for (let i = 0; i < await a.count(); i++) await a.nth(i).click();
  await r.screenshot({ path: `${out}/${label}-1-retail-chrome-korb.png`, fullPage: true });
  await r.click('#korb-buchen'); await r.waitForSelector('#beleg-start', { state: 'visible', timeout: 5000 });
  await r.screenshot({ path: `${out}/${label}-2-retail-chrome-beleg.png`, fullPage: true });
  const roh = JSON.parse(await r.evaluate(k => localStorage.getItem(k), KEY) || '{"ereignisse":[]}');
  const meier = roh.ereignisse.filter(x => x.haushalt_id === 'FA-HH-14729140-000123' && x.typ === 'ausgabe');
  ok('Retail (Chrome) bucht Meier-Ausgaben im Abgleichformat', meier.length > 0, JSON.stringify(roh).slice(0, 400));
  if (retailSelbst) { await r.waitForTimeout(3000); }
  else { const p = await api('POST', '/v1/ereignisse', { schema: 'foodallo.abgleich.retail', version: 1, ereignisse: meier });
    ok('POST /v1/ereignisse: Meier-Einträge angenommen', p.status === 200 && p.json.angenommen.length + p.json.doppelt.length === meier.length, JSON.stringify(p.json)); }
  const g = (await api('GET', '/v1/ereignisse?seit=' + vorher.stand)).json;
  ok('GET /v1/ereignisse liefert die Meier-Einträge', meier.every(x => g.ereignisse.some(y => y.ereignis_id === x.ereignis_id)), JSON.stringify(g).slice(0, 400));
  const dopp = await api('POST', '/v1/ereignisse', { schema: 'foodallo.abgleich.retail', version: 1, ereignisse: meier.slice(0, 1) });
  ok('Doppelte ereignis_id wird nicht neu angehängt', dopp.json.doppelt.length === 1 && dopp.json.angenommen.length === 0, JSON.stringify(dopp.json));
  const falsch = await api('POST', '/v1/ereignisse', { schema: 'foodallo.abgleich.retail', version: 1, ereignisse: [Object.assign({}, meier[0], { ereignis_id: 'FA-E-test-name', name: 'Erika Beispiel' })] });
  ok('Ereignis mit Zusatzfeld (Name) wird abgelehnt', falsch.status === 422, JSON.stringify(falsch.json));
  const fremd = await fetch(ziel + '/v1/ereignisse', { method: 'POST', headers: { Origin: 'https://example.org', 'Content-Type': 'application/json' }, body: '{}' });
  protokoll.push({ methode: 'POST', origin: 'https://example.org', status: fremd.status }); ok('POST von fremder Herkunft: 403', fremd.status === 403);
  await chrome.close();
  // --- Gerät 2: Firefox, Desktopversion (eigener Browser, leerer Speicher) ---
  const ff = await pw.firefox.launch();
  for (const [teil, abbrechen] of [['server', false], ['rueckfall', true]]) {
    const c2 = await ff.newContext({ locale: 'de-DE', viewport: { width: 1366, height: 900 } }); const e2 = [];
    if (modus === 'lokal' || abbrechen) { await c2.addInitScript(() => localStorage.setItem('foodallo.abgleich.server.test', '1')); await umleiten(c2, abbrechen); }
    const d = await c2.newPage(); d.on('pageerror', e => e2.push('desktop: ' + e));
    await d.goto(base + '/beta/desktop/', { waitUntil: 'networkidle' }); await d.fill('#kennung', 'sachbearbeitung1'); await d.click('#btn-anmelden');
    await d.waitForTimeout(1500);
    await d.click('nav.reiter a[data-view="karten"]'); await d.locator('#karten-tabelle tr[data-haushalt="FA-HH-14729140-000123"][data-art="regulaer"]').click();
    await d.waitForTimeout(800); const t = n(await d.innerText('.kartenblatt').catch(() => ''));
    const lokal = await d.evaluate(k => localStorage.getItem(k), KEY); const st = await d.evaluate(() => window.FOODALLO_ABGLEICH.server());
    if (teil === 'server') {
      ok('Firefox: kein Abgleich im eigenen Browser-Speicher', !lokal, String(lokal).slice(0, 200));
      ok('Firefox: Desktop mit Demo-Server verbunden', st.verbunden === true, JSON.stringify(st));
      ok('Firefox: Meier-Karte FA-PK-14729140-000123-07 „alles abgeholt“, Es bleibt noch 0', t.includes('FA-PK-14729140-000123-07') && /Für diese Woche ist alles abgeholt/.test(t) && /Weizenmehl 8 kg 8 kg 0 kg/.test(t) && /Reis 4,8 kg 4,8 kg 0 kg/.test(t), t.slice(0, 900));
      await d.screenshot({ path: `${out}/${label}-3-desktop-firefox-meier-es-bleibt-noch-0.png`, fullPage: true });
      await d.click('nav.reiter a[data-view="haushalte"]').catch(() => {}); await d.waitForTimeout(400);
      const h = n(await d.textContent('main')); ok('Firefox: Hinweis „gemeinsamer Abgleich über den Demo-Server“', h.includes('gemeinsamer Abgleich über den Demo-Server') || t.includes('gemeinsamer Abgleich über den Demo-Server'), '');
    } else {
      ok('Rückfall: Server nicht erreichbar, Desktop läuft, nicht verbunden', st.verbunden === false && t.includes('FA-PK-14729140-000123-07'), JSON.stringify(st));
      ok('Rückfall: ohne Server keine Abholung (eigener Speicher leer)', !/alles abgeholt/.test(t), t.slice(0, 400));
    }
    ok(`Firefox ${teil}: keine Seitenfehler`, e2.length === 0, e2.join(' || ')); await c2.close();
  }
  await ff.close(); if (srv) srv.kill();
  ok('Retail: keine Seitenfehler', errs.length === 0, errs.join(' || '));
  fs.writeFileSync(`${out}/${label}-api-protokoll.json`, JSON.stringify(protokoll, null, 1));
  fs.writeFileSync(`${out}/${label}-ergebnis.json`, JSON.stringify({ base, modus, fail, res }, null, 1));
  console.log('FAILS', fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
