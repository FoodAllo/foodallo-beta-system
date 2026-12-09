// Browsertest Customer App mit SIMULIERTEM Demo-Server (page.route, kein echter Aufruf): Restmengen von Meier und Becker folgen den
// Abholungen der Retail App ohne Neuladen; Storno stellt sie wieder her; Server weg = Anzeige wie bisher; Müller ohne Karte; nur GET.
// Aufruf: node abgleich-server.test.js http://127.0.0.1:8830
"use strict";
const pw = require(process.env.PLAYWRIGHT || "playwright");
const base = (process.argv[2] || "").replace(/\/$/, "");
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(base)) { console.error("Nur lokale Basis-URL."); process.exit(2); }
const SERVER = "**/en/v1/ereignisse"; // Route-Muster: gilt für die volle Adresse (github.io) und für den relativen Pfad /v1/ereignisse (Demo-Server, gleicher Ursprung)
let fehler = 0;
const ok = (t, p, i) => { console.log((p ? "ok   " : "FAIL ") + t + (i ? " — " + i : "")); if (!p) fehler++; };
const monday = () => { const d = new Date(), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); const f = x => String(x).padStart(2, "0"); return d.getFullYear() + f(d.getMonth() + 1) + f(d.getDate()); };
const YMD = monday();
const KARTEN = {
  meier: { knopf: "#btn-besucher-meier", hh: "FA-HH-14729140-000123", pk: "FA-PK-14729140-000123", gut: "FA-V-" + YMD + "-000229", mehl: "8 kg" },
  becker: { knopf: "#btn-besucher-becker", hh: "FA-HH-14729140-900001", pk: "FA-PK-14729140-900001", gut: "FA-V-" + YMD + "-900001", mehl: "6 kg" }
};
let zaehler = 0;
const ereignis = (k, typ, o) => Object.assign({ ereignis_id: "FA-E-sim-" + (++zaehler), typ, zeit: new Date().toISOString().replace("Z", "+00:00"), ausgabestelle_id: "FA-R-14729140-0001", kasse: 1, quelle: "retail",
  buchung_id: "FA-X-" + YMD + "-S" + zaehler, gutschein_id: k.gut, rezept_id: null, papierkarte_id: k.pk, haushalt_id: k.hh, periode_id: "FA-PER-" + YMD, weg: "lebensmittelkarte", demo: false,
  positionen: [{ artikel_id: "wheat_flour", menge: 2, einheit: "kg" }] }, o || {});
const rest = p => p.$$eval(".lk-tabelle tbody tr", rows => rows.map(r => { const t = [...r.querySelectorAll("td")].map(x => x.innerText.replace(/\u00a0/g, " ").trim()); return { artikel: r.querySelector("th").childNodes[0].textContent.trim(), rest: t[t.length - 1] }; }));
const mehl = async p => ((await rest(p)).find(r => r.artikel === "Wheat flour") || {}).rest;

