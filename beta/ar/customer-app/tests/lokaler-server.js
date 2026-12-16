// Local stand-in for the demo server (tests only, never the real server). Serves the repository:
//   /beta/...  -> <repo>/beta/...        /de/... -> <repo>/beta/...        /en/... -> <repo>/beta/en/...        / -> <repo>/...
// Sync endpoints per language, protocol foodallo.abgleich.retail v1 (GET only for the apps):
//   GET /v1/ereignisse and /de/v1/ereignisse -> German data set, GET /en/v1/ereignisse -> English data set (?seit=<state>)
//   GET /v1/status, /de/v1/status, /en/v1/status -> { generation (starts at 1 per language), stand }; POST /__sim/zuruecksetzen[/en] = demo reset (store emptied, generation + 1)
// Test control: POST /__sim/reset (all), POST /__sim {ereignisse:[...]} (German), POST /__sim/en {ereignisse:[...]} (English).
// Usage: node lokaler-server.js [port] [repo-root]   (default port 8831)
"use strict";
const http = require("http"), fs = require("fs"), path = require("path");
const port = Number(process.argv[2] || 8831);
const repo = path.resolve(process.argv[3] || path.join(__dirname, "../../../.."));
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".jsonl": "text/plain; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".md": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8" };
const store = { de: [], en: [], ar: [] };
const generation = { de: 1, en: 1, ar: 1 };   // demo reset counter per language (the real server increments it on POST /<lang>/v1/demo-zuruecksetzen)
const send = (res, code, body, type) => { res.writeHead(code, { "Content-Type": type || "application/json; charset=utf-8", "Cache-Control": "no-cache" }); res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
function file(res, p) {
  const full = path.resolve(p);
  if (!full.startsWith(repo)) return send(res, 403, "forbidden", "text/plain");
  fs.stat(full, (e, st) => {
    if (e) return send(res, 404, "not found", "text/plain");
    if (st.isDirectory()) return file(res, path.join(full, "index.html"));
    fs.readFile(full, (e2, b) => e2 ? send(res, 404, "not found", "text/plain") : send(res, 200, b, MIME[path.extname(full)] || "application/octet-stream"));
  });
}
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x"); const p = decodeURIComponent(u.pathname);
  let m;
  if ((m = /^\/(?:(de|en|ar)\/)?v1\/ereignisse$/.exec(p)) && req.method === "GET") {
    const land = m[1] || "de", seit = Math.max(0, parseInt(u.searchParams.get("seit") || "0", 10) || 0), l = store[land];
    return send(res, 200, { schema: "foodallo.abgleich.retail", version: 1, aktualisiert: new Date().toISOString(), stand: l.length ? Math.max(seit, l.length) : seit, weitere: false, ereignisse: l.slice(seit) });
  }
  if ((m = /^\/(?:(de|en|ar)\/)?v1\/status$/.exec(p)) && req.method === "GET") {
    const land = m[1] || "de";
    return send(res, 200, { schema: "foodallo.abgleich.status", version: 1, generation: generation[land], stand: store[land].length });
  }
  if ((m = /^\/__sim\/zuruecksetzen(?:\/(en|de|ar))?$/.exec(p)) && req.method === "POST") {   // demo reset: store emptied, generation + 1
    const land = m[1] || "de"; store[land] = []; generation[land]++; return send(res, 200, { ok: true, generation: generation[land] });
  }
  if ((m = /^\/__sim(?:\/(en|de|ar|reset))?$/.exec(p)) && req.method === "POST") {
    let body = ""; req.on("data", d => body += d); req.on("end", () => {
      if (m[1] === "reset") { store.de = []; store.en = []; store.ar = []; return send(res, 200, { ok: true }); }
      let d = {}; try { d = JSON.parse(body || "{}"); } catch (e) {}
      store[m[1] || "de"].push(...(d.ereignisse || [])); send(res, 200, { ok: true, stand: store[m[1] || "de"].length });
    }); return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "method not allowed", "text/plain");
  if ((m = /^\/(de|en|ar)(\/.*)?$/.exec(p))) return file(res, path.join(repo, "beta", m[1] === "de" ? "" : m[1], m[2] || "/"));
  file(res, path.join(repo, p));
}).listen(port, "127.0.0.1", () => console.log("local demo server http://127.0.0.1:" + port + " repo " + repo));
