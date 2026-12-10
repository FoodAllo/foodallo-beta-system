// English Customer App under /en/customer-app/ on a host that is not github.io (local stand-in for the demo server, see lokaler-server.js):
// service worker scope = own directory, own cache, sync address derived from the path (/en/v1/ereignisse, GET only, never /v1/ or /de/v1/),
// own data set (German events do not appear), English units, own storage keys, offline reload.
// Usage: node en-pfad-server.test.js http://127.0.0.1:8841/en [output folder]
"use strict";
const pw = require(process.env.PLAYWRIGHT || "playwright");
const base = (process.argv[2] || "http://127.0.0.1:8841/en").replace(/\/$/, ""), wurzel = base.replace(/\/en$/, "");
const aus = process.argv[3] || "/tmp/en-pfad";
require("fs").mkdirSync(aus, { recursive: true });
let fehler = 0, anz = 0; const ok = (t, p, i) => { anz++; console.log((p ? "ok   " : "FAIL ") + t + (i ? " — " + i : "")); if (!p) fehler++; };
const monday = () => { const d = new Date(), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); const f = x => String(x).padStart(2, "0"); return d.getFullYear() + f(d.getMonth() + 1) + f(d.getDate()); };
const YMD = monday(); let z = 0;
const ev = (o) => Object.assign({ ereignis_id: "FA-E-en-" + (++z), typ: "ausgabe", zeit: new Date().toISOString(), ausgabestelle_id: "FA-R-14729140-0001", kasse: 1, quelle: "retail", buchung_id: "FA-X-en-" + z,
  gutschein_id: "FA-V-" + YMD + "-000227", papierkarte_id: "FA-PK-14729140-000068", haushalt_id: "FA-HH-14729140-000123", periode_id: "FA-PER-" + YMD, weg: "lebensmittelkarte", demo: false,
  positionen: [{ artikel_id: "water", menge: 20, einheit: "L" }] }, o || {});
const sim = async (pfad, body) => { await fetch(wurzel + pfad, { method: "POST", body: JSON.stringify(body || {}) }); };
const rest = (p, sel) => p.evaluate(s => { const t = document.querySelector(s + " .lk-tabelle tbody tr"); const d = [...t.querySelectorAll("td")]; return d[d.length - 1].innerText.replace(/\u00a0/g, " ").trim(); }, sel);

