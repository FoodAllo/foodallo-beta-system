// GENERATED from retail-demo-reset.test.js for the English Retail App (beta/en/retail-app/, /en/v1/). Do not edit by hand.
// Retail App: Demo-Zurücksetzung des Servers erkennen (generation im Status, Kopfzeile X-FoodAllo-Generation, 409).
// Nur Scheinserver (page.route, mit eigener Generation und Anhänge-Log); es wird NIE etwas an den echten Demo-Server gesendet und dort nichts zurückgesetzt.
// Aufruf: node tests/retail-demo-reset.test.js <basis-url> [ausgabeordner]
const pw = require('playwright'); require('./_reichbestand.js'); const fs = require('fs');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || null; if (out) fs.mkdirSync(out, { recursive: true });
if (!/^https?:/.test(base)) { console.error('Basis-URL fehlt'); process.exit(2); }
const SERVER = 'https://demo.foodallo.com'; const KEY = 'foodallo.abgleich.retail.v1.en', FK = 'foodallo.abgleich.retail.fremd.v1.en', ZK = 'foodallo.abgleich.retail.server.v1.en', FLAG = 'foodallo.abgleich.server.test.en';
const SPEICHER = 'foodallo.retail.ereignisse.v1.en';
const BECKER = 'FAPK1472914090000177', MEIER = 'FAPK1472914000012307';
// English variant: the app must talk to /en/v1/ only. Every intercepted sync request is recorded; /en/v1/ is mapped to the
// local mock or server code (/v1/), anything else is marked as wrong (/falsch/…) and fails the final check.
const PFADE = []; function enUrl(s) { const u = new URL(s); if (/\/v1(\/|$)/.test(u.pathname)) { PFADE.push(u.pathname); if (u.pathname.startsWith('/en/v1/')) u.pathname = u.pathname.slice(3); else u.pathname = '/falsch' + u.pathname; } return u; }
function pfadeOk() { ok('EN: all sync requests go to /en/v1/ only (' + PFADE.length + ')', PFADE.length > 0 && PFADE.every(x => x.startsWith('/en/v1/')), JSON.stringify(PFADE.filter(x => !x.startsWith('/en/v1/')).slice(0, 5))); }
let fail = 0; function ok(n, p, i) { console.log(p ? 'OK  ' : 'FAIL', n, p ? '' : (i || '')); if (!p) fail++; return p; }
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-foodallo-generation', 'access-control-allow-methods': 'GET, POST', 'content-type': 'application/json' };
const nl = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
function montag() { const t = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date()); const d = new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10))); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10).replace(/-/g, ''); }
const MO = montag(); let zaehler = 0;
function ausgabe(art, menge, einheit, extra) { // Ausgabe eines anderen Geräts auf den Becker-Gutschein der laufenden Woche
  const n = ++zaehler; return Object.assign({ ereignis_id: 'FA-E-reset-' + String(n).padStart(4, '0'), typ: 'ausgabe', zeit: new Date().toISOString(), ausgabestelle_id: 'FA-R-14729140-0002', kasse: 1, quelle: 'retail',
    buchung_id: 'FA-X-reset-' + n, gutschein_id: 'FA-V-' + MO + '-900001', rezept_id: null, papierkarte_id: 'FA-PK-14729140-900001', haushalt_id: 'FA-HH-14729140-900001', periode_id: 'FA-PER-' + MO,
    weg: 'lebensmittelkarte', positionen: [{ artikel_id: art, menge, einheit }], demo: true }, extra || {});
}
function ganzBecker() { return [ausgabe('wheat_flour', 6, 'kg'), ausgabe('rice', 3.6, 'kg'), ausgabe('oil', 1.05, 'L'), ausgabe('toilet_paper', 3, 'rolle')]; }
function eigen(i) { return { ereignis_id: 'FA-E-alt-' + String(i).padStart(4, '0'), typ: 'ausgabe', zeit: new Date().toISOString(), ausgabestelle_id: 'FA-R-14729140-0003', kasse: 1, quelle: 'retail',
  buchung_id: 'FA-B-alt-' + i, gutschein_id: 'FA-V-' + MO + '-900001', rezept_id: null, papierkarte_id: 'FA-PK-14729140-900001', haushalt_id: 'FA-HH-14729140-900001', periode_id: 'FA-PER-' + MO,
  weg: 'lebensmittelkarte', positionen: [{ artikel_id: 'wheat_flour', menge: 1, einheit: 'kg' }], demo: true }; }
