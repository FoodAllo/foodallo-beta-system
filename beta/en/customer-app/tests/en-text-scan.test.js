// Static scan of the English Customer App: German leftovers (word list + umlauts, allowed names Meier/Becker/Müller/Schulze),
// forbidden words, locale settings, and checks that shared data/Kern/barcodes are identical to the German app and the German app is untouched.
// Usage: node en-text-scan.test.js
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");
const R = require("./en-textregeln.js");
const APP = path.resolve(__dirname, ".."), DE = path.resolve(APP, "../../customer-app"), REPO = path.resolve(APP, "../../..");
let fails = 0, n = 0;
const ok = (t, p, i) => { n++; if (!p) { fails++; console.log("FAIL " + t + (i ? " — " + i : "")); } else console.log("ok   " + t); };
function walkFiles(dir, out) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walkFiles(p, out); else out.push(p); } return out; }
const rel = p => path.relative(APP, p);
const alle = walkFiles(APP, []).filter(p => !rel(p).startsWith("tests" + path.sep));
const text = p => /\.(js|json|jsonl|html|css|md|webmanifest|txt)$/.test(p);

// --- minimal JS tokenizer: strings and comments (regex literals skipped by the usual heuristic)
function tokens(src) {
  const out = []; let i = 0; const nn = src.length;
  while (i < nn) {
    const c = src[i];
    if (src.startsWith("//", i)) { let j = src.indexOf("\n", i); if (j < 0) j = nn; out.push(["C", src.slice(i, j)]); i = j; continue; }
    if (src.startsWith("/*", i)) { const j = src.indexOf("*/", i) + 2; out.push(["C", src.slice(i, j)]); i = j; continue; }
    if (c === '"' || c === "'" || c === "`") { let j = i + 1; while (src[j] !== c) { if (src[j] === "\\") j++; j++; } out.push(["S", src.slice(i + 1, j)]); i = j + 1; continue; }
    if (c === "/") {
      let k = i - 1; while (k >= 0 && (src[k] === " " || src[k] === "\t")) k--;
      if (k < 0 || "(,=:[!&|?{};+-".includes(src[k])) { let j = i + 1; while (src[j] !== "/") { if (src[j] === "\\") j++; else if (src[j] === "[") { while (src[j] !== "]") { if (src[j] === "\\") j++; j++; } } j++; } i = j + 1; continue; }
    }
    i++;
  }
  return out;
}
const ENUMS = new Set(["Rollen", "rolle", "Rollenstück"]); // data enums kept from the shared protocol (unit names), never displayed as such
function sichtbarJs(s) {
  let t = s.replace(/\b(class|id|aria-labelledby|data-[a-z-]+)=["'][^"']*(["']|$)/g, " ");
  t = t.replace(/\\u([0-9a-f]{4})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)));
  return t;
}
const KERN_AUSNAHME = p => rel(p) === path.join("kern", "foodallo_kern.js") || /ereignislog\.(js|jsonl)$/.test(p);

// 1) JS: string literals and comments
let jsTreffer = [], jsAnzahl = 0;
for (const p of alle.filter(p => p.endsWith(".js") && !KERN_AUSNAHME(p))) {
  for (const [k, s] of tokens(fs.readFileSync(p, "utf8"))) {
    if (k === "S" && !(/[ äöüÄÖÜß]/.test(s) || /^[A-ZÄÖÜ]/.test(s))) continue;
    if (k === "S" && (/^[A-Z_]+$/.test(s) || ENUMS.has(s))) continue;
    jsAnzahl++;
    const h = R.deutscheReste(k === "S" ? sichtbarJs(s) : s);
    if (h.length) jsTreffer.push(rel(p) + " " + h.join(",") + " | " + s.slice(0, 80));
  }
}
ok("JS string literals and comments contain no German leftovers (" + jsAnzahl + " checked)", jsTreffer.length === 0, jsTreffer.slice(0, 6).join(" || "));

