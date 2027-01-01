# Changelog

Toutes les modifications notables de **My Heroes** sont documentées dans ce fichier.

Le format s'inspire de [Keep a Changelog](https://keepachangelog.com/fr/1.0.0/),
et le projet suit le [versionnage sémantique](https://semver.org/lang/fr/).

## [Non publié]

## [1.6.0] - Non publié

Invitez vos amis par Internet avec un simple lien.

### Ajouté

- **Jouer par Internet** — l'application Windows donne un lien à envoyer à vos
  amis. Ils jouent dans leur navigateur, sans rien installer, et vous n'avez
  rien à régler sur votre box. La partie reste sur votre PC, et l'accès se
  referme quand vous quittez le jeu.
- **Lien direct** — sans passerelle, ou par choix, vos amis entrent directement
  sur votre PC avec My Heroes installé. La connexion est chiffrée.
- **Ouvrir dans l'application Windows** — un ami passe de son navigateur à
  l'application en gardant sa place.

### Modifié

- **Nouvelle partie** — sous Windows, le jeu propose Solo, Même réseau ou Par
  Internet.

### Corrigé

- **Passage au jour suivant** — revenus, déplacements et croissance de la semaine
  sont enregistrés ensemble. En cas de panne, le jour ne change pas à moitié :
  vous pouvez terminer votre tour à nouveau.
- **Erreurs serveur sous Windows** — sur certains PC, des actions échouaient au
  hasard, car le jeu et sa base de données ne pouvaient plus ouvrir de connexion.
- **Pseudo effacé** — un ami qui tapait son pseudo avant la fin du chargement de la
  page d'invitation le voyait disparaître.

## [1.5.1] - 2026-12-31

Corrections des sièges, des combats et des parties à plusieurs, et mises à jour
de sécurité.

### Corrigé

- **Châteaux ennemis** — la garnison d'un château de joueur le défend : il faut
  la battre pour le capturer. Elle était ignorée, puis donnée au vainqueur.
- **Troupes en plein combat** — un héros ou une garnison qui se bat ne peut plus
  échanger, recruter ou améliorer ses troupes. Cela permettait de les dupliquer.
- **Actions simultanées** — deux actions envoyées en même temps ne s'effacent plus.
- **Abandon** — quand un joueur abandonne, les autres jouent bien leur tour.

### Sécurité

- Les commandes de développement sont refusées aux comptes sans mode dieu.
- Les réponses à la création et au lancement d'une partie ne révèlent plus le
  Graal ni les armées adverses.
- Next.js 16.5.3 et bibliothèques à jour : plus aucune faille connue
  dans les dépendances livrées.

## [1.5.0] - 2026-12-27

My Heroes s'installe sur Windows et se joue sans serveur, avec une campagne
solo, des quêtes et des héros plus variés.

### Ajouté

- **Application Windows** — un installateur unique, sans rien d'autre à
  installer. Les parties et les sauvegardes restent sur le PC.
- **Solo ou multijoueur** — le choix se fait en créant la partie. En solo elle
  commence tout de suite ; à plusieurs, la salle d'attente affiche le lien à
  envoyer. À distance, il faut un réseau privé comme Tailscale.
- **Campagne solo** — « La Couronne brisée », six missions à gagner dans
  l'ordre, avec une histoire, un objectif propre à chacune et un bonus de
  départ au choix. Bouton « Campagne » sur l'accueil.
- **Quêtes** — les huttes d'érudit confient une quête (niveau, ressources,
  artefact, monstre à vaincre ou mines) et la récompensent. Chaque joueur en a
  une près de chez lui ; le menu ouvre le journal des quêtes.
- **Ensembles d'artefacts** — les quatre ensembles donnent un bonus dès deux
  pièces portées, puis d'autres paliers.
- **Niveau de l'ordinateur** — Facile, Normal ou Difficile à la création de la
  partie. En Difficile, l'ordinateur est plus agressif et reçoit 25 % de
  revenus et de créatures en plus.
- **Spécialités des héros** — chaque spécialité a maintenant un effet en jeu :
  compétence d'un rang de plus, créatures renforcées, sort plus puissant et
  connu dès le recrutement, ressource quotidienne ou baliste de départ.
- **Apprentissage et Érudit** — Apprentissage donne 5, 10 ou 15 % d'expérience
  en plus ; un Érudit échange des sorts avec le héros qu'il rencontre.
