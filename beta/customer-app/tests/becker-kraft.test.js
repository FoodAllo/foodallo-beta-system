// Zusatzkarte Kraft- und Brennstoffe der Familie Becker (DE Customer App), Chrome, Desktop 1280×900 und mobil 390×844.
// Prüft: Becker sieht unter der Lebensmittelkarte die neue Zusatzkarte (50 Liter Benzin ODER Diesel, Total-Tankstelle Musterstadt,
// eigener Strichcode, Groß-Anzeige); Lebensmittelkarte Becker unverändert; Meier (Lebensmittelkarte + Zusatzkarte Trinkwasser) und
// Müller unverändert; 0 Konsolen-/Skriptfehler, 0 waagrechter Überlauf.
// Aufruf: PLAYWRIGHT=/workspace/fa-tools/node_modules/playwright node becker-kraft.test.js http://127.0.0.1:8871 [ausgabeordner]
"use strict";
const pw = require(process.env.PLAYWRIGHT || "playwright");
const fs = require("fs");
const base = (process.argv[2] || "http://127.0.0.1:8871").replace(/\/$/, "");
const aus = process.argv[3] || "/workspace/customer-becker-kraft-shots";
fs.mkdirSync(aus, { recursive: true });
let fehler = 0, zahl = 0;
const ok = (t, p, i) => { zahl++; console.log((p ? "ok   " : "FAIL ") + t + (i ? " — " + i : "")); if (!p) fehler++; };
const txt = async (p, sel) => (await p.innerText(sel)).replace(/\u00a0/g, " ");
const overflow = p => p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);

