# Journal des modifications

**EN** [English](CHANGELOG.md) · 🇫🇷 **Français**

Les changements notables de SC Telemetry Deck (plugin Stream Deck et appli web autonome pour Star Citizen).
Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/) ; les notes complètes sont dans
[`docs/releases/`](docs/releases/) et sur la [page des versions GitHub](https://github.com/Sokren/sc-telemetry-deck/releases).

> **Bêta** — l'API de télémétrie du jeu est récente ; CIG la documente depuis le 18 décembre 2026, mais elle peut changer à chaque patch.
> Star Citizen 5.0 (LIVE) : affichage + actions.

## [0.5.6] — 2026-12-26

### Ajouté
- **Nouveautés dans l'appli** : au premier démarrage d'une nouvelle version, une fenêtre montre sur le PC ce qui a changé, y compris dans les versions que tu as sautées. Elle se relit dans ⚙ Options > Aide > Nouveautés, avec les versions précédentes.
- Option **Vaisseaux à 1 ou 2 boucliers** (⚙ Options > Vaisseau) : affiche toujours les boucliers avec 4 côtés (par défaut), ou comme le jeu les envoie. Un bouclier unique fait baisser les 4 côtés ensemble ; avec deux, le haut montre l’avant, le bas l’arrière, et les côtés la moyenne des deux.
- **L'apparence des onglets de l'appli dans tes vues** : **＋ Nouvelle vue** propose, pour Personnage, Quick Commands, Fiche RPG, Vaisseau et Instrument de bord, une copie complète ou une vue vide avec la même apparence. Le bouton ⚙ d'une case propose les dessins de ces onglets, avec un aperçu : cadran, barre à crans, tracé du pouls, réglette de température, ligne avec icône, touche HUD et bouton HUD.
- **Modifier les onglets de l'appli** : le cadenas les ouvre aussi. Chaque élément se déplace, se renomme, change de taille ou de couleur, ou se retire. **↺ Réinitialiser** remet l'onglet d'origine, **⧉ Dupliquer** copie un onglet ou une vue dans une nouvelle vue, et un point orange marque un onglet modifié.
- **Couleurs d'une vue** : une palette toute faite ou tes couleurs d'accent, de fond, de cartes et de texte, pour toute la vue, une section ou une seule case. Les couleurs d'alerte ne changent pas.
- Vues : sections de deux tiers de largeur, menu des émotes et émotes favorites en cases, et lumière du morse qui suit la situation du perso.
- Contrat d'API **1.25.0** : `colors`, `color`, habillage `deck`, largeur `two_thirds`, nouveaux types et styles de cases dans les vues ; `tabs` dans `GET /api/v1/views` ; `PUT` et `DELETE /api/v1/views/tabs/{tab}`.
- **Overlays par-dessus le jeu** (⚙ Options > Connexions > Choisir les overlays) : affiche une carte d'un onglet, une de tes vues ou une de ses sections, sur un fond transparent. Les choix sont rangés par onglet. Un overlay reprend le contenu, l'habillage et les couleurs de son onglet, tes modifications de l'onglet comprises. Chaque overlay a sa place, sa taille, son fond et son contenu (seulement la santé dans Signes vitaux, par exemple). Home les place, Inser les cache. Pendant le placement, tire un bord pour resserrer les espaces vides ou un coin pour tout agrandir, et un bouton sur chaque overlay ouvre ses options (taille d'origine, fond, OBS). Il faut un petit programme, déjà dans la version portable et facultatif pour l'exe (`sc-telemetry-overlay-<version>.zip`), et le jeu en Borderless Window. La souris traverse les overlays : leurs boutons montrent leur état, mais on ne peut pas cliquer dessus.
- **Guide des overlays dans l'appli** : le bouton 📖 Guide de la fenêtre « Choisir les overlays » explique pas à pas comment installer le programme d'overlay et s'en servir, avec un lien vers une courte vidéo.
- **Overlays visibles ou non dans OBS** : chaque overlay peut être retiré des captures d'écran (OBS, Discord, captures Windows), pour que toi seul le voies.
- **Liens OBS** : chaque overlay a une adresse à coller dans une source Navigateur d'OBS, sans le programme d'overlay. Elle ne marche que sur ce PC et ne permet que de lire.
- Plugins : un plugin peut proposer sa propre page d'overlay (`"overlay"` dans `plugin.json`), listée avec les autres si tu l'acceptes en activant le plugin. Cette page n'a accès ni au clavier, ni au micro, ni à la caméra, ni à Internet. Contrat d'API **1.25.0** : `/api/v1/overlays`.
- Accès externes : après **5 appels refusés en 10 minutes**, l'appli met l'accès **en pause** et coupe ses connexions. La barre du haut et la fenêtre Accès externes le signalent. Vérifie ses droits, puis clique sur **Reprendre**. Les plugins ne sont pas concernés.
- Contrat de l'API **1.25.0** : `stopped.reason` vaut `refused` quand l'appli a mis le jeton en pause.
- Contrat d’API **1.25.0** : `health`, `oxygen`, `hunger`, `thirst` et `body_temperature` portent `current` et `max` tels que le jeu les envoie, et `cap` (le max baissé, en pourcentage) existe aussi pour l’oxygène, la faim et la soif.
- Appli web : une jauge dont le jeu baisse le max, par exemple la santé à 80 % au plus après une blessure grave, le montre partout : la partie hors d’atteinte est hachurée en rouge et le nom indique « max 80 % ». Avant, seul le cadran Santé de l’onglet Personnage le faisait. Pas dessiné sur l’apparence « touche » d’une vue.
- API : **`hold_ms`** sur `POST /api/v1/actions/{name}/trigger` garde l’action appuyée, 10 secondes au plus, pour les actions que le jeu marque `holdable` (par exemple un ping chargé).
- Appli web : une **page Docs** (☰ > Docs, en haut de l'appli) : les vaisseaux en 3D, l'API et les guides au même endroit. Le lien **API** quitte ⚙ Options > Aide.
- Appli web : une **page avec tous les vaisseaux de l'hologramme** (☰ > Docs) : tourne et zoome chacun en 3D, et essaie son train, son VTOL, ses ailes, sa porte, ses moteurs (vitesse, boost, quantique), ses boucliers et l’état de sa coque, sans le jeu. Les couleurs de l’appli s’essaient aussi sur la page, et un bouton masque les variantes au dessin identique. La liste et les noms sont vérifiés pour Star Citizen 5.0, et les vaisseaux encore en projet sont marqués « concept ».
- Quick Commands : trois boutons de **ping chargé**. Un appui lance la charge tout de suite, et le jeu envoie le ping à la fin. La durée de chaque bouton se règle en secondes dans ⚙ Options > Vaisseau, 10 au plus (limite du jeu). Une option les remplace par un seul bouton à maintenir : la charge dure alors le temps de ton appui, mais le jeu ne la commence que quand tu relâches.
- **Comparaison avec l'API de CIG** (☰ > Docs) : chaque donnée de l'API du jeu et son nom dans l'API de l'appli, avec un menu et une recherche, sans le jeu. Aussi dans [`docs/api/`](docs/api/api-comparison.fr.md).

### Modifié
- **Barre du haut allégée** : elle garde l'état du jeu, le cadenas, le plein écran de l'onglet et **⚙ Options**. Le plein écran de toute l'appli, Docs et la version sont dans le nouveau menu **☰**. Les plugins et les accès externes sont une icône avec un chiffre, et montrent leur texte quand quelque chose demande ton attention. Sur téléphone, la barre tient sur une ligne au lieu de trois.
- **À propos** remis à jour : l'adresse du jeu peut être réglée, ce que l'appli lit sur Internet, les crédits du logo et la licence.
- **⚙ Options réorganisées** : un champ **Chercher une option…** cherche dans tous les onglets, même sans accents. Un nouvel onglet **Vaisseau** réunit les boucliers, le cap, les voyants, les alertes et le ping chargé, qui étaient au milieu d'**Affichage**. Chaque réglage a sa carte, avec un petit dessin pour les choix de boucliers, de cap et de voyants. La fenêtre garde la même taille d'un onglet à l'autre, et le téléphone affiche le nom de tous les onglets.
- **Onglet Vaisseau refait** dans le style de Personnage et Quick Commands : boucliers avec la boussole, cadrans, voyants, valeurs de vol, d'armement et de saut quantique, et toutes les fonctions du vaisseau en touches, rangées par usage. Il gagne les touches ATC, appontage, ping radar, moteur quantique, zone de fret et éjection. Le résumé du perso, en haut, reprend les barres de la Fiche RPG.
- Vues : barres plus modernes dans **tous les habillages**, fines, avec un dégradé, une pointe lumineuse et des repères à chaque quart. Chaque ressource a sa couleur (boucliers, coque, hydrogène, quantum, boost…) ; l'orange et le rouge restent réservés aux niveaux bas, et une couleur que tu as choisie est gardée. Sur un grand écran, les touches sont centrées et s'allument quand la fonction est active.
- **Modèle Xeneon Edge – pilote** : il garde son habillage Cockpit et remplit l'écran 2560×720 sans défiler, avec ou sans le plein écran de l'onglet. Les voyants et les noms ne sont plus coupés, et **＋ Nouvelle vue** le montre en image. À gauche, un **grand écran Vaisseau · Vol** prend toute la hauteur : les boucliers autour de l'hologramme du vaisseau, les mesures de vol à côté et les commandes de vol dessous. Le cap et les voyants sont en haut à droite. Une vue déjà créée garde ses cases : crée-en une nouvelle depuis le modèle pour les avoir.
- Habillage **Cockpit** : les voyants sont sur deux rangées, et leurs noms ne sont plus coupés. Dans une case étroite, ils prennent plus de rangées.
- Vue **Xeneon Edge – pilote** : tous les habillages reprennent les **dimensions du Cockpit**. Changer d'habillage change le dessin et les couleurs, pas la place ni la taille des cases. C'est vrai aussi dans une fenêtre plus petite, dès 1000 pixels de large : les noms restent à côté des barres et les textes s'adaptent à la largeur.
- Écran large et bas (Xeneon Edge) : une vue remplit la hauteur dans **tous les habillages**, avec des jauges sur une ligne, des noms plus grands et les voyants sur deux rangées. Elle garde ses proportions avec la mise à l'échelle de Windows (125 ou 150 %) ou dans une fenêtre de navigateur, l'en-tête s'amincit, et le plein écran de l'onglet agrandit les textes.
- Tu peux **supprimer toutes tes vues**, la dernière comprise. L'API ne répond plus `409 last_view`.
- La **règle de cap** d'une vue a un repère tous les 30°, comme la boussole, et la valeur au centre ne cache plus les repères. Elle prend la couleur du thème, de la vue ou de la case, comme la boussole. Nouveau style **Arc de cap** : l'arc de l'Instrument de bord, dans une case de n'importe quelle vue, aplati dans une case large et basse.
- La touche d'une fonction que le vaisseau n'a pas indique « Indisponible », et non plus « Hors vaisseau ».
- Vues : une copie porte « (copie) » dans son nom, et le nom d'une vue peut avoir 32 caractères au lieu de 24.
- L'appli s'ouvre toujours sur l'onglet **Personnage**. Recharger la page garde l'onglet en cours, et un lien `?view=<id>` ouvre toujours sa vue.
- Journaux des accès externes et des plugins : les **appels identiques tiennent sur une seule ligne**, avec leur nombre (« × 42 ») et l'heure du dernier. L'heure du premier s'affiche au survol. Un outil qui réessaie en boucle ne remplit plus le journal.
- Dans ces journaux, les appels qui demandent ton attention sont **surlignés**, avec la raison en clair : rouge pour un refus ou une erreur, orange pour un plugin injoignable (404). Ce dernier compte aussi dans les alertes ⚠.
- API : les textes sont en **anglais** par défaut, comme l’API du jeu. La langue du navigateur (`Accept-Language`) n’est plus lue : ajoute `?lang=fr` pour le français. L’appli web reste dans la langue que tu as choisie.
- Appli web : la case Couplage est **allumée en COUPLÉ** et éteinte en DÉCOUPLÉ (c'était l'inverse).
- API et appli web : les mots d’état sont **ceux du jeu** : COUPLED / DECOUPLED (COUPLÉ / DÉCOUPLÉ en français), LOCKED / UNLOCKED pour les cardans (BLOQUÉ / DÉBLOQUÉ en français), DEPLOYED / RETRACTED pour le train, le VTOL et la transformation, CLOSED / OPENED pour les portes, LOCKED / UNLOCKED pour leurs verrous (BLOQUÉ / DÉBLOQUÉ en français), ON / OFF quand le jeu dit seulement oui ou non. `state` ne change pas.
- **ESP** et **Stabilité** : affichage seul. Le jeu répond OK à leurs commandes sans rien changer, donc l'appli ne les envoie plus. Change-les en jeu : la case suit. Les profils VoiceAttack n'ont plus l'ordre « ESP ».
- Appli web, hologramme : neuf vaisseaux redessinés pour mieux ressembler aux vrais (Defender, Khartu-al, Hornet Mk I, Constellation, P-52 Merlin et P-72 Archimedes, Blade, Mustang, Sabre, MPUV), toujours faits avec l’aide de l’IA, en s’appuyant sur le Fankit officiel de CIG. Sa mention est dans la fenêtre À propos et le README. Posé, le Defender recule et incline ses deux bras.
- **Schéma du jeu** à jour : 5.0.205.33738 LIVE (build 13468618), affiché dans ⚙ Options > Jeu. Son contenu est identique au précédent.
- **Plugins** : la page d'un plugin tout juste activé s'affiche d'elle-même quand tu ouvres son onglet. Avant, il fallait appuyer sur « Recharger l'appli ».
- Le fichier de l'appli web porte la version dans son nom : `sc-telemetry-web-<version>.exe`, comme les zips. Les raccourcis vers l'ancien fichier sont à refaire.

### Retiré
- **Nouvelle vue** : les modèles *Touches Stream Deck*, *Fiche RPG (ancienne)* et *Minage*, et l'habillage *Fiche RPG (ancienne)*. Les vues déjà créées avec eux ne changent pas.

### Corrigé
- Mode découplé : la fonction indique DÉCOUPLÉ, et non plus « — », et son bouton remet le couplage.
- Le bouton Couplage agit de nouveau : le jeu accepte les commandes « découpler » et « coupler » sans rien faire, l'appli envoie donc sa bascule.
- Réglages de vol coupés (G-Safe, limiteur de vitesse…) : la fonction indique OFF, et non plus « — », et son bouton envoie de nouveau la commande.
- Assistance de proximité : la fonction indique ON dès que le réglage est activé, même loin de tout obstacle. Avant, elle restait sur OFF et son bouton semblait sans effet. De même pour G-Safe et l'ESP quand le jeu les met en attente.
- Sur un vaisseau sans réservoir quantique, le carburant quantique affiche « — », et non plus 0 % en rouge.
- En mode furtif, la fonction NAV / SCM indique FURTIF, et non plus « — ». Un appui passe en NAV.
- Plugins avec Node 25 ou plus récent : un avertissement de Node ne compte plus comme deux erreurs à chaque démarrage. Les erreurs du plugin, elles, s'affichent toujours.
- Doc de l’API : l’API du jeu est documentée par CIG, demande une passphrase et envoie 20 trames par seconde ; 25 fonctions vaisseau, `game` dans l’événement `state`.

## [0.5.5] — 2026-12-22

### Ajouté
- Appli web : un **hologramme 3D du vaisseau piloté** au centre des boucliers, à la place de l’icône de l’appli (Instrument de bord, onglet Vaisseau et vues). Il prend les couleurs du thème. Sa flamme s’allonge avec la vitesse, passe à la couleur du boost, puis à celle du saut quantique, et s’éteint quand les moteurs sont coupés. 197 vaisseaux ont leur hologramme. Les vaisseaux ont été faits avec l’aide de l’IA, d’après des images des vaisseaux : il peut y avoir des erreurs. Les autres vaisseaux et les véhicules terrestres gardent l’icône.
- Appli web : l’hologramme montre l’état de la coque : son contour prend la couleur d’attention sous 50 %, puis tout le vaisseau la couleur de danger sous 25 %. Sur la plupart des vaisseaux, le train d’atterrissage se déplie (masqué vu de dessus) ; sur le Cutlass et le Prospector, les réacteurs basculent en VTOL ; sur le Corsair et le Reliant, les ailes se plient et se déplient ; sur l’Arrow, les ailes se relèvent avec le train et la verrière s’ouvre avec la porte.
- Appli web : un appui sur l’hologramme, dans l’Instrument de bord ou dans une vue, l’ouvre en grand. On le tourne à la souris ou au doigt, avec six vues prêtes (dont le dessous) et une rotation automatique.
- ⚙ Options > Affichage : « Vaisseau au centre des boucliers », hologramme ou icône de l’appli (choix gardé sur chaque appareil).
- Appli web, onglet Personnage : la pastille en haut à droite dit où en est ton perso, avec une icône et une couleur. À pied, Pilote (avec Posé ou En vol), Mitrailleur, Équipage, Assis, EVA, À terre (jaune), Mort (rouge), Menu ouvert, Personnage absent. Quand l’air est irrespirable, un avertissement s’affiche à côté de la pastille au lieu de prendre sa place : un petit repère orange en EVA, une alerte rouge ailleurs. La même pastille apparaît aussi en tête de la carte « Qui, où, mode » de tes vues, avec le nom du siège.
- Appli web, changement de vue automatique : les lignes À pied, EVA et Pilote prennent les mêmes icônes que la pastille, et Minage et Récupération ont leur propre icône (pioche, pince) à la place des emojis.
- Appli web : un onglet **Réglages des plugins** réunit les pages qui servent seulement à régler un plugin, au lieu d’un onglet chacune. La liste des plugins est à gauche, au-dessus de la page sur téléphone. Le plugin l’annonce dans son `plugin.json` (`"page": { "tab": "settings" }`), et tu peux choisir l’autre place dans la fenêtre Plugins (**Où l’afficher**). Contrat d’API **1.24.0** : `tab` dans `/api/v1/plugins/pages`, `pageTab` dans la liste des plugins et à l’activation.

### Modifié
- Appli web, onglet Personnage : la carte Signes vitaux a le même fond que les autres cartes.

### Corrigé
- Appli web : l’onglet d’un plugin pouvait afficher « Ce contenu est bloqué » après un redémarrage de l’appli, page restée ouverte, ou après de nombreuses ouvertures de la page. L’appli s’en rend compte et ouvre l’onglet toute seule, sans passer par **↻ Recharger**. L’icône du plugin revient aussi. Si le plugin ne répond pas encore, l’onglet le dit et réessaie toutes les 5 secondes.

## [0.5.4] — 2026-12-20

### Ajouté
- Appli web : un second bouton plein écran, à côté du premier. Il n'affiche que l'onglet ouvert, sans l'en-tête ni les onglets. Un bouton **Quitter** en haut à droite (ou Échap) en sort. Le premier bouton met toujours toute l'appli en plein écran.
- Appli web : quand une blessure baisse le max de santé du jeu, la jauge Santé de l'onglet Personnage le montre. Un trait orange marque le max, les segments jusqu'à lui sont pâles (santé encore récupérable), ceux au-dessus sont hachurés rouge (bloqués tant que la blessure n'est pas soignée), et « MAX 95 % » s'affiche sous SANTÉ. La santé reste sur 100. Contrat d'API **1.23.0** : `cap` (0 à 100) sur la constante `health` de `/api/v1/vitals`, seulement tant que le max est sous 100.
- Appli web, onglet Personnage : le pouls s’affiche comme sur un moniteur médical. Un tracé défile au rythme envoyé par le jeu (un battement toutes les 60/BPM secondes) et l’icône bat avec lui. Le chiffre, l’icône et le tracé passent en orange à partir de 100 bpm et en rouge à partir de 140 bpm. Si Windows ou le téléphone demande de réduire les animations, le tracé reste figé ; sur écran tactile, il tourne à 30 images par seconde.
- Appli web, onglet Personnage : la température du corps prend une couleur (bleu sous 35 °C, bleu clair de 35 à 35,9 °C, orange de 38 à 39,4 °C, rouge à partir de 39,5 °C) et une petite réglette de 32 à 42 °C montre où elle se situe. Le pouls et la température ont chacun un cadre fin, comme les cartes.

### Modifié
- Appli web : une icône remplace le mot « Tombés » des boucliers, dans l’Instrument de bord, l’onglet Vaisseau et tes vues. Un bouclier barré rouge quand les boucliers sont tombés, un bouclier gris quand ils sont désactivés (mode Navigation ou générateurs coupés). Avant, le mode Navigation affichait « Tombés » en rouge.

## [0.5.3] — 2026-12-20

### Ajouté
- Appli web : des cartes repliables partout, PC compris (⚙ Options > Affichage > Cartes repliables ; sur téléphone et tablette par défaut). Un clic sur le titre d’une carte la replie ou la rouvre ; repliée, elle montre son titre et un court résumé. Ça marche dans l’Instrument de bord, les parties du Vaisseau, Personnage, Quick Commands, la Fiche RPG (bandeau de mission et Physiologie et environnement compris) et tes propres vues. Chaque appareil retient ses cartes repliées.
- Appli web : un bouton **Tout ouvrir / Tout replier** à droite des onglets. Sur tablette, c’est une icône à côté du plein écran, pour que les onglets tiennent sur une ligne.

### Corrigé
- La santé est lue sur 100 : après une blessure, le jeu baisse aussi le maximum, et l’appli affichait 100 % quand le jeu affichait 95 %.
- Appli web : sur téléphone, le solde de la Fiche RPG s’affiche en entier (par exemple « 6,1 M aUEC » et non plus « 6,1 M… »). Une valeur trop longue pour sa case est écrite plus petit au lieu d’être coupée.
- Instrument de bord sur téléphone, pendant un saut : « Arrivée dans » reste dans le cercle, le badge « En saut » ne cache plus la flèche de repli, la destination (ou « Aucune destination choisie. ») s’affiche en entier, et le nom du système n’est plus coupé au milieu d’un mot.
- Instrument de bord sur téléphone : dans la carte Mission suivie, le donneur de la mission (par exemple « Covalex Independent Contractors ») passe sur sa propre ligne au-dessus du titre, au lieu de recouvrir « Mission suivie ».

## [0.5.2] — 2026-12-19

### Ajouté
- Appli web : les **voyants** du vaisseau (puissance, armes, propulseurs, boucliers, refroidissement, quantum, radar, proximité, impact, missile) dans l’onglet **Instrument de bord**. Ils sont en haut de l’onglet par défaut. On peut les mettre dans la carte Vaisseau, ou les enlever, dans ⚙ Options > Affichage (choix gardé sur chaque appareil).
- Appli web : dans l’Instrument de bord, une carte Commandes sous Fonctions, avec ATC, ATC cargo, Prêt au vol et Éjection. Fonctions gagne Portes, Verrous et Vision nocturne : Fonctions regroupe ce qui a un état, Commandes ce qui se déclenche une fois.
- Appli web : sur téléphone et tablette, un appui sur le titre d’une carte de l’Instrument de bord la replie ou l’ouvre. Chaque appareil retient ses cartes repliées. Une carte repliée affiche un résumé à droite de son titre, par exemple les alertes des voyants, la coque, le temps de saut, les objectifs de la mission suivie ou les FPS.
- **Écrire un plugin** : un guide (`examples/plugins/GUIDE.fr.md`, en anglais dans `GUIDE.en.md`), un petit kit (`examples/plugins/kit/sct-plugin-kit.mjs`, MIT, avec ses tests) et un deuxième exemple, `page-telemetrie`, un plugin avec sa propre page.

### Modifié
- Appli web : l'intoxication affiche le niveau du jeu, Sobre, Légère, Intoxiqué ou Overdose, et non plus un nombre. Légère est en orange, Intoxiqué et Overdose en rouge, et la Fiche RPG montre l'effet Overdose. Contrat d'API **1.22.0** : `step` (0 à 3) sur la constante `intoxication` de `/api/v1/vitals`.
- Instrument de bord sur téléphone : en portrait, une seule colonne lisible (anneau en haut, jauges sur toute la largeur, voyants et fonctions sur 2 colonnes, une valeur de performance par ligne) ; en paysage et sur tablette, les fonctions passent sur 3 colonnes et les commandes tiennent sur une ligne. Plus aucun nom ni valeur coupés, même sur un écran de 360 px.
- Instrument de bord : pendant un saut quantique, le temps restant n’est plus affiché deux fois dans la carte Navigation : il reste dans le cercle.
- L'exemple `bonjour-telemetrie` écrit ses messages en anglais seulement, comme les autres journaux techniques.

### Corrigé
- Appli web : quand le jeu est au menu principal (ou en chargement), la barre du haut affiche « Jeu connecté » et non plus « En attente du jeu » ; le bouton d'aide à l'activation de la télémétrie disparaît.
- Ouvrir ou fermer les portes n’est plus une action dangereuse : plus de demande de confirmation sur le téléphone, et un plugin qui a le droit de piloter peut le faire. Le déverrouillage des portes reste protégé.
- ⚙ Options > Affichage : le texte d’aide sous les boutons du Cap ne touche plus les boutons.

## [0.5.1] — 2026-12-19

### Ajouté
- Appli web : l'onglet **Personnage** est redessiné dans un style HUD (coins coupés, jauges à segments, polices Space Grotesk / Barlow Condensed / DM Mono) aux couleurs du thème choisi : constantes, environnement, mission suivie, actions et menu des émotes.
- Appli web : deux nouveaux onglets principaux. **Quick Commands** : interrupteurs de pilotage, navigation (ATC, appontage, ping, quantique), actions perso, alimentation (prêt au vol, coupure maintenue 1,5 s, boucliers, armes) et émotes favorites. **Fiche RPG** : identité, solde, lieu, juridiction, armistice, CrimeStat, effets, mission suivie, ressources et physiologie.
- **Émotes favorites** : une étoile sur chaque émote du menu Émotes l'épingle (12 au plus, gardées sur chaque appareil) ; elles s'affichent sous Actions dans Personnage et en bas de Quick Commands.
- Touche **SOS morse** dans Personnage et Quick Commands : phares assis dans un vaisseau, torche sinon ; elle affiche la lettre en cours et son code, et un deuxième appui l'arrête.
- Touche **Inventaire** dans Personnage et Quick Commands.
- Plugins : un plugin refusé affiche la raison exacte sous la raison traduite (le champ, la valeur trouvée et la limite, en anglais, par exemple `description: 217 characters, maximum 200`). Elle est aussi écrite une fois dans le journal du plugin. Contrat d'API **1.21.0** : `detail` à côté de `reason` dans la liste des plugins.

### Modifié
- **Vue automatique** simplifiée à cinq situations : à pied, EVA, pilote (assis dans un vaisseau, quel que soit le mode), minage et récupération. Chaque liste propose tous les onglets de la barre, Instrument de bord et pages des plugins compris. Les choix enregistrés pour à pied, assis, EVA, minage et récupération sont gardés ; les autres modes suivent Pilote.
- **Ouvrir le dossier** (Plugins, Journaux) amène la fenêtre de l'Explorateur au premier plan et la réutilise si le dossier est déjà ouvert.
- Les étapes d'installation de la 5.0 suivent le guide officiel de CIG (options du jeu d'abord, `user.cfg` en option), avec des liens vers RSI Developers et StarDeck. L'aide ❓ **Activer la télémétrie** suit les mêmes étapes. Le morse est présenté comme une macro de jeu de rôle, retirée si CIG le demande.
- Les textes français ont des espaces insécables avant « : ; ! ? » et dans « ».

### Corrigé
- La vue automatique ouvre vraiment Quick Commands, Fiche RPG, Instrument de bord et les pages des plugins quand ils sont choisis.
- La valeur Shard affiche l'identifiant du shard quand le jeu n'envoie pas son nom.

## [0.5.0] — 2026-12-19

### Ajouté
- **Groupe Minage** (`spaceship_mining`) : un groupe « Minage » dans la liste des actions et un droit « Minage (modules, type de laser) » pour les plugins : modules 1 à 3 (consommables), module permanent, laser fracture / extraction, larguer la cargaison volatile. Nouveau modèle de vue **Minage** (type de laser, consommables, module permanent, scan, largage, limiteur de vitesse, train, phares, mode, vision nocturne).
- Nouveaux **interrupteurs vaisseau** dont le jeu envoie l'état (build 5.0.205.26720) : limiteur de vitesse, compensation de gravité, stabilité, compensation du vent, IFCS principal (alerte rouge quand il est coupé), cardans des armes (verrouillés / libres) et tir décalé.
- **Larguer la cargaison volatile** devient une action dangereuse : rester appuyé ou glisser pour confirmer, comme l'éjection (bouton rouge ; les jetons ont besoin du droit aux actions dangereuses ; VoiceAttack ne l'envoie jamais).
- **Boucliers en détail**, à partir de ce que le jeu envoie déjà (`vehicle.state.shields.faces`) :
  - Appli web : la carte Boucliers de l'onglet **Vaisseau** dessine les faces autour du vaisseau de l'icône de l'appli (anneau HUD) : une face = une bulle tout autour, deux = avant et arrière, quatre = avant, arrière, gauche, droite ; vert / orange / rouge, la face la plus faible clignote quand elle est basse, « Tombés » et un arc qui défile en recharge (sans animation si le mouvement réduit est demandé). Dans une vue, l'élément Boucliers gagne deux styles : **Anneau de bouclier** et **Segments de bouclier**, le dessin seul (à partir de 2 cases de large, une barre par face à côté). Chaque face (bouclier avant, arrière, gauche, droit) peut aussi être placée seule dans une vue (menu **Ajouter**).
  - Contrat d'API **1.20.0** : `shields` dans `/api/v1/ship/status` (`percent`, `level`, `down`, `recharging`, `faces[]`, `weakest`), les instruments `shield_front`, `shield_back`, `shield_left`, `shield_right`, les styles de vue `shield_ring` et `shield_segments` (élément Boucliers seulement), et `value` (true / false) sur les constantes oui / non (`breathable`) ; aussi 7 nouvelles valeurs de `ShipFunctionId` (les interrupteurs ci-dessus) et le modèle de vue `mining`. Le jeu n'envoie pas la recharge : l'appli la déduit de la hausse du niveau.