- **Événements de semaine** — à partir de la deuxième semaine : croissance,
  or, mines, mouvement ou mana, selon la semaine.
- **Rappel de fin de tour** — le jeu prévient si un héros peut encore bouger ;
  le rappel se désactive dans les options.
- **Sons de combat** — marche, vol, coup, tir, sort, mur touché et troupe
  vaincue ont chacun leur son.

### Modifié

- **Carte vivante** — la mer ondule et l'écume lèche les rives ; la roue des
  moulins, la lame de la scierie et le vortex des portails tournent. Les
  drapeaux claquent au vent, les torches et les fenêtres vacillent, les cristaux
  et les runes luisent. Braises sur la lave, flocons sur la neige, lucioles au
  marais, papillons dans les prés, poissons qui sautent, mouettes au large.
- **Bords du monde et lave** — la mer tombe en cascade au bord de la carte ; la
  lave coule entre ses plaques.
- **Bâtiments habités** — duels dans l'arène, soldats au camp de mercenaires,
  mineurs, promeneurs, télescopes qui pivotent ; chaque habitation a son
  animation. Ces bâtiments sont plus grands sur la carte et gardent leurs
  proportions.
- **Grandes cartes plus fluides** — seul ce qui est à l'écran est dessiné. Sur
  un PC lent, le jeu ne coupe plus les animations aussi vite.
- **Créatures animées** — les créatures de toutes les factions marchent ou
  volent, frappent ou tirent, encaissent et tombent vraiment en combat.
- **Combats plus lisibles** — les dégâts et les pertes s'affichent ; neige,
  braises, pollen ou poussière passent selon le terrain.
- **Licence** — jouer et partager l'installateur est permis, gratuitement.
- **Tours de l'ordinateur plus rapides** — le jeu ne marque plus de pause que
  pour les actions visibles par un joueur, et recharge beaucoup moins de
  données. Les décisions de l'ordinateur sont les mêmes.
- **Décors de combat** — montagnes, arbres et ville du fond utilisent les
  images de la carte, selon le terrain.
- **Ordre de jeu en combat** — à vitesse égale, l'ordre est tiré à chaque tour ;
  l'attaquant ne joue plus toujours en premier.

### Corrigé

- **Combat bloqué** — une troupe de l'ordinateur pouvait attendre sans fin son
  tour, et le combat ne se terminait plus.
- **Attaque au corps à corps** — son animation ne se jouait jamais.
- **Déplacement en combat** — une troupe attendait plus d'une seconde avant de
  partir, et pouvait passer sous les cases.

## [1.4.1] - 2026-08-17

Correctif de compatibilité du sitemap avec le processeur Google Search Console.

### Corrigé

- **Sitemap Google fiabilisé** — `/sitemap.xml` est désormais une réponse XML
  minimale à longueur explicite, sans transfert segmenté. Les 23 URL publiques
  restent inchangées, tandis que les champs facultatifs ignorés par Google ont
  été retirés afin de réduire les causes possibles d'échec de lecture.
- **Test de transport SEO** — Playwright vérifie désormais la longueur de la
  réponse et l'absence de transfert `chunked`, en plus du contenu du sitemap.

## [1.4.0] - 2026-08-16

Vitrine publique, métadonnées canoniques et surfaces d'indexation prêtes pour
Google Search Console.

### Ajouté

- **Vitrine publique bilingue** — la racine affiche désormais une présentation
  responsive du jeu avec appels à l'action, fonctionnalités, galerie de
  captures accessible, accès au guide et liens communautaires.
- **Données structurées** — la page d'accueil publie un JSON-LD factuel
  `VideoGame` et `WebSite`, ainsi que ses métadonnées Open Graph et Twitter.
- **Robots et sitemap** — `/robots.txt` référence `/sitemap.xml`, qui contient
  exactement les 23 pages publiques canoniques de la vitrine et du guide.
- **Tests SEO Playwright** — couverture des codes HTTP, contenus de la vitrine,
  canoniques, `noindex`, robots, sitemap et affichage mobile à 390 px.

### Modifié

- **Canoniques du guide** — chaque page éditoriale et chaque faction publie
  désormais sa propre URL absolue au lieu d'hériter de la racine.
- **Exclusion des écrans privés** — authentification, tableau de bord, parties
  et outils de développement sont marqués `noindex, nofollow`; la recherche
  interne du guide est marquée `noindex, follow`.
- **Origine publique centralisée** — priorité à `APP_PUBLIC_URL`, puis aux
  variables publiques existantes, avec `https://myheroes.nthstudio.eu` comme
  valeur de repli.

