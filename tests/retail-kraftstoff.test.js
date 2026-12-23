// Retail App DE: Total-Tankstelle Musterstadt und Zusatzkarte Kraft- und Brennstoffe der Familie Becker.
// Nur an der Total-Tankstelle, 50 Liter Benzin ODER Diesel je Woche zusammen, Wochenwechsel, Ablehnung an anderen Ausgabestellen,
// entfallene Ausgabestellen nicht mehr zur Auswahl, alte Buchungen entfallener Stellen laden ohne Fehler, Sync-Namen wie Desktop 24b3303.
// Kein echter Demo-Server: alle Aufrufe an demo.foodallo.com / sslip.io werden abgefangen. Nie live einlösen.
// Aufruf: node tests/retail-kraftstoff.test.js <basis-url>
const pw = require('playwright');
const base = (process.argv[2] || '').replace(/\/$/, '');
if (!/^https?:/.test(base)) { console.error('Basis-URL fehlt'); process.exit(2); }
const APP = base + '/beta/retail-app/';
const KEY = 'foodallo.abgleich.retail.v1', SPEICHER = 'foodallo.retail.ereignisse.v1', SCHICHT = 'foodallo.retail.schicht.v2', KS = 'foodallo.retail.kraftstoff.v1';
const KARTE = 'FAPK1472914090000274', KARTE_NR = 'FA-PK-14729140-900002-74', BECKER = 'FAPK1472914090000177', TANK = 'FA-R-14729140-0029';
let fail = 0; function ok(n, p, i) { console.log(p ? 'OK  ' : 'FAIL', n, p ? '' : (i || '')); if (!p) fail++; return p; }
const nl = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
function montag(d) { const t = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(d || new Date()); const x = new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10))); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.toISOString().slice(0, 10).replace(/-/g, ''); }
const MO = montag();
const sichtbar = p => p.$$eval('.screen:not([hidden])', x => x.map(e => e.id));
const ls = (p, k) => p.evaluate(k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, k);

async function neu(b, o) {
  o = o || {};
  const c = await b.newContext({ locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  await c.route('https://demo.foodallo.com/**', r => r.abort()); await c.route('https://128-140-40-181.sslip.io/**', r => r.abort());
  if (o.seed) await c.addInitScript(v => { if (!sessionStorage.getItem('ks-seed')) { sessionStorage.setItem('ks-seed', '1'); Object.keys(v).forEach(k => localStorage.setItem(k, typeof v[k] === 'string' ? v[k] : JSON.stringify(v[k]))); } }, o.seed);
  if (o.server) await c.addInitScript(() => localStorage.setItem('foodallo.abgleich.server.test', '1'));
  const p = await c.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push(m.text()); });
  if (o.zeit) await p.clock.install({ time: o.zeit });
  return { c, p, errs };
}
async function schicht(p, ast) {
  await p.goto(APP, { waitUntil: 'networkidle' });
  await p.waitForSelector('#ast-liste button, #s-start:not([hidden])', { timeout: 10000 });
  if (await p.isVisible('#s-schicht')) { await p.locator('#ast-liste button', { hasText: ast }).first().click(); await p.click('#schicht-start'); }
  await p.waitForTimeout(200);
}
async function start(p) { await p.goto(APP, { waitUntil: 'networkidle' }); await p.waitForTimeout(300); }
async function karte(p, code) {
  if (!(await p.isVisible('#s-start'))) await start(p);
  await p.click('#s-start [data-geh="karte"]'); await p.fill('#scan-eingabe', code); await p.press('#scan-eingabe', 'Enter'); await p.waitForTimeout(400);
}
async function zumKorb(p) { await p.locator('#person-liste button').first().click(); await p.waitForSelector('#s-korb:not([hidden])'); }
async function menge(p, art, m) { const i = p.locator('#korb-liste li', { hasText: art }).locator('input'); await i.fill(String(m)); await i.dispatchEvent('change'); await p.waitForTimeout(100); return i.inputValue(); }
async function buchen(p) { await p.click('#korb-buchen'); await p.waitForTimeout(500); }
const freiText = async p => nl(await p.innerText('#korb-liste'));

