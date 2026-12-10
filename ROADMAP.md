# The Ton-Ups · feuille de route v3

Projet : exposition virtuelle interactive pour le module d'anglais (BUT MMI, IUT de Troyes), d'après
« The Ton-Ups » de Bill Osgerby (Museum of Youth Culture). Le site est en anglais, pensé d'abord pour
ordinateur (souris + clavier), utilisable sur mobile.

Règles qui ne bougent pas :
- pas de déploiement ni de push sans que tu aies testé la version locale et donné ton accord ;
- commits avec l'adresse noreply GitHub uniquement ;
- Route 66 Rewind cité comme inspiration dans les mentions légales, rien de plus ;
- chaque affirmation historique a une source ; ce qui n'est pas vérifiable n'est pas affirmé.

---

## 1. La trame (validée)

| # | Lieu réel | Route | Salle / média |
|---|---|---|---|
| 1 | Ace Cafe, Stonebridge | A406 North Circular | The Café · lieu |
| 2 | Busy Bee, Watford Bypass (arrivée du record-racing, environ 12 miles) | A41 | The Jukebox · musique enregistrée |
| 3 | Lewis Leathers, Great Portland Street | Centre de Londres | The Jacket · le vêtement comme objet |
| 4 | The 59 Club, Hackney Wick | Est de Londres | The Photograph · photographie documentaire |
| 5 | Salt Box, Biggin Hill | A233, Kent | The Machine · objet customisé |
| 6 | Chelsea Bridge, le samedi soir | Embankment | The Memory · histoire orale (Dick Bennett) |
| 7 | Clacton, Pâques 1964 | Essex | The Press · presse et actualités filmées |
| 8 | Retour à l'Ace Cafe aujourd'hui | A406 | The Screen · cinéma et héritage |

Chaque arrêt = un lieu aujourd'hui (Street View) + ce lieu dans les années 60 (archive) + une salle.
Chaque trajet = la vraie route, roulée sur une carte, avec la moto en 3D.

---

## 2. Audit de la v2 (ce qui ne va pas)

### Son
- S1. Moteur synthétisé (dent de scie + carré + distorsion) : timbre de jouet, bourdonnement.
- S2. Ralenti qui tourne en continu à chaque arrêt, pendant qu'on lit : fatigant.
- S3. Aucun son d'ambiance, pas de vent, pas de freinage, pas de passage de vitesse, pas de démarrage crédible.
- S4. Seulement on/off, pas de volume.

### Visuel
- V1. Le HUD reprend la mise en page de Route 66 Rewind ; les panneaux verts se lisent comme des panneaux
  d'autoroute américains. Aucune culture matérielle britannique des années 60 n'est utilisée.
- V2. Le cockpit est une photo détourée collée sur Street View : bords olive, pas de guidon, ne bouge pas,
  cache la vue, et n'a aucun sens quand on regarde la carte de haut.
- V3. La carte du trajet ressemble à une appli GPS sombre : un point sur des traits fins, beaucoup de noir,
  aucune sensation de vitesse.
- V4. Images répétées : la même photo dans l'intro, le REWIND et la salle 1 ; pour 6 arrêts sur 8,
  l'image du REWIND est aussi celle de la salle.
- V5. L'interface de Street View (adresse, boutons, libellés Google en français) se mélange au HUD.
- V6. Typographie de gabarit (Libre Franklin) et textes du HUD trop petits sur un écran de 1440 px.
- V7. Les 8 salles ont exactement la même mise en page (image à gauche, texte à droite) : 8 fois la même expérience.
- V8. Intro = une photo fixe et du texte. Pas d'accroche, pas de mouvement.
- V9. Trop de blocs à l'écran en même temps à chaque arrêt (7 éléments + l'UI Google).

### Interaction
- I1. Carte non interactive : impossible de tourner la caméra, de regarder autour, de zoomer. Le trajet est passif.
- I2. REWIND est un simple interrupteur, sans geste ni découverte.
- I3. Dans les salles on ne fait que lancer des vidéos ou cliquer des numéros : rien de propre au média étudié.
- I4. Aucune progression, rien à collectionner, pas de bilan à la fin.
- I5. Le PC est sous-exploité : pas de survol riche, pas de curseur contextuel, raccourcis à peine visibles.
- I6. « Taking the quick way » (saut entre arrêts non voisins) casse la logique du trajet.

### Contenu
- C1. À Clacton on montrait une vignette d'actualités de 1962 tournée ailleurs, alors que le musée possède une
  vraie photo du 59 Club en balade à Clacton (archive Dick Bennett, DB0002).
- C2. La citation de Dick Bennett était coupée. Version complète : il raconte qu'on quittait le club le samedi
  pour foncer jusqu'à Chelsea Bridge. C'est exactement l'arrêt 6.