const eigeneSeed = n => ({ schema: 'foodallo.abgleich.retail', version: 1, aktualisiert: new Date().toISOString(), ereignisse: Array.from({ length: n }, (_, i) => eigen(i + 1)) });
// Scheinserver mit Generation: o.gen (Zahl oder null = Feld fehlt im Status), o.events; Anhängen mit Dedup, Kopfzeile geprüft wie im Vertrag
async function server(c, o) {
  o = o || {}; const s = { gen: o.gen === undefined ? 1 : o.gen, statusGen: undefined, statusStand: undefined, events: (o.events || []).slice(), gets: [], posts: [], statusN: 0, getAus: false };
  await c.route(SERVER + '/**', async route => {
    const rq = route.request(), u = enUrl(rq.url());
    try {
      if (rq.method() === 'OPTIONS') return await route.fulfill({ status: 204, headers: CORS });
      if (rq.method() === 'POST') {
        const b = JSON.parse(rq.postData()), kopf = rq.headers()['x-foodallo-generation'];
        const rec = { body: b, kopf, ct: rq.headers()['content-type'], roh: rq.postData(), status: 0 }; s.posts.push(rec);
        if (kopf !== undefined && s.gen !== null && Number(kopf) !== s.gen) { rec.status = 409; s.statusGen = undefined; return await route.fulfill({ status: 409, headers: CORS, body: JSON.stringify({ fehler: 'generation', generation: s.gen }) }); }
        const an = [], dp = []; b.ereignisse.forEach(e => { if (s.events.some(x => x.ereignis_id === e.ereignis_id)) dp.push(e.ereignis_id); else { s.events.push(e); an.push(e.ereignis_id); } });
        rec.status = 200; return await route.fulfill({ status: 200, headers: CORS, body: JSON.stringify({ angenommen: an, doppelt: dp, abgelehnt: [], stand: s.events.length }) });
      }
      if (u.pathname === '/v1/status') {
        s.statusN++; const st = { schema: 'foodallo.abgleich.retail', version: 1, anzahl: s.events.length, stand: s.statusStand !== undefined ? s.statusStand : s.events.length };
        const g = s.statusGen !== undefined ? s.statusGen : s.gen; if (g !== null) st.generation = g;
        return await route.fulfill({ status: 200, headers: CORS, body: JSON.stringify(st) });
      }
      const seit = Number(u.searchParams.get('seit') || 0); s.gets.push(seit);
      if (s.getAus) return await route.abort('connectionrefused');
      await route.fulfill({ status: 200, headers: CORS, body: JSON.stringify({ schema: 'foodallo.abgleich.retail', version: 1, aktualisiert: new Date().toISOString(), stand: Math.max(seit, s.events.length), weitere: false, ereignisse: s.events.slice(seit) }) });
    } catch (e) { /* Seite hat abgebrochen */ }
  });
  return s;
}
const fremdSeed = evs => ({ schema: 'foodallo.abgleich.retail.fremd', version: 1, typen: 2, seit: evs.length, aktualisiert: new Date().toISOString(), ereignisse: evs });
const ls = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), k);
const eig = async p => ((await ls(p, KEY)) || { ereignisse: [] }).ereignisse;
const warte = (p, ms) => p.waitForTimeout(ms || 900);
async function scan(p, code) { await p.click('#s-start [data-geh="karte"]'); await p.fill('#scan-eingabe', code || BECKER); await p.press('#scan-eingabe', 'Enter');
  await p.waitForFunction(() => { const v = id => { const e = document.getElementById(id); return e && !e.hidden; }; return v('s-person') || /redeemed|valid|not/.test((document.getElementById('scan-meldung') || {}).textContent || ''); }, null, { timeout: 8000 }); }