- Instantané de la liste d'actions (`schema/actions.json`) tiré du build **5.0.205.26720 PTU (13461600)** : 191 actions au lieu de 112 (IFCS activer / désactiver / bascule, récupération, minage, scan, réglages des armes, suivi de tête / VR…). La liste du jeu reste prioritaire quand il répond. Libellés français et anglais des nouvelles actions de Ship Action et du personnage.
- Appli web : **adresse du jeu** (⚙ Options › Jeu, PC seulement) : le jeu sur un autre port, ou sur un autre PC du réseau privé (option du jeu « Local Services Access : External »). Ce PC ou une IPv4 privée seulement, port 1 à 65535 ; appliquée tout de suite et gardée dans `settings.json` (`gameAddress`). Un avertissement rouge tant que le jeu est sur un autre PC : la connexion au jeu n'est pas chiffrée. Là, **Automatique** laisse la place au choix de la version lancée : seule la passphrase de ce canal est envoyée, aucune tant que tu n'as pas choisi (`remote` dans `GET /api/v1/game/passphrase`). Le plugin Stream Deck reste sur `127.0.0.1:2942`. Contrat d'API **1.19.0** : `GET` / `PUT /api/v1/game/address` (jeton admin, PC seulement), `game_address_changed` dans l'historique (seulement « ce PC ou non » et le port).
- **Passphrase du jeu** (5.0 PTU, option du jeu « Game Telemetry Passphrase ») : l'appli web l'envoie au jeu en `authorization: Bearer <passphrase>`, une par canal (LIVE, PTU, et un canal « autre » pour Evocati ou Tech Preview, désactivé par défaut). Canal **automatique** : la dernière passphrase acceptée d'abord, puis les autres, puis sans passphrase ; il retient le dernier canal accepté (son nom seulement) d'un lancement à l'autre. Un champ vide n'envoie rien, comme avant (LIVE 4.10). La passphrase n'est jamais réaffichée, écrite dans un journal ni envoyée à une tablette. Contrat d'API **1.18.0** : `GET` / `PUT /api/v1/game/passphrase` (jeton admin, PC seulement), `game_passphrase_changed` dans l'historique.
- Plugin Stream Deck : un bloc **Connexion au jeu** en bas des réglages de chaque touche, commun à toutes les touches : la passphrase pour LIVE, PTU et un autre canal, le canal à utiliser et une ligne d'état en couleur (vert connecté, orange jeu injoignable, rouge passphrase refusée). Replié dès que le jeu a accepté une connexion ; un refus le déplie à nouveau.
- Plugin Stream Deck : nouvelle touche **Connexion au jeu** : le canal en vert, « — » jeu injoignable, « ✕ » passphrase refusée, « … » en attente. Appui : reconnexion immédiate.
- Appli web : **⚙ Options en cinq onglets** : Affichage (cet appareil), Jeu (PC seulement, la passphrase ; un **!** rouge quand le jeu la refuse), Connexions (Tablette / téléphone, Accès externes, Plugins), Système (mises à jour, Journaux, Avancé) et Aide. Options s'ouvre sur le dernier onglet utilisé.
- **Scanner le jeu pour son schéma** (⚙ Options › Jeu, PC seulement) : après un patch, l'appli web lit le schéma contenu dans `StarCitizen.exe` (dossier LIVE ou PTU), liste les champs nouveaux, retirés et modifiés, et garde le nouveau schéma pour le prochain lancement. Un scan qui retirerait un champ utilisé par l'appli est refusé ; tu peux revenir au schéma précédent ou au schéma intégré. Rapport GitHub prérempli (en anglais, noms de champs seulement, label `schema`). Contrat d'API 1.18.0 : `GET /api/v1/schema`, `PUT /api/v1/schema/folders`, `GET` / `POST` / `DELETE /api/v1/schema/scan`, `POST /api/v1/schema/apply`, `POST /api/v1/schema/revert` (jeton admin, PC seulement) ; `schemaInUse` dans `GET /api/v1/status` (sans chemin de fichier), pour qu'une tablette affiche le schéma utilisé, en lecture seule.
- **📡 Signal fantôme** (⚙ Options › Système › Avancé, par appareil) : un onglet **📡 Fantôme** dans le menu **Ajouter** d'une vue met n'importe quel champ du jeu dans une case brute, avec ton nom, ton unité et un affichage texte ou jauge. Contrat d'API 1.18.0 : `GET /api/v1/raw?path=…` (valeurs par chemin du schéma, mêmes droits que `/telemetry/{section}`), cases de vue `raw`.
- Appli web : la barre du haut affiche le **canal du jeu** à côté de l'état du jeu (« En jeu · PTU »), d'après le nom du serveur envoyé par le jeu (`ptu_…` = PTU, `pub_…` = LIVE, autre = Autre). En jeu seulement, avec l'option du jeu « Game Telemetry Debug Info ». API : `channel` dans `GET /api/v1/game` (contrat 1.18.0).
- Appli web : **connexion chiffrée (HTTPS) pour les tablettes et téléphones**, activée par défaut, sur le même port. TLS 1.3 seulement, avec un échange de clés protégé contre l'ordinateur quantique (X25519MLKEM768). Le certificat vient d'une **autorité locale créée sur ce PC** (valable 1 an, renouvelée toute seule, utilisable seulement pour les adresses du réseau privé) ; le certificat du serveur dure 1 an lui aussi et est refait quand l'adresse du PC change. La page du PC lui-même reste en `http://127.0.0.1`.
- ⚙ Options → Tablette / téléphone → **Connexion des appareils** : deux cases, **Chiffrée (HTTPS)** et **Non chiffrée (HTTP)**, au moins une cochée ; HTTP ouvert aussi garde en marche les appareils appairés avec un lien `http://`. Un avertissement rouge s'affiche tant que HTTP est ouvert.
- **Ajouter un appareil** : un interrupteur **HTTPS | HTTP** à côté du titre (HTTPS par défaut, HTTP en rouge, avec un cadre rouge autour du QR code) quand les deux sont ouverts.
- Appareils appairés : un badge **🔒 HTTPS** (vert) ou **🔓 HTTP** (rouge) sur chaque appareil connecté.
- ⚙ Options → Accès externes : le même badge sur un jeton appelé depuis une autre machine (son dernier appel réseau) et sur chacune de ces lignes de son journal (`via` dans les entrées du journal).
- Le navigateur avertit la première fois ; l'accepter une fois suffit. **Facultatif** : `/ca.crt` (sans jeton) télécharge l'autorité locale, à installer sur un téléphone pour que l'avertissement disparaisse ; étapes pour Android (Paramètres → Certificat CA) et iPhone / iPad dans la fenêtre, repliées par défaut.
- `tlsCert` / `tlsKey` dans `settings.json` : le propre certificat et la clé du joueur (PEM, par exemple de step-ca, OpenBao ou Vault) à la place de l'autorité locale.
- Contrat d'API **1.18.0** : `https`, `http` et `caValidTo` dans `GET /api/v1/lan` ; `https` / `http` dans `PUT /api/v1/lan` (`400 scheme_required` si les deux sont fermés) ; `?scheme=http` pour `/api/v1/lan/qr` (`409 http_closed`) ; `scheme` pour chaque appareil connecté ; événements de l'historique `lan_https_on` / `off`, `lan_http_on` / `off`.

