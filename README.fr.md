# SC Telemetry Deck

> [!CAUTION]
> **Ne fonctionne pas sur la 5.0 PTU actuelle (25 nov. 2026).**
> Depuis le build PTU **5.0.202.35026** (CL 13273298, compilé le 24 nov. 2026), le client du jeu ne démarre plus son service de télémétrie locale : rien n'écoute sur `127.0.0.1:2942`, donc le plugin et l'appli web ne reçoivent aucune donnée et les actions échouent.
> C'est un changement côté jeu, pas un bug de SC Telemetry Deck, et il n'y a rien à corriger sur ton PC. L'API est toujours présente dans les fichiers du jeu, elle devrait revenir dans un prochain build : cette page sera mise à jour dès que c'est le cas.

**EN** [English](README.md) · 🇫🇷 **Français** · 📜 [Journal des modifications](CHANGELOG.fr.md)

Plugin Stream Deck **et appli web autonome** pour **Star Citizen**, basés sur l'API de télémétrie locale du jeu (gRPC, `127.0.0.1:2942`).

- Déclencher les actions exposées par le jeu (émotes, torche, phares, train, portes quand le jeu les acceptera, master mode…) et voir l'état réel du vaisseau sur la touche
- Afficher les constantes du personnage sur les touches et les molettes du Stream Deck + (oxygène, santé, températures…)
- Pas de Stream Deck ? Les mêmes boutons dans ton navigateur, avec les onglets Personnage et Vaisseau et une API documentée
- Aucune modification du jeu, aucune lecture mémoire : uniquement l'API locale fournie par le client

## Sommaire

