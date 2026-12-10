// Shared rules for the English variant: German leftovers, forbidden words, allowed names. Used by en-text-scan.test.js and en-ansichten.test.js.
"use strict";
const ERLAUBTE_NAMEN = ["Müller", "Meier", "Becker", "Schulze"];
// Common German UI words (whole words, case-insensitive). Words that are identical in English (Status, Person, Demonstration, Insulin, ...) are not listed.
const DEUTSCHE_WOERTER = ("der die das den dem des und oder nicht sie ihr ihre ihren ihrem ihrer ein eine einen einem für mit bei von zum zur auf aus nach über unter wird werden ist sind noch keine kein bitte " +
  "hilfe anmelden abmelden anmeldung anmeldenummer geheimzahl gutschein gutscheine karte karten lebensmittel lebensmittelkarte woche wochen abholung abgeholt abholen haushalt haushalts menge mengen artikel " +
  "geschäft geschäfte apotheke apotheken rezept trinkwasser versorgung versorgungsstörung störung familie musterstadt musterdorf musterstraße meldebehörde ausweis ausweisnummer zurück schließen prüfung prüfen gültig " +
  "montag dienstag mittwoch donnerstag freitag samstag sonntag liter rollen strichcode kartennummer erwachsene kinder säuglinge bis diese dieser dieses wie wo warum ich meine mein nur auch dann wenn sobald später " +
  "schauen nehmen gehen identität bestätigt geprüft behörde übung zusätzlich zusätzliche zusatzkarte verfallen offen bereits bleibt dürfen nachname anschrift hinweis beta-version einlösen einlösung abmeldung " +
  "januar februar märz mai juni juli oktober dezember uhr herr frau personen gemeinsamen datenbestand").split(" ").filter(Boolean);
const RE_DEUTSCH = new RegExp("(?<![\\p{L}\\p{N}_-])(" + DEUTSCHE_WOERTER.join("|") + ")(?![\\p{L}\\p{N}_-])", "giu");
const RE_UMLAUT = /[äöüÄÖÜß]/g;
const VERBOTEN = [/\bfree\b/i, /kostenlos/i, /ready to use/i, /startklar/i, /no profit motive/i, /kein gewinnziel/i, /not a commercial offer/i, /(?<![\p{L}\p{N}_])osm(?![\p{L}\p{N}_])/iu, /BF Leipzig/i, /sslip/i];
function ohneNamen(s) { let t = String(s); for (const n of ERLAUBTE_NAMEN) t = t.split(n).join(" "); return t; }
function deutscheReste(s) {
  const t = ohneNamen(s), out = new Set();
  for (const m of t.matchAll(RE_DEUTSCH)) out.add(m[0].toLowerCase());
  const u = t.match(RE_UMLAUT); if (u) out.add("umlaut:" + [...new Set(u)].join(""));
  return [...out];
}
function verbotene(s) { return VERBOTEN.filter(r => r.test(String(s))).map(String); }
module.exports = { ERLAUBTE_NAMEN, DEUTSCHE_WOERTER, RE_DEUTSCH, VERBOTEN, deutscheReste, verbotene, ohneNamen };
