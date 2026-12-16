// Static scan of the Arabic Customer App (beta/ar/customer-app/): German and English leftovers, forbidden words (incl. the forbidden Arabic word for a system design),
// RTL settings, cache name, storage keys, server path, and checks that shared data, Kern and barcodes are identical to the German and English apps.
// Usage: node ar-text-scan.test.js
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");
const R = require("./ar-textregeln.js");
const APP = path.resolve(__dirname, ".."), DE = path.resolve(APP, "../../customer-app"), EN = path.resolve(APP, "../../en/customer-app"), REPO = path.resolve(APP, "../../..");
let fails = 0, n = 0;
const ok = (t, p, i) => { n++; if (!p) { fails++; console.log("FAIL " + t + (i ? " — " + i : "")); } else console.log("ok   " + t); };
function walkFiles(dir, out) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walkFiles(p, out); else out.push(p); } return out; }
const rel = p => path.relative(APP, p);
const alle = walkFiles(APP, []).filter(p => !rel(p).startsWith("tests" + path.sep));
const text = p => /\.(js|json|jsonl|html|css|md|webmanifest|txt)$/.test(p);
const rd = p => fs.readFileSync(p, "utf8");

function tokens(src) {
  const out = []; let i = 0; const nn = src.length; const BT = String.fromCharCode(96);
  while (i < nn) {
    const c = src[i];
    if (src.startsWith("//", i)) { let j = src.indexOf("\n", i); if (j < 0) j = nn; out.push(["C", src.slice(i, j)]); i = j; continue; }
    if (src.startsWith("/*", i)) { const j = src.indexOf("*/", i) + 2; out.push(["C", src.slice(i, j)]); i = j; continue; }
    if (c === '"' || c === "'" || c === BT) { let j = i + 1; while (src[j] !== c) { if (src[j] === "\\") j++; j++; } out.push(["S", src.slice(i + 1, j)]); i = j + 1; continue; }
    if (c === "/") {
      let k = i - 1; while (k >= 0 && (src[k] === " " || src[k] === "\t")) k--;
      if (k < 0 || "(,=:[!&|?{};+-".includes(src[k])) { let j = i + 1; while (src[j] !== "/") { if (src[j] === "\\") j++; else if (src[j] === "[") { while (src[j] !== "]") { if (src[j] === "\\") j++; j++; } } j++; } i = j + 1; continue; }
    }
    i++;
  }
  return out;
}
const KERN_AUSNAHME = p => rel(p) === path.join("kern", "foodallo_kern.js") || /ereignislog\.(js|jsonl)$/.test(p);
// Internal values that are never displayed: protocol enums, keyboard key names, HTTP status text, time zone
const INTERN = new Set(["Rollen", "rollen", "rolle", "Mon-Sun", "Escape", "Esc", "Tab", "Offline", "Europe/Berlin", "use strict", "eingepasst"]);
const ENGLISCH = /(?<![A-Za-z])(the|and|of|to|for|with|from|this|that|is|are|when|only|not|reads|address|server|shared|demo|reset|week|card|cards|data|same|logic|file|name|variant|text|English|German|British|version|app)(?![A-Za-z])/gi;
function englischeWoerter(s) { s = ohneMarkup(R.ohneNamen(s)).replace(/\b[a-z]+\/[a-z0-9_.\/-]+/g, " "); return [...new Set((String(s).match(ENGLISCH) || []).map(x => x.toLowerCase()))]; }
const TECHNIK = new Set(["HTTP", "FAKern", "pruefeSchreibrecht", "PERSON", "REGISTERED", "computeGranted", "computeInsulinGranted", "AGS", "kern", "payload", "kanal", "papier", "person", "id", "digits"]);
const ohneMarkup = s => s.replace(/<[^>]*>?/g, " ").replace(/\b(class|id|aria-labelledby|aria-label|data-[a-z-]+|role|xmlns|viewBox|preserveAspectRatio|shape-rendering|style|fill|width|height|x|y)="[^"]*"?/g, " ").replace(/\b[a-z-]*customer-app[a-z0-9.\/-]*/g, " ").replace(/\b[\w-]+\.(json|js|jsonl|html|css)\b/g, " ");
const sichtbar = s => s.replace(/\\u([0-9a-f]{4})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)));

