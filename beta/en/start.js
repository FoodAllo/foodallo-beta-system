/* Startseite (Wurzel und Sprachbereiche /de/, /en/ …): zeigt den Stand des gemeinsamen Abgleichs (nur Lesen).
   Im Sprachbereich /<code>/ wird /<code>/v1/status gelesen, auf der Wurzel /v1/status.
   Der Stand (version.txt) liegt immer auf der Wurzel.
   Texte: Standard Deutsch; eine Seite in anderer Sprache gibt sie am Element #status an
   (data-ok mit {n} für die Anzahl, data-fehler). */
(function () {
  var el = document.getElementById("status");
  var m = /^\/([a-z]{2})\//.exec(location.pathname);
  var sprache = m ? m[1] : "";
  if (el) {
    var tOk = el.getAttribute("data-ok") || "Gemeinsamer Abgleich: erreichbar, {n} Ereignisse im Log (fiktive Daten).";
    var tFehler = el.getAttribute("data-fehler") || "Gemeinsamer Abgleich: derzeit nicht erreichbar. Die Apps arbeiten dann wie bisher im selben Browser.";
    fetch("/" + (sprache ? sprache + "/" : "") + "v1/status", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (s) {
      el.textContent = tOk.replace("{n}", s.anzahl);
    }).catch(function () { el.textContent = tFehler; });
  }
  var stand = document.getElementById("stand");
  if (stand) {
    fetch("/version.txt", { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var k = /^commit (\S+)/m.exec(t || ""); if (k) stand.textContent = "Commit " + k[1].slice(0, 7);
    }).catch(function () {});
  }
})();