## [1.3.4] - 2026-07-10

Contrôle administrateur du mode invité et garde-fous de déploiement pour les
connexions anonymes Supabase.

### Ajouté

- **Option admin utilisateurs anonymes** — le tableau de bord d'administration
  propose désormais un interrupteur « Autoriser les utilisateurs anonymes ».
  Lorsqu'il est désactivé, le bouton « Essayer sans compte » est bloqué et la
  route serveur refuse la création de profils invités.
- **Réglages applicatifs persistants** — ajout de la table `app_settings`, mise
  à jour de `supabase/schema.sql` et migration incrémentale pour conserver ce
  paramètre entre les redéploiements.
- **Script VPS Supabase Auth** — ajout d'un script opérationnel pour activer les
  variables GoTrue nécessaires aux connexions anonymes sur un stack Supabase
  auto-hébergé.

### Corrigé

- **Erreur invité plus lisible** — si Supabase Auth refuse encore les connexions
  anonymes, l'écran de connexion affiche un message explicite au lieu de
  remonter directement l'erreur brute `Anonymous sign-ins are disabled`.

## [1.3.3] - 2026-07-10

Mode invité sans création de compte, parties temporaires auto-nettoyées et page
d'accueil réorganisée pour rester entièrement visible sur un écran desktop.

### Ajouté

- **Essayer sans compte** — la page de connexion propose désormais un pseudo et
  un bouton « Essayer ». Une session Supabase anonyme est créée et la fenêtre
  « Créer une partie » s'ouvre automatiquement. Les invités peuvent rejoindre
  les parties des comptes permanents et jouer ensemble normalement.
- **Parties temporaires** — une partie créée par un invité est identifiée dans le
  tableau de bord, les parties ouvertes et le lobby. La présence est suivie par
  onglet avec un heartbeat toutes les 30 secondes ; la partie est supprimée une
  fois vide ou après 24 heures sans présence ni activité de jeu.
- **Conversion en compte permanent** — un invité peut ajouter pseudo, email et
  mot de passe depuis le tableau de bord ou le menu de jeu sans perdre son
  identifiant, ses participations ou sa partie. Avec SMTP, la partie reste
  protégée jusqu'à la confirmation de l'adresse email.
- **Protection contre les abus** — prise en charge de Cloudflare Turnstile en
  production, limitation à une partie temporaire créée par invité et politiques
  RLS renforcées sur les profils et la présence.

### Modifié

- **Accueil plus compact** — le champ pseudo et le bouton « Essayer » partagent
  une ligne sur desktop. Les quatre sprites aléatoires sont conservés dans un
  bandeau compact au-dessus du formulaire et le bas de la connexion est aligné
  avec la galerie, sans barre de défilement dès 1366 × 768.
- **Classement permanent préservé** — les résultats des parties temporaires ne
  sont jamais ajoutés aux statistiques ou au classement.

### Corrigé

- **Pseudo invité libéré proprement** — quitter le mode invité sans partie
  supprime le profil anonyme et rend immédiatement son pseudo disponible. La
  déconnexion est bloquée lorsqu'une partie est encore liée, afin d'éviter une
  perte d'accès accidentelle.
- **Présence sans rafale Realtime** — les heartbeats ne publient pas de nouvel
  événement de jeu ; seuls les vrais changements de présence ou mutations de la
  partie réveillent les clients.

## [1.3.2] - 2026-06-18

Héros caché derrière un château désormais repérable grâce à une silhouette colorée par-dessus, et nettoyage d'un toast trompeur lors d'un combat déclenché en cours de déplacement.

### Ajouté

- **Silhouette de héros à travers les structures** — quand l'un de vos héros
  (ou un héros adverse visible) est masqué par un château, une mine ou un
  bâtiment d'aventure, une silhouette teintée de sa couleur s'affiche
  par-dessus la structure pour qu'on puisse toujours le repérer. La détection
  est pixel-perfect : elle échantillonne directement l'alpha de la texture du
  sprite occluder à hauteur de pied, torse et tête, donc plus de faux positif
  quand le héros est en avant et plus de faux négatif quand il est vraiment
  derrière une tour. Respecte le brouillard de guerre : un héros ennemi qui
  n'est pas dans ton champ de vision n'a aucune silhouette qui pourrait fuiter
  sa position.

### Corrigé

