#!/usr/bin/env python3
"""Builds the English Desktop (beta/en/desktop/) from the German Desktop (beta/desktop/).

/de/ stays untouched: this script only reads beta/desktop/ and writes beta/en/desktop/.
Texts: tools/desktop-en/texte_app.py and texte_rest.py (each German snippet must still exist in the source,
otherwise the build stops, so a change in /de/ is never silently left untranslated).
Data: copies of the fictional scenario data with English display values (Sampletown, generic authorities,
fictional distribution points). Internal IDs, codes and the event structure stay identical to /de/.
Call: python3 tools/desktop-en/bauen.py   (from the repository root)   [--pruefen: only check, write nothing]
"""
import json, os, re, shutil, sys
sys.path.insert(0, os.path.dirname(__file__))
from texte_app import APP
from texte_rest import KARTEN, ABGLEICH, ZUGRIFF, INDEX

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "beta", "desktop"); DST = os.path.join(ROOT, "beta", "en", "desktop")
PRUEFEN = "--pruefen" in sys.argv
AKTUELL = "--aktuell" in sys.argv  # compare the generated files with beta/en/desktop/ (test: English build up to date)
FEHLER = []
CACHE = "20261223-ebenen"  # cache key of the English Desktop, raise on every change

def ersetze(name, src, paare):
    for alt, neu in paare:
        if alt not in src: FEHLER.append("%s: snippet not found: %r" % (name, alt[:120])); continue
        src = src.replace(alt, neu)
    return src

ALLGEMEIN = [("Musterstadt", "Sampletown"), ("Musterdorf", "Sampleville"), ("Landkreis Leipzig", "Sample District"), ("Freistaat Sachsen", "Sample State")]

# ---------- data ----------
STRASSEN = {"Bahnhofstraße": "Station Road", "Wiesenmühlenweg": "Mill Meadow Lane", "An der Wyhraaue": "Riverside", "Am Bahnhof": "Station Approach",
            "Markt": "Market Square", "Straße der Freundschaft": "Friendship Street", "Kohrener Markt": "Sampleville Market", "Straße der Einheit": "Union Street",
            "Straße des Friedens": "Peace Street", "Am Teichdamm": "Pond Lane", "August-Bebel-Straße": "Oak Avenue", "Altenburger Straße": "North Road",
            "Von-Falkenstein-Straße": "Castle Road", "Dolsenhainer Straße": "Field Road", "Musterstraße": "Sample Street"}
STELLEN = {  # fictional English names, same IDs as /de/
 "0001": "Edeka", "0002": "Lidl", "0003": "Netto Marken-Discount", "0004": "Norma", "0005": "Tante Enso Sampletown",
 "0006": "Fischer Grocery Store", "0007": "Market Square Pharmacy", "0008": "Sun Pharmacy", "0009": "Sampletown Country Pharmacy", "0010": "Union Street Bakery",
 "0011": "Market Bakery", "0012": "Peace Street Bakery", "0013": "Riverside Bakery", "0014": "Riverside Bakery", "0015": "Riverside Bakery",
 "0016": "Golden Crust Bakery", "0017": "Golden Crust Bakery", "0018": "Oak Avenue Fine Bakery", "0019": "Hillside Bakery", "0020": "Sampletown Butcher",
 "0021": "Village Butcher", "0022": "Drinks Barn", "0023": "Drinks Depot", "0024": "Valley Drinks", "0025": "Meadow Farm Shop",
 "0026": "Sampletown Chemist", "0027": "Station Kiosk", "0028": "Sampleville Wholesale", "0029": "Total Petrol Station Sampletown"}
FAMILIEN = {"Müller": "Mueller"}
ROLLE_HH = {"Haushaltsvorstand": "Head of household", "Kind unter 18 Jahren": "Child under 18", "Kind über 18 Jahre": "Child over 18",
            "zu betreuende Person": "Person in need of care", "Haushaltsangehörige Person": "Household member", "Ehepartner": "Spouse",
            "Ehepartnerin": "Spouse", "Partner": "Partner", "Partnerin": "Partner"}