- [Démo](#-démo)
- [En bref](#en-bref)
  - [Tablette et téléphone](#tablette-et-téléphone)
  - [Onglet Debug](#onglet-debug)
  - [Journaux](#journaux)
  - [API publique](#api-publique)
- [Installation](#installation)
- [Prérequis](#prérequis)
- [Activer la télémétrie dans Star Citizen](#activer-la-télémétrie-dans-star-citizen)
- [Actions Stream Deck](#actions-stream-deck)
- [L'API en bref](#lapi-en-bref)
- [Appli web et API publique](#appli-web-et-api-publique)
- [Développement du plugin](#développement-du-plugin)
- [Outils](#outils-tools)
- [Limites connues](#limites-connues)
- [Contribuer](#contribuer)
- [Licence](#licence)

## 🎬 Démo

[![SC Telemetry Deck — vidéo de démo (Stream Deck et appli web en jeu)](https://img.youtube.com/vi/t30sASa_oD4/hqdefault.jpg)](https://youtu.be/t30sASa_oD4)

▶️ [Voir sur YouTube](https://youtu.be/t30sASa_oD4)

> ⚠️ Projet communautaire non officiel, sans lien avec Cloud Imperium Games ni Elgato.
> L'API n'est pas documentée par CIG et peut changer à chaque patch.

> [!WARNING]
> **Bêta** — testé en jeu, mais l'API de télémétrie est récente, non documentée par CIG et peut changer à chaque patch.
> Ce qui fonctionne dépend de ta version du jeu : **4.10.3 (LIVE) = affichage seulement**, **5.0 (PTU) = affichage + actions**.
> Voir [Limites connues](#limites-connues). Problèmes ou idées : [Issues](../../issues).

## En bref

### Tablette et téléphone

Pas de Stream Deck ? Utilise ton téléphone ou une vieille tablette comme panneau tactile pour le jeu. Tu n'installes rien sur l'appareil.

- Scanne le QR code que l'appli web affiche sur le PC. L'appareil doit être sur le même Wi-Fi. La page s'ouvre dans son navigateur.
- Utilise les mêmes boutons et jauges en direct que sur le PC. Les boutons affichent l'état réel du vaisseau (train, phares, VTOL, alimentation…) et restent synchronisés avec le jeu.
- Donne à chaque appareil sa propre vue : vaisseau sur la tablette, perso sur le téléphone. Construis tes vues en glisser-déposer et donne-leur un habillage **HUD vaisseau** avec anneaux, arcs et jauges. **🔁 Auto** change de vue quand tu quittes ton siège ou que tu sors en activité extravéhiculaire (EVA).
- L'accès est désactivé par défaut et limité à ton réseau local. Le QR code et l'adresse IP restent masqués jusqu'à ce que tu cliques sur **👁 Afficher** : tu peux streamer sans risque.
- La page ne se charge pas sur l'appareil ? Sur le PC, le réseau Windows doit être en **Privé** (pas Public), et le pare-feu ne doit pas avoir de règle **Bloquer** pour l'appli : vérifie dans *Pare-feu Windows → Autoriser une application via le pare-feu*.

<p align="center">
  <img src="docs/images/phone.png" height="420" alt="Appli web sur un téléphone, onglet Vaisseau">
  <img src="docs/images/tablet-qr.png" height="420" alt="Fenêtre Tablette / téléphone sur le PC, avec son QR code">
</p>

Pour le configurer, voir **Tablette / téléphone** dans [Appli web et API publique](#appli-web-et-api-publique).

### Onglet Debug

L'onglet Debug affiche tout ce que le jeu envoie. Sers-t'en pour vérifier ce que ton vaisseau expose vraiment, ou pour joindre des données à un rapport de bug.

- Chaque section se met à jour en direct et affiche son âge. L'arbre complet montre en gris les champs du schéma que le jeu n'envoie pas.
- **⏺ Enregistrer** garde le flux brut dans un fichier `.json`.
- Le journal liste les 200 dernières actions envoyées, avec la réponse du jeu et le temps de réponse.

Pour l'activer, va dans **⚙ Options > Avancé (cet appareil) > Mode debug**.

<p align="center"><img src="docs/images/debug.png" width="800" alt="Onglet Debug : arbre brut de la télémétrie et journal des actions envoyées"></p>

### Journaux

L'appli web tient deux journaux sur disque, dans `%APPDATA%\SC Telemetry Deck\logs\` :

- **l'historique** (`audit.jsonl`) dit qui a fait quoi : appli démarrée ou arrêtée, jetons créés, renouvelés ou révoqués, accès réseau local, plugins, actions dangereuses envoyées, accès refusés (une rafale = une ligne avec son compteur) ;
- **le diagnostic** (`app.jsonl`) suit les erreurs : données du jeu perdues ou retrouvées, port occupé, erreurs internes.

Ils ne contiennent jamais de jeton, ni pseudo, lieu, solde, mission ou sortie des plugins. Une adresse IP n'y figure que tronquée (`192.168.1.0/24`), sur un refus venant du réseau local. Ils ne grossissent pas sans fin : environ 11 Mo au plus (historique 1 Mo × 5, diagnostic 2 Mo × 3 et 7 jours).

**⚙ Options > Journaux** montre leur taille, ouvre le dossier, et **Exporter pour le support…** fabrique un zip après un aperçu en phrases lisibles (sans adresse IP). Envoie ce zip plutôt que le dossier.

### API publique

L'appli web expose une API REST documentée pour des overlays de stream, des bots, des tableaux de bord et de la domotique.

- Ouvre la Swagger UI sur `http://127.0.0.1:8743/api/docs` pour lire le contrat OpenAPI et essayer chaque requête dans ton navigateur.
- Lis le perso, les instruments du vaisseau, les voyants et les fonctions du vaisseau.
- Déclenche des actions, appuie sur les fonctions du vaisseau et gère les vues.
- Reçois les mises à jour en temps réel avec les Server-Sent Events (SSE) sur `/api/v1/events`, sans interroger en boucle.
- Chaque requête demande le jeton d'accès (`Authorization: Bearer …`). Par défaut, l'API ne répond que sur ce PC.
- Lis la [référence de l'API de l'appli web](docs/api/web-app-api.fr.md) pour tous les points d'accès, avec des exemples.

<p align="center"><img src="docs/images/api-swagger.png" width="800" alt="Swagger UI de l'API de l'appli web"></p>

---

## Installation

1. **Active la télémétrie dans Star Citizen** — [voir les étapes ci-dessous](#activer-la-télémétrie-dans-star-citizen) (une commande en 4.10.3 LIVE, une ligne dans `user.cfg` en 5.0 PTU).
2. Télécharge les fichiers de la dernière [release](../../releases/latest) :
   - **Plugin Stream Deck** : `com.sokren.sc-telemetry.streamDeckPlugin` — double-clique dessus, le logiciel Stream Deck l'installe. Les actions apparaissent dans la catégorie **Star Citizen**.
   - **Appli web** (sans Stream Deck) : `sc-telemetry-web.exe` — un seul fichier, rien à installer. Double-clique dessus : la page s'ouvre dans ton navigateur. Windows peut afficher un avertissement SmartScreen la première fois (le fichier n'est pas signé) : *Informations complémentaires → Exécuter quand même*. Après un patch du jeu, tu peux poser un `sc_extrait.desc` / `actions.json` à jour à côté de l'exe.
   - **Appli web, version portable** : `sc-telemetry-web-<version>-portable.zip` — pour les PC où **Windows Smart App Control** bloque l'exe (une fenêtre « application potentiellement dangereuse » avec seulement *OK*). Même appli, lancée avec le `node.exe` officiel, signé. Avant d'extraire : clic droit sur le zip → *Propriétés* → cocher **Débloquer**, puis *Extraire tout* et double-clique sur `SC Telemetry Web.cmd`. Si c'est encore bloqué, débloque le `.cmd` de la même façon, ou lance `.\runtime\node.exe app\server.mjs` dans un terminal ouvert dans le dossier (détails dans le `README.txt` du zip).

## Prérequis

| | Version minimale |
|---|---|
| Star Citizen | **4.10.3 (LIVE)** : affichage des informations seulement · **5.0 (PTU)** : tout (affichage + actions — `TriggerGameAction` n'apparaît qu'en 5.0) |
| Stream Deck (logiciel) | 7.1 |
| Node.js (développement uniquement) | 24 |

## Activer la télémétrie dans Star Citizen

Le serveur de télémétrie local est **désactivé par défaut**. La façon de l'activer dépend de la version du jeu. Ces étapes sont aussi dans l'appli web : bouton **❓ Activer la télémétrie**, affiché tant que le jeu n'envoie rien.

### Star Citizen 4.10.3 (LIVE) — variable d'environnement

1. Ferme complètement le jeu **et le RSI Launcher** (y compris son icône à côté de l'horloge).

2. Ouvre **PowerShell** (menu Démarrer → tape `PowerShell`) et lance :
   ```powershell
   setx GRPC_CLIENT_SERVER_ENABLED true
   ```
   Il répond `Opération réussie : la valeur spécifiée a été enregistrée.` La variable est enregistrée pour ton compte Windows : une seule fois suffit.

3. Lance le **RSI Launcher**, puis le jeu. Le launcher doit être lancé *après* la commande : c'est lui qui transmet la variable au jeu.

4. Fais apparaître ton perso : les touches et la page web affichent tes constantes et l'état de ton vaisseau. En 4.10.3, les actions (émotes, commandes du vaisseau…) ne peuvent pas être déclenchées — voir [Limites connues](#limites-connues).

### Star Citizen 5.0 (PTU) — `user.cfg`

1. Ferme le jeu, puis va dans le dossier du canal de jeu sur lequel tu joues, par exemple :
   ```
   C:\Program Files\Roberts Space Industries\StarCitizen\PTU\
   ```
   (Ton dossier d'installation peut être différent.)

2. Ouvre le fichier `user.cfg` qui s'y trouve. S'il n'existe pas, crée-le : dans le Bloc-notes, *Fichier → Enregistrer sous*, nom `user.cfg`, type **Tous les fichiers** (pas `user.cfg.txt`).

3. Ajoute cette ligne et enregistre :
   ```ini
   server.game.telemetry.enabled=1
   ```

4. Lance le jeu. Dans `Game.log` (même dossier), tu dois trouver :
   ```
   [User CFG ] server.game.telemetry.enabled=true
   <Register Service> Service 'sc.game.telemetry.v1.GameTelemetryService' registered
   <GameTelemetry> Local services server is running on 127.0.0.1:2942
   ```

5. Le flux ne démarre qu'une fois le personnage **apparu** (ligne `Initializing game telemetry component of local player`). D'ici là, les touches et la page web affichent « — ».

Le serveur écoute uniquement sur `127.0.0.1`, sans TLS ni authentification : il n'est pas accessible depuis le réseau.

### Linux (Wine / LUG)

Merci à [u173487](https://github.com/u173487) pour ces étapes ([issue n°1](../../issues/1)). En 4.10.3 LIVE, la variable d'environnement se met dans le préfixe Wine du jeu au lieu de `setx` :

1. Indiquez le préfixe de Star Citizen (la ligne `exec` de votre fichier de lancement, sans `sc-launch.sh` à la fin) :
   ```bash
   export WINEPREFIX="/chemin/vers/votre/prefixe/star-citizen"
   ```
2. Ajoutez la variable :
   ```bash
   wine reg add "HKCU\\Environment" /v GRPC_CLIENT_SERVER_ENABLED /t REG_SZ /d true /f
   ```
   La réponse est `reg: The operation completed successfully`.
3. Vérifiez :
   ```bash
   wine reg query "HKCU\\Environment" /v GRPC_CLIENT_SERVER_ENABLED
   ```
   Attendu : `GRPC_CLIENT_SERVER_ENABLED    REG_SZ    true`.
4. Redémarrez le serveur Wine pour que le jeu la voie, puis lancez le jeu :
   ```bash
   wineserver -k
   ```

En 5.0 PTU, la ligne de `user.cfg` ci-dessus devrait suffire, puisque le fichier est dans le dossier du jeu, à l'intérieur du préfixe (pas encore testé sous Linux). Le plugin Stream Deck est réservé à Windows ; sous Linux, utilisez l'appli web : lancez `sc-telemetry-web.exe` avec Wine, dans le même préfixe.

## Actions Stream Deck

| Action | Rôle |
|---|---|
| **Actor Action** | déclenche une action du personnage (mobiGlas, torche, carte stellaire, visière) ou une émote (34). Liste déroulante groupée « Personnage » / « Émotes », fournie par le jeu s'il tourne, sinon par l'instantané `schema/actions.json`. ✔ si le jeu accepte, ⚠ sinon (raison dans le journal du plugin). |
| **Morse Code** | fait clignoter la **torche** ou les **phares du vaisseau** en morse : lumière, texte, durée d'un point (100–2000 ms) et répétitions réglables. Pendant l'émission, la touche affiche la lettre en cours et son code (le signe allumé en gros, `␣` entre deux mots, le tour si le message est répété). Un appui pendant l'émission l'arrête et éteint la lumière. ⚠ La torche doit être éteinte au départ (le jeu n'expose pas son état) ; les phares sont allumés / éteints explicitement (assis dans un vaisseau). |
| **Actor Display** | affiche une constante du personnage en continu : santé, oxygène, faim, soif, température corporelle / extérieure, rythme cardiaque, gravité, pression, rayonnement, intoxication, atmosphère respirable, solde ; et, depuis la 5.0 PTU (build 13273298) : **mode** du perso (vol, minage…), **lieu**, **CrimeStat** (barre rouge), **zone d'armistice** (barre verte), **mission suivie** (objectifs faits / total), **FPS** et **ping**. Sur une touche : valeur + jauge colorée (vert ≥ 50 %, orange 25–50 %, rouge < 25 %). Sur une molette de Stream Deck + : valeur et jauge sur l'écran tactile, **tourner pour changer de donnée**. « — » si le jeu est fermé ou le perso pas encore apparu. |
| **Ship Display** | affiche une donnée du vaisseau en continu : **contre-mesures** — leurres et brouilleurs ensemble (« 45 / 3 »), ou l'un des deux —, **armes prêtes à tirer** (« 1 / 2 »), **groupe d'armes actif**, **cardans** (fixes / libres), **vaisseau** (constructeur, modèle, en vol / posé), **boucliers**, **coque**, **vitesse**, **vitesse verticale**, **altitude radar**, **G subis**, **réserve de boost** (« Boost ▲ » quand il est engagé), **hydrogène** ou, depuis la 5.0 PTU (build 13273298), **saut quantique** (temps restant et destination, % de calibrage pendant l'alignement), **distance restante** et **calibrage**. Même rendu qu'Actor Display : valeur + jauge colorée sur une touche, écran tactile + **tourner pour changer de donnée** sur une molette de Stream Deck +. Le jeu n'envoie pas le stock maximal : 100 % = le plus grand stock vu pour ce modèle de vaisseau **pendant qu'un afficheur du plugin est visible**. « — » si le jeu est fermé, le perso pas assis, ou si le vaisseau n'envoie pas cette donnée (contre-mesure, armes, boost, hydrogène…). Affichage seulement : le jeu n'expose aucune commande pour lancer des contre-mesures, changer de groupe d'armes ou verrouiller les cardans. |
| **Ship Action** | commandes du vaisseau et du siège (prêt au vol, ATC, ping, héler, quantum, modes du siège…), liste groupée comme Actor Action. **Les fonctions avec état sont regroupées en une ligne** (train, phares, VTOL, transformation, découplage, G-safe, croisière — lecture seule, utilise Alt+C en jeu —, assistance de proximité, ESP, HUD avancé, vision nocturne, mode NAV/SCM, puissance moteurs / armes / boucliers, puissance générale, portes, verrous) et **la touche affiche leur état réel** : pictogramme qui change avec l'état, petit « pop » au changement, animation pendant un mouvement ; « — » hors du vaisseau ou si le vaisseau n'a pas la fonction. Par touche : **mode** (bascule selon l'état lu, allumer, éteindre — « Allumer » sur une fonction déjà allumée n'envoie rien), **image** (A texte, B voyant, C fond coloré, ou sans état : icône fixe) et **alerte rouge** (contour rouge et ⚠ quand portes ou verrous sont ouverts). Les actions sensibles (autodestruction, sortie d'urgence, ouverture / déverrouillage des portes, coupure de l'alimentation…) partent en un appui ; l'**éjection** demande de rester appuyé 1,5 s (un anneau rouge se remplit, relâcher avant annule). *Ship Toggle* (avant la 0.3.14) est fusionnée ici : les touches déjà posées continuent de marcher. |

Les libellés suivent la langue du logiciel Stream Deck (français, sinon anglais). Sur les touches qui dessinent leur image (Ship Action avec état, Actor Display, Ship Display), le **titre** saisi dans le Stream Deck remplace le nom affiché ; titre vide = nom par défaut.

## L'API en bref

Page complète, avec l'état selon la version du jeu, les sections du flux, les chemins utiles et les limites connues : [API de télémétrie locale de Star Citizen](docs/api/game-telemetry-api.fr.md).

Service `sc.game.telemetry.v1.GameTelemetryService` :

| RPC | Rôle |
|---|---|
| `TelemetryStream` | flux continu (~17 frames/s) : personnage, vaisseau, armes, événements, retour de force, tourelle |
| `ListTriggerableActions` | liste des actions déclenchables (112 en 5.0 PTU, voir [schema/actions.json](schema/actions.json)) |
| `TriggerGameAction` | déclenche une action par son nom (`action_name`, `hold_ms` optionnel) |

Le serveur ne supporte pas la réflexion gRPC : il faut le schéma (`.proto` / `.desc`).
Le schéma est embarqué dans `StarCitizen.exe` ; `tools/sc_extract_proto.py` le reconstruit (voir [schema/](schema/README.fr.md)).

Test rapide avec [grpcurl](https://github.com/fullstorydev/grpcurl) :
```cmd
grpcurl -plaintext -protoset schema/sc_extrait.desc -d "{}" 127.0.0.1:2942 sc.game.telemetry.v1.GameTelemetryService/ListTriggerableActions
```

## Appli web et API publique

Pour les joueurs **sans Stream Deck** : les mêmes boutons et afficheurs dans un navigateur, servis par une petite appli locale. Elle expose aussi une **API publique documentée (OpenAPI / Swagger)** utilisable par n'importe quel autre logiciel (overlay de stream, bot, tableau de bord…).

```powershell
npm install
npm run build:web
npm run start:web        # ouvre la page dans le navigateur (ajouter -- --no-open pour ne pas l'ouvrir)
npm run build:exe        # fabrique dist\sc-telemetry-web.exe (un seul fichier, Node SEA)
npm run build:portable   # fabrique dist\sc-telemetry-web-<version>-portable.zip (node.exe signé + appli, pour Smart App Control)
```

- Page : `http://127.0.0.1:8743/` — l'appli l'ouvre avec le jeton d'accès inclus. Onglets : **Personnage** (position, rôle, les 13 constantes, une ligne **Actions** — carte stellaire, visière, mobiGlas, torche — et les 34 émotes, cliquables), **Vaisseau** (un gros bouton **✈ Prêt au vol**, un **résumé du perso** sur une ligne — santé, faim, soif, oxygène, air respirable ; à masquer avec ✕ ou dans ⚙ Options —, un encart **Mon vaisseau** — modèle, constructeur, en vol / posé, mode, rôle, boost —, instruments — dont les contre-mesures, leurres et brouilleurs, les armes prêtes, le groupe d'armes, les cardans, la vitesse verticale, les G et la réserve de boost —, voyants et les 18 fonctions, cliquables sauf la croisière, en lecture seule) et **tes vues** (la première : **Ma vue** ; **＋** en ajoute, jusqu'à 10, vierge ou depuis un modèle : *Commandes rapides* — les boutons de l'ancien onglet Grille et d'autres commandes courantes —, *Fiche RPG*, *Instrument de bord*, *Xeneon Edge*) : tes propres dispositions, avec des sections nommées (demi ou pleine largeur) et les cases que tu choisis dans un menu **Ajouter** (constantes, instruments, voyants, fonctions du vaisseau, actions, émotes, **morse** : un message enregistré — texte, torche ou phares, vitesse, répétitions, réglés avec ✏️ — ou un champ libre pour taper un message sur le moment ; pendant l'envoi, la case affiche la lettre en cours et son code, le signe allumé en surbrillance), déplacées par glisser-déposer (souris ou doigt). Déverrouille une vue avec le cadenas pour la modifier, la renommer ou la supprimer, verrouille-la pour l'utiliser. Les vues sont enregistrées dans l'appli (`view.json` à côté de `settings.json`) et gardées quand elle redémarre : une vue par écran (PC, tablette, téléphone…), et un lien finissant par `?view=<id>` ouvre directement une vue (l'appareil s'en souvient ; les onglets, ou une liste sur téléphone, changent de vue). **⚙ Options** : thème de couleurs (Actuel, Cockpit vert, Ambre, Bleu nuit, Clair) et couleur d'accent, langue (un bouton par langue), format des nombres (1 234,5 ou 1,234.5, quelle que soit la langue), vue automatique, accès tablette / téléphone et aide — thème, langue, format des nombres et vue automatique sont retenus par appareil. **🔁 Auto** (par appareil, dans ⚙ Options) : ouvre tout seul la vue choisie quand ton perso est à pied, assis ou en EVA, après 2 s dans la même position, jamais pendant que tu modifies une vue.
- **Exporter / importer une vue** (cadenas ouvert, **⇪ Exporter** / **📥 Importer**) : une vue ou toutes tes vues, en fichier `.json` (sauvegarde) ou en **code à copier-coller** (`SCTD1:…`, pour Discord, Reddit…). À l'import, un aperçu dit avec quelle version la vue a été exportée et liste les cases que ta version ne sait pas lire (elles sont laissées de côté, le reste est importé) ; les vues importées s'ajoutent aux tiennes, rien n'est remplacé. API : `GET /api/v1/views/export` (`?id=`, `&as=code`), `POST /api/v1/views/import` (`?dry_run=1` pour l'aperçu).
- **Personnaliser une vue** (cadenas ouvert) : **Habillage** en tête de vue — *Standard* ou *HUD vaisseau* (cadres d'écran de bord, chiffres à chasse fixe, couleurs de ton thème). Chaque case a un bouton **⚙** : un **nom affiché** (n'importe quel texte, toute langue, emojis — sinon le nom du jeu ; seule la vue change, pas l'API ni le Stream Deck) et un **style** pour les jauges — carte, anneau, arc, barre, barre verticale, segments, segments verticaux ou chiffre en gros (valeurs sans maximum, comme la vitesse : carte ou chiffre). Pour le solde, ⚙ choisit aussi l'**échelle** : auto (15,0 M), milliers (15 021 k), millions (15,02 M) ou tous les chiffres. **Largeur** en emplacements avec le bouton « 2 → 3 » : 8 par ligne dans une section pleine largeur, 4 dans une demi-section ou sur téléphone. Les vues existantes gardent leur disposition.
- **Modèles de vues** : **＋** propose *Vierge* ou un modèle tout prêt, comme **Xeneon Edge – pilote** (poste de pilotage pour écran tactile large 2560×720 : vol, énergie, quantique, atterrissage et personnage). La vue créée se modifie ensuite comme les autres. Le même modèle est fourni à importer dans [`docs/vues/`](docs/vues/) (`.json` FR / EN et code `SCTD1:`). Les sections peuvent faire **toute la largeur, la moitié ou un tiers** (boutons **−** / **+**) et être **hautes** (↕, sur deux lignes) ; la largeur d'une case se règle aussi par **−** / **+** (de 1 à 16 emplacements) et une case glissée se pose dans la colonne où on la lâche (emplacements vides, bouton centré…) ; l'habillage **Cockpit** reprend le style du poste de pilotage, et de nouveaux styles s'ajoutent dans ⚙ : **règle de cap** (cap), **interrupteur** (fonctions du vaisseau, ex. SCM / NAV), **glisser** ou **maintenir 1,5 s** pour confirmer une action (ex. autodestruction), plus le style **ligne** (nom et valeur sur une ligne) et le voyant **BOOST** (gris, allumé quand tu boostes).
- Swagger UI : `http://127.0.0.1:8743/api/docs` — contrat : `/api/v1/openapi.json`.
- Chaque appel à l'API demande un jeton (`Authorization: Bearer …`), enregistré dans `%APPDATA%\SC Telemetry Deck\settings.json` : le **jeton admin** ne marche que sur le PC ; chaque **tablette ou téléphone** reçoit son propre jeton en scannant un QR code d'invitation, avec les droits de la page sans les réglages (réseau local, jetons, plugins, mises à jour).
- **Mises à jour** (⚙ Options) : l'appli vérifie sur GitHub au démarrage puis chaque jour s'il existe une version plus récente (elle lit seulement les versions publiques et ne propose que les versions principales — préversions, bêtas et versions candidates ignorées — ; n'envoie aucune donnée ; désactivable). Si oui, un badge **⬆ x.y.z disponible** apparaît en haut et **Ouvrir GitHub ↗** mène à la page de la version — télécharge-la toi-même et remplace l'exe (ferme l'appli avant). Rien n'est téléchargé automatiquement.
- **🧭 Instrument de bord** : onglet tout fait pour une tablette posée à côté du clavier — saut quantique en anneau, vaisseau et personnage en jauges à crans, fonctions, mission suivie, performances ; chiffres à chasse fixe, une seule couleur d'accent (celle du thème). Vue intégrée : elle ne compte pas dans les 10 vues et ne se modifie pas ; pour une version à toi, crée une vue depuis le modèle *Instrument de bord* (＋ Nouvelle vue). Le même style existe comme **habillage** de n'importe quelle vue (*Instrument de bord*). Pour l'ouvrir directement sur la tablette : ⚙ Options → Tablette / téléphone → *Ouvrir sur* : Instrument de bord (lien `?view=instrument`).
- **Nouveautés du jeu 5.0 PTU (build 13273298)** — affichées seulement quand le jeu les envoie (ce build n'ouvre pas encore l'API locale : pas vérifiées en jeu) : **état du jeu** dans la barre du haut (menu principal, chargement, en jeu, menu ouvert) ; onglet **Vaisseau** : encart **Saut quantique** à côté de « Mon vaisseau » (destination, temps restant, distance, charge et calibrage) ; onglet **Personnage** : **pseudo, mode** (vol, combat, minage, récupération…), **lieu** et juridiction, **zone d'armistice**, **CrimeStat**, et une rubrique **Mission suivie** (objectif en cours, objectifs faits / total, temps restant) ; onglet **Debug** : rubrique **Performances** (FPS, temps CPU / rendu / GPU, mémoire vidéo, ping, perte de paquets, serveur, shard — peut-être seulement avec `server.game.telemetry.debug.displayinfo`), numéro de trame et **trames perdues**. Toutes ces données existent aussi en **cases de Ma vue** (menu **Ajouter** : onglets Personnage, Vaisseau et **Jeu**). **🔁 Auto** : une vue peut s'ouvrir **selon le mode** du perso (minage → ta vue « Minage »…), prioritaire sur la position quand une vue est choisie. API : `GET /api/v1/game` ; nouveaux champs dans `/api/v1/character` et `/api/v1/ship/status` (contrat **1.12.0**).
- **🐞 Mode debug** (⚙ Options → *Avancé*, par appareil) : ajoute un onglet **Debug** avec **tout ce que le jeu envoie**, brut et en lecture seule — chaque section avec son âge (vert = à jour, orange = périmée, gris = jamais reçue), ou **Tout** d'un coup ; l'arbre complet avec en gris les **champs du schéma que le jeu n'envoie pas** (pour voir ce qu'un vaisseau expose vraiment) ; filtrer, figer, copier le JSON ou un chemin ; les derniers événements du jeu ; les trames par seconde. **⏺ Enregistrer** garde chaque trame brute (jusqu'à 10 000, environ 10 min) et les télécharge en fichier `.json` — pratique à joindre à un rapport de bug. L'onglet Debug liste aussi les **200 dernières actions envoyées** par l'appli web et l'API (heure, action, origine — Personnage, Vaisseau, vue ou API —, position du perso, réponse du jeu comme *pas permise dans cette situation* / FILTERED ou *refusée* / FAILED, temps de réponse), avec *Erreurs seulement*, *Copier* et *Vider* ; elles sont ajoutées à l'enregistrement. Un bouton qui affiche ⚠ explique pourquoi au survol. API : `GET /api/v1/debug`, `POST` / `DELETE /api/v1/debug/recording`, `DELETE /api/v1/debug/actions`.
- **Tablette / téléphone** (dans ⚙ Options, sur le PC seulement) : active **Autoriser l'accès depuis le réseau local**, clique **Ajouter un appareil**, puis scanne le **QR code** avec l'appareil photo de la tablette (même Wi-Fi que le PC). Le QR code sert **une seule fois** et s'éteint au bout de **2 minutes** : l'appareil a ensuite son propre jeton. Le QR code et l'adresse complète sont **masqués** tant que tu ne demandes pas à les voir (aucune IP à l'écran, pratique si tu streames) ; **Copier le lien** marche même masqué. **Ouvrir sur** choisit la vue que le lien ouvre. La fenêtre liste les **appareils** (connecté, vu pour la dernière fois, « nouveau » pendant un jour) : **Renommer** change le nom d'un appareil, **Retirer** en déconnecte un aussitôt, **Retirer tous les appareils** les déconnecte tous ; le PC reste connecté. **Actions dangereuses depuis un appareil** (autodestruction, éjection…) : *comme sur le PC*, *demander une confirmation sur l'appareil* (par défaut ; pour l'éjection, rester appuyé suffit) ou *jamais*. La première fois, Windows peut demander d'autoriser l'appli dans le pare-feu : coche **Réseaux privés**.
  - Désactivé par défaut : l'appli n'écoute alors que **sur ce PC** (`127.0.0.1`). Activé : ce PC plus la carte réseau choisie (les cartes virtuelles — WSL, Hyper-V, VirtualBox, VPN… — sont écartées). Seul le PC peut changer ces réglages ou voir le lien.
  - La connexion **n'est pas chiffrée** : à utiliser chez toi, pas sur un Wi-Fi public. Un appareil inconnu dans la liste ? **Retire-le**.
  - Option avancée, **à tes risques** : **Écouter sur toutes les interfaces (0.0.0.0)** expose l'appli sur toutes les cartes réseau du PC (VPN, machines virtuelles, Wi-Fi public…) : n'importe qui là-dessus qui obtient le lien peut piloter le jeu.
- **Accès externes** (⚙ Options, sur le PC seulement) : des **jetons nommés** pour tes autres logiciels (VoiceAttack, overlay, bot…), chacun à un niveau — **Lecture** (état du jeu, événements), **Pilotage** (en plus : actions, fonctions du vaisseau, morse, sans éjection, autodestruction ni déverrouillage) ou **Pilotage complet ⚠** (avec ces actions protégées, toujours signalé en rouge) — et utilisable ou non depuis le réseau local. Le jeton n'est montré qu'une fois ; ensuite : **renouveler** (l'ancien cesse aussitôt de marcher), **stopper** 15 min, 1 h ou jusqu'à reprise, **révoquer**, et un **journal en direct** des derniers appels (⚠ jaune quand il y a des erreurs non vues ; chaque action dangereuse envoyée y est marquée « action sensible »). Le jeton de l'appli (page, Stream Deck) ne change pas. API : `/api/v1/access/tokens` ; un outil connaît ses propres droits avec `GET /api/v1/access/me`. Les droits d'un jeton peuvent aussi être choisis un par un (décocher une case : le niveau devient **Personnalisé** ; API : `rights`), jamais au-dessus de son niveau ; une catégorie d'actions apparue après un patch du jeu reste fermée pour lui, sauf si `actions.unknown` est permis.
  Exemple : [piloter le vaisseau à la voix avec VoiceAttack 2](examples/voiceattack/README.fr.md) (jeton Pilotage, réponses et alertes vocales).
- **Plugins** (⚙ Options → Plugins, sur le PC seulement) : des **programmes** que l'appli lance à côté d'elle, posés dans le dossier `plugins` **à côté de l'appli** (un dossier par plugin, avec un `plugin.json` ; un zip dézippé dans son propre dossier marche aussi, par exemple `plugins\MonPlugin-1.0.0\MonPlugin`). Tous les langages : Node, Python ou un `.exe`. Un plugin **nouveau ou modifié ne se lance jamais tout seul** : la fenêtre d'activation montre la commande exacte (lancée sans shell), les fichiers et leur empreinte, le niveau demandé (tu peux en donner un plus bas) et les droits sur tes vues (**lire**, **modifier** celles que tu choisis, **créer** ses propres vues). Chaque plugin reçoit son propre jeton, qui n'existe que pendant qu'il tourne et ne marche que depuis ce PC. **Un plugin est un programme qui tourne avec tes droits** : n'active que du code que tu peux lire, d'une source que tu connais. Un plugin Node ne peut lire que son propre dossier ; les autres n'ont pas cette protection. Le niveau limite ce qu'un plugin fait avec l'API de l'appli, pas avec le jeu : l'API locale du jeu n'a pas de jeton, tout programme qui tourne sur le PC peut la joindre. Dans la barre du haut, **🧩 N plugins** : vert, orange s'il y a des erreurs non vues, rouge si un plugin est **en échec** (3 erreurs en 1 minute). Un plugin qui a **sa propre page web** sur ce PC (`"page": {}` dans son `plugin.json` : l'appli choisit un port libre à chaque lancement et le donne dans `SC_TELEMETRY_PAGE_PORT` ; un `"port"` fixe marche toujours) peut l'afficher dans un **onglet 🧩** de l'appli, si tu coches *Afficher sa page dans l'appli* : cadre isolé, sur le PC. Avec la case *Aussi sur tablette et téléphone*, l'appli **relaie** sa page aux tablettes et téléphones qui la voient déjà (le plugin, lui, reste fermé au réseau) ; pour ça, sa page doit utiliser des **liens relatifs** et se passer de cookies. Le plugin **annonce** sa page avec son jeton (`POST /api/v1/plugins/self/page`) une fois son port lié : sans ça, pas d'onglet. Les boutons de sa page n'appellent pas le plugin directement : ils envoient `POST _sct/cmd` (`{ "command", "args" }`) à l'appli, qui vérifie la commande d'après la liste `commands` de son `plugin.json` et la lui remet sur son flux d'événements (`page.command`) ; il répond par `POST /api/v1/plugins/self/reply`. Exemple : [`examples/plugins/`](examples/plugins/). API : `/api/v1/plugins`.
- Mêmes règles que le plugin pour les actions sensibles : un appui, sauf l'**éjection**, à maintenir 1,5 s.

## Développement du plugin

```powershell
npm install
npm test                 # tests (faux serveur gRPC construit sur le vrai schéma)
npm run build            # construit com.sokren.sc-telemetry.sdPlugin\bin\plugin.js et copie schema\ dans data\
npx streamdeck validate com.sokren.sc-telemetry.sdPlugin
npx streamdeck link com.sokren.sc-telemetry.sdPlugin   # une fois ; redémarrer ensuite le logiciel Stream Deck
npm run watch            # reconstruit et redémarre le plugin à chaque modification
```

Journal du plugin : `com.sokren.sc-telemetry.sdPlugin\logs\`.

### Publier une release

```powershell
npm test; npm run build
npx streamdeck pack com.sokren.sc-telemetry.sdPlugin -o dist -f
git tag -a vX.Y.Z -m "SC Telemetry Deck X.Y.Z"; git push origin main vX.Y.Z
gh release create vX.Y.Z dist\com.sokren.sc-telemetry.streamDeckPlugin --title "SC Telemetry Deck X.Y.Z" --notes-file docs\releases\vX.Y.Z.md
```

Les notes de release sont dans `docs/releases/vX.Y.Z.md`, **bilingues** : anglais d’abord, puis français, séparés par une ligne `---`.
Mettre à jour `Version` dans le manifeste avant d'empaqueter.

## Outils (`tools/`)

Scripts Python autonomes (`pip install grpcio protobuf`) :

| Script | Rôle |
|---|---|
| `sc_extract_proto.py` | extrait le schéma depuis `StarCitizen.exe` et le compare à un schéma existant |
| `sc_champs_inconnus.py` | affiche les champs envoyés par le jeu mais absents du schéma |
| `sc_actions_diff.py` | après un patch : liste les commandes ajoutées / retirées dans `StarCitizen.exe` (sans le jeu) et les actions déclenchables ajoutées / retirées (jeu lancé), met à jour `schema/actions.json` |
| `sc_bridge.py` | pont HTTP/JSON → gRPC (`http://127.0.0.1:8742/action/<nom>`, `/state`, `/value/<chemin>`) |
| `sc_morse.py` | fait clignoter la torche en morse (`python sc_morse.py SOS`) |
| `toggle_flashlight.pyw` | déclenche l'action portant le nom du fichier, sans fenêtre console |

## Limites connues

- **Version du jeu** : en **4.10.3 (LIVE)**, seul l'affichage des informations fonctionne (constantes, état du vaisseau, onglets Personnage et Vaisseau). Le déclenchement d'actions — émotes, commandes du vaisseau, morse — demande la **5.0** (PTU pour l'instant) : en 4.10.3, les touches affichent ⚠ et la page web affiche un bandeau.
- Le **plugin Stream Deck** est réservé à Windows ; l'appli web fonctionne aussi sous Linux avec Wine — voir [Linux (Wine / LUG)](#linux-wine--lug).
- L'état de la **torche** n'est pas exposé (action `toggle_flashlight` uniquement).
- Les événements mort / respawn existent dans le schéma mais ne sont pas émis : se baser sur la santé.
- Une frame peut ne contenir qu'une partie des sections ; les valeurs nulles (`0`, `false`) sont omises (proto3).
- Certaines actions du jeu sont **dangereuses** (`v_self_destruct`, `v_eject`, `v_power_set_off`, ouverture / déverrouillage des portes…) et le jeu les exécute sans confirmation. Les touches et l'appli web les envoient en un appui (éjection : rester appuyé 1,5 s) ; les scripts de `tools/` ne les filtrent pas.

## Contribuer

Signalements, idées et pull requests sont les bienvenus : lisez d'abord [CONTRIBUTING.fr.md](CONTRIBUTING.fr.md).

## Licence

SC Telemetry Deck est distribué sous la [Mozilla Public License 2.0](LICENSE) (MPL-2.0), à partir de la version 0.4.0.
Vous pouvez l'utiliser, le modifier et le redistribuer, y compris dans un projet plus large sous une autre licence ;
les fichiers de ce projet que vous modifiez et redistribuez doivent rester sous MPL-2.0, avec leur code source disponible.

Les **exemples** ([`examples/`](examples/) : plugin d'exemple, plugin VoiceAttack) sont sous **licence MIT**, chacun
avec son `LICENSE` : copiez-les comme point de départ, même pour un plugin fermé, en gardant l'avis de copyright.

**Forks, en bref :** un fichier repris de ce projet garde son en-tête de licence (MPL 2.0 §3.4) ; les fichiers neufs
que vous écrivez sont à vous, sous la licence de votre choix. Les licences des logiciels tiers livrés dans le plugin,
l'appli web et l'exe sont dans `THIRD_PARTY_NOTICES.txt`, à côté d'eux.

**Logo et icônes :** © Sokren, tous droits réservés. Ils ne sont pas couverts par la MPL-2.0 (ni par la licence MIT des exemples) : on ne peut pas les réutiliser, y compris dans un fork (mettez votre propre icône). Cela concerne `favicon.svg`, `logo.svg` et `apple-touch-icon.png` de l'appli web (`src/web/static/`) et les icônes du plugin dans `com.sokren.sc-telemetry.sdPlugin/imgs/plugin/`. Dessinés par [Eman Graphic](https://www.fiverr.com/eman_graphic).

Tiers : les QR codes de l'appli web sont faits avec [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) de Kazuhiko Arase (licence MIT). « QR Code » est une marque déposée de DENSO WAVE INCORPORATED.
