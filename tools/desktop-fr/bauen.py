#!/usr/bin/env python3
"""Builds the French Desktop (beta/fr/desktop/) from the German Desktop (beta/desktop/).

/de/ stays untouched: this script only reads beta/desktop/ and writes beta/fr/desktop/.
Texts: tools/desktop-fr/texte_app.py and texte_rest.py (each German snippet must still exist in the source,
otherwise the build stops, so a change in /de/ is never silently left untranslated).
Data: copies of the fictional scenario data with French display values (Ville-Exemple, generic authorities,
fictional distribution points). Internal IDs, codes and the event structure stay identical to /de/.
Call: python3 tools/desktop-fr/bauen.py   (from the repository root)   [--pruefen: only check, write nothing]
"""
import json, os, re, shutil, sys
sys.path.insert(0, os.path.dirname(__file__))
from texte_app import APP
from texte_rest import KARTEN, ABGLEICH, ZUGRIFF, INDEX

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "beta", "desktop"); DST = os.path.join(ROOT, "beta", "fr", "desktop")
PRUEFEN = "--pruefen" in sys.argv
AKTUELL = "--aktuell" in sys.argv  # compare the generated files with beta/fr/desktop/ (test: French build up to date)
FEHLER = []
CACHE = "20261223-ebenen"  # cache key of the French Desktop, raise on every change

def ersetze(name, src, paare):
    for alt, neu in paare:
        if alt not in src: FEHLER.append("%s: snippet not found: %r" % (name, alt[:120])); continue
        src = src.replace(alt, neu)
    return src

ALLGEMEIN = [("Musterstadt", "Ville-Exemple"), ("Musterdorf", "Village-Exemple"), ("Landkreis Leipzig", "Département-Exemple"), ("Freistaat Sachsen", "Région-Exemple")]

# ---------- data ----------
STRASSEN = {"Bahnhofstraße": "Rue de la Gare", "Wiesenmühlenweg": "Chemin du Moulin", "An der Wyhraaue": "Quai de la Rivière", "Am Bahnhof": "Place de la Gare",
            "Markt": "Place du Marché", "Straße der Freundschaft": "Rue de l’Amitié", "Kohrener Markt": "Place du Village-Exemple", "Straße der Einheit": "Rue de l’Union",
            "Straße des Friedens": "Rue de la Paix", "Am Teichdamm": "Chemin de l’Étang", "August-Bebel-Straße": "Avenue des Chênes", "Altenburger Straße": "Route du Nord",
            "Von-Falkenstein-Straße": "Rue du Château", "Dolsenhainer Straße": "Chemin des Champs", "Musterstraße": "Rue de l’Exemple"}
STELLEN = {  # fictional French names, same IDs as /de/
 "0001": "Marché des Prés", "0002": "Alimentation de la Vallée", "0003": "Primeur du Coin", "0004": "Épicerie du Nord", "0005": "Épicerie de Ville-Exemple",
 "0006": "Épicerie de la Place", "0007": "Pharmacie du Marché", "0008": "Pharmacie du Soleil", "0009": "Pharmacie du Village-Exemple", "0010": "Boulangerie de l’Union",
 "0011": "Boulangerie du Marché", "0012": "Boulangerie de la Paix", "0013": "Boulangerie de la Rivière", "0014": "Boulangerie de la Rivière", "0015": "Boulangerie de la Rivière",
 "0016": "Boulangerie Croûte Dorée", "0017": "Boulangerie Croûte Dorée", "0018": "Pâtisserie des Chênes", "0019": "Boulangerie de la Colline", "0020": "Boucherie de Ville-Exemple",
 "0021": "Boucherie du Village", "0022": "Grange aux Boissons", "0023": "Dépôt de Boissons", "0024": "Boissons de la Vallée", "0025": "Ferme des Prés",
 "0026": "Droguerie de Ville-Exemple", "0027": "Kiosque de la Gare", "0028": "Grossiste du Village-Exemple", "0029": "Station-service Total Ville-Exemple"}
FAMILIEN = {"Müller": "Mueller"}
ROLLE_HH = {"Haushaltsvorstand": "Chef de foyer", "Kind unter 18 Jahren": "Enfant de moins de 18 ans", "Kind über 18 Jahre": "Enfant de plus de 18 ans",
            "zu betreuende Person": "Personne à charge", "Haushaltsangehörige Person": "Membre du foyer", "Ehepartner": "Époux",
            "Ehepartnerin": "Épouse", "Partner": "Partenaire", "Partnerin": "Partenaire"}
WOHNUNG = {"Hauptwohnsitz": "Résidence principale", "Nebenwohnsitz": "Résidence secondaire"}
ARTIKEL = {"Weizenmehl": "Farine de blé", "Reis": "Riz", "Speiseöl": "Huile alimentaire", "Trinkwasser": "Eau potable", "Toilettenpapier": "Papier toilette", "Insulin": "Insuline", "Benzin": "Essence", "Diesel": "Diesel", "Benzin oder Diesel": "Essence ou diesel"}
NOTIZ = "Données de scénario fictives pour la démonstration."
NOTIZ_SCHLUESSEL = {"hinweis", "annahmen", "quelle", "quelle_kurz", "lieferhinweis", "gutschein_regel", "lizenz", "hinweise", "trinkwasser",
                    "gueltigkeit_hinweis", "ausgabestellen_hinweis", "begruendung", "titel", "name_statistik", "adresse_hinweis", "beschreibung", "text", "notiz", "bemerkung"}

