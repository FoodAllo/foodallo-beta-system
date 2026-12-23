// Desktop DE und EN: Engpässe an Ausgabestellen (Bestands- und Ausgabeübersicht, Ansicht Ausgabestellen), 0x "Konzept"/"concept", verbotene Wörter.
// Aufruf: node tests/desktop-engpass.test.js <basis-url> <ausgabeordner> [label]   (nur lokaler Webserver, nichts geht an den Demo-Server)
const pw = require('playwright'); const fs = require('fs');
const base = (process.argv[2] || '').replace(/\/$/, ''); const out = process.argv[3] || '.';
if (!base) { console.error('Basis-URL fehlt'); process.exit(2); }
fs.mkdirSync(out, { recursive: true }); let fail = 0;
function ok(name, pass, info) { console.log(pass ? 'OK  ' : 'FAIL', name, pass ? '' : (info || '')); if (!pass) fail++; }
const VAR = {
  de: { pfad: '/beta/desktop/', locale: 'de-DE', kpi: /Ausgabestellen mit Engpass/, titel: 'Engpässe an Ausgabestellen', nur: 'Nur Ausgabestellen mit Engpass zeigen', verboten: /startklar|kostenlos|kein Gewinnziel|fictitious|collection point/gi },
  en: { pfad: '/beta/en/desktop/', locale: 'en-GB', kpi: /Distribution points with shortage/, titel: 'Shortages at distribution points', nur: 'Show only distribution points with a shortage', verboten: /ready to use|no profit motive|not a commercial offer|\bfree\b|fictitious|collection point|\bsituation\b/gi }
};
const KONZEPT = /konzept|concept/gi;
async function sichtbar(p) {
  return p.evaluate(() => { const t = [document.title, document.body.innerText]; document.querySelectorAll('[title],[placeholder],[aria-label],[alt]').forEach(e => ['title', 'placeholder', 'aria-label', 'alt'].forEach(a => { if (e.getAttribute(a)) t.push(e.getAttribute(a)); })); document.querySelectorAll('option').forEach(o => t.push(o.textContent)); return t.join('\n'); });
}
(async () => {
  for (const [br, bt, opts] of [['chrome', pw.chromium, fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {}], ['firefox', pw.firefox, {}]]) {
    const b = await bt.launch(opts);
    for (const [sp, v] of Object.entries(VAR)) {
      const T = `${br} ${sp}`; const errs = [];
      const c = await b.newContext({ locale: v.locale, viewport: { width: 1366, height: 900 } }); const p = await c.newPage();
      p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      // Erwartung unabhängig aus den Szenariodaten (gleiche Regel wie die Anzeige: Bestand/Anteil Tagesausgabe)
      await p.goto(base + v.pfad + '?rolle=ROLE_LRA_LK_LEIPZIG', { waitUntil: 'networkidle' });
      const erw = await p.evaluate(() => {
        const D = window.FOODALLO_DATEN, n = {}, tag = {}; D.bestaende.forEach(b => { n[b.artikel_id] = (n[b.artikel_id] || 0) + 1; });
        const W = window.FOODALLO_WOCHE || { datum: x => x }, von = W.datum('2026-11-10'), bis = W.datum('2026-11-17');
        D.buchungen.forEach(x => { const t = String(x.zeit).slice(0, 10); if (t >= von && t <= bis) tag[x.artikel_id] = (tag[x.artikel_id] || 0) + Number(x.menge); });
        const z = { leer: 0, krit: 0, gering: 0 }, stellen = new Set();
        D.bestaende.forEach(b => { let m = Number(b.menge), t = (tag[b.artikel_id] || 0) / 7 / n[b.artikel_id], rw = t > 0 ? m / t : null; if (b.artikel_id === 'benzin' || b.artikel_id === 'diesel') { rw = m / 800; } /* Kraftstoff: Beispiel-Tagesbedarf 800 l je Tankstelle */
        const s = m <= 0 ? 'leer' : rw != null && rw < 1.5 ? 'krit' : rw != null && rw < 3 ? 'gering' : null; if (s) { z[s]++; stellen.add(b.ausgabestelle_id); } });
        return { z, stellen: stellen.size };
      });
      ok(`${T}: Szenariodaten enthalten Engpässe (Test sinnvoll)`, erw.stellen > 0, JSON.stringify(erw));
      await p.click('nav.reiter a[data-view="uebersicht"]'); await p.waitForSelector('#engpass-karte');
      const ue = await p.evaluate(() => ({
        kpi: [...document.querySelectorAll('.kennzahl')].map(k => k.innerText.replace(/\n/g, ' ')).find(t => /shortage|Engpass/.test(t)) || '',
        z: ['leer', 'krit', 'gering'].map(s => [...document.querySelectorAll(`#engpass-tabelle td[data-stufe="${s}"]`)].reduce((a, e) => a + Number(e.textContent), 0)),
        h2: document.querySelector('#engpass-karte h2').textContent, namen: document.querySelector('#engpass-karte').innerText }));
      ok(`${T}: Kennzahl "${v.kpi.source}" = ${erw.stellen}`, v.kpi.test(ue.kpi) && ue.kpi.startsWith(String(erw.stellen) + ' '), ue.kpi);
      ok(`${T}: Zähltabelle ohne Bestand / unter 1,5 / unter 3 Tage = ${JSON.stringify(erw.z)}`, JSON.stringify(ue.z) === JSON.stringify([erw.z.leer, erw.z.krit, erw.z.gering]), JSON.stringify(ue.z));
      ok(`${T}: Überschrift der Karte`, ue.h2 === v.titel, ue.h2);
      ok(`${T}: Landkreis sieht keine einzelnen Ausgabestellen in der Engpass-Karte`, !(await p.$('#engpass-karte tr td a')) && !/ Markt| Bäckerei| Apotheke|Bakery|Pharmacy|Grocer/i.test(ue.namen), ue.namen.slice(0, 200));
      const tx = await sichtbar(p); const f = Array.from(new Set(tx.match(v.verboten) || [])), k = Array.from(new Set(tx.match(KONZEPT) || []));
      ok(`${T}: Übersicht ohne verbotene Wörter`, f.length === 0, f.join(', ')); ok(`${T}: Übersicht 0x Konzept/concept`, k.length === 0, k.join(', '));
      await p.screenshot({ path: `${out}/engpass-${br}-${sp}-uebersicht.png`, fullPage: true });
      await c.close();
      // Stadt: einzelne Ausgabestellen, Markierung und Filter
      const c2 = await b.newContext({ locale: v.locale, viewport: { width: 1366, height: 900 } }); const p2 = await c2.newPage(); p2.on('pageerror', e => errs.push(String(e)));
      await p2.goto(base + v.pfad + '?rolle=ROLE_STADT_FROHBURG', { waitUntil: 'networkidle' });
      await p2.click('nav.reiter a[data-view="ausgabestellen"]'); await p2.waitForSelector('#engpass-nur');
      const a1 = await p2.evaluate(() => ({ rot: document.querySelectorAll('#stellen-tabelle td.engpass-leer, #stellen-tabelle td.engpass-krit').length, gelb: document.querySelectorAll('#stellen-tabelle td.engpass-gering').length, zeilen: document.querySelectorAll('#stellen-tabelle tbody tr').length, anz: document.getElementById('engpass-anzahl').textContent, label: document.querySelector('label:has(#engpass-nur)').textContent.trim() }));
      ok(`${T}: Stadt markiert Zellen (rot ${erw.z.leer + erw.z.krit}, gelb ${erw.z.gering})`, a1.rot === erw.z.leer + erw.z.krit && a1.gelb === erw.z.gering, JSON.stringify(a1));
      ok(`${T}: Stadt Zähler = ${erw.stellen}`, a1.anz.startsWith(String(erw.stellen) + ' '), a1.anz); ok(`${T}: Filtertext`, a1.label === v.nur, a1.label);
      await p2.check('#engpass-nur'); const a2 = await p2.evaluate(() => ({ zeilen: document.querySelectorAll('#stellen-tabelle tbody tr').length, ohne: [...document.querySelectorAll('#stellen-tabelle tbody tr')].filter(r => !r.querySelector('td[class*="engpass-"]')).length }));
      ok(`${T}: Filter zeigt nur Ausgabestellen mit Engpass (${erw.stellen})`, a2.zeilen === erw.stellen && a2.ohne === 0 && a2.zeilen < a1.zeilen, JSON.stringify(a2));
      await p2.uncheck('#engpass-nur'); ok(`${T}: Filter aus zeigt wieder alle`, (await p2.locator('#stellen-tabelle tbody tr').count()) === a1.zeilen);
      const tx2 = await sichtbar(p2); ok(`${T}: Ausgabestellen 0x Konzept/concept, keine verbotenen Wörter`, !KONZEPT.test(tx2) && !v.verboten.test(tx2));
      await p2.screenshot({ path: `${out}/engpass-${br}-${sp}-ausgabestellen.png`, fullPage: true });
      ok(`${T}: keine Seitenfehler`, errs.length === 0, errs.join(' | ')); await c2.close();
    }
    await b.close();
  }
  console.log(fail ? 'FAILS ' + fail : 'all OK'); process.exit(fail ? 1 : 0);
})();
