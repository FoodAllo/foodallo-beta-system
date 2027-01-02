#!/usr/bin/env python3
"""Baut beta/hi/desktop/ aus beta/en/desktop/ mit indischen Verwaltungsebenen und Hindi-Texten."""
import json, os, re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DESK = os.path.join(ROOT, "beta", "hi", "desktop")
ASSETS = os.path.join(DESK, "assets")
SHARED = json.load(open(os.path.join(ROOT, "tools", "hi", "shared_map.json"), encoding="utf-8"))

# Desktop-specific UI & authority strings (exact JS string replacements, longest first)
DESK_MAP = [
    # Authorities (zugriff.js) — India's 4 administrative levels
    ("Municipal administration of Sampletown, with the registration office for identity checks", "नगर पालिका नमूना नगर (पंजीकरण एवं पहचान सत्यापन कार्यालय सहित)"),
    ("District administration, Sample District", "जिलाधिकारी कार्यालय, नमूना जिला"),
    ("State directorate, Sample State", "राज्य खाद्य एवं नागरिक आपूर्ति निदेशालय, नमूना राज्य"),
    ("State ministry of the interior, Sample State", "राज्य आपदा प्रबंधन एवं गृह विभाग, नमूना राज्य"),
    ("Federal agency for food and agriculture", "भारतीय खाद्य एवं नागरिक आपूर्ति प्राधिकरण (राष्ट्रीय स्तर)"),
    ("Federal ministry for food and agriculture", "केंद्रीय खाद्य एवं सार्वजनिक वितरण विभाग (राष्ट्रीय स्तर)"),
    ("State directorate", "राज्य निदेशालय"),
    ("State ministry", "राज्य गृह विभाग"),
    ("Federal agency", "राष्ट्रीय प्राधिकरण"),
    ("Federal ministry", "केंद्रीय मंत्रालय"),
    ("Individual cases (synthetic, pseudonymised) and stock of the distribution points in Sampletown. No data of other municipalities.", "नमूना नगर के व्यक्तिगत मामले (काल्पनिक) और वितरण केंद्रों का स्टॉक। अन्य नगर पालिकाओं का डेटा नहीं।"),
    ("Municipal aggregates and the district total only. No persons, no individual vouchers, no individual distribution points.", "केवल नगर पालिका स्तर का समेकित डेटा और जिला कुल योग। कोई व्यक्तिगत डेटा या अलग दुकान नहीं।"),
    ("District and state aggregates only. No persons, no municipal case lists, no individual distribution points.", "केवल जिला और राज्य स्तर का समेकित डेटा। कोई व्यक्तिगत डेटा या नगर पालिका सूची नहीं।"),
    ("Like the state directorate: district and state aggregates, focus on the stock and distribution overview for civil protection. No personal data.", "राज्य निदेशालय के समान: जिला और राज्य स्तर का समेकित डेटा, नागरिक सुरक्षा हेतु स्टॉक और वितरण समीक्षा।"),
    ("State aggregates of the food items, optionally one district indicator. No persons, no distribution points.", "खाद्य वस्तुओं का राज्य स्तरीय समेकित डेटा, वैकल्पिक जिला संकेतक सहित। कोई व्यक्तिगत डेटा नहीं।"),
    ("State aggregates only. Stock remains at state level. No persons.", "केवल राज्य स्तरीय समेकित डेटा। स्टॉक राज्य स्तर पर प्रदर्शित होता है। कोई व्यक्तिगत डेटा नहीं।"),

    # Areas (amtlich.js)
    ("Urban district ", "शहरी जिला "),
    ("Municipality ", "नगर पालिका "),
    ("District ", "जिला "),
    ("State ", "राज्य "),

    # Navigation & tabs & headings (app.js)
    ("Overview", "सारांश"),
    ("Registrations", "पंजीकरण"),
    ("Ration cards", "राशन कार्ड"),
    ("Distribution points", "वितरण केंद्र"),
    ("Stock", "स्टॉक"),
    ("Supply disruptions", "आपूर्ति व्यवधान"),
    ("Disruptions", "व्यवधान"),
    ("Card levels", "कार्ड स्तर"),
    ("Event log", "इवेंट लॉग"),
    ("Reports from retailers on upcoming supply disruptions", "आगामी आपूर्ति व्यवधानों पर व्यापारियों की सूचनाएँ"),
    ("Loading reports …", "सूचनाएँ लोड हो रही हैं …"),
    ("Reports from retailers on the demo server", "डेमो सर्वर पर व्यापारियों की सूचनाएँ"),
    ("Fictional sample reports (no reports from retailers on the demo server)", "काल्पनिक नमूना सूचनाएँ (डेमो सर्वर पर अभी कोई व्यापारी सूचना नहीं)"),
    ("All regions", "सभी क्षेत्र"),
    ("Summary by product group and region", "वस्तु समूह और क्षेत्र के अनुसार सारांश"),
    ("Product group", "वस्तु समूह"),
    ("Region", "क्षेत्र"),
    ("Reporting branches", "सूचना देने वाली शाखाएँ"),
    ("Reports", "सूचनाएँ"),
    ("Classification", "वर्गीकरण"),
    ("Food/Non-food", "खाद्य / गैर-खाद्य"),
    ("No reports.", "कोई सूचना नहीं।"),
    ("widespread", "व्यापक"),
    ("local", "स्थानीय"),
    ("Individual reports", "व्यक्तिगत सूचनाएँ"),
    ("Time", "समय"),
    ("Branch", "शाखा"),
    ("Type", "प्रकार"),
    ("Description", "विवरण"),
    ("Expected from", "कब से संभावित"),
    ("Food", "खाद्य सामग्री"),
    ("Non-food", "गैर-खाद्य सामग्री"),
    (" · generation ", " · पीढ़ी "),
    (" report", " सूचना"),
    (" reports", " सूचनाएँ"),
    ("no region", "कोई क्षेत्र नहीं"),
    ("Refresh", "ताज़ा करें"),
    ("Scenario", "परिदृश्य"),
    ("ongoing", "जारी"),
    ("ended", "समाप्त"),
    ("Drinking water supply", "पेयजल आपूर्ति"),
    ("Drinking water: additional voucher or drinking water ration card, 14 litres per person", "पेयजल: अतिरिक्त पेयजल राशन कार्ड, प्रति व्यक्ति 14 लीटर"),
    ("Case numbers below ", "इससे कम संख्या वाले मामले प्रदर्शित नहीं होते: "),
    (" are not shown.", "।"),

    # Statuses & channels & workplace
    ("application pending", "आवेदन लंबित"),
    ("confirmed", "सत्यापित"),
    ("rejected", "अस्वीकृत"),
    ("open", "लंबित"),
    ("FoodAllo app", "FoodAllo ऐप"),
    ("Food ration card (paper)", "खाद्य राशन कार्ड (कागज़ी)"),
    ("Visit to the counter", "काउंटर पर उपस्थिति"),
    ("Petrol station", "ईंधन स्टेशन"),
    ("Drinks shop", "पेय भंडार"),
    ("Chemist", "दैनिक उपयोग भंडार"),
    ("Counter / identity check", "काउंटर / पहचान सत्यापन"),
    ("Case management", "मामला प्रबंधन"),
    ("Situation room / coordination", "नियंत्रण कक्ष / समन्वय"),
    ("Management / oversight", "प्रबंधन / पर्यवेक्षण"),
    ("Administration", "प्रशासन"),
    ("Sign in", "लॉग इन करें"),
    ("Sign out", "लॉग आउट"),
    ("Print food ration card", "खाद्य राशन कार्ड प्रिंट करें"),
    ("Print card", "कार्ड प्रिंट करें"),
    ("Confirm identity", "पहचान सत्यापित करें"),
    ("Reject", "अस्वीकार करें"),
    ("Confirm", "सत्यापित करें"),
    ("Reset demo data", "डेमो डेटा रीसेट करें"),
    ("Shared synchronisation: connected", "साझा सिंक्रनाइज़ेशन: जुड़ा हुआ"),
    ("Shared synchronisation: offline", "साझा सिंक्रनाइज़ेशन: ऑफ़लाइन"),
    ("Connected", "जुड़ा हुआ"),
    ("Offline", "ऑफ़लाइन"),
    ("Population", "जनसंख्या"),
    ("Households", "परिवार"),
    ("Persons", "व्यक्ति"),
    ("People", "व्यक्ति"),
    ("Area", "क्षेत्र"),
    ("Total", "कुल योग"),
    ("Remaining stock", "शेष स्टॉक"),
    ("Initial stock", "प्रारंभिक स्टॉक"),
    ("Distributed", "वितरित"),
    ("Incoming", "प्राप्त"),
    ("Corrections", "सुधार"),
    ("Status", "स्थिति"),
    ("Valid", "मान्य"),
    ("Expired", "समाप्त"),
    ("Active", "सक्रिय"),
    ("Municipality", "नगर पालिका"),
    ("District", "जिला"),
    ("State", "राज्य"),
    ("National", "राष्ट्रीय स्तर"),
    ("Federal", "राष्ट्रीय स्तर"),
    ("Level", "स्तर"),
    ("Card level 1", "कार्ड स्तर 1"),
    ("Card level 2", "कार्ड स्तर 2"),
    ("Stage 1", "स्तर 1"),
    ("Stage 2", "स्तर 2"),
    ("Food and hygiene", "खाद्यान्न एवं स्वच्छता"),
    ("Fuel and heating", "ईंधन"),
    ("Week ", "सप्ताह "),
    ("Monday", "सोमवार"),
    ("Sunday", "रविवार"),
]