(async () => {
  for (const [bn, bt, opt] of [["chrome", pw.chromium, { executablePath: process.env.CHROME || "/usr/bin/google-chrome" }], ["firefox", pw.firefox, {}]]) {
    const b = await bt.launch(opt);
    for (const wer of ["meier", "becker"]) {
      const k = KARTEN[wer], tag = bn + " " + wer + ": ";
      const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "de-DE" });
      await c.addInitScript(() => { try { localStorage.setItem("foodallo.abgleich.server.test", "1"); } catch (e) {} });
      const log = [], server = { liste: [], stand: 0, aus: false };
      await c.route(SERVER + "**", route => {
        const req = route.request(); log.push({ m: req.method(), u: req.url() });
        if (server.aus) return route.abort("failed");
        const seit = Number(new URL(req.url()).searchParams.get("seit") || 0);
        const neu = server.liste.slice(seit);
        return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" },
          body: JSON.stringify({ schema: "foodallo.abgleich.retail", version: 1, aktualisiert: new Date().toISOString(), stand: server.liste.length, weitere: false, ereignisse: neu }) });
      });
      const p = await c.newPage(); const errs = []; p.on("pageerror", e => errs.push(String(e)));
      await p.goto(base + "/beta/en/customer-app/", { waitUntil: "networkidle" });
      await p.click(k.knopf); await p.waitForSelector(".lebensmittelkarte"); await p.waitForTimeout(500);
      ok(tag + "Start: volle Menge", (await mehl(p)) === k.mehl, await mehl(p));
      ok(tag + "Abruf beim Öffnen mit seit=0 (GET)", log.length >= 1 && log[0].m === "GET" && /seit=0$/.test(log[0].u), JSON.stringify(log[0]));
      // 1) Retail löst 2 kg Mehl ein: Zeitschaltung (spätestens nach ~13 s) ohne Neuladen
      const a1 = ereignis(k, "ausgabe"); server.liste.push(a1);
      const t0 = Date.now();
      await p.waitForFunction(voll => { const r = [...document.querySelectorAll(".lk-tabelle tbody tr")].find(x => /Wheat flour/.test(x.innerText)); const t = r && r.querySelectorAll("td"); return t && t[t.length - 1].innerText.replace(/\u00a0/g, " ").trim() !== voll; }, k.mehl, { timeout: 20000 }).catch(e => console.log("WF", String(e).slice(0, 200)));
      const r1 = await mehl(p), dauer = Date.now() - t0;
      const erwartet1 = wer === "meier" ? "6 kg" : "4 kg";
      ok(tag + "Einlösung erscheint von selbst (" + (dauer / 1000).toFixed(1) + " s)", r1 === erwartet1 && dauer < 15000, r1);
      ok(tag + "Status „Teilweise abgeholt“", /Partly collected/.test(await p.innerText(".lk-status")));
      // 2) Fokus löst sofort einen Abruf aus: Reis dazu, danach Storno der ersten Buchung
      const a2 = ereignis(k, "ausgabe", { positionen: [{ artikel_id: "rice", menge: 1.2, einheit: "kg" }] }); server.liste.push(a2);
      await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(800);
      const reis = ((await rest(p)).find(r => r.artikel === "Rice") || {}).rest;
      ok(tag + "zweite Einlösung (Reis) nach Fokus", reis === (wer === "meier" ? "3.6 kg" : "2.4 kg"), reis);
      server.liste.push(ereignis(k, "storno", { buchung_id: a1.buchung_id, storno_von: a1.buchung_id }));
      await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(800);
      ok(tag + "Storno stellt Mehl wieder her", (await mehl(p)) === k.mehl, await mehl(p));
      ok(tag + "Reis bleibt abgeholt", ((await rest(p)).find(r => r.artikel === "Rice") || {}).rest === (wer === "meier" ? "3.6 kg" : "2.4 kg"));
      // 3) fremder Haushalt, andere Woche, Trinkwasser: keine Wirkung
      server.liste.push(ereignis(k, "ausgabe", { haushalt_id: "FA-HH-14729140-000999" }));
      server.liste.push(ereignis(k, "ausgabe", { periode_id: "FA-PER-20250106", gutschein_id: "FA-V-20250106-000001" }));
      server.liste.push(ereignis(k, "ausgabe", { positionen: [{ artikel_id: "water", menge: 14, einheit: "L" }] }));
      await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(800);
      ok(tag + "fremde Einträge ändern nichts", (await mehl(p)) === k.mehl);
      // 4) Server weg: Anzeige bleibt wie zuletzt, kein Fehlerbild
      server.aus = true; await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(800);
      ok(tag + "Server weg: Karte unverändert sichtbar", (await mehl(p)) === k.mehl && !(await p.$(".card.warn")));
      ok(tag + "nur GET zum Server, nie POST", log.every(x => x.m === "GET") && log.length >= 5, "Abrufe " + log.length);
      ok(tag + "keine Skriptfehler", errs.length === 0, errs.join("|"));
      if (bn === "chrome") await p.screenshot({ path: process.env.AUS ? process.env.AUS + "/server-" + wer + "-nach-einloesung-390-" + bn + ".png" : "/tmp/x.png", fullPage: true });
      // 5) Neustart ohne erreichbaren Server: wie bisher volle Menge
      await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector(".lebensmittelkarte").catch(() => {});
      if (wer === "meier" && !(await p.$(".lebensmittelkarte"))) { await p.click(k.knopf); await p.waitForSelector(".lebensmittelkarte"); }
      ok(tag + "Neuladen ohne Server: wie bisher", (await mehl(p)) === k.mehl, await mehl(p));
      await c.close();
    }
    // Zusatzkarte Trinkwasser (Meier): Server liefert eine Trinkwasser-Abholung der Zusatzkarte 000068
    {
      const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "de-DE" });
      await c.addInitScript(() => { try { localStorage.setItem("foodallo.abgleich.server.test", "1"); } catch (e) {} });
      const server = { liste: [] };
      await c.route(SERVER + "**", route => {
        const seit = Number(new URL(route.request().url()).searchParams.get("seit") || 0);
        return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" },
          body: JSON.stringify({ schema: "foodallo.abgleich.retail", version: 1, stand: server.liste.length, weitere: false, ereignisse: server.liste.slice(seit) }) });
      });
      const p = await c.newPage(); const errs = []; p.on("pageerror", e => errs.push(String(e)));
      await p.goto(base + "/beta/en/customer-app/", { waitUntil: "networkidle" });
      await p.click("#btn-besucher-meier"); await p.waitForSelector(".lk-zusatzkarte"); await p.waitForTimeout(600);
      const restZ = () => p.evaluate(() => { const t = document.querySelector(".lk-zusatzkarte .lk-tabelle tbody tr"); const d = [...t.querySelectorAll("td")]; return d[d.length - 1].innerText.replace(/\u00a0/g, " ").trim(); });
      const restR = () => p.evaluate(() => { const t = document.querySelector(".lebensmittelkarte:not(.lk-zusatzkarte) .lk-tabelle tbody tr"); const d = [...t.querySelectorAll("td")]; return d[d.length - 1].innerText.replace(/\u00a0/g, " ").trim(); });
      ok(bn + " zusatz: zwei Karten, Zusatzkarte 000068-75 mit 56 litres", (await p.$$eval(".lebensmittelkarte", x => x.length)) === 2 && /000068-75/.test(await p.innerText(".lk-zusatzkarte")) && (await restZ()) === "56 litres", await restZ());
      const w = ereignis({ hh: "FA-HH-14729140-000123", pk: "FA-PK-14729140-000068", gut: "FA-V-" + YMD + "-000227" }, "ausgabe", { positionen: [{ artikel_id: "water", menge: 20, einheit: "L" }] });
      server.liste.push(w);
      await p.waitForFunction(() => { const t = document.querySelector(".lk-zusatzkarte .lk-tabelle tbody tr"); const d = [...t.querySelectorAll("td")]; return d[d.length - 1].innerText.replace(/\u00a0/g, " ").trim() === "36 litres"; }, null, { timeout: 20000 }).catch(() => {});
      ok(bn + " zusatz: Trinkwasser-Abholung erscheint von selbst (Rest 36 litres)", (await restZ()) === "36 litres", await restZ());
      ok(bn + " zusatz: reguläre Karte unverändert (Mehl 8 kg)", (await restR()) === "8 kg", await restR());
      server.liste.push(ereignis({ hh: "FA-HH-14729140-000123", pk: "FA-PK-14729140-000068", gut: "FA-V-" + YMD + "-000227" }, "storno", { buchung_id: w.buchung_id, storno_von: w.buchung_id, positionen: [{ artikel_id: "water", menge: 20 }] }));
      await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(800);
      ok(bn + " zusatz: Storno stellt 56 litres wieder her", (await restZ()) === "56 litres", await restZ());
      ok(bn + " zusatz: keine Skriptfehler", errs.length === 0, errs.join("|"));
      await c.close();
    }
    // Müller: keine Karte, auch wenn der Server Einträge liefert
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "de-DE" });
    await c.addInitScript(() => { try { localStorage.setItem("foodallo.abgleich.server.test", "1"); } catch (e) {} });
    await c.route(SERVER + "**", r => r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ schema: "foodallo.abgleich.retail", version: 1, stand: 1, weitere: false, ereignisse: [ereignis(KARTEN.meier, "ausgabe")] }) }));
    const p = await c.newPage(); await p.goto(base + "/beta/en/customer-app/", { waitUntil: "networkidle" });
    await p.click("#btn-besucher-mueller"); await p.waitForTimeout(1200); await p.evaluate(() => window.dispatchEvent(new Event("focus"))); await p.waitForTimeout(500);
    ok(bn + " mueller: keine Lebensmittelkarte, Authentifizierung steht aus", !(await p.$(".lebensmittelkarte")) && /being checked|identity/i.test(await p.innerText("#voucher-root")));
    await b.close();
  }
  console.log("FAILS " + fehler); process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
