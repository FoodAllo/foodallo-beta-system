// E2E: Registerkarte „Demowerte auf Server zurücksetzen“ der Desktopversion gegen eine LOKALE Instanz des Servercodes (nie der echte Demo-Server).
// Aufruf: node tests/desktop-zuruecksetzen.test.js <basis-url> <ausgabeordner> <label>
// Prüft: Registerkarte da, Erklärtext, Sicherheitsabfrage (Abbrechen setzt nichts zurück, Haken nötig), Bestätigung „Zurückgesetzt um HH:MM:SS Uhr,
// Generation n“, Neuladen ab seit=0 (Meier wieder offen, auch wenn alte Retail-Einträge im selben Browser liegen), Fehleranzeige 429 mit Wartezeit und offline,
// Erkennen eines Zurücksetzens durch ein anderes Gerät über die Generation.
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn, execFileSync } = require('child_process');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || '.'; const label = process.argv[4] || 'reset';
const SERVER = 'https://128-140-40-181.sslip.io'; const PORT = String(20000 + (process.pid % 20000)); const LOKAL = 'http://127.0.0.1:' + PORT; const ORIGIN = 'https://foodallo.github.io';
const SERVER_PY = process.env.FA_SERVER_PY || '/workspace/foodallo/demo-server/abgleich_server.py'; const KEY = 'foodallo.abgleich.retail.v1';
fs.mkdirSync(out, { recursive: true }); let fail = 0; const res = [];
function ok(name, pass, info) { res.push({ name, pass, info: info || '' }); console.log(pass ? 'OK  ' : 'FAIL', name, pass ? '' : (info || '')); if (!pass) fail++; }
const n = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
async function api(methode, pfad, body, kopf) {
  const r = await fetch(LOKAL + pfad, { method: methode, headers: Object.assign({ Origin: ORIGIN, 'Content-Type': 'application/json' }, kopf || {}), body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); return { status: r.status, json: t ? JSON.parse(t) : null, retry: r.headers.get('retry-after') };
}
let offline = false;
async function umleiten(c) {
  await c.route(SERVER + '/**', async route => {
    if (offline) return route.abort('connectionrefused');
    const q = route.request(); const u = q.url().replace(SERVER, LOKAL); const h = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Retry-After' };
    if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: Object.assign(h, { 'access-control-allow-headers': 'Content-Type, X-FoodAllo-Generation', 'access-control-allow-methods': 'GET, POST' }) });
    const r = await fetch(u, { method: q.method(), headers: { 'Content-Type': 'application/json', Origin: ORIGIN }, body: q.method() === 'POST' ? q.postData() : undefined });
    const body = await r.text(); h['content-type'] = 'application/json'; if (r.headers.get('retry-after')) h['retry-after'] = r.headers.get('retry-after');
    route.fulfill({ status: r.status, body, headers: h });
  });
}
function sperreLoesen(db) { execFileSync('python3', ['-c', 'import sqlite3,sys;c=sqlite3.connect(sys.argv[1]);c.execute("DELETE FROM meta WHERE schluessel=\'letzter_reset\'");c.commit()', db]); }
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fa-reset-e2e-')); const db = tmp + '/abgleich.sqlite'; const sich = tmp + '/sicherung';
  const srv = spawn('python3', [SERVER_PY], { env: { ...process.env, FA_DB: db, FA_PORT: PORT, FA_SICHERUNG: sich }, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1200));
  const chrome = await pw.chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  const c = await chrome.newContext({ locale: 'de-DE', viewport: { width: 1366, height: 900 } }); const errs = [];
  await c.addInitScript(() => { if (location.pathname.indexOf('/desktop/') !== -1) { localStorage.setItem('foodallo.abgleich.server.test', '1'); localStorage.setItem('foodallo.abgleich.server.takt', '1000'); } });
  await umleiten(c);
  // --- Retail (gleicher Browser): Meier-Karte vollständig einlösen, Einträge an den Server schicken ---
  const r = await c.newPage(); r.on('pageerror', e => errs.push('retail: ' + e));
  await r.goto(base + '/beta/retail-app/', { waitUntil: 'networkidle' });
  await r.locator('#ast-liste button', { hasText: 'Netto' }).first().click(); await r.locator('#kasse-liste button').first().click(); await r.click('#schicht-start');
  await r.click('#s-start [data-geh="karte"]'); await r.fill('#scan-eingabe', 'FAPK1472914000012307'); await r.press('#scan-eingabe', 'Enter');
  await r.waitForSelector('#s-person:not([hidden]), #s-korb:not([hidden])', { timeout: 6000 });
  if (await r.isVisible('#s-person')) { await r.locator('#person-liste button').first().click(); await r.waitForSelector('#s-korb:not([hidden])', { timeout: 5000 }); }
  const a = r.locator('#korb-liste button.alles'); for (let i = 0; i < await a.count(); i++) await a.nth(i).click();
  await r.click('#korb-buchen'); await r.waitForSelector('#beleg-start', { state: 'visible', timeout: 5000 });
  const roh = JSON.parse(await r.evaluate(k => localStorage.getItem(k), KEY) || '{"ereignisse":[]}');
  const meier = roh.ereignisse.filter(x => x.haushalt_id === 'FA-HH-14729140-000123' && x.typ === 'ausgabe');
  ok('Vorbereitung: Retail hat Meier-Ausgaben im Browser-Speicher', meier.length > 0, JSON.stringify(roh).slice(0, 300));
  await r.close(); // Retail läuft beim Zurücksetzen nicht: seine Einträge bleiben im Speicher liegen
  const p0 = await api('POST', '/v1/ereignisse', { schema: 'foodallo.abgleich.retail', version: 1, ereignisse: meier }); ok('Meier-Einträge auf dem (lokalen) Server', p0.status === 200, JSON.stringify(p0.json));
  // --- Desktop ---
  const d = await c.newPage(); d.on('pageerror', e => errs.push('desktop: ' + e));
  await d.goto(base + '/beta/desktop/', { waitUntil: 'networkidle' }); await d.fill('#kennung', 'sachbearbeitung1'); await d.click('#btn-anmelden'); await d.waitForTimeout(1800);
  const meierText = async () => { await d.click('nav.reiter a[data-view="karten"]'); await d.locator('#karten-tabelle tr[data-haushalt="FA-HH-14729140-000123"][data-art="regulaer"]').click(); await d.waitForTimeout(500); return n(await d.innerText('.kartenblatt').catch(() => '')); };
  let t = await meierText(); ok('Vorher: Meier-Karte „alles abgeholt“', /Für diese Woche ist alles abgeholt/.test(t), t.slice(0, 300));
  const tab = d.locator('nav.reiter a[data-view="demoreset"]'); ok('Registerkarte „Demowerte auf Server zurücksetzen“ sichtbar', await tab.count() === 1 && n(await tab.innerText()) === 'Demowerte auf Server zurücksetzen');
  await tab.click(); await d.waitForTimeout(300);
  let m = n(await d.innerText('main'));
  ok('Erklärtext: nur Demodaten, automatische Sicherung, Retail und Customer übernehmen', /fiktive Daten/.test(m) && /Sicherung/.test(m) && /Retail App und die Customer App erkennen/.test(m), m.slice(0, 500));
  ok('Anzeige Server verbunden · Generation 1', /verbunden · Generation 1/.test(m), m.slice(0, 600));
  await d.screenshot({ path: `${out}/${label}-1-registerkarte.png`, fullPage: true });
  ok('Sicherheitsabfrage zunächst verborgen', !(await d.isVisible('#demoreset-dialog')));
  await d.click('#demoreset-start'); await d.waitForTimeout(150);
  ok('Sicherheitsabfrage sichtbar, „Jetzt zurücksetzen“ gesperrt bis zum Haken', await d.isVisible('#demoreset-dialog') && await d.isDisabled('#demoreset-ok'));
  await d.screenshot({ path: `${out}/${label}-2-sicherheitsabfrage.png`, fullPage: true });
  await d.click('#demoreset-abbruch'); await d.waitForTimeout(150);
  let st = (await api('GET', '/v1/status')).json; ok('Abbrechen: nichts zurückgesetzt (Generation 1, Einträge bleiben)', !(await d.isVisible('#demoreset-dialog')) && st.generation === 1 && st.anzahl === meier.length, JSON.stringify(st));
  await d.click('#demoreset-start'); await d.check('#demoreset-haken'); ok('Mit Haken: „Jetzt zurücksetzen“ freigegeben', await d.isEnabled('#demoreset-ok'));
  await d.click('#demoreset-ok'); await d.waitForSelector('#demoreset-ergebnis .reset-meldung.ok', { timeout: 8000 });
  const bestaetigung = n(await d.innerText('#demoreset-ergebnis')); await d.screenshot({ path: `${out}/${label}-3-bestaetigung.png`, fullPage: true });
  ok('Bestätigung „Zurückgesetzt um HH:MM:SS Uhr, Generation 2“', /Zurückgesetzt um \d\d:\d\d:\d\d Uhr, Generation 2/.test(bestaetigung), bestaetigung);
  st = (await api('GET', '/v1/status')).json; ok('Server: Generation 2, Bestand leer', st.generation === 2 && st.anzahl === 0 && st.stand === 0, JSON.stringify(st));
  ok('Sicherung vor-reset-1-… liegt auf dem Server-Dateisystem', fs.readdirSync(sich).some(f => /^vor-reset-1-\d{8}-\d{6}\.sqlite$/.test(f)), fs.existsSync(sich) ? fs.readdirSync(sich).join(',') : 'kein Ordner');
  const sv = await d.evaluate(() => window.FOODALLO_ABGLEICH.server()); ok('Desktop: Serverstand verworfen, Generation 2', sv.generation === 2 && sv.anzahl === 0 && sv.stand === 0, JSON.stringify(sv));
  const lokalRest = JSON.parse(await d.evaluate(k => localStorage.getItem(k), KEY) || '{"ereignisse":[]}').ereignisse.length; ok('Alte Retail-Einträge liegen noch im Browser-Speicher (Gegenprobe)', lokalRest > 0, lokalRest);
  t = await meierText(); ok('Nachher: Meier-Karte wieder offen, obwohl alte Retail-Einträge im Browser liegen', !/alles abgeholt/.test(t) && t.includes('FA-PK-14729140-000123-07'), t.slice(0, 400));
  await d.screenshot({ path: `${out}/${label}-4-meier-wieder-offen.png`, fullPage: true });
  // 429 binnen 5 Minuten
  await d.click('nav.reiter a[data-view="demoreset"]'); await d.waitForTimeout(200);
  ok('Nach dem Neuaufbau bleibt die Bestätigung stehen, Anzeige Generation 2', /Generation 2/.test(n(await d.innerText('main'))));
  await d.click('#demoreset-start'); await d.check('#demoreset-haken'); await d.click('#demoreset-ok'); await d.waitForSelector('#demoreset-ergebnis .reset-meldung.fehler', { timeout: 8000 });
  let fe = n(await d.innerText('#demoreset-ergebnis')); ok('Zweites Zurücksetzen: 429 mit Wartezeit in Sekunden', /einmal je 5 Minuten/.test(fe) && /in \d+ Sekunden/.test(fe) && /nichts zurückgesetzt/.test(fe), fe);
  await d.screenshot({ path: `${out}/${label}-5-fehler-429.png`, fullPage: true });
  // offline
  offline = true; await d.click('#demoreset-start'); await d.check('#demoreset-haken'); await d.click('#demoreset-ok'); await d.waitForFunction(() => /nicht erreichbar/.test(document.querySelector('#demoreset-ergebnis').innerText), null, { timeout: 8000 });
  fe = n(await d.innerText('#demoreset-ergebnis')); ok('Offline: klare Fehlermeldung, nichts zurückgesetzt', /Demo-Server ist nicht erreichbar/.test(fe) && /nichts zurückgesetzt/.test(fe), fe);
  await d.screenshot({ path: `${out}/${label}-6-fehler-offline.png`, fullPage: true }); offline = false;
  // Zurücksetzen durch ein anderes Gerät: Desktop erkennt die neue Generation selbst
  sperreLoesen(db); const neu = meier.map((x, i) => Object.assign({}, x, { ereignis_id: 'FA-E-reset-neu-' + i }));
  const p1 = await api('POST', '/v1/ereignisse', { schema: 'foodallo.abgleich.retail', version: 1, ereignisse: neu }, { 'X-FoodAllo-Generation': '2' }); ok('Nach dem Zurücksetzen: neue Buchung in Generation 2 angenommen', p1.status === 200, JSON.stringify(p1.json));
  await d.waitForFunction(() => window.FOODALLO_ABGLEICH.server().anzahl > 0, null, { timeout: 8000 });
  const alt = await api('POST', '/v1/ereignisse', { schema: 'foodallo.abgleich.retail', version: 1, ereignisse: neu }, { 'X-FoodAllo-Generation': '1' }); ok('Gerät mit alter Generation: 409', alt.status === 409 && alt.json.generation === 2, JSON.stringify(alt));
  const z = await api('POST', '/v1/demo-zuruecksetzen', { bestaetigung: 'ZURUECKSETZEN' }); ok('Anderes Gerät setzt zurück (Generation 3)', z.status === 200 && z.json.generation === 3, JSON.stringify(z));
  await d.waitForFunction(() => { const s = window.FOODALLO_ABGLEICH.server(); return s.generation === 3 && s.anzahl === 0; }, null, { timeout: 10000 }).then(() => ok('Desktop erkennt die neue Generation und lädt neu (anzahl 0, Generation 3)', true), e => ok('Desktop erkennt die neue Generation und lädt neu', false, String(e).slice(0, 200)));
  const z2 = await api('POST', '/v1/demo-zuruecksetzen', { bestaetigung: 'nein' }); ok('Falsche Bestätigung: 422', z2.status === 422, JSON.stringify(z2));
  // andere Rolle (Landkreis): Registerkarte vorhanden
  await d.click('#btn-abmelden'); await d.waitForTimeout(200);
  const opts = await d.locator('#dienststelle option').evaluateAll(o => o.map(x => ({ v: x.value, t: x.textContent })));
  for (const o of opts) { await d.selectOption('#dienststelle', o.v); await d.fill('#kennung', 'test'); await d.click('#btn-anmelden'); await d.waitForTimeout(200);
    ok('Registerkarte bei ' + o.t, await d.locator('nav.reiter a[data-view="demoreset"]').count() === 1); await d.click('#btn-abmelden'); await d.waitForTimeout(150); }
  ok('keine Seitenfehler', errs.length === 0, errs.join(' || '));
  await chrome.close(); srv.kill(); fs.rmSync(tmp, { recursive: true, force: true });
  fs.writeFileSync(`${out}/${label}-ergebnis.json`, JSON.stringify({ base, fail, res }, null, 1));
  console.log('FAILS', fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); try { srv.kill(); } catch (x) {} process.exit(1); });
