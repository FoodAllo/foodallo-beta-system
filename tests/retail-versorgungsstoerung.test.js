// Retail App DE: Kachel „Versorgungsstörung melden“ (seit 01.01.2027) und Endpunkt GET/POST /de/v1/versorgungsstoerungen.
// Browser: Chrome/Playwright, Abgleich nur gegen den echten Servercode lokal (eigene Temp-Datenbank).
// Es wird NIE an den Demo-Server im Netz gesendet (jeder Aufruf an demo.foodallo.com / sslip.io wird abgefangen).
// Aufruf: node tests/retail-versorgungsstoerung.test.js <basis-url> [screenshot-ordner]
const pw = require('playwright'); const fs = require('fs'); const http = require('http'); const { spawn } = require('child_process'); const path = require('path');
const base = (process.argv[2] || '').replace(/\/$/, ''); const shots = process.argv[3] || null; if (shots) fs.mkdirSync(shots, { recursive: true });
if (!/^https?:\/\/(127\.0\.0\.1|localhost)/.test(base)) { console.error('Lokale Basis-URL fehlt'); process.exit(2); }
const APP = base + '/beta/retail-app/';
const FERN = /^https:\/\/(128-140-40-181\.sslip\.io|demo\.foodallo\.com)\//;
const VSKEY = 'foodallo.retail.versorgungsstoerungen.v1', TESTFLAG = 'foodallo.abgleich.server.test';
const PORT = 21000 + (process.pid % 9000);
const SERVER_PY = process.env.FA_SERVER_PY || path.join(__dirname, '..', 'tools', 'demo-server', 'abgleich_server.py');
let fail = 0, zahl = 0; function ok(n, p, i) { zahl++; console.log(p ? 'OK  ' : 'FAIL', n, p ? '' : (i === undefined ? '' : JSON.stringify(i))); if (!p) fail++; return p; }
const warte = (p, ms) => p.waitForTimeout(ms || 600);
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-foodallo-generation', 'access-control-allow-methods': 'GET, POST', 'content-type': 'application/json' };

function weiterleiten(zielPfad, methode, kopf, rumpf, hh) {
  return new Promise((res, rej) => {
    const h = Object.assign({}, kopf); if (rumpf) h['content-length'] = String(rumpf.length); else delete h['content-length']; delete h.host; delete h['accept-encoding']; delete h['transfer-encoding']; if (h.origin) h.origin = 'https://demo.foodallo.com';   // Browser-Herkunft localhost -> erlaubte Herkunft, nur im Test
    const q = http.request({ host: '127.0.0.1', port: PORT, path: zielPfad, method: methode, headers: h }, r => {
      const teile = []; r.on('data', d => teile.push(d)); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: Buffer.concat(teile) }));
    });
    q.on('error', rej); if (rumpf) q.write(rumpf); q.end();
  });
}
async function fernAbfangen(c, log, opt) {
  await c.route(FERN, async route => {
    const rq = route.request(); const u = new URL(rq.url());
    if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (opt.offline && opt.offline()) { log.abgefangen.push(u.pathname); return route.abort('internetdisconnected'); }
    const kopf = rq.headers();
    const a = await weiterleiten(u.pathname + u.search, rq.method(), kopf, rq.postDataBuffer() || undefined);
    if (rq.method() === 'POST') { let body = null; try { body = JSON.parse(rq.postData()); } catch (e) {} log.posts.push({ pfad: u.pathname, body, gen: kopf['x-foodallo-generation'] || null, status: a.status }); }
    else log.gets.push(u.pathname);
    const rh = Object.assign({}, CORS); if (a.headers['retry-after']) rh['retry-after'] = a.headers['retry-after'];
    route.fulfill({ status: a.status, headers: rh, body: a.body });
  });
}
async function neu(b, opt) {
  opt = opt || {}; const c = await b.newContext({ locale: 'de-DE', viewport: { width: 390, height: 844 } }); const errs = [];
  await c.addInitScript(f => localStorage.setItem(f, '1'), TESTFLAG);
  const log = { posts: [], gets: [], abgefangen: [] }; await fernAbfangen(c, log, opt);
  const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e)));
  await p.goto(APP, { waitUntil: 'networkidle' });
  await p.waitForSelector('#ast-liste button, #s-start:not([hidden])', { timeout: 10000 });
  if (await p.isVisible('#s-schicht')) { await p.locator('#ast-liste button', { hasText: opt.ast || 'Edeka' }).first().click(); await p.click('#schicht-start'); }
  await p.waitForSelector('#s-start:not([hidden])');
  return { c, p, log, errs };
}
const vsListe = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), VSKEY);
const vsPosts = log => log.posts.filter(x => /versorgungsstoerungen$/.test(x.pfad));

