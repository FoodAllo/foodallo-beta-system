// Testhilfe: Die älteren Suiten lösen Karten vollständig ein (Mehl, Reis, Öl, Toilettenpapier) an den Ausgabestellen.
// Seit dem Szenariobestand als Startbestand (20.12.2026) hat 0003 dort Reis 0 und Toilettenpapier 0 (Engpassszenario) -> vollständige Einlösung wäre
// absichtlich nicht möglich. Diese Suiten prüfen aber Karten, Restmengen und Abgleich, nicht den Bestand: Sie bekommen deshalb im Browser eine
// Startbestand-Datei mit reichlichen Beständen an allen Ausgabestellen (nur im Test, Auslieferung unverändert).
// Einbinden: require('./_reichbestand.js'); direkt nach require('playwright').
const pw = require('playwright');
function reich(text) {   // alle Ausgabestellen: Mehl 300, Reis 30, Öl 20, Toilettenpapier 100 (Insulin und Wasser unverändert)
  const W = { wheat_flour: 300, rice: 30, oil: 20, toilet_paper: 100 };
  return text.split('\n').map(function (z) {
    for (const a in W) if (z.indexOf('"artikel_id": "' + a + '"') >= 0) return z.replace(/"menge_neu": [0-9.]+/, '"menge_neu": ' + W[a]);
    return z;
  }).join('\n');
}
async function patche(ctx) {
  await ctx.route('**/retail-app/daten/anfangsbestand.jsonl', async function (route) {
    try { const r = await route.fetch(); await route.fulfill({ response: r, body: reich(await r.text()) }); } catch (e) { try { await route.continue(); } catch (x) { } }
  });
  return ctx;
}
['chromium', 'firefox', 'webkit'].forEach(function (n) {
  const bt = pw[n]; if (!bt || bt.__reich) return; const alt = bt.launch.bind(bt); bt.__reich = true;
  bt.launch = async function () { const b = await alt.apply(null, arguments); const nc = b.newContext.bind(b); b.newContext = async function (o) { return patche(await nc.call(null, Object.assign({ serviceWorkers: 'block' }, o || {}))); }; /* ohne Service Worker, sonst läuft der Abruf an der Test-Umleitung vorbei */ return b; };
});
module.exports = { reich };