- **Exemple VoiceAttack** : le casque à la voix (mettre / enlever : une seule bascule dans le jeu ; l'enlever avertit quand l'air n'est pas respirable, « enlève le casque confirme » force), essuyer la visière, les boucliers par face (« Boucliers : avant 100, arrière 30 », la plus faible des quatre, tombés, en recharge), la mission suivie, « où suis-je », les modules de minage et le type de laser, et de nouvelles alertes : une face de bouclier faible, boucliers tombés, boucliers rechargés. 78 commandes dans les profils complets ; les profils démo échangent VTOL et la question sur la soif contre les deux commandes du casque. Les constantes donnent `value` (true / false) pour l'air respirable.

### Modifié
- Appli web : l'onglet **Instrument de bord** est redessiné. La section Vaisseau passe en premier, avec l'anneau de bouclier à gauche, et la vitesse, l'altitude radar et quatre jauges à crans à droite. Saut quantique devient **Navigation** : où tu es, une ligne par niveau envoyé par le jeu (système, puis ce dont tu es près, puis le lieu), la juridiction et un badge d'armistice, puis le saut quantique et un bouton « Ouvrir carte stellaire » : l'API ne peut pas choisir de destination, elle se choisit dans la carte stellaire du jeu. Les tuiles de fonctions ont des icônes fines et une barre d'état, et l'éjection est hachurée de rouge. Le CrimeStat et le donneur de mission passent dans les titres de section, les performances tiennent sur une ligne, et aucun texte ne fait moins de 14 px sur une tablette 1280 × 800.
- Appli web : l'encart **Saut quantique** devient partout l'encart **Navigation** (onglet Vaisseau, vues, Instrument de bord) : où tu es en haut, puis le saut quantique. Les vues déjà enregistrées le gardent.
- Appli web : l'animation de recharge des boucliers et le clignotement de la face la plus faible ne sautent plus.
- Appli web : **santé, faim et soif** avec une décimale (97,5 %, 97.5 % en anglais) dans les vues, Instrument de bord et les cartes ; l'API garde des nombres entiers.
- Appli web : la case du train d'atterrissage d'Instrument de bord reprend l'icône de la touche Stream Deck (flèche vers le sol).
- Appli web : nouveau thème de couleurs **Cyan (HUD)** (⚙ Options), bleu nuit et instruments cyan.
- Appli web : le **cap** dans l'onglet Instrument de bord, au choix dans ⚙ Options › Affichage : une boussole autour de l'anneau de bouclier qui tourne avec le vaisseau sous un repère fixe et sa valeur (« 024° NNE », par défaut), un arc au-dessus de l'anneau comme le HUD du jeu, ou une pastille dans le titre de la carte Vaisseau. « Aucun » le masque. Chiffres discrets, N / E / S / O dans la couleur d'accent, rien ne chevauche les chiffres des boucliers.
- Doc : l'ordre des faces des boucliers est connu (avant, arrière, gauche, droite, d'après le proto du SDK de CIG) ; ce que l'API ne donne pas pour le minage (roche, tête laser, modules, mode du laser).
- Écran des droits : `actions.spaceship_general` devient « Prêt au vol, autodestruction » et `actions.seat_general` « Siège (… portes et verrous) » : le build 13461600 range les portes et verrous sous le siège.
- Mise à jour depuis la 0.4.0 avec des appareils appairés, ou un jeton externe autorisé sur le réseau local : **HTTP reste ouvert** en plus de HTTPS, pour que ces appareils et outils marchent toujours ; les nouveaux appareils arrivent en HTTPS. Décoche HTTP quand tous les appareils et outils sont passés. Les outils sur le PC lui-même (`127.0.0.1`) ne sont pas concernés.

