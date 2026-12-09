/* FoodAllo Customer App, English variant. Same logic as the file of the same name in beta/customer-app/; user-facing text in British English. */
(function (root) {
  "use strict";

  var TAG_MS = 86400000;
  var ID_RE = /^(FA-(?:PER|V)-)(\d{8})(\b.*)?$/;
  var ZEIT_RE = /^(\d{4})-(\d{2})-(\d{2})(.*)$/;
  var ZEITFELDER = { zeit_ereignis: 1, beginn: 1, ende: 1, gueltig_von: 1, gueltig_bis: 1 };
  var TYPEN = /^(VOUCHER_|REDEMPTION_|SUPPLY_DISRUPTION_)/;

  function ymdZuTag(ymd) {
    return Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)) / TAG_MS;
  }
  function tagZuYmd(tag) {
    var d = new Date(tag * TAG_MS);
    return d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, "0") + String(d.getUTCDate()).padStart(2, "0");
  }

  function bezugsMontag(ereignisse) {
    var max = "";
    (ereignisse || []).forEach(function (e) {
      var g = e && e.typ === "VOUCHER_ISSUED" && e.payload && e.payload.gutschein;
      var m = g && ID_RE.exec(String(g.periode_id || ""));
      if (m && m[2] > max) max = m[2];
    });
    return max || null;
  }

  function abbildung(ereignisse, zielMontag) {
    var bezug = bezugsMontag(ereignisse);
    if (!bezug || !zielMontag || !/^\d{8}$/.test(String(zielMontag))) return null;
    var tage = ymdZuTag(String(zielMontag)) - ymdZuTag(bezug);
    if (!tage) return null;
    return { bezug: bezug, ziel: String(zielMontag), tage: tage };
  }

  function idAbbilden(id, ab) {
    if (!ab || typeof id !== "string") return id;
    var m = ID_RE.exec(id);
    if (!m) return id;
    if (m[2] > tagZuYmd(ymdZuTag(ab.bezug) + 6)) return id;
    return m[1] + tagZuYmd(ymdZuTag(m[2]) + ab.tage) + (m[3] || "");
  }

  function zeitAbbilden(s, ab) {
    if (!ab || typeof s !== "string") return s;
    var m = ZEIT_RE.exec(s);
    if (!m) return s;
    var ymd = m[1] + m[2] + m[3];
    if (ymd > tagZuYmd(ymdZuTag(ab.bezug) + 6)) return s;
    var neu = tagZuYmd(ymdZuTag(ymd) + ab.tage);
    return neu.slice(0, 4) + "-" + neu.slice(4, 6) + "-" + neu.slice(6, 8) + m[4];
  }

  function tief(wert, ab, schluessel) {
    if (Array.isArray(wert)) return wert.map(function (x) { return tief(x, ab, null); });
    if (wert && typeof wert === "object") {
      var out = {};
      Object.keys(wert).forEach(function (k) { out[k] = tief(wert[k], ab, k); });
      return out;
    }
    if (typeof wert !== "string") return wert;
    if (schluessel && ZEITFELDER[schluessel]) return zeitAbbilden(wert, ab);
    if (schluessel === "periode_id" || schluessel === "gutschein_id") return idAbbilden(wert, ab);
    return wert;
  }

  function gutscheinAbbilden(g, ab) {
    return ab ? tief(g, ab, null) : g;
  }

  function ereignisseAbbilden(ereignisse, ab) {
    if (!ab) return ereignisse || [];
    return (ereignisse || []).map(function (e) {
      if (!e || !TYPEN.test(String(e.typ || ""))) return e;
      return tief(e, ab, null);
    });
  }

  var api = {
    bezugsMontag: bezugsMontag,
    abbildung: abbildung,
    idAbbilden: idAbbilden,
    zeitAbbilden: zeitAbbilden,
    gutscheinAbbilden: gutscheinAbbilden,
    ereignisseAbbilden: ereignisseAbbilden
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.FAWoche = api;
})(typeof window !== "undefined" ? window : globalThis);
