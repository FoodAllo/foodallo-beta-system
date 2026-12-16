// قواعد مشتركة للنسخة العربية: بقايا ألمانية أو إنجليزية، كلمات ممنوعة، أسماء مسموحة بالحروف اللاتينية.
// Shared rules for the Arabic variant, used by ar-text-scan.test.js and ar-ansichten.test.js.
"use strict";
// Latin-script names that stay as they are (family and given names of the fictional families, product names, technical names)
const ERLAUBTE_NAMEN = ["FoodAllo", "Customer App", "Retail App", "Desktop", "PIN", "JavaScript", "OpenStreetMap", "Code 39", "ODbL",
  "Meier", "Becker", "Mueller", "Müller", "Schulze", "Anna", "Jonas", "Mia", "Paul", "Sophie", "Helga", "Marvin", "Martin", "Tom", "Gerhard", "Lena",
  "Europe/Berlin"];
// Common German UI words (whole words, case-insensitive), as in the English variant
const DEUTSCHE_WOERTER = ("der die das den dem des und oder nicht sie ihr ihre ihren ihrem ihrer ein eine einen einem für mit bei von zum zur auf aus nach über unter wird werden ist sind noch keine kein bitte " +
  "hilfe anmelden abmelden anmeldung anmeldenummer geheimzahl gutschein gutscheine karte karten lebensmittel lebensmittelkarte woche wochen abholung abgeholt abholen haushalt haushalts menge mengen artikel " +
  "geschäft geschäfte apotheke apotheken rezept trinkwasser versorgung versorgungsstörung störung familie musterstadt musterdorf musterstraße meldebehörde ausweis ausweisnummer zurück schließen prüfung prüfen gültig " +
  "montag dienstag mittwoch donnerstag freitag samstag sonntag liter rollen strichcode kartennummer erwachsene kinder säuglinge bis diese dieser dieses wie wo warum ich meine mein nur auch dann wenn sobald später " +
  "schauen nehmen gehen identität bestätigt geprüft behörde übung zusätzlich zusätzliche zusatzkarte verfallen offen bereits bleibt dürfen nachname anschrift hinweis beta-version einlösen einlösung abmeldung " +
  "januar februar märz mai juni juli oktober dezember uhr herr frau personen gemeinsamen datenbestand").split(" ").filter(Boolean);
const RE_DEUTSCH = new RegExp("(?<![\\p{L}\\p{N}_-])(" + DEUTSCHE_WOERTER.join("|") + ")(?![\\p{L}\\p{N}_-])", "giu");
const RE_UMLAUT = /[äöüÄÖÜß]/g;
// Forbidden words: the list of the English variant plus the forbidden Arabic word for a system design (FoodAllo is a system, never a design)
const VERBOTEN = [/\bfree\b/i, /kostenlos/i, /ready to use/i, /startklar/i, /no profit motive/i, /kein gewinnziel/i, /not a commercial offer/i, /(?<![\p{L}\p{N}_])osm(?![\p{L}\p{N}_])/iu, /BF Leipzig/i, /sslip/i,
  /مفهوم/, /مفاهيم/, /كونسبت/, /مجاني/];
// Terms from the brief (16 Dec 2026). Required terms must be used; old variants must not appear any more.
const BEGRIFFE = {
  systemname: "FoodAllo – نظام للتأهب الغذائي في حالات الطوارئ",
  demoHinweis: "عرض تجريبي ببيانات افتراضية، غير مستخدم لدى أي جهة رسمية",
  stadt: "مدينة نموذجية",
  ortsteil: "قرية نموذجية",
  strasse: "شارع نموذجي",
  kreis: "منطقة نموذجية",
  punkt: "نقطة توزيع",
  punkte: "نقاط التوزيع",
  karte: "بطاقة حصص غذائية",
  karteBestimmt: "بطاقة الحصص الغذائية",
  wasserKarte: "بطاقة حصص مياه الشرب",
  wasser: "مياه الشرب",
  behoerde: "مكتب التسجيل المدني",
  verwaltung: "الإدارة البلدية",
  wartend: ["قيد المراجعة", "بانتظار التحقق"]
};
// Old variants and words that must no longer appear (voucher/Gutschein only count as visible text, see ar-text-scan)
const ALTE_VARIANTEN = [/العينة/, /ماء الشرب/, /بطاقة حصص لمياه/, /جهة التسجيل المحلية/, /جهة التسجيل/, /التحقق من الهوية قيد الانتظار/, /يجري التحقق من بياناتك/, /قيد التحقق/,
  /بلدة نموذجية/, /Sampletown/i, /Sampleville/i, /Musterstadt/i, /قسيمة/, /قسائم/];
function alteVarianten(s) { return ALTE_VARIANTEN.filter(r => r.test(String(s))).map(r => String(s).match(r)[0]); }
function ohneNamen(s) { let t = String(s); for (const n of ERLAUBTE_NAMEN.slice().sort((a, b) => b.length - a.length)) t = t.split(n).join(" "); return t; }
function deutscheReste(s) {
  const t = ohneNamen(s), out = new Set();
  for (const m of t.matchAll(RE_DEUTSCH)) out.add(m[0].toLowerCase());
  const u = t.match(RE_UMLAUT); if (u) out.add("umlaut:" + [...new Set(u)].join(""));
  return [...out];
}
// Latin words left over: any run of 3+ Latin letters that is not an allowed name
function lateinReste(s) {
  const t = ohneNamen(s), out = new Set();
  for (const m of t.matchAll(/[A-Za-z]{3,}/g)) out.add(m[0]);
  return [...out];
}
function verbotene(s) { return VERBOTEN.filter(r => r.test(String(s))).map(String); }
function hatArabisch(s) { return /[\u0600-\u06FF]/.test(String(s)); }
module.exports = { BEGRIFFE, ALTE_VARIANTEN, alteVarianten, ERLAUBTE_NAMEN, DEUTSCHE_WOERTER, RE_DEUTSCH, VERBOTEN, deutscheReste, lateinReste, verbotene, ohneNamen, hatArabisch };
