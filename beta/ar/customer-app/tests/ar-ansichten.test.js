// Arabic Customer App, all views in Chrome at 360 px: RTL direction, scans the rendered text and attributes (visible text, aria-labels, titles, alt, options, page title)
// for German and English leftovers and forbidden words, checks Arabic dates, units and terms, barcode geometry (LTR, not mirrored), server path /ar/v1/, cache and storage keys,
// and takes 360 px screenshots.
// Usage: node ar-ansichten.test.js http://127.0.0.1:8841/ar [screenshot folder]   (default folder: tests/screenshots/ar)
"use strict";
const pw = require(process.env.PLAYWRIGHT || "playwright"), fs = require("fs"), path = require("path");
const R = require("./ar-textregeln.js");
const base = (process.argv[2] || "http://127.0.0.1:8841/ar").replace(/\/$/, ""), wurzel = base.replace(/\/ar$/, "");
const aus = process.argv[3] || path.join(__dirname, "screenshots/ar");
fs.mkdirSync(aus, { recursive: true });
let fehler = 0, anz = 0; const ok = (t, p, i) => { anz++; console.log((p ? "ok   " : "FAIL ") + t + (i ? " — " + i : "")); if (!p) fehler++; };
const MONATE = "يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر";
const ENGLISCH = /(?<![A-Za-z])(the|and|of|to|for|with|from|this|that|your|you|is|are|Sign|Help|Back|Close|card|week|family|litres|litre|rolls|roll|kg|Sampletown|Sampleville|Registration|office|ration|food|water|Please|Hello)(?![A-Za-z])/g;
const sammle = (p, sel) => p.evaluate((s) => {
  const root = s ? document.querySelector(s) : document.body, out = [];
  out.push(root.innerText);
  root.querySelectorAll("[aria-label],[title],[alt],[placeholder]").forEach(e => ["aria-label", "title", "alt", "placeholder"].forEach(a => { const v = e.getAttribute(a); if (v) out.push(v); }));
  root.querySelectorAll("option").forEach(o => out.push(o.textContent));
  return out.join("\n").replace(/\u00a0/g, " ").replace(/[\u2066-\u2069]/g, "");
}, sel || null);
const pruefe = (name, text) => {
  const d = R.deutscheReste(text), v = R.verbotene(text), e = [...new Set(text.match(ENGLISCH) || [])];
  ok(name + ": no German leftovers", d.length === 0, d.join(","));
  ok(name + ": no English leftovers", e.length === 0, e.join(",") + " | " + (e.length ? text.slice(Math.max(0, text.search(ENGLISCH) - 40), text.search(ENGLISCH) + 60).replace(/\n/g, " ") : ""));
  ok(name + ": no forbidden words", v.length === 0, v.join(","));
  const alt = R.alteVarianten(text);
  ok(name + ": no old term variants (brief terms)", alt.length === 0, alt.join(","));
  ok(name + ": no voucher/Gutschein/قسيمة", !/voucher|gutschein|قسيمة|قسائم/i.test(text));
  ok(name + ": no dd.mm.yyyy dates, no German units, no Arabic-Indic digits", !/\b\d{1,2}\.\d{1,2}\.\d{4}\b/.test(text) && !/\b(Liter|Rolle|Rollen|Kilogramm)\b/.test(text) && !/[\u0660-\u0669]/.test(text), (text.match(/\b\d{1,2}\.\d{1,2}\.\d{4}\b|\b(Liter|Rolle|Rollen|Kilogramm)\b|[\u0660-\u0669]/) || [""])[0]);
};
const keinUeberlauf = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
(async () => {
  const bn = "chrome";
  const b = await pw.chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome" });
  const c = await b.newContext({ viewport: { width: 360, height: 800 }, locale: "ar", deviceScaleFactor: 2 });
  const p = await c.newPage(); const errs = [], dialogs = [], v1 = [];
  p.on("pageerror", e => errs.push(String(e)));
  p.on("dialog", d => { dialogs.push(d.message()); d.dismiss(); });
  p.on("request", r => { const u = new URL(r.url()); if (/\/v1\//.test(u.pathname)) v1.push(r.method() + " " + r.url()); });
  let nr = 0; const shot = async (name) => { await p.screenshot({ path: path.join(aus, "ar-" + String(++nr).padStart(2, "0") + "-" + name + "-360-chrome.png"), fullPage: true }); };
  const goto = async (u) => { await p.goto(base + u, { waitUntil: "networkidle" }); await p.waitForTimeout(600); };
  await goto("/customer-app/");
  ok(bn + ': <html lang="ar" dir="rtl"> and computed direction rtl', await p.evaluate(() => document.documentElement.lang === "ar" && document.documentElement.dir === "rtl" && getComputedStyle(document.body).direction === "rtl"));
  const statisch = (await p.evaluate(() => [document.title, document.body.textContent.replace(/\s+/g, " ")].join("\n"))).replace(/[\u2066-\u2069]/g, "");
  pruefe(bn + " page (all sections, title)", statisch);
  const titel = (await p.title()).replace(/[\u2066-\u2069]/g, "");
  ok(bn + ': title "FoodAllo – مدينة نموذجية"', titel === "FoodAllo – مدينة نموذجية", titel);
  pruefe(bn + " login", await sammle(p, "main")); await shot("login");
  ok(bn + ": no horizontal overflow at 360 px (login)", await keinUeberlauf(p));
  const besucher = (await p.$$eval(".besucher-zugang button", x => x.map(e => e.textContent.trim()))).map(s => s.replace(/[\u2066-\u2069]/g, ""));
  ok(bn + ": the three visitor buttons read (بطاقة الحصص الغذائية) / (بانتظار التحقق) / (بطاقة الحصص الغذائية)", JSON.stringify(besucher) === JSON.stringify(["جرّب بصفة أسرة Meier (بطاقة الحصص الغذائية)", "جرّب بصفة أسرة Mueller (بانتظار التحقق)", "جرّب بصفة أسرة Becker (بطاقة الحصص الغذائية)"]), besucher.join(" | "));
  ok(bn + ": login inputs for sign-in number and PIN are left-to-right", await p.evaluate(() => getComputedStyle(document.getElementById("person-id")).direction === "ltr" && getComputedStyle(document.getElementById("pin")).direction === "ltr"));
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
  const hilfe = await p.innerText("#help-root");
  ok(bn + ": help page lists the Arabic questions and terms (بطاقة الحصص الغذائية)", /كيف أسجّل الدخول؟/.test(hilfe) && /بطاقة الحصص الغذائية/.test(hilfe));
  await p.click("#btn-back-help");
  // Müller
  await p.click("#btn-besucher-mueller"); await p.waitForTimeout(800);
  const mt = await sammle(p, "main"); pruefe(bn + " Müller (authentication pending)", mt); await shot("mueller-pending");
  ok(bn + ": Müller has no food ration card and is told the details are being checked", !(await p.$(".lebensmittelkarte")) && /بياناتك قيد المراجعة/.test(mt));
  await p.click("#btn-logout"); await p.waitForTimeout(300);
  // Meier
  await p.click("#btn-besucher-meier"); await p.waitForSelector(".lk-zusatzkarte"); await p.waitForTimeout(1000);
  const me = await sammle(p, "main"); pruefe(bn + " Meier (food ration card, drinking water ration card, issuing points)", me); await shot("meier-cards");
  const who = (await p.innerText("#who")).replace(/[\u2066-\u2069]/g, "");
  ok(bn + ": Meier greeting Arabic, card titles, Arabic date (e.g. 7 ديسمبر 2026), units لتر/كغ", /مرحباً، أسرة Meier/.test(who) && /بطاقة الحصص الغذائية/.test(me) && /بطاقة حصص مياه الشرب/.test(me) && new RegExp("سارية هذا الأسبوع: من الاثنين، \\d{1,2} (" + MONATE + ") \\d{4} إلى الأحد، \\d{1,2} (" + MONATE + ") \\d{4}").test(me) && /56 لتر/.test(me) && /8 كغ/.test(me), who + " | " + (me.match(/سارية هذا الأسبوع[^\n]*/) || [""])[0]);
  ok(bn + ": column headings تم استلامه / المتاح بعد (in the card markup; at 360 px the تم استلامه column is hidden by the responsive table, as in the English app)", await p.evaluate(() => { const h = [...document.querySelectorAll(".lk-tabelle thead th")].map(e => e.textContent.trim()); return h.includes("تم استلامه") && h.includes("المتاح بعد"); }));
  ok(bn + ": distribution points are Arabic (مدينة نموذجية without postcode, صيدلية) and table starts on the right", /مدينة نموذجية/.test(me) && !/12345/.test(me) && /صيدلية/.test(me) && !/Musterstadt|Sampletown/.test(me) && await p.evaluate(() => { const th = document.querySelector(".lk-tabelle tbody th"); const num = document.querySelector(".lk-tabelle tbody td.num"); return th.getBoundingClientRect().right > num.getBoundingClientRect().right && getComputedStyle(th).textAlign === "right"; }));
  ok(bn + ": no horizontal overflow at 360 px (Meier)", await keinUeberlauf(p));
  // barcode geometry: container LTR, SVG not mirrored, bars start at the left quiet zone
  const bc = await p.evaluate(() => [...document.querySelectorAll(".lk-strichcode-platz")].map(pl => { const svg = pl.querySelector("svg"); const codes = svg ? [...svg.querySelectorAll("rect")].map(r => +r.getAttribute("x")) : []; return { dir: getComputedStyle(pl).direction, svgDir: svg ? getComputedStyle(svg).direction : null, transform: svg ? getComputedStyle(svg).transform : null, label: svg ? svg.getAttribute("aria-label") : "", code: pl.getAttribute("data-code"), breite: svg ? svg.getBoundingClientRect().width : 0, platz: pl.getBoundingClientRect().width }; }));
  ok(bn + ": barcode containers and SVGs are direction ltr, no transform (not mirrored)", bc.length === 2 && bc.every(x => x.dir === "ltr" && x.svgDir === "ltr" && (x.transform === "none" || !x.transform)), JSON.stringify(bc));
  ok(bn + ": barcode aria-labels Arabic with the unchanged code", bc.every(x => /^رمز شريطي /.test(x.label) && x.label.endsWith(x.code)), bc.map(x => x.label).join(" | "));
  const codes = await p.$$eval(".lk-strichcode-platz", x => x.map(e => e.getAttribute("data-code")));
  const erwartet = ["data/demo-meier.json"].map(f => JSON.parse(fs.readFileSync(path.join(__dirname, "..", f), "utf8")));
  ok(bn + ": Meier barcodes equal the data (food card and drinking water card)", codes.length === 2 && codes[0] === erwartet[0].code_barcode && codes[1] === erwartet[0].zusatz_code_barcode, codes.join(",") + " vs " + erwartet[0].code_barcode + "," + erwartet[0].zusatz_code_barcode);
  // large barcode view
  await p.click(".lebensmittelkarte:not(.lk-zusatzkarte) .lk-gross-knopf"); await p.waitForSelector("#lk-gross"); await p.waitForTimeout(500);
  const gr = (await p.evaluate(() => document.getElementById("lk-gross").innerText + "\n" + document.getElementById("lk-gross").getAttribute("aria-label") + "\n" + [...document.querySelectorAll("#lk-gross [aria-label]")].map(e => e.getAttribute("aria-label")).join("\n"))).replace(/[\u2066-\u2069]/g, "");
  pruefe(bn + " large barcode view", gr); await shot("meier-barcode-large");
  ok(bn + ": large barcode view texts: إغلاق, رمز شريطي كبير", /إغلاق/.test(gr) && /رمز شريطي كبير، رقم البطاقة/.test(gr), gr.replace(/\n/g, " | "));
  const gross = await p.evaluate(() => { const s = document.querySelector("#lk-gross svg"); const z = document.querySelector("#lk-gross .lk-gross-zu"); return { dir: getComputedStyle(document.getElementById("lk-gross")).direction, svgDir: s ? getComputedStyle(s).direction : null, transform: s ? getComputedStyle(s).transform : null, zuLinks: z.getBoundingClientRect().left, zuRechts: z.getBoundingClientRect().right, svg: s ? s.outerHTML.length : 0 }; });
  ok(bn + ": large barcode view direction ltr, SVG not mirrored, close button on the left", gross.dir === "ltr" && gross.svgDir === "ltr" && (gross.transform === "none" || !gross.transform) && gross.zuLinks < 20, JSON.stringify(gross));
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  // offline banner
  await c.setOffline(true); await p.evaluate(() => window.dispatchEvent(new Event("offline"))); await p.waitForTimeout(300);
  const off = await p.evaluate(() => document.getElementById("online-banner").innerText);
  pruefe(bn + " offline banner", off); await shot("meier-offline");
  ok(bn + ": offline banner in Arabic", /غير متصل بالإنترنت/.test(off), off);
  await c.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await p.click("#btn-logout"); await p.waitForTimeout(300);
  // Becker
  await p.click("#btn-besucher-becker"); await p.waitForSelector(".lebensmittelkarte"); await p.waitForTimeout(1000);
  const be = await sammle(p, "main"); pruefe(bn + " Becker (food ration card)", be); await shot("becker-card");
  ok(bn + ": Becker is one food ration card with the same layout (no drinking water ration card), 6 كغ flour", (await p.$$eval(".lebensmittelkarte", x => x.length)) === 1 && /بطاقة الحصص الغذائية/.test(be) && /6 كغ/.test(be));
  const bcB = await p.$eval(".lk-strichcode-platz", e => e.getAttribute("data-code"));
  ok(bn + ": Becker barcode FAPK1472914090000177 unchanged", bcB === "FAPK1472914090000177", bcB);
  const sig = () => p.evaluate(() => [...document.querySelector(".lebensmittelkarte").querySelectorAll("*")].map(e => e.tagName + "." + e.className).join(" "));
  const sigBecker = await sig();
  await p.click("#btn-logout"); await p.waitForTimeout(300); await p.click("#btn-besucher-meier"); await p.waitForSelector(".lk-zusatzkarte"); await p.waitForTimeout(500);
  ok(bn + ": Meier and Becker food ration cards have the same structure and layout classes", (await sig()) === sigBecker);
  ok(bn + ": drinking water ration card has the same structure as the food ration card", await p.evaluate(() => { const k = [...document.querySelectorAll(".lebensmittelkarte")]; return k.length === 2 && k[0].querySelectorAll("h2, .lk-code, .lk-tabelle, .lk-meta, .lk-status, .lk-gueltig").length === k[1].querySelectorAll("h2, .lk-code, .lk-tabelle, .lk-meta, .lk-status, .lk-gueltig").length; }));
  // server path, cache, storage
  await p.waitForTimeout(500);
  ok(bn + ": sync reads /ar/v1/ereignisse and /ar/v1/status (same origin, GET only, never /v1/, /de/v1/ or /en/v1/)", v1.length >= 1 && v1.every(x => x.startsWith("GET ") && new URL(x.split(" ")[1]).origin === wurzel && ["/ar/v1/ereignisse", "/ar/v1/status"].includes(new URL(x.split(" ")[1]).pathname)) && v1.some(x => new URL(x.split(" ")[1]).pathname === "/ar/v1/ereignisse"), v1.slice(0, 4).join(" | "));
  await p.waitForTimeout(1500);
  const cacheKeys = await p.evaluate(async () => { const out = []; for (const n of await caches.keys()) { const cc = await caches.open(n); for (const r of await cc.keys()) out.push(n + " " + new URL(r.url).pathname); } return out; });
  ok(bn + ": cache foodallo-customer-app-ar-1 only, no /v1/ entries, nothing outside /ar/customer-app/", cacheKeys.length > 10 && cacheKeys.every(k => /^foodallo-customer-app-ar-1 \/ar\/customer-app\//.test(k)) && !cacheKeys.some(k => /\/v1\//.test(k)), cacheKeys.slice(0, 3).join(" | "));
  const keys = await p.evaluate(() => Object.keys(localStorage));
  ok(bn + ": own storage keys (\"foodallo.customer.ar.\" / generation.ar), none of the German or English ones", keys.some(k => k.startsWith("foodallo.customer.ar.")) && keys.includes("foodallo.abgleich.generation.ar") && !keys.some(k => /\.en\.|generation\.en$|^foodallo\.customer\.(session|local_persons|seeded_period)/.test(k)), keys.join(","));
  const dbs = await p.evaluate(async () => (indexedDB.databases ? (await indexedDB.databases()).map(d => d.name) : []));
  ok(bn + ": IndexedDB foodallo-customer-app-ar (or none yet), no German/English database", dbs.every(d => d === "foodallo-customer-app-ar"), dbs.join(","));
  // offline reload from the service worker
  await c.setOffline(true);
  await p.reload({ waitUntil: "load" }).catch(() => {});
  await p.waitForTimeout(1500);
  const offline = await p.evaluate(() => ({ titel: document.title, text: document.body.innerText.length, dir: document.documentElement.dir }));
  ok(bn + ": offline reload from the service worker cache, still RTL", offline.text > 200 && offline.dir === "rtl", JSON.stringify(offline));
  await c.setOffline(false);
  ok(bn + ": no alerts shown", dialogs.length === 0, dialogs.join(" | "));
  ok(bn + ": no script errors", errs.length === 0, errs.join(" | "));
  await b.close();
  console.log((fehler ? "FAIL " : "") + "FAILS " + fehler + " (" + anz + " checks)"); process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
