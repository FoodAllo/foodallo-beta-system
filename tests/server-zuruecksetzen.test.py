#!/usr/bin/env python3
"""Servertest „Demowerte zurücksetzen“ (nur lokal, eigene Instanzen mit Wegwerf-Datenbanken, nie der echte Demo-Server).
Aufruf: python3 tests/server-zuruecksetzen.test.py   (Servercode: FA_SERVER_PY, sonst /workspace/foodallo/demo-server/abgleich_server.py)
Prüft: Status mit generation, Reset (200, generation+1, stand 0, Sicherung vor-reset-…, Bestand leer), 422 bei falscher/fehlender Bestätigung,
429 mit Retry-After (1 Reset je 5 Minuten), 409 bei alter Generation und nichts geschrieben, Rückwärtsverträglichkeit ohne Kopfzeile,
Trennung de/en (eigene Dienste, eigene Datenbanken, anderes Land nicht ansprechbar), Append-only innerhalb der Generation,
nur die letzten 20 Sicherungen, CORS (Allow-Headers, Retry-After sichtbar), fremde Herkunft 403, Neustart behält Generation und Sperrzeit."""
import json, os, shutil, socket, subprocess, sys, tempfile, time, urllib.request, urllib.error
SERVER = os.environ.get("FA_SERVER_PY", "/workspace/foodallo/demo-server/abgleich_server.py")
ORIGIN = "https://foodallo.github.io"
fails = 0
def ok(name, cond, info=""):
    global fails
    print(("OK   " if cond else "FAIL ") + name + ("" if cond else " " + str(info)[:300]))
    if not cond: fails += 1