WOHNUNG = {"Hauptwohnsitz": "Main residence", "Nebenwohnsitz": "Secondary residence"}
ARTIKEL = {"Weizenmehl": "Wheat flour", "Reis": "Rice", "Speiseöl": "Cooking oil", "Trinkwasser": "Drinking water", "Toilettenpapier": "Toilet paper", "Insulin": "Insulin", "Benzin": "Petrol", "Diesel": "Diesel", "Benzin oder Diesel": "Petrol or diesel"}
NOTIZ = "Fictional scenario data for the demonstration."
NOTIZ_SCHLUESSEL = {"hinweis", "annahmen", "quelle", "quelle_kurz", "lieferhinweis", "gutschein_regel", "lizenz", "hinweise", "trinkwasser",
                    "gueltigkeit_hinweis", "ausgabestellen_hinweis", "begruendung", "titel", "name_statistik", "adresse_hinweis", "beschreibung", "text", "notiz", "bemerkung"}

def gebiete(a):
    """Generic area names: Sampletown, Sample District, Sample State, otherwise numbered."""
    a["land"]["name"] = "Sample State"
    n = 0
    for k in a["kreise_sachsen"]:
        if k["ags"] == "14729": k["name"] = "Sample District"
        else:
            n += 1; k["name"] = ("Urban district %02d" if k.get("typ") == "kreisfreie_stadt" else "District %02d") % n
    n = 0
    for g in a["gemeinden_landkreis_leipzig"]:
        if g["ags"] == "14729140": g["name"] = "Sampletown"
        else: n += 1; g["name"] = "Municipality %02d" % n
    n = 0
    for l in a["laender"]:
        if l.get("code") == "14": l["name"] = "Sample State"
        else: n += 1; l["name"] = "State %02d" % n
    return a