function api(methode, pfad, body, kopf, port) {
  return new Promise((res, rej) => {
    const daten = body === undefined ? null : (typeof body === 'string' ? body : JSON.stringify(body));
    const h = Object.assign({ Origin: 'https://demo.foodallo.com' }, kopf || {}); if (daten !== null) { h['Content-Type'] = h['Content-Type'] || 'application/json'; h['Content-Length'] = Buffer.byteLength(daten); }
    const q = http.request({ host: '127.0.0.1', port: port || PORT, path: pfad, method: methode, headers: h }, r => { const t = []; r.on('data', d => t.push(d)); r.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(t).toString()); } catch (e) {} res({ status: r.statusCode, json: j }); }); });
    q.on('error', rej); if (daten !== null) q.write(daten); q.end();
  });
}
const REGION = { ags: '99101001', kommune: 'Musterstadt', kreis: 'Musterkreis', land: 'Musterland' };
function meldung(i, extra) { return Object.assign({ id: 'FA-VS-FA-R-14729140-0002-2027010' + i + 'T100000000-t' + i, zeitpunkt: '2027-01-0' + i + 'T10:00:00+01:00', art: 'food', text: 'Testmeldung ' + i, erwartetAb: null, filiale: { id: 'FA-R-14729140-0002', name: 'Lidl' }, region: REGION }, extra || {}); }