def frei():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p
def start(land, db, sich):
    port = frei(); env = dict(os.environ, FA_DB=db, FA_PORT=str(port), FA_LAND=land, FA_SICHERUNG=sich)
    p = subprocess.Popen([sys.executable, SERVER], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try: socket.create_connection(("127.0.0.1", port), 0.2).close(); break
        except OSError: time.sleep(0.1)
    return p, port
def api(port, methode, pfad, body=None, kopf=None, origin=ORIGIN, roh=None):
    h = {"Origin": origin} if origin else {}; h.update(kopf or {})
    data = roh if roh is not None else (json.dumps(body).encode() if body is not None else None)
    if data is not None: h.setdefault("Content-Type", "application/json")
    r = urllib.request.Request("http://127.0.0.1:%d%s" % (port, pfad), data=data, headers=h, method=methode)
    try:
        with urllib.request.urlopen(r, timeout=10) as a: t = a.read().decode(); return a.status, (json.loads(t) if t else None), dict(a.headers)
    except urllib.error.HTTPError as e:
        t = e.read().decode(); return e.code, (json.loads(t) if t else None), dict(e.headers)
def ev(i, hh="FA-HH-14729140-000123"):
    return {"ereignis_id": "FA-E-t%03d" % i, "typ": "ausgabe", "zeit": "2026-12-07T10:00:00+01:00", "quelle": "retail", "buchung_id": "B-%d" % i,
            "gutschein_id": "FA-V-20261207-000123", "haushalt_id": hh, "positionen": [{"artikel_id": "weizenmehl", "menge": 1, "einheit": "kg"}]}
def post(port, pfad, evs, kopf=None): return api(port, "POST", pfad, {"schema": "foodallo.abgleich.retail", "version": 1, "ereignisse": evs}, kopf)
RESET = {"bestaetigung": "ZURUECKSETZEN"}
tmp = tempfile.mkdtemp(prefix="fa-reset-test-"); procs = []
try:
    de_db, en_db = tmp + "/de/abgleich.sqlite", tmp + "/en/abgleich.sqlite"
    for d in ("de", "en"): os.makedirs(tmp + "/" + d)
    pd, de = start("de", de_db, tmp + "/de/sicherung"); pe, en = start("en", en_db, tmp + "/en/sicherung"); procs += [pd, pe]
    s, j, _ = api(de, "GET", "/v1/status"); ok("Status de: generation 1", s == 200 and j.get("generation") == 1 and j.get("anzahl") == 0, j)
    s, j, _ = api(en, "GET", "/en/v1/status"); ok("Status en: generation 1", s == 200 and j.get("generation") == 1, j)
    s, j, _ = post(de, "/de/v1/ereignisse", [ev(1), ev(2)], {"X-FoodAllo-Generation": "1"}); ok("POST mit passender Generation: 200", s == 200 and len(j["angenommen"]) == 2, j)
    s, j, _ = post(de, "/v1/ereignisse", [ev(3)]); ok("POST ohne Kopfzeile (alte Clients): 200", s == 200 and len(j["angenommen"]) == 1, j)
    s, j, _ = post(en, "/en/v1/ereignisse", [ev(1)]); ok("en: eigener Bestand, gleiche ereignis_id kein Konflikt", s == 200 and len(j["angenommen"]) == 1, j)
    # 422
    for name, roh in (("falsche Bestätigung", {"bestaetigung": "ja"}), ("fehlende Bestätigung", {}), ("Kleinschreibung", {"bestaetigung": "zuruecksetzen"})):
        s, j, _ = api(de, "POST", "/de/v1/demo-zuruecksetzen", roh); ok("Reset mit " + name + ": 422", s == 422, (s, j))
    s, j, _ = api(de, "POST", "/de/v1/demo-zuruecksetzen", roh=b"kein json"); ok("Reset mit ungültigem JSON: 422", s == 422, (s, j))
    s, j, _ = api(de, "POST", "/de/v1/demo-zuruecksetzen", roh=b"", kopf={"Content-Type": "application/json"}); ok("Reset ohne Körper: 422", s == 422, (s, j))
    s, j, _ = api(de, "GET", "/v1/status"); ok("Nach 422 nichts verändert (3 Einträge, Generation 1)", j["anzahl"] == 3 and j["generation"] == 1, j)
    s, j, _ = api(de, "POST", "/de/v1/demo-zuruecksetzen", RESET, origin="https://example.org"); ok("Reset von fremder Herkunft: 403", s == 403, (s, j))
    s, j, _ = api(de, "GET", "/en/v1/status"); ok("de-Dienst bedient keine en-Adresse: 404", s == 404, (s, j))
    s, j, _ = api(en, "POST", "/de/v1/demo-zuruecksetzen", RESET); ok("en-Dienst kann nicht de zurücksetzen: 404", s == 404, (s, j))
    s, j, h = api(de, "OPTIONS", "/de/v1/demo-zuruecksetzen"); ok("OPTIONS: erlaubt X-FoodAllo-Generation", s == 204 and "X-FoodAllo-Generation" in h.get("Access-Control-Allow-Headers", ""), h)
    # Reset
    s, j, h = api(de, "POST", "/de/v1/demo-zuruecksetzen", RESET)
    ok("Reset de: 200, generation 2, stand 0, Zeit", s == 200 and j["generation"] == 2 and j["stand"] == 0 and "T" in j["zurueckgesetzt_um"], (s, j))
    ok("Antwort für Browser lesbar (Allow-Origin)", h.get("Access-Control-Allow-Origin") == ORIGIN, h)
    sich = sorted(os.listdir(tmp + "/de/sicherung")); ok("Sicherung vor-reset-1-… angelegt", len(sich) == 1 and sich[0].startswith("vor-reset-1-") and sich[0].endswith(".sqlite"), sich)
    import sqlite3
    c = sqlite3.connect(tmp + "/de/sicherung/" + sich[0]); n = c.execute("SELECT COUNT(*) FROM ereignisse").fetchone()[0]; c.close(); ok("Sicherung enthält die 3 alten Einträge", n == 3, n)
    s, j, _ = api(de, "GET", "/v1/status"); ok("Status danach: anzahl 0, stand 0, generation 2", j["anzahl"] == 0 and j["stand"] == 0 and j["generation"] == 2, j)
    s, j, _ = api(de, "GET", "/de/v1/ereignisse?seit=0"); ok("Ereignisse leer nach Reset", j["ereignisse"] == [] and j["stand"] == 0, j)
    s, j, _ = api(en, "GET", "/en/v1/status"); ok("en unberührt (1 Eintrag, generation 1)", j["anzahl"] == 1 and j["generation"] == 1, j)
    # 429
    s, j, h = api(de, "POST", "/de/v1/demo-zuruecksetzen", RESET)
    ok("zweiter Reset binnen 5 Minuten: 429 mit Retry-After", s == 429 and 0 < int(h.get("Retry-After", 0)) <= 300 and j["wiederholen_in_sekunden"] == int(h["Retry-After"]), (s, j, h))
    ok("Retry-After für Browser sichtbar", "Retry-After" in h.get("Access-Control-Expose-Headers", ""), h)
    s, j, _ = api(de, "GET", "/v1/status"); ok("429: Generation bleibt 2", j["generation"] == 2, j)
    s, j, _ = api(en, "POST", "/en/v1/demo-zuruecksetzen", RESET); ok("en lässt sich unabhängig von de zurücksetzen (generation 2)", s == 200 and j["generation"] == 2, (s, j))
    s, j, _ = api(de, "GET", "/v1/status"); ok("de nach en-Reset unverändert (generation 2)", j["generation"] == 2, j)
    # 409
    s, j, _ = post(de, "/de/v1/ereignisse", [ev(10)], {"X-FoodAllo-Generation": "1"}); ok("POST mit alter Generation: 409 {fehler, generation}", s == 409 and j == {"fehler": "generation", "generation": 2}, (s, j))
    s, j, _ = api(de, "GET", "/v1/status"); ok("409: nichts geschrieben", j["anzahl"] == 0, j)
    s, j, _ = post(de, "/v1/ereignisse", [ev(10)], {"X-FoodAllo-Generation": "abc"}); ok("POST mit unlesbarer Generation: 409", s == 409, (s, j))
    s, j, _ = post(de, "/de/v1/ereignisse", [ev(10)], {"X-FoodAllo-Generation": "2"}); ok("POST mit neuer Generation: 200", s == 200 and len(j["angenommen"]) == 1, (s, j))
    s, j, _ = post(de, "/de/v1/ereignisse", [ev(1)]); ok("alte ereignis_id nach Reset wieder annehmbar (frische Generation), ohne Kopfzeile 200", s == 200 and len(j["angenommen"]) == 1, (s, j))
    s, j, _ = api(de, "GET", "/v1/ereignisse?seit=0"); ok("seq beginnt wieder bei 1", [e["ereignis_id"] for e in j["ereignisse"]] == ["FA-E-t010", "FA-E-t001"] and j["stand"] == 2, j)
    # Append-only innerhalb der Generation
    c = sqlite3.connect(de_db, timeout=10)
    for sql in ("UPDATE ereignisse SET daten='x'", "DELETE FROM ereignisse"):
        try: c.execute(sql); c.commit(); ok("Append-only: " + sql.split()[0] + " verboten", False, sql)
        except sqlite3.DatabaseError as e: ok("Append-only: " + sql.split()[0] + " verboten", "nur anhaengen" in str(e), e)
    n = sqlite3.connect(de_db).execute("SELECT COUNT(*) FROM zuruecksetzungen").fetchone()[0]; ok("Protokoll der Zurücksetzungen (1 Zeile)", n == 1, n); c.close()
    # Neustart behält Generation und Sperrzeit
    pd.terminate(); pd.wait(); pd, de = start("de", de_db, tmp + "/de/sicherung"); procs.append(pd)
    s, j, _ = api(de, "GET", "/v1/status"); ok("nach Neustart: Generation 2, Bestand 2", j["generation"] == 2 and j["anzahl"] == 2, j)
    s, j, h = api(de, "POST", "/de/v1/demo-zuruecksetzen", RESET); ok("nach Neustart weiter 429", s == 429, (s, j))
    # Aufräumen der Sicherungen: nur die letzten 20, fremde Dateien bleiben
    open(tmp + "/de/sicherung/abgleich-fremd.sqlite", "w").write("x")
    pd.terminate(); pd.wait()
    c = sqlite3.connect(de_db); c.execute("DELETE FROM meta WHERE schluessel='letzter_reset'"); c.commit(); c.close()
    for i in range(25):
        pd, de = start("de", de_db, tmp + "/de/sicherung"); procs.append(pd)
        s, j, _ = api(de, "POST", "/de/v1/demo-zuruecksetzen", RESET); ok("Reset %d" % (i + 3), s == 200 and j["generation"] == i + 3, (s, j)) if i in (0, 24) else None
        pd.terminate(); pd.wait(); c = sqlite3.connect(de_db); c.execute("DELETE FROM meta WHERE schluessel='letzter_reset'"); c.commit(); c.close()
        time.sleep(1.05)  # Zeitstempel im Dateinamen je Sekunde
    sich = sorted(f for f in os.listdir(tmp + "/de/sicherung") if f.startswith("vor-reset-"))
    ok("nur die letzten 20 Sicherungen bleiben", len(sich) == 20, len(sich)); ok("fremde Datei im Sicherungsordner bleibt", os.path.exists(tmp + "/de/sicherung/abgleich-fremd.sqlite"))
    ok("älteste Sicherung (vor-reset-1) ist gelöscht", not any(f.startswith("vor-reset-1-") for f in sich), sich[:3])
finally:
    for p in procs:
        try: p.terminate()
        except Exception: pass
    shutil.rmtree(tmp, ignore_errors=True)
print("FAILS:", fails); sys.exit(1 if fails else 0)
