#!/usr/bin/env python3
"""Builds the Ukrainian Desktop (beta/uk/desktop/) from the German Desktop (beta/desktop/).

/de/ stays untouched: this script only reads beta/desktop/ and writes beta/uk/desktop/.
Texts: tools/desktop-uk/texte_app.py and texte_rest.py (each German snippet must still exist in the source,
otherwise the build stops, so a change in /de/ is never silently left untranslated).
Data: copies of the fictional scenario data with Ukrainian display values (Зразкове, generic authorities,
fictional distribution points). Internal IDs, codes and the event structure stay identical to /de/.
Call: python3 tools/desktop-uk/bauen.py   (from the repository root)   [--pruefen: only check, write nothing]
"""
import json, os, re, shutil, sys
sys.path.insert(0, os.path.dirname(__file__))
from texte_app import APP
from texte_rest import KARTEN, ABGLEICH, ZUGRIFF, INDEX

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "beta", "desktop"); DST = os.path.join(ROOT, "beta", "uk", "desktop")
PRUEFEN = "--pruefen" in sys.argv
AKTUELL = "--aktuell" in sys.argv
FEHLER = []
CACHE = "20261223-ebenen"

def ersetze(name, src, paare):
    for alt, neu in paare:
        if alt not in src: FEHLER.append("%s: snippet not found: %r" % (name, alt[:120])); continue
        src = src.replace(alt, neu)
    return src

ALLGEMEIN = [("Musterstadt", "Зразкове"), ("Musterdorf", "Зразківка"), ("Landkreis Leipzig", "Зразковий район"), ("Freistaat Sachsen", "Зразкова область")]

# ---------- data ----------
STRASSEN = {
    "Bahnhofstraße": "вул. Вокзальна", "Wiesenmühlenweg": "пров. Луговий", "An der Wyhraaue": "вул. Набережна",
    "Am Bahnhof": "пл. Привокзальна", "Markt": "пл. Ринкова", "Straße der Freundschaft": "вул. Дружби",
    "Kohrener Markt": "пл. Зразківська", "Straße der Einheit": "вул. Єдності", "Straße des Friedens": "вул. Миру",
    "Am Teichdamm": "вул. Ставкова", "August-Bebel-Straße": "вул. Дубова", "Altenburger Straße": "вул. Північна",
    "Von-Falkenstein-Straße": "вул. Замкова", "Dolsenhainer Straße": "вул. Польова", "Musterstraße": "вул. Зразкова"
}
STELLEN = {
    "0001": "Луговий маркет", "0002": "Продукти Долини", "0003": "Овочева крамниця", "0004": "Північний гастроном", "0005": "Крамниця Зразкового",
    "0006": "Гастроном на Площі", "0007": "Аптека на Ринку", "0008": "Аптека Сонце", "0009": "Аптека Зразківки", "0010": "Пекарня Єдності",
    "0011": "Пекарня на Ринку", "0012": "Пекарня Миру", "0013": "Набережна пекарня", "0014": "Набережна пекарня", "0015": "Набережна пекарня",
    "0016": "Пекарня Золота Скоринка", "0017": "Пекарня Золота Скоринка", "0018": "Кондитерська на Дубовій", "0019": "Пекарня на Пагорбі", "0020": "М’ясна крамниця Зразкового",
    "0021": "М’ясна крамниця Зразківки", "0022": "Склад напоїв", "0023": "Пункт напоїв", "0024": "Напої Долини", "0025": "Фермерська крамниця",
    "0026": "Господарча крамниця Зразкового", "0027": "Привокзальний кіоск", "0028": "Гуртова база Зразківки", "0029": "АЗС Тотал Зразкове"
}
VORNAMEN = {'Anna': 'Анна', 'Gerhard': 'Гергард', 'Helga': 'Гельга', 'Jonas': 'Йонас', 'Lena': 'Лена', 'Martin': 'Мартін', 'Marvin': 'Марвін', 'Mia': 'Мія', 'Paul': 'Пауль', 'Sophie': 'Софі', 'Tom': 'Том'}
FAMILIEN = {"Müller": "Мюллер", "Becker": "Беккер", "Meier": "Маєр", "Schneider": "Шнайдер", "Fischer": "Фішер", "Weber": "Вебер", "Wagner": "Вагнер", "Hoffmann": "Гоффманн", "Schulz": "Шульц", "Koch": "Кох", "Richter": "Ріхтер", "Klein": "Кляйн", "Wolf": "Вольф", "Neumann": "Нойманн", "Schwarz": "Шварц", "Braun": "Браун", "Zimmermann": "Ціммерманн", "Krüger": "Крюгер", "Hofmann": "Гофманн", "Hartmann": "Гартманн"}
ROLLE_HH = {
    "Haushaltsvorstand": "Голова домогосподарства", "Kind unter 18 Jahren": "Дитина до 18 років", "Kind über 18 Jahre": "Дитина старше 18 років",
    "zu betreuende Person": "Особа під опікою", "Haushaltsangehörige Person": "Член домогосподарства", "Ehepartner": "Чоловік",
    "Ehepartnerin": "Дружина", "Partner": "Партнер", "Partnerin": "Партнерка"
}
WOHNUNG = {"Hauptwohnsitz": "Основне місце проживання", "Nebenwohnsitz": "Додаткове місце проживання"}
ARTIKEL = {"Weizenmehl": "Пшеничне борошно", "Reis": "Рис", "Speiseöl": "Олія", "Trinkwasser": "Питна вода", "Toilettenpapier": "Туалетний папір", "Insulin": "Інсулін", "Benzin": "Бензин", "Diesel": "Дизель", "Benzin oder Diesel": "Бензин або дизель"}
NOTIZ = "Вигадані сценарні дані для демонстрації."
NOTIZ_SCHLUESSEL = {"hinweis", "annahmen", "quelle", "quelle_kurz", "lieferhinweis", "gutschein_regel", "lizenz", "hinweise", "trinkwasser",
                    "gueltigkeit_hinweis", "ausgabestellen_hinweis", "begruendung", "titel", "name_statistik", "adresse_hinweis", "beschreibung", "text", "notiz", "bemerkung"}