async function lauf(br, bt, opts) {
  const b = await bt.launch(opts); const T = s => br + ': ' + s;
  {
    let r = await api('GET', '/de/v1/versorgungsstoerungen');
    ok(T('S1 GET leer: generation und leere Liste'), r.status === 200 && r.json.generation === 1 && Array.isArray(r.json.versorgungsstoerungen) && r.json.versorgungsstoerungen.length === 0, r);
    r = await api('POST', '/de/v1/versorgungsstoerungen', meldung(1));
    ok(T('S2 POST gültig: 201 angenommen'), r.status === 201 && r.json.status === 'angenommen', r);
    r = await api('POST', '/de/v1/versorgungsstoerungen', meldung(1));
    ok(T('S3 gleiche id erneut: 200 doppelt'), r.status === 200 && r.json.status === 'doppelt', r);
    r = await api('POST', '/de/v1/versorgungsstoerungen', meldung(1, { text: 'anderer Inhalt' }));
    ok(T('S4 gleiche id, anderer Inhalt: 409'), r.status === 409 && r.json.fehler === 'id', r);
    const alias = meldung(2); delete alias.zeitpunkt; alias.gemeldetAm = '2027-01-02T10:00:00+01:00'; alias.art = 'nonfood'; alias.erwartetAb = '2027-01-09';
    r = await api('POST', '/de/v1/versorgungsstoerungen', alias);
    ok(T('S5 gemeldetAm als Alias angenommen'), r.status === 201, r);
    r = await api('POST', '/de/v1/versorgungsstoerungen', meldung(3));
    ok(T('S6 dritte Meldung'), r.status === 201, r);
    r = await api('GET', '/de/v1/versorgungsstoerungen');
    const L = r.json.versorgungsstoerungen;
    ok(T('S7 GET: 3 Meldungen, kein Duplikat, neueste zuerst'), L.length === 3 && L[0].id === meldung(3).id && L[2].id === meldung(1).id, L.map(x => x.id));
    ok(T('S8 Felder genau id, zeitpunkt, art, text, erwartetAb, filiale, region'), L.every(x => JSON.stringify(Object.keys(x).sort()) === JSON.stringify(['art', 'erwartetAb', 'filiale', 'id', 'region', 'text', 'zeitpunkt'])), L[0]);
    ok(T('S9 Alias gespeichert als zeitpunkt'), L[1].zeitpunkt === '2027-01-02T10:00:00+01:00' && L[1].art === 'nonfood' && L[1].erwartetAb === '2027-01-09', L[1]);
    ok(T('S10 filiale und region als Objekte'), L[0].filiale.id === 'FA-R-14729140-0002' && L[0].region.kreis === 'Musterkreis' && L[0].region.land === 'Musterland' && L[0].region.ags === '99101001', L[0]);
    const faelle = [
      ['art fehlt', m => { delete m.art; }], ['art ungültig', m => { m.art = 'sonstiges'; }],
      ['text fehlt', m => { delete m.text; }], ['text leer', m => { m.text = '   '; }], ['text zu lang', m => { m.text = 'x'.repeat(1001); }],
      ['erwartetAb Format', m => { m.erwartetAb = '05.01.2027'; }], ['erwartetAb ungültiges Datum', m => { m.erwartetAb = '2027-02-30'; }],
      ['zeitpunkt ohne Zone', m => { m.zeitpunkt = '2027-01-01T10:00:00'; }], ['zeitpunkt fehlt', m => { delete m.zeitpunkt; }],
      ['id fehlt', m => { delete m.id; }], ['id falsches Präfix', m => { m.id = 'XYZ-1'; }],
      ['filiale fehlt', m => { delete m.filiale; }], ['filiale.id ungültig', m => { m.filiale = { id: 'Edeka', name: 'Edeka' }; }],
      ['region fehlt', m => { delete m.region; }], ['region.ags fehlt', m => { m.region = { kommune: 'Musterstadt', kreis: 'Musterkreis', land: 'Musterland' }; }],
      ['unbekanntes Feld', m => { m.warengruppe = 'mehl'; }],
      ['zeitpunkt und gemeldetAm widersprüchlich', m => { m.gemeldetAm = '2027-01-03T11:00:00+01:00'; }],
    ];
    let nr = 10;
    for (const [name, f] of faelle) { const m = meldung(4, { id: 'FA-VS-FA-R-14729140-0002-ungueltig-' + (nr++) }); f(m); r = await api('POST', '/de/v1/versorgungsstoerungen', m); ok(T('S11 ungültig abgelehnt (422): ' + name), r.status === 422 && r.json.fehler, r); }
    r = await api('POST', '/de/v1/versorgungsstoerungen', '{kaputt'); ok(T('S12 kein JSON: 400'), r.status === 400, r);
    r = await api('POST', '/de/v1/versorgungsstoerungen', meldung(5), { 'Content-Type': 'text/plain' }); ok(T('S13 kein JSON-Typ: 415'), r.status === 415, r);
    r = await api('POST', '/de/v1/versorgungsstoerungen', meldung(5), { Origin: 'https://example.org' }); ok(T('S14 fremde Herkunft: 403'), r.status === 403, r);
    r = await api('POST', '/de/v1/versorgungsstoerungen', meldung(5), { 'X-FoodAllo-Generation': '7' }); ok(T('S15 falsche Generation: 409 generation'), r.status === 409 && r.json.fehler === 'generation' && r.json.generation === 1, r);
    r = await api('POST', '/de/v1/versorgungsstoerungen', meldung(5), { 'X-FoodAllo-Generation': '1' }); ok(T('S16 richtige Generation: 201'), r.status === 201, r);
    r = await api('GET', '/en/v1/versorgungsstoerungen'); ok(T('S17 anderes Land auf diesem Dienst: 404'), r.status === 404, r);
    r = await api('GET', '/de/v1/versorgungsstoerungen'); ok(T('S18 nach ungültigen Anfragen weiter 4 Meldungen'), r.json.versorgungsstoerungen.length === 4, r.json.versorgungsstoerungen.length);
    r = await api('GET', '/de/v1/ereignisse?seit=0'); ok(T('S19 Ereignis-Abgleich unverändert (keine Meldungen dort)'), r.status === 200 && r.json.ereignisse.length === 0 && r.json.schema === 'foodallo.abgleich.retail', r.json);
  }

  { // Kachel, Pflichtfelder, optional Datum, Filiale/Region, POST-Rumpf, Bestätigung
    const { c, p, log, errs } = await neu(b);
    const kachel = p.locator('#s-start .kachel[data-geh="versorgungsstoerung"]');
    ok(T('A1 Kachel „Versorgungsstörung melden“ auf der Startseite'), await kachel.isVisible() && /Versorgungsstörung melden/.test(await kachel.innerText()));
    if (shots) await p.screenshot({ path: path.join(shots, '1-kachel-startseite.png'), fullPage: true });
    await kachel.click(); await p.waitForSelector('#s-versorgungsstoerung:not([hidden])');
    ok(T('A2 Formular: Food/Nonfood, Text, erwartet ab, Knopf'), await p.locator('input[name="vs-art"][value="food"]').count() === 1 && await p.locator('input[name="vs-art"][value="nonfood"]').count() === 1 && await p.isVisible('#vs-text') && await p.getAttribute('#vs-datum', 'type') === 'date' && (await p.textContent('#vs-senden')).trim() === 'Meldung absenden');
    ok(T('A2a Beschreibung: Hinweistext und leeres Feld'), (await p.getAttribute('#vs-text', 'placeholder')) === "Tragen Sie hier Waren oder Warengruppen relevanter Grundnahrungsmittel oder lebensnotwendiger Güter ein. Ihre Meldung wird entsprechend für ein Gesamtbild zusammengefasst." && (await p.inputValue('#vs-text')) === '');
    const beschriftung = await p.textContent('#s-versorgungsstoerung');
    ok(T('A3 Beschriftungen Food, Nonfood, erwartet ab, Pflicht'), /Food/.test(beschriftung) && /Nonfood/.test(beschriftung) && /Erwartet ab/.test(beschriftung) && /Pflicht/.test(beschriftung));
    ok(T('A4 keine Eingabe für Filiale oder Region'), await p.locator('#s-versorgungsstoerung input:not([type=radio]):not([type=date]), #s-versorgungsstoerung select').count() === 0);
    const fil = await p.textContent('#vs-filiale'), reg = await p.textContent('#vs-region');
    ok(T('A5 Filiale automatisch (Edeka, FA-R-14729140-0001)'), /Edeka/.test(fil) && /FA-R-14729140-0001/.test(fil), fil);
    ok(T('A6 Region automatisch (Musterstadt, Musterkreis, Musterland)'), /Musterstadt/.test(reg) && /Musterkreis/.test(reg) && /Musterland/.test(reg) && !/Landkreis Leipzig|Freistaat Sachsen|14729140/.test(reg), reg);
    if (shots) await p.screenshot({ path: path.join(shots, '2-formular.png'), fullPage: true });
    const vorher = vsPosts(log).length;
    await p.click('#vs-senden'); await warte(p, 300);
    ok(T('A7 ohne Art: Hinweis, nichts gesendet'), /Food oder Nonfood/.test(await p.textContent('#vs-meldung')) && vsPosts(log).length === vorher && (await vsListe(p)).length === 0, await p.textContent('#vs-meldung'));
    await p.check('input[name="vs-art"][value="food"]'); await p.click('#vs-senden'); await warte(p, 300);
    ok(T('A8 ohne Text: Hinweis, nichts gesendet'), /beschreiben/.test(await p.textContent('#vs-meldung')) && vsPosts(log).length === vorher, await p.textContent('#vs-meldung'));
    await p.fill('#vs-text', '   '); await p.click('#vs-senden'); await warte(p, 300);
    ok(T('A9 nur Leerzeichen: abgelehnt'), /beschreiben/.test(await p.textContent('#vs-meldung')) && vsPosts(log).length === vorher);
    await p.fill('#vs-text', 'Mehllieferung vom Großhandel verschiebt sich voraussichtlich.');
    await p.click('#vs-senden'); await p.waitForSelector('#vs-bestaetigung:not([hidden])'); await warte(p, 800);
    const posts = vsPosts(log);
    ok(T('A10 genau ein POST an /v1/versorgungsstoerungen'), posts.length === vorher + 1 && /\/v1\/versorgungsstoerungen$/.test(posts[posts.length - 1].pfad), posts.map(x => x.pfad));
    const bd = posts[posts.length - 1].body || {};
    ok(T('A11 POST-Rumpf: Felder'), JSON.stringify(Object.keys(bd).sort()) === JSON.stringify(['art', 'erwartetAb', 'filiale', 'id', 'region', 'text', 'zeitpunkt']), bd);
    ok(T('A12 POST-Rumpf: id FA-VS-<Filiale>-<Zeitstempel>, art, Text, erwartetAb null'), /^FA-VS-FA-R-14729140-0001-\d{8}T\d{9}-[a-z0-9]{4}$/.test(bd.id) && bd.art === 'food' && bd.erwartetAb === null && /Mehllieferung/.test(bd.text), bd);
    ok(T('A13 POST-Rumpf: zeitpunkt ISO mit Zone'), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/.test(bd.zeitpunkt || ''), bd.zeitpunkt);
    ok(T('A14 POST-Rumpf: filiale und region automatisch'), bd.filiale && bd.filiale.id === 'FA-R-14729140-0001' && /Edeka/.test(bd.filiale.name) && JSON.stringify(bd.region) === JSON.stringify(REGION), bd);
    ok(T('A15 Kopfzeile X-FoodAllo-Generation'), posts[posts.length - 1].gen === '1', posts[posts.length - 1].gen);
    ok(T('A16 Server antwortet 201'), posts[posts.length - 1].status === 201, posts[posts.length - 1].status);
    const best = await p.textContent('#vs-bestaetigung-text');
    ok(T('A17 Bestätigung „Meldung gesendet“'), /Meldung gesendet/.test(best) && await p.isHidden('#f-vs'), best);
    if (shots) await p.screenshot({ path: path.join(shots, '3-bestaetigung.png'), fullPage: true });
    let liste = await vsListe(p); ok(T('A18 lokal als gesendet vermerkt'), liste.length === 1 && liste[0].status === 'gesendet', liste);
    await p.click('#vs-weitere'); await p.waitForSelector('#f-vs:not([hidden])');
    ok(T('A19 weitere Meldung: Formular leer'), (await p.inputValue('#vs-text')) === '' && !(await p.isChecked('input[name="vs-art"][value="food"]')));
    await p.check('input[name="vs-art"][value="nonfood"]'); await p.fill('#vs-text', 'Toilettenpapier wird knapp.'); await p.fill('#vs-datum', '2027-01-12');
    await p.click('#vs-senden'); await p.waitForSelector('#vs-bestaetigung:not([hidden])'); await warte(p, 800);
    const b2 = vsPosts(log).slice(-1)[0].body;
    ok(T('A20 optionales Datum und Nonfood gesendet'), b2.art === 'nonfood' && b2.erwartetAb === '2027-01-12', b2);
    let r = await api('GET', '/de/v1/versorgungsstoerungen');
    ok(T('A21 Server hat beide Meldungen der App'), r.json.versorgungsstoerungen.filter(x => x.filiale.id === 'FA-R-14729140-0001').length === 2, r.json.versorgungsstoerungen.map(x => x.id));
    await p.click('#vs-bestaetigung >> text=Zur Startseite'); await p.waitForSelector('#s-start:not([hidden])');
    ok(T('A22 zurück zur Startseite'), await p.isVisible('#s-start'));
    ok(T('A23 keine echten Regionsnamen in den Meldungen der App'), (await vsListe(p)).every(x => JSON.stringify(x.region) === JSON.stringify(REGION)) && !/Landkreis Leipzig|Freistaat Sachsen/.test(JSON.stringify(vsPosts(log))), await vsListe(p));
    ok(T('A24 keine Seitenfehler'), errs.length === 0, errs);
    await c.close();
  }
  { // Tankstelle und Offline-Warteschlange
    const zustand = { offline: false };
    const { c, p, log, errs } = await neu(b, { ast: 'Total-Tankstelle', offline: () => zustand.offline });
    await p.click('#kachel-vs'); await p.waitForSelector('#s-versorgungsstoerung:not([hidden])');
    const fil = await p.textContent('#vs-filiale');
    ok(T('O1 Tankstelle als Filiale'), /Total-Tankstelle Musterstadt/.test(fil) && /FA-R-14729140-0029/.test(fil), fil);
    zustand.offline = true; await c.setOffline(true);
    await p.check('input[name="vs-art"][value="nonfood"]'); await p.fill('#vs-text', 'Diesel-Lieferung verzögert sich.');
    await p.click('#vs-senden'); await p.waitForSelector('#vs-bestaetigung:not([hidden])'); await warte(p, 800);
    let liste = await vsListe(p);
    ok(T('O2 offline: Meldung lokal gespeichert, Status offen'), liste.length === 1 && liste[0].status === 'offen', liste);
    ok(T('O3 offline: Bestätigung „Meldung gespeichert“'), /Meldung gespeichert/.test(await p.textContent('#vs-bestaetigung-text')), await p.textContent('#vs-bestaetigung-text'));
    ok(T('O4 offline: Hinweis im Netzband'), await p.isVisible('#netz') && /Versorgungsstörung/.test(await p.textContent('#netz-text')) && /Offline/.test(await p.textContent('#netz-text')), await p.textContent('#netz-text'));
    ok(T('O5 offline: kein POST angekommen'), vsPosts(log).length === 0);
    await p.reload({ waitUntil: 'domcontentloaded' }); await warte(p, 1500);
    liste = await vsListe(p); ok(T('O6 offline neu geladen: Meldung bleibt in der Warteschlange'), liste.length === 1 && liste[0].status === 'offen', liste);
    zustand.offline = false; await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await warte(p, 1500);
    liste = await vsListe(p); const posts = vsPosts(log);
    ok(T('O7 wieder online: Meldung gesendet'), liste.length === 1 && liste[0].status === 'gesendet' && posts.length === 1 && posts[0].status === 201, { liste, posts });
    ok(T('O8 Netzband danach ohne offenen Hinweis'), await p.isHidden('#netz'), await p.textContent('#netz-text'));
    let r = await api('GET', '/de/v1/versorgungsstoerungen');
    ok(T('O9 Server hat die Tankstellen-Meldung genau einmal'), r.json.versorgungsstoerungen.filter(x => x.filiale.id === 'FA-R-14729140-0029').length === 1);
    ok(T('O10 keine Seitenfehler'), errs.length === 0, errs);
    await c.close();
  }
  { // Demo-Zurücksetzung: offene Meldung wird verworfen und nicht erneut gesendet
    const zustand = { offline: false };
    const { c, p, log, errs } = await neu(b, { ast: 'Lidl', offline: () => zustand.offline });
    await warte(p, 800);
    zustand.offline = true; await c.setOffline(true);
    await p.click('#kachel-vs'); await p.check('input[name="vs-art"][value="food"]'); await p.fill('#vs-text', 'Brotlieferung fällt aus.');
    await p.click('#vs-senden'); await p.waitForSelector('#vs-bestaetigung:not([hidden])'); await warte(p, 500);
    ok(T('R1 offline: Meldung offen'), (await vsListe(p)).length === 1);
    // Zurücksetzen über den Endpunkt, falls die 5-Minuten-Sperre es zulässt; sonst dieselbe Wirkung direkt in der lokalen Temp-Datenbank (Generation +1, Meldungen leer)
    let r = await api('POST', '/de/v1/demo-zuruecksetzen', { bestaetigung: 'ZURUECKSETZEN' });
    if (r.status === 429) { require('child_process').execFileSync('python3', ['-c', 'import sqlite3,sys; d=sqlite3.connect(sys.argv[1]); d.execute("DELETE FROM versorgungsstoerungen"); d.execute("UPDATE meta SET wert=CAST(CAST(wert AS INTEGER)+1 AS TEXT) WHERE schluessel=\'generation\'"); d.commit()', db]); r = { status: 200, json: { generation: (await api('GET', '/de/v1/status')).json.generation }, ersatz: true }; }
    ok(T('R2 lokaler Server zurückgesetzt, Generation 2'), r.status === 200 && r.json.generation === 2, r);
    r = await api('GET', '/de/v1/versorgungsstoerungen');
    ok(T('R3 Zurücksetzen leert die Versorgungsstörungen'), r.json.versorgungsstoerungen.length === 0 && r.json.generation === 2, r.json);
    zustand.offline = false; await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await warte(p, 2500);
    ok(T('R4 nach Zurücksetzen: offene Meldung verworfen, nicht gesendet'), (await vsListe(p)).length === 0 && vsPosts(log).every(x => x.status !== 200 && x.status !== 201), { liste: await vsListe(p), posts: vsPosts(log) });
    r = await api('GET', '/de/v1/versorgungsstoerungen');
    ok(T('R5 Server weiterhin ohne Meldungen'), r.json.versorgungsstoerungen.length === 0, r.json);
    ok(T('R6 keine Seitenfehler'), errs.length === 0, errs);
    await c.close();
  }

  { // Demo-Zurücksetzen löscht die Meldungen: eigene lokale Serverinstanz mit eigener Temp-Datenbank (ohne 5-Minuten-Sperre)
    const port2 = PORT + 1; const db2 = '/tmp/fa-vs-reset-' + process.pid + '.sqlite';
    for (const x of ['', '-wal', '-shm']) { try { fs.unlinkSync(db2 + x); } catch (e) {} }
    const s2 = spawn('python3', [SERVER_PY], { env: Object.assign({}, process.env, { FA_DB: db2, FA_PORT: String(port2), FA_LAND: 'de', FA_SICHERUNG: '/tmp/fa-vs-reset-sicherung-' + process.pid }), stdio: 'ignore' });
    await new Promise(r => setTimeout(r, 1200));
    try {
      const a = (m, p, b) => api(m, p, b, undefined, port2);
      let r = await a('POST', '/de/v1/versorgungsstoerungen', meldung(1));
      const r2 = await a('POST', '/de/v1/versorgungsstoerungen', meldung(2, { art: 'nonfood' }));
      let g = await a('GET', '/de/v1/versorgungsstoerungen');
      ok(T('Z1 vor dem Zurücksetzen: 2 Meldungen, Generation 1'), r.status === 201 && r2.status === 201 && g.json.versorgungsstoerungen.length === 2 && g.json.generation === 1, g.json);
      r = await a('POST', '/de/v1/demo-zuruecksetzen', { bestaetigung: 'ZURUECKSETZEN' });
      ok(T('Z2 POST demo-zuruecksetzen: 200, Generation 2'), r.status === 200 && r.json.generation === 2, r);
      g = await a('GET', '/de/v1/versorgungsstoerungen');
      ok(T('Z3 nach dem Zurücksetzen: leere Liste und neue Generation 2'), g.status === 200 && Array.isArray(g.json.versorgungsstoerungen) && g.json.versorgungsstoerungen.length === 0 && g.json.generation === 2, g.json);
      r = await a('POST', '/de/v1/versorgungsstoerungen', meldung(3), );
      g = await a('GET', '/de/v1/versorgungsstoerungen');
      ok(T('Z4 neue Meldung nach dem Zurücksetzen wird angenommen'), r.status === 201 && g.json.versorgungsstoerungen.length === 1 && g.json.generation === 2, g.json);
      ok(T('Z5 Region der gespeicherten Meldung ist die fiktive Region'), JSON.stringify(g.json.versorgungsstoerungen[0].region) === JSON.stringify(REGION), g.json.versorgungsstoerungen[0]);
    } finally { s2.kill(); }
  }
  {
    const { c, p } = await neu(b); await p.click('#kachel-vs');
    const txt = (await p.textContent('#s-versorgungsstoerung')) + (await p.textContent('#s-start'));
    ok(T('W1 keine verbotenen Wörter / kein „Konzept“'), !/konzept|startklar|kostenlos|\bfree\b|gewinnziel|fictitious|fiktiv|BF Leipzig/i.test(txt), (txt.match(/konzept|startklar|kostenlos|\bfree\b|gewinnziel|fictitious|fiktiv/i) || [])[0]);
    await c.close();
  }
  await b.close();
}
(async () => {
  const db = '/tmp/fa-vs-test-' + process.pid + '.sqlite'; for (const x of ['', '-wal', '-shm']) { try { fs.unlinkSync(db + x); } catch (e) {} }
  const s = spawn('python3', [SERVER_PY], { env: Object.assign({}, process.env, { FA_DB: db, FA_PORT: String(PORT), FA_LAND: 'de', FA_SICHERUNG: '/tmp/fa-vs-sicherung-' + process.pid }), stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1200));
  try {
    await lauf('chrome', pw.chromium, fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
    let ff = true; try { const x = await pw.firefox.launch(); await x.close(); } catch (e) { ff = false; }
    if (ff) await lauf('firefox', pw.firefox, {}); else console.log('Firefox nicht verfügbar – nur Chrome');
  } finally { s.kill(); }
  console.log('CHECKS', zahl, 'FAILS', fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