async function zumKorb(p) { await p.waitForSelector('#s-person:not([hidden])', { timeout: 6000 }); await p.locator('#person-liste button').first().click(); await p.waitForSelector('#s-korb:not([hidden])', { timeout: 6000 }); }
const DE_NAME = { 'Wheat flour': 'Weizenmehl', 'Rice': 'Reis', 'Cooking oil': 'Speiseöl', 'Toilet paper': 'Toilettenpapier', 'Drinking water': 'Trinkwasser' };   // keys as in the German test
async function frei(p) { const m = {}; const li = p.locator('#korb-liste li'); for (let i = 0; i < await li.count(); i++) { const t = nl(await li.nth(i).textContent()); const x = /^(Wheat flour|Rice|Cooking oil|Toilet paper|Drinking water)\s*available: ([\d.,]+)/.exec(t); if (x) m[DE_NAME[x[1]]] = x[2].replace(/,/g, '').replace('.', ','); } return m; }
async function buche1kg(p) { // Becker: 1 kg Weizenmehl über die Oberfläche buchen, zurück zum Start
  await scan(p); await zumKorb(p); const li = p.locator('#korb-liste li', { hasText: 'Wheat flour' }); await li.locator('input').fill('1'); await li.locator('input').dispatchEvent('change');
  await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await p.click('#beleg-start'); }

