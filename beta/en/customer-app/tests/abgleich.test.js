// Einheitentest js/abgleich.js: Ereignisse filtern (Haushalt, Woche, Karte), Storno, Duplikate, Server-Leser mit Attrappe.
"use strict";
const A = require("../js/abgleich.js");
let fehler = 0, n = 0;
function ok(t, p, i) { n++; if (!p) { fehler++; console.log("FAIL " + t + (i ? " — " + i : "")); } else console.log("ok   " + t); }
const gl = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let z = 0;
function ev(typ, o) {
  z++;
  return Object.assign({ ereignis_id: "FA-E-" + z, typ: typ, zeit: "2026-12-07T10:00:00+01:00", quelle: "retail", buchung_id: "FA-X-20261207-" + z, haushalt_id: "FA-HH-14729140-000123",
    papierkarte_id: "FA-PK-14729140-000123", gutschein_id: "FA-V-20261207-000229", periode_id: "FA-PER-20261207", weg: "lebensmittelkarte",
    positionen: [{ artikel_id: "wheat_flour", menge: 2, einheit: "kg" }] }, o || {});
}
const ziel = { haushaltId: "FA-HH-14729140-000123", papierkarteIds: ["FA-PK-14729140-000123"], periodeYmd: "20261207" };

ok("leere Liste", gl(A.abgeholt([], ziel), {}));
ok("eine Ausgabe", gl(A.abgeholt([ev("ausgabe")], ziel), { wheat_flour: 2 }));
ok("mehrere Ausgaben summieren", gl(A.abgeholt([ev("ausgabe"), ev("ausgabe", { positionen: [{ artikel_id: "wheat_flour", menge: 1.5 }, { artikel_id: "rice", menge: 4.8 }] })], ziel), { wheat_flour: 3.5, rice: 4.8 }));
const a1 = ev("ausgabe");
ok("doppelte ereignis_id zählt einmal", gl(A.abgeholt([a1, Object.assign({}, a1)], ziel), { wheat_flour: 2 }));
const a2 = ev("ausgabe");
ok("Storno nach der Ausgabe hebt sie auf", gl(A.abgeholt([a2, ev("storno", { buchung_id: a2.buchung_id, storno_von: a2.buchung_id })], ziel), {}));
const a3 = ev("ausgabe");
ok("Storno vor der Ausgabe (andere Reihenfolge) hebt sie auf", gl(A.abgeholt([ev("storno", { buchung_id: a3.buchung_id, storno_von: a3.buchung_id }), a3], ziel), {}));
const a4 = ev("ausgabe"), a5 = ev("ausgabe", { positionen: [{ artikel_id: "rice", menge: 1.2 }] });
ok("Storno hebt nur die eigene Buchung auf", gl(A.abgeholt([a4, a5, ev("storno", { storno_von: a4.buchung_id })], ziel), { rice: 1.2 }));
ok("Storno nur mit buchung_id (ohne storno_von)", gl(A.abgeholt([a4, ev("storno", { buchung_id: a4.buchung_id, storno_von: undefined })], ziel), {}));
ok("anderer Haushalt zählt nicht", gl(A.abgeholt([ev("ausgabe", { haushalt_id: "FA-HH-14729140-900001" })], ziel), {}));
ok("Storno eines anderen Haushalts hebt nichts auf", gl(A.abgeholt([a4, ev("storno", { haushalt_id: "FA-HH-14729140-900001", storno_von: a4.buchung_id })], ziel), { wheat_flour: 2 }));
ok("andere Woche zählt nicht", gl(A.abgeholt([ev("ausgabe", { periode_id: "FA-PER-20261130", gutschein_id: "FA-V-20261130-000229" })], ziel), {}));
ok("Woche über gutschein_id (ohne periode_id)", gl(A.abgeholt([ev("ausgabe", { periode_id: null })], ziel), { wheat_flour: 2 }));
ok("Woche über periode_id (ohne gutschein_id)", gl(A.abgeholt([ev("ausgabe", { gutschein_id: null })], ziel), { wheat_flour: 2 }));
ok("andere Karte desselben Haushalts (Zusatzkarte) zählt nicht", gl(A.abgeholt([ev("ausgabe", { papierkarte_id: "FA-PK-14729140-000068", gutschein_id: "FA-V-20261207-000227" })], ziel), {}));
ok("Gutschein-Einlösung ohne Karte (papierkarte_id null) zählt für den Haushalt", gl(A.abgeholt([ev("ausgabe", { papierkarte_id: null, weg: "gutschein" })], ziel), { wheat_flour: 2 }));
ok("Trinkwasser zählt nicht", gl(A.abgeholt([ev("ausgabe", { positionen: [{ artikel_id: "water", menge: 56, einheit: "L" }, { artikel_id: "oil", menge: 1.4 }] })], ziel), { oil: 1.4 }));
ok("Insulin auf Rezept zählt nicht", gl(A.abgeholt([ev("ausgabe", { rezept_id: "FA-RX-1", gutschein_id: null, positionen: [{ artikel_id: "insulin", menge: 3 }] })], ziel), {}));
ok("Wareneingang zählt nicht", gl(A.abgeholt([ev("wareneingang", { positionen: [{ artikel_id: "rice", menge: 20 }] })], ziel), {}));
ok("Becker: Karte 900001 und Haushalt 900001", gl(A.abgeholt([ev("ausgabe", { haushalt_id: "FA-HH-14729140-900001", papierkarte_id: "FA-PK-14729140-900001", gutschein_id: "FA-V-20261207-900001" })],
  { haushaltId: "FA-HH-14729140-900001", papierkarteIds: ["FA-PK-14729140-900001"], periodeYmd: "20261207" }), { wheat_flour: 2 }));