def gebiete(a):
    """Generic area names: Зразкове, Зразковий район, Зразкова область, otherwise numbered."""
    a["land"]["name"] = "Зразкова область"
    n = 0
    for k in a["kreise_sachsen"]:
        if k["ags"] == "14729": k["name"] = "Зразковий район"
        else:
            n += 1; k["name"] = ("Місто %02d" if k.get("typ") == "kreisfreie_stadt" else "Район %02d") % n
    n = 0
    for g in a["gemeinden_landkreis_leipzig"]:
        if g["ags"] == "14729140": g["name"] = "Зразкове"
        else: n += 1; g["name"] = "Громада %02d" % n
    n = 0
    for l in a["laender"]:
        if l.get("code") == "14": l["name"] = "Зразкова область"
        else: n += 1; l["name"] = "Область %02d" % n
    return a

NAMEN_GEMEINDEN = {}
def wert(k, v):
    if not isinstance(v, str): return v
    if k in ("strasse",) and v in STRASSEN: return STRASSEN[v]
    if k == "familienname": return FAMILIEN.get(v, v)
    if k == "plz" and v == "12345": return "54321"
    if k == "vornamen": return " ".join(VORNAMEN.get(x, x) for x in v.split(" "))
    if k == "rolle_im_haushalt": return ROLLE_HH.get(v, v)
    if k == "wohnungsstatus": return WOHNUNG.get(v, v)
    if k in ("bezeichnung_de",): return ARTIKEL.get(v, v)
    if k in ("ort", "ortsteil"): return {"Musterstadt": "Зразкове", "Musterdorf": "Зразківка"}.get(v, v)
    if k == "name" and v in NAMEN_GEMEINDEN: return NAMEN_GEMEINDEN[v]
    if k == "anzeigename_demo" and v.startswith("Haushalt "): return "Домогосподарство " + FAMILIEN.get(v[9:], v[9:])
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

def schreibe_daten(datei, kommentar, var, obj, huebsch):
    body = json.dumps(obj, ensure_ascii=False, indent=1 if huebsch else None)
    return "/* %s Generated by tools/desktop-uk/bauen.py. */\n%s = %s;\n" % (kommentar, var, body)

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
    obj["titel"] = "FoodAllo – пункти видачі в м. Зразкове"
    obj["lizenz"] = "Вигадані назви та адреси"
    obj["hinweise"] = ["Вигадані назви та адреси.", "Жодного партнерства з компаніями.", "Демонстрація з вигаданими даними, не використовується жодним органом влади."]
    return obj