# Combine DESK_MAP + SHARED, sort by descending key length
ALL_PAIRS = sorted(list(dict(DESK_MAP + SHARED).items()), key=lambda x: -len(x[0]))
LIT = re.compile(r'"((?:[^"\\\n]|\\.)*)"|' + r"'((?:[^'\\\n]|\\.)*)'", re.S)

def replace_in_literals(src, pairs):
    exact = dict(pairs)
    def f(m):
        for gi, q in ((1, '"'), (2, "'")):
            s = m.group(gi)
            if s is not None:
                if s in exact:
                    return q + exact[s] + q
                # Also replace embedded well-known phrases inside longer UI strings
                ns = s
                for a, n in pairs:
                    if len(a) >= 6 and a in ns and not ns.startswith(("http", "FA-", "ROLE_", "assets/", "../")):
                        ns = ns.replace(a, n)
                return q + ns + q
        return m.group(0)
    return LIT.sub(f, src)

def fix_infra(s):
    s = s.replace("foodallo.en.", "foodallo.hi.")
    s = s.replace("foodallo-en-", "foodallo-hi-")
    s = s.replace("/en/v1", "/hi/v1")
    s = s.replace('"en-GB"', '"hi-IN"').replace("'en-GB'", "'hi-IN'")
    s = s.replace("EX1 1AA", "123456")
    s = s.replace('"12345"', '"123456"')
    # Also allow Hindi region names in vsImRaum
    s = s.replace(
        '/^sampletown$/i.test(g.kommune)',
        '/^(sampletown|नमूना नगर)$/i.test(g.kommune)'
    )
    s = s.replace(
        '/landkreis leipzig|musterkreis|sample district/i.test(g.kreis)',
        '/landkreis leipzig|musterkreis|sample district|नमूना जिला/i.test(g.kreis)'
    )
    s = s.replace(
        '/^sample state$/i.test(g.land)',
        '/^(sample state|नमूना राज्य)$/i.test(g.land)'
    )
    return s