- **Toast « Cliquez à nouveau » fantôme pendant un combat** — quand on
  confirmait un déplacement vers son propre château mais qu'un héros adverse
  interceptait sur le trajet, la boîte d'engagement de combat s'ouvrait
  par-dessus le toast jaune « Cliquez à nouveau pour entrer dans ce château »
  qui n'était jamais effacé. On avait l'impression que le combat portait sur
  le château alors qu'il portait sur le héros ennemi. Le toast est maintenant
  effacé dès que l'interaction `COMBAT` revient du serveur.

## [1.3.1] - 2026-06-18

Retours plus clairs après une défaite de héros et correction d'un sprite bateau fantôme, plus une console admin pour lire et répondre aux rapports de bug envoyés par e-mail.

### Ajouté

- **Console admin de rapports de bug** — un nouveau panneau dans le tableau de
  bord administrateur lit les e-mails marqués `[My-Heroes][BUG-REPORT]` via IMAP
  (activable par `USE_IMAP` et les `IMAP_*`), regroupe les conversations par
  expéditeur et permet de répondre directement depuis le studio. Pas activé par
  défaut : laissez `USE_IMAP=false` si vous ne voulez pas brancher de boîte de
  réception.

### Corrigé

- **Mort d'un héros mieux signalée** — quand votre héros tombe au combat,
  l'écran de résultat affiche désormais un message explicite qui rappelle que
  vous pouvez en recruter un nouveau à la taverne, la caméra recentre
  automatiquement sur votre château principal et celui-ci est sélectionné à la
  fermeture de la fenêtre (sauf si la défaite met fin à la partie, auquel cas
  l'écran de fin de partie prend le relais).
- **Bateau fantôme après rachat à la taverne** — un héros qui battait en
  retraite d'un combat naval se transformait en sprite bateau au-dessus de son
  château une fois racheté à la taverne. Le lien avec le bateau est désormais
  coupé dès la retraite (le bateau reste flotter à l'endroit où le héros a
  sauté à l'eau, et n'importe quel autre héros peut le réutiliser), avec un
  filet de sécurité au moment du rachat pour les parties en cours.

### Modifié

- **Mouvement de héros plus fluide** — sur un déplacement de plusieurs cases,
  le tween est désormais construit en un seul segment continu au lieu d'une
  succession de tweens case-par-case ; la décélération à chaque tuile (et les
  micro-à-coups visuels et sonores qu'elle produisait) disparaissent.

## [1.3.0] - 2026-06-17

Rencontre entre vos héros pour échanger unités et artefacts, et plusieurs précisions dans le guide de combat.

### Ajouté

- **Rencontre de héros** — cliquer sur un autre de vos héros alors qu'un héros est
  déjà sélectionné ouvre une fenêtre dédiée lorsque les deux sont adjacents : vous
  pouvez y répartir les piles d'unités entre les deux armées et échanger les
  artefacts équipés ou en inventaire. Si le héros visé est trop éloigné, un trajet
  de rapprochement est proposé et la fenêtre s'ouvre automatiquement à l'arrivée.

### Modifié

- **Guide de combat enrichi** — la page « Le combat » du guide précise le calcul
  des dégâts (bonus/malus par point d'écart attaque/défense, bonus de défense),
  les pénalités des tireurs (corps-à-corps, longue portée, obstacles), les
  capacités spéciales de riposte (Pas de riposte, Ripostes multiples, Double
  attaque) et liste les autres options en combat (tactique, sort, fuite,
  reddition). La taille de la grille indiquée est corrigée à 13 × 10 (jusqu'à 20
  pour les très grandes batailles).

## [1.2.9] - 2026-06-16

Raccourcis clavier configurables, menu d'options en onglets, et plusieurs ajouts et rééquilibrages de jeu.

### Ajouté

- **Raccourcis clavier** — la carte d'aventure se contrôle désormais au clavier :
  déplacement de la caméra (ZQSD/WASD et flèches), Espace pour centrer sur le héros
  ou le château sélectionné, 1 et 2 pour passer au héros / château suivant, Entrée
  pour terminer le tour, + / − pour zoomer et Échap pour ouvrir le menu.
- **Disposition FR/EN et touches personnalisables** — un nouvel onglet des options
  permet de choisir la disposition du clavier (AZERTY / QWERTY) et de réassigner
  chaque touche, avec un bouton de réinitialisation. Les raccourcis sont reconnus
  par leur position physique, donc une même configuration fonctionne sur les deux
  dispositions.
- **Aperçu du butin et des créatures en combat** — les fenêtres d'avant et
  d'après-combat affichent désormais les sprites des créatures et le butin
  (ressources, artefacts).
- **Conversion de ville capturée** — une ville étrangère capturée peut être
  convertie à votre faction pour 5000 d'or.
- **Butin des monstres errants** — vaincre un monstre errant rapporte désormais des
  ressources et, une fois sur deux, un artefact mineur.
- **Recruter tout dans la garnison** — un nouveau bouton recrute d'un coup toutes
  les créatures disponibles dans la garnison de la ville.

### Modifié

- **Menu d'options en onglets** — les réglages sont répartis en trois onglets
  (Son, Graphismes, Clavier) avec un contenu défilant.
- **Difficulté des gardiens neutres rééquilibrée** — la puissance des gardiens
  neutres a été revue (début de partie en difficulté moyenne, courbe aplanie), avec
  une escalade hebdomadaire de +25 % et des portes/gardes ajustés vers le haut de la
  fourchette « moyenne ».

### Corrigé

- **Roi (King)** — utilise désormais ses propres statistiques, conserve un moral
  positif et adopte la faction de son propriétaire en combat.
- **Reddition contre un château neutre** — il est possible de se rendre face à un
  château neutre rejoint par un joueur, et la victoire est correctement créditée.
- **Conservatoire de griffons** — récompense désormais des griffons royaux, et non
  des anges.
- **Souterrain** — les recherches de carte sont limitées au bon niveau
  (héros / combat), corrigeant des incohérences sous terre.

## [1.2.8] - 2026-06-14

Nouvelle page d'accueil, bâtiments de ville inédits, sièges plus tactiques et fin de tour plus réactive.

### Ajouté

- **Page d'accueil enrichie** — la page de connexion présente désormais le jeu avec
  une introduction et une galerie de captures d'écran (carte d'aventure, combats,
  siège, exploration navale, bataille hivernale et quête du Graal).
- **Nouveaux bâtiments de ville** — la Cathédrale confère +1 Connaissance définitif
  au héros en visite, et la Source de mana lui restaure tous ses points de magie
  une fois par semaine.
- **Assaut de la porte en mêlée** — lors d'un siège, les attaquants peuvent charger
  la porte fermée du château au corps à corps pour l'enfoncer.

### Modifié

- **Fin de tour plus réactive** — le bouton, l'indicateur de chargement et
  l'assombrissement de l'écran réagissent instantanément au clic, sans attendre la
  réponse du serveur, et l'annulation de fin de tour reste toujours disponible.

## [1.2.7] - 2026-06-13

Retrouvez le jeu sur Facebook, itch.io, Discord et le site du studio.

### Ajouté

- **Liens communautaires** — la page de connexion et le tableau de bord affichent
  désormais des liens vers la page Facebook, la fiche itch.io, le serveur Discord
  et le site NTH Studio.

## [1.2.6] - 2026-06-11

Correctif de stabilité : quitter ou supprimer une partie ne provoque plus d'erreur.

### Corrigé

- **Erreur en quittant une partie** — la suppression d'une partie (par exemple
  lorsque le créateur quitte une partie en attente) ne déclenche plus d'erreur de
  base de données liée aux notifications temps réel.

## [1.2.5] - 2026-06-11

La ville de départ est pleinement opérationnelle dès le premier tour.

### Corrigé

- **Taverne fonctionnelle au départ** — la taverne de la ville de départ propose
  désormais des héros à recruter dès le premier tour. Son offre était auparavant
  vide jusqu'au premier changement de semaine.
- **Recrues disponibles au départ** — le bâtiment de créatures de niveau 1 est
  approvisionné de sa croissance hebdomadaire dès la création de la partie, au
  lieu d'attendre la première semaine.

## [1.2.4] - 2026-06-10

Ville de départ équipée, mini-carte plus lisible et FPS en combat.

### Ajouté

- **FPS en combat** — quand l'option « Afficher les FPS » est activée, le compteur
  d'images par seconde s'affiche aussi pendant les combats, et non plus seulement
  sur la carte d'aventure.
- **Ville de départ équipée** — la première ville démarre avec l'hôtel de ville,
  la taverne, le fort et le bâtiment de créatures de niveau 1 déjà construits, avec
  des recrues disponibles dès le premier tour.

### Modifié

- **Mini-carte** — les villes neutres restent grises (neutres) au lieu d'hériter
  de la couleur d'un joueur ennemi voisin.
- **Options** — l'aide du réglage « Qualité d'affichage » a été reformulée pour
  être plus claire.

## [1.2.3] - 2026-06-10

Optimisations de performance et avertissements anti-ralentissement (Edge).

### Ajouté

- **Avertissement de performance** — un message s'affiche (au tableau de bord et
  en jeu) lorsque le navigateur n'utilise pas l'accélération matérielle (rendu
  logiciel), avec la marche à suivre pour l'activer. Option « Ne plus afficher ».
