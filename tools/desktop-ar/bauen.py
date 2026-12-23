#!/usr/bin/env python3
"""Builds the Arabic Desktop (beta/ar/desktop/, served as /ar/desktop/, RTL) from the German Desktop (beta/desktop/).

/de/ and /en/ stay untouched: this script only reads beta/desktop/ and writes beta/ar/desktop/.
Texts: tools/desktop-ar/texte_app.py and texte_rest.py (each German snippet must still exist in the source,
otherwise the build stops, so a change in /de/ is never silently left untranslated).
Data: copies of the fictional scenario data with Arabic display values (مدينة نموذجية, generic authorities,
fictional distribution points). Personal names stay in Latin script (same fictional persons as /de/ and /en/). Internal IDs, codes and the event structure stay identical to /de/.
Call: python3 tools/desktop-ar/bauen.py   (from the repository root)   [--pruefen: only check, write nothing]
"""
import json, os, re, shutil, sys
sys.path.insert(0, os.path.dirname(__file__))
from texte_app import APP
from texte_rest import KARTEN, ABGLEICH, ZUGRIFF, INDEX

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "beta", "desktop"); DST = os.path.join(ROOT, "beta", "ar", "desktop")
PRUEFEN = "--pruefen" in sys.argv
AKTUELL = "--aktuell" in sys.argv  # compare the generated files with beta/ar/desktop/ (test: Arabic build up to date)
FEHLER = []
CACHE = "20261223-ebenen"  # cache key of the Arabic Desktop, raise on every change

def ersetze(name, src, paare):
    for alt, neu in paare:
        if alt not in src: FEHLER.append("%s: snippet not found: %r" % (name, alt[:120])); continue
        src = src.replace(alt, neu)
    return src

ALLGEMEIN = [("Musterstadt", "مدينة نموذجية"), ("Musterdorf", "قرية نموذجية"), ("Landkreis Leipzig", "المنطقة النموذجية"), ("Freistaat Sachsen", "الولاية النموذجية")]

# ---------- data ----------
STRASSEN = {"Bahnhofstraße": "شارع المحطة", "Wiesenmühlenweg": "طريق طاحونة المرج", "An der Wyhraaue": "ضفة النهر", "Am Bahnhof": "ساحة المحطة",
            "Markt": "ساحة السوق", "Straße der Freundschaft": "شارع الصداقة", "Kohrener Markt": "سوق قرية نموذجية", "Straße der Einheit": "شارع الوحدة",
            "Straße des Friedens": "شارع السلام", "Am Teichdamm": "طريق البركة", "August-Bebel-Straße": "شارع البلوط", "Altenburger Straße": "الطريق الشمالي",
            "Von-Falkenstein-Straße": "شارع القلعة", "Dolsenhainer Straße": "طريق الحقول", "Musterstraße": "الشارع النموذجي"}
STELLEN = {  # fictional Arabic names, same IDs as /de/
 "0001": "إيديكا", "0002": "ليدل", "0003": "نيتو ماركن-ديسكاونت", "0004": "نورما", "0005": "تانته إنسو مدينة نموذجية",
 "0006": "بقالة فيشر", "0007": "صيدلية ساحة السوق", "0008": "صيدلية الشمس", "0009": "صيدلية ريف مدينة نموذجية", "0010": "مخبز شارع الوحدة",
 "0011": "مخبز السوق", "0012": "مخبز شارع السلام", "0013": "مخبز ضفة النهر", "0014": "مخبز ضفة النهر", "0015": "مخبز ضفة النهر",
 "0016": "مخبز القشرة الذهبية", "0017": "مخبز القشرة الذهبية", "0018": "مخبز شارع البلوط", "0019": "مخبز التلة", "0020": "جزارة مدينة نموذجية",
 "0021": "جزارة القرية", "0022": "مستودع المشروبات", "0023": "مخزن المشروبات", "0024": "مشروبات الوادي", "0025": "متجر مزرعة المرج",
 "0026": "متجر مستلزمات مدينة نموذجية", "0027": "كشك المحطة", "0028": "تجارة الجملة في قرية نموذجية", "0029": "محطة وقود توتال مدينة نموذجية"}
FAMILIEN = {"Müller": "Mueller"}
ROLLE_HH = {"Haushaltsvorstand": "رب الأسرة", "Kind unter 18 Jahren": "طفل دون 18 سنة", "Kind über 18 Jahre": "ابن/ابنة فوق 18 سنة",
            "zu betreuende Person": "شخص بحاجة إلى رعاية", "Haushaltsangehörige Person": "فرد من الأسرة", "Ehepartner": "زوج",
            "Ehepartnerin": "زوجة", "Partner": "شريك", "Partnerin": "شريكة"}