for fn in os.listdir(ASSETS):
    p = os.path.join(ASSETS, fn)
    if not os.path.isfile(p): continue
    if fn == "versorgungsstoerungen.js": continue  # already written in pure Hindi
    if fn.endswith(".js"):
        txt = open(p, encoding="utf-8").read()
        txt = fix_infra(replace_in_literals(txt, ALL_PAIRS))
        open(p, "w", encoding="utf-8").write(txt)
    elif fn == "styles.css":
        txt = open(p, encoding="utf-8").read()
        if "Noto Sans Devanagari" not in txt:
            txt = txt.replace("system-ui", '"Noto Sans Devanagari","Kohinoor Devanagari","Nirmala UI","Mangal",system-ui', 1)
            open(p, "w", encoding="utf-8").write(txt)

open(os.path.join(DESK, "README.md"), "w", encoding="utf-8").write(
    "# FoodAllo Desktop (हिन्दी प्रदर्शन — भारत)\n\nकाल्पनिक डेटा के साथ प्रदर्शन (नमूना नगर, नमूना जिला, नमूना राज्य, पिन कोड 123456), किसी भी प्राधिकरण द्वारा उपयोग में नहीं। सिंक्रनाइज़ेशन: /hi/v1/।\n"
)
print("BUILT beta/hi/desktop")
