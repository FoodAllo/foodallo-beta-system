# FoodAllo – نظام للتأهب الغذائي في حالات الطوارئ (Desktop version, Arabic demonstration, RTL)

**عرض تجريبي ببيانات افتراضية، غير مستخدم لدى أي جهة رسمية.** All persons, households, cards, stock and transactions are invented.
مدينة نموذجية (fictional town, postcode 12345) and قرية نموذجية are fictional place names.

This folder is generated from beta/desktop/ by tools/desktop-ar/bauen.py. Do not edit it by hand; change the texts in
tools/desktop-ar/ and run the build again. /de/ and /en/ are not changed by the build.

- Served at https://demo.foodallo.com/ar/desktop/ (layout beta/ar/desktop/ in the repository)
- <html lang="ar" dir="rtl">; RTL adjustments in assets/rtl.css (styles.css is the unchanged copy of /de/).
- Synchronisation with the Retail App via /ar/v1/ (own data set, separate from /de/v1/ and /en/v1/).
- Always shows the current week (Monday to Sunday).
- Printable ration cards: printed by the browser (window.print / print dialog), which shapes Arabic correctly.