ok("Eintrag ohne ereignis_id und Null-Werte werden ignoriert", gl(A.abgeholt([null, {}, { typ: "ausgabe" }], ziel), {}));
ok("Rundung ohne Gleitkommafehler", gl(A.abgeholt([ev("ausgabe", { positionen: [{ artikel_id: "oil", menge: 0.35 }] }), ev("ausgabe", { positionen: [{ artikel_id: "oil", menge: 0.7 }] })], ziel), { oil: 1.05 }));
ok("groesser: je Artikel der größere Wert, keine Summe", gl(A.groesser({ rice: 2, oil: 1 }, { rice: 4, wheat_flour: 3 }), { rice: 4, oil: 1, wheat_flour: 3 }));

// Zusatzkarte Trinkwasser (Meier, Karte 000068, Gutschein -000227)
const zReg = Object.assign({}, ziel, { ohnePapierkarteIds: ["FA-PK-14729140-000068"], ohneGutscheinEndungen: ["000227"] });
const zZus = { haushaltId: "FA-HH-14729140-000123", papierkarteIds: ["FA-PK-14729140-000068"], gutscheinEndungen: ["000227"], artikelNur: ["water"], periodeYmd: "20261207" };
const w1 = ev("ausgabe", { papierkarte_id: "FA-PK-14729140-000068", gutschein_id: "FA-V-20261207-000227", positionen: [{ artikel_id: "water", menge: 20, einheit: "L" }] });
ok("Zusatzkarte: Trinkwasser-Abholung zählt auf der Zusatzkarte", gl(A.abgeholt([w1], zZus), { water: 20 }));
ok("Zusatzkarte: Trinkwasser-Abholung zählt nicht auf der regulären Karte", gl(A.abgeholt([w1], zReg), {}));
const w2 = ev("ausgabe", { papierkarte_id: null, gutschein_id: "FA-V-20261207-000227", positionen: [{ artikel_id: "water", menge: 36, einheit: "L" }] });
ok("Zusatzkarte: Zuordnung über Gutschein -000227 ohne Kartennummer", gl(A.abgeholt([w2], zZus), { water: 36 }));
ok("Zusatzkarte: Summe 56 Liter", gl(A.abgeholt([w1, w2], zZus), { water: 56 }));
ok("regulär: Eintrag -000227 ohne Kartennummer zählt nicht", gl(A.abgeholt([w2], zReg), {}));
const w3 = ev("ausgabe", { papierkarte_id: "FA-PK-14729140-000068", gutschein_id: "FA-V-20261207-000227", positionen: [{ artikel_id: "wheat_flour", menge: 2 }, { artikel_id: "water", menge: 5 }] });
ok("Zusatzkarte: nur Wasser zählt, Mehl nicht", gl(A.abgeholt([w3], zZus), { water: 5 }));
const w4 = ev("ausgabe", { papierkarte_id: "FA-PK-14729140-000123", gutschein_id: "FA-V-20261207-000229" });
ok("Zusatzkarte: reguläre Einlösung des Haushalts zählt dort nicht", gl(A.abgeholt([w4], zZus), {}));
ok("regulär: reguläre Einlösung zählt weiter", gl(A.abgeholt([w4], zReg), { wheat_flour: 2 }));
const w5 = ev("storno", { papierkarte_id: "FA-PK-14729140-000068", gutschein_id: "FA-V-20261207-000227", buchung_id: w1.buchung_id, storno_von: w1.buchung_id, positionen: [{ artikel_id: "water", menge: 20 }] });
ok("Zusatzkarte: Storno hebt die Trinkwasser-Abholung auf", gl(A.abgeholt([w1, w5], zZus), {}));
const w6 = ev("ausgabe", { papierkarte_id: "FA-PK-14729140-000068", gutschein_id: "FA-V-20261130-000227", periode_id: "FA-PER-20261130", positionen: [{ artikel_id: "water", menge: 20 }] });
ok("Zusatzkarte: andere Woche zählt nicht", gl(A.abgeholt([w6], zZus), {}));
const w7 = ev("ausgabe", { haushalt_id: "FA-HH-14729140-000999", papierkarte_id: "FA-PK-14729140-000069", gutschein_id: "FA-V-20261207-000228", positionen: [{ artikel_id: "water", menge: 20 }] });
ok("Zusatzkarte: fremder Haushalt (Schulze) zählt nicht", gl(A.abgeholt([w7], zZus), {}));