async function lauf(br, bt, opts) {
  const b = await bt.launch(opts); const T = s => br + ': ' + s;

  // 1 Auswahl der Ausgabestellen
  { const { c, p, errs } = await neu(b); await p.goto(APP, { waitUntil: 'networkidle' }); await p.waitForSelector('#ast-liste button');
    const liste = (await p.$$eval('#ast-liste button', x => x.map(e => e.innerText.replace(/\s+/g, ' ')))).join(' | ');
    ok(T('1 Total-Tankstelle Musterstadt zur Auswahl (Tankstelle, Musterstraße 12)'), /Total-Tankstelle Musterstadt Tankstelle · Musterstraße 12, 12345 Musterstadt/.test(liste), liste);
    ok(T('1 Tante Enso Kohren-Sahlis, Lebensmittelgeschäft Fischer, Kohrener Land-Apotheke nicht mehr zur Auswahl'), !/Tante Enso|Fischer|Land-Apotheke/.test(liste), liste);
    ok(T('1 übrige Stellen unverändert (Edeka, Lidl, Netto, Norma, beide Apotheken)'), ['Edeka', 'Lidl', 'Netto', 'Norma', 'Am Markt', 'Sonnen-Apotheke'].every(n => liste.includes(n)) && liste.split('|').length === 7, liste);
    ok(T('1 keine Seitenfehler'), errs.length === 0, errs.join('|')); await c.close(); }

  // 2 Ausgabe an der Tankstelle: 30 l Benzin + 30 l Diesel -> Diesel auf 20 l gekürzt, zusammen 50 l
  { const { c, p, errs } = await neu(b); await schicht(p, 'Total');
    ok(T('2 Kopfzeile Total-Tankstelle Musterstadt'), (await p.textContent('#k-name')).trim() === 'Total-Tankstelle Musterstadt', await p.textContent('#k-name'));
    await p.click('#s-start [data-geh="bestand"]'); const bs = nl(await p.innerText('#bestand-liste'));
    ok(T('2 Bestand Tankstelle: Benzin 600 Liter, Diesel 1.800 Liter (wie Desktop), keine Lebensmittel'), /Benzin.*600 Liter/.test(bs) && /Diesel.*1\.800 Liter/.test(bs) && !/Weizenmehl|Reis/.test(bs), bs);
    await start(p);
    await karte(p, KARTE); ok(T('2 Strichcode der Zusatzkarte erkannt'), (await sichtbar(p)).includes('s-person'), JSON.stringify(await sichtbar(p)) + ' ' + nl(await p.innerText('#scan-meldung')));
    ok(T('2 Anzeige „Zusatzkarte Kraft- und Brennstoffe“, Haushalt Becker'), /Zusatzkarte Kraft- und Brennstoffe/.test(nl(await p.innerText('#person-info'))) && /Becker/.test(nl(await p.innerText('#person-info'))), nl(await p.innerText('#person-info')));
    await zumKorb(p); const k0 = await freiText(p);
    ok(T('2 Korb zeigt Benzin und Diesel, gemeinsamer Rest 50 Liter einmal'), /Benzin oder Diesel, zusammen noch frei: 50 Liter/.test(k0) && (k0.match(/frei:/g) || []).length === 1, k0);
    await menge(p, 'Benzin', 30); const d = await menge(p, 'Diesel', 30);
    ok(T('2 Benzin 30 + Diesel 30 wird auf zusammen 50 begrenzt (Diesel 20)'), Number(d) === 20, d + ' | ' + nl(await p.innerText('#korb-meldung')));
    await buchen(p); const bel = nl(await p.innerText('#s-beleg'));
    ok(T('2 Beleg: Benzin 30 Liter, Diesel 20 Liter'), /Ausgabe gebucht/.test(bel) && /Benzin 30 Liter/.test(bel) && /Diesel 20 Liter/.test(bel), bel);
    const ab = await ls(p, KEY), aus = ((ab && ab.ereignisse) || []).filter(x => x.typ === 'ausgabe');
    ok(T('2 Abgleich: zwei Ausgaben, Schema/Version unverändert'), ab && ab.schema === 'foodallo.abgleich.retail' && ab.version === 1 && aus.length === 2, JSON.stringify(ab));
    ok(T('2 Abgleich-Felder wie Desktop: Karte 900002, Gutschein FA-V-<Montag>-900002, Haushalt 900001, Tankstelle 0029, kasse 1, benzin/diesel in L'),
      aus.every(x => x.papierkarte_id === 'FA-PK-14729140-900002' && x.gutschein_id === 'FA-V-' + MO + '-900002' && x.haushalt_id === 'FA-HH-14729140-900001' && x.ausgabestelle_id === TANK && x.kasse === 1 && x.periode_id === 'FA-PER-' + MO && x.positionen[0].einheit === 'L') &&
      aus.some(x => x.positionen[0].artikel_id === 'benzin' && x.positionen[0].menge === 30) && aus.some(x => x.positionen[0].artikel_id === 'diesel' && x.positionen[0].menge === 20), JSON.stringify(aus));
    // 3 weitere Ausgabe diese Woche gesperrt
    await start(p); await karte(p, KARTE_NR);
    ok(T('3 Kartennummer: nach 50 Litern diese Woche gesperrt'), /vollständig eingelöst/.test(nl(await p.innerText('#scan-meldung'))) && !(await sichtbar(p)).includes('s-person'), nl(await p.innerText('#scan-meldung')));
    // Bestand gemindert
    await start(p); await p.click('#s-start [data-geh="bestand"]'); const bs2 = nl(await p.innerText('#bestand-liste'));
    ok(T('3 Bestand nach Ausgabe: Benzin 570 Liter, Diesel 1.780 Liter'), /Benzin.*570 Liter/.test(bs2) && /Diesel.*1\.780 Liter/.test(bs2), bs2);
    // 4 Storno gibt Menge wieder frei
    await start(p); await p.click('#s-start [data-geh="journal"]'); const j = nl(await p.innerText('#journal-liste'));
    ok(T('4 Buchungen heute zeigt die Kraftstoffausgaben'), /Zusatzkarte Kraft- und Brennstoffe/.test(j) && /Benzin/.test(j) && /Diesel/.test(j), j);
    await p.locator('#journal-liste li', { hasText: 'Diesel' }).locator('button', { hasText: 'Stornieren' }).click();
    await p.locator('#storno-gruende button').first().click(); await p.click('#storno-buchen'); await p.waitForTimeout(400);
    const ab2 = await ls(p, KEY), st = ((ab2 && ab2.ereignisse) || []).filter(x => x.typ === 'storno');
    ok(T('4 Storno im Abgleich mit Karte 900002 und Position diesel'), st.length === 1 && st[0].papierkarte_id === 'FA-PK-14729140-900002' && st[0].positionen[0].artikel_id === 'diesel' && st[0].storno_von, JSON.stringify(st));
    await start(p); await karte(p, KARTE); await zumKorb(p); const k1 = await freiText(p);
    ok(T('4 nach Storno wieder 20 Liter frei'), /Benzin oder Diesel, zusammen noch frei: 20 Liter/.test(k1), k1);
    await menge(p, 'Diesel', 25); await buchen(p);
    ok(T('4 mehr als der Rest wird nicht gebucht'), !(await sichtbar(p)).includes('s-beleg') || !/Diesel 25 Liter/.test(nl(await p.innerText('#s-beleg'))), nl(await p.innerText('#korb-meldung')));
    ok(T('2-4 keine Seitenfehler'), errs.length === 0, errs.join('|')); await c.close(); }

  // 5 Ablehnung an anderen Ausgabestellen, Lebensmittelkarte Becker dort weiter möglich
  for (const ast of ['Edeka', 'Sonnen-Apotheke']) {
    const { c, p, errs } = await neu(b); await schicht(p, ast);
    if (ast === 'Sonnen-Apotheke') { /* Apotheke hat keine Kartenkachel: Karte über Gutscheinweg */ await p.goto(APP); }
    if (await p.isVisible('#s-start [data-geh="karte"]')) await karte(p, KARTE);
    else { await p.click('#s-start [data-geh="rezept"]').catch(() => {}); }
    const m = nl(await p.innerText('#scan-meldung').catch(() => ''));
    if (ast === 'Edeka') {
      ok(T('5 ' + ast + ': Zusatzkarte Kraft- und Brennstoffe abgelehnt mit Hinweis auf die Total-Tankstelle'), /nur an der Total-Tankstelle Musterstadt/.test(m) && /Total-Tankstelle Musterstadt/.test(m) && !(await sichtbar(p)).includes('s-person'), m);
      await p.fill('#scan-eingabe', BECKER); await p.press('#scan-eingabe', 'Enter'); await p.waitForTimeout(400);
      ok(T('5 ' + ast + ': Lebensmittelkarte Becker weiterhin einlösbar'), (await sichtbar(p)).includes('s-person'), JSON.stringify(await sichtbar(p)));
    }
    ok(T('5 ' + ast + ': keine Seitenfehler'), errs.length === 0, errs.join('|')); await c.close();
  }
  // 6 An der Tankstelle keine Lebensmittelkarten
  { const { c, p } = await neu(b); await schicht(p, 'Total'); await karte(p, BECKER);
    ok(T('6 Tankstelle: Lebensmittelkarte Becker abgelehnt'), /nur die Zusatzkarte Kraft- und Brennstoffe/.test(nl(await p.innerText('#scan-meldung'))), nl(await p.innerText('#scan-meldung'))); await c.close(); }

  // 7 Wochenwechsel: Buchungen der Vorwoche zählen nicht mehr
  { const vor = new Date(Date.now() - 7 * 864e5).toISOString(), moVor = montag(new Date(Date.now() - 7 * 864e5));
    const ks = { version: 1, buchungen: [{ buchung_id: 'FA-X-vorwoche-1', ereignis_id: 'FA-E-vorwoche-1', zeit: vor, ausgabestelle_id: TANK, artikel_id: 'benzin', menge: 50, einheit: 'L', haushalt_id: 'FA-HH-14729140-900001', papierkarte_id: 'FA-PK-14729140-900002', gutschein_id: 'FA-V-' + moVor + '-900002', periode_id: 'FA-PER-' + moVor, storniert: false }], bewegungen: [] };
    const { c, p, errs } = await neu(b, { seed: { [KS]: ks } }); await schicht(p, 'Total'); await karte(p, KARTE);
    ok(T('7 Ausgabe der Vorwoche (50 l) sperrt die Karte diese Woche nicht'), (await sichtbar(p)).includes('s-person'), nl(await p.innerText('#scan-meldung')));
    await zumKorb(p); ok(T('7 diese Woche wieder 50 Liter frei'), /zusammen noch frei: 50 Liter/.test(await freiText(p)), await freiText(p));
    ok(T('7 keine Seitenfehler'), errs.length === 0, errs.join('|')); await c.close(); }
  // 7b gleiche Buchung in dieser Woche sperrt
  { const ks = { version: 1, buchungen: [{ buchung_id: 'FA-X-diese-1', ereignis_id: 'FA-E-diese-1', zeit: new Date().toISOString(), ausgabestelle_id: TANK, artikel_id: 'diesel', menge: 50, einheit: 'L', haushalt_id: 'FA-HH-14729140-900001', papierkarte_id: 'FA-PK-14729140-900002', gutschein_id: 'FA-V-' + MO + '-900002', periode_id: 'FA-PER-' + MO, storniert: false }], bewegungen: [] };
    const { c, p } = await neu(b, { seed: { [KS]: ks } }); await schicht(p, 'Total'); await karte(p, KARTE);
    ok(T('7b 50 l Diesel diese Woche: Karte gesperrt'), /vollständig eingelöst/.test(nl(await p.innerText('#scan-meldung'))), nl(await p.innerText('#scan-meldung'))); await c.close(); }

  // 8 Ausgaben anderer Geräte (Abgleich im selben Browser): zählen nur auf die Kraftstoffkarte, nur an der Tankstelle; Position „kraftstoff“ zählt mit
  { const fremd = (id, art, m, ast, extra) => Object.assign({ ereignis_id: 'FA-E-ks-' + id, typ: 'ausgabe', zeit: new Date().toISOString(), ausgabestelle_id: ast, kasse: 1, quelle: 'retail', buchung_id: 'FA-X-ks-' + id,
      gutschein_id: 'FA-V-' + MO + '-900002', rezept_id: null, papierkarte_id: 'FA-PK-14729140-900002', haushalt_id: 'FA-HH-14729140-900001', periode_id: 'FA-PER-' + MO, weg: 'lebensmittelkarte', positionen: [{ artikel_id: art, menge: m, einheit: 'L' }], demo: false }, extra || {});
    const seed = { schema: 'foodallo.abgleich.retail', version: 1, aktualisiert: new Date().toISOString(), ereignisse: [fremd(1, 'kraftstoff', 20, TANK), fremd(2, 'benzin', 10, TANK), fremd(3, 'diesel', 15, 'FA-R-14729140-0001')] };
    const { c, p, errs } = await neu(b, { seed: { [KEY]: seed } }); await schicht(p, 'Total'); await karte(p, KARTE); await zumKorb(p); const k = await freiText(p);
    ok(T('8 fremd: 20 l (Position kraftstoff) + 10 l Benzin an der Tankstelle zählen, 15 l Diesel an Edeka nicht -> 20 Liter frei'), /zusammen noch frei: 20 Liter/.test(k), k);
    await start(p); await p.click('#s-start [data-geh="bestand"]'); const bs = nl(await p.innerText('#bestand-liste'));
    ok(T('8 Bestand Tankstelle: Benzin 600 − 10 = 590 Liter (Position kraftstoff ohne Sorte mindert keinen Sortenbestand)'), /Benzin.*590 Liter/.test(bs), bs);
    ok(T('8 keine Seitenfehler'), errs.length === 0, errs.join('|')); await c.close();
    // Lebensmittelkarte Becker bleibt von Kraftstoffausgaben unberührt
    const { c: c2, p: p2 } = await neu(b, { seed: { [KEY]: seed } }); await schicht(p2, 'Netto'); await karte(p2, BECKER); await zumKorb(p2);
    ok(T('8 Lebensmittelkarte Becker bei Netto unverändert (Weizenmehl frei 6 kg)'), /Weizenmehl frei: 6 kg/.test(await freiText(p2)), await freiText(p2)); await c2.close(); }

  // 9 Alte Buchungen entfallener Ausgabestellen laden ohne Fehler
  { const alt = { ereignis_id: 'FA-E-alt-enso-1', typ: 'ausgabe', zeit: new Date().toISOString(), ausgabestelle_id: 'FA-R-14729140-0005', kasse: 1, quelle: 'retail', buchung_id: 'FA-X-alt-enso-1', gutschein_id: 'FA-V-' + MO + '-900001', rezept_id: null,
      papierkarte_id: 'FA-PK-14729140-900001', haushalt_id: 'FA-HH-14729140-900001', periode_id: 'FA-PER-' + MO, weg: 'lebensmittelkarte', positionen: [{ artikel_id: 'wheat_flour', menge: 2, einheit: 'kg' }], demo: true };
    const seed = { [KEY]: { schema: 'foodallo.abgleich.retail', version: 1, aktualisiert: new Date().toISOString(), ereignisse: [alt] }, [SCHICHT]: { ast: 'FA-R-14729140-0006', beginn: new Date().toISOString() } };
    const { c, p, errs } = await neu(b, { seed }); await p.goto(APP, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    const s = await sichtbar(p);
    ok(T('9 gespeicherte Schicht an entfallener Stelle (Fischer): Schichtbeginn mit neuer Auswahl'), s.includes('s-schicht') && !(await p.innerText('#main')).includes('konnte nicht starten'), JSON.stringify(s));
    await p.locator('#ast-liste button', { hasText: 'Netto' }).first().click(); await p.click('#schicht-start'); await karte(p, BECKER); await zumKorb(p);
    ok(T('9 Lebensmittelkarte Becker bei Netto nach alter Ausgabe bei Tante Enso lesbar'), /Weizenmehl frei: [0-9,]+ kg/.test(await freiText(p)), await freiText(p));
    ok(T('9 alter Abgleicheintrag bleibt erhalten'), ((await ls(p, KEY)) || { ereignisse: [] }).ereignisse.some(x => x.ereignis_id === 'FA-E-alt-enso-1'));
    ok(T('9 keine Seitenfehler'), errs.length === 0, errs.join('|')); await c.close(); }

  // 10 Wareneingang an der Tankstelle
  { const { c, p, errs } = await neu(b); await schicht(p, 'Total'); await p.click('#s-start [data-geh="wareneingang"]');
    const arts = nl(await p.innerText('#we-artikel'));
    ok(T('10 Wareneingang Tankstelle bietet Benzin und Diesel'), /Benzin/.test(arts) && /Diesel/.test(arts) && !/Weizenmehl/.test(arts), arts);
    await p.locator('#we-artikel button', { hasText: 'Benzin' }).click(); await p.fill('#we-menge', '200'); await p.click('#we-hinzu');
    await p.fill('#we-lieferschein', 'LS-TEST-1'); await p.click('#we-buchen'); await p.waitForTimeout(400);
    const ab = await ls(p, KEY), we = ((ab && ab.ereignisse) || []).filter(x => x.typ === 'wareneingang');
    ok(T('10 Wareneingang gebucht, Abgleich wareneingang benzin 200 L an 0029'), /Wareneingang gebucht/.test(nl(await p.innerText('#s-beleg'))) && we.length === 1 && we[0].ausgabestelle_id === TANK && we[0].positionen[0].artikel_id === 'benzin' && we[0].positionen[0].menge === 200, JSON.stringify(we));
    await start(p); await p.click('#s-start [data-geh="bestand"]');
    ok(T('10 Bestand Benzin 800 Liter'), /Benzin.*800 Liter/.test(nl(await p.innerText('#bestand-liste'))), nl(await p.innerText('#bestand-liste')));
    ok(T('10 keine Seitenfehler'), errs.length === 0, errs.join('|')); await c.close(); }

  await b.close();
}
(async () => {
  const fs = require('fs');
  await lauf('chrome', pw.chromium, fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  let ff = true; try { const x = await pw.firefox.launch(); await x.close(); } catch (e) { ff = false; }
  if (ff) await lauf('firefox', pw.firefox, {}); else console.log('Firefox nicht verfügbar – nur Chrome');
  console.log('FAILS', fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
