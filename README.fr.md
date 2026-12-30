# SC Telemetry Deck

**EN** [English](README.md) · 🇫🇷 **Français** · 📜 [Journal des modifications](CHANGELOG.fr.md)

**Appli web** pour **Star Citizen**, basée sur l'API de télémétrie locale du jeu (gRPC, `127.0.0.1:2942`) : ton vaisseau, ton perso et tes commandes dans un navigateur, sur le PC, une tablette ou un téléphone.

<p align="center"><img src="docs/images/app-pc-tablet-phone.png" width="100%" alt="L'appli sur un PC (Instrument de bord), une tablette (Quick Commands) et un téléphone (Vaisseau)"></p>

- Vois en direct l'état de ton vaisseau et de ton perso : boucliers, coque, carburant, vitesse, santé, oxygène, températures…
- Déclenche les actions exposées par le jeu (émotes, torche, phares, train, master mode…) et vois l'état réel du vaisseau sur le bouton.
- Compose tes propres vues, une par écran.
- Ouvre le jeu à tes autres outils : API documentée, VoiceAttack, plugins.
- Aucune modification du jeu, aucune lecture de sa mémoire : uniquement l'API locale fournie par le client.
- 🤖 Conçu et essayé en jeu par Sokren, développé avec l'aide de l'IA (Claude Code) : voir [Utilisation de l'IA](#utilisation-de-lia).
- Tu as un Stream Deck ? Utilise [StarDeck](https://developers.robertsspaceindustries.com/resources/streamdeck/), le plugin officiel de CIG. Le plugin Stream Deck de ce projet est [obsolète](#plugin-stream-deck).

> [!NOTE]
> **Star Citizen 5.0 est en LIVE.** L'API locale du jeu demande une **passphrase** : copie-la dans les options du jeu et colle-la dans l'appli (voir [Installation](#star-citizen-50-live-options-du-jeu)).

> ⚠️ Projet communautaire non officiel, sans lien avec Cloud Imperium Games ni Elgato. CIG documente l'API de télémétrie du jeu depuis le 18 décembre 2026, sans garantie qu'elle reste la même : elle peut changer à chaque patch. Problèmes ou idées : [Issues](../../issues).
>
> Ceci est un site de fans de Star Citizen non officiel, sans lien avec le groupe de sociétés Cloud Imperium. Tout contenu de ce site qui n'est pas écrit par son hébergeur ou ses utilisateurs appartient à ses propriétaires respectifs. Site officiel : [robertsspaceindustries.com](https://robertsspaceindustries.com).
>
> Quelques vaisseaux de l'hologramme sont dessinés à l'œil en s'appuyant sur le Fankit officiel de CIG, dont voici la mention : This site is not endorsed by or affiliated with the Cloud Imperium or Roberts Space Industries group of companies. All game content and materials are copyright Cloud Imperium Rights LLC and Cloud Imperium Rights Ltd.. Star Citizen®, Squadron 42®, Roberts Space Industries®, and Cloud Imperium® are registered trademarks of Cloud Imperium Rights LLC. All rights reserved.
>
> *This is an unofficial Star Citizen fan site, not affiliated with the Cloud Imperium group of companies. All content on this site not authored by its host or users are property of their respective owners.*

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/made-by-the-community-white.png">
    <img src="docs/images/made-by-the-community-black.png" width="150" alt="Star Citizen: Made by the Community">
  </picture>
</p>

## Sommaire

- [Démo](#-démo)
- [Fonctions en bref](#fonctions-en-bref)
  - [En images](#en-images)
- [Nouveautés de la 0.5.6](#nouveautés-de-la-056)
- [Nouveautés de la 0.5.5](#nouveautés-de-la-055)
- [Prérequis](#prérequis)
- [Installation](#installation)
- [Plugins](#plugins)
  - [Plugin Stream Deck](#plugin-stream-deck) (obsolète)
  - [Plugins du même auteur](#plugins-du-même-auteur)
- [Appli web](#appli-web)
  - [Onglets](#onglets)
  - [Vues](#vues)
  - [Overlays](#overlays)
  - [Options](#options)
  - [Jeu sur un autre PC](#jeu-sur-un-autre-pc)
  - [Schéma du jeu](#schéma-du-jeu)
  - [Données 5.0](#données-50)
  - [Onglet Debug](#onglet-debug)
  - [Journaux](#journaux)
- [Tablette et téléphone](#tablette-et-téléphone)
- [Brancher d'autres outils](#brancher-dautres-outils)
  - [API publique](#api-publique)
  - [Accès externes](#accès-externes)
  - [VoiceAttack](#voiceattack)
  - [Installer et gérer les plugins](#installer-et-gérer-les-plugins)
- [L'API du jeu en bref](#lapi-du-jeu-en-bref)
- [Limites connues](#limites-connues)
- [Développement](#développement)
- [Contribuer](#contribuer)
- [Utilisation de l'IA](#utilisation-de-lia)
- [Licence](#licence)

## 🎬 Démo

[![SC Telemetry Deck — vidéo de démo](https://img.youtube.com/vi/m7dSLhBj_5g/hqdefault.jpg)](https://youtu.be/m7dSLhBj_5g)

[Voir sur YouTube](https://youtu.be/m7dSLhBj_5g)

Shorts :

<table>
  <tr>
    <td width="33%" align="center" valign="top"><a href="https://youtube.com/shorts/qpHkDwWMgmc"><img src="docs/images/short-whats-new.jpg" width="240" alt="Les nouveautés de la 0.5.6"></a><br><b>Les nouveautés de la 0.5.6</b><br>30 secondes, en anglais</td>
    <td width="33%" align="center" valign="top"><a href="https://youtube.com/shorts/Bu_Qqabemyw"><img src="docs/images/short-overlays-fr.jpg" width="240" alt="Overlays : installation et utilisation"></a><br><b>Overlays : installation et utilisation</b><br>42 secondes</td>
    <td width="33%" align="center" valign="top"><a href="https://youtube.com/shorts/cMQPkLyJXPs"><img src="docs/images/short-devices-fr.jpg" width="240" alt="Connecter un téléphone ou une tablette"></a><br><b>Connecter téléphone et tablette</b><br>1 min 21 s</td>
  </tr>
</table>

## Fonctions en bref

| Fonction | Ce que tu peux faire |
|---|---|
| 📊 **État en direct** | Suivre ton vaisseau (boucliers, coque, carburant, vitesse, voyants, armes, saut quantique) et ton perso (santé, pouls, oxygène, faim, soif, températures, mission suivie). Voir [Onglets](#onglets). |
| 🎛️ **Commandes** | Train, phares, VTOL, alimentation, portes, ATC, pings chargés, 34 émotes… Les touches montrent l'état réel du vaisseau, et il faut maintenir l'appui pour s'éjecter ou couper l'alimentation. |
| 🪟 **Overlays** | Afficher les cartes de ton choix par-dessus le jeu, les placer avec **Home** et les cacher avec **Inser**. Voir [Overlays](#overlays). |
| 🎥 **Stream et OBS** | Montrer une vue, une section ou une carte dans OBS : copie son **Lien OBS** et colle-le dans une source **Navigateur**. Chaque overlay peut aussi être caché des captures. Voir [Overlays](#overlays). |
| 🧩 **Vues et cartes** | Composer jusqu'à 10 vues, modifier les onglets de l'appli, choisir le contenu, la taille et le style de chaque case, puis partager une vue avec un code. Voir [Vues](#vues). |
| 🎨 **Thèmes** | Choisir un des 6 thèmes et ta couleur d'accent, une palette par vue, une couleur par section ou par case. Voir [Options](#options). |
| 🚀 **Hologramme** | Voir ton vaisseau en 3D au centre des boucliers, avec son train, ses ailes et l'état de sa coque : 197 vaisseaux, faits avec l'aide de l'IA. |
| 📱 **Tablette et téléphone** | Transformer un appareil Android, un iPhone ou un iPad en panneau tactile : un QR code à scanner, rien à installer. Voir [Tablette et téléphone](#tablette-et-téléphone). |
| 🔒 **Sécurité** | Garder tes données chez toi : l'appli lit l'API locale du jeu, sur ton PC, et n'envoie tes données de jeu à aucun service en ligne. Vers la tablette et le téléphone, la connexion est **chiffrée (HTTPS)** par défaut. Chaque appareil a son propre accès, que tu peux retirer. Voir [Sécurité](#sécurité). |
| 🔁 **Vue automatique** | Ouvrir le bon onglet tout seul quand tu es à pied, en EVA, aux commandes, en minage ou en récupération. |
| 🎙️ **Plugin VoiceAttack** | Piloter à la voix avec le plugin **VoiceAttack 2**, fourni avec chaque version : ordres, réponses parlées et alertes, en français et en anglais. Voir [VoiceAttack](#voiceattack). |
| 🔌 **Autres plugins et API** | Ajouter des plugins comme [WingRock](https://github.com/Sokren/wingrock) (minage), ou brancher tes propres programmes avec l'API documentée, chacun avec ses droits. Voir [Plugins du même auteur](#plugins-du-même-auteur) et [API publique](#api-publique). |
| 🌍 **Français et anglais** | Changer de langue et de format des nombres dans les Options, sur chaque appareil. |

### En images

Les captures montrent l'appli en anglais. Celles des overlays viennent d'une vraie partie ; les autres montrent la vraie appli avec des données simulées.

<p align="center"><img src="docs/images/overlay-shields-health.jpg" width="100%" alt="Overlays de la santé et des boucliers par-dessus le jeu, devant une lune"></p>

<table>
  <tr>
    <td width="50%"><img src="docs/images/app-ship.png" width="100%" alt="Onglet Vaisseau"><br><b>Vaisseau</b> — boucliers, jauges, vol et armes</td>
    <td width="50%"><img src="docs/images/app-character.png" width="100%" alt="Onglet Personnage"><br><b>Personnage</b> — signes vitaux, environnement et mission</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/app-quick-commands.png" width="100%" alt="Onglet Quick Commands"><br><b>Quick Commands</b> — les touches de pilotage et de navigation</td>
    <td width="50%"><img src="docs/images/app-rpg-sheet.png" width="100%" alt="Onglet Fiche RPG"><br><b>Fiche RPG</b> — identité, mission et ressources</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/app-ship-holograms.png" width="100%" alt="Page des vaisseaux en 3D"><br><b>Tous les vaisseaux</b> — la page 3D, sans lancer le jeu</td>
    <td width="50%"><img src="docs/images/app-xeneon-view.png" width="100%" alt="Vue Xeneon Edge – pilote, sur un écran large"><br><b>Xeneon Edge – pilote</b> — une vue prête pour écran large</td>
  </tr>
</table>

Les mêmes cartes dans les six thèmes (**⚙ Options › Affichage**) :

<p align="center"><img src="docs/images/themes.png" width="100%" alt="Les six thèmes : Actuel, Cockpit vert, Ambre, Bleu nuit, Cyan (HUD) et Clair (jour)"></p>

## Nouveautés de la 0.5.6

- **Overlays par-dessus le jeu** : affiche les cartes de l'appli, tes vues ou un plugin par-dessus Star Citizen, sur un fond transparent. **Home** les place, **Inser** les cache. Chacun peut être retiré d'OBS. Il faut un programme facultatif : voir [Overlays](#overlays).
- **Onglets et vues à ton goût** : modifie les onglets de l'appli, copie-les dans une vue, choisis tes couleurs, et reviens au départ quand tu veux. Voir [Vues](#vues).
- **Onglet Vaisseau refait** dans le style de Personnage et Quick Commands, avec toutes les fonctions du vaisseau en touches.
- **Vue Xeneon Edge – pilote refaite** : un grand écran Vaisseau · Vol à gauche, les mêmes dimensions dans tous les habillages et des barres plus modernes. Une vue déjà créée garde ses cases : crée-en une nouvelle pour les avoir.
- **Pings chargés** : trois boutons dans Quick Commands, avec la durée de ton choix (⚙ Options › Vaisseau).
- **Vaisseaux à 1 ou 2 boucliers** : ils s'affichent maintenant toujours avec 4 côtés. Une option les montre comme le jeu les envoie.
- **Couplage, G-Safe, limiteur, proximité** : leurs cases montrent le bon état, et leurs boutons marchent de nouveau. ESP et Stabilité sont en affichage seul, car le jeu ignore leurs commandes.
- **Accès externes surveillés** : après 5 appels refusés en 10 minutes, l'appli met l'accès en pause et te le signale. Dans les journaux, les appels identiques tiennent sur une ligne, et ceux qui demandent ton attention sont surlignés.
- **Jauges au max baissé** : quand le jeu baisse le max d'une jauge, par exemple la santé après une blessure grave, la partie hors d'atteinte est hachurée en rouge.
- **API en anglais** : les textes de l'API de l'appli sont en anglais par défaut, avec les mots du jeu (COUPLED, DEPLOYED…). Ajoute `?lang=fr` pour le français. L'appli reste dans la langue que tu as choisie.
- **Hologramme** : neuf vaisseaux redessinés ressemblent plus aux vrais, et une page montre tous les vaisseaux en 3D, sans le jeu (**☰** › **Docs**, en haut de l'appli).
- **Nouveautés dans l'appli** : elles s'affichent au premier démarrage d'une nouvelle version, et se relisent dans ⚙ Options › Aide › Nouveautés.
- L'appli s'ouvre toujours sur l'onglet **Personnage**.

## Nouveautés de la 0.5.5

- **Hologramme de ton vaisseau** : le vaisseau que tu pilotes s'affiche en 3D au centre des boucliers, avec sa flamme, son train, ses ailes et l'état de sa coque ; un appui l'ouvre en grand. Les vaisseaux ont été faits avec l'aide de l'IA, d'après des images des vaisseaux : il peut y avoir des erreurs. **⚙ Options › Vaisseau** remet l'icône de l'appli.
- **Statut du perso** : une pastille dans l'onglet Personnage dit où en est ton perso (à pied, pilote, mitrailleur, EVA, à terre…), avec un avertissement à côté quand l'air est irrespirable.
- **Réglages des plugins** : un seul onglet réunit les pages qui servent seulement à régler un plugin. L'onglet d'un plugin ne reste plus sur « Ce contenu est bloqué » après un redémarrage de l'appli.

Le détail de ces versions et toutes les précédentes sont dans le [journal des modifications](CHANGELOG.fr.md).

## Prérequis

| | Version minimale |
|---|---|
| Star Citizen | **5.0 (LIVE)** : affichage et actions |
| Logiciel Stream Deck | 7.1 (seulement pour le plugin Stream Deck obsolète) |
| Windows | 10 ou 11 (l'appli web marche aussi sous Linux avec Wine) |
| Node.js | 24 (développement seulement) |

## Installation

### 1. Activer la télémétrie dans Star Citizen

Le serveur de télémétrie local est **désactivé par défaut**. Active-le dans les options du jeu ou dans `user.cfg`. L'appli web rappelle ces étapes avec le bouton **❓ Activer la télémétrie**, affiché tant que le jeu n'envoie rien.

#### Star Citizen 5.0 (LIVE) : options du jeu

Ces étapes suivent le guide officiel de CIG, [Telemetry API › Enable the Service](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/#enable-the-service) (en anglais).

1. Dans le jeu, ouvre **Options** et choisis l'onglet **Comms, FOIP, VR & Head Tracking**.
1. Mets **Game Telemetry** sur **Yes**. Le service démarre aussitôt et écoute sur `127.0.0.1:2942`.
1. Pour déclencher des actions depuis les touches et l'appli web, mets **Game Telemetry Actions** sur **Yes** (coupé par défaut).
1. Facultatif : mets **Game Telemetry Debug Info** sur **Yes** pour ajouter les images par seconde, les temps des threads et du GPU, le ping et le shard (mis à jour une fois par seconde). Les affichages FPS et ping en ont besoin.
1. Laisse **Local Services Access** sur **Local Only**, sauf si le jeu tourne sur un autre PC (voir [Jeu sur un autre PC](#jeu-sur-un-autre-pc)).
1. Clique sur **Game Telemetry Passphrase** pour la copier, puis colle-la dans l'appli web (**⚙ Options › Jeu › Passphrase du jeu**) ou dans le plugin Stream Deck (**Connexion au jeu**, en bas des réglages d'une touche). **Regenerate** crée une nouvelle passphrase et le jeu ferme les connexions ouvertes : colle la nouvelle.
1. Fais apparaître ton perso. Les valeurs du perso, du vaisseau et des armes arrivent dès qu'il existe. D'ici là, les touches et la page web affichent « — ».

| Réglage | Effet |
|---|---|
| **Local Services Access** | **Local Only** n'accepte que les connexions de ce PC. |
| **Game Telemetry** | Active le service. |
| **Game Telemetry Actions** | Permet aux applis de déclencher des actions du jeu. Coupé par défaut. |
| **Game Telemetry Debug Info** | Ajoute les statistiques de debug à chaque trame. Coupé par défaut. |
| **Game Telemetry Passphrase** | La passphrase que les applis doivent envoyer. |
| **New Game Telemetry Passphrase** | **Regenerate** crée une nouvelle passphrase et ferme les connexions ouvertes. |

##### Ou avec `user.cfg`

1. Ferme le jeu, puis ouvre le dossier du canal sur lequel tu joues, par exemple :

   ```text
   C:\Program Files\Roberts Space Industries\StarCitizen\LIVE\
   ```

   Ton dossier d'installation peut être différent.
1. Ouvre le fichier `user.cfg` de ce dossier. S'il n'existe pas, crée-le avec le Bloc-notes : **Fichier > Enregistrer sous**, nom `user.cfg`, type **Tous les fichiers** (pas `user.cfg.txt`).
1. Ajoute ces lignes et enregistre. Chaque ligne correspond à une option ci-dessus : **Game Telemetry**, **Game Telemetry Actions** et **Game Telemetry Debug Info**.

   ```ini
   server.game.telemetry.enabled = 1
   server.game.telemetry.trigger.actions.enabled = 1
   server.game.telemetry.debug.displayinfo = 1
   ```

   Pour choisir toi-même la passphrase, ajoute `server.game.telemetry.passphrase = <PASSPHRASE>`, où `<PASSPHRASE>` compte jusqu'à 128 caractères ASCII imprimables. N'y mets aucune espace, ni de tiret au début ou à la fin : l'appli refuse une passphrase qui contient une espace, ou qui commence ou finit par `-`. Sans cette ligne, le jeu en crée une et l'enregistre dans ton profil. Les mêmes lignes marchent dans la console du jeu, sans le `=`, par exemple `server.game.telemetry.enabled 1`.
1. Lance le jeu, puis copie la passphrase comme à l'étape 6 ci-dessus.

##### Dépannage

- Vérifie que **Game Telemetry** est sur **Yes** dans les options du jeu.
- Si le jeu refuse la passphrase, copie-la de nouveau dans le jeu : une nouvelle passphrase remplace l'ancienne.
- Vérifie qu'aucun pare-feu ne bloque `localhost`, port `2942`.
- Dans `Game.log` (dans le dossier du canal), tu dois trouver ces lignes :

  ```text
  <Register Service> Service 'sc.game.telemetry.v1.GameTelemetryService' registered
  <GameTelemetry> Local services server is running on 127.0.0.1:2942
  ```

  Si elles manquent, ton build n'ouvre pas l'API (builds 5.0.202.35026 à 5.0.205.24958).
- Pour tester la connexion sans cette appli, utilise le **Telemetry Viewer** de CIG, dans le [SDK Star Citizen](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/).

Le service demande la passphrase mais ne chiffre pas la connexion. Avec **Local Only**, seul ce PC peut se connecter. Ne passe sur **External** que sur un réseau de confiance.

##### Pour aller plus loin

Références officielles de CIG (en anglais) :

- [RSI Developers](https://developers.robertsspaceindustries.com/) : l'[API de télémétrie](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/), la [référence de l'API](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/) et les [téléchargements du SDK](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/).
- [StarDeck](https://developers.robertsspaceindustries.com/resources/streamdeck/) : le plugin Stream Deck officiel de CIG, gratuit et open source ([téléchargement sur l'Elgato Marketplace](https://marketplace.elgato.com/), [code source](https://github.com/cig-oss/sc-stardeck-plugin)), implémentation de référence de l'API.

#### Linux (Wine / LUG)

Merci à [u173487](https://github.com/u173487) pour les premières étapes sous Linux ([issue n°1](../../issues/1)). Les options du jeu ou les lignes de `user.cfg` ci-dessus devraient suffire, puisque le fichier est dans le dossier du jeu, à l'intérieur du préfixe Wine. Une personne de la communauté l'a testé sous Linux et ça a marché chez elle. Le plugin Stream Deck est réservé à Windows. Sous Linux, utilise l'appli web : lance `sc-telemetry-web-<version>.exe` avec Wine, dans le même préfixe.

### 2. Télécharger l'appli web

Prends les fichiers de la dernière [release](../../releases/latest) :

| Fichier | Pour qui | Installation |
|---|---|---|
| `sc-telemetry-web-<version>.exe` | Navigateur, tablette, téléphone, autres outils | Un seul fichier, rien à installer : double-clique dessus et la page s'ouvre. La première fois, Windows SmartScreen peut avertir (fichier non signé) : **Informations complémentaires > Exécuter quand même**. |
| `sc-telemetry-web-<version>-portable.zip` | PC où **Smart App Control** bloque l'exe (fenêtre « application potentiellement dangereuse » avec seulement **OK**) | Clic droit sur le zip > **Propriétés** > coche **Débloquer**, puis **Extraire tout** et double-clique sur `SC Telemetry Web.cmd`. Même appli, lancée avec le `node.exe` officiel signé, avec le programme d'[overlay](#overlays). Smart App Control peut bloquer ce programme, qui n'est pas signé : le reste marche quand même. Détails dans le `README.txt` du zip. |
| `sc-telemetry-voiceattack-<version>.zip` | Tu utilises VoiceAttack 2 | Voir [VoiceAttack](#voiceattack). |
| `sc-telemetry-overlay-<version>.zip` | Tu utilises l'exe et tu veux des cartes de l'appli par-dessus le jeu | Facultatif, déjà dans la version portable. Voir [Overlays](#overlays). |

**Tu as un Stream Deck ?** Utilise [StarDeck](https://developers.robertsspaceindustries.com/resources/streamdeck/), le plugin officiel de CIG, depuis l'[Elgato Marketplace](https://marketplace.elgato.com/). Le plugin Stream Deck de SC Telemetry Deck n'est plus joint aux versions ; sa dernière version, la [0.5.0](../../releases/tag/v0.5.0), continue de marcher avec l'appli web.

Pour vérifier un fichier téléchargé, compare son empreinte SHA-256 à celle des notes de la release ou du fichier `SHA256SUMS.txt` joint :

```powershell
Get-FileHash .\sc-telemetry-web-*.exe -Algorithm SHA256
```

Si les deux empreintes diffèrent, ne lance pas le fichier et télécharge-le à nouveau depuis la page de la release.

Après un patch du jeu, tu peux poser un `sc_extrait.desc` et un `actions.json` à jour à côté de l'exe.

## Plugins

### Plugin Stream Deck

> [!WARNING]
> **Obsolète.** Ce plugin Stream Deck n'est plus maintenu. CIG a publié son plugin Stream Deck officiel, [StarDeck](https://developers.robertsspaceindustries.com/resources/streamdeck/) : gratuit et open source, sur l'[Elgato Marketplace](https://marketplace.elgato.com/) ([code source](https://github.com/cig-oss/sc-stardeck-plugin)). Utilise StarDeck pour ton Stream Deck.
>
> Le plugin décrit ci-dessous n'est plus joint aux versions. Sa dernière version, la [0.5.0](../../releases/tag/v0.5.0), reste disponible mais ne reçoit plus de correctifs. L'appli web n'est pas concernée.

| Action | Rôle |
|---|---|
| **Actor Action** | Déclenche une action du personnage (mobiGlas, torche, carte stellaire, visière) ou une émote (34). La liste vient du jeu s'il tourne, sinon de l'instantané `schema/actions.json`. ✔ si le jeu accepte, ⚠ sinon (raison dans le journal du plugin). |
| **Morse Code** | Fait clignoter la **torche** ou les **phares du vaisseau** en morse : texte, durée d'un point (100 à 2000 ms) et répétitions réglables. Pendant l'envoi, la touche affiche la lettre en cours et son code. Un appui arrête l'envoi et éteint la lumière. La torche doit être éteinte au départ, car le jeu n'expose pas son état. Phares : assis dans un vaisseau, allumés et éteints, éteints à la fin. A–Z, 0–9 et espaces ; accents retirés, autres caractères ignorés. **C'est une macro pour le jeu de rôle** : un appui envoie une suite d'allumages et d'extinctions. Elle ne donne aucun avantage en jeu : elle ne fait qu'allumer et éteindre une lumière, comme tu pourrais le faire avec ta propre touche. Si CIG le demande, le projet la retire. |
| **Actor Display** | Affiche une constante du personnage : santé, oxygène, faim, soif, températures, rythme cardiaque, gravité, pression, rayonnement, intoxication, air respirable, solde. Depuis la 5.0 : mode, lieu, CrimeStat, zone d'armistice, mission suivie, FPS et ping. |
| **Ship Display** | Affiche une donnée du vaisseau : contre-mesures, armes prêtes, groupe d'armes, cardans, modèle, boucliers, coque, vitesse, vitesse verticale, altitude radar, G subis, réserve de boost, hydrogène. Depuis la 5.0 : saut quantique, distance restante et calibrage. |
| **Ship Action** | Commandes du vaisseau et du siège (prêt au vol, ATC, ping, héler, quantum, modes…). Les fonctions avec état (train, phares, VTOL, découplage, G-safe, vision nocturne, alimentation, portes, verrous…) **affichent leur état réel** sur la touche. |

Sur **Actor Display** et **Ship Display** :

- Une touche affiche la valeur et une jauge colorée (vert ≥ 50 %, orange 25 à 50 %, rouge < 25 %).
- Une molette de Stream Deck + affiche la valeur sur l'écran tactile ; **tourne la molette pour changer de donnée**.
- « — » veut dire : jeu fermé, perso pas encore apparu, pas assis, ou donnée que ce vaisseau n'envoie pas.
- Le jeu n'envoie pas le stock maximal des contre-mesures et de l'hydrogène : 100 % = le plus grand stock vu pour ce modèle de vaisseau pendant qu'un afficheur est visible.
- Les G subis n'ont pas de limite connue, donc pas de couleur.
- Affichage seulement : le jeu ne permet ni de lancer des contre-mesures, ni de changer de groupe d'armes, ni de verrouiller les cardans depuis une touche.
- Les FPS et le ping demandent **Game Telemetry Debug Info** dans les options du jeu (`server.game.telemetry.debug.displayinfo`).

Sur **Ship Action** :

- **Mode** : bascule selon l'état lu, allumer seulement, ou éteindre seulement. « Allumer » sur une fonction déjà allumée n'envoie rien.
- **Image** : A texte, B voyant, C fond coloré, ou icône fixe sans état.
- **Alerte rouge** : contour rouge et ⚠ quand les portes ou les verrous sont ouverts.
- Mode, image et alerte sont ignorés pour les commandes simples.
- Les actions sensibles (autodestruction, sortie d'urgence, portes, coupure de l'alimentation…) partent en un appui. L'**éjection** demande de rester appuyé 1,5 s : un anneau rouge se remplit, relâcher avant annule.
- La croisière est en lecture seule : utilise Alt+C en jeu.
- Les touches *Ship Toggle* d'avant la 0.3.14 continuent de marcher.

Les libellés suivent la langue du logiciel Stream Deck (français, sinon anglais). Sur les touches qui dessinent leur image, le **titre** saisi dans le Stream Deck remplace le nom affiché ; un titre vide garde le nom par défaut.

**Connexion au jeu** (en bas des réglages de chaque touche, commune à toutes les touches) : la passphrase du jeu pour LIVE, pour PTU et, avec la case **Autre canal**, pour un autre canal ; puis le canal à utiliser. **Automatique** essaie celle qui a marché la dernière fois, puis les autres. Copie-la depuis le jeu : **Options › Game Telemetry Passphrase**. Vide = rien n'est envoyé. La ligne d'état : vert connecté, orange jeu injoignable, rouge passphrase refusée. Dès que le jeu a accepté une connexion, chaque touche ne garde que la ligne d'état et **Modifier** ; un refus déplie de nouveau tout le bloc.

Touche **Connexion au jeu** : montre l'état (canal en vert, **—** jeu injoignable, **✕** passphrase refusée, **…** en attente du jeu). Appui : se reconnecter tout de suite. Ses réglages montrent toujours le bloc complet.

Journal du plugin : `com.sokren.sc-telemetry.sdPlugin\logs\`.

### Plugins du même auteur

Ces outils viennent de l'auteur de SC Telemetry Deck. Ils marchent **avec l'appli web seulement**, pas avec le plugin Stream Deck seul.

| Plugin | Ce qu'il fait | État |
|---|---|---|
| **VoiceAttack 2** | Piloter le vaisseau à la voix : ordres, réponses parlées, valeurs à la demande et alertes de seuil. Fourni avec la version (`sc-telemetry-voiceattack-<version>.zip`). | Disponible, voir [VoiceAttack](#voiceattack) |
| [**WingRock**](https://github.com/Sokren/wingrock) | Compagnon de minage : te dit si une roche se casse avec ton vaisseau seul, avec un gadget ou à plusieurs. Données de api.star-citizen.wiki. | Disponible |
| **WingPulse** | Partager tes propres constantes (santé, état) avec ton groupe via un relais hébergé par ton org. | Développement en pause, voir [les conditions de CIG](#wingpulse-et-wingcrew-en-pause) |
| **WingCrew** | Bot Twitch : les viewers dépensent des points de chaîne pour déclencher les actions du jeu que le streamer a cochées. Les actions dangereuses restent coupées sauf si le streamer les active. | Développement en pause, voir [les conditions de CIG](#wingpulse-et-wingcrew-en-pause) |
| **WingRoom** | Ta pièce suit le jeu : tes lampes réagissent aux impacts, aux boucliers qui tombent, à la santé basse et à d'autres moments, avec Home Assistant ou un pont Philips Hue. Chaque effet se désactive, et un mode doux adoucit les variations de lumière. | En développement, bientôt |
| **WingDroid** | Un petit droïde à l'écran réagit à ton vol avec des gestes, des bips et une voix. Il peut aussi s'afficher sur ton stream. [Voir le Short (en anglais)](https://youtube.com/shorts/-89o1dSi50A) | En développement, bientôt |

#### WingPulse et WingCrew en pause

Leur développement est en pause à cause des conditions de CIG pour les outils connectés au jeu, les *Star Citizen Developer Terms*.

**WingPulse** partage tes constantes avec d'autres joueurs. [Section 5, Player data and security](https://github.com/cig-oss/starcitizen-sdk/blob/6142464dc436238ea2b69ba714de5605272742ea/LICENSE#L49) :

> Keep telemetry on the player’s device and connected local peripherals unless the documentation expressly permits a specific transfer and the player enables it. Do not sell player data, pool telemetry across players […]

En bref : la télémétrie reste sur l'appareil du joueur et ses périphériques locaux, sauf si la documentation autorise un transfert précis, et elle n'est pas mise en commun entre joueurs.

**WingCrew** laisse des viewers déclencher des actions du jeu. [Section 4, Approved interfaces and player control](https://github.com/cig-oss/starcitizen-sdk/blob/6142464dc436238ea2b69ba714de5605272742ea/LICENSE#L39) :

> Send only documented commands that the player deliberately initiates, including through a physical button or accessible input.

En bref : c'est le joueur qui déclenche lui-même chaque action.

## Appli web

Une petite appli locale sert la page à ton navigateur. Lance `sc-telemetry-web-<version>.exe` : la page `http://127.0.0.1:8743/` s'ouvre avec ton jeton d'accès.

### Onglets

- **Personnage** : nom, rôle ou vaisseau, lieu et pastille de statut (à pied, pilote, mitrailleur, EVA, à terre…), constantes (santé, pouls, température du corps, oxygène, nourriture, eau), environnement (air respirable, température extérieure, pression, gravité, radiations, intoxication), mission suivie, une ligne **Actions** (carte stellaire, mobiGlas, torche, casque, visière, inventaire, SOS morse) et le menu **Émotes** avec ses 34 émotes. L'étoile à côté d'une émote l'épingle dans **Émotes favorites** (12 au plus, gardées sur cet appareil).
- **Quick Commands** : des touches façon Stream Deck pour le pilotage (train, phares, VTOL, découplage, G-safe, vision nocturne, limiteur, et la stabilité en affichage seul), la navigation (ATC, appontage, ping, trois pings chargés à la durée réglable, quantique), les actions perso, l'alimentation (prêt au vol, coupure maintenue 1,5 s, boucliers, armes) et tes émotes favorites.
- **Fiche RPG** : identité, solde, lieu, juridiction, zone d'armistice, CrimeStat, effets, mission suivie, ressources et physiologie.
- **Vaisseau** : un résumé du perso en haut (santé, oxygène, nutrition, hydratation, et une alerte si l'air est irrespirable), puis les boucliers et la boussole autour de l'hologramme du vaisseau, des cadrans pour la coque, le boost, l'hydrogène et le carburant quantique, les voyants, les valeurs de vol, d'armement et de saut quantique, et des touches rangées par usage : **Commandes** (avec **Prêt au vol**), **Aides au pilotage**, et **Énergie, armes et navigation**. Les 25 fonctions du vaisseau y sont, cliquables sauf la croisière, l'ESP et la stabilité (affichage seul). Couper l'alimentation et s'éjecter demandent de maintenir 1,5 s.
- **🧭 Instrument de bord** : une vue toute faite pour une tablette posée à côté du clavier. Les voyants viennent en premier, puis la section Vaisseau (hologramme dans l'anneau de bouclier, vitesse, altitude radar, jauges à crans pour la coque, l'hydrogène, le carburant quantique et le boost, interrupteur NAV), **Navigation** (système, ce dont tu es près, le lieu, juridiction, zone d'armistice, puis le saut quantique et un bouton **Ouvrir carte stellaire** : l'API ne peut pas choisir de destination), les tuiles de fonctions, l'encart **Commandes** (ATC, prêt au vol, éjection en maintenant…), le perso, la mission suivie et les performances. Elle ne compte pas dans tes 10 vues.
- **Tes vues** : voir [Vues](#vues).
- **Onglets des plugins** : un plugin peut afficher sa page dans son propre onglet. Les pages qui servent seulement à régler un plugin partagent l'onglet **Réglages des plugins**. Voir [Installer et gérer les plugins](#installer-et-gérer-les-plugins).
- **🐞 Debug** : désactivé par défaut, voir [Onglet Debug](#onglet-debug).

Un clic sur le titre d'une carte la replie ou la rouvre. Le bouton à droite des onglets le fait pour toutes les cartes : **Tout ouvrir** ou **Tout replier**. Le bouton à côté du cadenas affiche seulement l'onglet ouvert, en plein écran. **☰** › **Plein écran : tout** affiche toute l'appli (les deux sont cachés quand le navigateur ne le permet pas, par exemple sur iPhone).

### Vues

Une vue est ta propre disposition de cases. Tu peux en avoir 10, par exemple une par écran (PC, tablette, téléphone).

- **Créer** : **＋ Nouvelle vue**. Pour chaque onglet de l'appli (*Personnage*, *Quick Commands*, *Fiche RPG*, *Vaisseau*, *Instrument de bord*), prends une **copie** complète ou une vue **vide** avec la même apparence. Ou pars d'une vue vierge, ou de *Xeneon Edge – pilote*, un poste de pilotage pour écran tactile large 2560×720 : il remplit l'écran sans défiler, surtout avec le bouton **Plein écran : cet onglet seulement**. Une copie porte « (copie) » dans son nom ; renomme-la quand tu veux.
- **Modifier** : ouvre le cadenas, puis ajoute des cases avec le menu **Ajouter** (constantes, instruments, voyants, fonctions du vaisseau, actions, émotes, morse) et déplace-les par glisser-déposer, à la souris ou au doigt. Range-les dans des sections nommées : pleine largeur, deux tiers, moitié ou tiers, hautes ou non. Ferme le cadenas pour utiliser la vue.
- **Modifier un onglet de l'appli** : ouvre le cadenas sur *Personnage*, *Quick Commands*, *Fiche RPG*, *Vaisseau* ou *Instrument de bord*. Chaque élément se déplace, se renomme, change de taille ou de couleur, ou se retire, santé et oxygène compris. Un point orange marque un onglet que tu as modifié. **↺ Réinitialiser** le remet comme au départ, et **⧉ Dupliquer** le copie dans une nouvelle vue. Un onglet modifié ne compte pas dans les 10 vues. Les overlays d'un onglet suivent tes changements.
- **Personnaliser** : choisis l'**habillage** de la vue (*Standard*, *HUD vaisseau*, *Cockpit*, *Instrument de bord*, *HUD personnage*). Le bouton **⚙** d'une case change son nom affiché et son style : carte, anneau, arc, barre, segments, chiffre en gros, ligne, règle ou arc de cap, interrupteur, touche Stream Deck, et les dessins des onglets *Personnage* et *Quick Commands* (cadran, barre à crans, tracé du pouls, touche HUD…). Les boucliers ont leurs propres styles **anneau** et **segments** (un arc par face, la recharge est animée), et chaque face peut être une case à part. Les actions sensibles peuvent demander de **glisser** ou de **maintenir 1,5 s**. La largeur d'une case va de 1 à 16 emplacements (boutons **−** / **+**).
- **Couleurs** : **🎨 Couleurs** applique une palette toute faite à la vue, ou tes propres couleurs d'accent, de fond, de cartes et de texte. **🎨** d'une section et **⚙** d'une case changent leur couleur à elles seules. Le vert, l'orange et le rouge d'alerte ne changent pas.
- **Morse** (une macro pour le jeu de rôle, voir **Morse Code** dans [Plugin Stream Deck](#plugin-stream-deck)) : une case envoie un message enregistré (texte, torche ou phares, vitesse, répétitions, réglés avec ✏️), ou un message tapé sur le moment.
- **📡 Signal fantôme** (⚙ Options › Système › Avancé, cet appareil) : l'onglet **📡 Fantôme** du menu **Ajouter** met n'importe quel champ du jeu dans une case, lu tel quel. Le jeu ne donne ni nom ni unité : c'est toi qui les choisis, avec un affichage texte ou jauge. Les nouveaux champs du dernier [scan du schéma](#schéma-du-jeu) viennent en premier. Une case brute a un bord en pointillés et une étiquette « brut ».
- **Partager** : **⇪ Exporter** et **📥 Importer** une vue ou toutes tes vues, en fichier `.json` ou en code `SCTD1:…` à copier-coller (Discord, Reddit…). L'aperçu d'import liste les cases que ta version ne sait pas lire ; les vues importées s'ajoutent aux tiennes. Des vues prêtes à importer sont dans [`docs/vues/`](docs/vues/).
- **🔁 Auto** (⚙ Options, par appareil) : ouvre tout seul l'onglet choisi quand ton perso est à pied, en EVA, aux commandes (assis dans un vaisseau), en minage ou en récupération, après 2 s dans la même situation et jamais pendant que tu modifies une vue. Tous les onglets de la barre sont au choix, pages des plugins comprises. Minage et récupération suivent Pilote tant que tu ne leur choisis pas d'onglet.

**Choisir ses cartes**

<table>
  <tr>
    <td width="50%"><img src="docs/images/add-card.png" width="100%" alt="Menu Ajouter, avec la liste des cases du personnage"><br><b>1. Ajouter</b> — choisis une case : personnage, vaisseau, jeu, actions, émotes ou morse</td>
    <td width="50%"><img src="docs/images/card-style.png" width="100%" alt="Réglages d'une case : nom, couleur et style"><br><b>2. Régler</b> — change son nom, sa couleur et son style avec <b>⚙</b></td>
  </tr>
</table>

Pour aller plus vite, **＋ Nouvelle vue** part d'un onglet ou d'un modèle déjà fait :

<p align="center"><img src="docs/images/new-view.png" width="75%" alt="Fenêtre Nouvelle vue : copier un onglet ou partir d'un modèle"></p>

Les vues sont enregistrées dans `view.json`, à côté de `settings.json`, et survivent au redémarrage de l'appli. Un lien finissant par `?view=<id>` ouvre directement une vue.

### Overlays

Affiche des éléments de l'appli par-dessus le jeu, sur un fond transparent : une carte des onglets Personnage, Fiche RPG, Vaisseau ou Instrument de bord, une [vue](#vues) que tu as composée, une seule de ses sections, ou un [plugin](#installer-et-gérer-les-plugins) qui le propose.

[Voir le Short : installation et utilisation](https://youtube.com/shorts/Bu_Qqabemyw) (42 secondes)

1. Avec la version portable, le programme d'overlay est déjà là : passe cette étape. Avec l'exe, télécharge `sc-telemetry-overlay-<version>.zip` depuis la [release](../../releases/latest) et extrais son dossier `overlay` à côté de l'appli.
1. Dans le jeu, ouvre **Options › Graphics** et mets **Window Mode** sur **Borderless Window**. Un jeu en plein écran cache les overlays.
1. Ouvre **⚙ Options › Connexions › 🪟 Choisir les overlays** et active ce que tu veux voir. Les choix sont rangés par onglet, et chaque overlay suit le sien : même contenu, même habillage, mêmes couleurs, tes modifications comprises. Le programme d'overlay se lance tout seul. Le bouton **📖 Guide** de cette fenêtre reprend ces étapes.
1. **Réglages**, sur chaque overlay, ouvre son fond, son contenu et OBS. **Contenu** choisit ce qu'il affiche : seulement la santé dans **Signes vitaux**, par exemple.
1. Glisse chaque overlay où tu veux, change sa taille, puis appuie sur **OK**. Un bord resserre ou écarte les espaces vides, et le texte garde sa taille. Un coin agrandit ou réduit tout. Le bouton à côté d'**OK** ouvre et ferme les options de l'overlay : taille d'origine (**↺**), fond (**◐**), OBS, et **✕** pour ne plus l'afficher.

Le choix des cartes et de leur contenu, puis leur placement en jeu avec **Home** :

<p align="center"><img src="docs/images/choose-overlays.png" width="75%" alt="Fenêtre Overlays : choix des cartes et de leur contenu"></p>

<p align="center"><img src="docs/images/overlay-placement.jpg" width="100%" alt="Placement des overlays en jeu, avec un cadre autour de chacun"></p>

| Raccourci | Effet |
|---|---|
| Home | Placer les overlays (le jeu libère la souris pendant ce temps), ou terminer le placement |
| Inser | Cacher ou remontrer tous les overlays |

Le programme d'overlay regarde seulement l'état de ces touches (Home, Inser, et Maj, Ctrl et Alt, qui doivent être relâchées), pour qu'elles marchent aussi quand le jeu tient la souris. Si le jeu est lancé en administrateur, Windows peut les bloquer.

> [!WARNING]
> **On ne peut pas cliquer sur les boutons d'un overlay.** En jeu, la souris le traverse. Les boutons montrent leur état (phares allumés, train sorti…), mais pour appuyer dessus, utilise l'appli dans un navigateur, sur une tablette ou sur un téléphone.

Les overlays apparaissent dès que le jeu envoie des données, donc dès son menu principal, avec des tirets tant que ton perso n'est pas dans le monde. Ensuite, une carte de vaisseau, de saut ou de mission s'affiche seulement quand il y en a un.

En combat, boucliers tombés :

<p align="center"><img src="docs/images/overlay-combat.jpg" width="100%" alt="Overlays pendant un combat, boucliers tombés"></p>

Le programme d'overlay affiche seulement des pages de l'appli et des plugins que tu as acceptés, dans ses propres fenêtres. Il ne touche pas au jeu : aucun fichier modifié, aucune lecture de sa mémoire. Il s'arrête quand tu fermes l'appli.

**Visible dans OBS**, dans les **Réglages** de chaque overlay, choisit qui le voit (aussi avec le bouton **OBS** pendant le placement) :

- **Activé** : OBS le montre avec une **Capture d'écran**, comme Discord et les captures Windows. La **Capture de jeu** ne filme que le jeu, donc elle ne montre jamais les overlays.
- **Désactivé** : il reste sur ton écran seulement (Windows 10 version 2004 ou plus récent).

**Liens OBS** : **Lien OBS**, dans les mêmes **Réglages**, copie l'adresse d'un overlay. Colle-la dans une source **Navigateur**, avec la largeur indiquée au survol du bouton. Ça marche sans le programme d'overlay, et aussi pour un overlay caché des captures. Le lien ne marche que sur ce PC et ne fait que lire l'état du jeu. Ne le montre pas en stream. OBS peut garder environ cinq de ces liens en direct à la fois : pour afficher plus de cartes, mets-les dans une seule vue et utilise son lien.

### Options

**⚙ Options** a six onglets :

- **Affichage** (cet appareil) : thème de couleurs (Actuel, Cockpit vert, Ambre, Bleu nuit, Cyan (HUD), Clair (jour)) et couleur d'accent, langue, format des nombres (`1 234,5` ou `1,234.5`), vue automatique, cartes repliables.
- **Vaisseau** (cet appareil) : 4 côtés pour les vaisseaux à 1 ou 2 boucliers, hologramme ou icône de l'appli au centre des boucliers, place du cap dans l'Instrument de bord et l'onglet Vaisseau, place des voyants dans l'Instrument de bord, résumé du perso en haut de l'onglet Vaisseau, contour rouge en état dangereux, durée de charge des pings en secondes.
- **Jeu** : la passphrase du jeu (PC seulement), l'[adresse du jeu](#jeu-sur-un-autre-pc) (PC seulement) et le [schéma du jeu](#schéma-du-jeu) (scan sur le PC seulement, lecture seule ailleurs). Un **!** rouge sur **⚙ Options** et sur cet onglet veut dire que le jeu refuse la passphrase.
- **Connexions** : Tablette / téléphone, Accès externes, Plugins et [Overlays](#overlays) (PC seulement).
- **Système** : mises à jour, Journaux (PC seulement), Avancé (mode debug et 📡 Signal fantôme, cet appareil).
- **Aide** : premiers pas, Nouveautés, À propos. La fenêtre Nouveautés s'ouvre aussi toute seule sur le PC, au premier démarrage d'une nouvelle version.

**Chercher une option…**, en haut de la fenêtre, cherche dans tous les onglets : tape « bouclier » ou « ping », par exemple. Les Options s'ouvrent sur le dernier onglet utilisé, ou sur **Jeu** quand le jeu refuse la passphrase.

**☰**, à côté de **⚙ Options**, contient le plein écran de toute l'appli, **Docs** (tous les vaisseaux en 3D, les pages de l'API et les guides) et la version de l'appli. Dans la barre du haut, 🧩 compte les plugins en marche et 🔑 les nouveaux appels des accès externes : leur texte s'affiche quand quelque chose demande ton attention. Sur téléphone, ils sont dans **☰** tant que tout va bien.

**Mises à jour** : l'appli vérifie sur GitHub au démarrage, puis chaque jour, s'il existe une version principale plus récente (préversions ignorées). Elle n'envoie aucune donnée et ne télécharge rien : un badge **⬆ x.y.z disponible** mène à la page de la version. Tu peux désactiver la vérification.

### Jeu sur un autre PC

Par défaut, l'appli trouve le jeu sur ce PC, port `2942`. **⚙ Options › Jeu › Adresse du jeu** (PC seulement) le change :

- **Un autre port** : si le jeu, ou toi, déplacez son API locale sur un autre port.
- **Un autre PC de ton réseau** : le jeu doit l'autoriser (option du jeu **Local Services Access : External**). Seuls ce PC ou une adresse du réseau privé marchent (`192.168…`, `10…`, `172.16` à `31…`), jamais une adresse Internet ni un nom d'ordinateur.

**Appliquer** se connecte tout de suite, et l'adresse est gardée dans `settings.json`. Avec le jeu sur un autre PC, choisis la version que tu as lancée (LIVE, PTU…) sous l'adresse ou dans **Passphrase du jeu › Canal** : **Automatique** n'y est pas proposé, et l'appli n'envoie que la passphrase de ce canal. Tant que tu n'as pas choisi, elle n'en envoie aucune. **Par défaut** revient à `127.0.0.1:2942`.

> ⚠️ La connexion au jeu n'est pas chiffrée. Avec le jeu sur un autre PC, la passphrase du canal choisi et les données du jeu passent en clair sur ton réseau, et un avertissement rouge te le rappelle. Si tu peux, laisse le jeu sur **Local Only** et lance l'appli sur le PC du jeu : elle rejoint tes tablettes et téléphones en HTTPS.

Le plugin Stream Deck parle toujours au jeu de son propre PC (`127.0.0.1:2942`).

### Schéma du jeu

L'appli lit les données du jeu avec un schéma intégré à chaque version. Après un patch, le jeu peut envoyer des champs que ce schéma ne connaît pas encore. **⚙ Options › Jeu › Scanner le jeu…** (PC seulement) lit le schéma contenu dans `StarCitizen.exe` :

1. Choisis le dossier LIVE ou PTU (trouvé tout seul la plupart du temps).
1. Le scan lit l'exe (quelques secondes) et le compare au schéma utilisé.
1. Si le jeu a de nouveaux champs, **Utiliser ce schéma** le garde pour le prochain lancement : ferme et rouvre l'appli.

Les nouveaux champs se voient alors dans l'onglet Debug et dans les cases [📡 Signal fantôme](#vues). Un scan qui retirerait un champ utilisé par l'appli est refusé. **Revenir au schéma précédent** et **Revenir au schéma intégré** l'annulent, eux aussi après un redémarrage. Chaque résultat a un rapport GitHub prérempli (en anglais, noms de champs seulement) et un lien pour chercher s'il existe déjà.

### Données 5.0

L'appli affiche ces données quand le jeu les envoie. Elles sont arrivées avec le build 13273298 et sont de nouveau vérifiées en jeu depuis le build 5.0.205.26720.

- Barre du haut : **état du jeu** (menu principal, chargement, en jeu, menu ouvert).
- Onglet Vaisseau : ligne **Lieu**, et carte **Navigation** pour le saut quantique (état, destination, distance, temps restant, calibrage). Assis dans un vaisseau, le jeu n'envoie que le système ; à pied, il envoie aussi la planète ou la station et le lieu.
- Onglet Personnage : pseudo, lieu, zone d'armistice (à pied) et **mission suivie**.
- Fiche RPG : juridiction, zone d'armistice et **CrimeStat**.
- Cases de vue seulement : le **mode** (vol, combat, minage, récupération…).
- Onglet Debug : rubrique **Performances** (FPS, temps CPU, rendu et GPU, mémoire vidéo, ping, perte de paquets, serveur, shard).

Toutes ces données existent aussi en cases de vue (menu **Ajouter**, onglet **Jeu**).

### Onglet Debug

L'onglet Debug affiche tout ce que le jeu envoie. Sers-t'en pour vérifier ce que ton vaisseau expose vraiment, ou pour joindre des données à un rapport de bug. Active-le dans **⚙ Options > Système > Avancé > Mode debug**.

- Chaque section se met à jour en direct et affiche son âge (vert à jour, orange périmée, gris jamais reçue).
- L'arbre complet montre en gris les champs du schéma que le jeu n'envoie pas.
- **⏺ Enregistrer** garde jusqu'à 12 000 trames brutes (environ 10 min) dans un fichier `.json`. Ce fichier contient tes données de jeu (pseudo, lieu, solde, mission).
- Le journal liste les 200 dernières actions envoyées, avec la réponse du jeu et le temps de réponse.

<p align="center"><img src="docs/images/debug.png" width="800" alt="Onglet Debug : arbre brut de la télémétrie et journal des actions envoyées"></p>

### Journaux

L'appli tient deux journaux sur disque, dans `%APPDATA%\SC Telemetry Deck\logs\` :

- l'**historique** (`audit.jsonl`) dit qui a fait quoi : appli démarrée ou arrêtée, jetons créés ou révoqués, accès réseau local, plugins, actions dangereuses envoyées, accès refusés ;
- le **diagnostic** (`app.jsonl`) suit les erreurs : données du jeu perdues ou retrouvées, port occupé, erreurs internes.

Ils ne contiennent jamais de jeton, ni pseudo, lieu, solde, mission ou sortie des plugins. Une adresse IP n'y figure que tronquée (`192.168.1.0/24`). Ils occupent 11 Mo au plus.

**⚙ Options > Système > Journaux** montre leur taille et ouvre le dossier. **Exporter pour le support…** fabrique un zip après un aperçu lisible, sans adresse IP : envoie ce zip plutôt que le dossier.

## Tablette et téléphone

Utilise ton téléphone ou une vieille tablette comme panneau tactile pour le jeu. Tu n'installes rien sur l'appareil.

<p align="center">
  <img src="docs/images/phone-shields.png" width="24%" alt="Boucliers et constantes sur un téléphone">
  <img src="docs/images/phone-buttons.png" width="24%" alt="Touches de commande sur un téléphone">
  <img src="docs/images/phone-instrument-panel.png" width="24%" alt="Instrument de bord sur un téléphone">
  <img src="docs/images/phone-status.png" width="24%" alt="Jauges et voyants sur un téléphone">
</p>

### Connecter un appareil

[Voir le Short : connecter un téléphone ou une tablette](https://youtube.com/shorts/cMQPkLyJXPs) (1 min 21 s). Il montre aussi l'avertissement HTTPS, le certificat sur iPad, et comment renommer ou retirer un appareil.

<p align="center"><img src="docs/images/tablet-qr.png" width="60%" alt="Fenêtre Tablette / téléphone sur le PC, avec son QR code"></p>

1. Sur le PC, ouvre **⚙ Options > Connexions > Tablette / téléphone** et active **Autoriser l'accès depuis le réseau local**.
1. Clique **Ajouter un appareil**, puis **👁 Afficher** pour voir le QR code.
1. Scanne le QR code avec l'appareil photo de la tablette ou du téléphone, sur le même Wi-Fi que le PC. La page s'ouvre dans son navigateur.

Le QR code sert **une seule fois** et s'éteint au bout de **2 minutes** : l'appareil reçoit ensuite son propre jeton. **Ouvrir sur** choisit la vue que l'appareil ouvre.

La première fois, Windows peut demander d'autoriser l'appli dans le pare-feu : coche **Réseaux privés**.

### Gérer les appareils

- La fenêtre liste les appareils : connecté, vu pour la dernière fois, « nouveau » pendant un jour.
- **Renommer** change le nom d'un appareil. **Retirer** le déconnecte aussitôt. **Retirer tous les appareils** les déconnecte tous ; le PC reste connecté.
- **Actions dangereuses depuis un appareil** (autodestruction, éjection…) : *comme sur le PC*, *demander une confirmation sur l'appareil* (par défaut) ou *jamais*.
- Un appareil retiré, ou un ancien lien, affiche « rescanne le QR code ».

### Sécurité

- L'accès est désactivé par défaut : l'appli n'écoute alors que sur ce PC (`127.0.0.1`). Activé, elle écoute aussi sur la carte réseau choisie ; les cartes virtuelles (WSL, Hyper-V, VirtualBox, VPN…) sont écartées.
- **Un QR code = un appareil** : l'invitation sert une seule fois. L'appareil qui la scanne reçoit son propre jeton ; un deuxième appareil qui scanne le même QR code est refusé.
- Le PC ne garde que l'empreinte (SHA-256) de chaque jeton d'appareil. Retirer un appareil arrête son jeton aussitôt, sans toucher aux autres.
- Un jeton n'est pas attaché au matériel : quelqu'un qui le copie depuis le navigateur de l'appareil peut s'en servir. Un appareil perdu ? Retire-le sur le PC.
- Un appareil a les droits de la page, sans les réglages : seul le PC change le réseau local, les jetons, les plugins et les mises à jour. Le jeton admin de l'appli ne marche que sur le PC.
- Le QR code et l'adresse IP restent masqués jusqu'à ce que tu cliques **👁 Afficher** : tu peux streamer sans risque. **Copier le lien** marche même masqué.
- La connexion est **chiffrée (HTTPS)** par défaut. La première fois, l'appareil affiche un avertissement de sécurité, car le certificat est créé sur ton PC : c'est normal, accepte-le une fois.
- Le navigateur peut afficher « https » barré : il ne peut pas vérifier un certificat créé par ton PC pour une adresse de ton réseau. La connexion reste chiffrée. N'accepte cet avertissement que pour l'adresse de ton PC.
- **Non chiffrée (HTTP)** est une option. Elle peut être encore active si tu as associé des appareils avant la version 0.5.0 : décoche-la une fois qu'ils utilisent tous HTTPS. En HTTP, tout passe en clair sur le Wi-Fi, y compris le jeton de l'appareil.
- Même en HTTPS, utilise l'appli chez toi, pas sur un Wi-Fi public. Un appareil inconnu dans la liste ? Retire-le.
- Option avancée, **à tes risques** : **Écouter sur toutes les interfaces (0.0.0.0)** expose l'appli sur toutes les cartes réseau du PC. N'importe qui sur ces réseaux qui obtient le lien peut piloter le jeu.

### La page ne se charge pas sur l'appareil

- Sur le PC, le réseau Windows doit être en **Privé**, pas en Public.
- Le pare-feu ne doit pas avoir de règle **Bloquer** pour l'appli : vérifie dans **Pare-feu Windows > Autoriser une application via le pare-feu**.

## Brancher d'autres outils

### API publique

L'appli web expose une API REST documentée pour des overlays de stream, des bots, des tableaux de bord ou de la domotique.

- Ouvre la Swagger UI sur `http://127.0.0.1:8743/api/docs` pour lire le contrat OpenAPI (version **1.25.0**) et essayer chaque requête. Le contrat est aussi sur `/api/v1/openapi.json`.
- Lis le perso, les instruments du vaisseau, les voyants et les fonctions du vaisseau.
- Déclenche des actions, appuie sur les fonctions du vaisseau et gère les vues.
- Reçois les mises à jour en temps réel avec les Server-Sent Events (SSE) sur `/api/v1/events`.
- Les textes sont en anglais. Ajoute `?lang=fr` à une requête pour les avoir en français.
- Chaque requête demande un jeton (`Authorization: Bearer …`). Le jeton admin de l'appli, enregistré dans `%APPDATA%\SC Telemetry Deck\settings.json`, ne marche que sur le PC.

Tous les points d'accès, avec des exemples : [référence de l'API de l'appli web](docs/api/web-app-api.fr.md).

Pour retrouver une donnée de l'API de CIG dans la nôtre : [notre API face à l'API de CIG](docs/api/api-comparison.fr.md), aussi dans **☰** › **Docs** dans l'appli.

<p align="center"><img src="docs/images/api-swagger.png" width="800" alt="Swagger UI de l'API de l'appli web"></p>

### Accès externes

**⚙ Options > Connexions > Accès externes** (sur le PC) crée des **jetons nommés** pour tes autres logiciels. Chaque jeton a un niveau :

| Niveau | Ce qu'il permet |
|---|---|
| **Lecture** | Lire l'état du jeu et recevoir les événements. |
| **Pilotage** | Lecture, plus les actions, les fonctions du vaisseau et le morse, sans éjection, autodestruction ni déverrouillage. |
| **Pilotage complet ⚠** | Pilotage, plus ces actions protégées. Toujours signalé en rouge. |

- Décoche une case pour choisir les droits un par un : le niveau devient **Personnalisé**. Un jeton ne dépasse jamais son niveau.
- Une catégorie d'actions apparue après un patch du jeu reste fermée, sauf si tu permets `actions.unknown`.
- Le droit **Minage** (modules, type de laser) fait partie du niveau Pilotage.
- Choisis si le jeton marche aussi depuis le réseau local.
- Le jeton n'est montré qu'une fois. Ensuite, tu peux le **renouveler** (l'ancien cesse aussitôt de marcher), le **stopper** 15 min, 1 h ou jusqu'à reprise, ou le **révoquer**.
- Un **journal en direct** montre ses derniers appels, les identiques regroupés sur une ligne. Ceux qui demandent ton attention sont surlignés, avec la raison ; chaque action dangereuse y est marquée « action sensible ».
- Après **5 appels refusés** en 10 minutes, l'appli met l'accès **en pause** et te le signale en haut de la page. Vérifie ses droits, puis clique sur **Reprendre**.
- Un outil connaît ses propres droits avec `GET /api/v1/access/me`.

### VoiceAttack

Le zip `sc-telemetry-voiceattack-<version>.zip` contient un plugin **VoiceAttack 2** (DLL C#, open source) et des profils **français et anglais** pour piloter le vaisseau à la voix avec un jeton **Pilotage** :

- des ordres : « sors le train », phares, VTOL, saut quantique, modes, émotes, casque (« mets le casque », « enlève le casque » : un avertissement d'abord si l'air n'est pas respirable), modules de minage… ;
- des réponses dites par VoiceAttack : « Train : sorti. », « Action protégée. », « Jeu injoignable. » ;
- des valeurs à la demande : carburant, boucliers par face (« Boucliers : avant 100, arrière 30. »), coque, santé, soif, mission suivie, « où suis-je »… ;
- des alertes à seuil : boucliers (ou une face faible, boucliers tombés, boucliers rechargés), coque, carburant, oxygène, santé, soif, jeu perdu.

Installation et commandes : [guide VoiceAttack](examples/voiceattack/README.fr.md).

### Installer et gérer les plugins

**⚙ Options > Connexions > Plugins** (sur le PC) gère des **programmes** que l'appli lance à côté d'elle : Node, Python ou `.exe`.

**Installer un plugin**

1. Pose-le dans le dossier `plugins` à côté de l'appli : un dossier par plugin, avec son `plugin.json`. Un zip dézippé dans son propre dossier marche aussi, par exemple `plugins\MonPlugin-1.0.0\MonPlugin`.
1. Ouvre **⚙ Options > Connexions > Plugins**. Le plugin est dans **À activer**.
1. Lis le panneau d'activation : la commande exacte (lancée sans shell), les fichiers et leur empreinte, ce que le plugin pourra faire et les droits qu'il demande.
1. Coche la case de confiance et active-le.

> [!CAUTION]
> **Un plugin est un programme qui tourne avec tes droits Windows.** N'active que du code que tu peux lire, d'une source que tu connais. Un plugin Node ne lit que son propre dossier ; les autres n'ont pas cette protection. Les droits limitent ce qu'un plugin fait avec l'API de l'appli, pas avec le jeu : l'appli garde la passphrase du jeu en clair dans `settings.json`, et un plugin qui n'est pas en Node peut la lire et parler directement au jeu.

**Ce que l'appli garantit**

- Un plugin **nouveau ou modifié ne se lance jamais tout seul** : tu le revois d'abord.
- Chaque plugin a son propre jeton (`sct_plg_…`), qui n'existe que pendant qu'il tourne et ne marche que depuis ce PC.
- Un plugin n'a que les droits que tu as cochés. Il peut en demander d'autres pendant qu'il tourne : tu accordes, tu refuses, ou « Ne plus me le demander ». Une nouvelle version qui demande un nouveau droit est revue, avec ce droit marqué « Ajouté dans cette version » et jamais coché pour toi.
- La section **Demande ton attention** regroupe ce qui attend ta décision : nouvelle version, mise à jour disponible sur la page GitHub du plugin (rien n'est téléchargé pour toi), demande de droits, plugin en échec.
- Dans la barre du haut, **🧩 N plugins** est vert, orange s'il y a des erreurs non vues, rouge si un plugin est **en échec** (3 erreurs en 1 minute).

**Page d'un plugin**

Un plugin peut avoir sa propre page web sur ce PC et l'afficher dans un **onglet** de l'appli, si tu coches *Afficher sa page dans l'appli*. Une page qui sert seulement à régler le plugin va dans l'onglet commun **Réglages des plugins**. Avec *Aussi sur tablette et téléphone*, l'appli relaie sa page aux appareils connectés ; le plugin, lui, reste fermé au réseau.

**Overlay d'un plugin**

Un plugin qui dessine une page transparente apparaît dans **⚙ Options › Connexions › 🪟 Choisir les overlays**, onglet **Plugins**, si tu coches *Proposer son overlay* en l'activant et quand il tourne. Tu le places, le caches et le retires des captures comme les autres [overlays](#overlays).

Le plugin dessine ce qu'il veut dans cet overlay, et peut y jouer des sons. En jeu, cette page ne reçoit ni tes clics ni ton clavier. Le programme d'overlay lui refuse le micro, la caméra, les téléchargements et Internet : elle ne lit que l'adresse du plugin sur ce PC. **Inser** la cache aussitôt.

**Interroger un plugin**

Un autre outil (VoiceAttack, un bot, un autre plugin) peut appeler les commandes qu'un plugin ouvre aux autres, depuis le PC seulement, si tu as coché « Interroger <nom> » pour son jeton. Sans la case, l'outil reçoit la même réponse que pour un plugin qui n'existe pas.

Écrire un plugin : voir l'[exemple de plugin](examples/plugins/) et la [référence de l'API](docs/api/web-app-api.fr.md).

## L'API du jeu en bref

Page complète (état selon la version du jeu, sections du flux, chemins utiles, limites) : [API de télémétrie locale de Star Citizen](docs/api/game-telemetry-api.fr.md).

Service `sc.game.telemetry.v1.GameTelemetryService` :

| RPC | Rôle |
|---|---|
| `TelemetryStream` | Flux continu (20 trames/s par défaut) : personnage, vaisseau, armes, événements, tourelle, état du jeu. La section du retour de force existe, mais le jeu ne la remplit pas encore. |
| `ListTriggerableActions` | Liste des actions déclenchables (191 au build 5.0.205.33738, voir [schema/actions.json](schema/actions.json)). |
| `TriggerGameAction` | Déclenche une action par son nom (`action_name`, `hold_ms` optionnel). |

Le serveur ne supporte pas la réflexion gRPC : il faut le schéma (`.proto` ou `.desc`). Le schéma est embarqué dans `StarCitizen.exe` ; `tools/sc_extract_proto.py` le reconstruit (voir [schema/](schema/README.fr.md)).

Test rapide avec [grpcurl](https://github.com/fullstorydev/grpcurl) :

```cmd
grpcurl -plaintext -protoset schema/sc_extrait.desc -H "authorization: Bearer <PASSPHRASE>" -d "{}" 127.0.0.1:2942 sc.game.telemetry.v1.GameTelemetryService/ListTriggerableActions
```

Remplace `<PASSPHRASE>` par celle copiée dans les options du jeu. `Bearer` prend une majuscule.

## Limites connues

- **Overlays** : Windows seulement, avec le jeu en **Borderless Window**, et on ne peut pas cliquer sur leurs boutons.
- **Version du jeu** : les actions (émotes, commandes du vaisseau, morse) demandent la **5.0**. Avec une version plus ancienne, seul l'affichage fonctionne : les touches affichent ⚠ et la page web affiche un bandeau.
- **Passphrase** : depuis le build 5.0.205.26720, l'API demande la passphrase du jeu. Les builds 5.0.202.35026 à 5.0.205.24958 n'ouvraient pas l'API locale.
- Le **plugin Stream Deck** est réservé à Windows. L'appli web marche aussi sous Linux avec Wine : voir [Linux (Wine / LUG)](#linux-wine--lug).
- L'état de la **torche** n'est pas exposé : seule l'action `toggle_flashlight` existe.
- Les événements de mort et de réapparition sont irréguliers : l'appli se base aussi sur la santé.
- Une trame peut ne contenir qu'une partie des sections, et les valeurs nulles (`0`, `false`) ne sont pas envoyées (proto3).
- Certaines actions du jeu sont **dangereuses** (`v_self_destruct`, `v_eject`, `v_power_set_off`, déverrouillage des portes…) et le jeu les exécute sans confirmation. Sur le PC, l'appli web les envoie en un appui, sauf l'éjection, le largage de la cargaison volatile et la coupure d'alimentation des onglets Quick Commands et Vaisseau (rester appuyé 1,5 s). Depuis une tablette ou un téléphone, l'appli demande une confirmation par défaut. Les scripts de `tools/` ne les filtrent pas.

## Développement

### Plugin Stream Deck et appli web

```powershell
npm install
npm test                 # tests (faux serveur gRPC construit sur le vrai schéma)
npm run build            # construit le plugin et copie schema\ dans data\
npx streamdeck validate com.sokren.sc-telemetry.sdPlugin
npx streamdeck link com.sokren.sc-telemetry.sdPlugin   # une fois, puis redémarre le logiciel Stream Deck
npm run watch            # reconstruit et redémarre le plugin à chaque modification
npm run build:web
npm run start:web        # ouvre la page (ajoute -- --no-open pour ne pas l'ouvrir)
npm run build:exe        # fabrique dist\sc-telemetry-web-<version>.exe (un seul fichier, Node SEA)
npm run build:portable   # fabrique dist\sc-telemetry-web-<version>-portable.zip
npm run build:voiceattack  # fabrique dist\sc-telemetry-voiceattack-<version>.zip (SDK .NET 8)
npm run build:overlay    # fabrique dist\sc-telemetry-overlay-<version>.zip (télécharge Electron et Koffi)
```

### Publier une release

1. Mets à jour `VERSION` dans `src/web/server-core.ts`.
1. Mets à jour `schema/actions.json` pour la version actuelle du jeu, dans un commit séparé qui nomme cette version.
1. Relis les README en entier, en anglais et en français, et compare-les au code et au journal des modifications.
1. Écris les notes dans `docs/releases/vX.Y.Z.md`, en anglais puis en français, séparés par une ligne `---`. L'appli les affiche dans sa fenêtre Nouveautés : une fois la date mise dans le journal des modifications, lance `npm run news:build`.
1. Lance les tests et les constructions ci-dessus, puis `npm run license:check`.
1. Copie dans `dist/release` l'exe, le zip portable, le zip VoiceAttack, le zip d'overlay et `dist-web/THIRD_PARTY_NOTICES.txt`.
1. Écris les empreintes SHA-256 de ces fichiers dans `dist/release/SHA256SUMS.txt` et dans les notes.
1. Crée le tag et la release :

   ```powershell
   git tag -a vX.Y.Z -m "SC Telemetry Deck X.Y.Z"; git push origin main vX.Y.Z
   gh release create vX.Y.Z dist\release\* --title "SC Telemetry Deck X.Y.Z" --notes-file docs\releases\vX.Y.Z.md
   ```

### Outils (`tools/`)

Scripts Python autonomes (`pip install grpcio protobuf`).

> [!NOTE]
> Ces scripts n'envoient pas encore la passphrase du jeu. Depuis le build 5.0.205.26720, le jeu refuse ceux qui lui parlent : `sc_champs_inconnus.py`, `sc_bridge.py`, `sc_morse.py`, `toggle_flashlight.pyw` et la partie en direct de `sc_actions_diff.py`. Ceux qui lisent `StarCitizen.exe` marchent.

| Script | Rôle |
|---|---|
| `sc_extract_proto.py` | Extrait le schéma de `StarCitizen.exe` et le compare à un schéma existant. |
| `sc_champs_inconnus.py` | Affiche les champs envoyés par le jeu mais absents du schéma. |
| `sc_actions_diff.py` | Après un patch : liste les commandes ajoutées ou retirées dans `StarCitizen.exe` (sans le jeu) et les actions déclenchables ajoutées ou retirées (jeu lancé), et met à jour `schema/actions.json`. |
| `sc_bridge.py` | Pont HTTP/JSON vers gRPC (`http://127.0.0.1:8742/action/<nom>`, `/state`, `/value/<chemin>`). |
| `sc_morse.py` | Fait clignoter la torche en morse (`python sc_morse.py SOS`). |
| `toggle_flashlight.pyw` | Déclenche l'action qui porte le nom du fichier, sans fenêtre console. |

## Contribuer

Signalements, idées et pull requests sont les bienvenus : lis d'abord [CONTRIBUTING.fr.md](CONTRIBUTING.fr.md).

**Règle des README :** les deux README, anglais et français, ont toujours un sommaire. À chaque version, relis-les en entier
et compare chaque partie au code et au journal des modifications, pas seulement les nouveautés.

## Utilisation de l'IA

L'idée, les choix et les essais en jeu sont de Sokren. Le code est écrit avec **Claude Code**, l'IA d'Anthropic, qui sert aussi pour la documentation, les traductions et les hologrammes des vaisseaux. Le logo est dessiné par [Eman Graphic](https://www.fiverr.com/eman_graphic).

L'appli elle-même n'utilise pas d'IA et n'envoie tes données de jeu à aucune IA. Son code est ouvert : tu peux le lire, et [signaler une erreur](../../issues) si tu en vois une.

## Licence

SC Telemetry Deck est distribué sous la [Mozilla Public License 2.0](LICENSE) (MPL-2.0), à partir de la version 0.4.0. Tu peux l'utiliser, le modifier et le redistribuer, y compris dans un projet plus large sous une autre licence. Les fichiers de ce projet que tu modifies et redistribues doivent rester sous MPL-2.0, avec leur code source disponible.

Les **exemples** ([`examples/`](examples/) : plugin d'exemple, plugin VoiceAttack) sont sous **licence MIT**, chacun avec son `LICENSE` : copie-les comme point de départ, même pour un plugin fermé, en gardant l'avis de copyright.

**Forks, en bref** : un fichier repris de ce projet garde son en-tête de licence (MPL 2.0 §3.4) ; les fichiers neufs que tu écris sont à toi, sous la licence de ton choix. Les licences des logiciels tiers livrés dans le plugin, l'appli web et l'exe sont dans `THIRD_PARTY_NOTICES.txt`, à côté d'eux.

**Logo et icônes** : © Sokren, tous droits réservés. Ils ne sont couverts ni par la MPL-2.0 ni par la licence MIT des exemples : tu ne peux pas les réutiliser, y compris dans un fork (mets ta propre icône). Cela concerne `favicon.svg`, `logo.svg` et `apple-touch-icon.png` de l'appli web (`src/web/static/`) et les icônes du plugin dans `com.sokren.sc-telemetry.sdPlugin/imgs/plugin/`. Seul le logo est dessiné par [Eman Graphic](https://www.fiverr.com/eman_graphic).

**Logo « Made by the Community »** : il appartient à Cloud Imperium et vient de son Fankit officiel. Il n'est couvert par aucune des licences ci-dessus.

Tiers : les QR codes de l'appli web sont faits avec [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) de Kazuhiko Arase (licence MIT). « QR Code » est une marque déposée de DENSO WAVE INCORPORATED.
