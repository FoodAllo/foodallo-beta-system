// English Customer App, all views in Chrome and Firefox: scans the rendered text and attributes (visible text, aria-labels, titles, alt, options, page title,
// alerts) for German leftovers and forbidden words, checks en-GB dates, number formats and units, and takes 360 px screenshots (Chrome).
// Usage: node en-ansichten.test.js http://127.0.0.1:8841/en [screenshot folder]   (default folder: tests/screenshots/en)
"use strict";
const pw = require(process.env.PLAYWRIGHT || "playwright"), fs = require("fs"), path = require("path");
const R = require("./en-textregeln.js");
const base = (process.argv[2] || "http://127.0.0.1:8841/en").replace(/\/$/, "");
const aus = process.argv[3] || path.join(__dirname, "screenshots/en");
fs.mkdirSync(aus, { recursive: true });
let fehler = 0, anz = 0; const ok = (t, p, i) => { anz++; console.log((p ? "ok   " : "FAIL ") + t + (i ? " — " + i : "")); if (!p) fehler++; };
const MONATE = "January|February|March|April|May|June|July|August|September|October|November|December";
const sammle = (p, sel) => p.evaluate((s) => {
  const root = s ? document.querySelector(s) : document.body, out = [];
  out.push(s ? root.innerText : root.innerText);
  root.querySelectorAll("[aria-label],[title],[alt],[placeholder]").forEach(e => ["aria-label", "title", "alt", "placeholder"].forEach(a => { const v = e.getAttribute(a); if (v) out.push(v); }));
  root.querySelectorAll("option").forEach(o => out.push(o.textContent));
  return out.join("\n").replace(/\u00a0/g, " ");
}, sel || null);
const pruefe = (name, text) => {
  const d = R.deutscheReste(text), v = R.verbotene(text);
  ok(name + ": no German leftovers", d.length === 0, d.join(","));
  ok(name + ": no forbidden words", v.length === 0, v.join(","));
  ok(name + ": no dd.mm.yyyy dates, no decimal commas, no German units", !/\b\d{1,2}\.\d{1,2}\.\d{4}\b/.test(text) && !/\d,\d+\s*(kg|litres|rolls|per cent)/.test(text) && !/\b(Liter|Rolle|Rollen|Kilogramm)\b/.test(text), (text.match(/\b\d{1,2}\.\d{1,2}\.\d{4}\b|\d,\d+\s*\w+|\b(Liter|Rolle|Rollen|Kilogramm)\b/) || [""])[0]);
};
(async () => {
  for (const [bn, bt, opt] of [["chrome", pw.chromium, { executablePath: process.env.CHROME || "/usr/bin/google-chrome" }], ["firefox", pw.firefox, {}]]) {
    const b = await bt.launch(opt);
    const c = await b.newContext({ viewport: { width: 360, height: 800 }, locale: "en-GB", deviceScaleFactor: 2 });
    const p = await c.newPage(); const errs = [], dialogs = [];
    p.on("pageerror", e => errs.push(String(e)));
    p.on("dialog", d => { dialogs.push(d.message()); d.dismiss(); });
    let nr = 0; const shot = async (name) => { if (bn === "chrome") await p.screenshot({ path: path.join(aus, `en-${String(++nr).padStart(2, "0")}-${name}-360-chrome.png`), fullPage: true }); };
    const goto = async (u) => { await p.goto(base + u, { waitUntil: "networkidle" }); await p.waitForTimeout(400); };
    await goto("/customer-app/");
    // static text of all views (also hidden sections) and the page title
    const statisch = await p.evaluate(() => [document.title, document.body.textContent.replace(/\s+/g, " ")].join("\n"));
    pruefe(bn + " page (all sections, title)", statisch);
    ok(bn + ': title "FoodAllo – Sampletown", theme and description English', (await p.title()) === "FoodAllo – Sampletown" && /Sampletown/.test(await p.getAttribute('meta[name="description"]', "content")));
    pruefe(bn + " login", await sammle(p, "main")); await shot("login");
    ok(bn + ": the three visitor buttons read (food ration card) / (authentication pending) / (food ration card)", JSON.stringify(await p.$$eval(".besucher-zugang button", x => x.map(e => e.textContent.trim()))) === JSON.stringify(["Try as the Meier family (food ration card)", "Try as the Mueller family (authentication pending)", "Try as the Becker family (food ration card)"]));
    // login error
    await p.fill("#person-id", "nobody"); await p.fill("#pin", "0"); await p.click("#login-form button[type=submit]"); await p.waitForTimeout(500);
    pruefe(bn + " login error", await sammle(p, "main"));
    // eID
    await p.click("#btn-eid"); await p.waitForTimeout(200); pruefe(bn + " online ID card view", await sammle(p, "main")); await shot("online-id");
    await p.fill("#eid-nachname", "Nobody"); await p.fill("#eid-ausweis", "1"); await p.click("#eid-form button[type=submit]"); await p.waitForTimeout(300);
    pruefe(bn + " online ID card error", await sammle(p, "main")); await shot("online-id-error");
    await p.click("#btn-back-eid");
    // registration office
    await p.click("#btn-melde"); await p.waitForTimeout(200); pruefe(bn + " registration office view", await sammle(p, "main")); await shot("registration-office");
    await p.fill("#melde-nachname", "Nobody"); await p.fill("#melde-ausweis", "1"); await p.click("#melde-form button[type=submit]"); await p.waitForTimeout(300);
    pruefe(bn + " registration office error", await sammle(p, "main"));
    await p.click("#btn-back-melde");
    // first-time registration
    await p.click("#btn-register"); await p.waitForTimeout(200); pruefe(bn + " first-time registration view", await sammle(p, "main")); await shot("register");
    await p.click("#register-form button[type=submit]"); await p.waitForTimeout(1200); pruefe(bn + " after registration (waiting)", await sammle(p, "main")); await shot("registered-waiting");
    await p.click("#btn-logout"); await p.waitForTimeout(300);
    // help
    await p.click("#btn-help"); await p.waitForTimeout(200); pruefe(bn + " help", await sammle(p, "main")); await shot("help");
    ok(bn + ": help page lists the English questions", /How do I sign in\?/.test(await p.innerText("#help-root")) && /food ration card/.test(await p.innerText("#help-root")));
    await p.click("#btn-back-help");
    // Müller
    await p.click("#btn-besucher-mueller"); await p.waitForTimeout(800);
    const mt = await sammle(p, "main"); pruefe(bn + " Müller (authentication pending)", mt); await shot("mueller-pending");
    ok(bn + ": Müller has no food ration card and is told the details are being checked", !(await p.$(".lebensmittelkarte")) && /being checked/.test(mt));
    await p.click("#btn-logout"); await p.waitForTimeout(300);
    // Meier
    await p.click("#btn-besucher-meier"); await p.waitForSelector(".lk-zusatzkarte"); await p.waitForTimeout(800);
    const me = await sammle(p, "main"); pruefe(bn + " Meier (food ration card, drinking water ration card, issuing points)", me); await shot("meier-cards");
    ok(bn + ": Meier greeting English, card titles, en-GB date (e.g. 7 December 2026), units litres/kg", /Hello, Meier family/.test(await p.innerText("#who")) && new RegExp("Valid this week: Monday, \\d{1,2} (" + MONATE + ") \\d{4} to Sunday, \\d{1,2} (" + MONATE + ") \\d{4}").test(me) && /56 litres/.test(me) && /8 kg/.test(me), (me.match(/Valid this week[^\n]*/) || [""])[0]);
    ok(bn + ": issuing points are English (Sampletown EX1 1AA, Supermarket, Pharmacy)", /Sampletown EX1 1AA/.test(me) && !/EX1 1AA Sampletown/.test(me) && !/12345/.test(me) && /Pharmacy/.test(me) && /Supermarket/.test(me) && !/Musterstadt/.test(me));
    // large barcode view
    await p.click(".lebensmittelkarte:not(.lk-zusatzkarte) .lk-gross-knopf"); await p.waitForSelector("#lk-gross"); await p.waitForTimeout(400);
    const gr = await p.evaluate(() => document.getElementById("lk-gross").innerText + "\n" + document.getElementById("lk-gross").getAttribute("aria-label") + "\n" + [...document.querySelectorAll("#lk-gross [aria-label]")].map(e => e.getAttribute("aria-label")).join("\n"));
    pruefe(bn + " large barcode view", gr); await shot("meier-barcode-large");
    ok(bn + ": large barcode view texts: Close, Large barcode", /Close/.test(gr) && /Large barcode, card number/.test(gr), gr.replace(/\n/g, " | "));
    await p.keyboard.press("Escape"); await p.waitForTimeout(200);
    // offline banner
    await c.setOffline(true); await p.evaluate(() => window.dispatchEvent(new Event("offline"))); await p.waitForTimeout(300);
    pruefe(bn + " offline banner", await p.evaluate(() => document.getElementById("online-banner").innerText)); await shot("meier-offline");
    await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event("online")));
    await p.click("#btn-logout"); await p.waitForTimeout(300);
    // Becker
    await p.click("#btn-besucher-becker"); await p.waitForSelector(".lebensmittelkarte"); await p.waitForTimeout(800);
    const be = await sammle(p, "main"); pruefe(bn + " Becker (food ration card)", be); await shot("becker-card");
    ok(bn + ": Becker is one food ration card with the same layout (no drinking water ration card), 6 kg flour", (await p.$$eval(".lebensmittelkarte", x => x.length)) === 1 && /Food ration card/.test(be) && /6 kg/.test(be));
    // same structure as Meier (decision: Meier looks like Becker): element/class signature of the first card
    const sig = () => p.evaluate(() => [...document.querySelector(".lebensmittelkarte").querySelectorAll("*")].map(e => e.tagName + "." + e.className).join(" "));
    const sigBecker = await sig();
    await p.click("#btn-logout"); await p.waitForTimeout(300); await p.click("#btn-besucher-meier"); await p.waitForSelector(".lk-zusatzkarte"); await p.waitForTimeout(500);
    ok(bn + ": Meier and Becker food ration cards have the same structure and layout classes", (await sig()) === sigBecker);
    ok(bn + ": drinking water ration card has the same structure as the food ration card", await p.evaluate(() => { const s = e => [...e.querySelectorAll("*")].map(x => x.tagName + "." + (x.getAttribute("class") || "").replace(/\blk-zusatzkarte\b/, "").trim()).join(" "); const k = [...document.querySelectorAll(".lebensmittelkarte")]; return s(k[0]) .replace(/\s+/g, " ").split(" ").filter(x => !/^(TR|TD|TH|P)\./.test(x) || true).length > 0 && k[0].querySelectorAll("h2, .lk-code, .lk-tabelle, .lk-meta, .lk-status, .lk-gueltig").length === k[1].querySelectorAll("h2, .lk-code, .lk-tabelle, .lk-meta, .lk-status, .lk-gueltig").length; }));
    ok(bn + ": no alerts shown", dialogs.length === 0, dialogs.join(" | "));
    ok(bn + ": no script errors", errs.length === 0, errs.join(" | "));
    await b.close();
  }
  console.log((fehler ? "FAIL " : "") + "FAILS " + fehler + " (" + anz + " checks)"); process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
