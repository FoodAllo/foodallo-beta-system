// Test: Bestands- und Ausgabeübersicht der Desktopversion folgt den Bewegungen der Retail App (alle Sprachen: de, en, fr, uk, ar).
// Aufruf: node tests/desktop-bestand-retail.test.js <basis-url http(s)> <ausgabeordner> [label]
// Erwartung (Abgleich-Speicher der Sprache mit fiktiven Ereignissen vorbelegt, kein Server):
//  - Bestand je Ware = Szenario + Wareneingänge - Ausgaben der Retail App; Storno hebt die Ausgabe auf; doppelte ereignis_id zählt einmal
//  - Ausgegeben in der aktuellen Woche = Szenario + Ausgaben der Retail App
//  - Ausgabestellen-Tabelle (Summe Weizenmehl) und Bestände-Tabelle stimmen mit der Übersicht überein
//  - Retail-Zeilen zeigen Ausgaben und Bestandsveränderung
const pw = require('playwright'); const fs = require('fs');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || '.'; const label = process.argv[4] || 'bestand';
if (!/^https?:/.test(base)) { console.error('Basis-URL (http/https) fehlt'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
let fail = 0;
function ok(name, pass, info) { console.log(pass ? 'OK  ' : 'FAIL', name, pass ? '' : (info || '')); if (!pass) fail++; }
const SPRACHEN = [['de', '/beta/desktop/', 'foodallo.abgleich.retail.v1'], ['en', '/beta/en/desktop/', 'foodallo.en.abgleich.retail.v1'], ['fr', '/beta/fr/desktop/', 'foodallo.fr.abgleich.retail.v1'],
  ['uk', '/beta/uk/desktop/', 'foodallo.uk.abgleich.retail.v1'], ['ar', '/beta/ar/desktop/', 'foodallo.ar.abgleich.retail.v1']];
const ARTIKEL = ['wheat_flour', 'rice', 'oil', 'toilet_paper', 'insulin'];
function zahl(t) { // erste Zahl eines Zellentexts; ein einzelnes . , oder ٫ ist Dezimaltrenner (die Anzeige hat keine Tausendertrenner)
  t = String(t).replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/[\u06f0-\u06f9]/g, c => String(c.charCodeAt(0) - 0x6f0)).replace(/[\u00a0\u202f\u2009 ]/g, ' ').replace(/\u2212/g, '-');
  const m = /-?\d+(?:[.,\u066b]\d+)?/.exec(t); return m ? parseFloat(m[0].replace(/[,\u066b]/, '.')) : NaN;
}
function nah(a, b) { return Math.abs(a - b) < 0.0005; }
async function tabellen(p) {
  const u = await p.evaluate(() => { const rows = [...document.querySelectorAll('#inhalt .spalten table tbody tr')].filter(r => !/retail-(kopf|zeile)/.test(r.className)); return rows.map(r => [...r.cells].map(c => c.textContent.trim())); });
  const retail = await p.evaluate(() => [...document.querySelectorAll('#inhalt .spalten table tbody tr.retail-zeile')].filter(r => r.cells.length > 1).map(r => [...r.cells].map(c => c.textContent.trim())));
  return { u, retail };
}
(async () => {
  const b = await pw.chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  for (const [sp, pfad, KEY] of SPRACHEN) {
    const c = await b.newContext({ viewport: { width: 1366, height: 900 } }); await c.route('https://128-140-40-181.sslip.io/**', x => x.abort());
    const errs = []; const p = await c.newPage(); p.on('pageerror', e => errs.push(String(e)));
    const gehe = async (ansicht) => { await p.goto(base + pfad + '?rolle=' + (ansicht === 'ausgabestellen' ? 'ROLE_STADT_FROHBURG' : 'ROLE_LRA_LK_LEIPZIG') + '#' + ansicht, { waitUntil: 'networkidle' }); await p.waitForTimeout(300); };
    await gehe('uebersicht');
    const t0 = await tabellen(p); ok(sp + ': Übersicht vorher: 5 Waren', t0.u.length === 5, JSON.stringify(t0.u).slice(0, 300));
    ok(sp + ': vorher keine Retail-Zeilen mit Mengen', t0.retail.length === 0, JSON.stringify(t0.retail));
    const v0 = t0.u.map(r => ({ aus: zahl(r[1]), best: zahl(r[2]) }));
    await gehe('ausgabestellen'); const sum = async () => p.evaluate(() => [...document.querySelectorAll('#stellen-tabelle tbody tr')].map(r => (() => { const i = [...document.querySelectorAll('#stellen-tabelle thead th')].findIndex(h => /^(Weizenmehl|Wheat flour|Farine de blé|Пшеничне борошно|دقيق القمح)$/.test(h.textContent.trim())); return i >= 0 && r.cells[i] ? r.cells[i].textContent : ''; })()));
    const s0 = (await sum()).reduce((a, x) => a + (isNaN(zahl(x)) ? 0 : zahl(x)), 0);
    // fiktive Retail-Ereignisse
    const per = await p.evaluate(() => window.FOODALLO_DATEN.meta.periode_aktuell);
    const ev = (id, typ, ast, art, m, ein, extra) => Object.assign({ ereignis_id: id, typ, zeit: '2026-12-20T10:00:00+01:00', ausgabestelle_id: 'FA-R-14729140-' + ast, kasse: 1, quelle: 'retail',
      gutschein_id: null, rezept_id: null, papierkarte_id: null, haushalt_id: null, periode_id: per, positionen: [{ artikel_id: art, menge: m, einheit: ein }], demo: false }, extra || {});
    const e1 = ev('FA-E-t-0001', 'ausgabe', '0001', 'wheat_flour', 6, 'kg', { buchung_id: 'FA-X-T-1', gutschein_id: 'FA-V-20261116-900001', haushalt_id: 'FA-HH-14729140-900001', weg: 'gutschein' });
    const e2 = ev('FA-E-t-0002', 'ausgabe', '0003', 'rice', 3.6, 'kg', { buchung_id: 'FA-X-T-2', gutschein_id: 'FA-V-20261116-900001', haushalt_id: 'FA-HH-14729140-900001', weg: 'gutschein' });
    const e3 = ev('FA-E-t-0003', 'wareneingang', '0001', 'wheat_flour', 10, 'kg', { wareneingang_id: 'FA-W-T-1' });
    const e4 = ev('FA-E-t-0004', 'ausgabe', '0002', 'oil', 2, 'L', { buchung_id: 'FA-X-T-4', gutschein_id: 'FA-V-20261116-900002', haushalt_id: 'FA-HH-14729140-900002', weg: 'gutschein' });
    const e5 = ev('FA-E-t-0005', 'storno', '0002', 'oil', 2, 'L', { buchung_id: 'FA-X-T-4', storno_von: 'FA-X-T-4', gutschein_id: 'FA-V-20261116-900002', haushalt_id: 'FA-HH-14729140-900002', weg: 'gutschein' });
    const daten = { schema: 'foodallo.abgleich.retail', version: 1, aktualisiert: '2026-12-20T10:00:00+01:00', ereignisse: [e1, e2, e3, e4, e5, e1] };
    await p.evaluate(([k, d]) => localStorage.setItem(k, JSON.stringify(d)), [KEY, daten]);
    await gehe('uebersicht');
    const t1 = await tabellen(p); const v1 = t1.u.map(r => ({ aus: zahl(r[1]), best: zahl(r[2]) }));
    const exAus = [6, 3.6, 0, 0, 0], exBest = [4, -3.6, 0, 0, 0];
    ARTIKEL.forEach((a, i) => {
      ok(sp + ': ' + a + ' Ausgegeben +' + exAus[i], nah(v1[i].aus - v0[i].aus, exAus[i]), v0[i].aus + ' -> ' + v1[i].aus);
      ok(sp + ': ' + a + ' Bestand ' + (exBest[i] >= 0 ? '+' : '') + exBest[i], nah(v1[i].best - v0[i].best, exBest[i]), v0[i].best + ' -> ' + v1[i].best);
    });
    ok(sp + ': Retail-Zeilen Weizenmehl und Reis (Ausgabe, Bestandsveränderung)', t1.retail.length === 2 && nah(zahl(t1.retail[0][1]), 6) && nah(zahl(t1.retail[0][2]), 4) && nah(zahl(t1.retail[1][1]), 3.6) && nah(zahl(t1.retail[1][2]), -3.6), JSON.stringify(t1.retail));
    await gehe('ausgabestellen'); const s1 = (await sum()).reduce((a, x) => a + (isNaN(zahl(x)) ? 0 : zahl(x)), 0);
    ok(sp + ': Ausgabestellen: Summe Weizenmehl +4 wie Übersicht', nah(s1 - s0, 4), s0 + ' -> ' + s1);
    await gehe('bestaende'); const bt = await p.evaluate(() => [...document.querySelectorAll('#bestand-tabelle tbody tr')].map(r => [...r.cells].map(c => c.textContent.trim())));
    ok(sp + ': Bestände-Tabelle gleich wie Übersicht (Bestand und Ausgegeben)', (sp === 'de' ? bt.length === 7 && bt.slice(5).every(r => r.length === 5) : bt.length === 5) && bt.slice(0, 5).every((r, i) => nah(zahl(r[2]), v1[i].best) && nah(zahl(r[3]), v1[i].aus)) /* de: dazu Benzin und Diesel (Kraft- und Brennstoffe) */, JSON.stringify(bt).slice(0, 300));
    await gehe('uebersicht'); if (sp === 'de' || sp === 'ar') await p.screenshot({ path: out + '/' + label + '-' + sp + '-uebersicht.png', fullPage: true });
    ok(sp + ': keine Skriptfehler', errs.length === 0, errs.join('; '));
    await c.close();
  }
  await b.close();
  console.log(fail ? 'FAIL ' + fail + ' Prüfungen' : 'alle Prüfungen bestanden'); process.exit(fail ? 1 : 0);
})();
