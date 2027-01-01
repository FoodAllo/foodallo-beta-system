#!/usr/bin/env python3
"""FoodAllo Demo-Server: gemeinsamer Abgleich (Ereignislog, nur anhaengen).
Demonstration mit fiktiven Daten (Musterstadt/Musterdorf, PLZ 12345), nicht im Einsatz bei einer Behoerde.
Format wie beta/data/ABGLEICH-RETAIL-DESKTOP.md (Schema foodallo.abgleich.retail, Version 1), keine neuen Felder.
Nur Standardbibliothek. Lauscht nur auf 127.0.0.1; HTTPS, Groessenlimit und Kopfzeilen macht Caddy davor."""
import json, math, os, re, sqlite3, threading, time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

# Datenbestände je Land/Sprache: "/v1/…" (bisherige Clients, github.io) zeigt auf denselben Bestand wie "/de/v1/…".
# Weitere Länder später: Eintrag in DB_JE_LAND, eigene SQLite-Datei, systemd-Dienst mit eigenem Port (Caddy leitet /<land>/v1/* dorthin).
DB = os.environ.get("FA_DB", "/srv/foodallo/abgleich/abgleich.sqlite")
LAND = os.environ.get("FA_LAND", "de")
DB_JE_LAND = {LAND: DB}  # je Dienst genau ein Land: de (Port 8787, auch /v1/), en (Port 8788, nur /en/v1/ über Caddy)
PORT = int(os.environ.get("FA_PORT", "8787"))
ERLAUBT_ORIGINE = ("https://foodallo.github.io", "https://128-140-40-181.sslip.io", "https://demo.foodallo.com")  # github.io als Spiegel, eigener Name (same-origin)
SCHEMA, VERSION = "foodallo.abgleich.retail", 1
HINWEIS = "Demonstration with fictional data, not in use by any authority" if LAND == "en" else ("\u0639\u0631\u0636 \u062a\u062c\u0631\u064a\u0628\u064a \u0628\u0628\u064a\u0627\u0646\u0627\u062a \u0627\u0641\u062a\u0631\u0627\u0636\u064a\u0629\u060c \u063a\u064a\u0631 \u0645\u0633\u062a\u062e\u062f\u0645 \u0644\u062f\u0649 \u0623\u064a \u062c\u0647\u0629 \u0631\u0633\u0645\u064a\u0629." if LAND == "ar" else "Demonstration mit fiktiven Daten, nicht im Einsatz bei einer Behoerde")
if LAND == "fr": HINWEIS = "D\u00e9monstration avec des donn\u00e9es fictives, utilis\u00e9e par aucune autorit\u00e9"
if LAND == "uk": HINWEIS = "\u0414\u0435\u043c\u043e\u043d\u0441\u0442\u0440\u0430\u0446\u0456\u044f \u0437 \u0432\u0438\u0433\u0430\u0434\u0430\u043d\u0438\u043c\u0438 \u0434\u0430\u043d\u0438\u043c\u0438, \u043d\u0435 \u0432\u0438\u043a\u043e\u0440\u0438\u0441\u0442\u043e\u0432\u0443\u0454\u0442\u044c\u0441\u044f \u0436\u043e\u0434\u043d\u0438\u043c \u043e\u0440\u0433\u0430\u043d\u043e\u043c \u0432\u043b\u0430\u0434\u0438"
MAX_BODY, MAX_JE_POST, MAX_GESAMT, MAX_LESEN = 64 * 1024, 100, 50000, 2000
LIMIT = {"POST": (30, 60.0), "GET": (240, 60.0)}  # Anfragen je IP und Minute
# Demowerte zurücksetzen (POST /<land>/v1/demo-zuruecksetzen): sichert den Bestand dieses Landes, beginnt neu und zählt die Generation hoch.
SICHERUNG = os.environ.get("FA_SICHERUNG", os.path.join(os.path.dirname(os.path.abspath(DB)), "sicherung"))
MAX_SICHERUNGEN, RESET_ABSTAND, BESTAETIGUNG = 20, 300.0, "ZURUECKSETZEN"  # letzte 20 Sicherungen; höchstens 1 Reset je 5 Minuten und Land
# Zusaetzlicher Schutz fuer das Zuruecksetzen (Security, 01.01.2027):
# - FA_RESET_TOKEN: ist die Umgebungsvariable gesetzt (mindestens 16 Zeichen), muss jede Anfrage zum Zuruecksetzen den Header
#   "X-FoodAllo-Reset-Token" mit genau diesem Wert mitschicken. Ohne Variable bleibt das bisherige Verhalten (Desktop-Demo unveraendert).
# - FA_RESET_MAX_TAG: hoechstens so viele erfolgreiche Zuruecksetzungen je Land in 24 Stunden (Vorgabe 12; 0 = keine Grenze).
RESET_TOKEN = os.environ.get("FA_RESET_TOKEN", "").strip()
if RESET_TOKEN and len(RESET_TOKEN) < 16:
    raise SystemExit("FA_RESET_TOKEN muss mindestens 16 Zeichen haben")