(async () => {
  await sim("/__sim/reset");
  for (const [bn, bt, opt] of [["chrome", pw.chromium, { executablePath: process.env.CHROME || "/usr/bin/google-chrome" }], ["firefox", pw.firefox, {}]]) {
    await sim("/__sim/reset");
    const b = await bt.launch(opt);
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "en-GB" });
    const p = await c.newPage(); const errs = [], bad = [], v1 = [];
    p.on("pageerror", e => errs.push(String(e)));
    p.on("response", r => { if (r.status() >= 400) bad.push(r.status() + " " + r.url()); if (/\/v1\//.test(r.url())) v1.push(r.request().method() + " " + r.url()); });
    await p.goto(base + "/customer-app/", { waitUntil: "networkidle" });
    ok(bn + ': page language en-GB, title "FoodAllo – Sampletown"', (await p.evaluate(() => document.documentElement.lang)) === "en-GB" && (await p.title()) === "FoodAllo – Sampletown", await p.title());
    let sw = null;
    for (let i = 0; i < 20 && !sw; i++) { sw = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? { scope: r.scope, aktiv: !!(r.active) } : null; }); if (!sw) await p.waitForTimeout(250); }
    ok(bn + ": service worker registered, scope = /en/customer-app/", !!sw && new URL(sw.scope).pathname === "/en/customer-app/", JSON.stringify(sw));
    await p.click("#btn-besucher-meier"); await p.waitForSelector(".lk-zusatzkarte"); await p.waitForTimeout(800);
    ok(bn + ": Meier has the food ration card and the drinking water ration card, no failed files", (await p.$$eval(".lebensmittelkarte", x => x.length)) === 2 && bad.length === 0, bad.join(" | "));
    ok(bn + ": card titles are \"Food ration card\" and \"Drinking water ration card\"", JSON.stringify(await p.$$eval(".lebensmittelkarte h2", h => h.map(x => x.childNodes[0].textContent.trim()))) === JSON.stringify(["Food ration card", "Drinking water ration card"]));
    ok(bn + ": sync reads /en/v1/ereignisse and /en/v1/status (same origin, GET only, never /v1/ or /de/v1/)", v1.length >= 1 && v1.every(x => x.startsWith("GET ") && new URL(x.split(" ")[1]).origin === wurzel && ["/en/v1/ereignisse", "/en/v1/status"].includes(new URL(x.split(" ")[1]).pathname)) && v1.some(x => new URL(x.split(" ")[1]).pathname === "/en/v1/ereignisse"), v1.join(" | "));
    ok(bn + ": drinking water ration card starts at 56 litres", (await rest(p, ".lk-zusatzkarte")) === "56 litres");
    ok(bn + ": regular card 8 kg (en-GB units)", (await rest(p, ".lebensmittelkarte:not(.lk-zusatzkarte)")) === "8 kg");
    // German data set must not influence the English app
    await sim("/__sim", { ereignisse: [ev({ ereignis_id: "FA-E-de-1", buchung_id: "FA-X-de-1" })] });
    await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(1000);
    ok(bn + ": event in the German data set (/v1/) does not appear (still 56 litres)", (await rest(p, ".lk-zusatzkarte")) === "56 litres", await rest(p, ".lk-zusatzkarte"));
    await sim("/__sim/en", { ereignisse: [ev()] });
    await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(1000);
    ok(bn + ": event in the English data set (/en/v1/) appears (36 litres)", (await rest(p, ".lk-zusatzkarte")) === "36 litres", await rest(p, ".lk-zusatzkarte"));
    ok(bn + ": regular card unchanged (8 kg)", (await rest(p, ".lebensmittelkarte:not(.lk-zusatzkarte)")) === "8 kg");
    ok(bn + ": status shows \"Partly collected\"", /Partly collected/.test(await p.innerText(".lk-zusatzkarte .lk-status")), await p.innerText(".lk-zusatzkarte .lk-status"));
    // Demo reset on the local demo server (GET /en/v1/status: generation + 1, small stand): card open again without reloading, German data set and keys untouched
    const gen0 = await (await fetch(wurzel + "/en/v1/status")).json(), genDe0 = await (await fetch(wurzel + "/de/v1/status")).json();
    await sim("/__sim/zuruecksetzen/en");
    await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(1200);
    const gen1 = await (await fetch(wurzel + "/en/v1/status")).json(), genDe1 = await (await fetch(wurzel + "/de/v1/status")).json();
    ok(bn + ": demo reset: generation " + gen0.generation + " -> " + gen1.generation + " (/en/v1/status), drinking water ration card back to 56 litres without reloading", gen1.generation === gen0.generation + 1 && genDe1.generation === genDe0.generation && (await rest(p, ".lk-zusatzkarte")) === "56 litres" && (await p.evaluate(() => localStorage.getItem("foodallo.abgleich.generation.en"))) === String(gen1.generation), await rest(p, ".lk-zusatzkarte"));
    await sim("/__sim/en", { ereignisse: [ev({ ereignis_id: "FA-E-en-after-reset", buchung_id: "FA-X-en-after-reset" })] });
    await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(1000);
    ok(bn + ": can be redeemed again after the reset (36 litres)", (await rest(p, ".lk-zusatzkarte")) === "36 litres", await rest(p, ".lk-zusatzkarte"));
    const cacheKeys = await p.evaluate(async () => { const out = []; for (const n of await caches.keys()) { const c = await caches.open(n); for (const r of await c.keys()) out.push(n + " " + new URL(r.url).pathname); } return out; });
    ok(bn + ": cache foodallo-customer-app-en-5 only, no /v1/ entries, nothing outside /en/customer-app/", cacheKeys.length > 10 && cacheKeys.every(k => /^foodallo-customer-app-en-5 \/en\/customer-app\//.test(k)) && !cacheKeys.some(k => /\/v1\//.test(k)), cacheKeys.slice(0, 2).join(" | "));
    const keys = await p.evaluate(() => Object.keys(localStorage));
    ok(bn + ": own storage keys (\"foodallo.customer.en.\"), none of the German ones", keys.some(k => k.startsWith("foodallo.customer.en.")) && !keys.some(k => /^foodallo\.customer\.(session|local_persons|seeded_period)/.test(k)), keys.join(","));
    await c.setOffline(true);
    await p.reload({ waitUntil: "load" }).catch(() => {});
    await p.waitForTimeout(1500);
    const offline = await p.evaluate(() => ({ titel: document.title, text: document.body.innerText.length, banner: (document.getElementById("online-banner") || {}).innerText || "" }));
    ok(bn + ": offline reload from the service worker cache, English offline banner", offline.text > 200 && /offline/i.test(offline.banner) && !/[äöüß]|Internet\./.test(offline.banner), JSON.stringify(offline));
    await c.setOffline(false);
    await p.screenshot({ path: `${aus}/en-meier-${bn}.png`, fullPage: true });
    ok(bn + ": no script errors", errs.length === 0, errs.join(" | "));
    await b.close();
  }
  console.log((fehler ? "FAIL " : "") + "FAILS " + fehler + " (" + anz + " checks)"); process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