- C3. Affirmations non sourcées sur Lewis Leathers (« devenu Lewis Leathers dans les années 60 », « surplus RAF »).
- C4. Faits sourcés absents : l'Ace ouvert 24 h/24, jusqu'à mille motos un soir chargé, le parcours de
  record-racing de 3,5 miles, la BSA Gold Star (1954), le crédit (hire purchase), les blousons Barbour et Trailmaster,
  les autres cafés (The Nightingale, Johnson's sur l'A20), Clacton en mars 1964.
- C5. Salle « presse » sans aucun journal.
- C6. « Bernie Britton, club fondé en mars 1961 » au Salt Box : introuvable dans une source, retiré.
- C7. Les textes sont corrects mais génériques ; chaque salle doit poser une vraie question.

### Code
- T1. main.js fait tout (état, HUD, trajet, salles) : difficile à faire évoluer.
- T2. model-viewer (1 Mo) chargé pour un modèle qui n'existe pas.
- T3. Les liens directs vers Wikimedia dépendent de tailles de vignette précises (une a déjà cassé).
- T4. Les iframes Street View sont lourdes ; pas de préconnexion.

---

## 3. Direction artistique : « Night run, 1960s Britain »

Point de départ : les objets que les rockers avaient vraiment sous les yeux, pas un style d'appli.

- Panneaux : le poteau indicateur britannique (fingerpost : bras blancs, lettres noires en capitales, distances
  en miles avec fractions) remplace le panneau vert « NEXT ». La plaque de rue londonienne en émail (blanche,
  lettres noires, code postal en rouge : NW10, W1, E9) remplace la pancarte du lieu.
- Arrêt = plaque commémorative ronde, façon plaque bleue (sans logo English Heritage) : elle dit pourquoi
  le lieu compte et ouvre la salle.
- Progression = carte en bande, à la manière des cartes routières en bande britanniques (Ogilby, cartes de route AA) :
  une bande de papier verticale avec les 8 arrêts et les numéros de routes.
- Matières : émail, chrome, cuir noir, papier journal, tirage photo, acétate de film.
- Couleurs : encre de nuit, crème émail, rouge boîte aux lettres, ambre des lampadaires au sodium.
- Typo : condensée de type affiche bois pour les titres, serif anglaise classique (Caslon) pour les textes du
  musée, grotesque condensée pour la signalétique, machine à écrire pour les cotes d'archive.
- Mouvement : tout répond à la souris (survol, inclinaison, lumière), avec un curseur contextuel sur PC
  (« DRAG TO LOOK », « RIDE », « ENTER »).

---

## 4. Le trajet entre deux arrêts

Concept : on conduit soi-même la moto, une Triton modélisée en 3D, sur la vraie route.

| Élément | Technique |
|---|---|
| Moto 3D (Triton : cadre Featherbed, bicylindre Triumph, réservoir, bracelets, échappements, compteurs Smiths) | three.js, géométrie procédurale (Lathe, Tube, Extrude), matériaux PBR (chrome, peinture vernie, caoutchouc), reflets RoomEnvironment |
| Carte routière des années 60 éclairée par le phare | MapLibre GL, style « papier » maison (routes A rouges, routes B ocre, eau bleu-gris, bois verts) + halo de phare et nuit en surimpression |
| Caméra libre | glisser à la souris pour tourner autour de la moto, molette pour zoomer, touche C pour changer de caméra : poursuite, vue pilote (cockpit 3D avec aiguilles), vue haute |
| Pilotage | ↑ / W / Espace accélérer, ↓ / S freiner ; sans rien toucher la moto roule à vitesse de croisière ; Échap pour passer |
| Moto vivante | inclinaison dans les virages, roues qui tournent, cône de phare, secousse à l'accélération |
| Notes au bord de la route | vrais panneaux posés sur la carte (marqueurs MapLibre) qui apparaissent quand on s'approche ; clic pour lire |
| Arrivée | freinage, la caméra descend au niveau de la rue, ouverture en iris depuis le phare vers Street View |
| Course au disque (trajet 1) | un 45 tours tourne en haut de l'écran : faire le parcours avant la fin du morceau |

---

## 5. Les arrêts : maintenant / avant