try: RESET_MAX_TAG = int(os.environ.get("FA_RESET_MAX_TAG", "12"))
except ValueError: RESET_MAX_TAG = 12

def reset_token_ok(gesendet):
    """True, wenn kein Token verlangt wird oder der gesendete Wert passt (Vergleich in konstanter Zeit)."""
    if not RESET_TOKEN: return True
    import hmac
    return isinstance(gesendet, str) and hmac.compare_digest(gesendet.strip().encode("utf-8"), RESET_TOKEN.encode("utf-8"))

def resets_letzte_24h():
    """Anzahl der Zuruecksetzungen dieses Landes in den letzten 24 Stunden (Tabelle zuruecksetzungen)."""
    if RESET_MAX_TAG <= 0: return 0
    try:
        grenze = datetime.fromtimestamp(time.time() - 86400).astimezone().isoformat(timespec="seconds")
        return int(db.execute("SELECT COUNT(*) FROM zuruecksetzungen WHERE zeit >= ?", (grenze,)).fetchone()[0])
    except sqlite3.Error:
        return 0
SICHERUNG_MUSTER = re.compile(r"^vor-reset-\d+-\d{8}-\d{6}\.sqlite$")

ID = r"[A-Za-z0-9][A-Za-z0-9-]{0,79}"
MUSTER = {
    "ereignis_id": re.compile(r"^%s$" % ID),
    "zeit": re.compile(r"^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,6})?)?(Z|[+-]\d\d:\d\d)$"),
    "ausgabestelle_id": re.compile(r"^FA-R-14729140-\d{4}$"),
    "buchung_id": re.compile(r"^%s$" % ID), "storno_von": re.compile(r"^%s$" % ID),
    "wareneingang_id": re.compile(r"^%s$" % ID), "rezept_id": re.compile(r"^%s$" % ID),
    "gutschein_id": re.compile(r"^FA-V-\d{8}-\d{6}$"),
    "papierkarte_id": re.compile(r"^FA-PK-14729140-\d{6}(-\d{2})?$"),
    "alias_von": re.compile(r"^FA-PK-14729140-\d{6}(-\d{2})?$"),
    "haushalt_id": re.compile(r"^FA-HH-14729140-\d{6}$"),
    "periode_id": re.compile(r"^FA-PER-\d{8}$"),
}
FELDER = set(MUSTER) | {"typ", "kasse", "quelle", "weg", "positionen", "demo"}
# bestandskorrektur (seit 20.12.2026): Mengenaenderung eines Geraets am Bestand einer Ausgabestelle (positionen[].menge = Aenderung, positiv oder negativ), Desktop und Retail rechnen sie in den Bestand ein
TYPEN, QUELLEN = {"ausgabe", "storno", "wareneingang", "bestandskorrektur"}, {"retail", "customer", "desktop"}
WEGE, EINHEITEN = {"gutschein", "lebensmittelkarte", "rezept", "papier"}, {"kg", "L", "rolle", "IE", "pack"}
ARTIKEL = re.compile(r"^[a-z0-9_]{1,40}$")