NAMEN_GEMEINDEN = {}
def wert(k, v):
    if not isinstance(v, str): return v
    if k in ("strasse",) and v in STRASSEN: return STRASSEN[v]
    if k == "familienname": return FAMILIEN.get(v, v)
    if k == "plz" and v == "12345": return "EX1 1AA"
    if k == "rolle_im_haushalt": return ROLLE_HH.get(v, v)
    if k == "wohnungsstatus": return WOHNUNG.get(v, v)
    if k in ("bezeichnung_de",): return ARTIKEL.get(v, v)
    if k in ("ort", "ortsteil"): return {"Musterstadt": "Sampletown", "Musterdorf": "Sampleville"}.get(v, v)
    if k == "name" and v in NAMEN_GEMEINDEN: return NAMEN_GEMEINDEN[v]
    if k == "anzeigename_demo" and v.startswith("Haushalt "): return "Household " + v[9:]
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
    return "/* %s Generated by tools/desktop-en/bauen.py. */\n%s = %s;\n" % (kommentar, var, body)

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
    obj["titel"] = "FoodAllo – distribution points Sampletown"
    obj["lizenz"] = "Fictional names and addresses"
    obj["hinweise"] = ["Fictional names and addresses.", "No partnership with any business.", "Demonstration with fictional data, not in use by any authority."]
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
    for datei, paare in (("karten.js", KARTEN), ("abgleich.js", ABGLEICH), ("zugriff.js", ZUGRIFF), ("woche.js", [])):
        s = open(os.path.join(SRC, "assets", datei), encoding="utf-8").read()
        s = ersetze(datei, s, paare)
        for a, n in ALLGEMEIN: s = s.replace(a, n)
        aus["assets/" + datei] = s
    html = open(os.path.join(SRC, "index.html"), encoding="utf-8").read()
    html = ersetze("index.html", html, INDEX)
    html = re.sub(r'\?v=[\w-]+"', '?v=%s"' % CACHE, html)
    html = re.sub(r'src="assets/([\w]+)\.js"', r'src="assets/\1.js?v=%s"' % CACHE, html)
    aus["index.html"] = html
    # data
    var, a, h = lade("amtlich.js"); a = gebiete(a)
    for kreis in a["kreise_sachsen"] + a["gemeinden_landkreis_leipzig"]: NAMEN_GEMEINDEN[kreis.get("name_statistik", "")] = kreis["name"]
    a = walk(a); aus["assets/amtlich.js"] = schreibe_daten("amtlich.js", "Areas and population figures (illustrative scenario values, generic names).", var, a, h)
    alt_namen = {}
    var0, a0, _ = lade("amtlich.js")
    for x, y in zip(a0["gemeinden_landkreis_leipzig"], a["gemeinden_landkreis_leipzig"]): alt_namen[x["name"]] = y["name"]
    NAMEN_GEMEINDEN.update(alt_namen)
    var, s, h = lade("stammdaten_ausgabestellen.js"); s = walk(stellen(s))
    aus["assets/stammdaten_ausgabestellen.js"] = schreibe_daten("", "Distribution points of Sampletown (fictional names and addresses).", var, s, h)
    for datei, text in (("daten.js", "Scenario data (fictional)."), ("melderegister.js", "Population register Sampletown (fictional practice data)."),
                        ("demo_becker.js", "Demonstration household Becker (fictional), same IDs as the Customer App."), ("ereignislog.js", "Event log (fictional data), export for file://.")):
        var, d, h = lade(datei); d = walk(d)
        if datei == "melderegister.js": d["titel"] = "Population register Sampletown"; d["quelle"] = "Residents list (practice data), fictional"
        aus["assets/" + datei] = schreibe_daten(datei, text, var, d, h)
    for k, v in aus.items():
        if k.endswith((".js", ".html")): strings_pruefen(k, v)
    for f in FEHLER: print("FEHLER", f)
    if FEHLER: print("== %d problems, nothing written" % len(FEHLER)); sys.exit(1)
    if PRUEFEN: print("== check passed"); return
    if AKTUELL:
        aus["README.md"] = README; alt = []
        for k, v in aus.items():
            p = os.path.join(DST, k)
            if not os.path.exists(p) or open(p, encoding="utf-8").read() != v: alt.append(k)
        if alt: print("FEHLER beta/en/desktop is not up to date, run tools/desktop-en/bauen.py:", ", ".join(alt)); sys.exit(1)
        print("== beta/en/desktop up to date"); return
    if os.path.isdir(DST): shutil.rmtree(DST)
    os.makedirs(os.path.join(DST, "assets"))
    shutil.copytree(os.path.join(SRC, "assets", "logos"), os.path.join(DST, "assets", "logos"))
    shutil.copy(os.path.join(SRC, "assets", "styles.css"), os.path.join(DST, "assets", "styles.css"))
    for k, v in aus.items(): open(os.path.join(DST, k), "w", encoding="utf-8").write(v)
    open(os.path.join(DST, "README.md"), "w", encoding="utf-8").write(README)
    print("== written:", DST, "cache key", CACHE)

README = """# FoodAllo – food supply administration (Desktop version, English demonstration)

**Demonstration with fictional data, not in use by any authority.** All persons, households, cards, stock and transactions are invented.
Sampletown and Sampleville are fictional place names, the postcode 12345 is fictional.

This folder is generated from `beta/desktop/` by `tools/desktop-en/bauen.py`. Do not edit it by hand; change the texts in
`tools/desktop-en/` and run the build again. `/de/` is not changed by the build.

- Served at https://demo.foodallo.com/en/desktop/
- Synchronisation with the Retail App via `/en/v1/` (own data set, separate from `/de/v1/`).
- Always shows the current week (Monday to Sunday).
"""

if __name__ == "__main__": main()
