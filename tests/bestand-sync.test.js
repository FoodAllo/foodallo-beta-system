// Test: Bestand der Retail App ist immer synchron zu Desktop (alle Sprachen: de, en, fr, uk, ar). Ende-zu-Ende mit dem echten Servercode (lokal, eigener Port und eigene Datenbank je Sprache).
// Aufruf: node tests/bestand-sync.test.js <basis-url http(s)> [ausgabeordner] [sprachen z. B. de,en]
// Geprüft je Sprache:
//  1 Startbestand: Retail (zwei Geräte) und Desktop zeigen je Artikel dieselben Szenariobestände (Ausgabestelle 0003, dort wich Retail früher ab)
//  2 Retail-Ausgabe (Lebensmittelkarte Becker) -> Retail beide Geräte und Desktop gleich
//  3 Retail-Wareneingang -> gleich; 4 Bestandskorrektur auf Gerät 2 (Mengenänderung) -> gleich; 5 Storno der Ausgabe -> gleich
//  6 Zurücksetzen der Demowerte in Desktop -> Server neue Generation und leer, Retail (beide Geräte) und Desktop wieder auf Szenariobestand, alte Ereignisse beleben nichts (409), danach wieder normal buchbar
//  7 keine Skriptfehler; Startbestand-Dateien aller Sprachen = Szenariobestand der Desktopversion
const pw = require('playwright'); const fs = require('fs'); const { spawn } = require('child_process');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || '/tmp/bestand-sync'; const nur = (process.argv[4] || 'de,en,fr,uk,ar').split(',');
if (!/^https?:/.test(base)) { console.error('Basis-URL (http/https) fehlt'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const REPO = process.env.FA_REPO || '/workspace/fdcc27/repo';
let fail = 0; function ok(n, p, i) { console.log(p ? 'OK  ' : 'FAIL', n, p ? '' : (i || '')); if (!p) fail++; return p; }
const SP = { de: ['/beta/retail-app/', '/beta/desktop/', 'retail-app', 'desktop'], en: ['/beta/en/retail-app/', '/beta/en/desktop/'], fr: ['/beta/fr/retail-app/', '/beta/fr/desktop/'], uk: ['/beta/uk/retail-app/', '/beta/uk/desktop/'], ar: ['/beta/ar/retail-app/', '/beta/ar/desktop/'] };
const BECKER = 'FAPK1472914090000177';
const ART = ['wheat_flour', 'rice', 'oil', 'toilet_paper']; const SPALTE = { wheat_flour: 4, rice: 5, oil: 6, toilet_paper: 7, insulin: 8 };
function zahl(t) { t = String(t).replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/[\u06f0-\u06f9]/g, c => String(c.charCodeAt(0) - 0x6f0)).replace(/[\u00a0\u202f\u2009 ]/g, ' ').replace(/\u2212/g, '-');
  const m = /-?\d+(?:[.,\u066b]\d+)?/.exec(t); return m ? parseFloat(m[0].replace(/[,\u066b]/, '.')) : NaN; }
const nah = (a, b) => Math.abs(a - b) < 0.0015;
const warte = (p, ms) => p.waitForTimeout(ms || 800);
async function bis(fn, ms) { const t0 = Date.now(); let v; while (Date.now() - t0 < (ms || 15000)) { try { v = await fn(); if (v) return v; } catch (e) { /* weiter */ } await new Promise(r => setTimeout(r, 400)); } return false; }
function lokalerServer(land, port, db) {
  for (const x of ['', '-wal', '-shm']) { try { fs.unlinkSync(db + x); } catch (e) { } }
  const s = spawn('python3', ['/workspace/foodallo/demo-server/abgleich_server.py'], { env: Object.assign({}, process.env, { FA_DB: db, FA_PORT: String(port), FA_LAND: land, FA_SICHERUNG: db + '-sicherung' }), stdio: 'ignore' });
  return new Promise(r => setTimeout(() => r(s), 1200));
}
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-foodallo-generation', 'access-control-allow-methods': 'GET, POST', 'access-control-expose-headers': 'retry-after' };
async function leiten(c, port) { // jeder Aufruf an den Demo-Server (sslip.io / demo.foodallo.com) geht an den lokalen Servercode; nie ins Netz
  await c.route(/^https:\/\/(128-140-40-181\.sslip\.io|demo\.foodallo\.com)\//, async route => {
    const rq = route.request(), u = new URL(rq.url());
    if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    try {
      const h = Object.assign({}, rq.headers(), { origin: 'https://foodallo.github.io' }); delete h['host'];
      const r = await route.fetch({ url: 'http://127.0.0.1:' + port + u.pathname + u.search, headers: h });
      await route.fulfill({ status: r.status(), headers: Object.assign({}, r.headers(), CORS), body: await r.body() });
    } catch (e) { try { await route.abort('connectionrefused'); } catch (x) { } }
  });
}
function retailFlag(land) { const t = fs.readFileSync(REPO + SP[land][0] + 'js/app.js', 'utf8'); return /SERVER_TEST = "([^"]+)"/.exec(t)[1]; }
async function bestandLesen(p) { // Retail: Bestandsliste der Ausgabestelle -> { artikel_id: Menge }
  await p.click('#k-start').catch(() => { }); await p.waitForSelector('#s-start:not([hidden])', { timeout: 6000 }); await p.click('#s-start [data-geh="bestand"]'); await p.waitForSelector('#s-bestand:not([hidden])', { timeout: 6000 });
  return p.evaluate(() => { const o = {}; document.querySelectorAll('#bestand-liste li').forEach(li => { o[li.getAttribute('data-artikel')] = (li.querySelector('.b-menge') || {}).textContent || ''; }); return o; });
}
async function desktopZeile(p, idx) { // Desktop: Zeile (Index) der Tabelle Ausgabestellen
  return p.evaluate(i => { const r = [...document.querySelectorAll('#stellen-tabelle tbody tr')][i]; return r ? [...r.cells].map(c => c.textContent.trim()) : null; }, idx);
}
async function gleich(T, R, D, name, extra) { // zeigt Retail-Gerät R (Seite) und Desktop D dieselben Mengen? -> { r, d }
  const lese = async () => { const r = await bestandLesen(R); const z = await desktopZeile(D, name); if (!z) return null; const o = { r: {}, d: {} }; let alle = true;
    ART.forEach(a => { o.r[a] = zahl(r[a]); o.d[a] = zahl(z[SPALTE[a]]); if (!nah(o.r[a], o.d[a])) alle = false; }); o.alle = alle; return o; };
  let l = await lese(); await bis(async () => { l = await lese(); return l && l.alle; }, 14000); return l;
}
async function scanBuchen(p) { // Becker: erste Position (1 Einheit) über die Oberfläche buchen
  await p.click('#k-start').catch(() => { }); await p.waitForSelector('#s-start:not([hidden])'); await p.click('#s-start [data-geh="karte"]'); await p.fill('#scan-eingabe', BECKER); await p.press('#scan-eingabe', 'Enter');
  await p.waitForSelector('#s-person:not([hidden])', { timeout: 8000 }); await p.locator('#person-liste button').first().click(); await p.waitForSelector('#s-korb:not([hidden])', { timeout: 8000 });
  const li = p.locator('#korb-liste li').filter({ has: p.locator('input') }).first(); await li.locator('input').fill('1'); await li.locator('input').dispatchEvent('change');
  await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await p.click('#beleg-start');
}
async function wareneingang(p, art, m) {
  await p.click('#k-start').catch(() => { }); await p.waitForSelector('#s-start:not([hidden])'); await p.click('#s-start [data-geh="wareneingang"]'); await p.waitForSelector('#s-wareneingang:not([hidden])');
  await p.fill('#we-lieferschein', 'LS-TEST-1').catch(() => { }); await p.click('#we-artikel [data-artikel="' + art + '"]'); await p.fill('#we-menge', String(m)); await p.click('#we-hinzu'); await p.click('#we-buchen');
  await p.waitForSelector('#s-beleg:not([hidden]), #s-bestand:not([hidden])', { timeout: 8000 }).catch(() => { });
}
async function korrigieren(p, art, m) {
  await p.click('#k-start').catch(() => { }); await p.waitForSelector('#s-start:not([hidden])'); await p.click('#s-start [data-geh="bestand"]'); await p.waitForSelector('#s-bestand:not([hidden])');
  await p.locator('#bestand-liste li[data-artikel="' + art + '"] button').click(); await p.waitForSelector('#s-korrektur:not([hidden])'); await p.fill('#korr-menge', String(m));
  await p.locator('#korr-gruende button').first().click(); await p.click('#korr-buchen'); await p.waitForSelector('#s-bestand:not([hidden])', { timeout: 8000 });
}
async function storno(p) {
  await p.click('#k-start').catch(() => { }); await p.waitForSelector('#s-start:not([hidden])'); await p.click('#s-start [data-geh="journal"]'); await p.waitForSelector('#s-journal:not([hidden])');
  await p.locator('#journal-liste li button').first().click(); await p.waitForSelector('#s-storno:not([hidden])'); await p.locator('#storno-gruende button').first().click(); await p.click('#storno-buchen');
  await p.waitForSelector('#s-journal:not([hidden]), #s-start:not([hidden])', { timeout: 8000 });
}
async function sprache(b, land, port) {
  const T = s => land + ': ' + s; const errs = []; const [rUrl, dUrl] = SP[land]; const flag = retailFlag(land);
  const db = '/tmp/fa-bestand-' + land + '-' + process.pid + '.sqlite'; const srv = await lokalerServer(land, port, db);
  const neuKontext = async (retail) => { const c = await b.newContext({ locale: 'de-DE', viewport: { width: 1280, height: 900 } }); await leiten(c, port);
    await c.addInitScript(([f, retail]) => { window.print = function () { }; try { localStorage.setItem(retail ? f : 'foodallo.abgleich.server.test', '1'); if (!retail) localStorage.setItem('foodallo.abgleich.server.takt', '2500'); } catch (e) { } }, [flag, retail]);
    const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e))); return { c, p }; };
  const D = await neuKontext(false), R1 = await neuKontext(true), R2 = await neuKontext(true);
  try {
    for (const R of [R1, R2]) { await R.p.goto(base + rUrl, { waitUntil: 'networkidle' }); await R.p.locator('#ast-liste button').nth(2).click(); await R.p.click('#schicht-start'); await warte(R.p, 600); }
    const name = (await R1.p.locator('#ast-liste button').nth(2).locator('strong').textContent().catch(() => '')) || '';
    const kopf = await R1.p.evaluate(() => (document.querySelector('#kopf') || {}).textContent || '');
    await D.p.goto(base + dUrl + '?rolle=ROLE_STADT_FROHBURG#ausgabestellen', { waitUntil: 'networkidle' }); await warte(D.p, 800);
    const stelle = await bis(async () => { const n = await R1.p.evaluate(() => { const k = JSON.parse(localStorage.getItem('foodallo.retail.schicht.v1') || 'null'); return k && k.ast; }); return n; }, 3000).catch(() => null);
    // Name der Ausgabestelle aus der Desktoptabelle über Retail-Namen finden (gleiche Quelle)
    const szen0 = await D.p.evaluate(() => window.FOODALLO_DATEN.bestaende.filter(b => b.ausgabestelle_id === 'FA-R-14729140-0003').reduce((o, b) => { o[b.artikel_id] = b.menge; return o; }, {}));
    const alleZeilen = await D.p.evaluate(() => [...document.querySelectorAll('#stellen-tabelle tbody tr')].map(r => [...r.cells].map(c => c.textContent.trim())));
    const nm = alleZeilen.findIndex(z => ART.every(a => nah(zahl(z[SPALTE[a]]), szen0[a])));
    ok(T('Ausgabestelle 0003 in der Desktoptabelle gefunden (Zeile ' + nm + ', Retail: ' + name.trim() + ', Desktop: ' + (alleZeilen[nm] || [])[0] + ')'), nm >= 0, name + ' | ' + alleZeilen.slice(0, 3).map(z => z.join('/')).join(' ; '));
    const szenario = await D.p.evaluate(() => window.FOODALLO_DATEN.bestaende.filter(b => b.ausgabestelle_id === 'FA-R-14729140-0003').reduce((o, b) => { o[b.artikel_id] = b.menge; return o; }, {}));
    // 1 Startbestand
    let g1 = await gleich(T, R1.p, D.p, nm); ok(T('1 Startbestand Gerät 1 = Desktop (' + JSON.stringify(g1 && g1.r) + ')'), !!g1 && g1.alle, JSON.stringify(g1));
    let g2 = await gleich(T, R2.p, D.p, nm); ok(T('1 Startbestand Gerät 2 = Desktop'), !!g2 && g2.alle, JSON.stringify(g2));
    ok(T('1 Startbestand = Szenariobestand (Mehl ' + szenario.wheat_flour + ')'), !!g1 && ART.every(a => nah(g1.r[a], szenario[a])), JSON.stringify(g1) + JSON.stringify(szenario));
    const s0 = g1 && g1.r;
    // 2 Ausgabe
    await scanBuchen(R1.p); await warte(R1.p, 1500);
    g1 = await gleich(T, R1.p, D.p, nm); const geaendert = ART.filter(a => s0 && g1 && !nah(g1.r[a], s0[a])); ok(T('2 Ausgabe: Bestand Gerät 1 sinkt, = Desktop (' + geaendert.join(',') + ')'), !!g1 && g1.alle && geaendert.length === 1 && g1.r[geaendert[0]] < s0[geaendert[0]], JSON.stringify(g1) + JSON.stringify(s0));
    await R2.p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(R2.p, 1200);
    g2 = await gleich(T, R2.p, D.p, nm); ok(T('2 Ausgabe: Gerät 2 = Desktop'), !!g2 && g2.alle && !!g1 && ART.every(a => nah(g2.r[a], g1.r[a])), JSON.stringify(g2));
    const s1 = g1 && g1.r;
    // 3 Wareneingang
    await wareneingang(R1.p, 'wheat_flour', 10); await warte(R1.p, 1500);
    g1 = await gleich(T, R1.p, D.p, nm); ok(T('3 Wareneingang +10 Mehl: Gerät 1 = Desktop'), !!g1 && g1.alle && nah(g1.r.wheat_flour, s1.wheat_flour + 10), JSON.stringify(g1) + ' vorher ' + JSON.stringify(s1));
    await R2.p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(R2.p, 1200);
    g2 = await gleich(T, R2.p, D.p, nm); ok(T('3 Wareneingang: Gerät 2 = Desktop'), !!g2 && g2.alle && nah(g2.r.wheat_flour, s1.wheat_flour + 10), JSON.stringify(g2));
    // 4 Bestandskorrektur auf Gerät 2 (Reis 0 -> 5)
    await korrigieren(R2.p, 'rice', 5); await warte(R2.p, 1500);
    g2 = await gleich(T, R2.p, D.p, nm); ok(T('4 Korrektur Reis auf 5: Gerät 2 = Desktop'), !!g2 && g2.alle && nah(g2.r.rice, 5), JSON.stringify(g2));
    await R1.p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(R1.p, 1200);
    g1 = await gleich(T, R1.p, D.p, nm); ok(T('4 Korrektur: Gerät 1 = Desktop (Reis 5)'), !!g1 && g1.alle && nah(g1.r.rice, 5), JSON.stringify(g1));
    // Korrektur nach unten auf Gerät 1 (Mehl auf 20): auch negative Änderung
    await korrigieren(R1.p, 'wheat_flour', 20); await warte(R1.p, 1500);
    g1 = await gleich(T, R1.p, D.p, nm); ok(T('4b Korrektur Mehl auf 20 (negative Änderung): Gerät 1 = Desktop'), !!g1 && g1.alle && nah(g1.r.wheat_flour, 20), JSON.stringify(g1));
    await R2.p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(R2.p, 1200);
    g2 = await gleich(T, R2.p, D.p, nm); ok(T('4b Gerät 2 = Desktop (Mehl 20, Reis 5)'), !!g2 && g2.alle && nah(g2.r.wheat_flour, 20) && nah(g2.r.rice, 5), JSON.stringify(g2));
    // 5 Storno der Ausgabe (Gerät 1): Buchung kommt zurück
    const vor5 = g1.r; await storno(R1.p); await warte(R1.p, 1500);
    g1 = await gleich(T, R1.p, D.p, nm); const mehr = ART.filter(a => g1 && g1.r[a] > vor5[a] + 0.0005); ok(T('5 Storno: Gerät 1 = Desktop, Menge zurück (' + mehr.join(',') + ')'), !!g1 && g1.alle && mehr.length === 1, JSON.stringify(g1) + JSON.stringify(vor5));
    await R2.p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(R2.p, 1200);
    g2 = await gleich(T, R2.p, D.p, nm); ok(T('5 Storno: Gerät 2 = Desktop'), !!g2 && g2.alle && ART.every(a => nah(g2.r[a], g1.r[a])), JSON.stringify(g2));
    const st = await (await fetch('http://127.0.0.1:' + port + '/v1/status')).json(); ok(T('Server: Ereignisse vorhanden, Generation 1 (' + st.anzahl + ')'), st.anzahl >= 4 && st.generation === 1, JSON.stringify(st));
    await D.p.screenshot({ path: out + '/' + land + '-desktop-vor-reset.png' });
    // 6 Zurücksetzen der Demowerte in Desktop
    const alt = await (await fetch('http://127.0.0.1:' + port + '/v1/ereignisse?seit=0')).json(); const altEv = alt.ereignisse[0];
    const rz = await D.p.evaluate(() => window.FOODALLO_ABGLEICH.zuruecksetzen().then(r => ({ ok: true, g: r.generation }), e => ({ ok: false, e: e })));
    ok(T('6 Zurücksetzen in Desktop: Antwort Generation 2'), rz.ok && rz.g === 2, JSON.stringify(rz));
    const st2 = await (await fetch('http://127.0.0.1:' + port + '/v1/status')).json(); ok(T('6 Server leer, Generation 2'), st2.anzahl === 0 && st2.generation === 2, JSON.stringify(st2));
    for (const R of [R1, R2]) await R.p.evaluate(() => window.dispatchEvent(new Event('focus')));
    await warte(R1.p, 1800);
    g1 = await gleich(T, R1.p, D.p, nm); g2 = await gleich(T, R2.p, D.p, nm);
    ok(T('6 nach Reset: Retail Gerät 1 = Desktop = Szenario'), !!g1 && g1.alle && ART.every(a => nah(g1.r[a], szenario[a])), JSON.stringify(g1) + JSON.stringify(szenario));
    ok(T('6 nach Reset: Retail Gerät 2 = Desktop = Szenario'), !!g2 && g2.alle && ART.every(a => nah(g2.r[a], szenario[a])), JSON.stringify(g2));
    await warte(R1.p, 3000);
    const st3 = await (await fetch('http://127.0.0.1:' + port + '/v1/status')).json(); ok(T('6 keine alten Ereignisse wiederbelebt (Server weiter leer)'), st3.anzahl === 0, JSON.stringify(st3));
    const rv = await fetch('http://127.0.0.1:' + port + '/v1/ereignisse', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Origin': 'https://foodallo.github.io', 'X-FoodAllo-Generation': '1' }, body: JSON.stringify({ schema: 'foodallo.abgleich.retail', version: 1, ereignisse: [altEv] }) });
    ok(T('6 Ereignis der alten Generation wird abgelehnt (409)'), rv.status === 409, String(rv.status));
    const lokal = await R1.p.evaluate(() => Object.keys(localStorage).filter(k => /retail\.ereignisse|abgleich\.retail\.v1/.test(k)).map(k => k + ':' + (localStorage.getItem(k) || '').length));
    // 7 nach Reset wieder buchbar
    await scanBuchen(R1.p); await warte(R1.p, 1500); g1 = await gleich(T, R1.p, D.p, nm);
    ok(T('7 nach Reset Ausgabe: Gerät 1 = Desktop, Menge sinkt'), !!g1 && g1.alle && ART.some(a => g1.r[a] < szenario[a] - 0.0005), JSON.stringify(g1));
    await D.p.screenshot({ path: out + '/' + land + '-desktop-nach.png' });
    ok(T('keine Skriptfehler'), errs.length === 0, errs.join(' | ').slice(0, 600));
  } catch (e) { ok(T('Ablauf ohne Ausnahme'), false, String(e && e.stack || e).slice(0, 900)); try { await R1.p.screenshot({ path: out + '/' + land + '-fehler-retail.png' }); await D.p.screenshot({ path: out + '/' + land + '-fehler-desktop.png' }); } catch (x) { } }
  finally { for (const x of [D, R1, R2]) await x.c.close().catch(() => { }); srv.kill(); }
}
(async () => {
  // 7 Startbestand-Dateien = Szenariobestand der Desktopversion (alle Sprachen)
  for (const land of ['de', 'en', 'fr', 'uk', 'ar']) {
    const dd = SP[land][1].replace(/^\//, ''); const w = {}; const ctx = { window: w }; new Function('window', fs.readFileSync(REPO + '/' + dd + 'assets/daten.js', 'utf8'))(w);
    const soll = {}; w.FOODALLO_DATEN.bestaende.forEach(b => { soll[b.ausgabestelle_id + '|' + b.artikel_id] = b.menge; });
    const ist = {}; fs.readFileSync(REPO + '/' + SP[land][0].replace(/^\//, '') + 'daten/anfangsbestand.jsonl', 'utf8').trim().split('\n').forEach(l => { const e = JSON.parse(l), p = e.payload; ist[p.ausgabestelle_id + '|' + p.artikel_id] = p.menge_neu; });
    ok(land + ': Startbestand-Datei enthält den Szenariobestand der Desktopversion (27 Einträge, gleiche Mengen)', Object.keys(soll).every(k => ist[k] === soll[k]), JSON.stringify(Object.keys(soll).filter(k => ist[k] !== soll[k])));
  }
  const b = await pw.chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  let port = 21000 + (process.pid % 3000) * 2;
  for (const land of nur) { await sprache(b, land, port); port += 2; }
  await b.close(); console.log(fail ? 'FAIL ' + fail + ' Prüfungen' : 'alle Prüfungen bestanden'); process.exit(fail ? 1 : 0);
})();
