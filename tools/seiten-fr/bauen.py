#!/usr/bin/env python3
"""Baut die französischen Seiten /fr/ (beta/fr/index.html, customer-app.html, retail-app.html, desktop.html, start.js) aus beta/en/.
Jeder englische Ausschnitt muss in der Quelle vorkommen, sonst bricht der Bau ab. Aufruf aus dem Repo-Wurzelordner: python3 tools/seiten-fr/bauen.py"""
import os, re, shutil, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
EN = os.path.join(ROOT, "beta", "en"); FR = os.path.join(ROOT, "beta", "fr")
FEHLER = []
def ersetze(name, s, paare):
    for a, n in paare:
        if a not in s: FEHLER.append("%s: nicht gefunden: %r" % (name, a[:90])); continue
        s = s.replace(a, n)
    return s
SPRACHE = [
 ('<li><a href="../en/" lang="en" hreflang="en" aria-current="page">English</a></li>', '<li><a href="../en/" lang="en" hreflang="en">English</a></li>'),
 ('<li><a href="../fr/" lang="fr" hreflang="fr">Français</a></li>', '<li><a href="../fr/" lang="fr" hreflang="fr" aria-current="page">Français</a></li>'),
]
INDEX = [
 ('<html lang="en-GB">', '<html lang="fr">'),
 ('<title>English · FoodAllo – Beta System: Customer App, Retail App, Desktop</title>', '<title>Français · FoodAllo – Système bêta : Customer App, Retail App, Desktop</title>'),
 ('content="FoodAllo Beta System: Customer App, Retail App and Desktop with a shared event log. Demonstration with fictional data."', 'content="FoodAllo, système de préparation alimentaire d’urgence : Customer App, Retail App et Desktop avec un journal d’événements partagé. Démonstration avec des données fictives."'),
 ('<div class="banner">FoodAllo – Beta System · Demonstration with fictional data, not in use by any authority</div>', '<div class="banner">FoodAllo – Système bêta · Démonstration avec des données fictives, utilisée par aucune autorité</div>'),
 ('aria-label="FoodAllo home page"', 'aria-label="Page d’accueil FoodAllo"'),
 ('<span class="sprachwahl-titel" id="sprachwahl-titel">Language</span>', '<span class="sprachwahl-titel" id="sprachwahl-titel">Langue</span>'),
 ('<p class="kicker">English · Sampletown 12345</p>', '<p class="kicker">Français · Ville-Exemple 12345</p>'),
 ('<h1>FoodAllo – Beta System</h1>', '<h1>FoodAllo – Système bêta</h1>'),
 ('<p class="lead">One rule – on the phone, at the shop till and on paper. Three applications put it into practice and stay in step through a shared event log.</p>',
  '<p class="lead">Système de préparation alimentaire d’urgence. Une seule règle – sur le téléphone, à la caisse du magasin et sur papier. Trois applications la mettent en pratique et restent synchronisées grâce à un journal d’événements partagé.</p>'),
 ('<h2 id="ablauf-titel">How it works</h2>', '<h2 id="ablauf-titel">Comment ça marche</h2>'),
 ('<title id="flow-svg-titel">How it works</title>', '<title id="flow-svg-titel">Comment ça marche</title>'),
 ('text-anchor="middle">Resident</text>', 'text-anchor="middle">Résident</text>'),
 ('text-anchor="middle">registers via:</text>', 'text-anchor="middle">s’inscrit via :</text>'),
 ('text-anchor="middle">Customer App or counter</text>', 'text-anchor="middle">Customer App ou guichet</text>'),
 ('text-anchor="middle">Local authority</text>', 'text-anchor="middle">Commune</text>'),
 ('text-anchor="middle">confirms the person</text>', 'text-anchor="middle">confirme la personne</text>'),
 ('text-anchor="middle">Food ration card</text>', 'text-anchor="middle">Carte de rationnement</text>'),
 ('text-anchor="middle">digital or on <a class="pdf-link" href="/media/foodallo-papierkarte-beispiel-en.pdf" target="_blank" rel="noopener" title="Open the sample paper card (PDF)">paper</a></text>',
  'text-anchor="middle">numérique ou sur <a class="pdf-link" href="/media/foodallo-papierkarte-beispiel-fr.pdf" target="_blank" rel="noopener" title="Ouvrir l’exemple de carte papier (PDF)">papier</a></text>'),
 ('text-anchor="middle">for the household</text>', 'text-anchor="middle">pour le foyer</text>'),
 ('text-anchor="middle">Shop / pharmacy</text>', 'text-anchor="middle">Magasin / pharmacie</text>'),
 ('text-anchor="middle">hands out goods,</text>', 'text-anchor="middle">distribue,</text>'),
 ('text-anchor="middle">reports stock · Retail App</text>', 'text-anchor="middle">déclare le stock · Retail App</text>'),
 ('text-anchor="middle">Overview</text>', 'text-anchor="middle">Vue d’ensemble</text>'),
 ('text-anchor="middle">Stock and handouts</text>', 'text-anchor="middle">Stocks et distributions</text>'),
 ('text-anchor="middle">One shared data format: every registration, handout and delivery is booked the same way</text>', 'text-anchor="middle">Un format de données commun : chaque inscription, distribution et livraison est enregistrée de la même façon</text>'),
 ('<li class="f-customer"><span class="nr">1</span><strong>Resident</strong><span>registers via:</span><em>Customer App or counter</em></li>', '<li class="f-customer"><span class="nr">1</span><strong>Résident</strong><span>s’inscrit via :</span><em>Customer App ou guichet</em></li>'),
 ('<li class="f-desktop"><span class="nr">2</span><strong>Local authority</strong><span>confirms the person</span><em>Desktop</em></li>', '<li class="f-desktop"><span class="nr">2</span><strong>Commune</strong><span>confirme la personne</span><em>Desktop</em></li>'),
 ('<li class="f-papier"><span class="nr">3</span><strong>Food ration card</strong><span>digital or on <a class="pdf-link" href="/media/foodallo-papierkarte-beispiel-en.pdf" target="_blank" rel="noopener" title="Open the sample paper card (PDF)">paper</a></span><em>for the household</em></li>',
  '<li class="f-papier"><span class="nr">3</span><strong>Carte de rationnement</strong><span>numérique ou sur <a class="pdf-link" href="/media/foodallo-papierkarte-beispiel-fr.pdf" target="_blank" rel="noopener" title="Ouvrir l’exemple de carte papier (PDF)">papier</a></span><em>pour le foyer</em></li>'),
 ('<li class="f-retail"><span class="nr">4</span><strong>Shop / pharmacy</strong><span>hands out goods,</span><em>reports stock · Retail App</em></li>', '<li class="f-retail"><span class="nr">4</span><strong>Magasin / pharmacie</strong><span>distribue,</span><em>déclare le stock · Retail App</em></li>'),
 ('<li class="f-desktop"><span class="nr">5</span><strong>Overview</strong><span>Stock and handouts</span><em>Desktop</em></li>', '<li class="f-desktop"><span class="nr">5</span><strong>Vue d’ensemble</strong><span>Stocks et distributions</span><em>Desktop</em></li>'),
 ('<p class="flow-band">One shared data format: every registration, handout and delivery is booked the same way</p>', '<p class="flow-band">Un format de données commun : chaque inscription, distribution et livraison est enregistrée de la même façon</p>'),
 ('<li><strong>Register</strong><span>In the Customer App or at the counter of the local authority.</span></li>', '<li><strong>S’inscrire</strong><span>Dans la Customer App ou au guichet de la commune.</span></li>'),
 ('<li><strong>Confirm</strong><span>The local authority checks the person and issues a household food ration card, digital or on <a class="pdf-link" href="/media/foodallo-papierkarte-beispiel-en.pdf" target="_blank" rel="noopener" title="Open the sample paper card (PDF)">paper</a>.</span></li>',
  '<li><strong>Confirmer</strong><span>La commune vérifie la personne et émet une carte de rationnement pour le foyer, numérique ou sur <a class="pdf-link" href="/media/foodallo-papierkarte-beispiel-fr.pdf" target="_blank" rel="noopener" title="Ouvrir l’exemple de carte papier (PDF)">papier</a>.</span></li>'),
 ('<li><strong>Hand out</strong><span>The shop checks who is collecting and hands out no more than the remaining quantity.</span></li>', '<li><strong>Distribuer</strong><span>Le magasin vérifie qui effectue le retrait et ne remet jamais plus que la quantité restante.</span></li>'),
 ('<li><strong>Report stock</strong><span>The shop books deliveries and corrections in the Retail App.</span></li>', '<li><strong>Déclarer le stock</strong><span>Le magasin enregistre les livraisons et les corrections dans la Retail App.</span></li>'),
 ('<li><strong>Overview</strong><span>The Desktop shows the stock and handout overview – from the district level upwards, totals only.</span></li>', '<li><strong>Vue d’ensemble</strong><span>Le Desktop affiche la vue d’ensemble des stocks et des distributions – à partir du niveau départemental, uniquement des totaux.</span></li>'),
 ('<h2 id="video-titel">Short video: FoodAllo in 75 seconds</h2>', '<h2 id="video-titel">Courte vidéo : FoodAllo en 75 secondes</h2>\n    <p class="klein">Vidéo en anglais, sous-titres en français.</p>'),
 ('<track kind="subtitles" srclang="en" label="English" src="/media/foodallo-erklaervideo-2-en.vtt" default>', '<track kind="subtitles" srclang="fr" label="Français" src="/media/foodallo-erklaervideo-2-fr.vtt" default>\n      <track kind="subtitles" srclang="en" label="English" src="/media/foodallo-erklaervideo-2-en.vtt">'),
 ('<a href="/media/foodallo-erklaervideo-2-en.mp4" download>Download video (MP4, 8.5 MB)</a>', '<a href="/media/foodallo-erklaervideo-2-en.mp4" download>Télécharger la vidéo (MP4, 8,5 Mo)</a>'),
 ('<h2 id="apps-titel">The three applications</h2>', '<h2 id="apps-titel">Les trois applications</h2>'),
 ("<span>For residents: register, see the household's food ration card, know what can still be collected.</span>", "<span>Pour les résidents : s’inscrire, voir la carte de rationnement du foyer, savoir ce qui peut encore être retiré.</span>"),
 ('<span>For shops and pharmacies: check the food ration card, hand out goods, book stock.</span>', '<span>Pour les magasins et les pharmacies : vérifier la carte de rationnement, distribuer, enregistrer le stock.</span>'),
 ('<span>For local, district, regional and national authorities: confirm registrations, print food ration cards, stock and handout overview.</span>', '<span>Pour les autorités communales, départementales, régionales et nationales : confirmer les inscriptions, imprimer les cartes de rationnement, vue d’ensemble des stocks et des distributions.</span>'),
 ('data-laden="Shared synchronisation: checking …" data-ok="Shared synchronisation: reachable, {n} events in the log (fictional data)." data-fehler="Shared synchronisation: currently unreachable. The apps then work in the same browser as before.">Shared synchronisation: checking …</p>',
  'data-laden="Synchronisation partagée : vérification …" data-ok="Synchronisation partagée : accessible, {n} événements dans le journal (données fictives)." data-fehler="Synchronisation partagée : actuellement inaccessible. Les applications fonctionnent alors comme avant dans le même navigateur.">Synchronisation partagée : vérification …</p>'),
 ('<p class="status">About each application: <a href="customer-app.html">Customer App</a>', '<p class="status">À propos de chaque application : <a href="customer-app.html">Customer App</a>'),
 ('<p class="klein">All people, households, food ration cards and stock levels are fictional. Place name and postcode replaced for the demonstration by Sampletown and 12345. No real data.</p>', '<p class="klein">Toutes les personnes, tous les foyers, toutes les cartes de rationnement et tous les stocks sont fictifs. Nom de lieu et code postal remplacés pour la démonstration par Ville-Exemple et 12345. Aucune donnée réelle.</p>'),
 ('<p class="klein">For live operation, FoodAllo will be built to meet the requirements of the UK NIS Regulations 2018 and the forthcoming Cyber Security and Resilience legislation.</p>', '<p class="klein">Pour l’exploitation réelle, FoodAllo sera conçu selon les exigences de la directive NIS 2 et de la loi n° 2026-1234 du 23 décembre 2026 relative à la résilience des infrastructures critiques et au renforcement de la cybersécurité.</p>'),
 ('<a href="../">Language selection</a> · <a href="https://foodallo.github.io/foodallo-open-concept/">Rule and system description</a> · Page version: <span id="stand">–</span>', '<a href="../">Choix de la langue</a> · <a href="https://foodallo.github.io/foodallo-open-concept/">Règle et description du système</a> · Version de la page : <span id="stand">–</span>'),
]
GEMEINSAM = [
 ('<html lang="en-GB">', '<html lang="fr">'),
 ('<meta property="og:site_name" content="FoodAllo – Beta System" />', '<meta property="og:site_name" content="FoodAllo – Système bêta" />'),
 ('<div class="banner"><span>FoodAllo – Beta System · Demonstration with fictional data, not in use by any authority</span></div>', '<div class="banner"><span>FoodAllo – Système bêta · Démonstration avec des données fictives, utilisée par aucune autorité</span></div>'),
 ('aria-label="FoodAllo home page"', 'aria-label="Page d’accueil FoodAllo"'),
 ('<nav class="main" aria-label="Main navigation">', '<nav class="main" aria-label="Navigation principale">'),
 ('<a href="./">The system</a>\n', '<a href="./">Le système</a>\n'),
 ('<a href="https://foodallo.github.io/foodallo-open-concept/">Rule and system overview</a>\n', '<a href="https://foodallo.github.io/foodallo-open-concept/">Règle et vue d’ensemble du système</a>\n'),
 ('<p class="status">Demonstration with fictional data, not in use by any authority</p>', '<p class="status">Démonstration avec des données fictives, utilisée par aucune autorité</p>'),
 ('<h2>How it works</h2>', '<h2>Comment ça marche</h2>'),
 ('<h3>Try the demonstration</h3>', '<h3>Essayer la démonstration</h3>'),
 ('<p class="rule"><strong>The basic rule</strong><span class="formula">The allocation is the smallest of need, base quota and remaining stock.</span></p>', '<p class="rule"><strong>La règle de base</strong><span class="formula">L’attribution est la plus petite valeur entre le besoin, le quota de base et le stock restant.</span></p>'),
 ('<a class="btn secondary" href="./">← Back to the overall system</a>', '<a class="btn secondary" href="./">← Retour au système</a>'),
 ('<span>FoodAllo · Fair allocation of food and essential goods · for the common good</span>', '<span>FoodAllo · Répartition équitable des denrées alimentaires et des biens essentiels · pour le bien commun</span>'),
 ('<span><a href="./">The system</a> ·', '<span><a href="./">Le système</a> ·'),
 ('<a href="https://foodallo.github.io/foodallo-open-concept/">Rule and system overview</a> · <a href="https://x.com/food_allo"', '<a href="https://foodallo.github.io/foodallo-open-concept/">Règle et vue d’ensemble du système</a> · <a href="https://x.com/food_allo"'),
 ('All people, households, food ration cards and stock levels in the demonstration views are fictional. No partnership with the shops shown. Shop names and addresses: © OpenStreetMap contributors, data available under the Open Database License (ODbL), ',
  'Toutes les personnes, tous les foyers, toutes les cartes de rationnement et tous les stocks des vues de démonstration sont fictifs. Aucun partenariat avec les magasins affichés. Noms et adresses des magasins : fictifs, sur la base de données © contributeurs d’OpenStreetMap, disponibles sous Open Database License (ODbL), '),
 ('Place name and postcode replaced for the demonstration by Sampletown and 12345.', 'Nom de lieu et code postal remplacés pour la démonstration par Ville-Exemple et 12345.'),
]
SEITEN = {
 "customer-app.html": [
  ('<title>Customer App – FoodAllo – Beta System</title>', '<title>Customer App – FoodAllo – Système bêta</title>'),
  ('Customer App: registration, household food ration card and distribution points for residents.', 'Customer App : inscription, carte de rationnement du foyer et points de distribution pour les résidents.'),
  ('https://demo.foodallo.com/en/customer-app.html', 'https://demo.foodallo.com/fr/customer-app.html'),
  ('<meta property="og:title" content="Customer App – FoodAllo – Beta System" />', '<meta property="og:title" content="Customer App – FoodAllo – Système bêta" />'),
  ('<p class="kicker">Customer App · for residents</p>', '<p class="kicker">Customer App · pour les résidents</p>'),
  ('<h1>The household food ration card – on the phone.</h1>', '<h1>La carte de rationnement du foyer – sur le téléphone.</h1>'),
  ('<p class="lead">The Customer App shows how much a household can collect in the current week, what has already been collected and in which shops. It runs in the browser and can be added to the home screen like an app.</p>',
   '<p class="lead">La Customer App indique combien un foyer peut retirer pendant la semaine en cours, ce qui a déjà été retiré et dans quels magasins. Elle fonctionne dans le navigateur et peut être ajoutée à l’écran d’accueil comme une application.</p>'),
  ('<li><strong>Register</strong> – with registration number and PIN, or via the local authority.</li>', '<li><strong>S’inscrire</strong> – avec le numéro d’inscription et le code PIN, ou via la commune.</li>'),
  ('<li><strong>Wait for confirmation</strong> – the local authority checks the identity. Until then the app shows a waiting notice.</li>', '<li><strong>Attendre la confirmation</strong> – la commune vérifie l’identité. En attendant, l’application affiche un message d’attente.</li>'),
  ('<li><strong>See the food ration card</strong> – quantities for the whole household and one week (Monday to Sunday), plus “already collected” and “still available”.</li>', '<li><strong>Voir la carte de rationnement</strong> – quantités pour tout le foyer et pour une semaine (du lundi au dimanche), avec « déjà retiré » et « encore disponible ».</li>'),
  ('<li><strong>Collect</strong> – every confirmed person in the household can collect at any of the listed shops. The handout is booked in the shop, not in the app.</li>', '<li><strong>Retirer</strong> – chaque personne confirmée du foyer peut retirer dans n’importe lequel des magasins indiqués. La distribution est enregistrée au magasin, pas dans l’application.</li>'),
  ('<li><strong>Special cases</strong> – drinking water is issued additionally, as a drinking water ration card, only when a disruption of the water supply has been reported. Insulin is only available at a pharmacy against a valid prescription.</li>', '<li><strong>Cas particuliers</strong> – l’eau potable est attribuée en plus, sur une carte d’eau potable, uniquement lorsqu’une perturbation de l’approvisionnement en eau a été signalée. L’insuline n’est disponible qu’en pharmacie sur présentation d’une ordonnance valable.</li>'),
  ('<a class="btn primary" href="customer-app/">Open the Customer App</a>', '<a class="btn primary" href="customer-app/">Ouvrir la Customer App</a>'),
  ('<p>Test access without typing anything: on the sign-in screen, choose the demo household.</p>', '<p>Accès de test sans rien saisir : sur l’écran de connexion, choisissez le foyer de démonstration.</p>'),
  ('<p class="fine">The demonstration uses fictional data. Collections in shops are stored on the shared demo server and shown in the Customer App. There is no connection to a real population register.</p>', '<p class="fine">La démonstration utilise des données fictives. Les retraits en magasin sont enregistrés sur le serveur de démonstration partagé et affichés dans la Customer App. Il n’y a aucune connexion à un registre réel de la population.</p>'),
 ],
 "retail-app.html": [
  ('<title>Retail App – FoodAllo – Beta System</title>', '<title>Retail App – FoodAllo – Système bêta</title>'),
  ('Retail App: handout at the till, paper food ration card, receipt, goods received and stock for shops and pharmacies.', 'Retail App : distribution en caisse, carte de rationnement papier, reçu, réception de marchandises et stock pour les magasins et les pharmacies.'),
  ('https://demo.foodallo.com/en/retail-app.html', 'https://demo.foodallo.com/fr/retail-app.html'),
  ('<meta property="og:title" content="Retail App – FoodAllo – Beta System" />', '<meta property="og:title" content="Retail App – FoodAllo – Système bêta" />'),
  ('<p class="kicker">Retail App · for shops and pharmacies</p>', '<p class="kicker">Retail App · pour les magasins et les pharmacies</p>'),
  ('<h1>Hand out and report stock – at the till.</h1>', '<h1>Distribuer et déclarer le stock – à la caisse.</h1>'),
  ('<p class="lead">The Retail App books every handout against the food ration card (digital or on paper) and against the shop&#x27;s stock. More than the remaining quantity cannot be handed out. One task per screen, large buttons for the phone.</p>', '<p class="lead">La Retail App enregistre chaque distribution sur la carte de rationnement (numérique ou papier) et sur le stock du magasin. Il est impossible de remettre plus que la quantité restante. Une tâche par écran, de grands boutons pour le téléphone.</p>'),
  ('<li><strong>Start a shift</strong> – choose the distribution point.</li>', '<li><strong>Commencer le service</strong> – choisir le point de distribution.</li>'),
  ('<li><strong>Capture the food ration card</strong> – scan the code from the Customer App or enter the number of the paper food ration card.</li>', '<li><strong>Saisir la carte de rationnement</strong> – scanner le code de la Customer App ou saisir le numéro de la carte de rationnement papier.</li>'),
  ('<li><strong>Who is collecting?</strong> – check the ID and choose the person collecting. Persons who are not confirmed are turned away.</li>', '<li><strong>Qui effectue le retrait ?</strong> – vérifier la pièce d’identité et choisir la personne qui retire. Les personnes non confirmées sont refusées.</li>'),
  ('<li><strong>Handout</strong> – for each item the app shows how much is still available, limited by the food ration card balance and the stock. Everything is booked together.</li>', '<li><strong>Distribution</strong> – pour chaque article, l’application indique ce qui reste disponible, limité par le solde de la carte de rationnement et par le stock. Tout est enregistré en une fois.</li>'),
  ('<li><strong>Receipt</strong> – with items, quantities and what remains open this week; printing is possible.</li>', '<li><strong>Reçu</strong> – avec les articles, les quantités et ce qui reste disponible cette semaine ; impression possible.</li>'),
  ('<li><strong>Stock</strong> – book goods received with the delivery note, count and correct the stock, review and cancel the day’s bookings.</li>', '<li><strong>Stock</strong> – enregistrer les réceptions avec le bon de livraison, compter et corriger le stock, consulter et annuler les opérations du jour.</li>'),
  ('<li><strong>Pharmacy</strong> – insulin only against a valid prescription and a checked ID.</li>', '<li><strong>Pharmacie</strong> – insuline uniquement sur ordonnance valable et après vérification de la pièce d’identité.</li>'),
  ('<a class="btn primary" href="retail-app/">Open the Retail App</a>', '<a class="btn primary" href="retail-app/">Ouvrir la Retail App</a>'),
  ('<p>Test access in the app: open the test mode in the settings and load the test data.</p>', '<p>Accès de test dans l’application : ouvrez le mode test dans les paramètres et chargez les données de test.</p>'),
  ('<p class="fine">The Retail App books handouts onto the shared demo server (fictional data). The Customer App and the Desktop read this data.</p>', '<p class="fine">La Retail App enregistre les distributions sur le serveur de démonstration partagé (données fictives). La Customer App et le Desktop lisent ces données.</p>'),
 ],
 "desktop.html": [
  ('<title>Desktop – FoodAllo – Beta System</title>', '<title>Desktop – FoodAllo – Système bêta</title>'),
  ('Desktop: identity checks, paper food ration cards and the stock and handout overview for local, district, regional and national authorities.', 'Desktop : vérifications d’identité, cartes de rationnement papier et vue d’ensemble des stocks et des distributions pour les autorités communales, départementales, régionales et nationales.'),
  ('https://demo.foodallo.com/en/desktop.html', 'https://demo.foodallo.com/fr/desktop.html'),
  ('<meta property="og:title" content="Desktop – FoodAllo – Beta System" />', '<meta property="og:title" content="Desktop – FoodAllo – Système bêta" />'),
  ('<p class="kicker">Desktop · for local, district, regional and national authorities</p>', '<p class="kicker">Desktop · pour les autorités communales, départementales, régionales et nationales</p>'),
  ('<h1>Confirm, print food ration cards, keep the overview.</h1>', '<h1>Confirmer, imprimer les cartes de rationnement, garder la vue d’ensemble.</h1>'),
  ('<p class="lead">The Desktop is the specialist application for administration. The local authority confirms registrations and prints paper food ration cards. District, regional and national levels see the stock and handout overview for their level – as totals only.</p>', '<p class="lead">Le Desktop est l’application métier de l’administration. La commune confirme les inscriptions et imprime les cartes de rationnement papier. Les niveaux départemental, régional et national voient la vue d’ensemble des stocks et des distributions de leur niveau – uniquement sous forme de totaux.</p>'),
  ('<li><strong>Sign in</strong> – choose the office and the workstation.</li>', '<li><strong>Se connecter</strong> – choisir l’autorité et le poste de travail.</li>'),
  ('<li><strong>Check identity</strong> – compare applications from the Customer App with the population register, confirm them or reject them with a reason.</li>', '<li><strong>Vérifier l’identité</strong> – comparer les demandes de la Customer App avec le registre de la population, les confirmer ou les refuser avec un motif.</li>'),
  ('<li><strong>Registration at the counter</strong> – people without a smartphone are registered directly at the counter.</li>', '<li><strong>Enregistrement au guichet</strong> – les personnes sans smartphone sont enregistrées directement au guichet.</li>'),
  ('<li><strong>Print food ration cards</strong> – one food ration card per household in A4 or A6 format; during a disruption of the water supply, a separate drinking water ration card.</li>', '<li><strong>Imprimer les cartes de rationnement</strong> – une carte par foyer au format A4 ou A6 ; en cas de perturbation de l’approvisionnement en eau, une carte d’eau potable distincte.</li>'),
  ('<li><strong>Stock and handout overview</strong> – handouts, stock and days of supply per item, supply disruptions and distribution points – from the district level upwards totals only; numbers below 5 are not shown.</li>', '<li><strong>Vue d’ensemble des stocks et des distributions</strong> – distributions, stocks et jours d’autonomie par article, perturbations de l’approvisionnement et points de distribution – à partir du niveau départemental uniquement des totaux ; les effectifs inférieurs à 5 ne sont pas affichés.</li>'),
  ('<a class="btn primary" href="desktop/">Open the Desktop</a>', '<a class="btn primary" href="desktop/">Ouvrir le Desktop</a>'),
  ('<p>To try it: choose an office and a workstation; no password is needed in the demonstration.</p>', '<p>Pour essayer : choisissez une autorité et un poste de travail ; aucun mot de passe n’est nécessaire dans la démonstration.</p>'),
  ('<p class="fine">The Desktop runs in the browser and reads the shared synchronisation on the demo server (fictional data).</p>', '<p class="fine">Le Desktop fonctionne dans le navigateur et lit la synchronisation partagée du serveur de démonstration (données fictives).</p>'),
 ],
}
# Install section (PWA button, Android APK, iPhone instructions): blocks come from tools/apk-android/installblock.py (English source -> own language)
sys.path.insert(0, os.path.join(ROOT, "tools", "apk-android"))
import installblock as IB
for _a, _n in (("customer", "customer-app.html"), ("retail", "retail-app.html")): SEITEN[_n].append((IB.erklaerblock("en", _a), IB.erklaerblock("fr", _a)))
INDEX.append((IB.startzeile("en"), IB.startzeile("fr")))
os.makedirs(FR, exist_ok=True)
s = open(os.path.join(EN, "index.html"), encoding="utf-8").read()
s = ersetze("index.html", ersetze("index.html", s, SPRACHE), INDEX)
open(os.path.join(FR, "index.html"), "w", encoding="utf-8").write(s)
for name, paare in SEITEN.items():
    t = open(os.path.join(EN, name), encoding="utf-8").read()
    t = ersetze(name, ersetze(name, t, paare), GEMEINSAM)
    open(os.path.join(FR, name), "w", encoding="utf-8").write(t)
shutil.copy(os.path.join(EN, "start.js"), os.path.join(FR, "start.js"))
for f in FEHLER: print("FEHLER", f)
print("== /fr/-Seiten gebaut" if not FEHLER else "== mit Fehlern")