- **Qualité d'affichage** — nouveau réglage dans les Options : Auto, Performance
  ou Qualité, pour adapter le rendu aux machines moins puissantes.
- **Affichage des FPS** — nouvelle option pour afficher le compteur d'images par
  seconde dans la barre du haut.

### Modifié

- **Rendu adaptatif** — le jeu réduit automatiquement les effets d'ambiance
  (eau, lave, brouillard) en cas de ralentissement prolongé ou de rendu logiciel
  détecté, pour préserver la fluidité.

## [1.2.2] - 2026-06-10

Tableau de bord plus compact et nouveau graphique de statistiques.

### Ajouté

- **Statistiques (admin)** — un graphique « Inscrits dans le temps » montre
  désormais le nombre d'inscriptions par jour, comme celui des parties créées.

### Modifié

- **Classement** — seuls les 5 meilleurs joueurs (par meilleur score) sont
  affichés sur le tableau de bord.
- **Mes parties** — seules les 3 parties les plus récentes sont visibles ; les
  autres restent accessibles en faisant défiler la liste.
- **Salle d'attente** — l'hôte voit désormais un message précisant d'attendre
  que les autres joueurs se connectent ou de lancer la partie avec des IA.

## [1.2.1] - 2026-06-10

Décompte des connexions pour la fenêtre de soutien.