- Street View plein écran (le lieu aujourd'hui), on peut regarder autour.
- REWIND devient un geste : on fait glisser un bord de pellicule (avec perforations) à travers l'écran.
  L'image d'archive apparaît derrière, et le compteur d'années défile de 2026 aux années 60.
  Au clavier : touche R, avec la même animation.
- L'image d'archive de l'arrêt est différente de celle de la salle (fin des doublons).
- Technique : GSAP Draggable + Inertia, clip-path, grain de film en CSS, curseur contextuel.

---

## 6. Les salles : concept, interaction, technique

### 1. The Café (Ace Cafe) · lieu
- Question : à quoi sert un café quand on a 17 ans et une moto ?
- Interaction : « A night at the Ace ». On tourne l'aiguille d'une horloge de 18 h à 6 h. La photo d'archive
  passe du crépuscule à la nuit, un compteur de motos devant le café monte jusqu'à environ mille un soir chargé,
  et à minuit le parcours de record-racing de 3,5 miles se dessine sur un plan.
- Technique : GSAP Draggable (rotation + inertie), SVG pour l'horloge et le plan, filtres CSS pour l'heure,
  canvas pour les phares qui circulent.
- Sources : Osgerby (24 h/24, mille motos, courses après minuit, parcours de 3,5 miles).

### 2. The Jukebox (Busy Bee) · musique enregistrée
- Question : comment un disque de deux minutes devient un chronomètre ?
- Interaction : un présentoir de quatre 45 tours en 3D. Au survol, un disque sort ; au clic, il se pose sur la
  platine, tourne à 45 tours/minute et le bras se pose. Le clip officiel YouTube se lance à côté. Un calculateur
  « record race » donne la vitesse moyenne qu'il fallait pour boucler 3,5 miles avant la fin du morceau
  (environ 100 mph : « the ton »).
- Technique : three.js (disques procéduraux avec sillons en shader, étiquettes en texture canvas), GSAP pour
  la mécanique, API YouTube embed (nocookie).
- Sources : Osgerby (record-racing, Elvis, Cochran, Vincent), durées des morceaux.

### 3. The Jacket (Lewis Leathers) · le vêtement comme objet
- Question : comment un blouson fabriqué en série devient une biographie ?
- Interaction (v4, 2026-12-03) : cinq vrais blousons photographiés, des années 1960 à 2014 (Brian the Rocker,
  Wot! No bike?, un dos du Fifty Nine Club vers 1970, la Rockers Reunion 2014, le « Pin-up man » de Goodwood).
  Chaque photo est un tirage accroché sous une lampe, en 3D : le porteur est détouré (rembg) et se détache du
  tirage, chaque badge, slogan ou clou est détouré selon son contour. Au survol, le badge se soulève du cuir
  avec son ombre (ou s'éclaire s'il est peint) ; au clic, il vole jusqu'au cartel qui le lit (zoom net + texte).
  Les notes se débloquent par thème : club, lieu, slogan, indice de date. Le blouson choisi est porté par le
  motard sur la carte (patch rond).
- Technique : CSS 3D (perspective, preserve-3d, translateZ compensé par scale pour l'alignement au repos),
  formes de clic SVG tracées sur les photos, GSAP pour le vol, canvas 2D pour le patch.
  Assets : `tools/jackets/make_jackets.py` + `jackets_spec.py` (rembg isnet-general-use, PIL).
- Sources : Osgerby ; photos Flickr CC (REDMAXSPEEDSHOP.COM CC BY-SA 2.0, Leo Herbert CC BY-NC-SA 2.0) ;
  trois photos du dossier Canva (sources à confirmer). Exclues : images Alamy et Fine Art America (filigranes).

### 4. The Photograph (The 59 Club) · photographie documentaire
- Question : qui tient l'appareil, et qu'est-ce que ça change ?
- Interaction : une chambre noire. Sous la lumière rouge, on agite le tirage dans le bac et l'image apparaît.
  Puis une planche contact des archives du club : on choisit les vues à la loupe. Pour finir, on compare
  le regard de l'intérieur (le club) et celui de l'extérieur (la presse).
- Technique : WebGL (shader de révélation chimique avec bruit), loupe qui suit le curseur, GSAP.
- Sources : archive du 59 Club, Museum of Youth Culture.

### 5. The Machine (Salt Box) · objet customisé
- Question : pourquoi transformer sa moto ?
- Interaction : un garage en 3D. On part d'une moto d'origine et on la transforme étape par étape : moteur Triumph
  dans un cadre Norton Featherbed, guidon bracelet, réservoir de course, échappements relevés, selle de course.
  Vue éclatée, points cliquables, rotation libre. À la fin on la démarre : est-ce qu'elle fait le ton ?
- Technique : three.js (même modèle que pour le trajet, pièces animées avec GSAP), OrbitControls, raycasting,
  son moteur.
- Sources : Osgerby (Triton, café racer, BSA Gold Star 1954, « the ton »).

### 6. The Memory (Chelsea Bridge) · histoire orale
- Question : que garde la mémoire, que perd-elle ?
- Interaction : un magnétophone à bandes. On lance la bande et le témoignage de Dick Bennett s'écrit au rythme
  des bobines. À côté, une photo souvenir floutée comme un souvenir lointain : on la « fait revenir » en passant
  la souris dessus, mais elle s'efface de nouveau.
- Technique : WebGL (shader de dissolution piloté par la souris), SVG + GSAP pour les bobines, texte synchronisé.
- Sources : citation complète de Dick Bennett (Museum of Youth Culture).

### 7. The Press (Clacton, Easter 1964) · presse et actualités filmées
- Question : qui raconte l'histoire ?
- Interaction : une table de rédaction. À partir des mêmes faits, on compose sa une en choisissant les mots
  (« scuffles » ou « riot », « youngsters » ou « wild ones »…) et la une change de ton sous nos yeux. Ensuite :
  la vraie photo du 59 Club à Clacton (vue de l'intérieur), l'actualité filmée, et l'analyse de Stanley Cohen
  (« moral panic »).
- Technique : composition typographique en CSS (papier journal), trame de points en canvas sur la photo,
  GSAP Flip pour les mots qui se placent, API YouTube embed.
- Sources : Osgerby (mars 1964), Cohen (1972). Les titres de presse exacts ne sont cités que s'ils sont vérifiés.

### 8. The Screen (retour à l'Ace) · cinéma et héritage
- Question : le mythe ou la réalité ?
- Interaction : une cabine de projection. On choisit une bobine : The Wild One (1953, interdit en Grande-Bretagne
  jusqu'en 1968) ou The Leather Boys (1964, tourné en partie à l'Ace). Le faisceau du projecteur s'allume avec la
  poussière qui danse, puis la bande-annonce se lance. Ensuite, une frise qu'on fait défiler : fermeture de l'Ace
  en 1969, réunion de 1994, réouverture en 1997 puis 2001.
- Final : ton blouson avec tous les badges gagnés, et le bilan du trajet (miles, vitesse max, temps de la course au disque).
- Technique : three.js ou canvas (faisceau et particules), grain et scintillement de film, GSAP Draggable pour la frise.

### Fil rouge : les badges
Chaque salle visitée donne un badge (insigne émaillé ou écusson brodé) qui est cousu sur ton blouson.
Le blouson s'ouvre à tout moment ; il est complet à l'arrivée.

---

## 7. Son

- Moteur : vrais enregistrements (Wikimedia Commons, CC BY / domaine public) mis en boucle ; leur hauteur suit
  le régime. Plus le vent (bruit filtré qui monte avec la vitesse), les passages de vitesse, le freinage et le
  démarrage au kick. Repli possible : modèle physique à guides d'onde (engine-sound-generator, MIT).
- Silence moteur aux arrêts : ambiance de rue légère, et grésillement de vinyle pendant le REWIND.
- Réglage du volume, coupure instantanée, son atténué dans les salles quand une vidéo joue.

---

## 8. Outils

- three.js (3D), GSAP 3 avec Draggable, InertiaPlugin, Flip et SplitText (gratuits depuis 2025),
  MapLibre GL (carte), Web Audio (son), Vite (build).
- Références consultées : cloudai-x/threejs-skills et freshtechbro/claudedesignskills (bonnes pratiques three.js,
  post-traitement, performances), Antonio-R1/engine-sound-generator (synthèse moteur, MIT).

---

## 9. Étapes

Règle depuis le 9 décembre : toute la 3D vient de Tripo (ton compte) ; Blender sert seulement à nettoyer et alléger.
Chaque interface part d'une maquette générée dans Tripo, et l'interface construite doit suivre cette maquette.
Les maquettes donnent la mise en page, jamais les faits ni les citations.

1. [x] Audit et feuille de route
2. [x] Trajet sur la carte, HUD, son, REWIND, transitions
3. [x] Salles 1 Café, 2 Jukebox, 3 Blouson (version actuelle)
4. [x] Salle 5 Machine : Triton de Tripo en pièces, lumière de nuit ; garage refait avec les meubles Tripo (`tools/blender/garage.py`, sources dans `assets/tripo/`)
5. [x] Récupérer de Tripo le scooter, le magnétophone et la télé (déjà générés)
6. [x] Refaire la 3D faite à la main avec Tripo :
   - la moto et le pilote du trajet : `models/rider.glb`, roues séparées par `tools/blender/rider_parts.py` ;
   - le juke-box de la salle 2 : `models/jukebox.glb` (seul le disque 45 tours reste dessiné en code, ses étiquettes viennent des données).
7. [x] Salle 6 Mémoire, salle 7 Presse, salle 8 Écran, chacune d'après sa maquette (`design/mockups/`)
8. [ ] Salle 4 Photo : maquette, puis construction
9. [ ] Maquettes Tripo pour l'accueil, le HUD et les salles 1 à 3, puis retouches pour les suivre
10. [ ] Intro et final : le blouson avec les badges et le bilan du trajet
11. [ ] Contenus sourcés et mentions légales (Tripo, Poly Haven, Commons)
12. [ ] Tests : PC de 1280 à 1920 px, mobile, mouvement réduit, clavier, build de production ; ensuite ton test et ton accord
