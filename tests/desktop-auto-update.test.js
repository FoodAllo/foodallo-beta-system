// E2E: die Desktopversion aktualisiert sich selbst (ohne Neuladen) aus dem gemeinsamen Abgleich.
// Aufruf: node tests/desktop-auto-update.test.js <basis-url http(s) der Apps, ohne /beta> <ausgabeordner> [label]
// Lokale Instanz des Servercodes (python3 abgleich_server.py, Port 8799). Die Seiten werden unter BEIDEN Orten geprüft, an denen sie
// laufen: https://foodallo.github.io/foodallo-beta-system/ (andere Herkunft) und https://128-140-40-181.sslip.io/ (gleicher Ursprung);
// Seiten und Schnittstelle werden per Route auf die lokalen Quellen gelegt. Es wird NIE auf den echten Demo-Server geschrieben.
const pw = require('playwright'); const fs = require('fs'); const { spawn } = require('child_process');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || '.'; const label = process.argv[4] || 'autoupdate';
fs.mkdirSync(out, { recursive: true }); let fail = 0; const res = [];
const HOST = '128-140-40-181.sslip.io', GH = 'https://foodallo.github.io'; const PORT = String(20000 + (process.pid % 20000)); const LOKAL = 'http://127.0.0.1:' + PORT; /* eigener Port je Lauf, keine Kollision mit anderen Tests */
function ok(name, pass, info) { res.push({ name, pass, info: info || '' }); console.log(pass ? 'OK  ' : 'FAIL', name, pass ? '' : (info || '')); if (!pass) fail++; }
const n = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let srv = null, db = null;
async function serverStart(neueDb) {
  if (srv) { srv.kill(); await new Promise(r => srv.once('exit', r)); }
  if (neueDb) db = `/tmp/fa-auto-${process.pid}-${Date.now()}.sqlite`;
  srv = spawn('python3', ['/workspace/foodallo/demo-server/abgleich_server.py'], { env: { ...process.env, FA_DB: db, FA_PORT: PORT }, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { if ((await fetch(LOKAL + '/v1/status')).ok) return; } catch (e) { /* noch nicht bereit */ } await sleep(250); }
  throw new Error('lokaler Server startet nicht');
}
async function post(eintraege) {
  const r = await fetch(LOKAL + '/v1/ereignisse', { method: 'POST', headers: { Origin: GH, 'Content-Type': 'application/json' }, body: JSON.stringify({ schema: 'foodallo.abgleich.retail', version: 1, ereignisse: eintraege }) });
  return { status: r.status, json: await r.json() };
}
function ev(id, mo, zeit, artikel, menge, einheit, hh) {
  const m8 = mo.replace(/-/g, ''); hh = hh || '000123';
  return { ereignis_id: id, typ: 'ausgabe', zeit: mo + 'T' + zeit + ':00+01:00', ausgabestelle_id: 'FA-R-14729140-0003', kasse: 1, quelle: 'retail', buchung_id: 'FA-X-' + id, gutschein_id: 'FA-V-' + m8 + '-' + hh, rezept_id: null,
    papierkarte_id: null, haushalt_id: 'FA-HH-14729140-' + hh, periode_id: 'FA-PER-' + m8, weg: 'gutschein', positionen: [{ artikel_id: artikel, menge, einheit }], demo: false };
}
// Klick auf die Meier-Zeile: erst sichtbar, dann zwei gleiche Positionen nacheinander (stabil), dann klicken; bei Neuaufbau der Tabelle erneut versuchen
async function zeileKlick(loc) {
  for (let v = 0; v < 5; v++) {
    try {
      await loc.waitFor({ state: 'visible', timeout: 10000 });
      let vorher = JSON.stringify(await loc.boundingBox());
      for (let i = 0; i < 10; i++) { await sleep(150); const jetzt = JSON.stringify(await loc.boundingBox()); if (jetzt === vorher && jetzt !== 'null') break; vorher = jetzt; }
      await loc.click({ timeout: 10000 }); return;
    } catch (e) { await sleep(300); }
  }
  await loc.click({ timeout: 10000 });
}
async function warte(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(200); } return false; }

