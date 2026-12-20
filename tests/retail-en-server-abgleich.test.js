// GENERATED from retail-server-abgleich.test.js for the English Retail App (beta/en/retail-app/, /en/v1/). Do not edit by hand.
// Retail App → Demo-Server (POST /v1/ereignisse): Antworten, Offline-Warteschlange, Doppelte, Wiederholung, Rückstau, Stapel.
// Alles mit Scheinserver (page.route) und mit dem echten Servercode lokal (python3 abgleich_server.py, Port 8798, eigene Datenbank).
// Es wird NIE an den Demo-Server im Netz gesendet (jeder Aufruf dorthin wird abgefangen) und keine Meier-Karte eingelöst.
// Aufruf: node tests/retail-server-abgleich.test.js <basis-url> [ausgabeordner]
const pw = require('playwright'); require('./_reichbestand.js'); const fs = require('fs'); const { spawn } = require('child_process');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || null; if (out) fs.mkdirSync(out, { recursive: true });
if (!/^https?:/.test(base)) { console.error('Basis-URL fehlt'); process.exit(2); }
const SERVER = 'https://demo.foodallo.com'; const KEY = 'foodallo.abgleich.retail.v1.en'; const ZK = 'foodallo.abgleich.retail.server.v1.en'; const TESTFLAG = 'foodallo.abgleich.server.test.en';
const PORT = String(20000 + (process.pid % 20000)); // freier Port je Lauf
// English variant: the app must talk to /en/v1/ only. Every intercepted sync request is recorded; /en/v1/ is mapped to the
// local mock or server code (/v1/), anything else is marked as wrong (/falsch/…) and fails the final check.
const PFADE = []; function enUrl(s) { const u = new URL(s); if (/\/v1(\/|$)/.test(u.pathname)) { PFADE.push(u.pathname); if (u.pathname.startsWith('/en/v1/')) u.pathname = u.pathname.slice(3); else u.pathname = '/falsch' + u.pathname; } return u; }
function pfadeOk() { ok('EN: all sync requests go to /en/v1/ only (' + PFADE.length + ')', PFADE.length > 0 && PFADE.every(x => x.startsWith('/en/v1/')), JSON.stringify(PFADE.filter(x => !x.startsWith('/en/v1/')).slice(0, 5))); }
let fail = 0; function ok(n, p, i) { console.log(p ? 'OK  ' : 'FAIL', n, p ? '' : (i || '')); if (!p) fail++; return p; }
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST', 'content-type': 'application/json' };
const mo = '20261207', per = 'FA-PER-' + mo;
function ev(i, extra) { // synthetischer Testeintrag im Abgleichformat (Becker-Nummernkreis 900001, demo), KEIN Meier
  return Object.assign({ ereignis_id: 'FA-E-test-' + String(i).padStart(4, '0'), typ: 'ausgabe', zeit: '2026-12-07T09:15:00+01:00', ausgabestelle_id: 'FA-R-14729140-0003', kasse: 1, quelle: 'retail',
    buchung_id: 'FA-B-test-' + i, gutschein_id: 'FA-V-' + mo + '-900001', rezept_id: null, papierkarte_id: 'FA-PK-14729140-900001', haushalt_id: 'FA-HH-14729140-900001', periode_id: per,
    weg: 'lebensmittelkarte', positionen: [{ artikel_id: 'wheat_flour', menge: 1, einheit: 'kg' }], demo: true }, extra || {});
}
const seed = n => ({ schema: 'foodallo.abgleich.retail', version: 1, aktualisiert: '2026-12-07T09:15:00+01:00', ereignisse: Array.from({ length: n }, (_, i) => ev(i + 1)) });
// Scheinserver: antwort(req, nr) liefert {status, body, headers}; protokolliert alle POSTs
async function scheinserver(c, antwort) {
  const log = { posts: [], gets: 0 };
  await c.route(SERVER + '/**', async route => {
    const rq = route.request(); enUrl(rq.url());
    if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (rq.method() !== 'POST') { log.gets++; return route.fulfill({ status: 200, headers: CORS, body: '{}' }); }
    let body = null; try { body = JSON.parse(rq.postData()); } catch (e) {}
    const eintrag = { ct: rq.headers()['content-type'], body, roh: rq.postData() }; log.posts.push(eintrag);
    const a = antwort(eintrag, log.posts.length);
    if (a === 'abbruch') return route.abort('connectionrefused');
    route.fulfill({ status: a.status, headers: Object.assign({}, CORS, a.headers || {}), body: JSON.stringify(a.body || {}) });
  });
  return log;
}
const alleOk = x => ({ status: 200, body: { angenommen: x.body.ereignisse.map(e => e.ereignis_id), doppelt: [], abgelehnt: [], stand: 1 } });
const zustand = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), ZK);
const warte = (p, ms) => p.waitForTimeout(ms || 700);
async function neu(b, n, antwort, o) { // Kontext mit Testschalter, Scheinserver und gesetztem Abgleichspeicher, Seite geladen
  o = o || {}; const c = await b.newContext({ locale: 'en-GB' }); const errs = [];
  if (!o.ohneFlag) await c.addInitScript(f => localStorage.setItem(f, '1'), TESTFLAG);
  if (n) await c.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(k, v); } }, [KEY, JSON.stringify(seed(n))]);
  const log = await scheinserver(c, antwort || alleOk); const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e)));
  if (o.uhr) await p.clock.install();
  await p.goto(base + '/beta/en/retail-app/', { waitUntil: 'networkidle' }); return { c, p, log, errs };
}
async function lokalerServer() {
  const db = `/tmp/fa-retail-test-${process.pid}.sqlite`; for (const x of ['', '-wal', '-shm']) { try { fs.unlinkSync(db + x); } catch (e) {} }
  const s = spawn('python3', ['/workspace/foodallo/demo-server/abgleich_server.py'], { env: Object.assign({}, process.env, { FA_DB: db, FA_PORT: PORT }), stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1200)); return s;
}

