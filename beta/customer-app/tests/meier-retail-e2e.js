// ZUSATZ=1: Zusatzkarte Trinkwasser von Familie Meier (000068-75) statt der regulären Karte.
// Customer App (Groß anzeigen, Familie Meier) -> Fake-Kamera -> Retail App liest den Strichcode, bucht lokal -> Desktop zeigt „Es bleibt noch 0“.
// Nur LOKAL: Basis muss ein lokaler Server sein (Demo-Server-Abgleich der Retail App ist nur auf foodallo.github.io aktiv).
// Aufruf: node meier-retail-e2e.js http://127.0.0.1:8830 [ausgabeordner]
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const pw = require(process.env.PLAYWRIGHT || "playwright");
const ZUS = process.env.ZUSATZ === "1";
const base = (process.argv[2] || "").replace(/\/$/, ""), aus = process.argv[3] || "/tmp/meier-retail-e2e";
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(base)) { console.error("Nur lokale Basis-URL erlaubt (keine Einlösung auf dem Live-Server)."); process.exit(2); }
fs.mkdirSync(aus, { recursive: true });
const n = s => String(s || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
let fehler = 0; const ok = (t, p, i) => { console.log((p ? "ok   " : "FAIL ") + t + (i ? " — " + i : "")); if (!p) fehler++; };
(async () => {
  const chrome = { executablePath: process.env.CHROME || "/usr/bin/google-chrome" };
  // 1) Groß-Ansicht der Customer App (Meier) als Bild, Quer 800x360 wie auf dem Telefon
  let b = await pw.chromium.launch(chrome);
  let c = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, locale: "de-DE" });
  let p = await c.newPage();
  await p.goto(base + "/beta/customer-app/", { waitUntil: "networkidle" });
  await p.click("#btn-besucher-meier"); await p.waitForSelector(".lebensmittelkarte");
  await p.locator("button.lk-gross-knopf").nth(ZUS ? 1 : 0).click(); await p.waitForSelector(".lk-gross-box"); await p.waitForTimeout(500);
  const png = path.join(aus, "customer-meier-gross.png"); await p.screenshot({ path: png });
  await b.close();
  const y4m = path.join(aus, "customer-meier-gross.y4m");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-loop", "1", "-i", png, "-t", "3", "-r", "10", "-vf", "scale=1280:-2:flags=neighbor,pad=1280:720:(ow-iw)/2:(oh-ih)/2:white,format=yuv420p", y4m]);
  // 2) Retail liest, bucht lokal; Desktop im selben Browser
  b = await pw.chromium.launch(Object.assign({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--use-file-for-fake-video-capture=" + y4m] }, chrome));
  c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ["camera"], locale: "de-DE" });
  await c.addInitScript(() => { window.print = function () {}; });
  const errs = [];
  const d = await c.newPage(); d.on("pageerror", e => errs.push("desktop " + e));
  await d.goto(base + "/beta/desktop/", { waitUntil: "networkidle" }); await d.fill("#kennung", "sachbearbeitung1"); await d.click("#btn-anmelden");
  await d.click('nav.reiter a[data-view="karten"]');
  const zeile = d.locator('#karten-tabelle tr[data-haushalt="FA-HH-14729140-000123"][data-art="' + (ZUS ? "stoerung" : "regulaer") + '"]');
  await zeile.click();
  const vorher = n(await d.innerText(".kartenblatt"));
  if (ZUS) ok("Desktop vorher: Zusatzkarte 000068-75 mit Rest 56 Liter", /000068-75/.test(vorher) && /Trinkwasser 56 Liter 0 Liter 56 Liter/.test(vorher), vorher.slice(120, 520));
  else
ok("Desktop vorher: Meier-Karte 000123-07 mit Rest 8 kg", /000123-07/.test(vorher) && /Weizenmehl 8 kg 0 kg 8 kg/.test(vorher), vorher.slice(150, 330));
  const r = await c.newPage(); r.on("pageerror", e => errs.push("retail " + e));
  await r.goto(base + "/beta/retail-app/", { waitUntil: "networkidle" });
  await r.locator("#ast-liste button", { hasText: "Netto" }).first().click(); await r.locator("#kasse-liste button").nth(0).click(); await r.click("#schicht-start");
  await r.click('[data-geh="karte"]'); await r.click("#scan-kamera");
  let info = "";
  try { await r.waitForFunction(() => /Haushalt Meier/.test((document.getElementById("person-info") || {}).textContent || ""), null, { timeout: 25000 }); info = n(await r.textContent("#person-info")); }
  catch (e) { info = "nicht erkannt: " + n(await r.textContent("#scan-meldung")); }
  ok("Retail liest den Strichcode der Customer App (Groß anzeigen)", /Haushalt Meier, 4 Personen/.test(info), info);
  if (/Haushalt Meier/.test(info)) {
    await r.locator("#person-liste button").first().click(); await r.waitForSelector("#s-korb:not([hidden])");
    const korb = await r.$$eval("#korb-liste li:not(.gesperrt) .p-name", x => x.map(e => e.innerText.replace(/\s+/g, " ").trim()));
    if (ZUS) ok("Retail Warenkorb: Trinkwasser 56 Liter", korb.length === 1 && /Trinkwasser frei: 56 Liter/.test(korb[0]), korb.join(" | "));
    else
    ok("Retail Warenkorb: 8 kg Mehl, 4,8 kg Reis, 1,4 l Öl, 4 Rollen", korb.length === 4 && /8 kg/.test(korb[0]) && /4,8 kg/.test(korb[1]) && /1,4 Liter/.test(korb[2]) && /4 Rollen/.test(korb[3]), korb.join(" | "));
    for (const a of await r.$$("#korb-liste button.alles")) await a.click();
    await r.click("#korb-buchen"); await r.waitForSelector("#s-beleg:not([hidden])");
    ok("Retail bucht lokal (Beleg)", /Ausgabe gebucht/.test(n(await r.textContent("#beleg"))));
    await r.click("#beleg-start"); await r.click('[data-geh="karte"]'); await r.click("#scan-kamera");
    await r.waitForFunction(() => /bereits vollständig eingelöst/.test((document.getElementById("scan-meldung") || {}).textContent || ""), null, { timeout: 25000 }).catch(() => {});
    ok("Zweiter Scan: bereits vollständig eingelöst", /bereits vollständig eingelöst/.test(n(await r.textContent("#scan-meldung"))));
    await r.click("#kamera-stop").catch(() => {});
  }
  await d.bringToFront(); await d.waitForTimeout(1200); await zeile.click(); await d.waitForTimeout(400);
  const nachher = n(await d.innerText(".kartenblatt"));
  if (ZUS) ok("Desktop nachher: Zusatzkarte Es bleibt noch 0 Liter", /Trinkwasser 56 Liter 56 Liter 0 Liter/.test(nachher), nachher.slice(120, 520));
  else
  ok("Desktop nachher: Es bleibt noch 0 (Mehl, Reis, Öl, Toilettenpapier)", /Weizenmehl 8 kg 8 kg 0 kg/.test(nachher) && /Reis 4,8 kg 4,8 kg 0 kg/.test(nachher) && /Speiseöl 1,4 Liter 1,4 Liter 0 Liter/.test(nachher) && /Toilettenpapier 4 Rollen 4 Rollen 0 Rollen/.test(nachher), nachher.slice(150, 420));
  await d.screenshot({ path: path.join(aus, "desktop-nach-einloesung.png"), fullPage: true });
  // 3) Customer App im selben Browser: Meier zeigt Rest 0 (lokale Retail-Einlösung)
  const k = await c.newPage(); k.on("pageerror", e => errs.push("customer " + e));
  await k.goto(base + "/beta/customer-app/", { waitUntil: "networkidle" }); await k.click("#btn-besucher-meier"); await k.waitForSelector(".lebensmittelkarte"); await k.waitForTimeout(600);
  const tabs = await k.$$eval(".lk-tabelle", ts => ts.map(t => t.innerText.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim()));
  const tab = tabs[0];
  if (ZUS) {
    ok("Customer Zusatzkarte Trinkwasser danach: Es bleibt noch 0 Liter", /Trinkwasser 14 Liter je Person 56 Liter 56 Liter 0 Liter/.test(tabs[1] || ""), tabs[1]);
    ok("Customer reguläre Karte unverändert (Mehl 8 kg)", /Weizenmehl 2 kg je Person 8 kg 8 kg /.test(tab), tab);
    const abg = await k.evaluate(() => { try { return JSON.parse(localStorage.getItem("foodallo.abgleich.retail.v1") || "{}").ereignisse || []; } catch (e) { return []; } });
    ok("Abgleich im selben Browser enthält die Trinkwasser-Ausgabe der Zusatzkarte", abg.some(x => x.typ === "ausgabe" && (x.positionen || []).some(p => p.artikel_id === "water")), JSON.stringify(abg.map(x => [x.typ, x.papierkarte_id, x.gutschein_id, x.positionen])));
  } else
  await k.screenshot({ path: path.join(aus, "customer-meier-nach-einloesung.png"), fullPage: true });
  ok("keine Skriptfehler", errs.length === 0, errs.join(" | "));
  await b.close();
  console.log("FAILS " + fehler); process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
