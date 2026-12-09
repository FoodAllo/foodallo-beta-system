// Customer App unter /de/customer-app/ auf einem Host, der nicht github.io ist (lokale Nachbildung des Demo-Servers, Port 8831):
// Service Worker mit Bereich = eigenes Verzeichnis, relative Pfade, Abgleich über relative Adresse /v1/ereignisse (gleicher Ursprung), /v1/ nie im Cache.
// Aufruf: node de-pfad-server.test.js http://127.0.0.1:8831/de [ausgabeordner]
"use strict";
const pw = require(process.env.PLAYWRIGHT || "playwright");
const base = (process.argv[2] || "http://127.0.0.1:8831/de").replace(/\/$/, ""), wurzel = base.replace(/\/de$/, "");
const aus = process.argv[3] || "/tmp/de-pfad";
require("fs").mkdirSync(aus, { recursive: true });
let fehler = 0; const ok = (t, p, i) => { console.log((p ? "ok   " : "FAIL ") + t + (i ? " — " + i : "")); if (!p) fehler++; };
const monday = () => { const d = new Date(), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); const f = x => String(x).padStart(2, "0"); return d.getFullYear() + f(d.getMonth() + 1) + f(d.getDate()); };
const YMD = monday(); let z = 0;
const ev = (o) => Object.assign({ ereignis_id: "FA-E-de-" + (++z), typ: "ausgabe", zeit: new Date().toISOString(), ausgabestelle_id: "FA-R-14729140-0001", kasse: 1, quelle: "retail", buchung_id: "FA-X-de-" + z,
  gutschein_id: "FA-V-" + YMD + "-000227", papierkarte_id: "FA-PK-14729140-000068", haushalt_id: "FA-HH-14729140-000123", periode_id: "FA-PER-" + YMD, weg: "lebensmittelkarte", demo: false,
  positionen: [{ artikel_id: "water", menge: 20, einheit: "L" }] }, o || {});
const sim = async (pfad, body) => { await fetch(wurzel + pfad, { method: "POST", body: JSON.stringify(body || {}) }); };
const rest = (p, sel) => p.evaluate(s => { const t = document.querySelector(s + " .lk-tabelle tbody tr"); const d = [...t.querySelectorAll("td")]; return d[d.length - 1].innerText.replace(/\u00a0/g, " ").trim(); }, sel);

(async () => {
  await sim("/__sim/reset");
  for (const [bn, bt, opt] of [["chrome", pw.chromium, { executablePath: process.env.CHROME || "/usr/bin/google-chrome" }], ["firefox", pw.firefox, {}]]) {
    await sim("/__sim/reset");
    const b = await bt.launch(opt);
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "de-DE" });
    const p = await c.newPage(); const errs = [], bad = [], v1 = [];
    p.on("pageerror", e => errs.push(String(e)));
    p.on("response", r => { if (r.status() >= 400) bad.push(r.status() + " " + r.url()); if (/\/v1\//.test(r.url())) v1.push(r.request().method() + " " + r.url()); });
    await p.goto(base + "/customer-app/", { waitUntil: "networkidle" });
    // Service Worker
    let sw = null;
    for (let i = 0; i < 20 && !sw; i++) { sw = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? { scope: r.scope, aktiv: !!(r.active) } : null; }); if (!sw) await p.waitForTimeout(250); }
    ok(bn + ": Service Worker registriert, Bereich = /de/customer-app/", !!sw && new URL(sw.scope).pathname === "/de/customer-app/", JSON.stringify(sw));
    await p.click("#btn-besucher-meier"); await p.waitForSelector(".lk-zusatzkarte"); await p.waitForTimeout(800);
    ok(bn + ": Meier mit Lebensmittelkarte und Zusatzkarte, keine fehlgeschlagenen Dateien", (await p.$$eval(".lebensmittelkarte", x => x.length)) === 2 && bad.length === 0, bad.join(" | "));
    ok(bn + ": Abgleich über relative Adresse /v1/ereignisse (gleicher Ursprung), nur GET", v1.length >= 1 && v1.every(x => x.startsWith("GET ") && new URL(x.split(" ")[1]).origin === wurzel), v1.join(" | "));
    ok(bn + ": Zusatzkarte Start 56 Liter", (await rest(p, ".lk-zusatzkarte")) === "56 Liter");
    // Server bekommt eine Trinkwasser-Abholung der Zusatzkarte
    await sim("/__sim", { ereignisse: [ev()] });
    await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(1000);
    ok(bn + ": Trinkwasser-Abholung vom gleichen Ursprung erscheint (36 Liter)", (await rest(p, ".lk-zusatzkarte")) === "36 Liter", await rest(p, ".lk-zusatzkarte"));
    ok(bn + ": reguläre Karte unverändert (8 kg)", (await rest(p, ".lebensmittelkarte:not(.lk-zusatzkarte)")) === "8 kg");
    // Demo-Reset am lokalen Demo-Server (GET /v1/status: generation + 1, Stand klein): Zusatzkarte ohne Neuladen wieder offen
    const gen0 = await (await fetch(wurzel + "/de/v1/status")).json();
    await sim("/__sim/zuruecksetzen");
    await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(1200);
    const gen1 = await (await fetch(wurzel + "/de/v1/status")).json();
    ok(bn + ": Demo-Reset: generation " + gen0.generation + " -> " + gen1.generation + ", Zusatzkarte wieder 56 Liter ohne Neuladen", gen1.generation === gen0.generation + 1 && (await rest(p, ".lk-zusatzkarte")) === "56 Liter" && (await p.evaluate(() => localStorage.getItem("foodallo.abgleich.generation.de"))) === String(gen1.generation), await rest(p, ".lk-zusatzkarte"));
    await sim("/__sim", { ereignisse: [ev({ ereignis_id: "FA-E-de-nach-reset", buchung_id: "FA-X-de-nach-reset" })] });
    await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(1000);
    ok(bn + ": nach dem Reset wieder einlösbar (36 Liter)", (await rest(p, ".lk-zusatzkarte")) === "36 Liter", await rest(p, ".lk-zusatzkarte"));
    // Cache: keine /v1/-Antwort gespeichert
    const cacheKeys = await p.evaluate(async () => { const out = []; for (const n of await caches.keys()) { const c = await caches.open(n); for (const r of await c.keys()) out.push(n + " " + new URL(r.url).pathname); } return out; });
    ok(bn + ": Cache public-22, keine /v1/-Einträge", cacheKeys.some(k => /foodallo-customer-app-public-22 /.test(k)) && !cacheKeys.some(k => /\/v1\//.test(k)), cacheKeys.filter(k => /v1|public/.test(k)).slice(0, 3).join(" | "));
    // Offline nach erstem Laden: App-Shell aus dem Cache
    await c.setOffline(true);
    await p.reload({ waitUntil: "load" }).catch(() => {});
    await p.waitForTimeout(1500);
    const offline = await p.evaluate(() => ({ titel: document.title, karten: document.querySelectorAll(".lebensmittelkarte").length, text: document.body.innerText.length }));
    ok(bn + ": Offline-Neuladen aus dem Service-Worker-Cache", offline.text > 200, JSON.stringify(offline));
    await c.setOffline(false);
    await p.screenshot({ path: `${aus}/de-meier-${bn}.png`, fullPage: true });
    ok(bn + ": keine Skriptfehler", errs.length === 0, errs.join(" | "));
    await b.close();
  }
  console.log("FAILS " + fehler); process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