UMLAUT = re.compile(r"[äöüÄÖÜß„“]")
DEUTSCH = re.compile(r"\b(und|oder|nicht|der|die|das|mit|für|bei|vom|keine?|Haushalt\w*|Karte\w*|Lebensmittel\w*|Gutschein\w*|Ausgabe\w*|Bestand\w*|Anschrift|Abgleich|Störung\w*|Prüfung|Antrag|Stadt|Landkreis|Gemeinde|Freistaat|Sachsen|Leipzig|Frohburg|Muster\w*|Uhr|Stand|Personen?|Woche|Tage|Bitte|Datum|Vorgang\w*|Ware|Trinkwasser|Einwohner\w*)\b")

def strings_pruefen(name, s):
    ohne = re.sub(r"(?s)/\*.*?\*/", "", s); ohne = re.sub(r"(?m)^\s*//.*$", "", ohne); ohne = re.sub(r"<!--.*?-->", "", ohne, flags=re.S)
    for lit in re.findall(r'"((?:[^"\\\n]|\\.)*)"|\'((?:[^\'\\\n]|\\.)*)\'', ohne):
        t = lit[0] or lit[1]
        if UMLAUT.search(t) or DEUTSCH.search(t):
            if re.fullmatch(r"[\w.\-/]*", t): continue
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
    a = walk(a); aus["assets/amtlich.js"] = schreibe_daten("amtlich.js", "Території та чисельність населення (ілюстративні сценарні дані, узагальнені назви).", var, a, h)
    alt_namen = {}
    var0, a0, _ = lade("amtlich.js")
    for x, y in zip(a0["gemeinden_landkreis_leipzig"], a["gemeinden_landkreis_leipzig"]): alt_namen[x["name"]] = y["name"]
    NAMEN_GEMEINDEN.update(alt_namen)
    var, s, h = lade("stammdaten_ausgabestellen.js"); s = walk(stellen(s))
    aus["assets/stammdaten_ausgabestellen.js"] = schreibe_daten("", "Пункти видачі в м. Зразкове (вигадані назви та адреси).", var, s, h)
    for datei, text in (("daten.js", "Сценарні дані (вигадані)."), ("melderegister.js", "Реєстр мешканців м. Зразкове (вигадані навчальні дані)."),
                        ("demo_becker.js", "Демонстраційне домогосподарство Беккер (вигадане), ті самі ідентифікатори, що й у Customer App."), ("ereignislog.js", "Журнал подій (вигадані дані), експорт для file://.")):
        var, d, h = lade(datei); d = walk(d)
        if datei == "melderegister.js": d["titel"] = "Реєстр мешканців м. Зразкове"; d["quelle"] = "Список мешканців (навчальні дані), вигаданий"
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
        if alt: print("FEHLER beta/uk/desktop is not up to date, run tools/desktop-uk/bauen.py:", ", ".join(alt)); sys.exit(1)
        print("== beta/uk/desktop up to date"); return
    if os.path.isdir(DST): shutil.rmtree(DST)
    os.makedirs(os.path.join(DST, "assets"))
    shutil.copytree(os.path.join(SRC, "assets", "logos"), os.path.join(DST, "assets", "logos"))
    shutil.copy(os.path.join(SRC, "assets", "styles.css"), os.path.join(DST, "assets", "styles.css"))
    for k, v in aus.items(): open(os.path.join(DST, k), "w", encoding="utf-8").write(v)
    open(os.path.join(DST, "README.md"), "w", encoding="utf-8").write(README)
    print("== written:", DST, "cache key", CACHE)

README = """# FoodAllo – управління продовольчим забезпеченням (Десктоп-версія, демонстрація українською)
**Демонстрація з вигаданими даними, не використовується жодним органом влади.** Усі особи, домогосподарства, картки, запаси та операції є вигаданими.
Зразкове та Зразківка — вигадані назви населених пунктів, поштовий індекс 54321 — вигаданий.
Ця тека згенерована з beta/desktop/ скриптом tools/desktop-uk/bauen.py. Не змінюйте файли вручну; змінюйте тексти в
tools/desktop-uk/ та перезапускайте генерацію. /de/ під час генерації не змінюється.
- Розміщено за адресою https://demo.foodallo.com/uk/desktop/
- Синхронізація з Retail App через /uk/v1/ (окремий набір даних, відокремлений від /de/v1/).
- Завжди показує поточний тиждень (з понеділка по неділю).
"""

if __name__ == "__main__": main()
