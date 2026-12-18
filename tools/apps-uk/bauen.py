#!/usr/bin/env python3
"""Baut die ukrainische Customer App und Retail App (beta/uk/customer-app/, beta/uk/retail-app/) aus der englischen Fassung (beta/en/).

/de/ und /en/ bleiben unverändert: das Skript liest nur beta/en/<app>/ und schreibt beta/uk/<app>/.
Texte: texte_customer.json und texte_retail.json (englisches Literal -> ukrainisches Literal, nur ganze String-Literale bzw. ganze
HTML-Texte/Attribute). Daten: daten.json (ganze Anzeigewerte in den fiktiven Demodaten). Interne Kennungen, Codes und Ereignisstruktur
bleiben identisch. Abgleich über /uk/v1/ (eigener Datenbestand), Speicher-Schlüssel mit .uk statt .en.
Aufruf (aus dem Repository-Wurzelordner): python3 tools/apps-uk/bauen.py
"""
import json, os, re, shutil, sys
HIER = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HIER, "..", ".."))
LIT = re.compile(r'"((?:[^"\\\n]|\\.)*)"|' + r"'((?:[^'\\\n]|\\.)*)'|" + r'\x60((?:[^\x60\\]|\\.)*)\x60', re.S)
ORTE = [("Sampletown", "Зразкове"), ("Sample Village", "Зразківка"), ("Sampleville", "Зразківка"), ("Sample District", "Зразковий район"), ("Sample State", "Зразкова область")]
DATEN = dict(json.load(open(os.path.join(HIER, "daten.json"), encoding="utf-8")))
FEHLT = []

def literale(src, tab):
    benutzt = set()
    def f(m):
        for gi, q in ((1, '"'), (2, "'"), (3, "\x60")):
            s = m.group(gi)
            if s is not None:
                if s in tab: benutzt.add(s); return q + tab[s] + q
                return m.group(0)
    return LIT.sub(f, src), benutzt

def html(src, tab):
    benutzt = set()
    teile = re.split(r"(?s)(<script\b.*?<\/script>|<style\b.*?</style>)", src)
    for i in range(0, len(teile), 2):
        t = teile[i]
        def txt(m):
            s = m.group(2)
            if s in tab: benutzt.add(s); return ">" + m.group(1) + tab[s] + m.group(3) + "<"
            return m.group(0)
        t = re.sub(r">(\s*)([^<>]*?[^\s<>])(\s*)<", txt, t)
        def att(m):
            s = m.group(2)
            if s in tab: benutzt.add(s); return m.group(1) + '="' + tab[s] + '"'
            return m.group(0)
        t = re.sub(r'\b(title|placeholder|aria-label|alt|content|label|value)="([^"]*)"', att, t)
        teile[i] = t
    return "".join(teile), benutzt

def infra(s):
    def key(m):
        q, v = m.group(1), m.group(2)
        return q + re.sub(r"(?<=[.\-])en(?=[.\-]|$)", "uk", v) + q
    s = re.sub(r'(["\'])(foodallo[\w.\-]*)\1', key, s)
    s = s.replace('"en-v3"', '"uk-v1"').replace('SPRACHE_PFAD = "/en"', 'SPRACHE_PFAD = "/uk"')
    s = s.replace('DEFAULT_LAND = "en"', 'DEFAULT_LAND = "uk"').replace('var LAND = "en"', 'var LAND = "uk"').replace("(de|en)\\/customer-app", "(de|en|uk)\\/customer-app")
    s = s.replace('lang="en-GB"', 'lang="uk"').replace('lang="en"', 'lang="uk"').replace('"en-GB"', '"uk-UA"')
    for a, n in ORTE: s = s.replace(a, n)
    return s

def daten_wert(o):
    if isinstance(o, dict): return {k: daten_wert(v) for k, v in o.items()}
    if isinstance(o, list): return [daten_wert(v) for v in o]
    if isinstance(o, str):
        if o in DATEN: return DATEN[o]
        for a, n in ORTE: o = o.replace(a, n)
    return o

def daten_datei(p):
    """Ersetzt nur ganze JSON-Stringwerte (Formatierung der Datei bleibt erhalten)."""
    t = open(p, encoding="utf-8").read()
    def f(m):
        s = m.group(1)
        try: w = json.loads('"' + s + '"')
        except Exception: return m.group(0)
        n = daten_wert(w)
        if n == w: return m.group(0)
        return json.dumps(n, ensure_ascii=False)
    return re.sub(r'"((?:[^"\\\n]|\\.)*)"', f, t)

def baue(app, texte):
    tab = dict(json.load(open(os.path.join(HIER, texte), encoding="utf-8")))
    src = os.path.join(ROOT, "beta", "en", app); dst = os.path.join(ROOT, "beta", "uk", app)
    if os.path.isdir(dst): shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns("tests", "README.md"))
    benutzt = set()
    for wurzel, _, dateien in os.walk(dst):
        for d in dateien:
            p = os.path.join(wurzel, d); rel = os.path.relpath(p, dst)
            if "/vendor/" in "/" + rel or d.endswith((".png", ".ico", ".svg", ".jpg", ".woff2")): continue
            if rel.startswith(("data/", "daten/", "kern/stammdaten")) or rel.endswith(("melderegister.js", "ereignislog.js")) and "/assets/" in "/" + rel or rel == "data/ereignislog.js":
                if d.endswith((".json", ".jsonl", ".js")):
                    neu = infra(daten_datei(p)); open(p, "w", encoding="utf-8").write(neu); continue
            if d.endswith(".js"):
                s, b = literale(open(p, encoding="utf-8").read(), tab); benutzt |= b
                open(p, "w", encoding="utf-8").write(infra(s))
            elif d.endswith(".html"):
                s, b = html(open(p, encoding="utf-8").read(), tab); benutzt |= b
                open(p, "w", encoding="utf-8").write(infra(s))
            elif d.endswith(".webmanifest"):
                neu = infra(open(p, encoding="utf-8").read()); open(p, "w", encoding="utf-8").write(neu)
    for datei, alt, neu in json.load(open(os.path.join(HIER, "nachbearbeitung.json"), encoding="utf-8")).get(app, []):
        p = os.path.join(dst, datei); t = open(p, encoding="utf-8").read()
        if alt not in t: FEHLT.append("%s/%s: Nachbearbeitung nicht gefunden: %r" % (app, datei, alt[:80])); continue
        open(p, "w", encoding="utf-8").write(t.replace(alt, neu))
    for k in tab:
        if k not in benutzt: FEHLT.append("%s: nicht verwendet: %r" % (app, k[:100]))
    open(os.path.join(dst, "README.md"), "w", encoding="utf-8").write(
        "# FoodAllo %s (демонстрація українською)\n\nЗгенеровано з beta/en/%s/ скриптом tools/apps-uk/bauen.py. Не змінюйте вручну.\n"
        "Демонстрація з вигаданими даними (Зразкове, поштовий індекс 12345), не використовується жодним органом влади. Синхронізація через /uk/v1/.\n" % ("Customer App" if app == "customer-app" else "Retail App", app))

baue("customer-app", "texte_customer.json"); baue("retail-app", "texte_retail.json")
for f in FEHLT: print("HINWEIS", f)
print("== gebaut: beta/uk/customer-app, beta/uk/retail-app")
