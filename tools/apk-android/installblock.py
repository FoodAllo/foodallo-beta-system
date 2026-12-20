#!/usr/bin/env python3
"""HTML blocks for the "install app" section (PWA install + Android APK + iPhone instructions) on the explainer pages
(/<lang>/customer-app.html, /<lang>/retail-app.html) and the link line on the start pages. One language per block.
Used by tools/seiten-fr, tools/seiten-uk (pairs English block -> own language) and once to insert the blocks into the English and Arabic pages."""
APP = {"customer": ("customer-app", "Customer App"), "retail": ("retail-app", "Retail App")}
T = {
 "en": dict(h2="Install the app on your phone", btn="Install app", apk="Download Android APK", andr="Android:",
   android="open the app in Chrome and tap “Install app” (or browser menu → “Install app”).",
   iphone="iPhone:", ios="open the app in Safari, tap Share and choose “Add to Home Screen”. There is no download file for iPhone.",
   fine="The APK is a demo build for testing, with fictional data. Android may ask you to allow installation from unknown sources. The app is not available in any app store.",
   zeile="Install on your phone"),
 "fr": dict(h2="Installer l’application sur votre téléphone", btn="Installer l’application", apk="Télécharger l’APK Android", andr="Android :",
   android="ouvrez l’application dans Chrome et appuyez sur « Installer l’application » (ou menu du navigateur → « Installer l’application »).",
   iphone="iPhone :", ios="ouvrez l’application dans Safari, appuyez sur « Partager » puis choisissez « Sur l’écran d’accueil ». Il n’existe pas de fichier à télécharger pour l’iPhone.",
   fine="L’APK est une version de démonstration pour tester, avec des données fictives. Android peut demander d’autoriser l’installation depuis des sources inconnues. L’application n’est disponible dans aucune boutique d’applications.",
   zeile="Installer sur le téléphone"),
 "uk": dict(h2="Встановіть застосунок на телефон", btn="Встановити застосунок", apk="Завантажити APK для Android", andr="Android:",
   android="відкрийте застосунок у Chrome і натисніть «Встановити застосунок» (або меню браузера → «Встановити застосунок»).",
   iphone="iPhone:", ios="відкрийте застосунок у Safari, натисніть «Поділитися» і виберіть «На початковий екран». Для iPhone файлу для завантаження немає.",
   fine="APK — демонстраційна збірка для тестування з вигаданими даними. Android може попросити дозволити встановлення з невідомих джерел. Застосунок не доступний в жодному магазині застосунків.",
   zeile="Встановити на телефон"),
 "ar": dict(h2="ثبّت التطبيق على هاتفك", btn="تثبيت التطبيق", apk="تنزيل ملف APK لأندرويد", andr='<bdi dir="ltr">Android</bdi>:',
   android="افتح التطبيق في Chrome ثم اضغط «تثبيت التطبيق» (أو من قائمة المتصفح ← «تثبيت التطبيق»).",
   iphone='<bdi dir="ltr">iPhone</bdi>:', ios="افتح التطبيق في Safari، ثم اضغط «مشاركة» واختر «إضافة إلى الشاشة الرئيسية». لا يوجد ملف تنزيل لجهاز iPhone.",
   fine="ملف APK نسخة تجريبية للاختبار ببيانات افتراضية. قد يطلب أندرويد السماح بالتثبيت من مصادر غير معروفة. التطبيق غير متوفر في أي متجر تطبيقات.",
   zeile="التثبيت على الهاتف"),
}
def erklaerblock(lang, app):
    t = T[lang]; d, name = APP[app]
    return ('  <section id="app-install" aria-labelledby="app-install-titel">\n'
            '    <h2 id="app-install-titel">%s</h2>\n    <div class="betabox">\n'
            '      <p><a class="btn primary" href="%s/?install=1">%s</a> <a class="btn secondary" href="/apk/foodallo-%s-demo-%s.apk" download>%s</a></p>\n'
            '      <ul>\n        <li><strong>%s</strong> %s</li>\n        <li><strong>%s</strong> %s</li>\n      </ul>\n'
            '      <p class="fine">%s</p>\n    </div>\n  </section>\n') % (t["h2"], d, t["btn"], app, lang, t["apk"], t["andr"], t["android"], t["iphone"], t["ios"], t["fine"])
def startzeile(lang):
    t = T[lang]
    if lang == "ar":
        n = lambda a: '<a href="%s.html#app-install"><bdi dir="ltr">%s</bdi></a>' % (APP[a][0], APP[a][1])
    else:
        n = lambda a: '<a href="%s.html#app-install">%s</a>' % (APP[a][0], APP[a][1])
    return '    <p class="status">%s: %s · %s</p>\n' % (t["zeile"], n("customer"), n("retail"))
ANKER = '  <section>\n    <p class="rule">'
def einfuegen(pfad, lang, app):
    s = open(pfad, encoding="utf-8").read()
    if 'id="app-install"' in s: return
    assert ANKER in s, pfad
    open(pfad, "w", encoding="utf-8").write(s.replace(ANKER, erklaerblock(lang, app) + ANKER, 1))
def startseite(pfad, lang):
    s = open(pfad, encoding="utf-8").read()
    if "#app-install" in s: return
    import re
    m = [x for x in re.finditer(r'    <p class="status">[^\n]*</p>\n', s) if 'href="customer-app.html"' in x.group(0)]   # the "about each application" line
    assert len(m) == 1, pfad
    j = m[0].end()
    open(pfad, "w", encoding="utf-8").write(s[:j] + startzeile(lang) + s[j:])