(async () => {
  for (const [br, bt, opts] of [['chrome', pw.chromium, fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {}], ['firefox', pw.firefox, {}]]) {
    const b = await bt.launch(opts);
    for (const ort of ['github', 'sslip', 'demo', 'demo-de']) {
      const T = `${br}/${ort}`; await serverStart(true);
      const ORTE = { github: GH + '/foodallo-beta-system/beta/desktop/', sslip: 'https://' + HOST + '/beta/desktop/', demo: 'https://demo.foodallo.com/beta/desktop/', 'demo-de': 'https://demo.foodallo.com/de/beta/desktop/' };
      const seitenUrl = ORTE[ort];
      const c = await b.newContext({ locale: 'de-DE', viewport: { width: 1366, height: 900 } }); const errs = []; const apiAnfragen = []; let modus = 'normal'; let laufend = 0;
      await c.addInitScript(() => { localStorage.setItem('foodallo.abgleich.server.test', '1'); localStorage.setItem('foodallo.abgleich.server.takt', '1000'); window.print = function () {}; });
      await c.route(/^https:\/\/(foodallo\.github\.io|128-140-40-181\.sslip\.io|demo\.foodallo\.com)\//, async route => {
        const u = new URL(route.request().url());
        if ((u.hostname === HOST || u.hostname === 'demo.foodallo.com') && u.pathname.startsWith('/v1/')) {
          const eintrag = { t: Date.now(), pfad: u.pathname, herkunft: route.request().headers()['origin'] || null, status: null }; apiAnfragen.push(eintrag);
          laufend++;
          try {
            if (modus === 'offline') { eintrag.status = 'abgebrochen'; return await route.abort('connectionrefused'); }
            if (modus === 'fehler') { await route.fulfill({ status: 500, body: '{}', headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } }); eintrag.status = 500; return; }
            const r = await fetch(LOKAL + u.pathname + u.search); const body = await r.text();
            await route.fulfill({ status: r.status, body, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } }); eintrag.status = r.status;
          } catch (e) { /* Seite schon geschlossen */ } finally { laufend--; }
          return;
        }
        const pfad = u.pathname.replace(/^\/(foodallo-beta-system|de|en)(?=\/)/, ''); const r = await fetch(base + pfad + u.search); const body = Buffer.from(await r.arrayBuffer());
        try { await route.fulfill({ status: r.status, body, headers: { 'content-type': r.headers.get('content-type') || 'text/plain' } }); } catch (e) { /* Seite schon geschlossen */ }
      });
      const d = await c.newPage(); d.on('pageerror', e => errs.push(String(e)));
      await d.goto(seitenUrl, { waitUntil: 'networkidle' }); await d.fill('#kennung', 'sachbearbeitung1'); await d.click('#btn-anmelden');
      await d.evaluate(() => { window.__nichtNeuGeladen = 1; });
      const kopf = async () => n(await d.textContent('#kopf-abgleich')); const zust = () => d.getAttribute('#kopf-abgleich', 'data-zustand');
      ok(`${T}: Kopfzeile zeigt „verbunden“ mit Uhrzeit`, await warte(async () => /Abgleich: verbunden · zuletzt \d\d:\d\d:\d\d Uhr/.test(await kopf()), 5000), await kopf());
      const info = await d.evaluate(() => window.FOODALLO_ABGLEICH.server());
      ok(`${T}: richtiger Ort (${ort === 'github' ? 'andere Herkunft' : 'gleicher Ursprung, relative Adresse'})`, info.ort === (ort === 'github' ? 'github.io' : 'gleicher Ursprung') && info.aktiv, JSON.stringify(info));
      await d.click('nav.reiter a[data-view="karten"]');
      const meierZeile = d.locator('#karten-tabelle tr[data-haushalt="FA-HH-14729140-000123"][data-art="regulaer"]'); await zeileKlick(meierZeile);
      const karte = async () => n(await d.innerText('.kartenblatt').catch(() => ''));
      const tabelle = n(await d.innerText('#karten-tabelle'));
      ok(`${T}: Müller „Karte nach abgeschlossener Prüfung“, Meier und Becker mit Karte`, /Müller[^|]*Karte nach abgeschlossener Prüfung/.test(tabelle) && /Haushalt Becker.*zu drucken/.test(tabelle) && /Haushalt Meier.*Karte in der App/.test(tabelle), tabelle.slice(0, 500));
      let k0 = await karte(); const zeit0 = (await kopf()).match(/zuletzt (\d\d:\d\d:\d\d)/)[1];
      ok(`${T}: Meier vor der Einlösung: Weizenmehl 8 / 0 / 8 kg`, /Weizenmehl 8 kg 0 kg 8 kg/.test(k0), k0.slice(0, 500));
      const mo = await d.evaluate(() => window.FOODALLO_WOCHE.montag);
      // 1) Server bekommt ein Ereignis -> Desktop aktualisiert ohne Neuladen, neue Synchronzeit
      await sleep(1100); const p1 = await post([ev('FA-E-auto-1', mo, '10:00', 'wheat_flour', 3, 'kg')]);
      ok(`${T}: lokaler Server nimmt das Ereignis an`, p1.status === 200 && p1.json.angenommen.length === 1, JSON.stringify(p1.json));
      ok(`${T}: Karte wird ohne Neuladen aktualisiert (Weizenmehl 8 / 3 / 5 kg)`, await warte(async () => /Weizenmehl 8 kg 3 kg 5 kg/.test(await karte()), 6000), (await karte()).slice(0, 500));
      ok(`${T}: Seite wurde nicht neu geladen`, await d.evaluate(() => window.__nichtNeuGeladen === 1));
      const zeit1 = (await kopf()).match(/zuletzt (\d\d:\d\d:\d\d)/)[1];
      ok(`${T}: Synchronzeit in der Kopfzeile hat sich erneuert (${zeit0} -> ${zeit1})`, zeit1 > zeit0, zeit0 + ' ' + zeit1);
      await d.screenshot({ path: `${out}/${label}-${br}-${ort}-1-karte-aktualisiert.png`, fullPage: true });
      // 2) Druckformat bleibt, Karte bleibt offen
      await d.selectOption('#kformat', 'a6'); await post([ev('FA-E-auto-2', mo, '10:05', 'rice', 1, 'kg')]);
      ok(`${T}: weitere Einlösung kommt an, gewähltes Druckformat A6 und offene Karte bleiben`, await warte(async () => /Reis 4,8 kg 1 kg 3,8 kg/.test(await karte()), 6000) && await d.inputValue('#kformat') === 'a6' && (await karte()).includes('FA-PK-14729140-000123-07'), (await karte()).slice(0, 400));
      // 3) Tippen im Suchfeld wird nicht unterbrochen
      await d.click('nav.reiter a[data-view="haushalte"]'); await d.waitForSelector('#hh-suche'); await d.focus('#hh-suche'); await d.keyboard.type('Mei');
      await post([ev('FA-E-auto-3', mo, '10:06', 'oil', 0.5, 'L')]); await sleep(3200);
      ok(`${T}: beim Tippen im Suchfeld bleiben Eingabe und Fokus erhalten`, await d.evaluate(() => document.activeElement && document.activeElement.id === 'hh-suche' && document.activeElement.value === 'Mei'));
      await d.click('h1, h2, .seitentitel').catch(() => {}); await d.evaluate(() => document.activeElement && document.activeElement.blur());
      ok(`${T}: nach dem Verlassen des Feldes ist die neue Einlösung sichtbar (Speiseöl in „abgeholt am …“)`, await warte(async () => /abgeholt am[^|]*Speiseöl/.test(n(await d.textContent('#inhalt'))), 6000), n(await d.textContent('#inhalt')).slice(0, 300));
      // 4) Verstecktes Tab: keine Abfragen
      await d.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
      await sleep(500); const a0 = apiAnfragen.length; await sleep(3500);
      ok(`${T}: bei verstecktem Tab ruht die Abfrage (0 Anfragen in 3,5 s bei Takt 1 s)`, apiAnfragen.length === a0, String(apiAnfragen.length - a0));
      await warte(async () => laufend === 0, 5000); /* laufende Anfrage aus der Ruhephase abwarten */
      await d.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); const a1 = apiAnfragen.length;
      ok(`${T}: beim Sichtbarwerden sofort wieder eine Abfrage`, await warte(async () => apiAnfragen.length > a1, 10000));
      const takt = await d.evaluate(() => new Promise(r => { const v = window.FOODALLO_ABGLEICH.server().takt; r(v); }));
      ok(`${T}: Takt nur im Test verkürzt (${takt} ms); Standard 12 s steht im Code`, takt === 1000 && /TAKT = 12000/.test(fs.readFileSync(`${__dirname}/../beta/desktop/assets/abgleich.js`, 'utf8')));
      ok(`${T}: Abfragen nur an /v1/status und /v1/ereignisse`, apiAnfragen.every(a => /^\/v1\/(status|ereignisse)$/.test(a.pfad)));
      // 5) Offline -> Fehler -> wieder verbunden
      modus = 'offline'; ok(`${T}: Server weg: Kopfzeile „offline, nur dieser Browser“`, await warte(async () => /Abgleich: offline, nur dieser Browser/.test(await kopf()), 10000), await kopf());
      await d.screenshot({ path: `${out}/${label}-${br}-${ort}-2-offline.png` });
      modus = 'fehler'; const f0 = apiAnfragen.length;
      const beantwortet = await warte(async () => apiAnfragen.slice(f0).some(a => a.status === 500), 15000); /* erst wenn die Route wirklich mit 500 geantwortet hat */
      ok(`${T}: Server antwortet 500: Kopfzeile „Fehler (HTTP 500)“`, beantwortet && await warte(async () => /Abgleich: Fehler \(HTTP 500\)/.test(await kopf()), 10000), (beantwortet ? '' : 'keine mit 500 beantwortete Anfrage; ') + await kopf());
      await d.screenshot({ path: `${out}/${label}-${br}-${ort}-3-fehler.png` });
      modus = 'normal'; ok(`${T}: Server wieder da: Kopfzeile „verbunden“`, await warte(async () => /Abgleich: verbunden/.test(await kopf()), 10000), await kopf());
      // 6) Zurücksetzen der Datenbank auf dem Server wird erkannt
      await d.click('nav.reiter a[data-view="karten"]'); await zeileKlick(meierZeile);
      await serverStart(true); await post([ev('FA-E-neu-1', mo, '11:00', 'wheat_flour', 1, 'kg')]);
      ok(`${T}: nach Datenbank-Reset zeigt die Karte nur noch den neuen Stand (Weizenmehl 8 / 1 / 7 kg, Reis wieder frei)`, await warte(async () => { const t = await karte(); return /Weizenmehl 8 kg 1 kg 7 kg/.test(t) && /Reis 4,8 kg 0 kg 4,8 kg/.test(t); }, 6000), (await karte()).slice(0, 400));
      ok(`${T}: keine Seitenfehler`, errs.length === 0, errs.join(' || ')); await c.close();
    }
    await b.close();
  }
  if (srv) srv.kill();
  fs.writeFileSync(`${out}/${label}-ergebnis.json`, JSON.stringify({ base, fail, res }, null, 1)); console.log('FAILS', fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); if (srv) srv.kill(); process.exit(1); });