def pruefe(x):
    """None wenn gueltig, sonst Grund. Nur bekannte Felder, nur Kennungen, keine Freitexte (keine Namen/Anschriften)."""
    if not isinstance(x, dict): return "kein Objekt"
    fremd = set(x) - FELDER
    if fremd: return "unbekannte Felder: " + ",".join(sorted(fremd))[:200]
    for f in ("ereignis_id", "typ", "zeit", "quelle"):
        if x.get(f) in (None, ""): return "Pflichtfeld fehlt: " + f
    if x["typ"] not in TYPEN: return "typ unzulaessig"
    if x["quelle"] not in QUELLEN: return "quelle unzulaessig"
    for f, m in MUSTER.items():
        v = x.get(f)
        if v is None: continue
        if not isinstance(v, str) or not m.match(v): return "Format unzulaessig: " + f
    k = x.get("kasse")
    if k is not None and (not isinstance(k, int) or isinstance(k, bool) or not 1 <= k <= 6): return "kasse unzulaessig"
    if x.get("weg") is not None and x["weg"] not in WEGE: return "weg unzulaessig"
    if "demo" in x and not isinstance(x["demo"], bool): return "demo unzulaessig"
    if "alias_von" in x and x["alias_von"] is not None and x.get("haushalt_id") != "FA-HH-14729140-000124": return "alias_von nur fuer Schulze"
    p = x.get("positionen")
    if not isinstance(p, list) or not 1 <= len(p) <= 20: return "positionen unzulaessig"
    for q in p:
        if not isinstance(q, dict) or set(q) - {"artikel_id", "menge", "einheit"}: return "position unzulaessig"
        if not isinstance(q.get("artikel_id"), str) or not ARTIKEL.match(q["artikel_id"]): return "artikel_id unzulaessig"
        m = q.get("menge")
        if x["typ"] == "bestandskorrektur":
            if isinstance(m, bool) or not isinstance(m, (int, float)) or m == 0 or not -10000 <= m <= 10000: return "menge unzulaessig"
        elif isinstance(m, bool) or not isinstance(m, (int, float)) or not 0 < m <= 10000: return "menge unzulaessig"
        if q.get("einheit") is not None and q["einheit"] not in EINHEITEN: return "einheit unzulaessig"
    if x["typ"] in ("ausgabe", "storno"):
        if not x.get("buchung_id"): return "buchung_id fehlt"
        if not (x.get("gutschein_id") or x.get("rezept_id")): return "gutschein_id oder rezept_id fehlt"
    if x["typ"] == "wareneingang" and (x.get("haushalt_id") or x.get("gutschein_id")): return "wareneingang ohne Haushaltsbezug"
    if x["typ"] == "bestandskorrektur" and any(x.get(f) for f in ("buchung_id", "storno_von", "wareneingang_id", "gutschein_id", "rezept_id", "papierkarte_id", "haushalt_id", "alias_von", "weg")): return "bestandskorrektur ohne Buchungs- und Haushaltsbezug"
    return None