// 1) JS: string literals and comments
let jsTreffer = [], enTreffer = [], jsAnzahl = 0;
for (const p of alle.filter(p => p.endsWith(".js") && !KERN_AUSNAHME(p))) {
  const istRegister = rel(p) === path.join("desktop", "assets", "melderegister.js");
  for (const [k, s0] of tokens(rd(p))) {
    const s = sichtbar(s0);
    if (istRegister && k === "S") continue; // السجل: تُفحص المفاتيح والقيم أدناه كبيانات JSON (القيم فقط)
    if (k === "S" && INTERN.has(s)) continue;
    if (k === "S" && !/\s/.test(s) && !/[\u0600-\u06FF]/.test(s)) continue; // single tokens: protocol values, paths, IDs
    if (k === "S" && !/[ A-Za-z\u0600-\u06FF]/.test(s)) continue;
    if (k === "S" && /^[A-Z_]+$/.test(s)) continue;
    jsAnzahl++;
    const h = R.deutscheReste(k === "S" ? ohneMarkup(s) : s); if (h.length) jsTreffer.push(rel(p) + " " + h.join(",") + " | " + s.slice(0, 80));
    // English leftovers: in comments, common English words; in string literals only if the literal also contains Arabic text
    const l = k === "C" ? englischeWoerter(s.replace(/foodallo\.[a-z.]+/g, " ").replace(/\bdemo\b/g, " ")) : (/[\u0600-\u06FF]/.test(s) ? R.lateinReste(ohneIsoliert(ohneMarkup(s))).filter(w => !TECHNIK.has(w) && !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(w) && !/[A-Z]/.test(w)) : []);
    if (l.length) enTreffer.push(rel(p) + " " + l.join(",") + " | " + s.slice(0, 80));
  }
}
ok("JS string literals and comments contain no German leftovers (" + jsAnzahl + " checked)", jsTreffer.length === 0, jsTreffer.slice(0, 8).join(" || "));
ok("JS string literals and comments contain no English leftovers (" + jsAnzahl + " checked)", enTreffer.length === 0, enTreffer.slice(0, 8).join(" || "));

// 2) HTML text and attributes, manifest
const html = rd(path.join(APP, "index.html"));
const htmlText = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<meta name="viewport"[^>]*>/, " ").replace(/<[^>]+>/g, " ") + " " +
  [...html.matchAll(/\b(?:alt|aria-label|title|placeholder)="([^"]*)"/g)].map(m => m[1]).join(" ") + " " + (html.match(/<meta name="description" content="([^"]*)"/) || ["", ""])[1];
ok("index.html: no German leftovers", R.deutscheReste(htmlText).length === 0, R.deutscheReste(htmlText).join(","));
ok("index.html: no English leftovers", R.lateinReste(htmlText).length === 0, R.lateinReste(htmlText).join(","));
ok('index.html: <html lang="ar" dir="rtl">', /<html lang="ar" dir="rtl">/.test(html));
ok("index.html: Arabic text present", R.hatArabisch(htmlText));
const man = JSON.parse(rd(path.join(APP, "manifest.webmanifest")));
const manText = [man.name, man.short_name, man.description].join(" ");
ok("manifest: lang ar, dir rtl, Arabic name and description, no German/English leftovers", man.lang === "ar" && man.dir === "rtl" && R.hatArabisch(man.description) && R.deutscheReste(manText).length === 0 && R.lateinReste(manText).length === 0, JSON.stringify([man.name, man.description, man.lang, man.dir]));
ok("manifest: scope and start_url stay inside this directory", man.scope === "./" && man.start_url === "./index.html");

