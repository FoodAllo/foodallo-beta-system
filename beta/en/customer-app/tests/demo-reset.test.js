// Browser test, English Customer App: demo reset (generation from GET /en/v1/status) against a SIMULATED server (page.route, no real request).
// Generation 1 -> redemptions -> generation 2 and a small stand again: server events and local redemptions discarded, cards (Meier, Meier drinking water ration card, Becker) open again; reload after a reset while the tab was closed;
// Backward compatible: /status 404, without generation or no JSON: nothing discarded, polling continues, the old "stand smaller" fallback still works; GET only. Chrome and Firefox.
// Usage: node demo-reset.test.js http://127.0.0.1:8851   (local server, e.g. lokaler-server.js in this folder; the app is served under /en/customer-app/)
"use strict";
const pw = require(process.env.PLAYWRIGHT || "playwright");
const base = (process.argv[2] || "").replace(/\/$/, "");
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(base)) { console.error("Local base URL only."); process.exit(2); }
const APP = "/en/customer-app/", LAND = "en", WASSER = "56 litres";
const FREMD = LAND === "de" ? ["foodallo.abgleich.retail.en.v1", "foodallo.retail.en.ereignisse.v1", "foodallo.abgleich.generation.en"] : ["foodallo.abgleich.retail.v1", "foodallo.retail.ereignisse.v1", "foodallo.abgleich.generation.de"];
const RETAIL_LOKAL = LAND === "de" ? "foodallo.retail.ereignisse.v1" : "foodallo.retail.en.ereignisse.v1";
const DEZ = LAND === "de" ? "," : ".";
const GEN_KEY = "foodallo.abgleich.generation." + LAND;
let fehler = 0, anz = 0;
const ok = (t, p, i) => { anz++; console.log((p ? "ok   " : "FAIL ") + t + (i ? " — " + i : "")); if (!p) fehler++; };
const monday = () => { const d = new Date(), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); const f = x => String(x).padStart(2, "0"); return d.getFullYear() + f(d.getMonth() + 1) + f(d.getDate()); };
const YMD = monday();
const K = {
  meier: { knopf: "#btn-besucher-meier", hh: "FA-HH-14729140-000123", pk: "FA-PK-14729140-000123", gut: "FA-V-" + YMD + "-000229" },
  zusatz: { hh: "FA-HH-14729140-000123", pk: "FA-PK-14729140-000068", gut: "FA-V-" + YMD + "-000227" },
  becker: { knopf: "#btn-besucher-becker", hh: "FA-HH-14729140-900001", pk: "FA-PK-14729140-900001", gut: "FA-V-" + YMD + "-900001" }
};
let zaehler = 0;
const ereignis = (k, o) => Object.assign({ ereignis_id: "FA-E-reset-" + (++zaehler), typ: "ausgabe", zeit: new Date().toISOString().replace("Z", "+00:00"), ausgabestelle_id: "FA-R-14729140-0001", kasse: 1, quelle: "retail",
  buchung_id: "FA-X-" + YMD + "-R" + zaehler, gutschein_id: k.gut, rezept_id: null, papierkarte_id: k.pk, haushalt_id: k.hh, periode_id: "FA-PER-" + YMD, weg: "lebensmittelkarte", demo: false,
  positionen: [{ artikel_id: "wheat_flour", menge: 2, einheit: "kg" }] }, o || {});
const wasser = () => ereignis(K.zusatz, { positionen: [{ artikel_id: "water", menge: 20, einheit: "L" }] });
const rest = (p, sel) => p.evaluate(s => { const t = document.querySelector(s + " .lk-tabelle tbody tr"); if (!t) return null; const d = [...t.querySelectorAll("td")]; return d[d.length - 1].innerText.replace(/\u00a0/g, " ").trim(); }, sel);
const REG = ".lebensmittelkarte:not(.lk-zusatzkarte)", ZUS = ".lk-zusatzkarte";
const zelle = (p, sel, zeile) => p.evaluate(([s, z]) => { const t = document.querySelectorAll(s + " .lk-tabelle tbody tr")[z]; if (!t) return null; const d = [...t.querySelectorAll("td")]; return d[d.length - 1].innerText.replace(/\u00a0/g, " ").trim(); }, [sel, zeile]);
// waits for the value in the given row (a focus event is repeated every ~0.7 s, as a user returning to the tab would; the 12 s timer would do the same)
const warte = async (p, sel, wert, ms, zeile) => { const ende = Date.now() + (ms || 9000); for (;;) { if ((await zelle(p, sel, zeile || 0)) === wert) return true; if (Date.now() > ende) return false; await fokus(p); await p.waitForTimeout(700); } };
const fokus = p => p.evaluate(() => window.dispatchEvent(new Event("focus")));

