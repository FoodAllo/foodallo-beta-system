// GENERATED from retail-fremd-abgleich.test.js for the English Retail App (beta/en/retail-app/, /en/v1/). Do not edit by hand.
// Retail App liest Einlösungen anderer Geräte (GET /v1/ereignisse?seit=N): Restmenge, Storno, eigene Einträge, Zeitlimit, Lesestand.
// Scheinserver (page.route) und echter Servercode lokal (python3 abgleich_server.py, Port 8797, eigene Datenbank, zwei Geräte = zwei Browserkontexte).
// Es wird NIE an den Demo-Server im Netz gesendet oder von dort gelesen (jeder Aufruf dorthin wird abgefangen); keine Meier-Karte.
// Aufruf: node tests/retail-fremd-abgleich.test.js <basis-url> [ausgabeordner]
const pw = require('playwright'); require('./_reichbestand.js'); const fs = require('fs'); const { spawn } = require('child_process');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || null; if (out) fs.mkdirSync(out, { recursive: true });
if (!/^https?:/.test(base)) { console.error('Basis-URL fehlt'); process.exit(2); }
const SERVER = 'https://demo.foodallo.com'; const KEY = 'foodallo.abgleich.retail.v1.en', FK = 'foodallo.abgleich.retail.fremd.v1.en', ZK = 'foodallo.abgleich.retail.server.v1.en', FLAG = 'foodallo.abgleich.server.test.en';
const BECKER = 'FAPK1472914090000177';
const PORT = String(20000 + (process.pid % 20000)); // freier Port je Lauf
// English variant: the app must talk to /en/v1/ only. Every intercepted sync request is recorded; /en/v1/ is mapped to the
// local mock or server code (/v1/), anything else is marked as wrong (/falsch/…) and fails the final check.
const PFADE = []; function enUrl(s) { const u = new URL(s); if (/\/v1(\/|$)/.test(u.pathname)) { PFADE.push(u.pathname); if (u.pathname.startsWith('/en/v1/')) u.pathname = u.pathname.slice(3); else u.pathname = '/falsch' + u.pathname; } return u; }
function pfadeOk() { ok('EN: all sync requests go to /en/v1/ only (' + PFADE.length + ')', PFADE.length > 0 && PFADE.every(x => x.startsWith('/en/v1/')), JSON.stringify(PFADE.filter(x => !x.startsWith('/en/v1/')).slice(0, 5))); }
let fail = 0; function ok(n, p, i) { console.log(p ? 'OK  ' : 'FAIL', n, p ? '' : (i || '')); if (!p) fail++; return p; }
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST', 'content-type': 'application/json' };
const nl = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
function montag() { const t = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date()); const d = new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10))); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10).replace(/-/g, ''); }
const MO = montag();
let zaehler = 0;
function ausgabe(art, menge, einheit, extra) { // Ausgabe eines anderen Geräts auf den Becker-Gutschein der laufenden Woche (kein Meier)
  const n = ++zaehler; return Object.assign({ ereignis_id: 'FA-E-fremd-' + String(n).padStart(4, '0'), typ: 'ausgabe', zeit: new Date().toISOString(), ausgabestelle_id: 'FA-R-14729140-0002', kasse: 2, quelle: 'retail',
    buchung_id: 'FA-X-fremd-' + n, gutschein_id: 'FA-V-' + MO + '-900001', rezept_id: null, papierkarte_id: 'FA-PK-14729140-900001', haushalt_id: 'FA-HH-14729140-900001', periode_id: 'FA-PER-' + MO,
    weg: 'lebensmittelkarte', positionen: [{ artikel_id: art, menge, einheit }], demo: true }, extra || {});
}
const storno = (a) => Object.assign({}, a, { ereignis_id: a.ereignis_id + '-s', typ: 'storno', storno_von: a.buchung_id, buchung_id: a.buchung_id + '-s' });
function ganzBecker() { return [ausgabe('wheat_flour', 6, 'kg'), ausgabe('rice', 3.6, 'kg'), ausgabe('oil', 1.05, 'L'), ausgabe('toilet_paper', 3, 'rolle')]; }
// Scheinserver mit Lesestand: GET /v1/ereignisse?seit=N, /v1/status, POST (Anhängen mit Dedup)
async function server(c, o) {
  o = o || {}; const s = { events: (o.events || []).slice(), gets: [], posts: [], options: 0, getVerzug: 0, getAus: false, postAus: false, replay: false };
  await c.route(SERVER + '/**', async route => {
    const rq = route.request(), u = enUrl(rq.url());
    try {
      if (o.statisch && !u.pathname.startsWith('/v1/')) { const r = await fetch(o.statisch + u.pathname); return await route.fulfill({ status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'text/plain' }, body: Buffer.from(await r.arrayBuffer()) }); }
      if (rq.method() === 'OPTIONS') { s.options++; return await route.fulfill({ status: 204, headers: CORS }); }
      if (rq.method() === 'POST') {
        if (s.postAus) return await route.abort('connectionrefused');
        const b = JSON.parse(rq.postData()); s.posts.push(b); const an = [], dp = [];
        b.ereignisse.forEach(e => { if (s.events.some(x => x.ereignis_id === e.ereignis_id)) dp.push(e.ereignis_id); else { s.events.push(e); an.push(e.ereignis_id); } });
        return await route.fulfill({ status: 200, headers: CORS, body: JSON.stringify({ angenommen: an, doppelt: dp, abgelehnt: [], stand: s.events.length }) });
      }
      if (u.pathname === '/v1/status') return await route.fulfill({ status: 200, headers: CORS, body: JSON.stringify({ schema: 'foodallo.abgleich.retail', version: 1, anzahl: s.events.length, stand: s.events.length }) });
      const seit = Number(u.searchParams.get('seit') || 0); s.gets.push(seit);
      if (s.getAus) return await route.abort('connectionrefused');
      if (s.getVerzug) await new Promise(r => setTimeout(r, s.getVerzug));
      const liste = s.replay ? s.events : s.events.slice(seit);
      await route.fulfill({ status: 200, headers: CORS, body: JSON.stringify({ schema: 'foodallo.abgleich.retail', version: 1, aktualisiert: new Date().toISOString(), stand: Math.max(seit, s.events.length), weitere: false, ereignisse: liste }) });
    } catch (e) { /* Seite hat abgebrochen (Zeitlimit) */ }
  });
  return s;
}
async function geraet(b, srvObj, o) { // ein Gerät = ein Browserkontext mit Testschalter; Schicht bei Netto
  o = o || {}; const c = await b.newContext({ locale: 'en-GB' }); await c.addInitScript(f => localStorage.setItem(f, '1'), FLAG);
  const sv = srvObj || await server(c); if (srvObj) await srvObj.__bind(c); const errs = [];
  const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e))); await p.goto(base + '/beta/en/retail-app/', { waitUntil: 'networkidle' });
  if (!o.keineSchicht) { await p.locator('#ast-liste button', { hasText: 'Discount Market' }).first().click(); await p.click('#schicht-start'); }
  return { c, p, sv, errs };
}
async function scan(p, code) { await p.click('#s-start [data-geh="karte"]'); await p.fill('#scan-eingabe', code || BECKER); const t0 = Date.now(); await p.press('#scan-eingabe', 'Enter');
  await p.waitForFunction(() => { const v = id => { const e = document.getElementById(id); return e && !e.hidden; }; return v('s-person') || /redeemed|valid|not/.test((document.getElementById('scan-meldung') || {}).textContent || ''); }, null, { timeout: 8000 });
  return Date.now() - t0; }