async function lauf(br, bt, opts) {
  const b = await bt.launch(opts); const T = s => `${br}: ${s}`;
  async function mit(o, fn) { o = o || {}; const c = await b.newContext({ locale: 'en-GB' }); await c.addInitScript(f => localStorage.setItem(f, '1'), FLAG);
    const vor = {}; if (o.eigene) vor[KEY] = JSON.stringify(eigeneSeed(o.eigene)); if (o.zk) vor[ZK] = JSON.stringify(o.zk); if (o.fremd) vor[FK] = JSON.stringify(fremdSeed(o.fremd));
    if (Object.keys(vor).length) await c.addInitScript(v => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); Object.keys(v).forEach(k => localStorage.setItem(k, v[k])); } }, vor);
    const sv = await server(c, o); const errs = []; const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e)));
    await p.goto(base + '/beta/en/retail-app/', { waitUntil: 'networkidle' }); await p.locator('#ast-liste button', { hasText: 'Discount Market' }).first().click(); await p.click('#schicht-start');
    try { await fn(p, sv, errs, c); } finally { await c.close(); } }

  // 1 erste gesehene Generation = Ausgangswert, nichts verworfen
  await mit({ gen: 1, eigene: 3, fremd: [ausgabe('wheat_flour', 4, 'kg')], events: [ausgabe('wheat_flour', 4, 'kg')] }, async (p, sv, errs) => {
    await warte(p, 1500); const z = await ls(p, ZK);
    ok(T('1 erste Generation 1 als Ausgangswert gespeichert'), z && z.generation === 1, JSON.stringify(z));
    ok(T('1 eigene Einträge nicht verworfen'), (await eig(p)).length === 3, String((await eig(p)).length));
    ok(T('1 Zwischenspeicher anderer Geräte nicht verworfen'), (await ls(p, FK)).ereignisse.length >= 1);
    ok(T('1 Bestätigungsstand nicht verworfen (3 bestätigt)'), Object.keys(z.bestaetigt || {}).length === 3, JSON.stringify(z));
    await scan(p); await zumKorb(p); const f = await frei(p); ok(T('1 fremde Einlösung zählt weiter (Weizenmehl frei 2)'), /^2/.test(f.Weizenmehl), JSON.stringify(f));
    ok(T('1 keine Seitenfehler'), errs.length === 0, errs.join('|')); });

  // 2 Feld generation fehlt (älterer Server): nichts verworfen, auch mit gespeicherter Generation
  await mit({ gen: null, eigene: 2, zk: { generation: 5, bestaetigt: { 'FA-E-alt-0001': 1, 'FA-E-alt-0002': 1 }, abgelehnt: {} }, fremd: [ausgabe('rice', 1, 'kg')], events: [ausgabe('rice', 1, 'kg')] }, async (p, sv, errs) => {
    await warte(p, 1500); const z = await ls(p, ZK);
    ok(T('2 ohne generation im Status: gespeicherte Generation bleibt 5'), z && z.generation === 5, JSON.stringify(z));
    ok(T('2 nichts verworfen (eigene 2, bestätigt 2, Zwischenspeicher 1)'), (await eig(p)).length === 2 && Object.keys(z.bestaetigt).length === 2 && (await ls(p, FK)).ereignisse.length === 1);
    ok(T('2 keine Seitenfehler'), errs.length === 0, errs.join('|')); });
  await mit({ gen: null, eigene: 2 }, async (p) => { await warte(p, 1500); const z = await ls(p, ZK);
    ok(T('2 ohne generation und ohne gespeicherte: keine Generation gespeichert, nichts verworfen'), (!z || z.generation === undefined) && (await eig(p)).length === 2, JSON.stringify(z)); });

  // 3 Generation 1 -> 2 im Status (Seite läuft): lokal alles verworfen, neu ab seit=0, nichts erneut gesendet, Becker und Meier wieder einlösbar
  await mit({ gen: 1, events: [ausgabe('wheat_flour', 4, 'kg')] }, async (p, sv, errs) => {
    await warte(p, 1200); await buche1kg(p); await warte(p, 1500);
    ok(T('3 vorher: eigene Buchung auf dem Server (Generation 1)'), sv.events.some(e => !/reset-/.test(e.ereignis_id)) && (await eig(p)).length >= 1 && (await ls(p, ZK)).generation === 1);
    const n0 = sv.posts.length; sv.gen = 2; sv.events = []; sv.gets.length = 0;
    await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(p, 2500);
    const z = await ls(p, ZK), fc = await ls(p, FK);
    ok(T('3 neue Generation 2 gespeichert'), z && z.generation === 2, JSON.stringify(z));
    ok(T('3 eigene Buchungen und Warteschlange verworfen'), (await eig(p)).length === 0 && Object.keys(z.bestaetigt).length === 0 && Object.keys(z.abgelehnt).length === 0, JSON.stringify({ e: (await eig(p)).length, z }));
    ok(T('3 Buchungen des Geräts (Browserspeicher) verworfen'), ((await ls(p, SPEICHER)) || []).filter(e => e.quelle_system === 'retail').length === 0, JSON.stringify(((await ls(p, SPEICHER)) || []).length));
    ok(T('3 Zwischenspeicher anderer Geräte verworfen und neu ab seit=0 gelesen'), fc && fc.ereignisse.length === 0 && fc.seit === 0 && sv.gets.length >= 1 && sv.gets[0] === 0, JSON.stringify({ fc: fc && fc.seit, gets: sv.gets }));
    ok(T('3 alte Buchungen nicht erneut gesendet'), sv.posts.length === n0 && sv.events.length === 0, JSON.stringify({ posts: sv.posts.length, n0, ev: sv.events.length }));
    ok(T('3 Hinweis zur Zurücksetzung sichtbar'), /demo data on the server has been reset/.test(await p.textContent('#demo-reset')) && await p.isVisible('#demo-reset'));
    await scan(p); await zumKorb(p); const f = await frei(p); ok(T('3 Becker wieder voll einlösbar (Weizenmehl frei 6)'), /^6/.test(f.Weizenmehl) && /^3,6/.test(f.Reis), JSON.stringify(f));
    ok(T('3 keine Seitenfehler'), errs.length === 0, errs.join('|')); });
  await mit({ gen: 1 }, async (p, sv) => { // 3b Meier wieder einlösbar nach Zurücksetzung (nur Scheinserver)
    await warte(p, 1200); sv.gen = 2; await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await warte(p, 2000);
    await scan(p, MEIER); const t = nl(await p.textContent('#scan-meldung')); const sichtbar = await p.isVisible('#s-person');
    ok(T('3b Meier nach Zurücksetzung einlösbar (Personenauswahl, keine Sperre)'), sichtbar && !/already|not/.test(t), t); });

  // 3c Generation beim Start anders als gespeichert (Seite war zu): beim Laden verworfen
  await mit({ gen: 2, eigene: 3, zk: { generation: 1, bestaetigt: {}, abgelehnt: {} }, fremd: ganzBecker(), events: [] }, async (p, sv, errs) => {
    await warte(p, 2200); const z = await ls(p, ZK);
    ok(T('3c Start mit anderer Generation: gespeicherte 1 -> 2, Warteschlange (3 offene) verworfen und nicht gesendet'), z.generation === 2 && (await eig(p)).length === 0 && sv.events.length === 0, JSON.stringify({ z, posts: sv.posts.length }));
    ok(T('3c Zwischenspeicher mit voll eingelöstem Becker verworfen'), (await ls(p, FK)).ereignisse.length === 0);
    await scan(p); await zumKorb(p); const f = await frei(p); ok(T('3c Becker einlösbar'), /^6/.test(f.Weizenmehl), JSON.stringify(f));
    ok(T('3c keine Seitenfehler'), errs.length === 0, errs.join('|')); });

  // 4 POST trägt X-FoodAllo-Generation, Rumpf unverändert
  await mit({ gen: 1 }, async (p, sv, errs) => {
    await warte(p, 1200); sv.posts.length = 0; await buche1kg(p); await warte(p, 1800);
    const r = sv.posts[0];
    ok(T('4 POST mit Kopfzeile X-FoodAllo-Generation: 1'), r && r.kopf === '1', JSON.stringify(r && r.kopf));
    ok(T('4 Rumpf unverändert (nur schema, version, ereignisse), JSON'), r && JSON.stringify(Object.keys(r.body)) === JSON.stringify(['schema', 'version', 'ereignisse']) && r.body.schema === 'foodallo.abgleich.retail' && r.body.version === 1 && /^application\/json/.test(r.ct || ''));
    ok(T('4 Einträge ohne neue Felder (stimmen mit dem Abgleichspeicher überein)'), JSON.stringify(r.body.ereignisse) === JSON.stringify((await eig(p)).slice(0, r.body.ereignisse.length)));
    ok(T('4 angenommen, bestätigt'), r.status === 200 && Object.keys((await ls(p, ZK)).bestaetigt).length >= 1);
    ok(T('4 keine Seitenfehler'), errs.length === 0, errs.join('|')); });
  await mit({ gen: null }, async (p, sv) => { // 4b ohne gespeicherte Generation keine Kopfzeile
    await warte(p, 1200); sv.posts.length = 0; await buche1kg(p); await warte(p, 1800);
    ok(T('4b ohne Generation kein X-FoodAllo-Generation'), sv.posts.length >= 1 && sv.posts.every(r => r.kopf === undefined), JSON.stringify(sv.posts.map(r => r.kopf))); });

  // 5 POST -> 409 {fehler:"generation", generation:2}: Reset, alter Stapel nicht erneut, danach Kopfzeile 2
  await mit({ gen: 1, events: [ausgabe('wheat_flour', 4, 'kg')] }, async (p, sv, errs) => {
    await warte(p, 1200); sv.statusGen = 1;   // Status meldet (noch) die alte Generation, nur der POST verrät die neue
    sv.gen = 2; sv.events = []; sv.gets.length = 0; sv.posts.length = 0;
    await buche1kg(p); await warte(p, 2500);
    const z = await ls(p, ZK);
    ok(T('5 POST mit Kopfzeile 1 beantwortet der Server mit 409'), sv.posts.length === 1 && sv.posts[0].kopf === '1' && sv.posts[0].status === 409, JSON.stringify(sv.posts.map(r => [r.kopf, r.status])));
    ok(T('5 neue Generation 2 aus der 409-Antwort gespeichert'), z && z.generation === 2, JSON.stringify(z));
    ok(T('5 eigene Buchungen, Warteschlange und Bestätigungsstand verworfen'), (await eig(p)).length === 0 && Object.keys(z.bestaetigt).length === 0, JSON.stringify({ e: (await eig(p)).length, z }));
    ok(T('5 Zwischenspeicher anderer Geräte verworfen'), (await ls(p, FK)).ereignisse.length === 0);
    ok(T('5 alter Stapel nicht erneut gesendet'), sv.posts.length === 1 && sv.events.length === 0, JSON.stringify({ posts: sv.posts.length, ev: sv.events.length }));
    ok(T('5 neu ab seit=0 gelesen'), sv.gets.length >= 1 && sv.gets.includes(0), JSON.stringify(sv.gets));
    sv.statusGen = undefined; sv.posts.length = 0; await scan(p); await zumKorb(p); const f = await frei(p);
    ok(T('5 Becker wieder voll einlösbar (Weizenmehl frei 6)'), /^6/.test(f.Weizenmehl), JSON.stringify(f));
    const li = p.locator('#korb-liste li', { hasText: 'Wheat flour' }); await li.locator('input').fill('1'); await li.locator('input').dispatchEvent('change');
    await p.click('#korb-buchen'); await p.waitForSelector('#beleg-start', { state: 'visible', timeout: 8000 }); await warte(p, 1800);
    ok(T('5 nächster POST trägt X-FoodAllo-Generation: 2 und wird angenommen'), sv.posts.length >= 1 && sv.posts[0].kopf === '2' && sv.posts[0].status === 200 && sv.events.length === 1, JSON.stringify(sv.posts.map(r => [r.kopf, r.status])));
    ok(T('5 keine Seitenfehler'), errs.length === 0, errs.join('|')); });

  // 6 Rückfall ohne generation: Stand kleiner als der Lesestand = Datenbank zurückgesetzt, Zwischenspeicher verworfen (wie bisher)
  await mit({ gen: null, fremd: [ausgabe('wheat_flour', 4, 'kg'), ausgabe('rice', 1, 'kg'), ausgabe('oil', 1, 'L')], events: [] }, async (p, sv) => {
    await warte(p, 2000); const fc = await ls(p, FK);
    ok(T('6 ohne generation: Stand 0 < Lesestand 3 verwirft den Zwischenspeicher'), fc && fc.ereignisse.length === 0 && fc.seit === 0, JSON.stringify(fc && { n: fc.ereignisse.length, seit: fc.seit }));
    await scan(p); await zumKorb(p); const f = await frei(p); ok(T('6 Becker voll frei'), /^6/.test(f.Weizenmehl), JSON.stringify(f)); });

  // 7 Generation gleich: keine Verwerfung bei jedem Takt
  await mit({ gen: 3, zk: { generation: 3, bestaetigt: {}, abgelehnt: {} }, eigene: 2 }, async (p, sv) => {
    await warte(p, 1500); await p.evaluate(() => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('online')); }); await warte(p, 1500);
    ok(T('7 gleiche Generation: nichts verworfen, Statusabfragen laufen'), (await eig(p)).length === 2 && (await ls(p, ZK)).generation === 3 && sv.statusN >= 2, JSON.stringify({ n: (await eig(p)).length, st: sv.statusN })); });

  await b.close();
}
(async () => {
  for (const [br, bt, o] of [['chrome', pw.chromium, fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {}], ['firefox', pw.firefox, {}]]) {
    try { await lauf(br, bt, o); } catch (e) { ok(br + ' Ausnahme', false, String(e).slice(0, 500)); }
  }
  pfadeOk(); console.log('FAILS', fail); process.exit(fail ? 1 : 0);
})();