WOHNUNG = {"Hauptwohnsitz": "سكن رئيسي", "Nebenwohnsitz": "سكن ثانوي"}
ARTIKEL = {"Weizenmehl": "دقيق القمح", "Reis": "أرز", "Speiseöl": "زيت الطعام", "Trinkwasser": "ماء الشرب", "Toilettenpapier": "ورق المرحاض", "Insulin": "إنسولين", "Benzin": "بنزين", "Diesel": "ديزل", "Benzin oder Diesel": "بنزين أو ديزل"}
NOTIZ = "بيانات سيناريو افتراضية للعرض التجريبي."
NOTIZ_SCHLUESSEL = {"hinweis", "annahmen", "quelle", "quelle_kurz", "lieferhinweis", "gutschein_regel", "lizenz", "hinweise", "trinkwasser",
                    "gueltigkeit_hinweis", "ausgabestellen_hinweis", "begruendung", "titel", "name_statistik", "adresse_hinweis", "beschreibung", "text", "notiz", "bemerkung"}

def gebiete(a):
    """Generic area names: مدينة نموذجية, المنطقة النموذجية, الولاية النموذجية, otherwise numbered."""
    a["land"]["name"] = "الولاية النموذجية"
    n = 0
    for k in a["kreise_sachsen"]:
        if k["ags"] == "14729": k["name"] = "المنطقة النموذجية"
        else:
            n += 1; k["name"] = ("مدينة ذات وضع منطقة %02d" if k.get("typ") == "kreisfreie_stadt" else "منطقة %02d") % n
    n = 0
    for g in a["gemeinden_landkreis_leipzig"]:
        if g["ags"] == "14729140": g["name"] = "مدينة نموذجية"
        else: n += 1; g["name"] = "بلدية %02d" % n
    n = 0
    for l in a["laender"]:
        if l.get("code") == "14": l["name"] = "الولاية النموذجية"
        else: n += 1; l["name"] = "ولاية %02d" % n
    return a

NAMEN_GEMEINDEN = {}
def wert(k, v):
    if not isinstance(v, str): return v
    if k in ("strasse",) and v in STRASSEN: return STRASSEN[v]
    if k == "familienname": return FAMILIEN.get(v, v)
    if k == "plz" and v == "12345": return ""
    if k == "ortsteil" and v == "Musterstadt": return "حي الرمال"
    if k == "rolle_im_haushalt": return ROLLE_HH.get(v, v)
    if k == "wohnungsstatus": return WOHNUNG.get(v, v)
    if k in ("bezeichnung_de",): return ARTIKEL.get(v, v)
    if k in ("ort", "ortsteil"): return {"Musterstadt": "مدينة نموذجية", "Musterdorf": "قرية نموذجية"}.get(v, v)
    if k == "name" and v in NAMEN_GEMEINDEN: return NAMEN_GEMEINDEN[v]
    if k == "anzeigename_demo" and v.startswith("Haushalt "): return "أسرة " + v[9:]
    if k == "anzeigename_demo" and v.startswith("Person "): return "شخص " + v[7:]
    if k == "pruefziffer_verfahren": return "ISO 7064 Mod 97-10"
    if k in NOTIZ_SCHLUESSEL: return NOTIZ if not v.startswith("FA-") else v
    return v

def walk(o, k=""):
    if isinstance(o, dict): return {kk: walk(v, kk) for kk, v in o.items()}
    if isinstance(o, list):
        if k in NOTIZ_SCHLUESSEL and all(isinstance(x, str) for x in o): return [NOTIZ] if o else o
        return [walk(v, k) for v in o]
    return wert(k, o)

def lade(datei):
    s = open(os.path.join(SRC, "assets", datei), encoding="utf-8").read()
    m = re.match(r"(?s)(/\*.*?\*/\s*)?(window\.[A-Z_]+)\s*=\s*(.*?);?\s*$", s)
    return m.group(2), json.loads(m.group(3)), ("\n" in m.group(3).strip()[:3] or m.group(3).lstrip().startswith("{\n"))

def schreibe_daten(datei, kommentar, var, obj, hübsch):
    body = json.dumps(obj, ensure_ascii=False, indent=1 if hübsch else None)
    return "/* %s Generated by tools/desktop-ar/bauen.py. */\n%s = %s;\n" % (kommentar, var, body)

def stellen(obj):
    for st in obj["ausgabestellen"]:
        nr = st["ausgabestelle_id"][-4:]
        n = STELLEN[nr]; adr = st.get("adresse")
        st["name"] = n; st.pop("brand", None); st.pop("branch", None); st.pop("anzeigename", None)
        st["anzeige_eindeutig"] = n
        if adr and adr.get("strasse") in STRASSEN: adr["strasse"] = STRASSEN[adr["strasse"]]
    namen = {}
    for st in obj["ausgabestellen"]: namen.setdefault(st["name"], []).append(st)
    for n, l in namen.items():
        if len(l) > 1:
            for st in l:
                a = st.get("adresse") or {}
                st["anzeige_eindeutig"] = n + ", " + ((a.get("strasse") or "") + " " + (a.get("hausnummer") or "")).strip()
    obj["titel"] = "FoodAllo – نقاط التوزيع في مدينة نموذجية"
    obj["lizenz"] = "أسماء وعناوين افتراضية"
    obj["hinweise"] = ["أسماء وعناوين افتراضية.", "لا توجد شراكة مع أي متجر.", "عرض تجريبي ببيانات افتراضية، غير مستخدم لدى أي جهة رسمية."]
    return obj