async function zumKorb(p) { await p.waitForSelector('#s-person:not([hidden])', { timeout: 6000 }).catch(async e => { throw new Error('Person-Bildschirm fehlt, Scan-Meldung: ' + (await p.textContent('#scan-meldung')) + ' | ' + e.message.slice(0, 80)); }); await p.locator('#person-liste button').first().click(); await p.waitForSelector('#s-korb:not([hidden])', { timeout: 5000 }); }
const DE_NAME = { 'Wheat flour': 'Weizenmehl', 'Rice': 'Reis', 'Cooking oil': 'Speiseöl', 'Toilet paper': 'Toilettenpapier', 'Drinking water': 'Trinkwasser' };   // keys as in the German test
async function frei(p) { const m = {}; const li = p.locator('#korb-liste li'); for (let i = 0; i < await li.count(); i++) { const t = nl(await li.nth(i).textContent()); const x = /^(Wheat flour|Rice|Cooking oil|Toilet paper|Drinking water)\s*available: ([\d.,]+)/.exec(t); if (x) m[DE_NAME[x[1]]] = x[2].replace(/,/g, '').replace('.', ','); } return m; }
async function scanText(p) { return nl(await p.textContent('#scan-meldung')); }
const eigene = p => p.evaluate(k => (JSON.parse(localStorage.getItem(k) || '{"ereignisse":[]}')).ereignisse, KEY);
const fremdCache = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), FK);
const warte = (p, ms) => p.waitForTimeout(ms || 800);
async function bindbar(c0, s) { s.__bind = async c => { await c.route(SERVER + '/**', async route => route.fallback()); }; }