sperre = threading.Lock()
db = sqlite3.connect(DB, check_same_thread=False, isolation_level=None)
db.executescript("""
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS ereignisse (seq INTEGER PRIMARY KEY AUTOINCREMENT, ereignis_id TEXT NOT NULL UNIQUE,
  daten TEXT NOT NULL, empfangen TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS nur_anhaengen_u BEFORE UPDATE ON ereignisse BEGIN SELECT RAISE(ABORT, 'nur anhaengen'); END;
CREATE TRIGGER IF NOT EXISTS nur_anhaengen_d BEFORE DELETE ON ereignisse BEGIN SELECT RAISE(ABORT, 'nur anhaengen'); END;
CREATE TABLE IF NOT EXISTS meta (schluessel TEXT PRIMARY KEY, wert TEXT NOT NULL);
INSERT OR IGNORE INTO meta (schluessel, wert) VALUES ('generation', '1');
CREATE TABLE IF NOT EXISTS zuruecksetzungen (generation_neu INTEGER PRIMARY KEY, zeit TEXT NOT NULL, sicherung TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS versorgungsstoerungen (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,
  daten TEXT NOT NULL, empfangen TEXT NOT NULL);
""")
# Versorgungsstoerungen (seit 01.01.2027, nur Deutsch): Meldungen des Handels aus der Retail App, GET/POST /de/v1/versorgungsstoerungen.
VS_MAX_TEXT, VS_MAX_NAME, VS_MAX_GESAMT = 1000, 120, 5000
VS_ID = re.compile(r"^FA-VS-[A-Za-z0-9][A-Za-z0-9-]{0,99}$")
VS_ZEIT = re.compile(r"^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,6})?)?(Z|[+-]\d\d:\d\d)$")
VS_DATUM = re.compile(r"^\d{4}-\d\d-\d\d$")
VS_AST = re.compile(r"^FA-R-\d{8}-\d{4}$")
VS_AGS = re.compile(r"^\d{2,8}$")
VS_ARTEN = {"food", "nonfood"}
VS_FELDER = {"id", "zeitpunkt", "gemeldetAm", "art", "text", "erwartetAb", "filiale", "region"}


def _vs_text(v, n):
    return isinstance(v, str) and 0 < len(v.strip()) <= n


def vs_pruefe(d):
    """Prueft eine Meldung. Ergebnis (datensatz, None) oder (None, grund). Speichert nur 'zeitpunkt' (gemeldetAm ist ein Alias)."""
    if not isinstance(d, dict): return None, "kein Objekt"
    fremd = set(d) - VS_FELDER
    if fremd: return None, "unbekannte Felder: " + ",".join(sorted(fremd))[:200]
    i = d.get("id")
    if not isinstance(i, str) or not VS_ID.match(i): return None, "id fehlt oder unzulaessig (FA-VS-...)"
    z, g = d.get("zeitpunkt"), d.get("gemeldetAm")
    if z is None: z = g
    elif g is not None and g != z: return None, "zeitpunkt und gemeldetAm widersprechen sich"
    if not isinstance(z, str) or not VS_ZEIT.match(z): return None, "zeitpunkt fehlt oder ohne Zeitzone (ISO 8601)"
    try: datetime.fromisoformat(z.replace("Z", "+00:00"))
    except ValueError: return None, "zeitpunkt unzulaessig"
    if d.get("art") not in VS_ARTEN: return None, "art muss food oder nonfood sein"
    if not _vs_text(d.get("text"), VS_MAX_TEXT): return None, "text fehlt oder laenger als %d Zeichen" % VS_MAX_TEXT
    ea = d.get("erwartetAb")
    if ea is not None:
        if not isinstance(ea, str) or not VS_DATUM.match(ea): return None, "erwartetAb muss JJJJ-MM-TT sein"
        try: datetime.strptime(ea, "%Y-%m-%d")
        except ValueError: return None, "erwartetAb ist kein gueltiges Datum"
    f = d.get("filiale")
    if not isinstance(f, dict) or set(f) - {"id", "name"}: return None, "filiale fehlt oder unzulaessig"
    if not isinstance(f.get("id"), str) or not VS_AST.match(f["id"]): return None, "filiale.id unzulaessig (FA-R-...)"
    if not _vs_text(f.get("name"), VS_MAX_NAME): return None, "filiale.name fehlt oder zu lang"
    r = d.get("region")
    if not isinstance(r, dict) or set(r) - {"ags", "kommune", "kreis", "land"}: return None, "region fehlt oder unzulaessig"
    if not isinstance(r.get("ags"), str) or not VS_AGS.match(r["ags"]): return None, "region.ags fehlt oder unzulaessig"
    for k in ("kommune", "kreis", "land"):
        if not _vs_text(r.get(k), VS_MAX_NAME): return None, "region.%s fehlt oder zu lang" % k
    return {"id": i, "zeitpunkt": z, "art": d["art"], "text": d["text"].strip(), "erwartetAb": ea,
            "filiale": {"id": f["id"], "name": f["name"].strip()},
            "region": {"ags": r["ags"], "kommune": r["kommune"].strip(), "kreis": r["kreis"].strip(), "land": r["land"].strip()}}, None