### Corrigé
- **Mission suivie** qui disparaissait après la première frame : le jeu n'envoie le détail du contrat qu'une fois par révision, puis l'omet. L'appli garde maintenant le dernier détail reçu (appli web et plugin Stream Deck).
- **Passphrase du jeu**, comme le décrit la doc de télémétrie de CIG : après une rafale de mauvaises passphrases, le jeu bloque tous les appels jusqu'à 1 s, même avec la bonne (`RESOURCE_EXHAUSTED`). L'appli attend maintenant une seconde et renvoie la même passphrase une fois : en **Automatique**, la bonne n'échoue plus juste après une mauvaise ; une action bloquée à ce moment affiche « Le jeu bloque une seconde après une passphrase refusée ». « Jeu injoignable » explique aussi que le jeu refuse toute connexion tant qu'aucune passphrase n'y est créée (`UNAVAILABLE`).
- Refus d'action plus clairs : « Même action trop rapprochée (moins de 0,2 s) ou encore maintenue » (`RATE_LIMITED`), « Pas permise maintenant (cinématique, menu…) » (`FILTERED`).
- Le jeu envoie **20 trames/s** par défaut, pas environ 17 : l'enregistrement 🐞 Debug garde jusqu'à 12 000 trames (toujours environ 10 min).

## [0.4.0] — 2026-12-03

### Ajouté
- **Journaux sur disque** (`%APPDATA%\SC Telemetry Deck\logs`) : l'**historique** des gestes (jetons, réseau local, plugins, actions dangereuses, refus regroupés) et le **diagnostic** (données du jeu, erreurs), sans jeton ni donnée de jeu personnelle, environ 11 Mo au plus. Fenêtre **⚙ Options → Journaux** : taille, dossier, **export pour le support** (zip, après un aperçu lisible, sans adresse IP), vider. Contrat d'API : `GET` / `DELETE /api/v1/logs`, `/api/v1/logs/open-folder`, `/api/v1/logs/preview`, `/api/v1/logs/export` (jeton admin, PC seulement).
- **Licence** : le projet est désormais distribué sous la **Mozilla Public License 2.0** (`LICENSE`) ; les exemples (`examples/`) sont sous **licence MIT**, pour être copiés librement ; guide de contribution dans `CONTRIBUTING.fr.md`. Le plugin, l'appli web, l'exe et le zip portable contiennent désormais `THIRD_PARTY_NOTICES.txt` (licences des logiciels embarqués, Node.js compris).
- **Onglet 🧭 Instrument de bord** : vue intégrée pour tablette (saut quantique en anneau, jauges à crans, fonctions, mission, performances), en plus des 10 vues ; le modèle du même nom (＋ Nouvelle vue) en fait une vue modifiable ; nouvel **habillage « Instrument de bord »** pour toutes les vues ; ouverture directe par le QR code / le lien `?view=instrument`.
- **Bouton ⛶ Plein écran** dans la barre du haut de l'appli web (tablette, téléphone Android, PC) ; caché là où le navigateur ne le permet pas (iPhone).
- **Nouveautés du jeu 5.0 PTU (build 13273298)**, affichées quand le jeu les envoie. Ce build n'ouvre pas encore l'API locale : rien n'a pu être vérifié en jeu.
  - Barre du haut : **état du jeu** (menu principal, chargement, en jeu) et **menu ouvert**.
  - Onglet **Vaisseau** : encart **Saut quantique** à côté de « Mon vaisseau » (destination, temps restant, distance, charge et calibrage).
  - Onglet **Personnage** : **pseudo**, **mode** (vol, combat, minage, récupération…), **lieu** et juridiction, **zone d'armistice**, **CrimeStat**, et une rubrique **Mission suivie** (objectif en cours, objectifs faits / total, temps restant).
  - Onglet **Debug** : rubrique **Performances** (FPS, temps CPU / rendu / GPU, mémoire vidéo, ping, perte de paquets, serveur, shard), numéro de trame et **trames perdues**.
  - **Ma vue** : encarts Saut quantique, Qui / où / mode, Mission suivie et Performances, et une case pour chaque valeur (menu **Ajouter** : onglets Personnage, Vaisseau et **Jeu**).
  - **Vue automatique selon le mode** du perso (minage → ta vue « Minage »…), prioritaire sur la position quand une vue est choisie.
  - Stream Deck : **Ship Display** affiche le saut quantique (temps restant et destination), la distance restante et le calibrage ; **Actor Display** affiche le mode, le lieu, le CrimeStat, la zone d'armistice, la mission, les FPS et le ping.
