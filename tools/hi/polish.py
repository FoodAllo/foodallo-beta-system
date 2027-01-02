
import pathlib, re

root = pathlib.Path("/workspace/fa-hindi/beta/hi")

def patch(rel, pairs):
    p = root / rel
    t = p.read_text(encoding="utf-8")
    for a, b in pairs:
        t = t.replace(a, b)
    p.write_text(t, encoding="utf-8")

# 1. kartenstufe.js — pure Hindi for Stage 1 & Stage 2 texts
patch("kartenstufe.js", [
    ("Food ration card – entitlement certificate", "खाद्य राशन कार्ड — पात्रता प्रमाणपत्र"),
    ("Food ration card - entitlement certificate", "खाद्य राशन कार्ड — पात्रता प्रमाणपत्र"),
    ("Food ration card – collection card", "खाद्य राशन कार्ड — संग्रह कार्ड"),
    ("Food ration card – ration card", "खाद्य राशन कार्ड"),
    ("entitlement certificate", "पात्रता प्रमाणपत्र"),
    ("Card stage 1:", "कार्ड स्तर 1:"),
    ("Card stage 2:", "कार्ड स्तर 2:"),
    ("Stage 1:", "स्तर 1:"),
    ("Stage 2:", "स्तर 2:"),
    ("You may buy and pay for the rationed product groups on this card up to the maximum quantity. All goods that are not rationed can be bought without restriction.", "आप इस कार्ड पर निर्धारित अधिकतम मात्रा तक राशन की वस्तुएँ खरीद सकते हैं। अन्य सभी गैर-राशन वस्तुएँ बिना किसी प्रतिबंध के खरीदी जा सकती हैं।"),
    ("The rationed product groups are only checked against the maximum quantity and are charged and paid for as a normal purchase. Goods that are not rationed are sold as normal.", "राशन की वस्तुएँ केवल अधिकतम मात्रा के विरुद्ध जांची जाती हैं और सामान्य खरीदारी की तरह भुगतान की जाती हैं। अन्य वस्तुएँ सामान्य रूप से बेची जाती हैं।"),
    ("The rationed product groups may be bought and paid for up to the maximum quantity. Goods that are not rationed remain purchasable without restriction.", "राशन की वस्तुएँ निर्धारित अधिकतम मात्रा तक खरीदी जा सकती हैं। गैर-राशन वस्तुएँ बिना किसी प्रतिबंध के उपलब्ध रहती हैं।"),
    ("Supplementary cards:", "अतिरिक्त कार्ड:"),
    ("Supplementary fuel card", "अतिरिक्त ईंधन कार्ड"),
    ("Drinking water ration card:", "पेयजल राशन कार्ड:"),
    ("ration card", "राशन कार्ड"),
    ("Check entitlement certificate", "पात्रता प्रमाणपत्र जांचें"),
    ("Check food ration card", "खाद्य राशन कार्ड जांचें"),
    ("Record Food ration card", "खाद्य राशन कार्ड दर्ज करें"),
    ("Record ", "दर्ज करें: "),
    ("(paper)", "(कागज़ी)"),
    ("Maximum quantity", "अधिकतम मात्रा"),
])

# 2. Customer App remaining English strings
for fn in ["customer-app/js/demokarte.js", "customer-app/js/ui.js", "customer-app/js/app.js", "customer-app/js/voucher.js"]:
    patch(fn, [
        ("Food ration card – entitlement certificate", "खाद्य राशन कार्ड — पात्रता प्रमाणपत्र"),
        ("entitlement certificate", "पात्रता प्रमाणपत्र"),
        ("Stage 1:", "स्तर 1:"),
        ("Stage 2:", "स्तर 2:"),
        ("You may buy and pay for the rationed product groups on this card up to the maximum quantity. All goods that are not rationed can be bought without restriction.", "आप इस कार्ड पर निर्धारित अधिकतम मात्रा तक राशन की वस्तुएँ खरीद सकते हैं। अन्य सभी गैर-राशन वस्तुएँ बिना किसी प्रतिबंध के खरीदी जा सकती हैं।"),
        ("Maximum quantity", "अधिकतम मात्रा"),
        (" per person", " प्रति व्यक्ति"),
        (" litres", " लीटर"),
        (" litre", " लीटर"),
        (" rolls", " रोल"),
        (" roll", " रोल"),
        ("How to use the card: show the card in the shop. The shop scans the barcode or types in the card number.", "कार्ड का उपयोग: दुकान में कार्ड दिखाएँ। दुकानदार बारकोड स्कैन करेगा या कार्ड संख्या दर्ज करेगा।"),
        (">Item<", ">वस्तु<"),
    ])