// Simulated demo server (page.route, no real request). mode: "ok" = /status with generation, "404", "nogen" (200 without generation), "kaputt" (no JSON)
function neuerServer() { return { gen: 1, modus: "ok", liste: [], log: [] }; }
async function verdrahte(c, s) {
  await c.route("**/v1/ereignisse**", route => {
    const req = route.request(); s.log.push({ m: req.method(), u: req.url() });
    const seit = Number(new URL(req.url()).searchParams.get("seit") || 0);
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ schema: "foodallo.abgleich.retail", version: 1, aktualisiert: new Date().toISOString(), stand: s.liste.length, weitere: false, ereignisse: s.liste.slice(seit) }) });
  });
  await c.route("**/v1/status", route => {
    const req = route.request(); s.log.push({ m: req.method(), u: req.url() });
    if (s.modus === "404") return route.fulfill({ status: 404, contentType: "text/plain", body: "not found" });
    if (s.modus === "kaputt") return route.fulfill({ status: 200, contentType: "text/plain", body: "<html>" });
    const body = { schema: "foodallo.abgleich.status", version: 1, stand: s.liste.length };
    if (s.modus === "ok") body.generation = s.gen;
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(body) });
  });
}
const zuruecksetzen = s => { s.gen++; s.liste = []; };   // Desktop: POST demo-zuruecksetzen -> generation + 1, stand starts small again
async function oeffne(c, wer) {
  const p = await c.newPage(); const errs = []; p.on("pageerror", e => errs.push(String(e)));
  await p.goto(base + APP, { waitUntil: "networkidle" });
  await p.waitForTimeout(400);
  if (!(await p.$(".lebensmittelkarte"))) await p.click(K[wer].knopf);
  await p.waitForSelector(".lebensmittelkarte"); await p.waitForTimeout(500);
  p.fehler = errs; return p;
}
async function neuContext(b) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "en-GB" });
  await c.addInitScript(() => { try { localStorage.setItem("foodallo.abgleich.server.test", "1"); } catch (e) {} });
  return c;
}