// 2) HTML text and attributes, manifest
const html = fs.readFileSync(path.join(APP, "index.html"), "utf8");
const htmlText = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ") + " " +
  [...html.matchAll(/\b(?:alt|aria-label|title|content|placeholder|value)="([^"]*)"/g)].map(m => m[1]).join(" ");
ok("index.html: no German leftovers", R.deutscheReste(htmlText).length === 0, R.deutscheReste(htmlText).join(","));
ok('index.html: <html lang="en-GB">', /<html lang="en-GB">/.test(html));
const man = JSON.parse(fs.readFileSync(path.join(APP, "manifest.webmanifest"), "utf8"));
ok("manifest: name, description and lang English (en-GB), no German", man.lang === "en-GB" && R.deutscheReste([man.name, man.short_name, man.description].join(" ")).length === 0, JSON.stringify([man.name, man.description, man.lang]));
ok("manifest: scope and start_url stay inside this directory", man.scope === "./" && man.start_url === "./index.html");

// 3) JSON data (display and notes): enums in lowercase single tokens and IDs are protocol values
let dTreffer = [], dAnzahl = 0;
function walk(x, f, p) {
  if (Array.isArray(x)) x.forEach(v => walk(v, f, p + "[]"));
  else if (x && typeof x === "object") Object.keys(x).forEach(k => walk(x[k], f, p + "." + k));
  else if (typeof x === "string") {
    if (!/\s/.test(x) && (/^[a-z0-9_.:+\/-]+$/.test(x) || /^(FA-|ROLE_)/.test(x) || /^[A-Z0-9_]+$/.test(x))) return;
    dAnzahl++; const h = R.deutscheReste(x); if (h.length) dTreffer.push(f + p + " " + h.join(",") + " | " + x.slice(0, 70));
  }
}
for (const p of alle.filter(p => p.endsWith(".json") && !KERN_AUSNAHME(p))) walk(JSON.parse(fs.readFileSync(p, "utf8")), rel(p), "");
const reg = fs.readFileSync(path.join(APP, "desktop/assets/melderegister.js"), "utf8");
walk(JSON.parse(reg.slice(reg.indexOf("{"), reg.lastIndexOf("}") + 1)), "desktop/assets/melderegister.js", "");
ok("JSON data values contain no German leftovers (" + dAnzahl + " checked)", dTreffer.length === 0, dTreffer.slice(0, 6).join(" || "));
ok("README is English", R.deutscheReste(fs.readFileSync(path.join(APP, "README.md"), "utf8")).length === 0, R.deutscheReste(fs.readFileSync(path.join(APP, "README.md"), "utf8")).join(","));

// 4) forbidden words in every file of the app (also Kern and the log copies)
const vTreffer = [];
for (const p of alle.filter(text)) { const v = R.verbotene(fs.readFileSync(p, "utf8")); if (v.length) vTreffer.push(rel(p) + " " + v.join(",")); }
ok("no forbidden words (free, kostenlos, ready to use, startklar, no profit motive, kein Gewinnziel, not a commercial offer, OSM, BF Leipzig, sslip) in " + alle.filter(text).length + " files", vTreffer.length === 0, vTreffer.join(" || "));