async function lauf(br, bt, opts) {
  const b = await bt.launch(opts); const T = s => `${br}: ${s}`;
  { // 1 Erfolg: Format unverändert, Content-Type, Bestätigung getrennt gespeichert
    const { c, p, log, errs } = await neu(b, 3); await warte(p);
    const roh = await p.evaluate(k => localStorage.getItem(k), KEY), stand = JSON.parse(roh), z = await zustand(p);
    ok(T('1 genau ein POST bei Start'), log.posts.length === 1, String(log.posts.length));
    ok(T('1 Content-Type application/json'), /^application\/json/.test(log.posts[0].ct || ''), log.posts[0].ct);
    ok(T('1 Rumpf nur schema, version, ereignisse'), JSON.stringify(Object.keys(log.posts[0].body)) === JSON.stringify(['schema', 'version', 'ereignisse']) && log.posts[0].body.schema === 'foodallo.abgleich.retail' && log.posts[0].body.version === 1);
    ok(T('1 Einträge unverändert (keine neuen Felder)'), JSON.stringify(log.posts[0].body.ereignisse) === JSON.stringify(stand.ereignisse));
    ok(T('1 Abgleichspeicher ohne Bestätigungsfelder'), stand.ereignisse.every(e => !('bestaetigt' in e) && !('server' in e)) && Object.keys(stand).sort().join() === 'aktualisiert,ereignisse,schema,version');
    ok(T('1 Bestätigung getrennt im eigenen Schlüssel'), Object.keys(z.bestaetigt || {}).length === 3, JSON.stringify(z));
    const txt = await p.textContent('#e-server'); ok(T('1 Statuszeile Einstellungen'), /3 confirmed, 0 pending/.test(txt) || txt === '', txt);
    // 2 Doppelte: erneutes Laden, online, focus -> kein POST mehr
    await p.reload({ waitUntil: 'networkidle' }); await p.evaluate(() => { window.dispatchEvent(new Event('online')); window.dispatchEvent(new Event('focus')); }); await warte(p);
    ok(T('2 bestätigte Einträge werden nicht erneut gesendet'), log.posts.length === 1, String(log.posts.length));
    ok(T('2 keine Seitenfehler'), errs.length === 0, errs.join('|')); await c.close();
  }
  { // 2b Antwort „doppelt“ gilt als bestätigt
    const { c, p, log } = await neu(b, 2, x => ({ status: 200, body: { angenommen: [], doppelt: x.body.ereignisse.map(e => e.ereignis_id), abgelehnt: [], stand: 5 } })); await warte(p);
    ok(T('2b doppelt = bestätigt, kein Wiederholen'), Object.keys((await zustand(p)).bestaetigt).length === 2 && log.posts.length === 1); await c.close();
  }
  { // 3 207 teilweise: ein Eintrag abgelehnt, Grund lokal, nicht endlos wiederholt
    const { c, p, log } = await neu(b, 3, x => { const e = x.body.ereignisse.map(y => y.ereignis_id); return { status: 207, body: { angenommen: [e[0]], doppelt: [e[1]], abgelehnt: [{ ereignis_id: e[2], grund: 'haushalt_id nicht im Demo-Nummernkreis' }], stand: 2 } }; });
    await warte(p); let z = await zustand(p);
    ok(T('3 207: angenommen und doppelt bestätigt'), Object.keys(z.bestaetigt).length === 2, JSON.stringify(z));
    ok(T('3 207: abgelehnter Eintrag mit Grund lokal'), z.abgelehnt['FA-E-test-0003'] && /Demo-Nummernkreis/.test(z.abgelehnt['FA-E-test-0003'].grund), JSON.stringify(z.abgelehnt));
    await p.evaluate(() => { window.dispatchEvent(new Event('online')); window.dispatchEvent(new Event('focus')); }); await warte(p);
    ok(T('3 Abgelehnter wird nicht erneut gesendet'), log.posts.length === 1, String(log.posts.length));
    const stand = JSON.parse(await p.evaluate(k => localStorage.getItem(k), KEY)); ok(T('3 abgelehnter Eintrag bleibt im Browser-Abgleich'), stand.ereignisse.length === 3); await c.close();
  }
  { // 4 422: alle abgelehnt
    const { c, p, log } = await neu(b, 2, x => ({ status: 422, body: { angenommen: [], doppelt: [], abgelehnt: x.body.ereignisse.map(e => ({ ereignis_id: e.ereignis_id, grund: 'unbekanntes Feld' })), stand: 0 } })); await warte(p);
    await p.evaluate(() => { window.dispatchEvent(new Event('online')); }); await warte(p);
    const z = await zustand(p); ok(T('4 422: beide als abgelehnt, ein POST, keine Endlosschleife'), Object.keys(z.abgelehnt).length === 2 && log.posts.length === 1, JSON.stringify(z) + log.posts.length); await c.close();
  }
  { // 5 Netzfehler: bleibt im Browser, Rückstau, bei online erneut, dann bestätigt
    let nr = 0; const { c, p, log } = await neu(b, 2, x => (++nr === 1 ? 'abbruch' : alleOk(x))); await warte(p);
    ok(T('5 Netzfehler: nichts bestätigt, Einträge bleiben'), Object.keys((await zustand(p)).bestaetigt || {}).length === 0 && JSON.parse(await p.evaluate(k => localStorage.getItem(k), KEY)).ereignisse.length === 2);
    await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(p, 400);
    ok(T('5 Rückstau: focus direkt danach sendet nicht'), log.posts.length === 1, String(log.posts.length));
    await p.evaluate(() => window.dispatchEvent(new Event('online'))); await warte(p);
    ok(T('5 online sendet erneut, danach bestätigt'), log.posts.length === 2 && Object.keys((await zustand(p)).bestaetigt).length === 2, String(log.posts.length)); await c.close();
  }
  { // 6 Gerät offline (navigator.onLine false): kein Sendeversuch, Buchungen bleiben; wieder online -> senden
    const { c, p, log } = await neu(b, 0, alleOk);
    await c.setOffline(true); await p.evaluate(([k, v]) => { localStorage.setItem(k, v); }, [KEY, JSON.stringify(seed(2))]);
    await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(p, 500);
    ok(T('6 offline: kein POST, Eintrag lokal'), log.posts.length === 0);
    await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await warte(p);
    ok(T('6 wieder online: Wiedersendung und Bestätigung'), log.posts.length === 1 && Object.keys((await zustand(p)).bestaetigt).length === 2, String(log.posts.length)); await c.close();
  }
  { // 7 413: Stapel wird geteilt
    const { c, p, log } = await neu(b, 6, x => (x.body.ereignisse.length > 2 ? { status: 413, body: { fehler: 'zu gross' } } : alleOk(x))); await warte(p, 1500);
    const gr = log.posts.map(x => x.body.ereignisse.length);
    ok(T('7 413: Stapel geteilt, alle bestätigt'), Object.keys((await zustand(p)).bestaetigt).length === 6 && gr[0] === 6 && gr.slice(1).every(n => n <= 3), JSON.stringify(gr)); await c.close();
  }
  for (const [code, name] of [[403, 'fremde Herkunft'], [415, 'kein JSON']]) { // 8 403/415: einmal, dann keine Schleife
    const { c, p, log } = await neu(b, 2, () => ({ status: code, body: { fehler: name } })); await warte(p);
    await p.evaluate(() => { window.dispatchEvent(new Event('online')); window.dispatchEvent(new Event('focus')); }); await warte(p);
    const t = await p.textContent('#e-server');
    ok(T(`8 ${code}: ein POST, danach pausiert, Einträge bleiben offen`), log.posts.length === 1 && Object.keys((await zustand(p)).bestaetigt || {}).length === 0 && /paused/.test(t), log.posts.length + ' ' + t); await c.close();
  }
  for (const [code, hdr] of [[429, { 'retry-after': '120' }], [507, {}]]) { // 9 429/507: Rückstau, focus ignoriert, online (neue Verbindung) versucht erneut
    let nr = 0; const { c, p, log } = await neu(b, 2, x => (++nr === 1 ? { status: code, headers: hdr, body: { fehler: 'voll' } } : alleOk(x))); await warte(p);
    await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(p, 400);
    ok(T(`9 ${code}: Rückstau, focus sendet nicht`), log.posts.length === 1, String(log.posts.length));
    await p.evaluate(() => window.dispatchEvent(new Event('online'))); await warte(p);
    ok(T(`9 ${code}: später erneut gesendet und bestätigt`), log.posts.length === 2 && Object.keys((await zustand(p)).bestaetigt).length === 2); await c.close();
  }
  { // 10 Stapelgröße: 250 Einträge -> 100, 100, 50
    const { c, p, log } = await neu(b, 250, alleOk); await warte(p, 2000);
    ok(T('10 250 Einträge in Stapeln zu 100/100/50'), JSON.stringify(log.posts.map(x => x.body.ereignisse.length)) === '[100,100,50]', JSON.stringify(log.posts.map(x => x.body.ereignisse.length))); await c.close();
  }
  { // 11 Zeitgesteuert: Fehler, nach 60 s (Rückstau 30 s) automatisch erneut
    let nr = 0; const { c, p, log } = await neu(b, 2, x => (++nr === 1 ? 'abbruch' : alleOk(x)), { uhr: true }); await p.clock.runFor(1000); await p.waitForTimeout(300);
    const v = log.posts.length; await p.clock.runFor(61000); await p.waitForTimeout(500);
    ok(T('11 Zeitgeber: nach dem Fehler automatisch erneut gesendet'), v === 1 && log.posts.length === 2 && Object.keys((await zustand(p)).bestaetigt).length === 2, `${v} ${log.posts.length}`); await c.close();
  }
  { // 12 Ohne Testschalter auf lokaler Herkunft: kein Upload (nur github.io aktiv)
    const { c, p, log } = await neu(b, 2, alleOk, { ohneFlag: true }); await warte(p);
    ok(T('12 lokale Herkunft ohne Schalter: kein POST, Browser-Abgleich unverändert'), log.posts.length === 0 && JSON.parse(await p.evaluate(k => localStorage.getItem(k), KEY)).ereignisse.length === 2); await c.close();
  }
  // 13 echte Buchung (Becker) gegen den echten Servercode (lokal): angenommen, danach doppelt
  { const srv = await lokalerServer(); try {
    const c = await b.newContext({ locale: 'en-GB' }); await c.addInitScript(f => localStorage.setItem(f, '1'), TESTFLAG); const errs = [], post = [];
    await c.route(SERVER + '/**', async route => { const rq = route.request();
      const r = await fetch('http://127.0.0.1:' + PORT + enUrl(rq.url()).pathname + enUrl(rq.url()).search, { method: rq.method() === 'OPTIONS' ? 'GET' : rq.method(), headers: { Origin: 'https://foodallo.github.io', 'Content-Type': 'application/json' }, body: rq.method() === 'POST' ? rq.postData() : undefined });
      const t = await r.text(); if (rq.method() === 'POST') post.push({ status: r.status, json: JSON.parse(t) });
      route.fulfill({ status: rq.method() === 'OPTIONS' ? 204 : r.status, headers: CORS, body: rq.method() === 'OPTIONS' ? '' : t }); });
    const r = await c.newPage(); r.on('pageerror', e => errs.push(String(e))); await r.goto(base + '/beta/en/retail-app/', { waitUntil: 'networkidle' });
    { const txt = await r.evaluate(() => document.body.innerText + ' ' + document.documentElement.innerHTML);
      ok(T('13 keine Kassenauswahl: kein 2.-Kasse-Text, keine Kassen-Elemente'), !/2\. Kasse|Kasse wählen|[Cc]hoose till|[Cc]hoose register|\bTill\b|kasse-liste|k-kasse|class="kasse"/.test(txt) && !(await r.$('#kasse-liste')) && !(await r.$('#k-kasse')) && !(await r.$('.kasse')));
      ok(T('13 Schicht-Knopf ohne Ausgabestelle gesperrt'), await r.isDisabled('#schicht-start')); }
    await r.locator('#ast-liste button', { hasText: 'Discount Market' }).first().click();
    ok(T('13 Schicht-Knopf nach Ausgabestelle aktiv (feste Kasse)'), !(await r.isDisabled('#schicht-start'))); await r.click('#schicht-start');
    ok(T('13 Kopfzeile ohne Kassenangabe'), !/Kasse|\bTill\b|[Rr]egister/.test(await r.textContent('#kopf')), await r.textContent('#kopf'));
    await r.click('#s-start [data-geh="karte"]'); await r.fill('#scan-eingabe', 'FAPK1472914090000177'); await r.press('#scan-eingabe', 'Enter');
    await r.waitForSelector('#s-person:not([hidden])', { timeout: 5000 }); await r.locator('#person-liste button').first().click(); await r.waitForSelector('#s-korb:not([hidden])', { timeout: 5000 });
    const alles = r.locator('#korb-liste button', { hasText: 'all' }); for (let i = 0; i < await alles.count(); i++) await alles.nth(i).click();
    await r.click('#korb-buchen'); await warte(r, 1500);
    const stand = JSON.parse(await r.evaluate(k => localStorage.getItem(k), KEY)), z = await zustand(r), n = stand.ereignisse.length;
    ok(T('13 feste Kasse 1 in allen gebuchten Ereignissen, lokal und im Upload'), n > 0 && stand.ereignisse.every(x => x.kasse === 1) && stand.ereignisse.filter(x => x.typ === 'ausgabe').length > 0, JSON.stringify(stand.ereignisse.map(x => x.kasse)));
    ok(T('13 Beleg ohne Kassenangabe'), !/Kasse|\bTill\b|[Rr]egister/.test(await r.textContent('#beleg')), await r.textContent('#beleg'));
    ok(T('13 echter Server (lokal): Becker-Buchung angenommen'), n > 0 && post.length >= 1 && post.every(x => x.status === 200) && post.flatMap(x => x.json.angenommen).length === n && Object.keys(z.bestaetigt).length === n, JSON.stringify({ n, post: post.map(x => [x.status, x.json.angenommen.length, x.json.abgelehnt.length]), z: Object.keys(z.bestaetigt).length }));
    await r.evaluate(k => localStorage.removeItem(k), ZK); await r.reload({ waitUntil: 'networkidle' }); await warte(r, 1200);
    const letzte = post[post.length - 1]; ok(T('13 echter Server: erneutes Senden = doppelt, bestätigt'), letzte.json.doppelt.length === n && letzte.json.angenommen.length === 0 && Object.keys((await zustand(r)).bestaetigt).length === n, JSON.stringify(letzte.json).slice(0, 200));
    // Storno der Buchung über die App wäre ein weiterer Pfad; hier genügt die Ausgabe. Server liefert die Einträge zurück:
    const g = await (await fetch('http://127.0.0.1:' + PORT + '/v1/ereignisse?seit=0', { headers: { Origin: 'https://foodallo.github.io' } })).json();
    ok(T('13 echter Server: Einträge abrufbar'), g.ereignisse.length === n, String(g.ereignisse && g.ereignisse.length));
    ok(T('13 keine Seitenfehler'), errs.length === 0, errs.join('|')); if (out && br === 'chrome') await r.screenshot({ path: `${out}/retail-server-chrome-beleg.png`, fullPage: true });
    await c.close(); } finally { srv.kill(); } }
  { // 14 Seite lädt ohne Server (Verbindung verweigert): Retail bucht weiter, keine Fehler
    const { c, p, errs } = await neu(b, 1, () => 'abbruch'); await warte(p);
    ok(T('14 Server nicht erreichbar: keine Seitenfehler, Oberfläche läuft'), errs.length === 0 && await p.isVisible('#s-schicht, #s-start, main')); 
    ok(T('14 Fußzeile Version en-v4'), /Version en-v4/.test(await p.textContent('.app-version')), await p.textContent('.app-version')); await c.close();
  }
  { // 15 sichtbarer Sendestatus (v38 / en-v4): offen = Banner + Knopf, offline = Hinweis mit Anzahl, alles gesendet = verborgen
    const { c, p, errs } = await neu(b, 2, () => 'abbruch'); await warte(p);
    const t1 = await p.textContent('#netz-text'), sicht1 = await p.isVisible('#netz'), kn1 = await p.isVisible('#netz-senden');
    ok(T('15 EN unsent bookings online: banner visible with count and button'), sicht1 && /^2 transaction\(s\) not yet sent to the server\./.test(t1.trim()) && kn1 && (await p.textContent('#netz-senden')).trim() === 'Send now', t1);
    ok(T('15 EN banner is touch-sized and sticky'), await p.evaluate(() => { const k = document.getElementById('netz-senden').getBoundingClientRect(), s = getComputedStyle(document.getElementById('netz')); return k.height >= 44 && s.position === 'sticky'; }));
    await c.setOffline(true); await p.waitForTimeout(300);
    const t2 = await p.textContent('#netz-text'); ok(T('15 EN offline: offline text plus count, no button'), /^Offline/.test(t2.trim()) && /2 transaction\(s\) not yet sent to the server\./.test(t2) && !(await p.isVisible('#netz-senden')), t2);
    ok(T('15 EN no page errors'), errs.length === 0, errs.join('|')); await c.close();
    const g = await neu(b, 2, alleOk); await warte(g.p, 2000);
    ok(T('15 EN all sent: banner hidden'), !(await g.p.isVisible('#netz')) && (await g.p.textContent('#netz-text')) === '', await g.p.textContent('#netz-text')); await g.c.close();
  }
  await b.close();
}
(async () => {
  for (const [br, bt, o] of [['chrome', pw.chromium, fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {}], ['firefox', pw.firefox, {}]]) {
    try { await lauf(br, bt, o); } catch (e) { ok(br + ' Ausnahme', false, String(e).slice(0, 400)); }
  }
  pfadeOk(); console.log('FAILS', fail); process.exit(fail ? 1 : 0);
})();
