#!/usr/bin/env python3
"""Baut die ukrainischen Seiten /uk/ (beta/uk/index.html, customer-app.html, retail-app.html, desktop.html, start.js) aus beta/en/.
Jeder englische Ausschnitt muss in der Quelle vorkommen, sonst bricht der Bau ab. Aufruf aus dem Repo-Wurzelordner: python3 tools/seiten-uk/bauen.py"""
import os, re, shutil, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
EN = os.path.join(ROOT, "beta", "en"); UK = os.path.join(ROOT, "beta", "uk")
FEHLER = []
def ersetze(name, s, paare):
    for a, n in paare:
        if a not in s: FEHLER.append("%s: nicht gefunden: %r" % (name, a[:90])); continue
        s = s.replace(a, n)
    return s
SPRACHE = [
 ('<li><a href="../en/" lang="en" hreflang="en" aria-current="page">English</a></li>', '<li><a href="../en/" lang="en" hreflang="en">English</a></li>'),
 ('<li><a href="../uk/" lang="uk" hreflang="uk">Українська</a></li>', '<li><a href="../uk/" lang="uk" hreflang="uk" aria-current="page">Українська</a></li>'),
]
INDEX = [
 ('<html lang="en-GB">', '<html lang="uk">'),
 ('<title>English · FoodAllo – Beta System: Customer App, Retail App, Desktop</title>', '<title>Українська · FoodAllo – Бета-система: Customer App, Retail App, Desktop</title>'),
 ('content="FoodAllo Beta System: Customer App, Retail App and Desktop with a shared event log. Demonstration with fictional data."', 'content="FoodAllo — система продовольчої готовності до надзвичайних ситуацій: Customer App, Retail App і Desktop зі спільним журналом подій. Демонстрація з вигаданими даними."'),
 ('<div class="banner">FoodAllo – Beta System · Demonstration with fictional data, not in use by any authority</div>', '<div class="banner">FoodAllo – Бета-система · Демонстрація з вигаданими даними, не використовується жодним органом влади</div>'),
 ('aria-label="FoodAllo home page"', 'aria-label="Головна сторінка FoodAllo"'),
 ('<span class="sprachwahl-titel" id="sprachwahl-titel">Language</span>', '<span class="sprachwahl-titel" id="sprachwahl-titel">Мова</span>'),
 ('<p class="kicker">English · Sampletown 12345</p>', '<p class="kicker">Українська · Зразкове 12345</p>'),
 ('<h1>FoodAllo – Beta System</h1>', '<h1>FoodAllo – Бета-система</h1>'),
 ('<p class="lead">One rule – on the phone, at the shop till and on paper. Three applications put it into practice and stay in step through a shared event log.</p>',
  '<p class="lead">Система продовольчої готовності до надзвичайних ситуацій. Одне правило – у телефоні, на касі магазину та на папері. Три застосунки втілюють його на практиці й залишаються узгодженими завдяки спільному журналу подій.</p>'),
 ('<h2 id="ablauf-titel">How it works</h2>', '<h2 id="ablauf-titel">Як це працює</h2>'),
 ('<title id="flow-svg-titel">How it works</title>', '<title id="flow-svg-titel">Як це працює</title>'),
 ('text-anchor="middle">Resident</text>', 'text-anchor="middle">Мешканець</text>'),
 ('text-anchor="middle">registers via:</text>', 'text-anchor="middle">реєструється через:</text>'),
 ('text-anchor="middle">Customer App or counter</text>', 'text-anchor="middle">Customer App або прийом</text>'),
 ('text-anchor="middle">Local authority</text>', 'text-anchor="middle">Громада</text>'),
 ('text-anchor="middle">confirms the person</text>', 'text-anchor="middle">підтверджує особу</text>'),
 ('text-anchor="middle">Food ration card</text>', 'text-anchor="middle">Продовольча картка</text>'),
 ('text-anchor="middle">digital or on <a class="pdf-link" href="/media/foodallo-papierkarte-beispiel-en.pdf" target="_blank" rel="noopener" title="Open the sample paper card (PDF)">paper</a></text>',
  'text-anchor="middle">цифрова або на <a class="pdf-link" href="/media/foodallo-papierkarte-beispiel-uk.pdf" target="_blank" rel="noopener" title="Відкрити зразок паперової картки (PDF)">папері</a></text>'),
 ('text-anchor="middle">for the household</text>', 'text-anchor="middle">для домогосподарства</text>'),
 ('text-anchor="middle">Shop / pharmacy</text>', 'text-anchor="middle">Магазин / аптека</text>'),
 ('text-anchor="middle">hands out goods,</text>', 'text-anchor="middle">видає товари,</text>'),
 ('text-anchor="middle">reports stock · Retail App</text>', 'text-anchor="middle">звітує про запас · Retail App</text>'),
 ('text-anchor="middle">Overview</text>', 'text-anchor="middle">Огляд</text>'),
 ('text-anchor="middle">Stock and handouts</text>', 'text-anchor="middle">Запаси та видачі</text>'),
 ('text-anchor="middle">One shared data format: every registration, handout and delivery is booked the same way</text>', 'text-anchor="middle">Єдиний формат даних: кожна реєстрація, видача та поставка фіксується однаково</text>'),
 ('<li class="f-customer"><span class="nr">1</span><strong>Resident</strong><span>registers via:</span><em>Customer App or counter</em></li>', '<li class="f-customer"><span class="nr">1</span><strong>Мешканець</strong><span>реєструється через:</span><em>Customer App або на місці</em></li>'),
 ('<li class="f-desktop"><span class="nr">2</span><strong>Local authority</strong><span>confirms the person</span><em>Desktop</em></li>', '<li class="f-desktop"><span class="nr">2</span><strong>Громада</strong><span>підтверджує особу</span><em>Desktop</em></li>'),
 ('<li class="f-papier"><span class="nr">3</span><strong>Food ration card</strong><span>digital or on <a class="pdf-link" href="/media/foodallo-papierkarte-beispiel-en.pdf" target="_blank" rel="noopener" title="Open the sample paper card (PDF)">paper</a></span><em>for the household</em></li>',
  '<li class="f-papier"><span class="nr">3</span><strong>Продовольча картка</strong><span>цифрова або на <a class="pdf-link" href="/media/foodallo-papierkarte-beispiel-uk.pdf" target="_blank" rel="noopener" title="Відкрити зразок паперової картки (PDF)">папері</a></span><em>для домогосподарства</em></li>'),
 ('<li class="f-retail"><span class="nr">4</span><strong>Shop / pharmacy</strong><span>hands out goods,</span><em>reports stock · Retail App</em></li>', '<li class="f-retail"><span class="nr">4</span><strong>Магазин / аптека</strong><span>видає товари,</span><em>звітує про запас · Retail App</em></li>'),
 ('<li class="f-desktop"><span class="nr">5</span><strong>Overview</strong><span>Stock and handouts</span><em>Desktop</em></li>', '<li class="f-desktop"><span class="nr">5</span><strong>Огляд</strong><span>Запаси та видачі</span><em>Desktop</em></li>'),
 ('<p class="flow-band">One shared data format: every registration, handout and delivery is booked the same way</p>', '<p class="flow-band">Єдиний формат даних: кожна реєстрація, видача та поставка фіксується однаково</p>'),
 ('<li><strong>Register</strong><span>In the Customer App or at the counter of the local authority.</span></li>', '<li><strong>Реєстрація</strong><span>У Customer App або особисто у службі обліку громади.</span></li>'),
 ('<li><strong>Confirm</strong><span>The local authority checks the person and issues a household food ration card, digital or on <a class="pdf-link" href="/media/foodallo-papierkarte-beispiel-en.pdf" target="_blank" rel="noopener" title="Open the sample paper card (PDF)">paper</a>.</span></li>',
  '<li><strong>Підтвердження</strong><span>Громада перевіряє особу та видає продовольчу картку для домогосподарства — цифрову або на <a class="pdf-link" href="/media/foodallo-papierkarte-beispiel-uk.pdf" target="_blank" rel="noopener" title="Відкрити зразок паперової картки (PDF)">папері</a>.</span></li>'),
 ('<li><strong>Hand out</strong><span>The shop checks who is collecting and hands out no more than the remaining quantity.</span></li>', '<li><strong>Видача</strong><span>Магазин перевіряє отримувача та видає не більше допустимого залишку.</span></li>'),
 ('<li><strong>Report stock</strong><span>The shop books deliveries and corrections in the Retail App.</span></li>', '<li><strong>Облік запасів</strong><span>Магазин фіксує поставки та коригування в Retail App.</span></li>'),
 ('<li><strong>Overview</strong><span>The Desktop shows the stock and handout overview – from the district level upwards, totals only.</span></li>', '<li><strong>Огляд</strong><span>Desktop показує огляд запасів і видачі – починаючи з районного рівня лише зведені підсумки.</span></li>'),
 ('<h2 id="video-titel">Short video: FoodAllo in 75 seconds</h2>', '<h2 id="video-titel">Коротке відео: FoodAllo за 75 секунд</h2>\n    <p class="klein">Відео англійською мовою з українськими субтитрами.</p>'),
 ('<track kind="subtitles" srclang="en" label="English" src="/media/foodallo-erklaervideo-2-en.vtt" default>', '<track kind="subtitles" srclang="uk" label="Українська" src="/media/foodallo-erklaervideo-2-uk.vtt" default>\n      <track kind="subtitles" srclang="en" label="English" src="/media/foodallo-erklaervideo-2-en.vtt">'),
 ('<a href="/media/foodallo-erklaervideo-2-en.mp4" download>Download video (MP4, 8.5 MB)</a>', '<a href="/media/foodallo-erklaervideo-2-en.mp4" download>Завантажити відео (MP4, 8,5 МБ)</a>'),
 ('<h2 id="apps-titel">The three applications</h2>', '<h2 id="apps-titel">Три застосунки</h2>'),
 ("<span>For residents: register, see the household's food ration card, know what can still be collected.</span>", "<span>Для мешканців: зареєструватися, переглянути продовольчу картку домогосподарства, знати доступний залишок.</span>"),
 ('<span>For shops and pharmacies: check the food ration card, hand out goods, book stock.</span>', '<span>Для магазинів і аптек: перевірити продовольчу картку, видати товари, облікувати запаси.</span>'),
 ('<span>For local, district, regional and national authorities: confirm registrations, print food ration cards, stock and handout overview.</span>', '<span>Для місцевих, районних, обласних і національних органів: підтверджувати реєстрації, друкувати продовольчі картки, бачити огляд запасів і видачі.</span>'),
 ('data-laden="Shared synchronisation: checking …" data-ok="Shared synchronisation: reachable, {n} events in the log (fictional data)." data-fehler="Shared synchronisation: currently unreachable. The apps then work in the same browser as before.">Shared synchronisation: checking …</p>',
  'data-laden="Спільна синхронізація: перевірка …" data-ok="Спільна синхронізація: доступна, {n} подій у журналі (вигадані дані)." data-fehler="Спільна синхронізація: наразі недоступна. Застосунки працюють у цьому самому браузері як раніше.">Спільна синхронізація: перевірка …</p>'),
 ('<p class="status">About each application: <a href="customer-app.html">Customer App</a>', '<p class="status">Детальніше про кожен застосунок: <a href="customer-app.html">Customer App</a>'),
 ('<p class="klein">All people, households, food ration cards and stock levels are fictional. Place name and postcode replaced for the demonstration by Sampletown and 12345. No real data.</p>', '<p class="klein">Усі особи, домогосподарства, продовольчі картки та запаси є вигаданими. Назву населеного пункту та індекс для демонстрації замінено на Зразкове та 12345. Реальних даних немає.</p>'),
 ('<p class="klein">For live operation, FoodAllo will be built to meet the requirements of the UK NIS Regulations 2018 and the forthcoming Cyber Security and Resilience legislation.</p>', '<p class="klein">Для реальної експлуатації FoodAllo буде побудовано відповідно до вимог законодавства України про кібербезпеку та захист критичної інфраструктури, узгодженого з директивою NIS2.</p>'),
 ('<a href="../">Language selection</a> · <a href="https://foodallo.github.io/foodallo-open-concept/">Rule and system description</a> · Page version: <span id="stand">–</span>', '<a href="../">Вибір мови</a> · <a href="https://foodallo.github.io/foodallo-open-concept/">Правило та опис системи</a> · Версія сторінки: <span id="stand">–</span>'),
]
GEMEINSAM = [
 ('<html lang="en-GB">', '<html lang="uk">'),
 ('<meta property="og:site_name" content="FoodAllo – Beta System" />', '<meta property="og:site_name" content="FoodAllo – Бета-система" />'),
 ('<div class="banner"><span>FoodAllo – Beta System · Demonstration with fictional data, not in use by any authority</span></div>', '<div class="banner"><span>FoodAllo – Бета-система · Демонстрація з вигаданими даними, не використовується жодним органом влади</span></div>'),
 ('aria-label="FoodAllo home page"', 'aria-label="Головна сторінка FoodAllo"'),
 ('<nav class="main" aria-label="Main navigation">', '<nav class="main" aria-label="Головна навігація">'),
 ('<a href="./">The system</a>\n', '<a href="./">Система</a>\n'),
 ('<a href="https://foodallo.github.io/foodallo-open-concept/">Rule and system overview</a>\n', '<a href="https://foodallo.github.io/foodallo-open-concept/">Правило та огляд системи</a>\n'),
 ('<p class="status">Demonstration with fictional data, not in use by any authority</p>', '<p class="status">Демонстрація з вигаданими даними, не використовується жодним органом влади</p>'),
 ('<h2>How it works</h2>', '<h2>Як це працює</h2>'),
 ('<h3>Try the demonstration</h3>', '<h3>Спробувати демонстрацію</h3>'),
 ('<p class="rule"><strong>The basic rule</strong><span class="formula">The allocation is the smallest of need, base quota and remaining stock.</span></p>', '<p class="rule"><strong>Базове правило</strong><span class="formula">Розподіл дорівнює найменшому значенню з потреби, базової норми та залишку запасів.</span></p>'),
 ('<a class="btn secondary" href="./">← Back to the overall system</a>', '<a class="btn secondary" href="./">← Назад до системи</a>'),
 ('<span>FoodAllo · Fair allocation of food and essential goods · for the common good</span>', '<span>FoodAllo · Справедливий розподіл продовольства та товарів першої необхідності · для суспільного блага</span>'),
 ('<span><a href="./">The system</a> ·', '<span><a href="./">Система</a> ·'),
 ('<a href="https://foodallo.github.io/foodallo-open-concept/">Rule and system overview</a> · <a href="https://x.com/food_allo"', '<a href="https://foodallo.github.io/foodallo-open-concept/">Правило та огляд системи</a> · <a href="https://x.com/food_allo"'),
 ('All people, households, food ration cards and stock levels in the demonstration views are fictional. No partnership with the shops shown. Shop names and addresses: © OpenStreetMap contributors, data available under the Open Database License (ODbL), ',
  'Усі особи, домогосподарства, продовольчі картки та запаси в демонстраційних переглядах є вигаданими. Жодного партнерства із зазначеними магазинами. Назви та адреси магазинів: вигадані, на основі даних © учасники OpenStreetMap, доступних за ліцензією Open Database License (ODbL), '),
 ('Place name and postcode replaced for the demonstration by Sampletown and 12345.', 'Назву населеного пункту та індекс для демонстрації замінено на Зразкове та 12345.'),
]
SEITEN = {
 "customer-app.html": [
  ('<title>Customer App – FoodAllo – Beta System</title>', '<title>Customer App – FoodAllo – Бета-система</title>'),
  ('Customer App: registration, household food ration card and distribution points for residents.', 'Customer App: реєстрація, продовольча картка домогосподарства та пункти видачі для мешканців.'),
  ('https://demo.foodallo.com/en/customer-app.html', 'https://demo.foodallo.com/uk/customer-app.html'),
  ('<meta property="og:title" content="Customer App – FoodAllo – Beta System" />', '<meta property="og:title" content="Customer App – FoodAllo – Бета-система" />'),
  ('<p class="kicker">Customer App · for residents</p>', '<p class="kicker">Customer App · для мешканців</p>'),
  ('<h1>The household food ration card – on the phone.</h1>', '<h1>Продовольча картка домогосподарства – у телефоні.</h1>'),
  ('<p class="lead">The Customer App shows how much a household can collect in the current week, what has already been collected and in which shops. It runs in the browser and can be added to the home screen like an app.</p>',
   '<p class="lead">Customer App показує, скільки домогосподарство може отримати на поточний тиждень, що вже отримано і в яких магазинах. Вона працює у браузері та може бути додана на головний екран як застосунок.</p>'),
  ('<li><strong>Register</strong> – with registration number and PIN, or via the local authority.</li>', '<li><strong>Реєстрація</strong> – за номером входу та PIN-кодом або через службу обліку громади.</li>'),
  ('<li><strong>Wait for confirmation</strong> – the local authority checks the identity. Until then the app shows a waiting notice.</li>', '<li><strong>Очікування підтвердження</strong> – громада перевіряє особу. До завершення перевірки застосунок показує повідомлення про очікування.</li>'),
  ('<li><strong>See the food ration card</strong> – quantities for the whole household and one week (Monday to Sunday), plus “already collected” and “still available”.</li>', '<li><strong>Перегляд продовольчої картки</strong> – норми для всього домогосподарства на один тиждень (з понеділка по неділю), а також «уже отримано» та «залишок».</li>'),
  ('<li><strong>Collect</strong> – every confirmed person in the household can collect at any of the listed shops. The handout is booked in the shop, not in the app.</li>', '<li><strong>Отримання</strong> – кожна підтверджена особа домогосподарства може отримати продукти в будь-якому із зазначених магазинів. Видачу фіксує магазин, а не застосунок.</li>'),
  ('<li><strong>Special cases</strong> – drinking water is issued additionally, as a drinking water ration card, only when a disruption of the water supply has been reported. Insulin is only available at a pharmacy against a valid prescription.</li>', '<li><strong>Особливі випадки</strong> – питна вода надається додатково, за окремою карткою на питну воду, лише коли оголошено перебій із водопостачанням. Інсулін видається лише в аптеці за чинним рецептом.</li>'),
  ('<a class="btn primary" href="customer-app/">Open the Customer App</a>', '<a class="btn primary" href="customer-app/">Відкрити Customer App</a>'),
  ('<p>Test access without typing anything: on the sign-in screen, choose the demo household.</p>', '<p>Тестовий доступ без введення даних: на екрані входу оберіть демонстраційне домогосподарство.</p>'),
  ('<p class="fine">The demonstration uses fictional data. Collections in shops are stored on the shared demo server and shown in the Customer App. There is no connection to a real population register.</p>', '<p class="fine">У демонстрації використовуються вигадані дані. Видачі в магазинах зберігаються на спільному демо-сервері та відображаються в Customer App. Підключення до реального реєстру мешканців відсутнє.</p>'),
 ],
 "retail-app.html": [
  ('<title>Retail App – FoodAllo – Beta System</title>', '<title>Retail App – FoodAllo – Бета-система</title>'),
  ('Retail App: handout at the till, paper food ration card, receipt, goods received and stock for shops and pharmacies.', 'Retail App: видача на касі, паперова продовольча картка, чек, надходження товарів і запаси для магазинів та аптек.'),
  ('https://demo.foodallo.com/en/retail-app.html', 'https://demo.foodallo.com/uk/retail-app.html'),
  ('<meta property="og:title" content="Retail App – FoodAllo – Beta System" />', '<meta property="og:title" content="Retail App – FoodAllo – Бета-система" />'),
  ('<p class="kicker">Retail App · for shops and pharmacies</p>', '<p class="kicker">Retail App · для магазинів і аптек</p>'),
  ('<h1>Hand out and report stock – at the till.</h1>', '<h1>Видача та облік запасів – на касі.</h1>'),
  ('<p class="lead">The Retail App books every handout against the food ration card (digital or on paper) and against the shop&#x27;s stock. More than the remaining quantity cannot be handed out. One task per screen, large buttons for the phone.</p>', '<p class="lead">Retail App фіксує кожну видачу за продовольчою карткою (цифровою або паперовою) та списує її із запасу магазину. Видати більше за залишок неможливо. Одне завдання на екран, великі кнопки для смартфона.</p>'),
  ('<li><strong>Start a shift</strong> – choose the distribution point.</li>', '<li><strong>Почати зміну</strong> – обрати пункт видачі.</li>'),
  ('<li><strong>Capture the food ration card</strong> – scan the code from the Customer App or enter the number of the paper food ration card.</li>', '<li><strong>Зчитати продовольчу картку</strong> – відсканувати код із Customer App або ввести номер паперової продовольчої картки.</li>'),
  ('<li><strong>Who is collecting?</strong> – check the ID and choose the person collecting. Persons who are not confirmed are turned away.</li>', '<li><strong>Хто отримує?</strong> – перевірити посвідчення особи та обрати отримувача. Непідтвердженим особам у видачі відмовляється.</li>'),
  ('<li><strong>Handout</strong> – for each item the app shows how much is still available, limited by the food ration card balance and the stock. Everything is booked together.</li>', '<li><strong>Видача</strong> – для кожного товару застосунок показує доступний залишок, обмежений лімітом картки та запасом у магазині. Усе фіксується разом.</li>'),
  ('<li><strong>Receipt</strong> – with items, quantities and what remains open this week; printing is possible.</li>', '<li><strong>Чек</strong> – із переліком товарів, кількостями та залишком на поточний тиждень; можливий друк.</li>'),
  ('<li><strong>Stock</strong> – book goods received with the delivery note, count and correct the stock, review and cancel the day’s bookings.</li>', '<li><strong>Запаси</strong> – фіксація поставок за накладною, перерахунок і коригування запасів, перегляд і скасування операцій за день.</li>'),
  ('<li><strong>Pharmacy</strong> – insulin only against a valid prescription and a checked ID.</li>', '<li><strong>Аптека</strong> – інсулін лише за чинним рецептом і після перевірки документа.</li>'),
  ('<a class="btn primary" href="retail-app/">Open the Retail App</a>', '<a class="btn primary" href="retail-app/">Відкрити Retail App</a>'),
  ('<p>Test access in the app: open the test mode in the settings and load the test data.</p>', '<p>Тестовий доступ у застосунку: відкрийте тестовий режим у налаштуваннях і завантажте тестові дані.</p>'),
  ('<p class="fine">The Retail App books handouts onto the shared demo server (fictional data). The Customer App and the Desktop read this data.</p>', '<p class="fine">Retail App фіксує видачі на спільному демо-сервері (вигадані дані). Customer App і Desktop зчитують ці дані.</p>'),
 ],
 "desktop.html": [
  ('<title>Desktop – FoodAllo – Beta System</title>', '<title>Desktop – FoodAllo – Бета-система</title>'),
  ('Desktop: identity checks, paper food ration cards and the stock and handout overview for local, district, regional and national authorities.', 'Desktop: перевірка особи, паперові продовольчі картки та огляд запасів і видачі для місцевих, районних, обласних і національних органів.'),
  ('https://demo.foodallo.com/en/desktop.html', 'https://demo.foodallo.com/uk/desktop.html'),
  ('<meta property="og:title" content="Desktop – FoodAllo – Beta System" />', '<meta property="og:title" content="Desktop – FoodAllo – Бета-система" />'),
  ('<p class="kicker">Desktop · for local, district, regional and national authorities</p>', '<p class="kicker">Desktop · для місцевих, районних, обласних і національних органів</p>'),
  ('<h1>Confirm, print food ration cards, keep the overview.</h1>', '<h1>Підтверджувати, друкувати продовольчі картки, бачити загальну картину.</h1>'),
  ('<p class="lead">The Desktop is the specialist application for administration. The local authority confirms registrations and prints paper food ration cards. District, regional and national levels see the stock and handout overview for their level – as totals only.</p>', '<p class="lead">Desktop — це робочий застосунок для органів управління. Громада підтверджує реєстрації та друкує паперові продовольчі картки. Районний, обласний і національний рівні бачать огляд запасів і видачі свого рівня — лише у вигляді зведених підсумків.</p>'),
  ('<li><strong>Sign in</strong> – choose the office and the workstation.</li>', '<li><strong>Вхід</strong> – обрати установу та робоче місце.</li>'),
  ('<li><strong>Check identity</strong> – compare applications from the Customer App with the population register, confirm them or reject them with a reason.</li>', '<li><strong>Перевірка особи</strong> – звірити заяви з Customer App із реєстром мешканців, підтвердити їх або відхилити із зазначенням причини.</li>'),
  ('<li><strong>Registration at the counter</strong> – people without a smartphone are registered directly at the counter.</li>', '<li><strong>Реєстрація на місці</strong> – особи без смартфона реєструються безпосередньо на прийомі.</li>'),
  ('<li><strong>Print food ration cards</strong> – one food ration card per household in A4 or A6 format; during a disruption of the water supply, a separate drinking water ration card.</li>', '<li><strong>Друк продовольчих карток</strong> – одна продовольча картка на домогосподарство у форматі A4 або A6; під час перебою з водопостачанням — окрема картка на питну воду.</li>'),
  ('<li><strong>Stock and handout overview</strong> – handouts, stock and days of supply per item, supply disruptions and distribution points – from the district level upwards totals only; numbers below 5 are not shown.</li>', '<li><strong>Огляд запасів і видачі</strong> – видачі, запаси та дні забезпеченості за товарами, перебої з постачанням і пункти видачі — починаючи з районного рівня лише зведені підсумки; показники менше 5 не відображаються.</li>'),
  ('<a class="btn primary" href="desktop/">Open the Desktop</a>', '<a class="btn primary" href="desktop/">Відкрити Desktop</a>'),
  ('<p>To try it: choose an office and a workstation; no password is needed in the demonstration.</p>', '<p>Щоб спробувати: оберіть установу та робоче місце; у демонстрації пароль не потрібен.</p>'),
  ('<p class="fine">The Desktop runs in the browser and reads the shared synchronisation on the demo server (fictional data).</p>', '<p class="fine">Desktop працює у браузері та зчитує спільну синхронізацію демо-сервера (вигадані дані).</p>'),
 ],
}
# Install section (PWA button, Android APK, iPhone instructions): blocks come from tools/apk-android/installblock.py (English source -> own language)
sys.path.insert(0, os.path.join(ROOT, "tools", "apk-android"))
import installblock as IB
for _a, _n in (("customer", "customer-app.html"), ("retail", "retail-app.html")): SEITEN[_n].append((IB.erklaerblock("en", _a), IB.erklaerblock("uk", _a)))
INDEX.append((IB.startzeile("en"), IB.startzeile("uk")))
os.makedirs(UK, exist_ok=True)
s = open(os.path.join(EN, "index.html"), encoding="utf-8").read()
s = ersetze("index.html", ersetze("index.html", s, SPRACHE), INDEX)
open(os.path.join(UK, "index.html"), "w", encoding="utf-8").write(s)
for name, paare in SEITEN.items():
    t = open(os.path.join(EN, name), encoding="utf-8").read()
    t = ersetze(name, ersetze(name, t, paare), GEMEINSAM)
    open(os.path.join(UK, name), "w", encoding="utf-8").write(t)
shutil.copy(os.path.join(EN, "start.js"), os.path.join(UK, "start.js"))
for f in FEHLER: print("FEHLER", f)
print("== /uk/-Seiten gebaut" if not FEHLER else "== mit Fehlern")