TRIGGER_NEU = ("CREATE TRIGGER nur_anhaengen_u BEFORE UPDATE ON ereignisse BEGIN SELECT RAISE(ABORT, 'nur anhaengen'); END;",
               "CREATE TRIGGER nur_anhaengen_d BEFORE DELETE ON ereignisse BEGIN SELECT RAISE(ABORT, 'nur anhaengen'); END;")
eimer, eimer_sperre = {}, threading.Lock()


def erlaubt(ip, art):
    n, fenster = LIMIT[art]; jetzt = time.monotonic()
    with eimer_sperre:
        if len(eimer) > 5000: eimer.clear()
        liste = [t for t in eimer.get((ip, art), []) if jetzt - t < fenster]
        ok = len(liste) < n
        if ok: liste.append(jetzt)
        eimer[(ip, art)] = liste
    return ok


def jetzt_iso(): return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def generation(): return int(db.execute("SELECT wert FROM meta WHERE schluessel='generation'").fetchone()[0])


def zuruecksetzen():
    """Unter `sperre` aufrufen. Ergebnis: ("ok", antwort) oder ("limit", Sekunden). Sichert zuerst, beginnt dann mit leerem Bestand
    (Ausgangszustand wie nach Neuinstallation, die Anwendungsdaten stehen in den Apps) und erhöht die Generation. Innerhalb einer Generation
    bleibt der Log nur anhängend; die alten Daten bleiben in der Sicherung."""
    jetzt = time.time(); letzt = db.execute("SELECT wert FROM meta WHERE schluessel='letzter_reset'").fetchone()
    if letzt and jetzt - float(letzt[0]) < RESET_ABSTAND: return "limit", int(math.ceil(RESET_ABSTAND - (jetzt - float(letzt[0]))))
    alt = generation(); anzahl = db.execute("SELECT COUNT(*) FROM ereignisse").fetchone()[0]
    os.makedirs(SICHERUNG, exist_ok=True)
    ziel = os.path.join(SICHERUNG, "vor-reset-%d-%s.sqlite" % (alt, datetime.now().strftime("%Y%m%d-%H%M%S")))
    kopie = sqlite3.connect(ziel)
    try: db.backup(kopie)
    finally: kopie.close()
    pruef = sqlite3.connect(ziel)
    try: ok = pruef.execute("SELECT COUNT(*) FROM ereignisse").fetchone()[0] == anzahl
    finally: pruef.close()
    if not ok: raise RuntimeError("Sicherung unvollstaendig")
    os.chmod(ziel, 0o640)
    zeit = jetzt_iso(); neu = alt + 1
    db.execute("BEGIN IMMEDIATE")
    try:
        db.execute("DROP TRIGGER nur_anhaengen_u"); db.execute("DROP TRIGGER nur_anhaengen_d")
        db.execute("DELETE FROM ereignisse"); db.execute("DELETE FROM sqlite_sequence WHERE name='ereignisse'")
        db.execute("DELETE FROM versorgungsstoerungen"); db.execute("DELETE FROM sqlite_sequence WHERE name='versorgungsstoerungen'")
        for t in TRIGGER_NEU: db.execute(t)
        db.execute("UPDATE meta SET wert=? WHERE schluessel='generation'", (str(neu),))
        db.execute("INSERT OR REPLACE INTO meta (schluessel, wert) VALUES ('letzter_reset', ?)", (repr(jetzt),))
        db.execute("INSERT INTO zuruecksetzungen (generation_neu, zeit, sicherung) VALUES (?,?,?)", (neu, zeit, os.path.basename(ziel)))
        db.execute("COMMIT")
    except Exception:
        db.execute("ROLLBACK"); raise
    alle = sorted((f for f in os.listdir(SICHERUNG) if SICHERUNG_MUSTER.match(f)), key=lambda f: (os.path.getmtime(os.path.join(SICHERUNG, f)), f))
    for f in alle[:-MAX_SICHERUNGEN]:
        try: os.remove(os.path.join(SICHERUNG, f))
        except OSError: pass
    return "ok", {"generation": neu, "zurueckgesetzt_um": zeit, "stand": 0}