// Retail v31: Trinkwasser-Einlösungen tragen gutschein_id FA-V-<Montag>-000227 (Meier) bzw. -000228 (Schulze) und papierkarte_id
const v31a = ev("ausgabe", { papierkarte_id: "FA-PK-14729140-000068", gutschein_id: "FA-V-20261207-000227", demo: false, positionen: [{ artikel_id: "water", menge: 56, einheit: "L" }] });
ok("Retail v31: Meier-Trinkwasser (000068 + -000227) zählt auf der Zusatzkarte", gl(A.abgeholt([v31a], zZus), { water: 56 }));
ok("Retail v31: Meier-Trinkwasser zählt nicht auf der regulären Karte", gl(A.abgeholt([v31a], zReg), {}));
const v31b = ev("ausgabe", { haushalt_id: "FA-HH-14729140-000124", papierkarte_id: "FA-PK-14729140-000069", gutschein_id: "FA-V-20261207-000228", demo: false, positionen: [{ artikel_id: "water", menge: 28, einheit: "L" }] });
ok("Retail v31: Schulze-Trinkwasser (-000228) zählt nicht bei Meier", gl(A.abgeholt([v31b], zZus), {}) && gl(A.abgeholt([v31b], zReg), {}));

// Server-Leser mit Attrappe
function attrappe(origin, flag, antworten) {
  const aufrufe = [], h = { focus: [], vis: [] };
  const win = {
    location: { origin: origin, hostname: origin.replace(/^https?:\/\//, "") }, localStorage: { getItem: k => (k === "foodallo.abgleich.server.test" && flag) ? "1" : null },
    document: { hidden: false, addEventListener: (t, f) => h.vis.push(f) }, addEventListener: (t, f) => h.focus.push(f),
    setInterval: (f, ms) => { h.timer = { f, ms }; },
    fetch: (url, opt) => { aufrufe.push(url); const a = antworten.shift(); return a instanceof Error ? Promise.reject(a) : Promise.resolve({ ok: a.ok !== false, status: a.status || 200, json: () => Promise.resolve(a.body) }); }
  };
  return { win, aufrufe, h };
}
const kopf = (stand, liste, weitere) => ({ schema: "foodallo.abgleich.retail", version: 1, stand: stand, weitere: !!weitere, ereignisse: liste });
(async () => {
  let t = attrappe("http://127.0.0.1:8830", false, []), neu = 0;
  let l = A.leser({ win: t.win, beiNeu: () => neu++ }); l.starten(); await l.holen();
  ok("lokal ohne Testschalter: kein Abruf, keine Zeitschaltung", t.aufrufe.length === 0 && !t.h.timer && !l.zustand.aktiv);
  t = attrappe("https://foodallo.github.io", false, [{ body: kopf(2, [ev("ausgabe"), ev("ausgabe")]) }, { body: kopf(2, []) }]); neu = 0;
  l = A.leser({ win: t.win, beiNeu: () => neu++ }); l.starten(); await new Promise(r => setTimeout(r, 20));
  ok("github.io: Abruf mit seit=0 beim Start", t.aufrufe[0] === "https://demo.foodallo.com/en/v1/ereignisse?seit=0", t.aufrufe[0]);
  ok("Stand und Liste übernommen, Anzeige benachrichtigt", l.zustand.stand === 2 && l.zustand.liste.length === 2 && neu === 1 && l.zustand.verbunden);
  ok("Zeitschaltung etwa alle 12 Sekunden", t.h.timer && t.h.timer.ms === 12000 && A.INTERVALL_MS === 12000);
  await l.holen(); ok("nächster Abruf mit seit=2, ohne neue Einträge keine Benachrichtigung", t.aufrufe[1] === "https://demo.foodallo.com/en/v1/ereignisse?seit=2" && neu === 1, t.aufrufe[1]);
  t.win.document.hidden = true; const vorher = t.aufrufe.length; t.h.timer.f(); ok("Tab verborgen: kein Abruf", t.aufrufe.length === vorher);
  t = attrappe("http://127.0.0.1:8830", true, [{ body: kopf(1, [ev("ausgabe")], true) }, { body: kopf(2, [ev("ausgabe")]) }]);
  l = A.leser({ win: t.win, beiNeu: () => {} }); await l.holen();
  ok("Testschalter: aktiv; weitere:true holt sofort die nächste Seite", t.aufrufe.length === 2 && t.aufrufe[1] === "/en/v1/ereignisse?seit=1" && l.zustand.liste.length === 2 && l.zustand.stand === 2, t.aufrufe.join(" "));
  t = attrappe("https://foodallo.github.io", false, [{ body: kopf(1, [ev("ausgabe")]) }, new Error("offline"), { body: kopf(1, [ev("ausgabe")]) }]); neu = 0;
  l = A.leser({ win: t.win, beiNeu: () => neu++ }); await l.holen(); await l.holen();
  ok("Server nicht erreichbar: verbunden false, Anzeige wird einmal benachrichtigt, Einträge bleiben", !l.zustand.verbunden && neu === 2 && l.zustand.liste.length === 1);
  await l.holen(); ok("Server wieder da: wieder verbunden", l.zustand.verbunden);
  t = attrappe("https://foodallo.github.io", false, [{ ok: false, status: 503, body: {} }, { body: { schema: "anders", version: 1, ereignisse: [ev("ausgabe")] } }]);
  l = A.leser({ win: t.win, beiNeu: () => {} }); await l.holen(); await l.holen();
  ok("HTTP-Fehler und fremdes Schema werden ignoriert", l.zustand.liste.length === 0);
  const ls = { getItem: () => JSON.stringify({ schema: "foodallo.abgleich.retail", version: 1, ereignisse: [ev("ausgabe")] }) };
  ok("Abgleich im selben Browser (localStorage) wird gelesen", A.lokaleListe(ls).length === 1 && A.lokaleListe({ getItem: () => "kaputt" }).length === 0);
  // Adresse des Demo-Servers
  // Address derived from the URL path (English variant): /en/ -> /en/v1/, /de/ -> /v1/ (as the German app), no language -> en
  const U = (origin, pathname) => A.serverUrl({ location: { origin: origin, pathname: pathname } });
  ok("path /en/customer-app/ -> /en/v1/ereignisse", U("https://demo.foodallo.com", "/en/customer-app/") === "/en/v1/ereignisse");
  ok("path /de/customer-app/ -> /v1/ereignisse (unchanged German behaviour)", U("https://demo.foodallo.com", "/de/customer-app/") === "/v1/ereignisse");
  ok("path .../beta/en/customer-app/ on a local host -> /en/v1/ereignisse", U("http://127.0.0.1:8831", "/beta/en/customer-app/index.html") === "/en/v1/ereignisse");
  ok("github.io + /en/ -> full address /en/v1/", U("https://foodallo.github.io", "/foodallo-beta-system/beta/en/customer-app/") === "https://demo.foodallo.com/en/v1/ereignisse");
  ok("github.io + /de/ -> full address /v1/ (as German constant)", U("https://foodallo.github.io", "/de/customer-app/") === A.SERVER_GITHUB);
  ok("no language in path -> default en", U("https://demo.foodallo.com", "/customer-app/") === "/en/v1/ereignisse");
  ok("landAusPfad: only /de/customer-app/ and /en/customer-app/ count", A.landAusPfad({ location: { pathname: "/en/customer-app/" } }) === "en" && A.landAusPfad({ location: { pathname: "/de/customer-app/x" } }) === "de" && A.landAusPfad({ location: { pathname: "/en/retail-app/" } }) === null);
  ok("English app uses its own same-browser key (not the German one)", (() => { let k = null; A.lokaleListe({ getItem: (x) => { k = x; return null; } }); return k === "foodallo.abgleich.retail.en.v1"; })());
  ok("Adresse auf github.io unter .../en/customer-app/: https://demo.foodallo.com/en/v1/ereignisse", A.serverUrl({ location: { origin: "https://foodallo.github.io", pathname: "/foodallo-beta-system/beta/en/customer-app/" } }) === "https://demo.foodallo.com/en/v1/ereignisse", A.serverUrl({ location: { origin: "https://foodallo.github.io" } }));
  ok("Adresse auf demo.foodallo.com: relativ /v1/ereignisse (gleicher Ursprung)", A.serverUrl({ location: { origin: "https://demo.foodallo.com", pathname: "/en/customer-app/" } }) === "/en/v1/ereignisse");
  ok("Adresse lokal: relativ /v1/ereignisse", A.serverUrl({ location: { origin: "http://127.0.0.1:8830", pathname: "/en/customer-app/" } }) === "/en/v1/ereignisse");
  t = attrappe("https://demo.foodallo.com", false, [{ body: kopf(1, [ev("ausgabe")]) }]);
  l = A.leser({ win: t.win, beiNeu: () => {} }); l.starten(); await new Promise(r => setTimeout(r, 20));
  ok("demo.foodallo.com ohne Testschalter: aktiv, Abruf relativ /v1/ereignisse?seit=0", l.zustand.aktiv && t.aufrufe[0] === "/en/v1/ereignisse?seit=0", t.aufrufe.join(" "));
  t = attrappe("http://127.0.0.1:8830", false, []);
  l = A.leser({ win: t.win, beiNeu: () => {} }); l.starten(); await l.holen();
  ok("lokal ohne Testschalter: weiterhin kein Abruf", t.aufrufe.length === 0);
  // Server-Stand wird kleiner (Demo-Speicher neu aufgesetzt): alles ab 0 neu lesen
  const r1 = ev("ausgabe");
  t = attrappe("https://foodallo.github.io", false, [{ body: kopf(3, [r1]) }, { body: kopf(1, []) }, { body: kopf(1, []) }]); neu = 0;
  l = A.leser({ win: t.win, beiNeu: () => neu++ }); await l.holen();
  ok("Stand 3 gelesen", l.zustand.stand === 3 && l.zustand.liste.length === 1);
  await l.holen();
  ok("Stand kleiner (1 < 3): neu ab 0 gelesen, alte Einträge verworfen", t.aufrufe[1] === "https://demo.foodallo.com/en/v1/ereignisse?seit=3" && t.aufrufe[2] === "https://demo.foodallo.com/en/v1/ereignisse?seit=0" && l.zustand.stand === 1 && l.zustand.liste.length === 0, t.aufrufe.join(" "));

  console.log("FAILS " + fehler + " (" + n + " Prüfungen)"); process.exit(fehler ? 1 : 0);
})();