(async () => {
  const b = await pw.chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome" });
  for (const [vn, vp] of [["desktop", { width: 1280, height: 900 }], ["mobil390", { width: 390, height: 844 }]]) {
    const c = await b.newContext({ viewport: vp, locale: "de-DE", deviceScaleFactor: vn === "desktop" ? 1 : 2 });
    const p = await c.newPage(); const errs = [];
    p.on("pageerror", e => errs.push(String(e)));
    p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
    const url = base + "/beta/customer-app/";

    // ---- Becker
    await p.goto(url, { waitUntil: "networkidle" });
    await p.screenshot({ path: aus + "/" + vn + "-01-login.png", fullPage: true });
    await p.click("#btn-besucher-becker"); await p.waitForSelector(".lebensmittelkarte"); await p.waitForTimeout(700);
    const karten = await p.$$eval(".lebensmittelkarte", x => x.map(e => ({ zusatz: e.classList.contains("lk-zusatzkarte"), titel: e.querySelector("h2").innerText, nummer: (e.querySelector(".lk-nummer") || {}).innerText,
      code: e.querySelector(".lk-strichcode-platz") ? e.querySelector(".lk-strichcode-platz").getAttribute("data-code") : null })));
    ok(vn + " Becker: zwei Karten (Lebensmittelkarte + Zusatzkarte)", karten.length === 2, JSON.stringify(karten.map(k => k.titel)));
    ok(vn + " Becker: Reihenfolge Lebensmittelkarte, dann Zusatzkarte", karten[0] && !karten[0].zusatz && karten[1] && karten[1].zusatz);
    const lk = await txt(p, ".lebensmittelkarte:not(.lk-zusatzkarte)");
    ok(vn + " Becker: Lebensmittelkarte unverändert (Nummer 900001-77, Strichcode FAPK1472914090000177)", karten[0].nummer === "FA-PK-14729140-900001-77" && karten[0].code === "FAPK1472914090000177");
    ok(vn + " Becker: Lebensmittelkarte ohne Kraftstoff-Zeile", !/Benzin|Diesel|Kraft/.test(lk));
    ok(vn + " Becker: Lebensmittelkarte Mengen 6 kg / 3,6 kg / 1,05 Liter / 3 Rollen", /6 kg/.test(lk) && /3,6 kg/.test(lk) && /1,05 Liter/.test(lk) && /3 Rollen/.test(lk));
    const zk = await txt(p, ".lk-zusatzkarte");
    ok(vn + " Becker: Titel „Zusatzkarte Kraft- und Brennstoffe“", /Zusatzkarte Kraft- und Brennstoffe/.test(karten[1].titel), karten[1].titel);
    ok(vn + " Becker: 50 Liter Benzin ODER Diesel", /Benzin ODER Diesel/.test(zk) && /50 Liter/.test(zk) && /pro Woche/.test(zk));
    ok(vn + " Becker: Total-Tankstelle Musterstadt, nicht Lebensmittelgeschäfte oder Apotheken", /nur Total-Tankstelle Musterstadt/.test(zk) && /nicht in Lebensmittelgeschäften oder Apotheken/.test(zk));
    ok(vn + " Becker: Haushalt Familie Becker, 3 Personen", /Familie Becker/.test(zk) && /Anna Becker, Jonas Becker, Mia Becker/.test(zk));
    ok(vn + " Becker: Status Gültig, laufende Woche", /Status: Gültig/.test(zk) && /Gültig diese Woche/.test(zk));
    ok(vn + " Becker: eigene Kartennummer 900002-74, Strichcode FAPK1472914090000274", karten[1].nummer === "FA-PK-14729140-900002-74" && karten[1].code === "FAPK1472914090000274", karten[1].nummer + " / " + karten[1].code);
    const attr = await p.$eval(".lk-zusatzkarte", e => [e.getAttribute("data-kartenart"), e.getAttribute("data-anlass"), e.getAttribute("data-papierkarte-id"), e.getAttribute("data-ausgabestelle-id")].join("|"));
    ok(vn + " Becker: Kennungen kartenart/anlass/papierkarte/ausgabestelle", attr === "kraftstoff|kraftstoff|FA-PK-14729140-900002|FA-R-14729140-0029", attr);
    const svgOk = await p.$eval(".lk-zusatzkarte .lk-strichcode-platz svg", s => s.querySelectorAll("rect").length > 20 && s.getBoundingClientRect().width > 100);
    ok(vn + " Becker: Strichcode der Zusatzkarte gezeichnet", svgOk);
    const stellen = await txt(p, ".stellen");
    ok(vn + " Becker: „Wo Sie abholen können“ nennt die Total-Tankstelle Musterstadt", /Zusatzkarte Kraft- und Brennstoffe/.test(stellen) && /Total-Tankstelle Musterstadt/.test(stellen) && /Musterstraße 12, 12345 Musterstadt/.test(stellen));
    ok(vn + " Becker: kein waagrechter Überlauf", (await overflow(p)) <= 0, String(await overflow(p)));
    await p.screenshot({ path: aus + "/" + vn + "-02-becker-karten.png", fullPage: true });
    await p.locator(".lk-zusatzkarte").scrollIntoViewIfNeeded();
    await p.locator(".lk-zusatzkarte").screenshot({ path: aus + "/" + vn + "-03-becker-zusatzkarte-kraft.png" });
    // Groß-Anzeige der Zusatzkarte
    await p.locator(".lk-zusatzkarte button.lk-gross-knopf").click(); await p.waitForSelector("#lk-gross"); await p.waitForTimeout(400);
    const gross = await p.$eval("#lk-gross", e => ({ label: e.getAttribute("aria-label"), svg: e.querySelectorAll("svg rect").length }));
    ok(vn + " Becker: Groß-Anzeige der Zusatzkarte zeigt 900002-74", /FA-PK-14729140-900002-74/.test(gross.label || "") && gross.svg > 20, JSON.stringify(gross.label));
    ok(vn + " Becker: Groß-Anzeige ohne waagrechten Überlauf", (await overflow(p)) <= 0);
    await p.screenshot({ path: aus + "/" + vn + "-04-becker-zusatzkarte-gross.png" });
    await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    ok(vn + " Becker: Groß-Anzeige mit Escape geschlossen", !(await p.$("#lk-gross")));

    // Abholung auf die Zusatzkarte (simulierter Abgleich im Browser): 20 Liter Benzin → Rest 30 Liter, Lebensmittelkarte unverändert
    const YMD = (() => { const d = new Date(), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); const f = x => String(x).padStart(2, "0"); return d.getFullYear() + f(d.getMonth() + 1) + f(d.getDate()); })();
    await p.evaluate((ymd) => {
      localStorage.setItem("foodallo.abgleich.retail.v1", JSON.stringify({ schema: "foodallo.abgleich.retail", version: 1, ereignisse: [{
        ereignis_id: "FA-E-kraft-test-1", typ: "ausgabe", zeit: new Date().toISOString(), ausgabestelle_id: "FA-R-14729140-0029", kasse: 1, quelle: "retail",
        buchung_id: "FA-X-kraft-test-1", gutschein_id: "FA-V-" + ymd + "-900002", papierkarte_id: "FA-PK-14729140-900002", haushalt_id: "FA-HH-14729140-900001",
        periode_id: "FA-PER-" + ymd, weg: "lebensmittelkarte", positionen: [{ artikel_id: "benzin", menge: 20, einheit: "L" }], demo: true }] }));
      window.dispatchEvent(new Event("storage"));
    }, YMD);
    await p.waitForTimeout(600);
    const restK = await p.evaluate(() => { const t = document.querySelector(".lk-zusatzkarte .lk-tabelle tbody tr"); const d = [...t.querySelectorAll("td")]; return d.map(x => x.innerText.replace(/\u00a0/g, " ").trim()); });
    ok(vn + " Becker: 20 Liter Benzin abgeholt → Zusatzkarte zeigt abgeholt 20 Liter, Rest 30 Liter", restK[1] === "20 Liter" && restK[2] === "30 Liter", restK.join(" | "));
    const lk2 = await txt(p, ".lebensmittelkarte:not(.lk-zusatzkarte)");
    ok(vn + " Becker: Kraftstoff-Abholung zählt nicht auf der Lebensmittelkarte", !/Teilweise abgeholt/.test(lk2) && /6 kg/.test(lk2));
    await p.locator(".lk-zusatzkarte").screenshot({ path: aus + "/" + vn + "-05-becker-zusatzkarte-teilweise.png" });
    await p.evaluate(() => localStorage.removeItem("foodallo.abgleich.retail.v1"));

    // ---- Meier
    await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await p.goto(url, { waitUntil: "networkidle" });
    await p.click("#btn-besucher-meier"); await p.waitForSelector(".lk-zusatzkarte"); await p.waitForTimeout(700);
    const mk = await p.$$eval(".lebensmittelkarte", x => x.map(e => ({ titel: e.querySelector("h2").innerText, nummer: (e.querySelector(".lk-nummer") || {}).innerText })));
    ok(vn + " Meier: zwei Karten, Zusatzkarte Trinkwasser", mk.length === 2 && /Zusatzkarte Trinkwasser/.test(mk[1].titel), JSON.stringify(mk));
    ok(vn + " Meier: Nummern 000123-07 und 000068-75", mk[0].nummer === "FA-PK-14729140-000123-07" && mk[1].nummer === "FA-PK-14729140-000068-75");
    const mw = await txt(p, ".lk-zusatzkarte");
    ok(vn + " Meier: Trinkwasser 56 Liter, 14 Liter je Person", /56 Liter/.test(mw) && /14 Liter je Person/.test(mw));
    ok(vn + " Meier: Hinweis „im Geschäft vor“ unverändert", /Zeigen Sie die Karte im Geschäft vor/.test(mw));
    const ganz = await txt(p, "#voucher-root");
    ok(vn + " Meier: keine Kraftstoff-Zusatzkarte", !/Kraft- und Brennstoffe|Benzin|Diesel|Total-Tankstelle/.test(ganz));
    ok(vn + " Meier: kein waagrechter Überlauf", (await overflow(p)) <= 0, String(await overflow(p)));
    await p.screenshot({ path: aus + "/" + vn + "-06-meier-karten.png", fullPage: true });
    await p.locator(".lk-zusatzkarte").screenshot({ path: aus + "/" + vn + "-07-meier-zusatzkarte-trinkwasser.png" });

    // ---- Müller
    await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await p.goto(url, { waitUntil: "networkidle" });
    await p.click("#btn-besucher-mueller"); await p.waitForTimeout(1200);
    const mu = await txt(p, "#voucher-root");
    ok(vn + " Müller: keine Lebensmittelkarte, Authentifizierung steht aus", !(await p.$(".lebensmittelkarte")) && /Authentifizierung steht aus|geprüft|Prüfung/i.test(mu));
    ok(vn + " Müller: keine Zusatzkarte", !/Zusatzkarte/.test(mu));
    ok(vn + " Müller: kein waagrechter Überlauf", (await overflow(p)) <= 0);
    await p.screenshot({ path: aus + "/" + vn + "-08-mueller.png", fullPage: true });

    ok(vn + ": 0 Konsolen-/Skriptfehler", errs.length === 0, errs.join(" | "));
    await c.close();
  }
  await b.close();
  console.log("CHECKS " + zahl + " FAILS " + fehler); process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