class H(BaseHTTPRequestHandler):
    server_version = "FoodAllo-Abgleich"; sys_version = ""

    def log_message(self, fmt, *a):  # keine IP im Protokoll (Datensparsamkeit)
        print("%s %s" % (jetzt_iso(), fmt % a), flush=True)

    def ip(self): return (self.headers.get("X-Forwarded-For") or self.client_address[0]).split(",")[0].strip()

    def antwort(self, code, obj, kopf=None):
        b = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8"); self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store"); self.send_header("X-Content-Type-Options", "nosniff")
        for k, v in (kopf or {}).items(): self.send_header(k, v)
        if self.headers.get("Origin") in ERLAUBT_ORIGINE:
            self.send_header("Access-Control-Allow-Origin", self.headers.get("Origin")); self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Expose-Headers", "Retry-After")
        self.end_headers(); self.wfile.write(b)

    def do_OPTIONS(self):
        if self.headers.get("Origin") not in ERLAUBT_ORIGINE: return self.antwort(403, {"fehler": "Herkunft nicht erlaubt"})
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", self.headers.get("Origin")); self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST"); self.send_header("Access-Control-Allow-Headers", "Content-Type, X-FoodAllo-Generation")
        self.send_header("Access-Control-Max-Age", "600"); self.end_headers()

    def land_pfad(self):
        """Entfernt den Ländervorsatz (/de/v1/… -> /v1/…); unbekannte Länder -> None."""
        p = urlparse(self.path)
        m = re.match(r"^/([a-z]{2})(/v1/.*)$", p.path)
        if m:
            return None if m.group(1) not in DB_JE_LAND else p._replace(path=m.group(2))
        return p

    def do_GET(self):
        u = self.land_pfad()
        if u is None: return self.antwort(404, {"fehler": "unbekannt"})
        if not erlaubt(self.ip(), "GET"): return self.antwort(429, {"fehler": "zu viele Anfragen"})
        if u.path == "/v1/status":
            n = db.execute("SELECT COUNT(*), COALESCE(MAX(seq),0) FROM ereignisse").fetchone()
            return self.antwort(200, {"schema": SCHEMA, "version": VERSION, "anzahl": n[0], "stand": n[1], "zeit": jetzt_iso(),
                                      "hinweis": HINWEIS, "generation": generation()})
        if u.path == "/v1/ereignisse":
            try: seit = max(0, int((parse_qs(u.query).get("seit") or ["0"])[0]))
            except ValueError: return self.antwort(400, {"fehler": "seit unzulaessig"})
            rows = db.execute("SELECT seq, daten FROM ereignisse WHERE seq > ? ORDER BY seq LIMIT ?", (seit, MAX_LESEN)).fetchall()
            stand = rows[-1][0] if rows else seit
            return self.antwort(200, {"schema": SCHEMA, "version": VERSION, "aktualisiert": jetzt_iso(), "stand": stand,
                                      "weitere": len(rows) == MAX_LESEN, "ereignisse": [json.loads(r[1]) for r in rows]})
        if u.path == "/v1/versorgungsstoerungen":
            with sperre:
                rows = db.execute("SELECT daten FROM versorgungsstoerungen ORDER BY seq DESC").fetchall()
                gen = generation()
            return self.antwort(200, {"generation": gen, "versorgungsstoerungen": [json.loads(r[0]) for r in rows]})
        return self.antwort(404, {"fehler": "unbekannt"})

    def vs_post(self):
        """POST /v1/versorgungsstoerungen: eine Meldung. Gleiche id erneut = unschaedlich (doppelt), gleiche id mit anderem Inhalt = 409."""
        if self.headers.get("Origin") not in ERLAUBT_ORIGINE: return self.antwort(403, {"fehler": "Herkunft nicht erlaubt"})
        if not erlaubt(self.ip(), "POST"): return self.antwort(429, {"fehler": "zu viele Anfragen"})
        if not (self.headers.get("Content-Type") or "").startswith("application/json"): return self.antwort(415, {"fehler": "nur application/json"})
        try: laenge = int(self.headers.get("Content-Length") or "0")
        except ValueError: laenge = -1
        if not 0 < laenge <= MAX_BODY: return self.antwort(413, {"fehler": "Groesse unzulaessig (max 64 KiB)"})
        try: d = json.loads(self.rfile.read(laenge).decode("utf-8"))
        except Exception: return self.antwort(400, {"fehler": "kein gueltiges JSON"})
        satz, grund = vs_pruefe(d)
        if grund: return self.antwort(422, {"fehler": grund})
        roh = json.dumps(satz, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        mit = self.headers.get("X-FoodAllo-Generation")
        with sperre:
            if mit is not None and mit.strip() != str(generation()):
                return self.antwort(409, {"fehler": "generation", "generation": generation()})
            alt = db.execute("SELECT daten FROM versorgungsstoerungen WHERE id=?", (satz["id"],)).fetchone()
            if alt:
                if alt[0] == roh: return self.antwort(200, {"status": "doppelt", "id": satz["id"], "generation": generation()})
                return self.antwort(409, {"fehler": "id", "grund": "id schon mit anderem Inhalt vorhanden", "id": satz["id"]})
            if db.execute("SELECT COUNT(*) FROM versorgungsstoerungen").fetchone()[0] >= VS_MAX_GESAMT:
                return self.antwort(507, {"fehler": "Demo-Speicher voll"})
            db.execute("INSERT INTO versorgungsstoerungen (id, daten, empfangen) VALUES (?,?,?)", (satz["id"], roh, jetzt_iso()))
            gen = generation()
        return self.antwort(201, {"status": "angenommen", "id": satz["id"], "generation": gen})

    def do_POST(self):
        u = self.land_pfad()
        if u is not None and u.path == "/v1/versorgungsstoerungen": return self.vs_post()
        if u is None or u.path not in ("/v1/ereignisse", "/v1/demo-zuruecksetzen"): return self.antwort(404, {"fehler": "unbekannt"})
        reset = u.path == "/v1/demo-zuruecksetzen"
        if self.headers.get("Origin") not in ERLAUBT_ORIGINE: return self.antwort(403, {"fehler": "Herkunft nicht erlaubt"})
        if not erlaubt(self.ip(), "POST"): return self.antwort(429, {"fehler": "zu viele Anfragen"})
        if not (self.headers.get("Content-Type") or "").startswith("application/json"): return self.antwort(415, {"fehler": "nur application/json"})
        try: laenge = int(self.headers.get("Content-Length") or "0")
        except ValueError: laenge = -1
        if reset and not reset_token_ok(self.headers.get("X-FoodAllo-Reset-Token")):
            print(jetzt_iso(), "Zuruecksetzen abgelehnt: Reset-Token fehlt oder falsch", flush=True)
            return self.antwort(403, {"fehler": "Zuruecksetzen nicht erlaubt"})
        if reset and laenge == 0: return self.antwort(422, {"fehler": "Bestaetigung fehlt"})
        if not 0 < laenge <= MAX_BODY: return self.antwort(413, {"fehler": "Groesse unzulaessig (max 64 KiB)"})
        try: d = json.loads(self.rfile.read(laenge).decode("utf-8"))
        except Exception: return self.antwort(422 if reset else 400, {"fehler": "kein gueltiges JSON"})
        if reset:
            if not isinstance(d, dict) or d.get("bestaetigung") != BESTAETIGUNG: return self.antwort(422, {"fehler": "Bestaetigung fehlt oder falsch"})
            with sperre:
                if RESET_MAX_TAG > 0 and resets_letzte_24h() >= RESET_MAX_TAG:
                    print(jetzt_iso(), "Zuruecksetzen abgelehnt: Tagesgrenze erreicht", flush=True)
                    return self.antwort(429, {"fehler": "zu viele Zuruecksetzungen in 24 Stunden"}, {"Retry-After": "3600"})
                try: art, erg = zuruecksetzen()
                except Exception as e:
                    print(jetzt_iso(), "Zuruecksetzen fehlgeschlagen:", repr(e), flush=True)
                    return self.antwort(500, {"fehler": "Zuruecksetzen fehlgeschlagen, Bestand unveraendert"})
            if art == "limit": return self.antwort(429, {"fehler": "zu viele Zuruecksetzungen (hoechstens 1 je 5 Minuten)", "wiederholen_in_sekunden": erg}, {"Retry-After": str(erg)})
            print(jetzt_iso(), "Demowerte zurueckgesetzt, Generation", erg["generation"], flush=True)
            return self.antwort(200, erg)
        if not isinstance(d, dict) or d.get("schema") != SCHEMA or d.get("version") != VERSION or not isinstance(d.get("ereignisse"), list):
            return self.antwort(400, {"fehler": "schema/version/ereignisse erwartet"})
        if not 1 <= len(d["ereignisse"]) <= MAX_JE_POST: return self.antwort(400, {"fehler": "1 bis 100 Ereignisse je Anfrage"})
        neu, doppelt, abgelehnt = [], [], []
        mit_generation = self.headers.get("X-FoodAllo-Generation")
        with sperre:
            if mit_generation is not None and mit_generation.strip() != str(generation()):  # Gerät kennt einen älteren Bestand: nichts schreiben
                return self.antwort(409, {"fehler": "generation", "generation": generation()})
            if db.execute("SELECT COUNT(*) FROM ereignisse").fetchone()[0] + len(d["ereignisse"]) > MAX_GESAMT:
                return self.antwort(507, {"fehler": "Demo-Speicher voll"})
            for x in d["ereignisse"]:
                grund = pruefe(x); eid = x.get("ereignis_id") if isinstance(x, dict) else None
                if grund: abgelehnt.append({"ereignis_id": eid if isinstance(eid, str) else None, "grund": grund}); continue
                roh = json.dumps(x, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
                alt = db.execute("SELECT daten FROM ereignisse WHERE ereignis_id=?", (eid,)).fetchone()
                if alt:
                    (doppelt if alt[0] == roh else abgelehnt).append(eid if alt[0] == roh else {"ereignis_id": eid, "grund": "ereignis_id schon mit anderem Inhalt vorhanden"})
                    continue
                db.execute("INSERT INTO ereignisse (ereignis_id, daten, empfangen) VALUES (?,?,?)", (eid, roh, jetzt_iso())); neu.append(eid)
            stand = db.execute("SELECT COALESCE(MAX(seq),0) FROM ereignisse").fetchone()[0]
        return self.antwort(200 if not abgelehnt else (207 if neu or doppelt else 422),
                            {"angenommen": neu, "doppelt": doppelt, "abgelehnt": abgelehnt, "stand": stand})


if __name__ == "__main__":
    s = ThreadingHTTPServer(("127.0.0.1", PORT), H); s.daemon_threads = True
    print(jetzt_iso(), "FoodAllo-Abgleich auf 127.0.0.1:%d, DB %s" % (PORT, DB), flush=True); s.serve_forever()
