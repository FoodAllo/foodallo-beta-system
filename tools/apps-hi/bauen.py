#!/usr/bin/env python3
"""Baut beta/hi/customer-app/ und beta/hi/retail-app/ aus beta/en/."""
import json, os, re, shutil, sys

HIER = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HIER, "..", ".."))
LIT = re.compile(r'"((?:[^"\\\n]|\\.)*)"|' + r"'((?:[^'\\\n]|\\.)*)'|" + r'\x60((?:[^\x60\\]|\\.)*)\x60', re.S)
SHARED = json.load(open(os.path.join(ROOT, "tools", "hi", "shared_map.json"), encoding="utf-8"))
DATEN = dict(SHARED)
ORTE = [
    ("Sampletown Council", "नगर पालिका नमूना नगर"),
    ("Sampletown", "नमूना नगर"),
    ("Sample Village", "आदर्श ग्राम"),
    ("Sampleville", "आदर्श ग्राम"),
    ("Sample District", "नमूना जिला"),
    ("Sample State", "नमूना राज्य"),
    ("EX1 1AA", "123456"),
]
FONT_HI = '"Noto Sans Devanagari","Kohinoor Devanagari","Nirmala UI","Mangal",'

def literale(src, tab):
    def f(m):
        for gi, q in ((1, '"'), (2, "'"), (3, "`")):
            s = m.group(gi)
            if s is not None:
                if s in tab:
                    return q + tab[s] + q
                return m.group(0)
    return LIT.sub(f, src)

def html_trans(src, tab):
    teile = re.split(r"(?s)(<script\b.*?<\/script>|<style\b.*?</style>)", src)
    for i in range(0, len(teile), 2):
        t = teile[i]
        def txt(m):
            s = m.group(2)
            if s in tab:
                return ">" + m.group(1) + tab[s] + m.group(3) + "<"
            return m.group(0)
        t = re.sub(r">(\s*)([^<>]*?[^\s<>])(\s*)<", txt, t)
        def att(m):
            s = m.group(2)
            if s in tab:
                return m.group(1) + '="' + tab[s] + '"'
            return m.group(0)
        t = re.sub(r'\b(title|placeholder|aria-label|alt|content|label|value)="([^"]*)"', att, t)
        teile[i] = t
    return "".join(teile)

def infra(s):
    def key(m):
        q, v = m.group(1), m.group(2)
        return q + re.sub(r"(?<=[.\-])en(?=[.\-]|$)", "hi", v) + q
    s = re.sub(r'(["\'])(foodallo[\w.\-]*)\1', key, s)
    s = s.replace('"en-v3"', '"hi-v1"')
    s = s.replace('SPRACHE_PFAD = "/en"', 'SPRACHE_PFAD = "/hi"')
    s = s.replace('DEFAULT_LAND = "en"', 'DEFAULT_LAND = "hi"')
    s = s.replace('var LAND = "en"', 'var LAND = "hi"')
    s = s.replace("(de|en)\\/customer-app", "(de|en|hi)\\/customer-app")
    s = s.replace("(de|en)/customer-app", "(de|en|hi)/customer-app")
    s = s.replace("/en/v1", "/hi/v1")
    s = s.replace('lang="en-GB"', 'lang="hi" dir="ltr"')
    s = s.replace('lang="en"', 'lang="hi" dir="ltr"')
    s = s.replace('"en-GB"', '"hi-IN"')
    s = s.replace("'en-GB'", "'hi-IN'")
    s = s.replace("uk-postcodes.json", "in-pincodes.json")
    s = s.replace("EX11AA", "123456")
    s = s.replace('"12345"', '"123456"')
    for a, n in ORTE:
        s = s.replace(a, n)
    return s

def daten_wert(o):
    if isinstance(o, dict): return {k: daten_wert(v) for k, v in o.items()}
    if isinstance(o, list): return [daten_wert(v) for v in o]
    if isinstance(o, str):
        if o in DATEN: return DATEN[o]
        for a, n in SHARED:
            if a in o:
                o = o.replace(a, n)
    return o

def daten_datei(p):
    t = open(p, encoding="utf-8").read()
    def f(m):
        s = m.group(1)
        try: w = json.loads('"' + s + '"')
        except Exception: return m.group(0)
        n = daten_wert(w)
        if n == w: return m.group(0)
        return json.dumps(n, ensure_ascii=False)
    return re.sub(r'"((?:[^"\\\n]|\\.)*)"', f, t)

def add_hi_font(css_path):
    if not os.path.isfile(css_path): return
    t = open(css_path, encoding="utf-8").read()
    if "Noto Sans Devanagari" not in t:
        t = t.replace("system-ui", FONT_HI + "system-ui", 1)
        open(css_path, "w", encoding="utf-8").write(t)

def baue(app, texte_fn):
    texte_path = os.path.join(HIER, texte_fn)
    if not os.path.isfile(texte_path):
        print("SKIP", app, "(no", texte_fn, ")")
        return
    tab = dict(json.load(open(texte_path, encoding="utf-8")))
    for a, n in SHARED:
        tab.setdefault(a, n)
    src = os.path.join(ROOT, "beta", "en", app)
    dst = os.path.join(ROOT, "beta", "hi", app)
    # Preserve in-pincodes.json if present
    in_pin = None
    in_pin_path = os.path.join(dst, "data", "in-pincodes.json")
    if os.path.isfile(in_pin_path):
        in_pin = open(in_pin_path, encoding="utf-8").read()
    if os.path.isdir(dst): shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns("tests"))
    if in_pin is not None:
        open(in_pin_path, "w", encoding="utf-8").write(in_pin)
        uk_p = os.path.join(dst, "data", "uk-postcodes.json")
        if os.path.isfile(uk_p): os.remove(uk_p)
    for w, _, dateien in os.walk(dst):
        rel_w = os.path.relpath(w, dst)
        for d in dateien:
            p = os.path.join(w, d)
            if d == "in-pincodes.json" or "vendor" in rel_w:
                continue
            if rel_w.startswith(("data", "daten", "desktop")) or d == "stammdaten-ausgabestellen.json":
                if d.endswith((".json", ".jsonl", ".js")):
                    neu = infra(daten_datei(p))
                    open(p, "w", encoding="utf-8").write(neu)
                continue
            if d.endswith(".js"):
                s = literale(open(p, encoding="utf-8").read(), tab)
                open(p, "w", encoding="utf-8").write(infra(s))
            elif d.endswith(".html"):
                s = html_trans(open(p, encoding="utf-8").read(), tab)
                open(p, "w", encoding="utf-8").write(infra(s))
            elif d.endswith(".webmanifest"):
                neu = infra(daten_datei(open(p, encoding="utf-8").read() if False else p))
                open(p, "w", encoding="utf-8").write(neu)
    add_hi_font(os.path.join(dst, "css", "app.css"))
    open(os.path.join(dst, "README.md"), "w", encoding="utf-8").write(
        f"# FoodAllo {app} (हिन्दी प्रदर्शन)\n\nकाल्पनिक डेटा के साथ प्रदर्शन (नमूना नगर, 123456), किसी भी प्राधिकरण द्वारा उपयोग में नहीं। सिंक्रनाइज़ेशन: /hi/v1/।\n"
    )
    print("BUILT beta/hi/" + app)

if __name__ == "__main__":
    apps = sys.argv[1:] or ["customer-app", "retail-app"]
    if "customer-app" in apps: baue("customer-app", "texte_customer.json")
    if "retail-app" in apps: baue("retail-app", "texte_retail.json")