(async () => {
  for (const [bn, bt, opt] of [["chrome", pw.chromium, { executablePath: process.env.CHROME || "/usr/bin/google-chrome" }], ["firefox", pw.firefox, {}]]) {
    const b = await bt.launch(opt);
    // --- 1) Meier: food ration card and drinking water ration card, reset while the tab is open
    {
      const s = neuerServer(), c = await neuContext(b); await verdrahte(c, s);
      let p = await oeffne(c, "meier");
      ok(bn + " start: Meier 8 kg and drinking water ration card 56 litres", (await rest(p, REG)) === "8 kg" && (await rest(p, ZUS)) === WASSER, (await rest(p, REG)) + " / " + (await rest(p, ZUS)));
      ok(bn + " generation 1 remembered under the key of this language", (await p.evaluate(k => localStorage.getItem(k), GEN_KEY)) === "1");
      // other language: keys must survive; own same-browser data: must be discarded by the reset
      await p.evaluate(([f, rl, ymd]) => {
        f.forEach(k => localStorage.setItem(k, "KEEP"));
        localStorage.setItem("foodallo.abgleich." + (rl.indexOf(".en.") > 0 ? "retail.en.v1" : "retail.v1"), JSON.stringify({ schema: "foodallo.abgleich.retail", version: 1, ereignisse: [] }));
      }, [FREMD, RETAIL_LOKAL, YMD]);
      s.liste.push(ereignis(K.meier), wasser()); await fokus(p);
      ok(bn + " redemptions appear (6 kg, 36 litres)", (await warte(p, REG, "6 kg")) && (await warte(p, ZUS, LAND === "de" ? "36 Liter" : "36 litres")), (await rest(p, REG)) + " / " + (await rest(p, ZUS)));
      ok(bn + " status shows Partly collected", /Partly collected/.test(await p.innerText(REG + " .lk-status")));
      // reset: generation 2, stand starts small again
      zuruecksetzen(s); await fokus(p);
      ok(bn + " reset (generation 2, small stand): both cards open again (8 kg, 56 litres) without reloading", (await warte(p, REG, "8 kg")) && (await warte(p, ZUS, WASSER)), (await rest(p, REG)) + " / " + (await rest(p, ZUS)));
      ok(bn + " generation 2 remembered", (await p.evaluate(k => localStorage.getItem(k), GEN_KEY)) === "2");
      ok(bn + " reset does not touch the keys of the other language", (await p.evaluate(f => f.every(k => localStorage.getItem(k) === "KEEP"), FREMD)));
      ok(bn + " local Retail redemptions of this app removed", (await p.evaluate(k => localStorage.getItem(k), RETAIL_LOKAL)) === null);
      // redeem again in the new generation (stand starts small, still works)
      s.liste.push(ereignis(K.meier)); await fokus(p);
      ok(bn + " can be redeemed again after the reset (6 kg)", await warte(p, REG, "6 kg"), await rest(p, REG));
      // tab closed during the next reset, reopened with generation 3
      await p.close(); zuruecksetzen(s);
      p = await oeffne(c, "meier");
      ok(bn + " tab closed during the reset, reopened with generation 3: cards open, generation 3 remembered", (await warte(p, REG, "8 kg")) && (await warte(p, ZUS, WASSER)) && (await p.evaluate(k => localStorage.getItem(k), GEN_KEY)) === "3", (await rest(p, REG)) + " gen " + (await p.evaluate(k => localStorage.getItem(k), GEN_KEY)));
      ok(bn + " GET only to the server (events and status)", s.log.length >= 6 && s.log.every(x => x.m === "GET") && s.log.some(x => /\/v1\/status$/.test(x.u)), "requests " + s.log.length);
      ok(bn + " status URL derived from the events URL", s.log.filter(x => /status$/.test(x.u)).every(x => new URL(x.u).pathname === "/en/v1/status"), [...new Set(s.log.filter(x => /status$/.test(x.u)).map(x => new URL(x.u).pathname))].join(","));
      ok(bn + " no script errors", p.fehler.length === 0, p.fehler.join("|"));
      await c.close();
    }
    // --- 2) Becker: same-browser redemptions (Retail in this browser) and server events are both discarded
    {
      const s = neuerServer(), c = await neuContext(b); await verdrahte(c, s);
      const p = await oeffne(c, "becker");
      ok(bn + " Becker: start 6 kg", (await rest(p, REG)) === "6 kg", await rest(p, REG));
      s.liste.push(ereignis(K.becker)); await p.evaluate(([k, g, id]) => { localStorage.setItem(k, JSON.stringify([{ typ: "REDEMPTION_POSTED", ereignis_id: "FA-E-lokal-1", payload: { ausgabebuchung: { buchung_id: "FA-X-lokal-1", gutschein_id: g, artikel_id: "rice", menge: 1.2, status: "gebucht", haushalt_id: id } } }])); }, [RETAIL_LOKAL, K.becker.gut, K.becker.hh]);
      await fokus(p);
      const rows = () => p.$$eval(REG + " .lk-tabelle tbody tr", r => r.map(x => { const d = [...x.querySelectorAll("td")]; return d[d.length - 1].innerText.replace(/\u00a0/g, " ").trim(); }));
      await warte(p, REG, "4 kg");
      const vor = await rows();
      ok(bn + " Becker: server (flour 2 kg) and Retail in the same browser (rice 1.2 kg) both count (4 kg, rice 2.4 kg)", vor[0] === "4 kg" && vor.some(x => x === "2" + DEZ + "4 kg"), vor.join(" | "));
      zuruecksetzen(s); await fokus(p); await warte(p, REG, "6 kg");
      const nach = await rows();
      ok(bn + " Becker open again after the reset, local redemption removed", nach[0] === "6 kg" && !nach.some(x => x === "2" + DEZ + "4 kg") && (await p.evaluate(k => localStorage.getItem(k), RETAIL_LOKAL)) === null, nach.join(" | "));
      ok(bn + " no script errors", p.fehler.length === 0, p.fehler.join("|"));
      await c.close();
    }
    // --- 3) Backward compatibility: /status returns 404 / without generation / no JSON -> nothing wiped, normal polling, old fallback (stand smaller) still works
    for (const modus of ["404", "nogen", "kaputt"]) {
      const s = neuerServer(); s.modus = modus; const c = await neuContext(b); await verdrahte(c, s);
      const p = await oeffne(c, "meier");
      await p.evaluate(k => localStorage.setItem(k, "KEEP-LOCAL"), "foodallo.unrelated.keep");
      s.liste.push(ereignis(K.meier)); await fokus(p);
      ok(bn + " backward compatible (" + modus + "): polling continues normally (6 kg)", await warte(p, REG, "6 kg"), await rest(p, REG));
      ok(bn + " backward compatible (" + modus + "): nothing discarded, no generation stored", (await p.evaluate(k => localStorage.getItem(k), GEN_KEY)) === null && (await p.evaluate(() => localStorage.getItem("foodallo.unrelated.keep"))) === "KEEP-LOCAL" && (await p.evaluate(() => localStorage.getItem("foodallo.abgleich.server.test"))) === "1");
      s.liste.push(ereignis(K.meier, { positionen: [{ artikel_id: "rice", menge: 1.2, einheit: "kg" }] })); await fokus(p);
      ok(bn + " backward compatible (" + modus + "): further redemption arrives (rice 3.6 kg)", await warte(p, REG, "6 kg") && (await warte(p, REG, "3" + DEZ + "6 kg", 9000, 1)));
      s.liste = []; await fokus(p);   // old fallback: server stand smaller than last read
      ok(bn + " backward compatible (" + modus + "): stand-smaller fallback restores 8 kg", await warte(p, REG, "8 kg"), await rest(p, REG));
      ok(bn + " backward compatible (" + modus + "): no script errors", p.fehler.length === 0 && s.log.every(x => x.m === "GET"), p.fehler.join("|"));
      await c.close();
    }
    await b.close();
  }
  console.log((fehler ? "FAIL " : "") + "FAILS " + fehler + " (" + anz + " checks)"); process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