async function lauf(br, bt, opts) {
  const b = await bt.launch(opts); const T = s => `${br}: ${s}`;
  // Hilfsfunktion: Gerät mit eigenem Scheinserver
  async function mit(events, fn, o) { const c = await b.newContext({ locale: 'en-GB' }); await c.addInitScript(f => localStorage.setItem(f, '1'), FLAG); const sv = await server(c, { events }); if (o && o.vor) o.vor(sv); const errs = [];
    const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e))); await p.goto(base + '/beta/en/retail-app/', { waitUntil: (o && o.laden) || 'networkidle' });
    await p.locator('#ast-liste button', { hasText: (o && o.ast) || 'Discount Market' }).first().click(); await p.click('#schicht-start');
    try { await fn(p, sv, errs, c); } finally { await c.close(); } }

  await mit([], async (p, sv, errs) => { // 0 Grundzustand: nichts Fremdes, volle Mengen, Lesestand gespeichert
    await warte(p); await scan(p); await zumKorb(p); const f = await frei(p);
    ok(T('0 ohne fremde Einlösung: Becker voll frei (Weizenmehl 6, Reis 3,6)'), f.Weizenmehl === '6' || /^6/.test(f.Weizenmehl), JSON.stringify(f)); });

  await mit([ausgabe('wheat_flour', 4, 'kg')], async (p, sv, errs) => { // 1 anderes Gerät hat teilweise eingelöst
    await warte(p); await scan(p); await zumKorb(p); const f = await frei(p);
    ok(T('1 Restmenge nach Teil-Einlösung auf anderem Gerät: Weizenmehl frei 2 (von 6), Reis voll'), /^2/.test(f.Weizenmehl) && /^3,6/.test(f.Reis), JSON.stringify(f));
    ok(T('1 Lesestand und fremder Eintrag im getrennten Cache'), (await fremdCache(p)).seit === 1 && (await fremdCache(p)).ereignisse.length === 1);
    ok(T('1 fremder Eintrag nicht im eigenen Abgleichspeicher'), (await eigene(p)).every(e => !/fremd/.test(e.ereignis_id)));
    const a = p.locator('#korb-liste button.alles'); for (let i = 0; i < await a.count(); i++) await a.nth(i).click(); await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 });
    const eig = await eigene(p), ww = eig.find(e => e.positionen[0].artikel_id === 'wheat_flour');
    ok(T('1 gebucht wird nur der Rest (2 kg Weizenmehl)'), ww && ww.positionen[0].menge === 2, JSON.stringify(ww && ww.positionen));
    await warte(p, 1500);
    ok(T('1 gesendet werden nur eigene Einträge (keine fremden zurück an den Server)'), sv.posts.length >= 1 && sv.posts.every(x => x.ereignisse.every(e => !/fremd/.test(e.ereignis_id))), JSON.stringify(sv.posts.map(x => x.ereignisse.map(e => e.ereignis_id))));
    ok(T('1 keine Seitenfehler'), errs.length === 0, errs.join('|')); });

  await mit([ausgabe('wheat_flour', 3, 'kg')], async (p, sv) => { // 4 eigene Einträge kommen vom Server zurück: nicht doppelt zählen
    await warte(p); await scan(p); await zumKorb(p);
    const li = p.locator('#korb-liste li', { hasText: 'Wheat flour' }); await li.locator('input').fill('1'); await li.locator('input').dispatchEvent('change');
    await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await warte(p, 1500);
    ok(T('4 eigener Eintrag liegt jetzt auch auf dem Server'), sv.events.some(e => !/fremd/.test(e.ereignis_id)));
    await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(p, 1200);
    const fc = await fremdCache(p);
    ok(T('4 eigene Einträge vom Server werden ignoriert (Cache nur 1 fremder), Lesestand = Serverstand'), fc.ereignisse.length === 1 && fc.seit === sv.events.length, JSON.stringify({ n: fc.ereignisse.length, seit: fc.seit, srv: sv.events.length }));
    ok(T('4 Lesestand rückt vor (letzter Abruf mit seit=1 oder höher)'), sv.gets.length >= 2 && sv.gets[sv.gets.length - 1] >= 1, JSON.stringify(sv.gets));
    await p.click('#beleg-start'); await scan(p); await zumKorb(p); const f = await frei(p);
    ok(T('4 kein Doppelzählen: 6 − 3 (fremd) − 1 (eigen) = Weizenmehl frei 2'), /^2/.test(f.Weizenmehl), JSON.stringify(f)); });

  await mit(ganzBecker(), async (p) => { // 2 vollständig anderswo eingelöst
    await warte(p); await scan(p); const t = await scanText(p);
    ok(T('2 anderswo vollständig eingelöst: „bereits vollständig eingelöst“, keine Ausgabe'), /already fully redeemed/.test(t) && !(await p.isVisible('#s-person')), t); });

  { const a = ausgabe('wheat_flour', 4, 'kg'); await mit([a, storno(a)], async (p) => { // 3 Storno auf anderem Gerät
    await warte(p); await scan(p); await zumKorb(p); const f = await frei(p);
    ok(T('3 Storno eines anderen Geräts zählt: Weizenmehl wieder 6 frei'), /^6/.test(f.Weizenmehl), JSON.stringify(f)); }); }

  { const a = ausgabe('wheat_flour', 4, 'kg'); await mit([a], async (p, sv) => { // 3b Storno kommt später, Abruf bringt ihn
    await warte(p); await scan(p); await zumKorb(p); let f = await frei(p); ok(T('3b vor dem Storno: Weizenmehl frei 2'), /^2/.test(f.Weizenmehl), JSON.stringify(f));
    sv.events.push(storno(a)); await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(p, 1200); await p.click('[data-geh="start"], #kopf-logo, .kopf-logo').catch(() => {});
    await p.evaluate(() => history.back()).catch(() => {}); await warte(p, 300);
    await p.reload({ waitUntil: 'networkidle' }); await warte(p, 800);
    ok(T('3b Lesestand nach Storno-Abruf rückt vor und bleibt nach Neuladen im Cache'), (await fremdCache(p)).seit === 2 && (await fremdCache(p)).ereignisse.length === 2); }); }

  await mit([ausgabe('wheat_flour', 4, 'kg', { gutschein_id: 'FA-V-20261123-900001', periode_id: 'FA-PER-20261123' })], async (p) => { // 8 Vorwoche zählt nicht
    await warte(p); await scan(p); await zumKorb(p); const f = await frei(p);
    ok(T('8 Eintrag aus anderer Woche mindert den heutigen Gutschein nicht'), /^6/.test(f.Weizenmehl), JSON.stringify(f)); });

  { const e = ausgabe('wheat_flour', 4, 'kg'); await mit([e, e], async (p, sv) => { // 7 Dedup: zweimal dieselbe ereignis_id + Wiederholung der Liste
    sv.replay = true; await warte(p); await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(p, 1000); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await warte(p, 1000);
    await scan(p); await zumKorb(p); const f = await frei(p);
    ok(T('7 Dedup nach ereignis_id: viermal geliefert, einmal gezählt (Weizenmehl frei 2)'), /^2/.test(f.Weizenmehl) && (await fremdCache(p)).ereignisse.length === 1, JSON.stringify(f)); }); }

  await mit([ausgabe('wheat_flour', 4, 'kg')], async (p, sv) => { // 5 Server langsam (Abruf beim Start hängt): Einlösung läuft nach höchstens ca. 2 s weiter, Hinweis „Stand“
    await p.waitForSelector('#s-start:not([hidden])', { timeout: 5000 });
    const dauer = await scan(p); await zumKorb(p); const f = await frei(p);
    ok(T(`5 Server langsam: Karte nach ${dauer} ms erkannt (Wartezeit höchstens ca. 1,8 s)`), dauer >= 1500 && dauer < 4500, String(dauer));
    ok(T('5 Einlösung mit letztem Stand möglich (Ware wählbar)'), Object.keys(f).length >= 3, JSON.stringify(f));
    const a = p.locator('#korb-liste button.alles'); for (let i = 0; i < await a.count(); i++) await a.nth(i).click(); await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 12000 });
    ok(T('5 Buchung trotz langsamem Server erfolgt'), (await eigene(p)).length >= 3);
    const hinweis = await p.evaluate(() => { const e = document.getElementById('fremd-stand'); return e && !e.hidden ? e.textContent : ''; });
    ok(T('5 Hinweis „Stand“ sichtbar'), /Status|Synchronising/.test(hinweis), hinweis); }, { vor: sv => { sv.getVerzug = 6500; }, laden: 'domcontentloaded' });

  await mit([ausgabe('wheat_flour', 4, 'kg')], async (p, sv) => { // 6 Server nicht erreichbar, erst nach erstem Stand: letzter bekannter Stand + Hinweis „Stand von hh:mm“
    await warte(p, 1200); sv.getAus = true; sv.postAus = true; await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(p, 600);
    const dauer = await scan(p); await zumKorb(p); const f = await frei(p);
    ok(T(`6 Server weg: Karte erkannt in ${dauer} ms, letzter Stand gilt (Weizenmehl frei 2)`), dauer < 4000 && /^2/.test(f.Weizenmehl), dauer + ' ' + JSON.stringify(f));
    const h = await p.evaluate(() => { const e = document.getElementById('fremd-stand'); return e && !e.hidden ? e.textContent : ''; });
    ok(T('6 Hinweis „Stand von hh:mm“'), /Status as of \d\d:\d\d/.test(h), h);
    const a = p.locator('#korb-liste button.alles'); for (let i = 0; i < await a.count(); i++) await a.nth(i).click(); await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 });
    const z = await p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), ZK);
    ok(T('6 Buchung ohne Server: lokal gespeichert, später zu senden (nicht bestätigt)'), (await eigene(p)).length >= 3 && Object.keys(z.bestaetigt || {}).length === 0); });

  await mit([], async (p, sv) => { // 9 Überschneidung ohne Verbindung (Konflikt): eigene Einlösung offline, später Fremdes dazu
    await warte(p, 800); sv.getAus = true; sv.postAus = true; await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(p, 400);
    await scan(p); await zumKorb(p); const a = p.locator('#korb-liste button.alles'); for (let i = 0; i < await a.count(); i++) await a.nth(i).click(); await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 });
    sv.events.push(ausgabe('wheat_flour', 4, 'kg')); sv.getAus = false; sv.postAus = false; await p.evaluate(() => window.dispatchEvent(new Event('online'))); await warte(p, 2000);
    const fc = await fremdCache(p); await p.click('#beleg-start'); await scan(p); const t = await scanText(p);
    await p.evaluate(() => { const b = document.querySelector('[data-geh="einstellungen"], #kopf-menue'); if (b) b.click(); }); await warte(p, 300);
    const st = await p.evaluate(() => (document.getElementById('e-server') || {}).textContent || '');
    ok(T('9 Konflikt: fremder Eintrag gelesen, Karte gilt als vollständig eingelöst, keine weitere Ausgabe'), fc.ereignisse.length === 1 && /already fully redeemed/.test(t), t + JSON.stringify(fc.ereignisse.length));
    ok(T('9 Konflikt in Statuszeile markiert („überzogen“)'), /over-redeemed/.test(st), st);
    ok(T('9 eigene Einträge trotzdem gesendet und bestätigt'), sv.events.filter(e => !/fremd/.test(e.ereignis_id)).length >= 3); });

  await mit([], async (p, sv) => { // 10 zwischen Karte und Buchen kommt Fremdes dazu: Mengen werden gekürzt, nicht still weniger gebucht
    await warte(p, 800); await scan(p); await zumKorb(p); const a = p.locator('#korb-liste button.alles'); for (let i = 0; i < await a.count(); i++) await a.nth(i).click();
    sv.events.push(ausgabe('wheat_flour', 4, 'kg')); await p.waitForTimeout(5300); await p.click('#korb-buchen'); await warte(p, 1500);
    const sichtbar = await p.isVisible('#beleg-start'); const t = nl(await p.textContent('#korb-meldung')); const f = await frei(p);
    ok(T('10 vor dem Buchen neu geprüft: nicht gebucht, Hinweis, Weizenmehl frei 2'), !sichtbar && /another device/.test(t) && /^2/.test(f.Weizenmehl), JSON.stringify({ sichtbar, t, f }));
    await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 });
    const ww = (await eigene(p)).find(e => e.positionen[0].artikel_id === 'wheat_flour'); ok(T('10 danach genau 2 kg gebucht'), ww && ww.positionen[0].menge === 2, JSON.stringify(ww && ww.positionen)); });

  { // 12 Server-Datenbank zurückgesetzt (Stand kleiner als der gespeicherte Lesestand): Cache verwerfen, neu lesen
    const c = await b.newContext({ locale: 'en-GB' }); await c.addInitScript(f => localStorage.setItem(f, '1'), FLAG);
    await c.addInitScript(([k, v]) => { if (!sessionStorage.getItem('s12')) { sessionStorage.setItem('s12', '1'); localStorage.setItem(k, v); } }, [FK, JSON.stringify({ schema: 'foodallo.abgleich.retail.fremd', version: 1, typen: 2, seit: 5, aktualisiert: new Date().toISOString(), ereignisse: [Object.assign(ausgabe('wheat_flour', 4, 'kg'), { quelle: 'retail' })] })]);
    const sv = await server(c, { events: [] }); const p = await c.newPage(); await p.goto(base + '/beta/en/retail-app/', { waitUntil: 'networkidle' }); await warte(p, 1200);
    await p.locator('#ast-liste button', { hasText: 'Discount Market' }).first().click(); await p.click('#schicht-start');
    await scan(p); await zumKorb(p); const f = await frei(p); const fc = await fremdCache(p);
    ok(T('12 Server zurückgesetzt: alter Lesestand verworfen, Weizenmehl wieder 6 frei, Lesestand 0'), /^6/.test(f.Weizenmehl) && fc.seit === 0 && fc.ereignisse.length === 0, JSON.stringify({ f, seit: fc.seit, n: fc.ereignisse.length })); await c.close(); }

  // 11 Zwei Geräte gegen den echten Servercode (lokal): Gerät A löst teilweise ein, Gerät B sieht den Rest, B löst alles ein, A: „bereits vollständig eingelöst“
  { const db = `/tmp/fa-fremd-test-${process.pid}.sqlite`; for (const x of ['', '-wal', '-shm']) { try { fs.unlinkSync(db + x); } catch (e) {} }
    const srv = spawn('python3', ['/workspace/foodallo/demo-server/abgleich_server.py'], { env: Object.assign({}, process.env, { FA_DB: db, FA_PORT: PORT }), stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
    const proxy = async c => c.route(SERVER + '/**', async route => { const rq = route.request(), u = enUrl(rq.url());
      const r = await fetch('http://127.0.0.1:' + PORT + u.pathname + u.search, { method: rq.method() === 'OPTIONS' ? 'GET' : rq.method(), headers: { Origin: 'https://foodallo.github.io', 'Content-Type': 'application/json' }, body: rq.method() === 'POST' ? rq.postData() : undefined });
      const t = await r.text(); route.fulfill({ status: rq.method() === 'OPTIONS' ? 204 : r.status, headers: CORS, body: rq.method() === 'OPTIONS' ? '' : t }); });
    try {
      const dev = async () => { const c = await b.newContext({ locale: 'en-GB' }); await c.addInitScript(f => localStorage.setItem(f, '1'), FLAG); await proxy(c); const errs = []; const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e)));
        await p.goto(base + '/beta/en/retail-app/', { waitUntil: 'networkidle' }); await p.locator('#ast-liste button', { hasText: 'Discount Market' }).first().click(); await p.click('#schicht-start'); return { c, p, errs }; };
      const A = await dev(), B = await dev();
      await scan(A.p); await zumKorb(A.p);
      const li = A.p.locator('#korb-liste li', { hasText: 'Wheat flour' }); await li.locator('input').fill('2'); await li.locator('input').dispatchEvent('change');
      await A.p.click('#korb-buchen'); await A.p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await warte(A.p, 1500);
      const srvA = await (await fetch('http://127.0.0.1:' + PORT + '/v1/ereignisse?seit=0', { headers: { Origin: 'https://foodallo.github.io' } })).json();
      ok(T('11 echter Server: Gerät A hat 2 kg Weizenmehl angenommen abgelegt'), srvA.ereignisse.length === 1 && srvA.ereignisse[0].positionen[0].menge === 2, JSON.stringify(srvA.ereignisse.length));
      await scan(B.p); await zumKorb(B.p); const fB = await frei(B.p);
      ok(T('11 echter Server: Gerät B sieht Rest (Weizenmehl frei 4, Reis 3,6)'), /^4/.test(fB.Weizenmehl) && /^3,6/.test(fB.Reis), JSON.stringify(fB));
      const a = B.p.locator('#korb-liste button.alles'); for (let i = 0; i < await a.count(); i++) await a.nth(i).click(); await B.p.click('#korb-buchen'); await B.p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await warte(B.p, 1500);
      await A.p.click('#beleg-start'); await scan(A.p); const tA = await scanText(A.p);
      ok(T('11 echter Server: Gerät A: „bereits vollständig eingelöst“ nach Einlösung auf B'), /already fully redeemed/.test(tA), tA);
      const fcA = await fremdCache(A.p); const eigA = await eigene(A.p);
      ok(T('11 echter Server: A hat nur B-Einträge als fremd, keine eigenen doppelt'), fcA.ereignisse.length >= 4 && fcA.ereignisse.every(e => !eigA.some(x => x.ereignis_id === e.ereignis_id)), JSON.stringify({ n: fcA.ereignisse.length, eig: eigA.length }));
      const gesamt = await (await fetch('http://127.0.0.1:' + PORT + '/v1/ereignisse?seit=0', { headers: { Origin: 'https://foodallo.github.io' } })).json();
      const summe = gesamt.ereignisse.filter(e => e.positionen[0].artikel_id === 'wheat_flour').reduce((s, e) => s + e.positionen[0].menge, 0);
      ok(T('11 echter Server: Weizenmehl insgesamt genau 6 kg (keine Überschreitung)'), summe === 6, String(summe));
      ok(T('11 keine Seitenfehler'), A.errs.length === 0 && B.errs.length === 0, A.errs.concat(B.errs).join('|'));
      if (out && br === 'chrome') await A.p.screenshot({ path: `${out}/fremd-chrome-A-vollstaendig.png`, fullPage: true });
      await A.c.close(); await B.c.close();
    } finally { srv.kill(); } }

  // ---------- Trinkwasser-Zusatzkarten wie Lebensmittelkarten (Meier 000068-75 / 56 L, Schulze 000066-81 / 28 L) ----------
  const MEIER = { name: 'Meier', code: 'FAPK1472914000006875', hh: 'FA-HH-14729140-000123', pk: 'FA-PK-14729140-000068', gs: '000227', menge: 56, ast: 'Value Supermarket' };
  const SCHULZE = { name: 'Schulze', code: 'FAPK1472914000006681', hh: 'FA-HH-14729140-000124', pk: 'FA-PK-14729140-000066', gs: '000228', menge: 28, ast: 'Budget Foods' };
  const wasser = (k, menge, extra) => ausgabe('water', menge, 'L', Object.assign({ gutschein_id: 'FA-V-' + MO + '-' + k.gs, haushalt_id: k.hh, papierkarte_id: k.pk }, extra || {}));
  const liter = t => Number(String(t || '').replace(',', '.').replace(/[^\d.]/g, ''));
  for (const K of [MEIER, SCHULZE]) {
    await mit([], async (p, sv) => { // W1 Zusatzkarte Trinkwasser: ohne Sonderhinweis, Upload sofort, Format wie Lebensmittelkarte
      await warte(p); await scan(p, K.code); const info = nl(await p.textContent('#person-info')); await zumKorb(p); const f = await frei(p);
      ok(T(`W1 ${K.name}: Trinkwasser ${K.menge} Liter frei, kein Hinweis „Demonstrationskarte / nur auf diesem Gerät“`), liter(f.Trinkwasser) === K.menge && !/[Dd]emonstration card|on this device only|only saved on this device/.test(info), JSON.stringify({ f, info }));
      const li = p.locator('#korb-liste li', { hasText: 'Drinking water' }); await li.locator('input').fill('20'); await li.locator('input').dispatchEvent('change');
      const t0 = Date.now(); await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 });
      const beleg = nl(await p.textContent('#beleg'));
      ok(T(`W1 ${K.name}: Beleg ohne „nur auf diesem Gerät“`), !/on this device only|only saved on this device|[Dd]emonstration card/.test(beleg), beleg.slice(-200));
      for (let i = 0; i < 40 && !sv.posts.length; i++) await p.waitForTimeout(100); const dauer = Date.now() - t0;
      ok(T(`W1 ${K.name}: Upload sofort nach der Buchung (${dauer} ms, Ziel unter 2000 ms)`), sv.posts.length >= 1 && dauer < 2000, String(dauer));
      const e = sv.events.find(x => x.positionen[0].artikel_id === 'water');
      ok(T(`W1 ${K.name}: Eintrag im Abgleichformat (water 20 L, Gutschein -${K.gs}, Karte ${K.pk}, demo false, Woche ${MO})`), e && e.typ === 'ausgabe' && e.positionen[0].menge === 20 && e.positionen[0].einheit === 'L' && e.gutschein_id === 'FA-V-' + MO + '-' + K.gs
        && e.haushalt_id === K.hh && e.papierkarte_id === K.pk && e.periode_id === 'FA-PER-' + MO && e.weg === 'lebensmittelkarte' && e.demo === false && !('alias_von' in e) && e.quelle === 'retail', JSON.stringify(e));
      ok(T(`W1 ${K.name}: keine neuen Felder`), e && Object.keys(e).every(k => ['ereignis_id', 'typ', 'zeit', 'ausgabestelle_id', 'kasse', 'quelle', 'buchung_id', 'gutschein_id', 'rezept_id', 'papierkarte_id', 'haushalt_id', 'periode_id', 'weg', 'positionen', 'demo'].includes(k)), JSON.stringify(Object.keys(e || {})));
      await p.click('#beleg-start'); await scan(p, K.code); await zumKorb(p); const f2 = await frei(p);
      ok(T(`W1 ${K.name}: danach Rest ${K.menge - 20} Liter`), liter(f2.Trinkwasser) === K.menge - 20, JSON.stringify(f2)); }, { ast: K.ast });

    await mit([wasser(K, 8, {})], async (p) => { // W2 anderes Gerät hat teilweise eingelöst
      await warte(p); await scan(p, K.code); await zumKorb(p); const f = await frei(p);
      ok(T(`W2 ${K.name}: nach 8 Liter auf anderem Gerät ${K.menge - 8} Liter frei`), liter(f.Trinkwasser) === K.menge - 8, JSON.stringify(f)); }, { ast: K.ast });

    { const a = wasser(K, 8, {}); await mit([a, storno(a)], async (p) => { // W3 Storno
      await warte(p); await scan(p, K.code); await zumKorb(p); const f = await frei(p);
      ok(T(`W3 ${K.name}: Storno anderswo: wieder ${K.menge} Liter`), liter(f.Trinkwasser) === K.menge, JSON.stringify(f)); }, { ast: K.ast }); }

    await mit([wasser(K, K.menge, {})], async (p) => { // W4 anderswo ganz eingelöst
      await warte(p); await scan(p, K.code); const t = await scanText(p);
      ok(T(`W4 ${K.name}: anderswo ganz eingelöst: „bereits vollständig eingelöst“`), /already fully redeemed/.test(t) && !(await p.isVisible('#s-person')), t); }, { ast: K.ast });
  }
  await mit([wasser(MEIER, 56, {})], async (p) => { // W5 Meier Wasser voll eingelöst: die Lebensmittelkarte Meier bleibt unberührt (eigener Gutschein)
    await warte(p); await scan(p, 'FAPK1472914000012307'); await zumKorb(p); const f = await frei(p);
    ok(T('W5 Meier: Wasser ganz weg, Lebensmittelkarte unberührt (Weizenmehl 8 kg frei)'), liter(f.Weizenmehl) === 8 && !('Trinkwasser' in f), JSON.stringify(f)); }, { ast: 'Discount Market' });

  { // W6 Retail auf dem Demo-Server selbst (gleicher Ursprung): ohne Testschalter aktiv, relative Adressen, kein CORS
    const c = await b.newContext({ locale: 'en-GB', serviceWorkers: 'block' }); const sv = await server(c, { events: [wasser(MEIER, 40, {})], statisch: base }); const errs = [];
    const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e))); await p.goto(SERVER + '/beta/en/retail-app/', { waitUntil: 'networkidle' });
    await p.locator('#ast-liste button', { hasText: 'Value Supermarket' }).first().click(); await p.click('#schicht-start');
    await scan(p, MEIER.code); await zumKorb(p); const f = await frei(p);
    ok(T('W6 gleicher Ursprung (Demo-Server): fremde Einlösung gelesen (Trinkwasser 16 Liter frei), ohne Testschalter'), liter(f.Trinkwasser) === 16 && sv.gets.length >= 1, JSON.stringify({ f, gets: sv.gets }));
    const li = p.locator('#korb-liste li', { hasText: 'Drinking water' }); await li.locator('input').fill('6'); await li.locator('input').dispatchEvent('change'); await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await warte(p, 1200);
    ok(T('W6 gleicher Ursprung: Upload ohne CORS-Vorabfrage (keine OPTIONS), Eintrag auf dem Server'), sv.posts.length >= 1 && sv.options === 0 && sv.events.some(e => e.positionen[0].menge === 6), JSON.stringify({ posts: sv.posts.length, options: sv.options }));
    ok(T('W6 keine Seitenfehler'), errs.length === 0, errs.join('|')); await c.close(); }

  // W7 zwei Geräte gegen den echten Servercode (lokal): Trinkwasser Meier und Schulze wie Lebensmittel
  { const db = `/tmp/fa-wasser-test-${process.pid}.sqlite`; for (const x of ['', '-wal', '-shm']) { try { fs.unlinkSync(db + x); } catch (e) {} }
    const srv = spawn('python3', ['/workspace/foodallo/demo-server/abgleich_server.py'], { env: Object.assign({}, process.env, { FA_DB: db, FA_PORT: PORT }), stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1200));
    const proxy = async c => c.route(SERVER + '/**', async route => { const rq = route.request(), u = enUrl(rq.url());
      const r = await fetch('http://127.0.0.1:' + PORT + u.pathname + u.search, { method: rq.method() === 'OPTIONS' ? 'GET' : rq.method(), headers: { Origin: 'https://foodallo.github.io', 'Content-Type': 'application/json' }, body: rq.method() === 'POST' ? rq.postData() : undefined });
      const t = await r.text(); route.fulfill({ status: rq.method() === 'OPTIONS' ? 204 : r.status, headers: CORS, body: rq.method() === 'OPTIONS' ? '' : t }); });
    try {
      for (const K of [MEIER, SCHULZE]) {
        const dev = async () => { const c = await b.newContext({ locale: 'en-GB' }); await c.addInitScript(f => localStorage.setItem(f, '1'), FLAG); await proxy(c); const errs = []; const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e)));
          await p.goto(base + '/beta/en/retail-app/', { waitUntil: 'networkidle' }); await p.locator('#ast-liste button', { hasText: K.ast }).first().click(); await p.click('#schicht-start'); return { c, p, errs }; };
        const A = await dev(), B = await dev(); const teil = Math.round(K.menge / 4);
        await scan(A.p, K.code); await zumKorb(A.p); const li = A.p.locator('#korb-liste li', { hasText: 'Drinking water' }); await li.locator('input').fill(String(teil)); await li.locator('input').dispatchEvent('change');
        await A.p.click('#korb-buchen'); await A.p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await warte(A.p, 1500);
        const g1 = await (await fetch('http://127.0.0.1:' + PORT + '/v1/ereignisse?seit=0', { headers: { Origin: 'https://foodallo.github.io' } })).json();
        const mine = g1.ereignisse.filter(e => e.gutschein_id === 'FA-V-' + MO + '-' + K.gs);
        ok(T(`W7 echter Server ${K.name}: Servercode nimmt Trinkwasser-Eintrag an (${teil} L, Gutschein -${K.gs})`), mine.length === 1 && mine[0].positionen[0].menge === teil && mine[0].demo === false, JSON.stringify(mine));
        await scan(B.p, K.code); await zumKorb(B.p); const fB = await frei(B.p);
        ok(T(`W7 echter Server ${K.name}: Gerät B sieht Rest ${K.menge - teil} Liter`), liter(fB.Trinkwasser) === K.menge - teil, JSON.stringify(fB));
        const a = B.p.locator('#korb-liste button.alles'); for (let i = 0; i < await a.count(); i++) await a.nth(i).click(); await B.p.click('#korb-buchen'); await B.p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await warte(B.p, 1500);
        await A.p.click('#beleg-start'); await scan(A.p, K.code); const tA = await scanText(A.p);
        ok(T(`W7 echter Server ${K.name}: Gerät A: „bereits vollständig eingelöst“`), /already fully redeemed/.test(tA), tA);
        const g2 = await (await fetch('http://127.0.0.1:' + PORT + '/v1/ereignisse?seit=0', { headers: { Origin: 'https://foodallo.github.io' } })).json();
        const sum = g2.ereignisse.filter(e => e.gutschein_id === 'FA-V-' + MO + '-' + K.gs).reduce((x, e) => x + e.positionen[0].menge, 0);
        ok(T(`W7 echter Server ${K.name}: Trinkwasser insgesamt genau ${K.menge} Liter`), Math.abs(sum - K.menge) < 0.001, String(sum));
        ok(T(`W7 ${K.name}: keine Seitenfehler`), A.errs.length === 0 && B.errs.length === 0, A.errs.concat(B.errs).join('|'));
        await A.c.close(); await B.c.close();
      }
    } finally { srv.kill(); } }
  // G Gutscheinnummer Meier Lebensmittelkarte (v33): gesendet wird FA-V-<Montag>-000229 (Desktop/Customer), gelesen zählen -000123 (v29–v32) und -000229 zum selben Rest
  {
    const MF = 'FAPK1472914000012307', ALT = 'FA-V-' + MO + '-000123', NEU = 'FA-V-' + MO + '-000229', HHM = 'FA-HH-14729140-000123', HH14 = 'FA-HH-14729140-000014';
    const meierAlt = (menge, extra) => ausgabe('wheat_flour', menge, 'kg', Object.assign({ gutschein_id: ALT, haushalt_id: HHM, papierkarte_id: 'FA-PK-14729140-000123' }, extra || {}));
    const meierNeu = (menge, extra) => ausgabe('wheat_flour', menge, 'kg', Object.assign({ gutschein_id: NEU, haushalt_id: HHM, papierkarte_id: 'FA-PK-14729140-000123' }, extra || {}));
    const freiZahl = f => Number(String(f.Weizenmehl || '').replace(',', '.').replace(/[^\d.]/g, ''));
    async function buchen(p, menge) {
      await scan(p, MF); await zumKorb(p);
      const li = p.locator('#korb-liste li', { hasText: 'Wheat flour' }); await li.locator('input').fill(String(menge)); await li.locator('input').dispatchEvent('change');
      await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await warte(p, 1500);
    }
    // G1 eigene Einlösung: Upload mit -000229
    await mit([], async (p, sv) => {
      await warte(p); await buchen(p, 2);
      const posts = sv.posts.flatMap(b => b.ereignisse).filter(e => e.haushalt_id === HHM && e.typ === 'ausgabe');
      const lok = (await eigene(p)).filter(e => e.haushalt_id === HHM && e.typ === 'ausgabe');
      ok(T('G1 Meier Lebensmittelkarte: Upload mit gutschein_id -000229, haushalt_id FA-HH-…-000123, papierkarte_id FA-PK-…-000123'), posts.length === 1 && posts[0].gutschein_id === NEU && posts[0].papierkarte_id === 'FA-PK-14729140-000123', JSON.stringify(posts));
      ok(T('G1 Abgleich im Browser (für Desktop im selben Browser) ebenfalls -000229'), lok.length === 1 && lok[0].gutschein_id === NEU, JSON.stringify(lok.map(e => e.gutschein_id)));
      const felder = posts[0] ? Object.keys(posts[0]).sort().join(',') : '';
      ok(T('G1 keine neuen Felder'), !/alias_von/.test(felder) && posts[0] && posts[0].demo === false, felder);
    }, { ast: 'Discount Market' });
    // G2 fremd alt -000123
    await mit([meierAlt(3)], async (p) => {
      await warte(p); await scan(p, MF); await zumKorb(p); const f = await frei(p);
      ok(T('G2 fremde Meier-Einlösung mit altem Gutschein -000123 zählt: Weizenmehl frei 5 (von 8)'), freiZahl(f) === 5, JSON.stringify(f));
    }, { ast: 'Discount Market' });
    // G3 fremd neu -000229
    await mit([meierNeu(3)], async (p) => {
      await warte(p); await scan(p, MF); await zumKorb(p); const f = await frei(p);
      ok(T('G3 fremde Meier-Einlösung mit neuem Gutschein -000229 zählt: Weizenmehl frei 5 (von 8)'), freiZahl(f) === 5, JSON.stringify(f));
    }, { ast: 'Discount Market' });
    // G4 gemischt alt+neu, gleiche ereignis_id doppelt geliefert
    { const a = meierAlt(2), n = meierNeu(1);
      await mit([a, n, Object.assign({}, a)], async (p, sv) => {
        sv.replay = true;
        await warte(p); await scan(p, MF); await zumKorb(p); const f = await frei(p);
        const fc = await fremdCache(p); const ids = (fc.ereignisse || []).map(e => e.ereignis_id);
        ok(T('G4 alt -000123 (2 kg) + neu -000229 (1 kg) gemischt: Weizenmehl frei 5 (von 8)'), freiZahl(f) === 5, JSON.stringify(f));
        ok(T('G4 Dedup nach ereignis_id: doppelt gelieferter Eintrag nur einmal im Fremd-Cache'), ids.length === 2 && new Set(ids).size === 2, JSON.stringify(ids));
      }, { ast: 'Discount Market' }); }
    // G5 Storno eines alten Eintrags
    { const a = meierAlt(3); await mit([a, storno(a), meierNeu(1)], async (p) => {
        await warte(p); await scan(p, MF); await zumKorb(p); const f = await frei(p);
        ok(T('G5 Storno des alten -000123-Eintrags wirkt, neuer -000229 (1 kg) bleibt: Weizenmehl frei 7'), freiZahl(f) === 7, JSON.stringify(f));
      }, { ast: 'Discount Market' }); }
    // G6 Haushalt 000014: Eintrag mit Gutschein -000123 aber Haushalt 000014 darf Meier nicht belasten
    await mit([ausgabe('wheat_flour', 3, 'kg', { gutschein_id: ALT, haushalt_id: HH14, papierkarte_id: null })], async (p) => {
      await warte(p); await scan(p, MF); await zumKorb(p); const f = await frei(p);
      ok(T('G6 Eintrag Gutschein -000123 mit Haushalt 000014 belastet Meier nicht: Weizenmehl frei 8'), freiZahl(f) === 8, JSON.stringify(f));
    }, { ast: 'Discount Market' });
    // G7 Meier Wasser bleibt -000227
    await mit([], async (p, sv) => {
      await warte(p); await scan(p, MEIER.code); await zumKorb(p);
      const li = p.locator('#korb-liste li', { hasText: 'Drinking water' }); await li.locator('input').fill('2'); await li.locator('input').dispatchEvent('change');
      await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await warte(p, 1500);
      const posts = sv.posts.flatMap(b => b.ereignisse).filter(e => e.haushalt_id === HHM);
      ok(T('G7 Meier Zusatzkarte Trinkwasser unverändert -000227'), posts.length === 1 && posts[0].gutschein_id === 'FA-V-' + MO + '-000227', JSON.stringify(posts.map(e => e.gutschein_id)));
    }, { ast: 'Value Supermarket' });
  }
  // S Gutscheinnummer Schulze Lebensmittelkarte (v34) und eigene Stornos (Meier und Schulze)
  {
    const FAM = [
      { name: 'Meier', code: 'FAPK1472914000012307', hh: 'FA-HH-14729140-000123', fremd: 'FA-HH-14729140-000014', alt: '000123', neu: '000229', wasser: '000227', pk: 'FA-PK-14729140-000123', alias: null, ast: 'Discount Market', voll: 8, wcode: MEIER.code, wast: 'Value Supermarket' },
      { name: 'Schulze', code: 'FAPK1472914000006778', hh: 'FA-HH-14729140-000124', fremd: 'FA-HH-14729140-000015', alt: '000124', neu: '000230', wasser: '000228', pk: 'FA-PK-14729140-000067', alias: 'FA-PK-14729140-000124', ast: 'Fresh Market', voll: 4, wcode: SCHULZE.code, wast: 'Budget Foods' }];
    const freiZahl = f => Number(String(f.Weizenmehl || '').replace(',', '.').replace(/[^\d.]/g, ''));
    async function buchen(p, code, menge) {
      await scan(p, code); await zumKorb(p);
      const li = p.locator('#korb-liste li', { hasText: 'Wheat flour' }); await li.locator('input').fill(String(menge)); await li.locator('input').dispatchEvent('change');
      await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await warte(p, 1500);
    }
    async function eigenerStorno(p) {
      await p.click('#beleg-start'); await p.click('[data-geh="journal"]'); await p.waitForSelector('#journal-liste button', { timeout: 6000 });
      await p.locator('#journal-liste button', { hasText: 'Cancel' }).first().click(); await p.waitForSelector('#s-storno:not([hidden])', { timeout: 6000 });
      await p.locator('#storno-gruende button').first().click(); await p.click('#storno-buchen'); await warte(p, 1800);
    }
    for (const F of FAM) {
      const ALT = 'FA-V-' + MO + '-' + F.alt, NEU = 'FA-V-' + MO + '-' + F.neu;
      const fAlt = (menge, extra) => ausgabe('wheat_flour', menge, 'kg', Object.assign({ gutschein_id: ALT, haushalt_id: F.hh, papierkarte_id: F.pk }, extra || {}));
      const fNeu = (menge, extra) => ausgabe('wheat_flour', menge, 'kg', Object.assign({ gutschein_id: NEU, haushalt_id: F.hh, papierkarte_id: F.pk }, extra || {}));
      // S1 Upload
      await mit([], async (p, sv) => {
        await warte(p); await buchen(p, F.code, 1);
        const posts = sv.posts.flatMap(b => b.ereignisse).filter(e => e.haushalt_id === F.hh && e.typ === 'ausgabe');
        const x = posts[0] || {};
        ok(T(`S1 ${F.name} Lebensmittelkarte: Upload mit gutschein_id -${F.neu}, papierkarte_id ${F.pk}${F.alias ? ', alias_von ' + F.alias : ', kein alias_von'}`), posts.length === 1 && x.gutschein_id === NEU && x.papierkarte_id === F.pk && (F.alias ? x.alias_von === F.alias : !('alias_von' in x)) && x.demo === false, JSON.stringify(posts));
      }, { ast: F.ast });
      // S2 fremd alt + neu gemischt
      { const a = fAlt(1), n = fNeu(1);
        await mit([a, n, Object.assign({}, a)], async (p) => {
          await warte(p); await scan(p, F.code); await zumKorb(p); const f = await frei(p);
          ok(T(`S2 ${F.name}: fremd alt -${F.alt} (1 kg) + neu -${F.neu} (1 kg), doppelt geliefert: Weizenmehl frei ${F.voll - 2} (von ${F.voll})`), freiZahl(f) === F.voll - 2, JSON.stringify(f));
        }, { ast: F.ast }); }
      // S3 anderer Haushalt mit gleicher Gutscheinnummer
      await mit([ausgabe('wheat_flour', 1, 'kg', { gutschein_id: ALT, haushalt_id: F.fremd, papierkarte_id: null })], async (p) => {
        await warte(p); await scan(p, F.code); await zumKorb(p); const f = await frei(p);
        ok(T(`S3 ${F.name}: Eintrag Gutschein -${F.alt} mit anderem Haushalt ${F.fremd.slice(-6)} belastet ${F.name} nicht: Weizenmehl frei ${F.voll}`), freiZahl(f) === F.voll, JSON.stringify(f));
      }, { ast: F.ast });
      await mit([ausgabe('wheat_flour', 1, 'kg', { gutschein_id: NEU, haushalt_id: F.fremd, papierkarte_id: null })], async (p) => {
        await warte(p); await scan(p, F.code); await zumKorb(p); const f = await frei(p);
        ok(T(`S3b ${F.name}: Eintrag Desktop-Gutschein -${F.neu} mit anderem Haushalt ${F.fremd.slice(-6)} belastet ${F.name} nicht: Weizenmehl frei ${F.voll}`), freiZahl(f) === F.voll, JSON.stringify(f));
      }, { ast: F.ast });
      // S4 eigener Storno
      await mit([], async (p, sv) => {
        await warte(p); await buchen(p, F.code, 1); await eigenerStorno(p);
        const alle = sv.posts.flatMap(b => b.ereignisse).filter(e => e.haushalt_id === F.hh);
        const aus = alle.filter(e => e.typ === 'ausgabe'), sto = alle.filter(e => e.typ === 'storno');
        ok(T(`S4 ${F.name}: eigener Storno hochgeladen mit gutschein_id -${F.neu}, storno_von = buchung_id der Ausgabe`), aus.length >= 1 && sto.length === 1 && sto[0].gutschein_id === NEU && aus.some(a => a.buchung_id === sto[0].storno_von) && sto[0].papierkarte_id === F.pk && (F.alias ? sto[0].alias_von === F.alias : !('alias_von' in sto[0])), JSON.stringify({ aus: aus.map(a => [a.gutschein_id, a.buchung_id]), sto }));
        const lok = (await eigene(p)).filter(e => e.haushalt_id === F.hh && e.typ === 'storno');
        ok(T(`S4 ${F.name}: Storno im Browser-Abgleich ebenfalls -${F.neu}`), lok.length === 1 && lok[0].gutschein_id === NEU, JSON.stringify(lok.map(e => e.gutschein_id)));
      }, { ast: F.ast });
      // S5 Wasser unverändert
      await mit([], async (p, sv) => {
        await warte(p); await scan(p, F.wcode); await zumKorb(p);
        const li = p.locator('#korb-liste li', { hasText: 'Drinking water' }); await li.locator('input').fill('2'); await li.locator('input').dispatchEvent('change');
        await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await warte(p, 1500);
        const posts = sv.posts.flatMap(b => b.ereignisse).filter(e => e.haushalt_id === F.hh);
        ok(T(`S5 ${F.name} Zusatzkarte Trinkwasser unverändert -${F.wasser}`), posts.length === 1 && posts[0].gutschein_id === 'FA-V-' + MO + '-' + F.wasser, JSON.stringify(posts.map(e => e.gutschein_id)));
      }, { ast: F.wast });
    }
  }
  // H Host cases (English): on every host except github.io relative /en/v1/ (same origin); github.io: no English server, no fallback;
  // localhost with test switch: https://demo.foodallo.com/en/v1/ (intercepted). Never /v1/ or /de/v1/.
  {
    const DEMO = 'https://demo.foodallo.com', GH = 'https://foodallo.github.io';
    const ct = p => /\.js$/.test(p) ? 'text/javascript' : /\.css$/.test(p) ? 'text/css' : /\.html$|\/$/.test(p) ? 'text/html; charset=utf-8' : /\.webmanifest$/.test(p) ? 'application/manifest+json' : /\.png$/.test(p) ? 'image/png' : /\.json$/.test(p) ? 'application/json' : 'application/octet-stream';
    async function host(ursprung, pfad, o) {
      o = o || {}; const c = await b.newContext({ locale: 'en-GB', serviceWorkers: o.sw ? 'allow' : 'block' });
      if (o.flag) await c.addInitScript(f => localStorage.setItem(f, '1'), FLAG);
      const log = { v1: [], statisch: [], fehler: [] };
      await c.route(/^https?:\/\//, async route => {
        const rq = route.request(), u = new URL(rq.url());
        try {
          if (/\/v1(\/|$)/.test(u.pathname)) {
            log.v1.push({ origin: u.origin, pfad: u.pathname, methode: rq.method() }); PFADE.push(u.pathname);
            if (rq.method() === 'OPTIONS') return await route.fulfill({ status: 204, headers: CORS });
            if (o.antwort && u.pathname.startsWith('/en/v1/')) {
              if (rq.method() === 'POST') { const bb = JSON.parse(rq.postData()); return await route.fulfill({ status: 200, headers: CORS, body: JSON.stringify({ angenommen: bb.ereignisse.map(e => e.ereignis_id), doppelt: [], abgelehnt: [], stand: 1 }) }); }
              return await route.fulfill({ status: 200, headers: CORS, body: JSON.stringify({ schema: 'foodallo.abgleich.retail', version: 1, aktualisiert: new Date().toISOString(), stand: 0, weitere: false, ereignisse: [], anzahl: 0 }) });
            }
            return await route.fulfill({ status: 503, headers: CORS, body: '{}' });
          }
          let p = u.pathname; p = p.replace(/^\/en\//, '/beta/en/').replace(/^\/foodallo-beta-system\//, '/');
          const r = await fetch(new URL(base).origin + p + u.search);
          log.statisch.push(u.origin + u.pathname + ' ' + r.status);
          return await route.fulfill({ status: r.status, headers: { 'content-type': ct(p) }, body: Buffer.from(await r.arrayBuffer()) });
        } catch (e) { log.fehler.push(String(e).slice(0, 120)); try { await route.abort(); } catch (x) {} }
      });
      const errs = []; const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e)));
      await p.goto(ursprung + pfad, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#ast-liste button', { timeout: 8000 });
      return { c, p, log, errs };
    }
    async function schicht(p, ast) { await p.locator('#ast-liste button', { hasText: ast }).first().click(); await p.click('#schicht-start'); }
    async function wasserBuchen(p, K) {
      await schicht(p, K.ast); await scan(p, K.code); await zumKorb(p);
      const li = p.locator('#korb-liste li', { hasText: 'Drinking water' }); await li.locator('input').fill('2'); await li.locator('input').dispatchEvent('change');
      await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await warte(p, 1500);
    }
    const faelle = [
      ['demo.foodallo.com /en/retail-app/', DEMO, '/en/retail-app/', DEMO, false],
      ['github.io (no English server, no fallback)', GH, '/foodallo-beta-system/beta/en/retail-app/', null, false],
      ['localhost without test switch', new URL(base).origin, new URL(base).pathname.replace(/\/$/, '') + '/beta/en/retail-app/', null, false],
      ['localhost with test switch', new URL(base).origin, new URL(base).pathname.replace(/\/$/, '') + '/beta/en/retail-app/', DEMO, true],
    ];
    for (const [name, ursprung, pfad, erwartet, flag] of faelle) {
      const h = await host(ursprung, pfad, { flag, antwort: false });
      try {
        await wasserBuchen(h.p, MEIER);
        const ziele = [...new Set(h.log.v1.map(x => x.origin))]; const posts = h.log.v1.filter(x => x.methode === 'POST');
        const gut = erwartet === null ? h.log.v1.length === 0 : ziele.length === 1 && ziele[0] === erwartet && posts.length >= 1 && h.log.v1.every(x => x.pfad.startsWith('/en/v1/'));
        ok(T(`H ${name}: sync requests ${erwartet === null ? 'none (inactive)' : 'only to ' + erwartet + '/en/v1/'} (POSTs ${posts.length})`), gut, JSON.stringify({ ziele, v1: h.log.v1.slice(0, 6), statisch: h.log.statisch.filter(s => !/ 200$/.test(s)).slice(0, 5) }));
        ok(T(`H ${name}: no page errors, app usable`), h.errs.length === 0, h.errs.join('|'));
      } catch (e) { ok(T(`H ${name} run`), false, String(e).slice(0, 300)); }
      await h.c.close();
    }
    // Firefox does not route service-worker requests through Playwright, so there the SW checks run on the local test origin (real SW, real files).
    const SWO = br === 'firefox' ? new URL(base).origin : DEMO, SWB = br === 'firefox' ? new URL(base).pathname.replace(/\/$/, '') + '/beta/en/' : '/en/';
    { const h = await host(SWO, SWB + 'retail-app/', { sw: true, antwort: true });
      try {
        await schicht(h.p, 'Discount Market'); await warte(h.p, 1500);
        const reg = await h.p.evaluate(async () => { if (!('serviceWorker' in navigator)) return null; const r = await navigator.serviceWorker.ready; await new Promise(x => setTimeout(x, 800));
          await fetch('/en/v1/status').catch(() => {});
          const ks = await caches.keys(); const urls = []; for (const k of ks) { const c = await caches.open(k); (await c.keys()).forEach(q => urls.push(q.url)); } return { scope: r.scope, aktiv: !!navigator.serviceWorker.controller, caches: ks, urls }; });
        ok(T('H SW under /en/retail-app/: scope /en/retail-app/, worker controls the page, own cache foodallo-retail-en-…'), !!reg && reg.scope === SWO + SWB + 'retail-app/' && reg.aktiv && reg.caches.length >= 1 && reg.caches.every(k => /^foodallo-retail-en-v\d+$/.test(k)), JSON.stringify(reg && { scope: reg.scope, aktiv: reg.aktiv, caches: reg.caches }));
        const kern = reg ? reg.urls.filter(u => /\/kern\/|\/data\/|\/schema\//.test(u)) : [];
        ok(T('H SW: own core, data and schema (kern/, data/, schema/) pre-cached inside /en/retail-app/'), kern.length >= 3 && kern.every(u => u.startsWith(SWO + SWB + 'retail-app/')), JSON.stringify(kern));
        ok(T('H SW: /en/v1/ never in the cache'), !!reg && !reg.urls.some(u => /\/v1\//.test(u)), JSON.stringify(reg && reg.urls.filter(u => /\/v1\//.test(u))));
      } catch (e) { ok(T('H SW run'), false, String(e).slice(0, 300)); }
      await h.c.close(); }
  }
  await b.close();
}
(async () => {
  for (const [br, bt, o] of [['chrome', pw.chromium, fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {}], ['firefox', pw.firefox, {}]]) {
    try { await lauf(br, bt, o); } catch (e) { ok(br + ' Ausnahme', false, String(e).slice(0, 500)); }
  }
  pfadeOk(); console.log('FAILS', fail); process.exit(fail ? 1 : 0);
})();