### Corrigé

- **Soutien** — la fenêtre invitant à soutenir le jeu se base désormais sur les
  connexions réelles via le bouton « Connexion » (et non plus sur l'horodatage
  de session). Elle s'affiche bien à la troisième connexion.

## [1.2.0] - 2026-06-10

Lien vers le studio NTH Studio et classement plus équitable.

### Ajouté

- **Tableau de bord** — un lien vers le studio **NTH Studio** (nthstudio.eu)
  apparaît désormais à côté du bouton « Soutien », séparé par une petite épée.

### Modifié

- **Classement** — les joueurs ayant activé le **mode dieu** ne sont plus
  comptabilisés dans le classement, afin de préserver l'équité des scores.

## [1.1.9] - 2026-06-09

Pools de recrutement séparés pour les créatures de base et améliorées.

### Modifié

- **Ville** — un bâtiment de base et son amélioration disposent désormais de
  réserves de recrutement **distinctes** qui croissent indépendamment chaque
  semaine. Construire l'amélioration n'absorbe plus la réserve de base : une
  ville où les deux sont bâtis produit la croissance de base **et** celle de
  l'amélioration, sur deux compteurs séparés.

## [1.1.8] - 2026-06-09

Correction de l'engagement d'un héros ennemi posté devant un château.

### Corrigé

- **Combat** — lorsqu'un héros adverse est posté sur ou devant l'un de vos
  châteaux, cliquer dessus ouvre désormais correctement la fenêtre « Engager le
  combat ? » : elle ne se referme plus instantanément et votre héros n'est plus
  désélectionné, ce qui vous permet enfin d'attaquer ou de fuir.

## [1.1.7] - 2026-06-09

Descriptifs des objets de la carte au survol.

### Ajouté

- **Carte** — les bâtiments de ressources (mines, dunes, scieries…) affichent
  désormais leur production au survol, par ex. « Produit +1 soufre par jour ».
- **Carte** — les artefacts posés sur la carte indiquent désormais leur bonus au
  survol, par ex. « Pouvoir +5 ».

## [1.1.6] - 2026-06-09

Rassemblement de héros en ville et renforcement anti-triche.

### Corrigé