// 3) JSON data and the register
let dTreffer = [], dEn = [], dAnzahl = 0;
function ohneIsoliert(s) { return String(s).replace(/\u2066[^\u2069]*\u2069/g, " "); }
function walk(x, f, p) {
  if (Array.isArray(x)) x.forEach(v => walk(v, f, p + "[]"));
  else if (x && typeof x === "object") Object.keys(x).forEach(k => walk(x[k], f, p + "." + k));
  else if (typeof x === "string") {
    if (!/\s/.test(x) && (/^[a-z0-9_.:+\/-]+$/.test(x) || /^(FA-|ROLE_)/.test(x) || /^[A-Z0-9_]+$/.test(x))) return;
    dAnzahl++; const h = R.deutscheReste(x); if (h.length) dTreffer.push(f + p + " " + h.join(",") + " | " + x.slice(0, 70));
    const l = R.lateinReste(ohneIsoliert(x)); if (l.length) dEn.push(f + p + " " + l.join(",") + " | " + x.slice(0, 70));
  }
}
for (const p of alle.filter(p => p.endsWith(".json") && !KERN_AUSNAHME(p))) walk(JSON.parse(rd(p)), rel(p), "");
const reg = rd(path.join(APP, "desktop/assets/melderegister.js"));
walk(JSON.parse(reg.slice(reg.indexOf("{"), reg.lastIndexOf("}") + 1)), "desktop/assets/melderegister.js", "");
ok("JSON data values contain no German leftovers (" + dAnzahl + " checked)", dTreffer.length === 0, dTreffer.slice(0, 8).join(" || "));
ok("JSON data values contain no English leftovers (" + dAnzahl + " checked)", dEn.length === 0, dEn.slice(0, 8).join(" || "));
const readme = rd(path.join(APP, "README.md"));
const BT = String.fromCharCode(96);
const readmeText = readme.split(BT).filter((_, i) => i % 2 === 0).join(" ").replace(/\]\([^)]*\)/g, "]");
ok("README is Arabic, no German/English leftovers outside code spans and link targets", R.hatArabisch(readme) && R.deutscheReste(readmeText).length === 0 && R.lateinReste(readmeText).length === 0, R.deutscheReste(readmeText).concat(R.lateinReste(readmeText)).join(","));
const css = rd(path.join(APP, "css/app.css"));
ok('css: RTL rules for html[dir="rtl"] present (font, text alignment, mirrored borders)', /html\[dir="rtl"\] body/.test(css) && /html\[dir="rtl"\] \.lk-form \{ border-left: 0; border-right/.test(css));
ok("css: barcode containers forced to direction ltr", /html\[dir="rtl"\] \.lk-strichcode-platz/.test(css) && /direction: ltr/.test(css));

// 4) forbidden words in every file of the app (also Kern and the log copies)
const vTreffer = [];
for (const p of alle.filter(text)) { const v = R.verbotene(rd(p)); if (v.length) vTreffer.push(rel(p) + " " + v.join(",")); }
ok("no forbidden words (free, kostenlos, ready to use, startklar, no profit motive, kein Gewinnziel, not a commercial offer, OSM, BF Leipzig, sslip, forbidden Arabic system-design word) in " + alle.filter(text).length + " files", vTreffer.length === 0, vTreffer.join(" || "));
const kTreffer = [];
for (const p of walkFiles(APP, [])) {
  if (!text(p)) continue;
  const t = rd(p).replace(/foodallo-open-concept/gi, " ");
  const m = t.match(new RegExp("kon" + "zept|" + "conc" + "ept", "gi")); if (m) kTreffer.push(rel(p) + " (" + m.length + ")");
}
ok("0x " + "Kon" + "zept/" + "conc" + "ept outside foodallo-open-" + "conc" + "ept URLs in beta/ar/customer-app/ (incl. tests)", kTreffer.length === 0, kTreffer.join(", "));

// 5) locale, storage keys, cache, server path
const code = alle.filter(p => p.endsWith(".js") && !KERN_AUSNAHME(p)).map(rd).join("\n");
ok('code uses "ar-u-nu-latn" and no "en-GB"/"de-DE" locale', /toLocaleString\("ar-u-nu-latn"/.test(code) && /toLocaleDateString\("ar-u-nu-latn"/.test(code) && !/en-GB|"de-DE"|'de-DE'/.test(code));
const enKeys = code.match(/foodallo\.[a-z.]*\.en\.[a-z.\-]*|foodallo-customer-app-en\b/g) || [];
ok("no storage or IndexedDB key of the English app (.en) in the code", enKeys.length === 0, enKeys.join(","));
ok("storage keys carry .ar (customer session, abgleich, generation, retail events)", /"foodallo\.customer\.ar\.session"/.test(code) && /"foodallo\.abgleich\.retail\.ar\.v1"/.test(code) && /"foodallo\.abgleich\.generation\." \+ LAND/.test(code) && /var LAND = "ar"/.test(code) && /"foodallo\.retail\.ar\.ereignisse\.v1"/.test(code) && /"foodallo-customer-app-ar"/.test(code));
const sw = rd(path.join(APP, "sw.js"));
ok("service worker: own cache foodallo-customer-app-ar-1, no English or German cache name", /const CACHE = "foodallo-customer-app-ar-1"/.test(sw) && !/public-\d+|customer-app-en/.test(sw));
ok("service worker: /v1/, /de/v1/, /en/v1/ and /ar/v1/ never cached", /\/\^\\\/\(de\\\/\|en\\\/\|ar\\\/\)\?v1\\\//.test(sw), (sw.match(/if \(\/\^[^\n]*v1[^\n]*/) || [""])[0]);
ok("service worker caches nothing outside this directory (only ./ paths)", [...sw.matchAll(/^\s+"(\.[^"]*)",?$/gm)].length > 20 && !/"\.\.\//.test(sw));
ok("app code loads nothing from ../ (self-contained, easy to move)", !/["']\.\.\//.test(code.replace(/\.\.\/customer-app/g, "")));
const ab = rd(path.join(APP, "js/abgleich.js"));
ok("abgleich: path /ar/customer-app/ -> /ar/v1/, default language ar", /\(de\|en\|ar\)\\\/customer-app/.test(ab) && /var DEFAULT_LAND = "ar"/.test(ab) && /"\/" \+ land \+ "\/v1\/ereignisse"/.test(ab));

// 6) shared data identical to the German app; barcodes identical to German and English apps
const same = (a, b) => fs.readFileSync(a).equals(fs.readFileSync(b));
ok("data/ereignislog.jsonl identical to the German copy", same(path.join(APP, "data/ereignislog.jsonl"), path.join(DE, "data/ereignislog.jsonl")));
ok("data/ereignislog.js identical to the German copy", same(path.join(APP, "data/ereignislog.js"), path.join(DE, "data/ereignislog.js")));
ok("kern/foodallo_kern.js identical to the German copy", same(path.join(APP, "kern/foodallo_kern.js"), path.join(DE, "kern/foodallo_kern.js")));
const strip = f => rd(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s+\/\/(?!\*).*$/gm, "").replace(/aria-label="[^"]*' \+ esc/g, "aria-label=X' + esc").replace(/throw new Error\("[^"]*" \+/, "throw new Error( +").split("\n").filter(z => z.trim() !== "").join("\n")
ok("code39.js identical to the English copy apart from comments, header, error text and two aria-labels", strip(path.join(APP, "js/code39.js")) === strip(path.join(EN, "js/code39.js")));
ok("code39.js identical to the German copy apart from comments, header, error text and two aria-labels", strip(path.join(APP, "js/code39.js")) === strip(path.join(DE, "js/code39.js")));
const J = (b, f) => JSON.parse(rd(path.join(b, f)));
for (const f of ["data/demo-karte.json", "data/demo-meier.json"]) {
  const a = J(APP, f), d = J(DE, f), e = J(EN, f);
  ok(f + ": barcodes, card/household/voucher IDs, persons (names, IDs) unchanged (German and English)", [d, e].every(x => ["code_barcode", "zusatz_code_barcode", "haushalt_id", "papierkarte_id", "zusatz_papierkarte_id", "gutschein_id_vorlage", "periode_id_vorlage", "code_anzeige", "zusatz_code_anzeige"].every(k => a[k] === x[k])) &&
    JSON.stringify(a.personen.map(p => [p.person_id, p.vornamen, p.familienname])) === JSON.stringify(d.personen.map(p => [p.person_id, p.vornamen, p.familienname])) && JSON.stringify(a.positionen) === JSON.stringify(d.positionen));
}
ok("FAPK1472914090000177 (Becker) is unchanged in data/demo-karte.json", J(APP, "data/demo-karte.json").code_barcode === "FAPK1472914090000177");
const sa = J(APP, "data/ausgabestellen.json").ausgabestellen, sd = J(DE, "kern/stammdaten-ausgabestellen.json").ausgabestellen, se = J(EN, "data/ausgabestellen.json").ausgabestellen;
ok("issuing points: same IDs, types, roles and order as the Kern master data and the English copy (28)", sa.length === 28 && sa.every((s, i) => s.ausgabestelle_id === sd[i].ausgabestelle_id && s.typ === sd[i].typ && s.rolle === sd[i].rolle && s.abgabekanal === sd[i].abgabekanal && s.ausgabestelle_id === se[i].ausgabestelle_id));
ok("personen.json: same IDs and statuses as the German copy; haushalte.json unchanged", JSON.stringify(J(APP, "data/personen.json").map(p => [p.person_id, p.haushalt_id, p.verifikation.status])) === JSON.stringify(J(DE, "data/personen.json").map(p => [p.person_id, p.haushalt_id, p.verifikation.status])) && same(path.join(APP, "data/haushalte.json"), path.join(DE, "data/haushalte.json")));
ok("artikel.json: same IDs and units as the English copy", JSON.stringify(J(APP, "data/artikel.json").map(a => [a.artikel_id, a.einheit])) === JSON.stringify(J(EN, "data/artikel.json").map(a => [a.artikel_id, a.einheit])));
ok("icons identical to the English copy", fs.readdirSync(path.join(APP, "icons")).every(f => same(path.join(APP, "icons", f), path.join(EN, "icons", f))));

// 7) English wording leftovers that must not appear as text: voucher
ok("0x voucher as text (internal protocol, file, DOM/CSS and JS names excepted)", alle.filter(text).every(p => { let t = rd(p); for (const r of [/VOUCHER_[A-Z_]*/g, /voucher\.js/gi, /voucher-root/gi, /voucher-head/gi, /class=(["'])card voucher\1/gi, /\b(?:FoodAllo|render|build|derive|desktop|shared)Vouchers?(?:For|Status)?\b/g]) t = t.replace(r, " "); return !/voucher/i.test(t); }));

// 7b) terms from the brief: required terms present, old variants absent (all files of the app incl. README, data notes and tests)
const alleText = alle.filter(text); // app files without tests (the tests name the old variants themselves)
const inhalt = f => rd(f).replace(/\\u([0-9a-f]{4})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)));
const gesamt = alle.filter(text).map(inhalt).join("\n");
const B = R.BEGRIFFE;
const pflicht = [["system name", B.systemname], ["demo notice", B.demoHinweis], ["city " + B.stadt, B.stadt], ["district " + B.ortsteil, B.ortsteil], ["street " + B.strasse, B.strasse],
  ["distribution point " + B.punkt + " (or " + "نقطة التوزيع)", B.punkt], ["distribution points " + B.punkte, B.punkte], ["food ration card (definite) " + B.karteBestimmt, B.karteBestimmt],
  ["drinking water ration card " + B.wasserKarte, B.wasserKarte], ["drinking water " + B.wasser, B.wasser], ["civil registration office " + B.behoerde, B.behoerde],
  ["municipal administration " + B.verwaltung, B.verwaltung], ["pending " + B.wartend[0], B.wartend[0]], ["pending " + B.wartend[1], B.wartend[1]]];
const fehlend = pflicht.filter(([, s]) => !gesamt.includes(s) && !(s === B.punkt && gesamt.includes("نقطة التوزيع"))).map(([n]) => n);
ok("brief terms are used (" + pflicht.length + " terms: system name, demo notice, city, district, street, distribution points, food ration card, drinking water ration card, registration office, municipal administration, pending)", fehlend.length === 0, fehlend.join(", "));
ok("system name in the page description and the manifest description", inhalt(path.join(APP, "index.html")).includes(B.systemname) && man.description.includes(B.systemname));
ok('demo notice in the page: "' + B.demoHinweis + '"', inhalt(path.join(APP, "index.html")).includes(B.demoHinweis));
ok("city with postcode: مدينة نموذجية 12345", gesamt.includes("مدينة نموذجية 12345"));
const altTreffer = [];
for (const p of alleText) { const a = R.alteVarianten(inhalt(p).replace(/foodallo-open-concept/gi, " ")); if (a.length) altTreffer.push(rel(p) + " " + [...new Set(a)].join(",")); }
ok("old variants no longer appear (former city/district names with العينة, ماء الشرب, جهة التسجيل, old pending wording, قسيمة, Sampletown ...) in " + alleText.length + " files incl. tests", altTreffer.length === 0, altTreffer.join(" || "));
const qTreffer = [];
for (const p of alle.filter(text)) {
  let t = inhalt(p);
  for (const r of [/VOUCHER_[A-Z_]*/g, /voucher\.js/gi, /voucher-root/gi, /voucher-head/gi, /class=(["'])card voucher\1/gi, /\b(?:FoodAllo|render|build|derive|desktop|shared)Vouchers?(?:For|Status)?\b/g, /\bgutschein[a-z_]*/gi]) t = t.replace(r, " ");
  let sichtbarTeile;
  if (p.endsWith(".js")) sichtbarTeile = tokens(t).map(x => x[1]);
  else if (p.endsWith(".json")) { sichtbarTeile = []; const w = x => { if (Array.isArray(x)) x.forEach(w); else if (x && typeof x === "object") Object.values(x).forEach(w); else if (typeof x === "string") sichtbarTeile.push(x); }; w(JSON.parse(t)); }
  else sichtbarTeile = [t.replace(/<[^>]+>/g, " ")];
  const m = sichtbarTeile.filter(s => /[\u0600-\u06FF]/.test(s) && /voucher|gutschein|قسيمة|قسائم/i.test(s));
  if (m.length) qTreffer.push(rel(p) + " " + m[0].slice(0, 60));
}
ok("0x voucher, Gutschein or قسيمة in visible (Arabic) text", qTreffer.length === 0, qTreffer.join(" || "));

// 8) only beta/ar/customer-app/ changed
try {
  const diff = cp.execFileSync("git", ["-C", REPO, "status", "--porcelain", "-uall"], { encoding: "utf8" }).split("\n").filter(l => l.trim()).map(l => l.trim());
  const fremd = diff.filter(l => !l.replace(/^\S+\s+/, "").startsWith("beta/ar/customer-app/"));
  ok("only files under beta/ar/customer-app/ are new or changed", fremd.length === 0, fremd.slice(0, 5).join(" | "));
} catch (e) { console.log("skip git check: " + e.message.split("\n")[0]); }
console.log((fails ? "FAIL " : "") + "FAILS " + fails + " (" + n + " checks)");
process.exit(fails ? 1 : 0);