UMLAUT = re.compile(r"[äöüÄÖÜß„“]")
DEUTSCH = re.compile(r"\b(und|oder|nicht|der|die|das|mit|für|bei|vom|keine?|Haushalt\w*|Karte\w*|Lebensmittel\w*|Gutschein\w*|Ausgabe\w*|Bestand\w*|Anschrift|Abgleich|Störung\w*|Prüfung|Antrag|Stadt|Landkreis|Gemeinde|Freistaat|Sachsen|Leipzig|Frohburg|Muster\w*|Uhr|Stand|Personen?|Woche|Tage|Bitte|Datum|Vorgang\w*|Ware|Trinkwasser|Einwohner\w*)\b")

def strings_pruefen(name, s):
    # German leftovers in string literals (comments are skipped)
    ohne = re.sub(r"(?s)/\*.*?\*/", "", s); ohne = re.sub(r"(?m)^\s*//.*$", "", ohne); ohne = re.sub(r"<!--.*?-->", "", ohne, flags=re.S)
    for lit in re.findall(r'"((?:[^"\\\n]|\\.)*)"|\'((?:[^\'\\\n]|\\.)*)\'', ohne):
        t = lit[0] or lit[1]
        if UMLAUT.search(t) or DEUTSCH.search(t):
            if re.fullmatch(r"[\w.\-/]*", t): continue  # keys and IDs
            FEHLER.append("%s: German leftover? %r" % (name, t[:140]))