- Contrat d'API **1.12.0** : `GET /api/v1/game` ; `playerName`, `mode`, `location`, `place`, `jurisdiction`, `armistice`, `crimeStat`, `mission` dans `/api/v1/character` ; `quantum` dans `/api/v1/ship/status` ; `sequence` dans `/api/v1/debug` ; cases `quantum_card`, `who_card`, `mission_card`, `perf_card`, `game_info` et nouvelles valeurs de `character_info` / `ship_info` ; habillage `instrument` ; modèle `instrument_panel` ; `view=instrument` pour `/api/v1/lan/qr`.
- API : **jetons externes** pour les outils (VoiceAttack, overlay, bot…). Créés depuis le PC (`POST /api/v1/access/tokens`) avec un nom et un niveau : **Lecture** (état du jeu, événements), **Pilotage** (lecture + actions, fonctions du vaisseau, morse, sans les actions protégées) ou **Pilotage complet** (avec l'éjection, l'autodestruction et le déverrouillage du vaisseau). Acceptés seulement dans l'en-tête `Authorization`, depuis le PC sauf si l'option réseau local est cochée, et seulement sur les routes de leur niveau ; révocables ou renouvelables (nouveau jeton, l'ancien cesse aussitôt de marcher), stoppables 15 min, 1 h ou jusqu'à reprise (refusés avec la raison `stopped`, connexions ouvertes coupées), avec un journal des derniers appels. Le jeton de l'appli ne change pas. Contrat d'API **1.13.0**.
- Appli web : écran **⚙ Options → Accès externes** pour créer, modifier, renouveler, stopper et révoquer ces jetons, et voir leur journal en direct. Deux jetons ne peuvent pas avoir le même nom (majuscules ignorées). Indicateur **🔑 N appels** dans la barre du haut quand leurs journaux ont du nouveau (orange avec des erreurs). Le jeton n'est montré qu'une fois ; Pilotage complet est signalé en rouge, plus fort avec le réseau local.
- **Plugins** : l'appli web lance des **programmes séparés** posés dans le dossier `plugins` à côté de l'appli (Node, Python ou `.exe`), chacun avec son propre jeton éphémère (`sct_plg_…`, en mémoire seulement, PC seulement) au niveau accordé — Lecture, Pilotage ou Pilotage complet (toujours avec l'avertissement rouge) — et des droits sur les vues (lire, modifier celles choisies, créer les siennes, marquées du plugin). Un plugin nouveau ou modifié ne se lance jamais seul : **⚙ Options → Plugins** montre la commande exacte (lancée sans shell), les fichiers et leur empreinte avant l'activation. Un plugin Node ne lit que son propre dossier. Arrêter, relancer, désactiver, journal en direct (appels à l'API et sortie du programme), « En échec » après 3 erreurs en 1 minute, indicateur **🧩 N plugins** dans la barre du haut (vert, orange : erreurs non vues, rouge : un plugin en échec). Une vue créée par un plugin porte son nom et signale quand il est arrêté. Dans les journaux, seuls les refus et erreurs (400, 401, 403, 5xx) sont en rouge et comptent dans les alertes ; ils restent visibles même chassés par de nombreux appels normaux. Exemple dans `examples/plugins/`. API `/api/v1/plugins`.
- API : **`GET /api/v1/access/me`** — un outil ou un plugin apprend son type (externe, plugin…), son niveau et ses droits (`can`, une liste plate comme `read.game`, `actions.spaceship_power`, `actions.protected`, `views.edit`). Ouverte à tout jeton en marche, quel que soit son niveau ; les droits changés pendant qu'un plugin tourne s'y voient tout de suite. Testez les droits dans `can`, pas le nom du niveau, et ignorez les clés inconnues. Contrat d'API **1.14.0**.
- API : **droits choisis un par un** pour un jeton externe ou un plugin (`rights` : lecture du vaisseau, du perso, du jeu, catégories d'actions, actions dangereuses, morse…), jamais au-dessus de son niveau ; une catégorie d'actions apparue après un patch reste fermée pour lui, sauf si `actions.unknown` est permis. Toutes les routes, les fonctions du vaisseau, le morse, la liste des actions et le **flux d'événements** suivent ces droits. `/access/me` renvoie `custom` et `rev` (empreinte qui change avec les droits, envoyée aussi en premier dans le flux). Le manifeste d'un plugin peut demander des droits (`rights`). Dans ⚙ Options → Accès externes, et à l'activation d'un plugin : choisir un niveau, ou décocher une case et le niveau devient **Personnalisé** ; droits groupés (Voir, Vaisseau, Personnage et siège, Nouveautés du jeu, Sensible ⚠), avec des avertissements en clair. Un plugin ne propose que les droits qu'il demande, marqués « demandé » ; une fois activé, « Modifier les droits… » rouvre cet écran sans le relancer.
- **Exemple VoiceAttack 2** (`examples/voiceattack/`) : plugin C# open source et profils d'exemple **français et anglais** (61 commandes, plus une sélection de 20 pour la démo de VoiceAttack) pour piloter le vaisseau à la voix avec un jeton externe **Pilotage** — ordres (« sors le train », phares, VTOL, saut quantique, modes, émotes…), réponses dites par VoiceAttack (« Train : sorti. », « Action protégée. », « Jeu injoignable. »), valeurs à la demande (carburant, boucliers, coque, santé, soif…) et **alertes** à seuil (boucliers, coque, carburant, oxygène, santé, soif, jeu perdu), une seule fois par passage sous le seuil. Guide FR / EN.
- API : **état du perso** — `condition` (`alive`, `downed`, `dead`, `unknown`) et `conditionLabel` dans `GET /api/v1/character` et dans le flux d'événements (droit `read.character`), d'après les événements du jeu (à terre, mort, réapparition) avec la santé en secours : santé à 0 = à terre (jamais « mort » sans l'événement du jeu : la santé vaut déjà 0 à terre), santé qui remonte = relevé ou réapparu. Contrat **1.15.0**. Pas encore affiché dans la page.
- Plugins : un plugin qui a **sa propre page web** sur ce PC (`page: { port }` dans `plugin.json`, port 1024 à 65535, jamais celui de l'appli) peut l'afficher dans un **onglet 🧩** de l'appli, si le joueur coche *Afficher sa page dans l'appli* (décochée par défaut, sans effet si le port change). Cadre totalement isolé (pas de fenêtres surgissantes, de boîtes de dialogue ni de sortie de l'appli), servi par l'appli elle-même, sur le PC comme sur une tablette : mêmes chemins, mêmes erreurs. Arrêté, en échec ou à reconfirmer : l'onglet le dit. Tablette et téléphone : avec la case *Aussi sur tablette et téléphone* (décochée par défaut), l'appli **relaie** la page (`/plugin-pages/…` : billet d'une heure au plus, lié au jeton de l'appareil et annulé quand cet appareil est retiré ; jeton jamais transmis au plugin ; seuls les en-têtes sûrs passent ; aucune autorisation CORS, aucun cookie accepté, rien gardé en cache ; 5 Mo et 10 s au plus ; aucune redirection suivie) ; sinon « disponible sur le PC seulement ». Seuls les `GET` atteignent le plugin : son port ne sert que des fichiers. Les **boutons de la page** envoient leurs commandes à l'appli (`POST …/_sct/cmd`, JSON de 4 Ko au plus, seul pré-vol accordé) ; l'appli refuse toute commande que le plugin n'a pas déclarée dans `plugin.json` (`commands`, types simples), ou mal typée, **avant** de la lui remettre sur son propre flux d'événements (`page.command`) ; le plugin répond par `POST /api/v1/plugins/self/reply`, et la réponse revient au bouton. Un `POST` ailleurs reçoit 405 avec un texte qui renvoie à `_sct/cmd`. La fenêtre d'activation montre la liste de ces commandes. L'appli transmet à la page sa **langue et son thème** (message `sct.host`, à chaque chargement et à chaque changement). Après un redémarrage de l'appli, un bouton de la page reçoit un refus lisible (403 `ticket_invalid`, ou 503 `page_unavailable` si le plugin est arrêté) au lieu de « Failed to fetch », et la page peut demander un nouveau billet (`sct.renew`, au plus une fois toutes les 10 s). La page n'a d'onglet (et de relais) qu'une fois **annoncée par le plugin** en marche, avec son jeton, après s'être lié à son port (`POST /api/v1/plugins/self/page`) : un programme qui aurait pris le port avant n'obtient rien. Routes `GET /api/v1/plugins/pages`, `POST /api/v1/plugins/self/page`, `POST /api/v1/plugins/self/reply` et `POST /api/v1/plugins/{id}/page-ticket`. Contrat **1.15.0**.
- Vues : modèle **« Fiche RPG »** dans ＋ Nouvelle vue, avec son habillage *Fiche RPG* : personnage et solde, barres de ressources colorées (santé, oxygène, faim, soif), caractéristiques, effets, recherché, quête en cours et environnement. Nouvel encart **Effets** (armistice, air respirable ou non, blessé, faim, soif, intoxiqué, irradié, froid, chaud, et CrimeStat en étoiles), calculé à partir des valeurs existantes. Pas de vaisseau dans la fiche : l'encart « Mon vaisseau » s'ajoute au besoin. Contrat **1.15.0** (habillage `rpg`, case `effects_card`, modèle `character_sheet`).
- Vues : modèle **« Commandes rapides »** dans ＋ Nouvelle vue : les 10 boutons de l'ancien onglet Grille et d'autres commandes courantes (prêt au vol, VTOL, énergie, quantique, contrôle aérien, appontage, vision nocturne, faim, soif, torche, visière, mobiGlas), dessinés comme les touches Stream Deck (8 par ligne, comme la Grille), modifiables comme toute vue.
- Vues : une case **Message morse** enregistrée a maintenant le bouton **⚙** : style « Carte » ou « Touche Stream Deck » (avant, le style touche ne venait qu'avec le modèle *Commandes rapides*). Le morse libre garde la carte.
- Vues : style **« Touche Stream Deck »** (menu ⚙ d'une case) pour une fonction du vaisseau, une constante, une action ou un message morse : le même dessin que la touche du plugin, avec son état ; pour une fonction, dessin *Texte*, *Voyant* ou *Rempli*. Une fonction du vaisseau peut aussi **n'allumer que** ou **n'éteindre que** (« Le bouton » : Bascule / Allume seulement / Éteint seulement), comme les touches Allumer / Éteindre du plugin. Route `GET /api/v1/keys/image` (page seulement). Contrat **1.15.0**.
- Plugins : **interroger un plugin depuis un autre outil**. Un plugin marque les commandes que d'autres peuvent appeler avec `"external": true` dans `plugin.json` (avec une `description` d'une ligne ; un plugin sans page peut maintenant déclarer des commandes, toutes `external`). Un outil appelle `POST /api/v1/plugins/{id}/call/{commande}` avec les arguments comme corps (4 Ko au plus), depuis le PC seulement : un jeton externe ou un autre plugin doit avoir le droit **« Interroger <nom> »** (`plugins.<id>` dans `can`), jamais donné par un niveau, toujours coché un par un (quels que soient les niveaux : le plugin répond avec ses propres droits, son niveau est affiché à côté de la case). Le plugin reçoit `plugin.call` sur son propre flux d'événements, avec qui appelle (`from`, écrit par l'appli), et répond par `POST /api/v1/plugins/self/reply` ; sa réponse (64 Ko au plus) est toujours emballée par l'appli. `GET /api/v1/plugins/calls` liste ce qu'un appelant peut interroger. Plugin inconnu, commande inconnue et commande réservée à la page donnent le même 404. Le journal du plugin appelé montre qui a appelé quelle commande, jamais les arguments ni la réponse. Contrat **1.17.0** (`external`, `description`, `calls`, `plugins.<id>`, `plugin.call`, `plugin_called`, raison `right`).

### Sécurité
- **Un jeton par appareil** : le jeton de l'appli devient le **jeton admin** et ne marche que sur le PC. Chaque tablette ou téléphone reçoit **son propre jeton** en scannant un **QR code d'invitation** (⚙ Options → Tablette / téléphone → *Ajouter un appareil*) : il sert une seule fois et s'éteint au bout de 2 minutes ; l'afficher sur le PC vaut accord ; seule l'empreinte du jeton est enregistrée. Les appareils ont les droits de la page sans les réglages (réseau local, jetons externes, plugins, mises à jour) : 403 `forbidden` / `pc_only`. La fenêtre liste les appareils (connecté ou vu pour la dernière fois, « nouveau » pendant un jour) ; **Retirer** en déconnecte un aussitôt, **Retirer tous les appareils** les déconnecte tous ; le PC reste connecté. **Renommer** change son nom dans la liste (l'appareil peut aussi se renommer lui-même). **Les tablettes et téléphones déjà connectés doivent scanner un QR code d'invitation une fois** après la mise à jour ; un message le leur indique (le lien commun de la 0.4.0-beta.1, si l'accès réseau était activé, reste reconnu comme « Appareil (ancien lien) » jusqu'à ce que tu le retires). Routes `POST` / `DELETE /api/v1/lan/invite`, `POST /api/v1/lan/pair`, `PUT /api/v1/lan/devices/self`, `PUT /api/v1/lan/devices/{id}/name`, `DELETE /api/v1/lan/devices` et `/api/v1/lan/devices/{id}` ; `POST /api/v1/lan/token` retirée. Contrat **1.15.0**.
- **Actions dangereuses depuis un appareil** (même fenêtre) : *Comme sur le PC*, *Demander une confirmation sur l'appareil* (par défaut) ou *Jamais depuis un appareil*. Avec la confirmation, l'appareil demande au joueur avant d'envoyer, sauf pour l'éjection où rester appuyé 1,5 s suffit (l'API répond 428 `confirm_required` tant que la requête n'est pas renvoyée avec `confirm: true`) ; « jamais » : 403 `dangerous_action`. Le PC et le Stream Deck ne changent pas.
- L'appli refuse les requêtes dont l'en-tête `Host` n'est ni `localhost` ni une adresse IP (403 `bad_host`) : une page web ne peut plus l'atteindre en faisant pointer son nom de domaine vers ce PC (rebinding DNS).
- Le flux d'événements n'envoie plus les vues aux jetons externes, et seulement les vues permises à un plugin.

### Modifié
- Appli web : **plus d'onglet Grille**. Ses boutons sont dans le modèle *Commandes rapides* (＋ Nouvelle vue) ; un appareil qui l'avait ouvert reçoit cette vue (créée une seule fois) et l'ouvre tout seul. L'API de la Grille est retirée elle aussi (plus rien ne s'en servait) : `GET /api/v1/layout`, `POST /api/v1/layout/tiles/{index}/press` et les événements `tile` / `feedback` du flux en direct (contrat **1.17.0**). Le style « Touche » des cases de vue garde `GET /api/v1/keys/image`.
- Appli web : la console **n'affiche plus le jeton d'accès** (captures d'écran, stream) ; **Entrée** dans la fenêtre noire rouvre la page. Si la page n'a pas de jeton, son message dit quoi faire (Entrée, ou le jeton de `settings.json` à ajouter à l'adresse) ; sur tablette ou téléphone, il renvoie au QR code.
- Onglet **Debug** : pendant un enregistrement, un avertissement rappelle que le fichier contient tes données de jeu (pseudo, lieu, solde, mission).
- Interroger un plugin : un jeton qui n'a pas la case de ce plugin reçoit le même **404** qu'un plugin inconnu (au lieu de 403 `right`) : il ne peut plus deviner quels plugins sont installés. Le refus reste noté sur le PC, dans l'historique (Journaux : « plugin non coché pour ce jeton »). La raison `right` est retirée du contrat 1.17.0 (pas encore publié).
- Contrat d'API **1.17.0** : une route réservée au PC appelée d'ailleurs répond toujours `403` `forbidden` / `pc_only`, comme les autres refus ; l'ancienne forme `{ "error": "pc_only" }` (schéma `PcOnly`) est retirée du contrat. Le contrat décrit aussi les jetons de plugin (`sct_plg_…`) dans son schéma de sécurité.
- Contrat d'API : les **codes de refus** (`unauthorized`, `forbidden` et ses raisons, `bad_host`, `lan_disabled`) sont décrits et gelés : on peut en ajouter, aucun n'est renommé ni retiré.
- Appli web : la **première ligne de la console** donne la version de l'appli, celle du contrat d'API et celle du schéma du jeu, pour s'y retrouver dans une capture d'écran.
- Vérification de version : seules les **versions principales** sont proposées (`x.y.z`). Préversions, bêtas et versions candidates sont ignorées, même si elles ne sont pas marquées « pre-release » sur GitHub, et une bêta n'est jamais comptée comme plus récente que la version du même numéro.
- `GET /api/v1/game` (état du jeu et performances) est accessible aux jetons **Lecture**.
- Journal des jetons : **toutes les actions dangereuses** sont marquées « action sensible » (⚠), même au niveau Pilotage — sortie d'urgence, coupure de l'alimentation, ouverture des portes, en plus de l'éjection, de l'autodestruction et du déverrouillage. Les 50 dernières restent visibles même chassées par de nombreux appels ordinaires, à part des erreurs.
- Fenêtre **Plugins** : quand un plugin demande Pilotage complet, **Pilotage** est coché par défaut ; Pilotage complet ⚠ reste à choisir soi-même.
- Appli web : **plusieurs onglets ouverts** ne bloquent plus la page. Un onglet caché libère sa connexion en direct au bout d'une seconde et la rouvre au retour (un navigateur n'ouvre que 6 connexions à la fois vers l'appli) ; si une demande reste sans réponse, un message propose de fermer quelques onglets.
- Appli web : à chaque mise à jour en direct, **seul l'onglet affiché est redessiné** (les autres le sont quand on les ouvre) : beaucoup moins de travail pour une vieille tablette.
- Schéma du jeu mis à jour : 5.0 PTU build 13273298 (5.0.202.35026).
- Plugins : le **port de la page** peut être choisi par l'appli. Avec `"page": {}` dans `plugin.json`, l'appli donne un port libre à chaque lancement dans `SC_TELEMETRY_PAGE_PORT` : deux plugins ne se disputent plus le même port (le second ne pouvait pas l'ouvrir et s'arrêtait). Un port fixe marche toujours (donné dans la même variable) ; la fenêtre d'activation prévient quand un autre plugin déclare le même. Contrat **1.16.0** (`pagePortTakenBy`).
- Plugins : un plugin **dézippé dans son propre dossier** est trouvé un niveau plus bas (`plugins\MonPlugin-1.0.0\MonPlugin`) et garde le nom de son dossier (`MonPlugin`), donc ses accords d'une version à l'autre. Deux copies du même plugin : aucune ne se lance, la fenêtre Plugins montre les deux dossiers et demande d'en garder un. Contrat **1.16.0** (`folder`, raison `duplicate`).
- Appli web : la variable d'environnement `SCTD_LABEL` (par exemple `TEST`) donne un nom à une copie de l'appli, affiché dans le titre de l'onglet, la barre du haut et la console, pour ne pas la confondre avec l'appli habituelle. Contrat **1.16.0** (`label` dans `/api/v1/status`).
- Plugins : un plugin peut obtenir **des droits en plus**, toujours accordés par le joueur sur le PC. Une nouvelle version qui ajoute un droit à son `plugin.json` est redemandée, avec les droits **nouveaux** marqués « Nouveau » et jamais cochés d'office. Un plugin en marche peut aussi demander un droit listé dans son `plugin.json` mais pas coché (`POST /api/v1/plugins/self/rights-request`) : la fenêtre Plugins affiche la demande (🔑), avec Accorder, Refuser (pas redemandé avant 30 min) ou « Ne plus me le demander » jusqu'à sa prochaine version. Jamais les actions protégées, jamais au-dessus du niveau que demande son `plugin.json`. Contrat **1.17.0** (`rights-request`, `rights-answer`, événement `rights.answer`, `askedBefore`, `request`).
- Plugins : une section **« Demande ton attention »** en haut de la fenêtre Plugins regroupe ce qui attend ta décision : une nouvelle version à revoir (« 1.0.0 → 1.1.0 »), une mise à jour disponible, une demande de droits, un plugin en échec ; la barre du haut affiche « ⚠ N à voir ». Un plugin peut déclarer un **dépôt GitHub public** (`"updates": { "github": "propriétaire/dépôt" }` dans `plugin.json`) : une fois par jour, si « Vérifier les mises à jour » est activé, l'appli lit ses releases et montre une version plus récente avec le lien vers sa page, « Ouvrir le dossier » et « Ignorer cette version ». Rien n'est téléchargé ni installé : tu dézippes la nouvelle version, puis tu la revois. Contrat **1.17.0** (`updates`, `acceptedVersion`, `update`, `POST /api/v1/plugins/{id}/skip-update`).
- Nouvelle **icône du projet** dans l'appli web (icône d'onglet, icône d'écran d'accueil, logo à côté du titre, incluse dans l'exe) et dans le plugin Stream Deck (icônes Marketplace et de catégorie, action Émotes). Dessinée par Eman Graphic ; le logo et les icônes restent © Sokren, tous droits réservés (voir le README).
- Fenêtre **Plugins** revue : la liste est rangée en « Activés », « À activer » et « À corriger » (repliée en bas) ; un plugin jamais activé montre le niveau qu'il demande. Le panneau d'activation se lit de haut en bas : description, un encadré « Ce qu'il pourra faire » qui suit les cases cochées (rouge s'il y a du danger), « Ce qui change » pour une nouvelle version, puis niveau, vues, page, protection des fichiers et un seul avertissement à côté de la case de confiance. Le bouton reste grisé tant que la case de confiance n'est pas cochée ; Pilotage complet se confirme par sa propre case. Moins de jargon, lignes plus hautes pour le tactile, contour visible au clavier.
- Plugins : les commandes que la page d'un plugin peut envoyer sont repliées dans un bloc « 🛡 Commandes autorisées » ; « Afficher sa page dans l'appli » est cochée d'office quand le plugin a une page, et marquée « demandé » (le partage vers les tablettes n'est jamais coché pour toi).
- Plugins : l'onglet d'un plugin affiche **l'icône de sa page** au lieu de 🧩 quand elle en a une (petite image du dossier de la page, par l'appli ; recherchée à nouveau quand la page redémarre). « 📱 Aussi sur tablette et téléphone (via l'appli) ».

### Corrigé
- Plugins : un plugin Node lancé avec **Node 25 ou plus récent** (dont la version portable) ne pouvait plus joindre l'appli ni ouvrir sa page, car ces versions de Node bloquent aussi le réseau. L'appli lui ouvre le réseau (`--allow-net`) ; ses fichiers restent limités à son dossier.
- Tablette ou téléphone dont le lien ne marche plus (appareil retiré sur le PC, ou ancien lien avec le jeton du PC) : les fonctions du vaisseau, les émotes, le morse et l'enregistrement des vues affichent maintenant « rescanne le QR code » au lieu de clignoter ⚠ ou de dire « enregistrement impossible », et ⚙ Options est caché sur cette page.

## [0.3.15] — 2026-11-24

### Ajouté
- Appli web : **modèles de vues**. **＋** propose *Vierge* ou **Xeneon Edge – pilote** (poste de pilotage pour écran tactile large 2560×720) ; la vue créée se modifie comme les autres. Fichiers à importer dans `docs/vues/` (`npm run templates:export` les régénère).
- Appli web : sections en **tiers** de largeur (**−** / **+** : tiers ↔ demie ↔ pleine) et **sections hautes** (↕, sur deux lignes : deux sections peuvent s'empiler à côté), pour les écrans larges.
- Appli web : habillage **Cockpit** (boutons centrés à coins coupés, allumés en bleu ; jauges sur une ligne). L'autodestruction et l'éjection sont toujours en rouge.
- Appli web : nouveaux styles de case — **règle de cap** (cap), **interrupteur** (fonctions du vaisseau), **glisser** ou **maintenir** pour confirmer une action — et voyant **BOOST** (`ship_info` / `boost`).
- Appli web : **placement libre** — une case glissée se pose dans la colonne où on la lâche ; les emplacements d'avant restent vides (pour centrer un bouton, laisser un trou…). Sur téléphone, les cases se suivent.
- Appli web : style **Ligne** pour toutes les valeurs (nom à gauche, valeur à droite, hauteur d'une barre), par ex. leurres et bruit.
- Appli web : cases d'**1 emplacement sur 16** (toutes sauf voyants et *Mon vaisseau*). La largeur se règle avec **−** et **+**, le nombre d'emplacements pris entre les deux (1, 2, 4, 6, 8…).

### Corrigé
- Appli web : appui maintenu (éjection) — la progression ne s'animait pas (anneau de la grille, case qui se remplit dans une vue).
- Appli web : fenêtre **Tablette / téléphone** — le QR code restait parfois une image cassée après avoir activé l'accès réseau (ou changé de carte réseau) depuis la fenêtre ; il s'affiche maintenant tout de suite, et un échec de chargement est réessayé.
- Contrat d'API **1.11.0** : `GET /api/v1/views/templates`, `POST /api/v1/views` avec `template`, largeur `third`, taille `0.25`, section `tall`, habillage `cockpit`, styles `tape` / `switch` / `slide` / `hold`, colonne `col`, style `line`, `words` (mots des deux états) sur les fonctions du vaisseau.

## [0.3.14] — 2026-11-24

### ⚠ Changement incompatible
- **Ship Toggle est fusionné dans Ship Action** et n'apparaît plus dans la liste des actions du Stream Deck. **Rien à refaire** : les touches Ship Toggle déjà posées continuent de marcher. Leurs réglages (fonction, mode, style, alerte rouge) sont convertis automatiquement en Ship Action la première fois qu'elles s'affichent, et elles ouvrent maintenant le panneau de Ship Action. Pour une nouvelle touche avec état, prendre **Ship Action** et choisir la fonction (train, phares, VTOL…).
- **Les touches Ship Action d'une fonction avec état changent d'apparence** : elles affichent l'état réel au lieu d'une icône fixe. Pour retrouver l'ancien rendu : *Image* → **Sans état (icône fixe)**.
- **Un appui sur Ship Action tient compte de l'état** : « Allumer » sur une fonction déjà allumée n'envoie plus rien (✔). Hors du vaisseau, ou si l'état est inconnu, la commande est envoyée comme avant.

### Ajouté
- Ship Action : **état sur la touche** pour le train, les phares, le VTOL, le découplage, le G-safe, la croisière, l'ESP, le HUD avancé, la vision nocturne, le mode NAV / SCM, la puissance, les portes et les verrous. Styles A Texte, B Voyant et C Fond coloré, et alerte rouge quand les portes ou les verrous sont ouverts.
- Ship Action : **le pictogramme change selon l'état** (phares avec halo, œil ouvert ou fermé, cadenas ouvert ou fermé, porte entrouverte, bouclier plein ou en pointillé…), avec un petit « pop » au changement et une animation pendant un mouvement (le VTOL pivote, les autres clignotent en orange). Le train garde son icône.
- Ship Action : l'**ESP** et la **croisière** (affichage seul : le jeu n'a pas de commande) sont dans la liste.

### Corrigé
- **Le titre saisi dans le Stream Deck s'affiche** sur Ship Action (fonction avec état), Actor Display et Ship Display, molettes comprises. Il remplace le nom par défaut (« Santé », « Train »…) ; titre vide = nom par défaut. Si l'option « Afficher le titre » est cochée, seul le titre du Stream Deck s'affiche (pas de doublon).

## [0.3.13] — 2026-11-23

### Ajouté
- **Appli web portable** `sc-telemetry-web-<version>-portable.zip` (`npm run build:portable`) : la même appli lancée avec le `node.exe` officiel, signé, pour les PC où **Windows Smart App Control** bloque l'exe non signé. Le `README.txt` du zip (EN / FR) explique comment débloquer le zip ou le `.cmd` si Windows bloque encore.
- Appli web : **personnaliser une vue** (cadenas ouvert). **Habillage** de la vue *Standard* ou *HUD vaisseau* (cadres d'écran de bord, chiffres à chasse fixe, aux couleurs du thème). Bouton **⚙** sur chaque case : **nom affiché** au choix (toute langue, emojis ; l'API et le Stream Deck gardent les noms du jeu) et **style** des jauges — carte, anneau, arc, barre, barre verticale, segments, segments verticaux ou chiffre en gros. Pour le solde, **échelle** au choix : auto (15,0 M), milliers (15 021 k), millions (15,02 M) ou tous les chiffres.
- Appli web : **largeur des cases en emplacements** (1, 2, 3, 4, 6 ou 8 ; 8 par ligne en pleine largeur, 4 en demi-section ou sur téléphone), bouton « 2 → 3 » comme celui des sections. Les vues existantes gardent leur disposition.
- Appli web : **format des nombres** par appareil dans ⚙ Options (selon la langue, 1 234,5 ou 1,234.5), indépendant de la langue de la page.
- Contrat d'API **1.10.0** : `look` sur une vue ; `label`, `display` (`style`, `length`) et largeurs 0.5 à 4 (`size`) sur une case ; `amount` (montant brut) sur le solde.

### Modifié
- **Pourcentages tronqués comme dans le jeu** (98,87 % → 98 %, au lieu de 99), sur les touches Stream Deck comme dans l'appli web.
- Appli web : la **langue** se choisit avec un bouton par langue (Français / English) dans ⚙ Options.
- Appli web : en édition, les boutons d'une case forment une barre au-dessus du contenu au lieu de le recouvrir.

### Corrigé
- Contrat d'API : les textes disaient encore que les actions dangereuses étaient refusées (faux depuis la 0.3.9) ; le code de refus `dangerous_action`, jamais renvoyé, est retiré.

## [0.3.12] — 2026-11-23

### Ajouté
- Appli web : **exporter / importer une vue** (cadenas ouvert, **⇪ Exporter** / **📥 Importer**) — une vue ou toutes tes vues, en fichier `.json` daté (sauvegarde) ou en **code à copier-coller** `SCTD1:…` (Discord, Reddit…). Avant l'import, un aperçu indique la version qui a exporté et liste les cases que ta version ne sait pas lire (laissées de côté, le reste est importé) ; les vues importées s'ajoutent aux tiennes (10 au plus), rien n'est remplacé. Contrat d'API **1.9.0** : `GET /api/v1/views/export` (`?id=`, `&as=code`), `POST /api/v1/views/import` (`?dry_run=1` pour l'aperçu).

### Modifié
- READMEs à jour des versions 0.3.8 à 0.3.11 (actions sensibles, Prêt au vol, appli web sous Linux avec Wine…).

## [0.3.11] — 2026-11-23

### Ajouté
- Appli web, onglet **Vaisseau** : un gros bouton **✈ Prêt au vol** (`v_flightready`, simple commande — le jeu n'envoie pas d'état « prêt ») et un **résumé du perso** sur une ligne au-dessus de l'encart du vaisseau — santé, faim, soif, oxygène (couleur selon le niveau) et une note sur l'air respirable ; masquable avec ✕ ou dans ⚙ Options (par appareil).
- Appli web, onglet **Personnage** : une rangée **Actions** — carte stellaire, essuyer la visière, mobiGlas, torche.
- Appli web, onglet 🐞 **Debug** : journal des **actions envoyées** (200 dernières : heure, action, origine, position du perso, réponse du jeu, temps de réponse), *Erreurs seulement* / *Copier* / *Vider*, ajouté à l'enregistrement. Un bouton qui affiche ⚠ explique pourquoi au survol. Contrat d'API **1.8.0** : `actions` dans `GET /api/v1/debug` et dans l'enregistrement, `DELETE /api/v1/debug/actions`.
- Appli web : **vérification de version** — au démarrage puis chaque jour (désactivable dans ⚙ Options → *Mises à jour*), l'appli lit la dernière version publiée sur GitHub ; si elle est plus récente, un badge **⬆ x.y.z disponible** et **Ouvrir GitHub ↗**. Rien n'est téléchargé automatiquement, aucune donnée envoyée. API : `GET` / `PUT /api/v1/update`, `POST /api/v1/update/check`.

### Modifié
- Appli web : plus aucune mention du Stream Deck dans la page et la doc de l'API (l'appli est autonome) ; la description de l'appui sur une tuile ne dit plus que les actions dangereuses ne sont jamais envoyées.

## [0.3.10] — 2026-11-23

### Ajouté
- Appli web : **🐞 Mode debug** (⚙ Options → *Avancé*, par appareil) — un onglet **Debug** avec tout ce que le jeu envoie, brut et en lecture seule : sections avec leur âge ou **Tout** d'un coup, arbre complet avec en gris les champs du schéma que le jeu n'envoie pas, filtrer, figer, copier le JSON / un chemin, derniers événements, trames par seconde, et **⏺ Enregistrer** pour télécharger chaque trame brute en `.json` (jusqu'à 10 000 trames) pour un rapport de bug. Contrat d'API **1.7.0** : `GET /api/v1/debug`, `POST` / `DELETE /api/v1/debug/recording`.

## [0.3.9] — 2026-11-22

### Modifié
- **Actions sensibles sur les touches et dans l'appli web** : ouvrir / déverrouiller portes et sas, autodestruction, sortie d'urgence et coupure de la puissance générale sont maintenant proposées et envoyées en **un appui** (toujours refusées à l'IA). L'**éjection** demande de **rester appuyé 1,5 s** — un anneau rouge se remplit avec le temps restant, relâcher avant annule (touche Ship Action, tuile de la grille, case des vues).
- **Ship Toggle** : portes (fermer / ouvrir), verrous (verrouiller / déverrouiller) et puissance générale (allumer / couper) marchent dans les deux sens.
- **Alerte rouge seulement en état dangereux** (portes ouvertes, verrous ouverts) : contour rouge, ⚠, mot d'état en rouge — rien quand c'est fermé / verrouillé. Désactivable par touche sur Stream Deck (case *Alerte*) ou pour toute l'appli web dans ⚙ Options (par appareil). API : `danger: true` sur les fonctions vaisseau en état dangereux, `hold: true` sur les tuiles de la grille à maintenir. Contrat d'API **1.6.0** (avec aussi la fonction `cruise` et `readOnly`).

### Ajouté
- **Croisière** (Alt+C) en fonction vaisseau, **en lecture seule** : ON / OFF sur Ship Toggle, dans l'onglet *Vaisseau* et les vues de l'appli web (contour en pointillés, un appui ne fait rien — le jeu n'a aucune commande pour elle). API : fonction `cruise`, `readOnly: true` sur les fonctions que le jeu ne permet pas de commander. Vérifié en jeu sur le Lightning F8C. La valeur du limiteur de vitesse (molette) et les ailes du Corsair ne sont pas envoyées par le jeu, donc pas affichées.
- Appli web : bouton **❓ Activer la télémétrie**, affiché tant que le jeu n'envoie rien (aussi dans *À propos*) : tuto pas à pas pour Star Citizen 5.0 (créer `user.cfg` dans le dossier du canal de jeu, ajouter `server.game.telemetry.enabled=1`, lancer le jeu, vérifier `Game.log`) et la commande pour la 4.10.3 LIVE, avec des boutons *Copier*. L'appli ne touche toujours à aucun fichier du jeu.
- Appli web : **thèmes de couleurs** — Actuel, Cockpit vert, Ambre, Bleu nuit et Clair (jour), plus une couleur d'accent au choix, retenus par appareil (ta tablette peut être différente de ton PC). Les couleurs OK / attention / danger restent lisibles dans chaque thème.
- Appli web : fenêtre **⚙ Options** qui regroupe apparence, langue, vue automatique, accès tablette / téléphone et aide (activer la télémétrie, À propos, API) ; la barre du haut ne garde que l'état du jeu, le cadenas des vues et ⚙ Options.

### Limite connue
- 5.0 PTU : le jeu n'envoie pas encore l'état des portes et refuse les commandes portes / verrous / sas via l'API (les touches du jeu marchent ; testé sur l'Avenger Titan et le Corsair). *Portes* et *Verrous* affichent « — » jusqu'à ce que CIG les branche.

### Corrigé
- Appli web : sur téléphone, les boutons du haut débordaient de l'écran ; ils passent maintenant à la ligne.

## [0.3.8] — 2026-11-22

### Ajouté
- **Morse Code** (Stream Deck) et API de l'appli web : morse avec les **phares du vaisseau** en plus de la torche (réglage *Lumière*, `light: "ship_lights"` dans `POST /api/v1/morse`, contrat **1.4.0**) ; les phares sont allumés / éteints explicitement et laissés éteints à la fin. Les touches existantes gardent la torche.
- Appli web : **morse dans tes vues** — case *Message morse* (texte enregistré, torche ou phares, durée d'un point, répétitions, réglés avec ✏️ ; allumée pendant l'envoi) et case *Morse libre* (tape un message sur le moment, torche ⇄ phares ; le dernier texte est gardé sur l'appareil). Un appui sur une case morse pendant un envoi l'arrête. API des vues : `settings` sur les cases `morse` / `morse_free`, `morse` dans l'événement `state` (contrat **1.5.0**).
- **Lettre en cours** pendant un envoi morse : la lettre et son code (signe allumé en surbrillance, `␣` entre deux mots, tour en cours si répété) s'affichent sur la touche **Morse Code** du Stream Deck, dans les cases morse des vues et sur la tuile morse de la grille. API : `morse.progress` dans l'événement `state`.

### Modifié
- Dépôt GitHub renommé **Sokren/sc-telemetry-deck** (les anciens liens redirigent) ; liens mis à jour.

## [0.3.7] — 2026-11-21

### Ajouté
- **Ship Display** : **vaisseau** (constructeur, modèle, en vol / posé), **boucliers** et **coque** (les boucliers se vident en mode NAV), **vitesse**, **vitesse verticale** (signée), **altitude radar**, **G subis** et **réserve de boost** (« Boost ▲ » quand il est engagé, rouge si critique), **hydrogène** — vérifié en vol sur l'Arrow et le Lightning F8C.
- Appli web : encart **Mon vaisseau** (modèle, constructeur, état, mode, rôle, siège lisible — ex. « Copilote » — avec le nom technique du siège en info, boost, instruments principaux) en tête de l'onglet *Vaisseau* et dans le menu *Ajouter* des vues ; instruments **Vitesse verticale**, **Accélération (G)** et **Boost** ; modèle du vaisseau dans l'API (`shipStatus.model`, `boostEngaged`) ; contrat d'API **1.3.0** (ajouts seulement, couvre aussi les instruments ajoutés en 0.3.5–0.3.6).

### Corrigé
- Appli web : l'altitude radar affichait la valeur « hors de portée » du jeu (3,4e38) au lieu de « — ».
- Appli web : la coque affichait 0 % en rouge quand le jeu ne l'envoie pas ; maintenant « — ».

## [0.3.6] — 2026-11-21

### Ajouté
- **Ship Display** : **armes prêtes à tirer** (« 1 / 2 », jauge colorée), **groupe d'armes actif** (« Toutes » pour le groupe 0, puis 1, 2… comme en jeu) et **cardans** (fixes / libres). Affichage seulement.
- Appli web : instruments **Armes prêtes**, **Groupe d'armes** et **Cardans** (onglet Vaisseau, API, vues).
- Appli web : **🔁 Auto** — changement de vue automatique par appareil : onglet ou vue à pied / assis / EVA (par défaut : à pied → *Personnage*, assis → *Vaisseau*), après 2 s dans la même position, jamais pendant l'édition ; un onglet changé à la main est gardé jusqu'au prochain changement de position.

## [0.3.5] — 2026-11-21

### Ajouté
- **Ship Display** (Stream Deck) : les **contre-mesures** du vaisseau en direct — leurres et brouilleurs ensemble (« 45 / 3 ») ou l'un des deux — sur une touche (valeur + jauge colorée) ou une molette de Stream Deck +. 100 % = le plus grand stock vu pour ce modèle de vaisseau pendant qu'un afficheur est visible (le jeu n'envoie pas le maximum). Affichage seulement : le jeu n'expose aucune commande pour lancer des contre-mesures.
- Appli web : instruments **Leurres** et **Brouilleurs** dans l'onglet *Vaisseau*, l'API et le menu *Ajouter* des vues.

## [0.3.4] — 2026-11-21

Appli web seulement (plugin Stream Deck inchangé depuis la 0.3.2).

### Ajouté
- **Tes vues** : compose tes propres onglets (le premier : *Ma vue* ; **＋** en ajoute, jusqu'à 10) avec des sections
  nommées (demi ou pleine largeur) et des cases choisies dans un menu **Ajouter** : constantes, instruments, voyants,
  fonctions du vaisseau, actions, émotes. Glisser-déposer (souris ou doigt), tailles 1× / 2×, cadenas pour modifier /
  renommer / supprimer. Enregistrées dans l'appli (`view.json`) et gardées au redémarrage ; chaque vue est enregistrée
  séparément, deux écrans peuvent donc modifier deux vues en même temps.
- Lien `?view=<id>` pour ouvrir une vue ; sur téléphone, les onglets deviennent une liste.
- **Accès tablette / téléphone** (📱, PC seulement) : interrupteur réseau local (désactivé par défaut), **QR code** et
  adresse complète masqués à chaque ouverture (aucune IP à l'écran), *Copier le lien*, *Ouvrir sur [vue]*,
  *Nouveau jeton*, nombre d'appareils connectés sans adresse, choix de la carte réseau (cartes virtuelles écartées).
  Option avancée : écouter sur toutes les interfaces (0.0.0.0), avec avertissement et confirmation.
- Fenêtre **À propos** : version de l'appli, version du jeu vérifiée, actions disponibles ou non, liens GitHub.
- Contrat d'API 1.2.0 : `/api/v1/views`, `/api/v1/lan`, `/api/v1/lan/token`, `/api/v1/lan/qr`, événement `views`.

### Tiers
- QR codes faits avec [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT), intégré à l'exe.

## [0.3.3] — 2026-11-21

### Ajouté
- Appli web : **les 34 émotes du joueur** dans l'onglet *Personnage*, lues en direct dans le jeu, ✔ / ⚠ à l'appui.
- Appli web : **version de l'appli** à côté du titre (au survol : version du jeu du schéma embarqué).

### Documentation
- Mise en place **Star Citizen 4.10.3 (LIVE)** : `setx GRPC_CLIENT_SERVER_ENABLED true` (affichage seulement ; les
  actions demandent la 5.0).
- Encart bêta et limites par version dans le README.

### Jeu
- Schéma vérifié sur le build 5.0 PTU 13248297 (5.0.202.10025) : inchangé (112 actions).

## [0.3.2] — 2026-11-21

### Ajouté
- Détection des versions du jeu sans commandes d'actions (ex. 4.10), uniquement par l'API du jeu : les touches
  Stream Deck affichent ⚠ avec un message clair dans le journal, l'appli web affiche un bandeau, les affichages
  continuent de marcher.
- API : champ `actions` (`available` / `unsupported` / `unknown`) dans `GET /api/v1/status` et l'événement `status`
  (contrat 1.1.0, ajout seulement).

## [0.3.1] — 2026-11-21

### Ajouté
- **`sc-telemetry-web.exe`** : l'appli web en un seul exécutable — pas besoin de Node.js, la page s'ouvre au double-clic.
- Un `sc_extrait.desc` / `actions.json` à jour posé à côté de l'exe remplace ceux embarqués (après un patch).

### Note
- L'exe n'est pas signé : Windows SmartScreen peut avertir la première fois (*Informations complémentaires →
  Exécuter quand même*).

## [0.3.0] — 2026-11-21

### Ajouté — Stream Deck
- **Ship Toggle** : 17 fonctions du vaisseau avec leur état en direct (train, phares, VTOL, transformation, découplage,
  G-safe, assistance de proximité, ESP, HUD avancé, vision nocturne, NAV/SCM, puissance moteurs / armes / boucliers,
  puissance générale, portes) ; bascule / allumer seulement / éteindre seulement ; trois styles (texte, voyant, fond coloré).
- **Ship Action** : toutes les commandes du vaisseau et du siège ; les variantes on / off / bascule regroupées en une
  ligne avec un réglage de mode (touches existantes converties automatiquement).
- Les actions dangereuses (autodestruction, éjection, coupure d'alimentation, ouverture / déverrouillage des portes) ne
  sont jamais proposées ni envoyées.

### Ajouté — appli web (aperçu)
- Grille de boutons, onglet *Personnage* (position, rôle, 13 constantes) et onglet *Vaisseau* (instruments, voyants,
  fonctions cliquables), en direct, en français et en anglais.
- API publique documentée (OpenAPI / Swagger sur `/api/docs`), jeton obligatoire, ce PC seulement.

## [0.2.0] — 2026-11-21

### Ajouté
- **Actor Display** : une constante du personnage sur une touche (valeur + jauge colorée) ou sur une **molette du
  Stream Deck +** (tourner pour changer de valeur) : santé, oxygène, faim, soif, températures, rythme cardiaque,
  gravité, pression, radiations, intoxication, air respirable, équilibre. « — » quand le jeu est fermé ou que le
  personnage n'est pas encore apparu.
- Un seul flux de télémétrie partagé, ouvert seulement quand un affichage est visible.

## [0.1.0] — 2026-11-20

Première version.

### Ajouté
- **Actor Action** : actions du perso (mobiGlas, torche, carte stellaire, visière) et les 34 émotes,
  dans une liste groupée.
- **Morse Code** : fait clignoter la torche en morse (texte, durée d'un point, répétitions).

### Problèmes connus
- En 5.0 PTU, le jeu accepte l'action `mobiglas` mais n'ouvre pas le mobiGlas.

[0.5.6]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.6
[0.5.5]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.5
[0.5.4]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.4
[0.5.3]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.3
[0.5.2]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.2
[0.5.1]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.1
[0.5.0]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.0
[0.4.0]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.4.0
[0.3.15]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.15
[0.3.14]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.14
[0.3.13]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.13
[0.3.12]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.12
[0.3.11]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.11
[0.3.10]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.10
[0.3.9]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.9
[0.3.8]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.8
[0.3.7]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.7
[0.3.6]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.6
[0.3.5]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.5
[0.3.4]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.4
[0.3.3]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.3
[0.3.2]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.2
[0.3.1]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.1
[0.3.0]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.0
[0.2.0]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.2.0
[0.1.0]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.1.0