- **Ville** — vous pouvez de nouveau rassembler plusieurs héros (jusqu'à 5) dans
  l'une de vos villes ; un message clair s'affiche désormais lorsque la ville est
  pleine.
- **Sécurité (anti-triche)** — les informations cachées des adversaires
  (positions des héros, garnisons, combats, emplacement du Graal) ne sont plus
  accessibles côté client.

## [1.1.5] - 2026-06-09

Descriptions de recrutement plus claires et ajustement du tableau de bord.

### Modifié

- **Construction de ville** — les descriptions des demeures indiquent désormais
  quelle créature elles permettent de recruter (par ex. « palier 1 : Piquier »)
  au lieu d'afficher uniquement le numéro de palier.

### Corrigé

- **Tableau de bord** — le numéro de version ne repasse plus à la ligne sous le
  titre.

## [1.1.4] - 2026-06-09

Ajustement de la fin du tutoriel.

### Modifié

- **Tutoriel** — la dernière étape resélectionne désormais votre héros (au lieu de
  laisser la ville ouverte, ce qui prêtait à confusion) et se termine par une
  invitation à partir explorer le monde.

## [1.1.3] - 2026-06-09

Correctif de connexion du compte admin et ajustement de l'invitation au soutien.

### Corrigé

- **Compte admin par défaut** — sur une base vierge, le compte admin créé
  automatiquement n'était pas marqué comme email confirmé et restait bloqué à la
  connexion (« Confirmez votre adresse email ») même lorsque l'envoi SMTP est
  désactivé. Il est désormais créé directement confirmé.

### Modifié

- **Invitation au soutien (Ko-fi)** — la fenêtre de soutien s'affiche désormais à
  la troisième connexion (au lieu de la deuxième), puis plus jamais.
- **Icône de l'application** — nouvelle icône aux couleurs du blason My Heroes.

## [1.1.2] - 2026-06-09

Emails de confirmation d'inscription, de bienvenue et signalement de bug.

### Ajouté

- **Confirmation d'email** — lorsque l'envoi SMTP est activé (variable
  `USE_SMTP`), l'inscription envoie un email de confirmation et la connexion
  reste bloquée tant que l'adresse n'est pas validée, avec un bouton pour
  renvoyer le lien. Un email de bienvenue est envoyé une fois le compte confirmé.
- **Signaler un bug** — un bouton dédié sur le tableau de bord et dans le menu en
  partie permet d'envoyer un signalement à l'équipe NTH Studio
  (`contact@nthstudio.eu`, sujet `[My-Heroes][BUG-REPORT]`) ; le rapport en
  partie joint automatiquement le contexte (identifiant de partie, tour, faction,
  taille de carte…).
- **Emails personnalisés** — logo du jeu en en-tête et pied de page avec NTH
  Studio (nthstudio.eu) et un lien de soutien Ko-fi.

## [1.1.1] - 2026-06-08

Tableau de bord d'administration enrichi de statistiques globales.

### Ajouté

- **Panneau Statistiques (admin)** — un bouton « Stats » à droite du bouton
  « Admin » ouvre un tableau de bord réservé aux administrateurs : totaux
  (utilisateurs, parties par statut, joueurs humains vs IA, combats, héros),
  moyennes (tours par partie, tours par partie terminée, joueurs par partie),
  courbe des parties créées sur 30 jours, répartition des factions, parties par
  statut et classement des meilleurs joueurs. Graphiques en SVG/CSS, sans
  dépendance supplémentaire.

## [1.1.0] - 2026-06-08

Grand alignement sur les règles de Heroes III : nouveaux terrains, terrain natif,
objets de trésor, capacités d'unités et progression des héros.

### Ajouté

- **Terrains Rude & Souterrain** — deux nouveaux biomes (badland rocheux et sol de
  caverne) avec leurs textures peintes à la main ; le souterrain remplace la terre
  sur les niveaux souterrains.
- **Terrain natif** — une armée entièrement native à un terrain le traverse sans
  pénalité de mouvement (Stronghold/Rude, Donjon/Souterrain, etc.).
- **Coffre au trésor** — au choix, de l'or (1000/1500/2000) ou de l'expérience
  (1500/2250/3000) ; au moins un par zone.
- **Boîte de Pandore** — une seule par carte, cachée dans une zone neutre (de
  préférence en souterrain) et gardée par des dragons ; livre or, ressources rares,
  expérience et un artefact majeur.
- **Capacités d'unités en combat** — pas de riposte, double attaque, et ripostes
  multiples (griffons) sont désormais appliquées.
- **Montée de niveau des héros** — chaque niveau accorde un point de compétence
  primaire, pondéré par la classe (mécanique centrale de HoMM3).

### Modifié

- **Croissance de créatures** — la Citadelle (×1.5) et le Château (×2) augmentent la
  croissance de base ; les tanières améliorées remplacent le flux de base au lieu de
  le cumuler.
- **Intelligence** augmente le mana maximum (+25/50/100 %) et **Mysticisme** régénère
  du mana chaque jour.
- Croissance hebdomadaire et recrues migrées correctement lors de l'amélioration
  d'une tanière.

### Corrigé

- **Plafond du bonus d'attaque** ramené à ×4 (+300 %) conforme à HoMM3, au lieu de ×5.
- **Pénalité de tir** — la longue portée s'applique au-delà de 10 hexes et se cumule
  désormais avec l'obstacle (×0.25).
- **Phase « Attendre »** résolue du plus lent au plus rapide.
- Limite « un bâtiment par ville et par jour » désormais appliquée côté serveur.
- Coût du **Silo de ressources** corrigé (5000 or).
- La puissance des unités (auto-résolution, IA) utilise leur valeur de combat plutôt
  que leur prix en or.

## [1.0.1] - 2026-06-06

### Ajouté

- **Sort Visions** — révèle désormais le détail du score (par catégorie) de
  chaque adversaire dont un héros ou une ville est à portée, pour le tour en
  cours ; le brouillard de guerre le re-masque au tour suivant.
- **Triche Mana infini** — donne aussi tous les sorts au héros sélectionné
  (grimoire complet, en aventure comme en combat).
- **Aperçu `/dev/combat`** — affiche désormais les machines de guerre (baliste,
  tente de premiers secours, charrette de munitions, et catapulte en siège),
  placées derrière les créatures.

### Modifié

- Reformulation du libellé « Détail masqué » du panneau de score (suppression
  de la mention trompeuse au brouillard de guerre).
- Boutons du Graal (creuser / carte au trésor) déplacés dans l'onglet
  compétences et la barre d'onglets du héros.
- **Fortifications de siège** — déterminées par les bâtiments de la ville
  (Fort = remparts, Citadelle = +1 tour de tir, Château = 3 tours) au lieu du
  niveau du centre-ville.
- **Tente de premiers secours (combat)** — soins conformes aux règles de
  référence : montant aléatoire selon Premiers Secours (1-25 / 40-50 / 60-75 /
  80-100), soin de n'importe quelle pile alliée sans contrainte d'adjacence,
  créatures uniquement, ciblage manuel à partir de la compétence.
- Badges d'état (chance/moral) recentrés au-dessus de la tête de l'unité.

## [1.0.0] - 2026-06-02

Première version stable. Le jeu est jouable de bout en bout : création de
partie, exploration, économie, combats et fin de partie.

### Ajouté

- **Carte d'aventure** — génération procédurale (bruit Simplex) avec 8 terrains,
  niveaux d'élévation, ressources, et bâtiments économiques/d'aventure.
- **Déplacement & exploration** — pathfinding A* sur grille carrée (8 directions,
  coûts conscients des routes, blocage diagonal strict), fog of war persistant.
- **Économie** — villes, mines/scieries/etc., revenu par tour, recrutement
  d'unités, construction de bâtiments.
- **Héros** — niveaux, statistiques, compétences, artefacts, transfert d'armée.
- **Combat** — résolution automatique et combat tactique manuel sur grille
  hexagonale (file d'initiative par vitesse, déplacement, tir, défense, sorts).
- **Adversaires IA** — stratégie complète : personnalités, mémoire, postures,
  rôles, économie, recrutement, et tactique de combat avec sorts.
- **Multijoueur** — lobby, parties à plusieurs via Supabase Realtime, rejoindre
  un combat en renfort.
- **Fin de partie** — conditions de victoire sélectionnables à la création
  (Domination, Accumulation d'or, Limite de tours, Capture d'une ville cible),
  toujours doublées de la domination en filet de sécurité ; gestion du match nul
  (élimination mutuelle), bandeau de fin de partie, score et leaderboard
  inter-parties.
- **Abandon** — un joueur peut déclarer forfait en cours de partie (bouton
  « Abandonner »), libérant ses mines et déclenchant la résolution de victoire.
- **Authentification** — comptes email/mot de passe gérés par Supabase.
- **Rendu** — moteur isométrique Phaser 4 (terrain, héros animés, brouillard,
  routes, décor) et interface (HUD, écran de ville, écran de combat) en français.
- **Déploiement** — image Docker mono-conteneur pour héberger le frontend.

[1.1.1]: https://github.com/Nicthien/My-Heroes/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/Nicthien/My-Heroes/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/Nicthien/My-Heroes/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/
