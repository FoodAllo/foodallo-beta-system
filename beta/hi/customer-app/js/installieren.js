/* FoodAllo demo: "ऐप इंस्टॉल करें" control. Android Chrome: install prompt (beforeinstallprompt); iPhone Safari: instructions;
   Android APK download (demo server only). Hidden when the app already runs installed. Same file in all apps and languages;
   the text follows <html lang>. No inline script, no network access. */
(function () {
  "use strict";
  var TEXT = {
    de: { btn: "App installieren", help: "Installationshilfe", android: "Die App in Chrome öffnen und „App installieren“ antippen (oder Browser-Menü → „App installieren“).",
          iphone: "Die App in Safari öffnen, auf „Teilen“ tippen und „Zum Home-Bildschirm“ wählen.", apk: "Android-APK herunterladen (Demo-Build)",
          note: "Die APK ist ein Demo-Build zum Testen mit fiktiven Daten. Android fragt eventuell nach der Erlaubnis zur Installation aus unbekannten Quellen. Für das iPhone gibt es keine Download-Datei. Die App ist in keinem App-Store erhältlich." },
    en: { btn: "ऐप इंस्टॉल करें", help: "Installation help", android: "Open the app in Chrome and tap “Install app” (or browser menu → “Install app”).",
          iphone: "Open the app in Safari, tap Share and choose “Add to Home Screen”.", apk: "Download Android APK (demo build)",
          note: "The APK is a demo build for testing, with fictional data. Android may ask you to allow installation from unknown sources. There is no download file for iPhone. The app is not available in any app store." },
    ar: { btn: "تثبيت التطبيق", help: "مساعدة التثبيت", android: "افتح التطبيق في Chrome ثم اضغط «تثبيت التطبيق» (أو من قائمة المتصفح ← «تثبيت التطبيق»).",
          iphone: "افتح التطبيق في Safari، ثم اضغط «مشاركة» واختر «إضافة إلى الشاشة الرئيسية».", apk: "تنزيل ملف APK لأندرويد (نسخة تجريبية)",
          note: "ملف APK نسخة تجريبية للاختبار ببيانات افتراضية. قد يطلب أندرويد السماح بالتثبيت من مصادر غير معروفة. لا يوجد ملف تنزيل لجهاز iPhone. التطبيق غير متوفر في أي متجر تطبيقات." },
    fr: { btn: "Installer l’application", help: "Aide à l’installation", android: "Ouvrez l’application dans Chrome et appuyez sur « Installer l’application » (ou menu du navigateur → « Installer l’application »).",
          iphone: "Ouvrez l’application dans Safari, appuyez sur « Partager » puis choisissez « Sur l’écran d’accueil ».", apk: "Télécharger l’APK Android (version de démonstration)",
          note: "L’APK est une version de démonstration pour tester, avec des données fictives. Android peut demander d’autoriser l’installation depuis des sources inconnues. Il n’existe pas de fichier à télécharger pour l’iPhone. L’application n’est disponible dans aucune boutique d’applications." },
    uk: { btn: "Встановити застосунок", help: "Довідка зі встановлення", android: "Відкрийте застосунок у Chrome і натисніть «Встановити застосунок» (або меню браузера → «Встановити застосунок»).",
          iphone: "Відкрийте застосунок у Safari, натисніть «Поділитися» і виберіть «На початковий екран».", apk: "Завантажити APK для Android (демонстраційна збірка)",
          note: "APK — демонстраційна збірка для тестування з вигаданими даними. Android може попросити дозволити встановлення з невідомих джерел. Для iPhone файлу для завантаження немає. Застосунок не доступний в жодному магазині застосунків." }
  };
  var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  if (standalone) return;
  var sc = document.querySelector("script[data-app]");
  var app = (sc && sc.getAttribute("data-app")) === "retail" ? "retail" : "customer";
  var lang = String(document.documentElement.getAttribute("lang") || "en").slice(0, 2).toLowerCase();
  var T = TEXT[lang] || TEXT.en; if (!TEXT[lang]) lang = "en";
  var deferred = null;

  var st = document.createElement("style");
  st.textContent = ".fa-install{margin:1.5rem auto 2rem;padding:1rem;max-width:40rem;text-align:center;font-size:.95rem}" +
    ".fa-install .fa-row{display:flex;gap:.5rem;justify-content:center;align-items:center;flex-wrap:wrap}" +
    ".fa-install ul{text-align:start;margin:.75rem auto;padding-inline-start:1.2rem}.fa-install li{margin:.35rem 0}" +
    ".fa-install .fa-note{font-size:.85rem;opacity:.85;text-align:start}" +
    ".fa-install .fa-btn{display:inline-block;min-height:44px;padding:.6rem 1rem;border-radius:.6rem;border:2px solid currentColor;background:transparent;color:inherit;font:inherit;font-weight:600;line-height:1.3;cursor:pointer;text-decoration:none}" +
    ".fa-install .fa-btn.fa-primary{background:#9a5212;border-color:#9a5212;color:#fff}.fa-install[data-app=retail] .fa-btn.fa-primary{background:#1b5e20;border-color:#1b5e20}" +
    ".fa-install .fa-btn:focus-visible{outline:3px solid #e8963c;outline-offset:2px}";
  document.head.appendChild(st);

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  var box = el("aside", "fa-install"); box.id = "fa-install"; box.setAttribute("data-app", app); box.setAttribute("aria-label", T.btn);
  var row = el("div", "fa-row");
  var btn = el("button", "fa-btn fa-primary", T.btn); btn.type = "button"; btn.id = "fa-install-btn";
  var more = el("button", "fa-btn", T.help); more.type = "button"; more.id = "fa-install-help"; more.setAttribute("aria-expanded", "false"); more.setAttribute("aria-controls", "fa-install-panel");
  row.appendChild(btn); row.appendChild(more); box.appendChild(row);
  var panel = el("div"); panel.id = "fa-install-panel"; panel.hidden = true;
  var ul = el("ul");
  var li1 = el("li"); li1.appendChild(el("strong", "", "Android: ")); li1.appendChild(document.createTextNode(T.android));
  var li2 = el("li"); li2.appendChild(el("strong", "", "iPhone: ")); li2.appendChild(document.createTextNode(T.iphone));
  ul.appendChild(li1); ul.appendChild(li2); panel.appendChild(ul);
  if (location.hostname === "demo.foodallo.com") {   // the APKs exist only on the demo server
    var p = el("p"); var a = el("a", "fa-btn", T.apk); a.id = "fa-install-apk"; a.href = "/apk/foodallo-" + app + "-demo-" + lang + ".apk"; a.setAttribute("download", ""); p.appendChild(a); panel.appendChild(p);
  }
  panel.appendChild(el("p", "fa-note", T.note)); box.appendChild(panel);

  function toggle(open) { panel.hidden = !open; more.setAttribute("aria-expanded", open ? "true" : "false"); }
  more.addEventListener("click", function () { toggle(panel.hidden); });
  btn.addEventListener("click", function () {
    if (deferred) { var d = deferred; deferred = null; d.prompt(); if (d.userChoice) d.userChoice.then(function () {}, function () {}); }
    else toggle(panel.hidden);
  });
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; });
  window.addEventListener("appinstalled", function () { box.hidden = true; });

  function einhaengen() {
    var main = document.querySelector("main");
    if (main && main.parentNode) main.parentNode.insertBefore(box, main.nextSibling); else document.body.appendChild(box);
    if (/[?&]install=1\b/.test(location.search) || location.hash === "#install") { toggle(true); try { box.scrollIntoView(); } catch (e) {} }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", einhaengen); else einhaengen();
})();