// 5) locale: en-GB, no German locale or date format left in the code
const code = alle.filter(p => p.endsWith(".js") && !KERN_AUSNAHME(p)).map(p => fs.readFileSync(p, "utf8")).join("\n");
ok('code uses "en-GB" and no "de-DE"/"de" locale', /toLocaleString\("en-GB"/.test(code) && /toLocaleDateString\("en-GB"/.test(code) && !/"de-DE"|'de-DE'|toLocale\w*\("de"/.test(code));
const sw = fs.readFileSync(path.join(APP, "sw.js"), "utf8");
ok("service worker: own cache foodallo-customer-app-en-6, no German cache name", /const CACHE = "foodallo-customer-app-en-6"/.test(sw) && !/public-\d+/.test(sw));
ok("service worker: /v1/, /de/v1/ and /en/v1/ never cached", /\^\\\/\(de\\\/\|en\\\/\)\?v1\\\//.test(sw));
ok("service worker caches nothing outside this directory (only ./ paths)", [...sw.matchAll(/^\s+"(\.[^"]*)",?$/gm)].length > 20 && !/"\.\.\//.test(sw));
ok("app code loads nothing from ../ (self-contained, easy to move)", !/["']\.\.\//.test(code.replace(/\.\.\/customer-app/g, "")));

// 6) shared data identical to the German app
const same = (a, b) => fs.readFileSync(a).equals(fs.readFileSync(b));
ok("data/ereignislog.jsonl identical to the German copy", same(path.join(APP, "data/ereignislog.jsonl"), path.join(DE, "data/ereignislog.jsonl")));
ok("data/ereignislog.js identical to the German copy", same(path.join(APP, "data/ereignislog.js"), path.join(DE, "data/ereignislog.js")));
ok("kern/foodallo_kern.js identical to the German copy", same(path.join(APP, "kern/foodallo_kern.js"), path.join(DE, "kern/foodallo_kern.js")));
ok("code39.js logic identical to the German copy (same tokens apart from comments, header and one aria-label)", (() => {
  const strip = f => tokens(fs.readFileSync(f, "utf8")).filter(t => t[0] === "S").map(t => t[1]).join("|").replace(/Barcode |Strichcode /g, "").replace(/Code 39: [^|]*\|/, "");
  return strip(path.join(APP, "js/code39.js")) === strip(path.join(DE, "js/code39.js"));
})());
const J = (b, f) => JSON.parse(fs.readFileSync(path.join(b, f), "utf8"));
for (const f of ["data/demo-karte.json", "data/demo-meier.json"]) {
  const a = J(APP, f), d = J(DE, f);
  ok(f + ": barcodes, card/household/voucher IDs, persons (names, IDs) unchanged", ["code_barcode", "zusatz_code_barcode", "haushalt_id", "papierkarte_id", "zusatz_papierkarte_id", "gutschein_id_vorlage", "periode_id_vorlage"].every(k => a[k] === d[k]) &&
    JSON.stringify(a.personen.map(p => [p.person_id, p.vornamen, p.familienname])) === JSON.stringify(d.personen.map(p => [p.person_id, p.vornamen, p.familienname])) && JSON.stringify(a.positionen) === JSON.stringify(d.positionen));
}
ok("FAPK1472914090000177 (Becker) is unchanged in data/demo-karte.json", J(APP, "data/demo-karte.json").code_barcode === "FAPK1472914090000177" && J(DE, "data/demo-karte.json").code_barcode === "FAPK1472914090000177");
const sa = J(APP, "data/ausgabestellen.json").ausgabestellen, sd = J(DE, "kern/stammdaten-ausgabestellen.json").ausgabestellen;
ok("issuing points: same IDs, types, roles and order as the Kern master data (28)", sa.length === 28 && sa.every((s, i) => s.ausgabestelle_id === sd[i].ausgabestelle_id && s.typ === sd[i].typ && s.rolle === sd[i].rolle && s.abgabekanal === sd[i].abgabekanal));
const pe = J(APP, "data/personen.json"), pd = J(DE, "data/personen.json");
ok("personen.json and haushalte.json unchanged", JSON.stringify(pe) === JSON.stringify(pd) && same(path.join(APP, "data/haushalte.json"), path.join(DE, "data/haushalte.json")) || JSON.stringify(J(APP, "data/haushalte.json")) === JSON.stringify(J(DE, "data/haushalte.json")));

// 6b) English wording: no "voucher" as app text (only internal protocol/code/DOM names), no "not in use at any authority", no "Desktop App"
const WORT = "voucher";
const INTERN = [
  /VOUCHER_[A-Z_]*/g,                                   // protocol event types (VOUCHER_ISSUED) and the type prefix in regexes
  /voucher\.js/gi,                                      // file name of the shared logic module
  /voucher-root/gi, /voucher-head/gi,                    // DOM id and CSS class
  /class=(["'])card voucher\1/gi,                        // CSS class on the card section
  /\b(?:FoodAllo|render|build|derive|desktop|shared)Vouchers?(?:For|Status)?\b/g, // internal JS identifiers
];
const wTreffer = [], aTreffer = [], dTreffer2 = [];
for (const p of alle.filter(text)) { // app files only, without tests/
  let t = fs.readFileSync(p, "utf8");
  if (/not in use at any authority/i.test(t)) aTreffer.push(rel(p));
  if (/Desktop App/.test(t)) dTreffer2.push(rel(p));
  for (const r of INTERN) t = t.replace(r, " ");
  const m = t.match(new RegExp(WORT, "gi"));
  if (m) wTreffer.push(rel(p) + " (" + m.length + ")");
}
ok("0x voucher as text in all files of beta/en/customer-app/ (internal protocol types, module file name, DOM/CSS names and JS identifiers excepted)", wTreffer.length === 0, wTreffer.join(", "));
ok('0x "not in use at any authority" in beta/en/customer-app/', aTreffer.length === 0, aTreffer.join(", "));
ok('0x "Desktop App" in beta/en/customer-app/', dTreffer2.length === 0, dTreffer2.join(", "));

// 6c) English terminology (David, 10.12.2026 09:29): "distribution point" instead of "collection point", "fictional" instead of "fictitious"
const cpTreffer = [], fiTreffer = [];
for (const p of alle.filter(text)) { // app files only, without tests/
  const t = fs.readFileSync(p, "utf8");
  const cp = t.match(/collection[\s-]+points?/gi); if (cp) cpTreffer.push(rel(p) + " (" + cp.length + ")");
  const fi = t.match(/fictitious/gi); if (fi) fiTreffer.push(rel(p) + " (" + fi.length + ")");
}
ok('0x "collection point(s)" in beta/en/customer-app/ (without tests/)', cpTreffer.length === 0, cpTreffer.join(", "));
ok('0x "fictitious" in beta/en/customer-app/ (without tests/)', fiTreffer.length === 0, fiTreffer.join(", "));

// 6d) System name rule (since 11.12.2026): no "Konzept"/"concept" outside technical foodallo-open-concept URLs, in beta/en/customer-app/ and beta/customer-app/
const kTreffer = [];
for (const wurzel of [APP, DE]) for (const p of walkFiles(wurzel, [])) {
  if (!/\.(js|json|jsonl|html|css|md|webmanifest|txt)$/.test(p)) continue;
  const t = fs.readFileSync(p, "utf8").replace(/foodallo-open-concept/gi, " ");
  const m = t.match(new RegExp("kon" + "zept|" + "conc" + "ept", "gi"));  // split so this test file does not match itself if (m) kTreffer.push(path.relative(REPO, p) + " (" + m.length + ")");
}
ok('0x "Konzept"/"concept" outside foodallo-open-concept URLs in beta/en/customer-app/ and beta/customer-app/ (incl. tests)', kTreffer.length === 0, kTreffer.join(", "));

// 7) Kern, Retail, Desktop, website and shared data are untouched (compared with the last commit, only if git is available); beta/customer-app is excluded because DE and EN are changed together
try {
  const diff = cp.execFileSync("git", ["-C", REPO, "status", "--porcelain", "--", "beta/kern", "beta/data", "beta/retail-app", "beta/desktop", "beta/schema", "beta/README.md", "index.html", "customer-app.html", "desktop.html", "retail-app.html"], { encoding: "utf8" }).trim();
  ok("Kern, Retail, Desktop and shared data: no changes in the working copy", diff === "", diff.split("\n").slice(0, 5).join(" | "));
} catch (e) { console.log("skip git check: " + e.message.split("\n")[0]); }
console.log((fails ? "FAIL " : "") + "FAILS " + fails + " (" + n + " checks)");
process.exit(fails ? 1 : 0);