# 3. Retail App remaining English strings
for fn in ["retail-app/index.html", "retail-app/js/app.js", "retail-app/js/kraftstoff.js"]:
    patch(fn, [
        ("FoodAllo Distribution", "FoodAllo वितरण"),
        ("Check entitlement certificate", "पात्रता प्रमाणपत्र जांचें"),
        ("Food ration card – entitlement certificate", "खाद्य राशन कार्ड — पात्रता प्रमाणपत्र"),
        ("entitlement certificate", "पात्रता प्रमाणपत्र"),
        ("Card stage 1:", "कार्ड स्तर 1:"),
        ("Card stage 2:", "कार्ड स्तर 2:"),
        ("The rationed product groups are only checked against the maximum quantity and are charged and paid for as a normal purchase. Goods that are not rationed are sold as normal.", "राशन की वस्तुएँ केवल अधिकतम मात्रा के विरुद्ध जांची जाती हैं और सामान्य खरीदारी की तरह भुगतान की जाती हैं। अन्य वस्तुएँ सामान्य रूप से बेची जाती हैं।"),
        ("Drinking water ration card:", "पेयजल राशन कार्ड:"),
        ("Record ", "दर्ज करें: "),
        ("(paper)", "(कागज़ी)"),
    ])

# 4. Desktop remaining English strings
patch("desktop/assets/app.js", [
    ("Workplace: ", "कार्यस्थल: "),
    ("Residents' registration casework", "नागरिक पंजीकरण एवं सत्यापन कार्य"),
    ("Residents’ registration casework", "नागरिक पंजीकरण एवं सत्यापन कार्य"),
    ("Registration office", "पंजीकरण कार्यालय"),
    ("As of ", "स्थिति: "),
    ("Sync: connected · last ", "सिंक: जुड़ा हुआ · अंतिम "),
    ("Sync: connected", "सिंक: जुड़ा हुआ"),
    ("Sync: offline", "सिंक: ऑफ़लाइन"),
    ("Sync: ", "सिंक: "),
    ("Identity check worklist", "पहचान सत्यापन सूची"),
    ("Counter registration", "काउंटर पंजीकरण"),
    ("Food ration cards", "खाद्य राशन कार्ड"),
    ("जनसंख्या register", "जनसंख्या रजिस्टर"),
    ("Population register", "जनसंख्या रजिस्टर"),
    ("डेमो डेटा रीसेट करें on server", "सर्वर पर डेमो डेटा रीसेट करें"),
    ("Reset demo data on server", "सर्वर पर डेमो डेटा रीसेट करें"),
    ("area of responsibility ", "कार्यक्षेत्र: "),
    ("वर्गीकरण: 'व्यापक' if at least 3 different branches in the same municipality सूचना the same product group; otherwise 'local'. Different branches are counted; several सूचनाएँ from the same branch count once. The product groups are determined from the सूचना texts using fixed keyword lists.", "वर्गीकरण: यदि एक ही नगर पालिका की कम से कम 3 अलग-अलग शाखाएँ एक ही वस्तु समूह की सूचना दें, तो इसे 'व्यापक' माना जाता है; अन्यथा 'स्थानीय'। वस्तु समूह निश्चित कीवर्ड सूची से स्वतः पहचाने जाते हैं।"),
    ("Classification: 'widespread' if at least 3 different branches in the same municipality report the same product group; otherwise 'local'. Different branches are counted; several reports from the same branch count once. The product groups are determined from the report texts using fixed keyword lists.", "वर्गीकरण: यदि एक ही नगर पालिका की कम से कम 3 अलग-अलग शाखाएँ एक ही वस्तु समूह की सूचना दें, तो इसे 'व्यापक' माना जाता है; अन्यथा 'स्थानीय'। वस्तु समूह निश्चित कीवर्ड सूची से स्वतः पहचाने जाते हैं।"),
    ("Reported on", "सूचना समय"),
    ("Show original text", "मूल पाठ दिखाएँ"),
    ("Hide original text", "मूल पाठ छिपाएँ"),
    ("Established supply disruptions (scenario)", "घोषित आपूर्ति व्यवधान (परिदृश्य)"),
    (">Report<", ">सूचना<"),
    (">Start<", ">प्रारंभ<"),
    (">End<", ">समाप्ति<"),
    ("जनसंख्या in the area", "क्षेत्र की जनसंख्या"),
    ("Population in the area", "क्षेत्र की जनसंख्या"),
    ("Participating households", "शामिल परिवार"),
    ("Special allocation", "विशेष आवंटन"),
    (">scenario<", ">परिदृश्य<"),
    (">Food<", ">खाद्य सामग्री<"),
    (">Non-food<", ">गैर-खाद्य सामग्री<"),
    ("Card stage 1:", "कार्ड स्तर 1:"),
    ("Card stage 2:", "कार्ड स्तर 2:"),
    ("Supplementary cards:", "अतिरिक्त कार्ड:"),
    ("Supplementary fuel card", "अतिरिक्त ईंधन कार्ड"),
    ("entitlement certificate", "पात्रता प्रमाणपत्र"),
    ("ration card", "राशन कार्ड"),
    ("The rationed product groups may be bought and paid for up to the maximum quantity. Goods that are not rationed remain purchasable without restriction.", "राशन की वस्तुएँ निर्धारित अधिकतम मात्रा तक खरीदी जा सकती हैं। गैर-राशन वस्तुएँ बिना किसी प्रतिबंध के उपलब्ध रहती हैं।"),
])
print("PATCHED ALL HI UI REMAINDERS")