def gebiete(a):
    """Generic area names: Ville-Exemple, Département-Exemple, Région-Exemple, otherwise numbered."""
    a["land"]["name"] = "Région-Exemple"
    n = 0
    for k in a["kreise_sachsen"]:
        if k["ags"] == "14729": k["name"] = "Département-Exemple"
        else:
            n += 1; k["name"] = ("Ville %02d" if k.get("typ") == "kreisfreie_stadt" else "Département %02d") % n
    n = 0
    for g in a["gemeinden_landkreis_leipzig"]:
        if g["ags"] == "14729140": g["name"] = "Ville-Exemple"
        else: n += 1; g["name"] = "Commune %02d" % n
    n = 0
    for l in a["laender"]:
        if l.get("code") == "14": l["name"] = "Région-Exemple"
        else: n += 1; l["name"] = "Région %02d" % n
    return a

NAMEN_GEMEINDEN = {}
def wert(k, v):
    if not isinstance(v, str): return v
    if k in ("strasse",) and v in STRASSEN: return STRASSEN[v]
    if k == "familienname": return FAMILIEN.get(v, v)
    if k == "rolle_im_haushalt": return ROLLE_HH.get(v, v)
    if k == "wohnungsstatus": return WOHNUNG.get(v, v)
    if k in ("bezeichnung_de",): return ARTIKEL.get(v, v)
    if k in ("ort", "ortsteil"): return {"Musterstadt": "Ville-Exemple", "Musterdorf": "Village-Exemple"}.get(v, v)
    if k == "name" and v in NAMEN_GEMEINDEN: return NAMEN_GEMEINDEN[v]
    if k == "anzeigename_demo" and v.startswith("Haushalt "): return "Foyer " + v[9:]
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
    return "/* %s Generated by tools/desktop-fr/bauen.py. */\n%s = %s;\n" % (kommentar, var, body)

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
    obj["titel"] = "FoodAllo – points de distribution de Ville-Exemple"
    obj["lizenz"] = "Noms et adresses fictifs"
    obj["hinweise"] = ["Noms et adresses fictifs.", "Aucun partenariat avec une entreprise.", "Démonstration avec des données fictives, utilisée par aucune autorité."]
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
    a = walk(a); aus["assets/amtlich.js"] = schreibe_daten("amtlich.js", "Territoires et chiffres de population (valeurs de scénario illustratives, noms génériques).", var, a, h)
    alt_namen = {}
    var0, a0, _ = lade("amtlich.js")
    for x, y in zip(a0["gemeinden_landkreis_leipzig"], a["gemeinden_landkreis_leipzig"]): alt_namen[x["name"]] = y["name"]
    NAMEN_GEMEINDEN.update(alt_namen)
    var, s, h = lade("stammdaten_ausgabestellen.js"); s = walk(stellen(s))
    aus["assets/stammdaten_ausgabestellen.js"] = schreibe_daten("", "Points de distribution de Ville-Exemple (noms et adresses fictifs).", var, s, h)
    for datei, text in (("daten.js", "Données de scénario (fictives)."), ("melderegister.js", "Registre de la population de Ville-Exemple (données d’exercice fictives)."),
                        ("demo_becker.js", "Foyer de démonstration Becker (fictif), mêmes identifiants que la Customer App."), ("ereignislog.js", "Journal des événements (données fictives), export pour file://.")):
        var, d, h = lade(datei); d = walk(d)
        if datei == "melderegister.js": d["titel"] = "Registre de la population de Ville-Exemple"; d["quelle"] = "Liste des résidents (données d’exercice), fictive"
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
        if alt: print("FEHLER beta/fr/desktop is not up to date, run tools/desktop-fr/bauen.py:", ", ".join(alt)); sys.exit(1)
        print("== beta/fr/desktop up to date"); return
    if os.path.isdir(DST): shutil.rmtree(DST)
    os.makedirs(os.path.join(DST, "assets"))
    shutil.copytree(os.path.join(SRC, "assets", "logos"), os.path.join(DST, "assets", "logos"))
    shutil.copy(os.path.join(SRC, "assets", "styles.css"), os.path.join(DST, "assets", "styles.css"))
    for k, v in aus.items(): open(os.path.join(DST, k), "w", encoding="utf-8").write(v)
    open(os.path.join(DST, "README.md"), "w", encoding="utf-8").write(README)
    print("== written:", DST, "cache key", CACHE)

README = """# FoodAllo – gestion de l’approvisionnement alimentaire (version Desktop, démonstration en français)
**Démonstration avec des données fictives, utilisée par aucune autorité.** Toutes les personnes, foyers, cartes, stocks et opérations sont inventés.
Ville-Exemple et Village-Exemple sont des noms de lieux fictifs, le code postal 12345 est fictif.
Ce dossier est généré à partir de beta/desktop/ par tools/desktop-fr/bauen.py. Ne pas le modifier à la main ; modifier les textes dans
tools/desktop-fr/ puis relancer la génération. /de/ n’est pas modifié par la génération.
- Servi sous https://demo.foodallo.com/fr/desktop/
- Synchronisation avec la Retail App via /fr/v1/ (jeu de données propre, séparé de /de/v1/).
- Affiche toujours la semaine en cours (du lundi au dimanche).
"""

if __name__ == "__main__": main()
