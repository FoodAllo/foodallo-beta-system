// E2E: Zusatzkarte Trinkwasser (Meier FA-PK-14729140-000068-75, 56 L; Schulze FA-PK-14729140-000066-81, 28 L) getrennt von der Lebensmittelkarte.
// Aufruf: node tests/desktop-trinkwasser.test.js <basis-url> <ausgabeordner> [label]
// Einlösungen kommen über den Abgleich im selben Browser (localStorage, ohne Demo-Server: Aufrufe an den Demo-Server werden abgebrochen).
// Nie Schreibzugriff auf den echten Demo-Server.
const pw = require('playwright'); const fs = require('fs'); const { execFileSync } = require('child_process');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || '.'; const label = process.argv[4] || 'trinkwasser';
fs.mkdirSync(out, { recursive: true }); let fail = 0; const res = [];
function ok(name, pass, info) { res.push({ name, pass, info: info || '' }); console.log(pass ? 'OK  ' : 'FAIL', name, pass ? '' : (info || '')); if (!pass) fail++; }
const n = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const KEY = 'foodallo.abgleich.retail.v1';
const F = {
  meier: { hh: 'FA-HH-14729140-000123', reg: { gs: '000229', pk: 'FA-PK-14729140-000123' }, wasser: { gs: '000227', pk: 'FA-PK-14729140-000068', menge: 56 } },
  schulze: { hh: 'FA-HH-14729140-000124', reg: { gs: '000230', pk: 'FA-PK-14729140-000067' }, wasser: { gs: '000228', pk: 'FA-PK-14729140-000066', menge: 28 } },
};
let z = 0;
function ev(fam, karte, zeit, artikel, menge, einheit, opt) {
  const f = F[fam], m8 = global.MO, k = f[karte]; z++;
  return Object.assign({ ereignis_id: 'FA-E-wasser-' + z, typ: 'ausgabe', zeit: global.MOISO + 'T' + zeit + ':00+01:00', ausgabestelle_id: 'FA-R-14729140-0003', kasse: 1, quelle: 'retail',
    buchung_id: 'FA-X-wasser-' + z, gutschein_id: 'FA-V-' + m8 + '-' + k.gs, rezept_id: null, papierkarte_id: k.pk, haushalt_id: f.hh, periode_id: 'FA-PER-' + m8,
    weg: 'lebensmittelkarte', positionen: [{ artikel_id: artikel, menge, einheit }], demo: false }, opt || {});
}
async function setze(d, liste) {
  await d.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ schema: 'foodallo.abgleich.retail', version: 1, ereignisse: liste })]);
  await d.waitForTimeout(700);
}
async function karte(d, fam, art) {
  await d.locator(`#karten-tabelle tr[data-haushalt="${F[fam].hh}"][data-art="${art}"]`).click(); await d.waitForTimeout(300);
  return n(await d.innerText('.kartenblatt'));
}
async function druck(d, br, datei) {
  await d.emulateMedia({ media: 'print' });
  if (br === 'chrome') { await d.pdf({ path: datei, preferCSSPageSize: true, printBackground: true });
    const t = execFileSync('pdftotext', ['-layout', datei, '-']).toString(); await d.emulateMedia({ media: 'screen' }); return n(t); }
  const t = await d.evaluate(() => document.querySelector('.druckbereich').innerText); await d.emulateMedia({ media: 'screen' }); return n(t);
}
(async () => {
  for (const [br, bt, opts] of [['chrome', pw.chromium, fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {}], ['firefox', pw.firefox, {}]]) {
    const b = await bt.launch(opts); const c = await b.newContext({ locale: 'de-DE', viewport: { width: 1366, height: 900 } }); const errs = [];
    await c.addInitScript(() => { window.print = function () {}; }); await c.route('https://128-140-40-181.sslip.io/**', x => x.abort());
    const d = await c.newPage(); d.on('pageerror', e => errs.push(String(e)));
    await d.goto(base + '/beta/desktop/', { waitUntil: 'networkidle' }); await d.fill('#kennung', 'sachbearbeitung1'); await d.click('#btn-anmelden');
    global.MOISO = await d.evaluate(() => window.FOODALLO_WOCHE.montag); global.MO = global.MOISO.replace(/-/g, '');
    await d.click('nav.reiter a[data-view="karten"]');
    const liste = n(await d.innerText('#karten-tabelle'));
    ok(`${br}: Kartenliste: Meier und Schulze je Lebensmittelkarte und eigene Zusatzkarte Trinkwasser`, (liste.match(/Zusatzkarte Trinkwasser/g) || []).length === 2 && /Haushalt Meier.*Zusatzkarte Trinkwasser 56 Liter Trinkwasser/.test(liste) && /Haushalt Schulze.*Zusatzkarte Trinkwasser 28 Liter Trinkwasser/.test(liste), liste.slice(0, 700));
    let t = await karte(d, 'meier', 'stoerung');
    ok(`${br}: Meier Zusatzkarte: Titel „Zusatzkarte Trinkwasser“, Nummer FA-PK-14729140-000068-75, Strichcode, 56 / 0 / 56 Liter`, /Zusatzkarte Trinkwasser/.test(t) && t.includes('FA-PK-14729140-000068-75') && t.includes('FAPK1472914000006875') && /Trinkwasser 56 Liter 0 Liter 56 Liter/.test(t), t.slice(0, 500));
    t = await karte(d, 'schulze', 'stoerung');
    ok(`${br}: Schulze Zusatzkarte: Nummer FA-PK-14729140-000066-81, 28 / 0 / 28 Liter`, /Zusatzkarte Trinkwasser/.test(t) && t.includes('FA-PK-14729140-000066-81') && /Trinkwasser 28 Liter 0 Liter 28 Liter/.test(t), t.slice(0, 500));

    // 1) Trinkwasser Meier ganz eingelöst: Zusatzkarte „alles abgeholt“, Lebensmittelkarte unverändert
    const wM = ev('meier', 'wasser', '10:00', 'water', 56, 'L');
    await setze(d, [wM]);
    t = await karte(d, 'meier', 'stoerung');
    ok(`${br}: Meier Trinkwasser 56 L eingelöst: Zusatzkarte 56 / 56 / 0 Liter, „alles abgeholt“, letzte Abholung 10:00`, /Trinkwasser 56 Liter 56 Liter 0 Liter/.test(t) && /Für diese Woche ist alles abgeholt/.test(t) && /Letzte Abholung: \d\d\.\d\d\.\d{4}, 10:00 Uhr/.test(t), t.slice(0, 600));
    await d.screenshot({ path: `${out}/${label}-${br}-meier-zusatzkarte-alles.png`, fullPage: true });
    let p = await druck(d, br, `${out}/${label}-${br}-meier-zusatzkarte-a4.pdf`);
    ok(`${br}: Druck Zusatzkarte Meier zeigt 56 / 56 / 0 Liter`, /Trinkwasser 56 Liter 56 Liter 0 Liter/.test(p), p.slice(0, 500));
    t = await karte(d, 'meier', 'regulaer');
    ok(`${br}: Lebensmittelkarte Meier unberührt (Weizenmehl 8 / 0 / 8, kein „alles abgeholt“, letzte Abholung noch keine)`, /Weizenmehl 8 kg 0 kg 8 kg/.test(t) && /Reis 4,8 kg 0 kg 4,8 kg/.test(t) && !/alles abgeholt/.test(t) && /Letzte Abholung: noch keine/.test(t), t.slice(0, 600));

    // 2) Lebensmittelkarte Meier: Weizenmehl 3 kg; Zusatzkarte bleibt bei 0 Liter Rest
    const rM = ev('meier', 'reg', '10:30', 'wheat_flour', 3, 'kg');
    await setze(d, [wM, rM]);
    t = await karte(d, 'meier', 'regulaer');
    ok(`${br}: Lebensmittelkarte Meier nach 3 kg Weizenmehl: 8 / 3 / 5, letzte Abholung 10:30`, /Weizenmehl 8 kg 3 kg 5 kg/.test(t) && /Letzte Abholung: \d\d\.\d\d\.\d{4}, 10:30 Uhr/.test(t), t.slice(0, 600));
    t = await karte(d, 'meier', 'stoerung');
    ok(`${br}: Zusatzkarte Meier weiter 56 / 56 / 0, letzte Abholung bleibt 10:00 (nicht die Lebensmittel-Einlösung 10:30)`, /Trinkwasser 56 Liter 56 Liter 0 Liter/.test(t) && /Letzte Abholung: \d\d\.\d\d\.\d{4}, 10:00 Uhr/.test(t), t.slice(0, 600));

    // 3) Schulze: Trinkwasser 10 L teilweise, Lebensmittelkarte unberührt; dann Lebensmittelkarte voll, Zusatzkarte bleibt
    const wS = ev('schulze', 'wasser', '11:00', 'water', 10, 'L');
    await setze(d, [wM, rM, wS]);
    t = await karte(d, 'schulze', 'stoerung');
    ok(`${br}: Schulze Trinkwasser 10 L: Zusatzkarte 28 / 10 / 18 Liter, nicht „alles abgeholt“`, /Trinkwasser 28 Liter 10 Liter 18 Liter/.test(t) && !/alles abgeholt/.test(t), t.slice(0, 600));
    t = await karte(d, 'schulze', 'regulaer');
    ok(`${br}: Lebensmittelkarte Schulze unberührt (Weizenmehl 4 / 0 / 4, letzte Abholung noch keine)`, /Weizenmehl 4 kg 0 kg 4 kg/.test(t) && /Letzte Abholung: noch keine/.test(t), t.slice(0, 600));
    const rS = [ev('schulze', 'reg', '11:30', 'wheat_flour', 4, 'kg'), ev('schulze', 'reg', '11:31', 'rice', 2.4, 'kg'), ev('schulze', 'reg', '11:32', 'oil', 0.7, 'L'), ev('schulze', 'reg', '11:33', 'toilet_paper', 2, 'rolle')];
    await setze(d, [wM, rM, wS].concat(rS));
    t = await karte(d, 'schulze', 'regulaer');
    ok(`${br}: Lebensmittelkarte Schulze voll: „alles abgeholt“`, /Für diese Woche ist alles abgeholt/.test(t), t.slice(0, 600));
    t = await karte(d, 'schulze', 'stoerung');
    ok(`${br}: Zusatzkarte Schulze weiter 28 / 10 / 18 Liter, kein „alles abgeholt“`, /Trinkwasser 28 Liter 10 Liter 18 Liter/.test(t) && !/alles abgeholt/.test(t), t.slice(0, 600));

    // 4) Eintrag ohne Gutschein/Karte, nur Haushalt und Trinkwasser -> Zusatzkarte
    const ohne = ev('schulze', 'wasser', '12:00', 'water', 5, 'L', { gutschein_id: null, papierkarte_id: null });
    await setze(d, [wS, ohne]);
    t = await karte(d, 'schulze', 'stoerung');
    ok(`${br}: Eintrag nur mit Haushalt und Trinkwasser zählt zur Zusatzkarte (28 / 15 / 13)`, /Trinkwasser 28 Liter 15 Liter 13 Liter/.test(t), t.slice(0, 600));
    t = await karte(d, 'schulze', 'regulaer');
    ok(`${br}: … und nicht zur Lebensmittelkarte`, /Weizenmehl 4 kg 0 kg 4 kg/.test(t), t.slice(0, 600));

    // 5) Storno der Wasser-Einlösung: Zusatzkarte wieder frei
    const st = Object.assign({}, wS, { ereignis_id: 'FA-E-wasser-storno', typ: 'storno', storno_von: wS.buchung_id, zeit: global.MOISO + 'T12:30:00+01:00' });
    await setze(d, [wS, st]);
    t = await karte(d, 'schulze', 'stoerung');
    ok(`${br}: Storno der Wasser-Einlösung: Zusatzkarte 28 / 0 / 28`, /Trinkwasser 28 Liter 0 Liter 28 Liter/.test(t), t.slice(0, 600));

    // 6) Bestands- und Ausgabeübersicht: Trinkwasser aus der Retail App als eigene Zeile
    await setze(d, [wM, wS]);
    const u2 = await c.newPage(); await u2.goto(base + '/beta/desktop/', { waitUntil: 'networkidle' }); await u2.selectOption('#dienststelle', 'ROLE_LRA_LK_LEIPZIG'); await u2.fill('#kennung', 'sachbearbeitung1'); await u2.click('#btn-anmelden'); await u2.waitForTimeout(600);
    const u = n(await u2.textContent('main')); await u2.close();
    ok(`${br}: Bestands- und Ausgabeübersicht zählt Trinkwasser (Retail App) 66 Liter`, /Trinkwasser \(Retail App\)\s*66 Liter/.test(u), u.slice(u.indexOf('Retail App'), u.indexOf('Retail App') + 400));
    // 7) Haushaltsübersicht: Abholungen des Haushalts enthalten Trinkwasser
    await d.click('nav.reiter a[data-view="haushalte"]').catch(() => {}); await d.waitForTimeout(400);
    const h = n(await d.textContent('main'));
    ok(`${br}: Haushaltsübersicht zeigt Wasser-Abholung Meier (56 Liter Trinkwasser)`, /56 Liter Trinkwasser/.test(h), h.slice(0, 300));
    ok(`${br}: keine Seitenfehler`, errs.length === 0, errs.join(' || '));
    await b.close();
  }
  for (const pdf of fs.readdirSync(out).filter(f => f.startsWith(label) && f.endsWith('.pdf'))) {
    const j = JSON.parse(execFileSync('python3', [`${__dirname}/druck_farbe.py`, `${out}/${pdf}`, '8']).toString());
    ok(`Farbprüfung ${pdf}: 0 farbige Pixel`, j.farbige_pixel === 0, JSON.stringify(j).slice(0, 200));
  }
  fs.writeFileSync(`${out}/${label}-ergebnis.json`, JSON.stringify({ base, fail, res }, null, 1)); console.log('FAILS', fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