def main():
    aus = {}
    app = open(os.path.join(SRC, "assets", "app.js"), encoding="utf-8").read()
    app = ersetze("app.js", app, APP)
    for a, n in ALLGEMEIN: app = app.replace(a, n)
    aus["assets/app.js"] = app
    aus["assets/pdfexport.js"] = open(os.path.join(SRC, "assets", "pdfexport.js"), encoding="utf-8").read()
    # RTL: quantities ("4 kg", "0.7 لتر") and coverage ("10.7 يوم") are isolated left-to-right (U+2066/U+2069) so the number stays before the unit
    alt_t = 'fmtZahl(rw, 1) + " يوم"'
    if app.count(alt_t) < 1: FEHLER.append("app.js: coverage text not found")
    app = app.replace(alt_t, '"\\u2066" + fmtZahl(rw, 1) + " يوم\\u2069"')
    alt_t2 = 'fmtZahl(rw, 1) + " يوم)."'
    app = app.replace(alt_t2, '"\\u2066" + fmtZahl(rw, 1) + " يوم\\u2069)."')
    if re.search(r'fmtZahl\(rw, 1\) \+ " يوم(?!\\u2069)', app): FEHLER.append("app.js: unwrapped coverage text remains")
    aus["assets/app.js"] = app
    # Label "Format" (print format of the cards) is identical in German and English, so it is not in the pair lists
    if "<label for='kformat'>Format</label>" not in app: FEHLER.append("app.js: label Format not found")
    app = app.replace("<label for='kformat'>Format</label>", "<label for='kformat'>المقاس</label>")
    aus["assets/app.js"] = app
    for datei, paare in (("karten.js", KARTEN), ("abgleich.js", ABGLEICH), ("zugriff.js", ZUGRIFF), ("woche.js", [])):
        s = open(os.path.join(SRC, "assets", datei), encoding="utf-8").read()
        s = ersetze(datei, s, paare)
        for a, n in ALLGEMEIN: s = s.replace(a, n)
        aus["assets/" + datei] = s
    k = aus["assets/karten.js"]
    alt_k = 'return s + (u ? "\\u00a0" + u : "");'
    if alt_k not in k: FEHLER.append("karten.js: fmtMenge return not found")
    k = k.replace(alt_k, 'return "\\u2066" + s + (u ? "\\u00a0" + u : "") + "\\u2069";')  # U+2066 LRI ... U+2069 PDI
    aus["assets/karten.js"] = k
    html = open(os.path.join(SRC, "index.html"), encoding="utf-8").read()
    html = ersetze("index.html", html, INDEX)
    html = re.sub(r'\?v=[\w-]+"', '?v=%s"' % CACHE, html)
    alt_css = '<link rel="stylesheet" href="assets/styles.css?v=%s">' % CACHE
    assert alt_css in html
    html = html.replace(alt_css, alt_css + '\n<link rel="stylesheet" href="assets/rtl.css?v=%s">' % CACHE, 1)
    html = re.sub(r'src="assets/([\w]+)\.js"', r'src="assets/\1.js?v=%s"' % CACHE, html)
    aus["index.html"] = html
    # data
    var, a, h = lade("amtlich.js"); a = gebiete(a)
    for kreis in a["kreise_sachsen"] + a["gemeinden_landkreis_leipzig"]: NAMEN_GEMEINDEN[kreis.get("name_statistik", "")] = kreis["name"]
    a = walk(a); aus["assets/amtlich.js"] = schreibe_daten("amtlich.js", "Areas and population figures (illustrative scenario values, generic Arabic names).", var, a, h)
    alt_namen = {}
    var0, a0, _ = lade("amtlich.js")
    for x, y in zip(a0["gemeinden_landkreis_leipzig"], a["gemeinden_landkreis_leipzig"]): alt_namen[x["name"]] = y["name"]
    NAMEN_GEMEINDEN.update(alt_namen)
    var, s, h = lade("stammdaten_ausgabestellen.js"); s = walk(stellen(s))
    aus["assets/stammdaten_ausgabestellen.js"] = schreibe_daten("", "Distribution points of مدينة نموذجية (fictional names and addresses).", var, s, h)
    for datei, text in (("daten.js", "Scenario data (fictional), Arabic display values."), ("melderegister.js", "Population register of مدينة نموذجية (fictional practice data)."),
                        ("demo_becker.js", "Demonstration household Becker (fictional), same IDs as the Customer App."), ("ereignislog.js", "Event log (fictional data), export for file://.")):
        var, d, h = lade(datei); d = walk(d)
        if datei == "melderegister.js": d["titel"] = "سجل السكان مدينة نموذجية"; d["quelle"] = "قائمة السكان (بيانات تدريبية)، افتراضية"
        aus["assets/" + datei] = schreibe_daten(datei, text, var, d, h)
    for k, v in aus.items():
        if k.endswith((".js", ".html")): strings_pruefen(k, v)
    for f in FEHLER: print("FEHLER", f)
    if FEHLER: print("== %d problems, nothing written" % len(FEHLER)); sys.exit(1)
    if PRUEFEN: print("== check passed"); return
    if AKTUELL:
        aus["README.md"] = README
        aus["assets/rtl.css"] = open(os.path.join(os.path.dirname(__file__), "rtl.css"), encoding="utf-8").read()
        alt = []
        for k, v in aus.items():
            p = os.path.join(DST, k)
            if not os.path.exists(p) or open(p, encoding="utf-8").read() != v: alt.append(k)
        if alt: print("FEHLER beta/ar/desktop is not up to date, run tools/desktop-ar/bauen.py:", ", ".join(alt)); sys.exit(1)
        print("== beta/ar/desktop up to date"); return
    if os.path.isdir(DST): shutil.rmtree(DST)
    os.makedirs(os.path.join(DST, "assets"))
    shutil.copytree(os.path.join(SRC, "assets", "logos"), os.path.join(DST, "assets", "logos"))
    shutil.copy(os.path.join(SRC, "assets", "styles.css"), os.path.join(DST, "assets", "styles.css"))
    shutil.copy(os.path.join(os.path.dirname(__file__), "rtl.css"), os.path.join(DST, "assets", "rtl.css"))
    for k, v in aus.items(): open(os.path.join(DST, k), "w", encoding="utf-8").write(v)
    open(os.path.join(DST, "README.md"), "w", encoding="utf-8").write(README)
    print("== written:", DST, "cache key", CACHE)

README = """# FoodAllo – نظام للتأهب الغذائي في حالات الطوارئ (Desktop version, Arabic demonstration, RTL)

**عرض تجريبي ببيانات افتراضية، غير مستخدم لدى أي جهة رسمية.** All persons, households, cards, stock and transactions are invented.
مدينة نموذجية (fictional town, postcode 12345) and قرية نموذجية are fictional place names.

This folder is generated from beta/desktop/ by tools/desktop-ar/bauen.py. Do not edit it by hand; change the texts in
tools/desktop-ar/ and run the build again. /de/ and /en/ are not changed by the build.

- Served at https://demo.foodallo.com/ar/desktop/ (layout beta/ar/desktop/ in the repository)
- <html lang="ar" dir="rtl">; RTL adjustments in assets/rtl.css (styles.css is the unchanged copy of /de/).
- Synchronisation with the Retail App via /ar/v1/ (own data set, separate from /de/v1/ and /en/v1/).
- Always shows the current week (Monday to Sunday).
- Printable ration cards: printed by the browser (window.print / print dialog), which shapes Arabic correctly.
"""

if __name__ == "__main__": main()
