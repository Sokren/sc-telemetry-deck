# API de l'appli web SC Telemetry Deck

🇫🇷 Français · **EN** [English](web-app-api.md) · API du jeu : [game-telemetry-api.fr.md](game-telemetry-api.fr.md)

L'appli web SC Telemetry Deck expose une API REST en HTTP.
Elle lit l'état du jeu et déclenche les actions à ta place : les autres logiciels n'ont besoin ni de gRPC ni du schéma du jeu (overlays de stream, bots, tableaux de bord, domotique).
Cette page est un résumé.
Le contrat complet est le fichier OpenAPI servi par l'appli.

| Propriété | Valeur |
|---|---|
| URL de base | `http://127.0.0.1:8743` |
| Contrat | OpenAPI 3, version **1.25.0** (0.5.5 : 1.24.0 ; 0.5.4 : 1.23.0 ; 0.5.2 : 1.22.0 ; 0.5.1 : 1.21.0 ; 0.4.0 : 1.17.0) |
| Fichier du contrat | `GET /api/v1/openapi.json` (sans jeton) |
| Doc interactive | Swagger UI sur `http://127.0.0.1:8743/api/docs` |
| Format | JSON, UTF-8 |
| Langue | Textes en anglais. Ajoute `?lang=fr` pour le français (depuis le contrat 1.25.0, `Accept-Language` n’est plus lu) |
| Temps réel | Server-Sent Events (SSE) sur `/api/v1/events` |

## Prérequis

- L'appli web tourne (`sc-telemetry-web-<version>.exe`, le zip portable ou `npm run start:web`).
- Pour les données du jeu : Star Citizen tourne avec l'API locale activée, et ton personnage est apparu. Voir [l'API du jeu](game-telemetry-api.fr.md#activer-lapi).

## Authentification

Tous les points d'accès sauf `/api/v1/openapi.json` demandent un jeton.

| Jeton | Où il marche | Droits |
|---|---|---|
| Jeton admin | Ce PC seulement | Tout |
| Jeton d'appareil (`sct_dev_…`) | Partout : un par tablette ou téléphone appairé | Ceux de la page, sans les routes d'administration |
| Jeton externe (`sct_ext_…`) | Ce PC, ou le réseau si son option est cochée | Son niveau, ou des droits choisis un par un (voir plus bas) |
| Jeton de plugin (`sct_plg_…`) | Ce PC seulement | Ce que le joueur a accordé au plugin : niveau ou droits choisis un par un, plus les vues permises |
| Clé d'overlay (`sct_ovl_…`) | Ce PC seulement | Lecture seule, sur les quelques routes qu'utilise la page d'un overlay. Elle est dans l'adresse des overlays (`?overlay=<id>&t=<CLÉ>`) |

- Envoie le jeton dans un en-tête : `Authorization: Bearer <JETON>`.
- L'appli enregistre le jeton admin dans `%APPDATA%\SC Telemetry Deck\settings.json`, et seulement l'empreinte de chaque jeton d'appareil.
- Les navigateurs ne peuvent pas ajouter d'en-tête à un `EventSource` ni à un lien : passe alors le jeton admin ou d'appareil en `?t=<JETON>`.
- Les jetons externes ne marchent que dans l'en-tête `Authorization`, et seulement sur les routes que leurs droits permettent. Ils se créent depuis le PC avec `POST /api/v1/access/tokens`.
- Un jeton de plugin est donné par l'appli au lancement du plugin, dans la variable d'environnement `SC_TELEMETRY_TOKEN` (avec `SC_TELEMETRY_URL`, et `SC_TELEMETRY_PAGE_PORT` pour un plugin qui a une page). Il est nouveau à chaque lancement, gardé en mémoire seulement, et marche comme un jeton externe : dans l'en-tête `Authorization`, sur ce PC, selon ses droits (`GET /api/v1/access/me`).
- Routes d'administration : `/api/v1/lan*`, `/api/v1/overlays*` (sauf `GET /api/v1/overlays/page`), `/api/v1/access/*`, `/api/v1/plugins*` (sauf `GET /api/v1/plugins/pages` et `POST /api/v1/plugins/{id}/page-ticket`, utilisées aussi par la page d'un téléphone, et `POST /api/v1/plugins/self/page`, `POST /api/v1/plugins/self/reply` et `POST /api/v1/plugins/self/rights-request`, réservées au jeton du plugin lui-même, et `GET /api/v1/plugins/calls` et `POST /api/v1/plugins/{id}/call/{command}`, pour interroger un plugin), `PUT /api/v1/update`, `POST /api/v1/update/check`. Pas `POST /api/v1/lan/pair` (sans jeton : le code d'invitation) ni `PUT /api/v1/lan/devices/self` (le jeton propre de l'appareil).
- Un appareil reçoit son jeton par appairage : ⚙ Options → Tablette / téléphone → **Ajouter un appareil** affiche un QR code (lien à usage unique `?pair=<code>`, 2 minutes) ; la page de l'appareil appelle `POST /api/v1/lan/pair` avec le code et reçoit son jeton, une seule fois. **Retirer** (`DELETE /api/v1/lan/devices/{id}`) arrête ce jeton aussitôt.
- Les appareils se connectent en **HTTPS** par défaut (depuis le contrat 1.18.0), sur le même port : TLS 1.3 avec un certificat d'une autorité locale créée sur ce PC (1 an, limitée aux adresses privées), ou le propre certificat du joueur. Le HTTP non chiffré peut rester ouvert aussi (`"http": true` dans `PUT /api/v1/lan`, au moins l'un des deux). Le PC lui-même (`127.0.0.1`) reste toujours en HTTP. `GET /ca.crt` (sans jeton) télécharge l'autorité locale, à installer sur un appareil pour que le navigateur n'avertisse plus.
- Un outil sur **une autre machine** (jeton externe avec son option réseau) passe par le même port. En HTTPS, donne-lui l'autorité locale (fichier DER de `/ca.crt` ; à convertir en PEM au besoin avec `openssl x509 -inform der -in ca.crt -out ca.pem`) : `curl --cacert ca.pem`, `NODE_EXTRA_CA_CERTS=ca.pem` pour Node, `verify="ca.pem"` pour Python `requests`. En HTTP non chiffré, il ne marche que tant que HTTP est ouvert ; sinon il reçoit un `308` vers `https://`, et son jeton est déjà parti en clair. Un outil sur le PC lui-même (`127.0.0.1`) reste en HTTP et rien ne change. La mise à jour depuis la 0.4.0 garde HTTP ouvert s'il y a des appareils appairés ou un jeton externe autorisé sur le réseau.
- Les actions dangereuses depuis un appareil suivent la règle choisie dans la même fenêtre : un appui, une confirmation (par défaut : `428 confirm_required` tant que la requête n'est pas renvoyée avec `"confirm": true`) ou jamais (`403 dangerous_action`).

Une requête sans jeton valide reçoit `401`. Le jeton admin utilisé hors du PC, ou un jeton d'appareil sur une route d'administration, reçoit `403` `{"error": "forbidden", "reason": "pc_only"}`.

### Niveaux des jetons externes

| Niveau | Permet |
|---|---|
| `read` (Lecture) | État du jeu, événements |
| `pilot` (Pilotage) | Lecture, plus actions, fonctions vaisseau et morse, sans les actions protégées |
| `pilot_full` (Pilotage complet) | Pilotage, plus éjection, autodestruction et déverrouillage du vaisseau |

Un jeton peut aussi avoir des droits choisis un par un (`rights`), jamais au-dessus de son niveau.
Une catégorie d'actions apparue après un patch du jeu reste fermée pour ce jeton, sauf si son droit `actions.unknown` est coché.

### Tes droits

`GET /api/v1/access/me` répond à tout jeton en marche, quel que soit son niveau.
Un jeton stoppé, ou utilisé hors du PC sans son option `lan`, reste refusé.

Après **5 appels refusés** (`401`, `403`) en 10 minutes, l'appli met le jeton externe **en pause** : chaque appel reçoit `403` avec la raison `stopped`, jusqu'à ce que le joueur le reprenne. Un outil qui reçoit `level` doit donc cesser de répéter l'appel. Le jeton d'un plugin n'est jamais mis en pause.

- Les droits sont vérifiés à chaque appel : lis-les au démarrage, puis de nouveau après un 403.
- Teste les droits dans `can`, pas le nom du niveau. Ignore les clés que tu ne connais pas.
- `rev` change quand les droits changent. Le flux d'événements l'envoie en premier, dans un événement `access`.

### Des droits en plus pour un plugin

Un plugin qui a besoin d'un droit qu'il n'a pas peut l'obtenir de deux façons. Le joueur l'accepte toujours dans l'appli, sur le PC.

1. **Nouvelle version** : ajoute le droit dans `rights` de `plugin.json`. Ses fichiers changent : l'appli l'arrête et redemande au joueur ; la fenêtre d'activation marque les droits **nouveaux** depuis le dernier accord, jamais cochés d'office.
2. **Pendant qu'il tourne** : `POST /api/v1/plugins/self/rights-request` `{"rights": ["actions.spaceship_power"], "reason": "…"}` avec son propre jeton. Seulement des droits listés dans son `plugin.json` et non accordés par le joueur. Jamais `actions.protected` (`403 protected` : éjection, autodestruction et déverrouillage s'accordent seulement dans la fenêtre d'activation), jamais un droit absent de son `plugin.json` (`403 not_in_manifest`).
   - `202` `{"request": "pending"}` : le joueur la voit dans « Demande ton attention » (fenêtre Plugins, et « ⚠ N à voir » dans la barre du haut) et répond sur le PC. Rien ne s'affiche sur les tablettes ni les téléphones.
   - La réponse arrive sur le flux d'événements du plugin : `rights.answer` `{"granted": […], "refused": […]}`. Si des droits sont accordés, le flux se ferme ensuite et se rouvre avec un nouveau `rev` : relis `GET /api/v1/access/me`. Ce flux demande le droit `read.events` : liste-le dans `plugin.json` (et qu'il soit coché), sinon le plugin n'entend pas la réponse et doit relire `GET /api/v1/access/me` de temps en temps pour voir ses nouveaux droits.
   - Une demande à la fois (`409 already_pending`) ; elle s'arrête avec le processus.
   - Un droit refusé attend 30 minutes (`429 refused_recently`, `retryAfter` en secondes), ou la prochaine version du plugin si le joueur a choisi « ne plus demander » (`429 refused_until_update`). Relancer le plugin n'y change rien.
   - La `reason` (une ligne, 140 caractères) est montrée au joueur comme écrite par le plugin, sans vérification.

### Versions et mises à jour d'un plugin

- `version` dans `plugin.json` : `x.y.z`, à changer à **chaque** publication. Quand ses fichiers changent, la fenêtre Plugins affiche « 1.0.0 → 1.1.0 » (`acceptedVersion` dans `GET /api/v1/plugins`) et demande au joueur de le revoir.
- `updates` (facultatif, depuis le contrat 1.17.0) : `{ "github": "propriétaire/dépôt" }`, un dépôt GitHub **public**. Une fois par jour, et seulement si « Vérifier les mises à jour » est activé dans ⚙ Options, l'appli lit ses releases (tags `x.y.z` principaux seulement ; brouillons et préversions ignorés). Une version plus récente d'un plugin accepté apparaît dans « Demande ton attention » avec le lien vers sa page de release (`update` dans `GET /api/v1/plugins`). L'appli ne télécharge ni n'installe rien : le joueur dézippe la nouvelle version dans le dossier plugins, puis la revoit.
- « Ignorer cette version » (`POST /api/v1/plugins/{id}/skip-update` `{"version": "1.1.0"}`, PC seulement) : plus d'alerte pour ce numéro ; la version suivante alerte de nouveau.
- Publie une release avec un tag `vX.Y.Z` (non cochée « pre-release »), le zip du dossier du plugin et des notes. Un dépôt privé ne peut pas être lu par l'appli.

## Accès réseau

Par défaut, l'appli n'écoute que sur ce PC (`127.0.0.1`).

- ⚙ Options → Tablette / téléphone → **Autoriser l'accès depuis le réseau local** ajoute une carte réseau du PC.
- La connexion n'est pas chiffrée. Utilise-la seulement sur ton réseau à la maison.
- Les routes d'administration ne répondent qu'au jeton admin, sur le PC lui-même. Les autres appelants reçoivent `403`.

## Erreurs

Les erreurs renvoient un corps JSON :

```json
{ "error": "not_found" }
```

| Code | Sens |
|---|---|
| `400` | Corps ou paramètre invalide |
| `401` | Jeton absent ou faux |
| `403` | Refusé : voir [Codes de refus](#codes-de-refus) |
| `404` | Nom ou identifiant inconnu |
| `409` | Impossible maintenant (par exemple le vaisseau n'a pas la fonction, ou il y a déjà 10 vues) |
| `422` | Rien à émettre (message morse vide) |
| `502` | Le jeu a refusé l'action ou est injoignable |

### Codes de refus

Ces codes sont stables : on peut en ajouter, aucun n'est renommé ni retiré.

| Statut | `error` | Signification |
|---|---|---|
| `401` | `unauthorized` | Jeton absent ou faux |
| `403` | `forbidden` | Refusé, avec une raison (`reason`) : `level`, `lan`, `stopped`, `view`, `pc_only`, `dangerous_action` |
| `403` | `bad_host` | En-tête `Host` avec un nom de domaine : seuls localhost ou une adresse IP sont acceptés |
| `403` | `lan_disabled` | Appel depuis le réseau local alors que cet accès est coupé |

## Points d'accès

### État et jeu

| Méthode | Chemin | Rôle |
|---|---|---|
| `GET` | `/api/v1/status` | Version de l'appli, télémétrie (`live` ou `no_data`), personnage (`spawned` ou `unknown`), version du schéma |
| `GET` | `/api/v1/game` | État du jeu (`front_end`, `loading`, `in_game`), menu ouvert, performances (FPS, GPU, mémoire vidéo, ping, shard), `channel` (`live`, `ptu`, `other` d'après le nom du serveur, ou `null` ; depuis le contrat 1.18.0) |
| `GET` / `PUT` | `/api/v1/game/passphrase` | Passphrase du jeu (5.0 PTU, option du jeu « Game Telemetry Passphrase ») : lesquelles sont enregistrées pour la LIVE, la PTU et l'autre canal (jamais leur valeur), mode de canal (`auto`, `live`, `ptu`, `other`) et état de la connexion. Jeton admin, depuis le PC seulement. Depuis le contrat 1.18.0 |
| `GET` / `PUT` | `/api/v1/game/address` | Où l'appli trouve le jeu : ce PC (par défaut `127.0.0.1:2942`) ou une adresse du réseau privé (option du jeu « Local Services Access : External »), port 1 à 65535. Un changement se connecte au jeu à cette adresse tout de suite. Refusé : une adresse publique ou un nom d'ordinateur (`400 bad_address`), une adresse fixée par `SCTD_GAME_ADDRESS` (`409 fixed_by_env`). La connexion au jeu n'est pas chiffrée : avec le jeu sur un autre PC, `GET /api/v1/game/passphrase` dit `remote: true`, `auto` n'envoie aucune passphrase et un canal choisi n'envoie que la sienne. Jeton admin, depuis le PC seulement. Depuis le contrat 1.19.0 |
| `GET` | `/api/v1/schema` | Schéma du jeu : celui chargé au démarrage (intégré, scanné dans le jeu ou `sc_extrait.desc` à côté de l'exe), celui enregistré pour le prochain démarrage, le précédent, les dossiers LIVE et PTU et l'état du scan. Jeton admin, depuis le PC seulement. Depuis le contrat 1.18.0 |
| `PUT` | `/api/v1/schema/folders` | Dossiers d'installation LIVE et PTU (celui qui contient `Bin64\StarCitizen.exe`). Jeton admin, depuis le PC seulement. Depuis le contrat 1.18.0 |
| `POST` / `GET` / `DELETE` | `/api/v1/schema/scan` | Lancer, suivre ou arrêter un scan de `StarCitizen.exe` pour y trouver son schéma (`new`, `same`, `refused`, `notfound`). Ne lit jamais la mémoire du jeu. Jeton admin, depuis le PC seulement. Depuis le contrat 1.18.0 |
| `POST` | `/api/v1/schema/apply` | Enregistre le schéma scanné pour le prochain démarrage (redémarre l'appli pour le charger). Jeton admin, depuis le PC seulement. Depuis le contrat 1.18.0 |
| `POST` | `/api/v1/schema/revert` | Retour au schéma précédent (`previous`) ou intégré (`builtin`), au prochain démarrage. Jeton admin, depuis le PC seulement. Depuis le contrat 1.18.0 |
| `GET` | `/api/v1/openapi.json` | Ce contrat (public) |

### Personnage

| Méthode | Chemin | Rôle |
|---|---|---|
| `GET` | `/api/v1/character` | Position, rôle d'équipage, état (vivant, à terre, mort), mode, lieu, zone d'armistice, CrimeStat, mission suivie |
| `GET` | `/api/v1/vitals` | Toutes les constantes avec texte, unité, niveau (`ok`, `warn`, `bad`) et pourcentage. Les jauges (`health`, `oxygen`, `hunger`, `thirst`, `body_temperature`) portent aussi `current` et `max` tels que le jeu les envoie (depuis le contrat 1.25.0) |
| `GET` | `/api/v1/vitals/{id}` | Une constante (`health`, `oxygen`, `hunger`, `thirst`, `body_temperature`…) |

`percent` est sur l’échelle complète. Quand le jeu baisse le `max` d’une jauge, par exemple la santé après une blessure grave, `cap` dit jusqu’où elle peut remonter : une santé à 80 avec un max de 80 donne `percent: 80` et `cap: 80`, pas 100 %.

### Vaisseau

| Méthode | Chemin | Rôle |
|---|---|---|
| `GET` | `/api/v1/ship/status` | Fiche du vaisseau, instruments, voyants, saut quantique, boucliers en détail (`shields` : faces, tombés, face la plus faible, recharge, depuis 1.20.0) |
| `GET` | `/api/v1/ship/functions` | Les 25 fonctions vaisseau et leur état |
| `GET` | `/api/v1/ship/functions/{id}` | Une fonction (`gear`, `lights`, `vtol`, `decoupled`, `master_nav`, `power_engines`…) |
| `POST` | `/api/v1/ship/functions/{id}/press` | Appuyer sur une fonction. Corps : `{"mode": "toggle" \| "on" \| "off"}` |

`press` lit d'abord l'état :

- `toggle` envoie la commande opposée à l'état lu.
- `on` et `off` n'envoient rien si la fonction est déjà dans cet état (`decision: "noop"`).
- `409` si le vaisseau n'a pas la fonction (`code: "unavailable"`) ou si aucune commande ne convient à l'état lu (`code: "no_command"` : état inconnu sans bascule, croisière, ESP et stabilité en lecture seule).
- En mode furtif, `master_nav` est `off` avec le mot `STEALTH` (`FURTIF` avec `?lang=fr`, depuis le contrat 1.25.0) : `toggle` et `on` envoient NAV, `off` envoie SCM.
- Puissance générale, portes et verrous marchent dans les deux sens : couper, ouvrir et déverrouiller sont envoyés.

### Actions

| Méthode | Chemin | Rôle |
|---|---|---|
| `GET` | `/api/v1/actions` | Actions acceptées par le jeu, groupées par catégorie, avec leurs libellés |
| `POST` | `/api/v1/actions/{name}/trigger` | Déclencher une action par son nom (`v_lights_on`, `emote_wave`…). Corps facultatif : `{"hold_ms": 1500}` |

`hold_ms` (depuis le contrat 1.25.0) garde l'action appuyée, comme le champ du jeu : de 0 à 10 000 ms, seulement pour les actions listées avec `holdable: true`. Par exemple, `v_invoke_ping` maintenu envoie un ping chargé. Une valeur hors limites donne `400 invalid_hold_ms` ; le jeu refuse l'appui maintenu sur une autre action (`502`, `TRIGGER_GAME_ACTION_STATUS_HOLD_NOT_ALLOWED`).

### Morse

| Méthode | Chemin | Rôle |
|---|---|---|
| `POST` | `/api/v1/morse` | Émettre un message en morse avec la torche ou les phares (`202`, `409` si un message est déjà en cours) |
| `DELETE` | `/api/v1/morse` | Arrêter le message |

### Vues

| Méthode | Chemin | Rôle |
|---|---|---|
| `GET` | `/api/v1/keys/image` | Image « Touche Stream Deck » d’une case de vue (page seulement) |
| `GET` | `/api/v1/views` | Lister les vues (10 au plus) |
| `POST` | `/api/v1/views` | Créer une vue, vide ou depuis un modèle (`{"template": "instrument_panel", "name": "…"}`) |
| `GET` | `/api/v1/views/templates` | Modèles de vues (`character_tab`, `quick_tab`, `rpg_tab`, `ship_tab`, `instrument_panel`, `xeneon_pilot`…), `?lang=fr` ou `en` |
| `PUT` | `/api/v1/views/tabs/{tab}` | Remplacer un onglet par défaut (`character`, `quick`, `rpg`, `ship`, `instrument`) par ta version |
| `DELETE` | `/api/v1/views/tabs/{tab}` | Remettre l'onglet d'origine |
| `PUT` | `/api/v1/views/{id}` | Enregistrer une vue |
| `DELETE` | `/api/v1/views/{id}` | Supprimer une vue |
| `GET` | `/api/v1/views/export` | Exporter une vue (`?id=`) ou toutes, en JSON ou en code `SCTD1:` (`&as=code`) |
| `POST` | `/api/v1/views/import` | Importer des vues (`?dry_run=1` pour l'aperçu) |

### Overlays

Depuis le contrat 1.25.0, sur le PC seulement.

| Méthode | Chemin | Rôle |
|---|---|---|
| `GET` | `/api/v1/overlays` | Ce qui peut s'afficher par-dessus le jeu ou dans OBS (cartes, vues et leurs sections, plugins), avec son onglet, ses éléments, son adresse, sa place, sa largeur et son fond |
| `PUT` | `/api/v1/overlays` | État partagé : `placing`, `hidden`, `look` (options d'affichage suivies par les overlays) |
| `PUT` | `/api/v1/overlays/{id}` | Un overlay : `on`, `x`, `y`, `width` (px), `opacity` (fond, de 0 à 100), `captured` (visible aussi dans les captures d'écran), `hide` (identifiants des `parts` à ne pas afficher) |
| `GET` | `/api/v1/overlays/page?id=…` | Ce qu'il faut à la page d'un overlay (clé d'overlay) |
| `POST` | `/api/v1/overlays/start` | Lancer le programme d'overlay (`404 not_installed` si son dossier n'est pas à côté de l'appli) |
| `POST` | `/api/v1/overlays/program` | Signe de vie du programme d'overlay (`{"running": true}`, chaque seconde) |

### Accès tablette et téléphone

| Méthode | Chemin | Rôle |
|---|---|---|
| `GET` | `/api/v1/lan` | Réglages de l'accès réseau |
| `PUT` | `/api/v1/lan` | Activer ou couper l'accès réseau ; `https` / `http` choisissent comment les appareils se connectent (`400 scheme_required` si les deux sont fermés) |
| `POST` | `/api/v1/lan/invite` | Inviter un appareil (QR code à usage unique, 2 minutes) |
| `DELETE` | `/api/v1/lan/invite` | Annuler l'invitation |
| `GET` | `/api/v1/lan/qr` | QR code de l'invitation ; `?view=` choisit la vue ouverte (`instrument` pour l'onglet Instrument de bord), `?scheme=http` un lien en HTTP non chiffré (`409 http_closed` si HTTP est fermé) |
| `PUT` | `/api/v1/lan/devices/{id}/name` | Renommer un appareil |
| `DELETE` | `/api/v1/lan/devices/{id}` | Retirer un appareil |
| `DELETE` | `/api/v1/lan/devices` | Retirer tous les appareils |
| `POST` | `/api/v1/lan/pair` | S'appairer avec le code d'invitation (sans jeton ; page de l'appareil) |
| `PUT` | `/api/v1/lan/devices/self` | Renommer cet appareil (son propre jeton) |

### Debug et mises à jour

| Méthode | Chemin | Rôle |
|---|---|---|
| `GET` | `/api/v1/telemetry/{section}` | Une section brute du flux (`vehicle`, `actor`, `weapons`, `game`…) |
| `GET` | `/api/v1/raw?path=…` | Valeurs brutes à des chemins du schéma (1 à 40 `path`) : `ok` avec la valeur (valeur par défaut proto3 si non envoyée), `missing` ou `unknown`. Droit `read.telemetry` plus celui de la section. Depuis le contrat 1.18.0 |
| `GET` | `/api/v1/debug` | Tout ce que le jeu envoie, fusionné avec le schéma, plus le journal des actions |
| `POST` | `/api/v1/debug/recording` | Démarrer l'enregistrement des trames brutes (10 000 au plus) |
| `DELETE` | `/api/v1/debug/recording` | Arrêter et télécharger l'enregistrement |
| `DELETE` | `/api/v1/debug/actions` | Vider le journal des actions |
| `GET` | `/api/v1/update` | État de la vérification de version |
| `PUT` | `/api/v1/update` | Activer ou couper la vérification quotidienne |
| `POST` | `/api/v1/update/check` | Vérifier maintenant |

## Exemples

Les résultats ci-dessous viennent d'un jeu de test. Les valeurs changent avec ta partie.
Remplace `<JETON>` par ton jeton.

### Lire l'état

```bash
curl -H "Authorization: Bearer <JETON>" http://127.0.0.1:8743/api/v1/status
```

```json
{"app":"sc-telemetry-web","version":"0.3.15","telemetry":"live","character":"spawned","schema":"5.0.202.22326 PTU (build 13260598)","actions":"available"}
```

### Lire le train d'atterrissage

```bash
curl -H "Authorization: Bearer <JETON>" http://127.0.0.1:8743/api/v1/ship/functions/gear
```

```json
{"id":"gear","name":"Landing gear","label":"Gear","state":"on","word":"DEPLOYED","words":{"on":"DEPLOYED","off":"RETRACTED"}}
```

`state` vaut `on`, `off`, `moving-on`, `moving-off`, `unavailable` (le vaisseau n'a pas la fonction) ou `unknown` (pas de donnée fiable).

### Allumer les phares

```bash
curl -X POST -H "Authorization: Bearer <JETON>" -H "Content-Type: application/json" -d "{\"mode\": \"on\"}" http://127.0.0.1:8743/api/v1/ship/functions/lights/press
```

```json
{"decision":"sent","action":"v_lights_on","ok":true}
```

### Déclencher une action

```bash
curl -X POST -H "Authorization: Bearer <JETON>" http://127.0.0.1:8743/api/v1/actions/emote_wave/trigger
```

```json
{"ok":true}
```

### Lire les performances du jeu

```bash
curl -H "Authorization: Bearer <JETON>" http://127.0.0.1:8743/api/v1/game
```

```json
{"available":true,"state":"in_game","label":"In game","menuOpen":false,"mode":"SC_Default","perf":{"fps":51.9,"frameMs":17.2,"gpuMs":12.3,"vramUsedMb":9600,"vramBudgetMb":11468,"pingMs":38,"serverFps":22,"shard":"EUW-01 #034"}}
```

L'objet `perf` est raccourci ici.

## Événements en temps réel

`GET /api/v1/events` garde la connexion ouverte et envoie des Server-Sent Events.
Utilise-le plutôt que d'interroger l'API en boucle.

```bash
curl -N "http://127.0.0.1:8743/api/v1/events?t=<JETON>"
```

```text
event: status
data: {"app":"sc-telemetry-web","version":"0.3.15","telemetry":"live","character":"spawned","schema":"5.0.202.22326 PTU (build 13260598)","actions":"available"}

event: views
data: {"views":[…]}
```

| Événement | Quand | Contenu |
|---|---|---|
| `status` | À la connexion, puis à chaque changement | Même objet que `GET /api/v1/status` |
| `state` | Quand une valeur change, 4 fois par seconde au plus | `vitals`, `ship`, `character`, `shipStatus`, `game`, `morse` |
| `views` | À la connexion, puis à chaque création, enregistrement ou suppression d'une vue | Même objet que `GET /api/v1/views` |

Le serveur envoie un commentaire `: ping` toutes les 15 secondes.

Dans un navigateur :

```js
const events = new EventSource("http://127.0.0.1:8743/api/v1/events?t=<JETON>");
events.addEventListener("state", (e) => console.log(JSON.parse(e.data).vitals));
```

## Pages de plugin

Un plugin qui a sa propre page web l'affiche dans un onglet 🧩, dans un cadre totalement isolé (sandbox sans `allow-same-origin`, origine opaque) servi par l'appli en `/plugin-pages/{id}/{billet}/`.

- **Son port** : écris `"page": {}` dans `plugin.json` et l'appli choisit un port libre à chaque lancement, donné dans la variable d'environnement `SC_TELEMETRY_PAGE_PORT` (depuis le contrat 1.16.0) : deux plugins ne se disputent jamais un port. Un port fixe (`"page": { "port": 8811 }`) marche toujours et est donné dans la même variable ; la fenêtre Plugins prévient quand deux plugins déclarent le même. Ouvre ce port sur `127.0.0.1`, puis annonce-le par `POST /api/v1/plugins/self/page` `{"port": <port>}` avec le jeton du plugin.
- **Sa place** : une page qui sert seulement à régler le plugin écrit `"page": { "tab": "settings" }` (depuis le contrat 1.24.0). Elle va dans l'onglet commun **Réglages des plugins**, avec les autres, au lieu d'avoir son onglet. Le joueur peut choisir l'autre place dans la fenêtre Plugins. Une appli plus ancienne ignore `tab` : n'augmente pas `contract` pour ça.
- **Son overlay** : un plugin qui dessine sa propre page transparente écrit `"overlay": { "port": 8815, "path": "/overlay.html", "width": 320, "height": 320 }` (depuis le contrat 1.25.0). L'appli la liste avec ses overlays si le joueur l'accepte (`overlay` de `POST /api/v1/plugins/{id}/enable`). Le plugin sert lui-même cette page sur `127.0.0.1`, sans jeton : elle ne doit donc rien contenir de privé. Une appli plus ancienne ignore `overlay`.

- Les boutons envoient leurs commandes par `POST _sct/cmd` (`{ "command", "args" }`) ; l'appli les vérifie d'après `commands` dans `plugin.json`. Sa vérification préalable (`OPTIONS`) est toujours accordée au cadre : un refus reste donc lisible, `403 ticket_invalid` (billet terminé, par exemple après un redémarrage de l'appli) ou `503 page_unavailable` (plugin arrêté, page retirée).
- Sur `403 ticket_invalid`, la page peut demander un nouveau billet à l'appli : `window.parent.postMessage({ type: "sct.renew" }, "*")`. L'appli ne l'accepte que d'un de ses cadres de plugin, au plus une fois toutes les 10 secondes par plugin, et recharge le cadre avec un nouveau billet, comme le bouton ↻ Recharger.
- L'appli envoie au cadre sa **langue et son thème** par `postMessage`, à chaque chargement du cadre et à chaque fois que le joueur change le thème, l'accent ou la langue :

```json
{ "type": "sct.host", "lang": "fr", "theme": { "scheme": "dark", "colors": { "bg": "#0a0d11", "accent": "#e2b84a" } } }
```

| Champ | Valeur |
|---|---|
| `lang` | `fr` ou `en` : la langue de l'appli sur cet appareil |
| `theme.scheme` | `light` pour un thème clair, sinon `dark` |
| `theme.colors` | Couleurs `#rrggbb` en minuscules parmi `bg`, `panel`, `card`, `line`, `text`, `muted`, `accent` (l'accent choisi), `ok`, `warn`, `bad` ; une couleur qui ne s'écrit pas ainsi est omise |

Le message ne contient ni jeton ni état. Son origine cible est `"*"`, la seule qu'accepte un cadre d'origine opaque. Côté page, ne l'accepte que si `event.source === window.parent`, `event.origin === location.origin` et `type === "sct.host"`, et ne garde que les couleurs qui suivent `^#[0-9a-f]{6}$` ; ignore tout autre message.

Recommandation aux auteurs : affiche la page dans la langue de l'appli si le plugin la propose, sinon en anglais, sinon dans sa seule langue. Suis les couleurs de l'appli, sauf si le joueur a choisi un autre thème dans les réglages du plugin.

## Interroger un plugin depuis un autre outil

Depuis le contrat 1.17.0, un autre outil (un jeton externe, un autre plugin, l'appli) peut demander quelque chose à un plugin, par une seule porte choisie par l'appli. Un plugin ne crée jamais de route.

**Côté plugin.** Marque les commandes que d'autres outils peuvent appeler avec `"external": true` dans `plugin.json`, avec une `description` facultative (une ligne, 120 caractères, affichée telle quelle) :

```json
"commands": {
  "mining.estimate": { "args": { "rock": "string", "mass": "number" }, "external": true, "description": "Estime la valeur d'un rocher" },
  "page.refresh": { "args": {} }
}
```

- Une commande sans `external` reste réservée à sa page. Un plugin sans page peut déclarer `commands` si toutes sont `external`.
- L'appel arrive sur le flux d'événements du plugin (il lui faut `read.events`) : `plugin.call` `{ "id", "command", "args", "from": { "kind": "external" | "plugin" | "app", "name": "VoiceAttack" } }`. `from` est écrit par l'appli, jamais par l'appelant. Réponds par `POST /api/v1/plugins/self/reply` `{ "id", "result" }` ou `{ "id", "error" }`, comme pour une commande de page. La réponse fait 64 Ko au plus.
- La fenêtre d'activation montre ces commandes. Rien ne s'ouvre tant que le joueur n'a pas coché « Interroger <nom> » pour un jeton ou un autre plugin ; les appelants agissent alors avec les droits du plugin.

**Côté appelant.** `POST /api/v1/plugins/{id}/call/{command}` avec les arguments comme corps (un objet JSON, 4 Ko au plus), depuis le PC seulement. Un appareil appairé n'appelle jamais (`403 pc_only`).

- Un jeton doit avoir le droit `plugins.<id>` (`can["plugins.rockcalc"]` dans `GET /api/v1/access/me`). Aucun niveau ne le donne : le joueur le coche un par un. La case suffit, quels que soient les niveaux : le plugin répond avec ses propres droits, donc ne coche que des plugins à qui tu confies ce qu'ils peuvent faire.
- `GET /api/v1/plugins/calls` liste les plugins que cet appelant peut interroger, avec leurs commandes `external` (nom, arguments, description) et s'ils sont en marche.

| Code | Corps | Quand |
|---|---|---|
| 200 | `{ "result": … }` | le plugin a répondu (64 Ko au plus, sinon 502 `reply_too_big`) |
| 422 | `{ "error": "command_failed", "reason": "…" }` | le plugin a répondu une erreur |
| 400 | `bad_arguments` | arguments manquants, en trop ou du mauvais type ; `self_call` : un plugin qui s'appelle lui-même |
| 404 | `unknown_command` | plugin inconnu, commande inconnue, commande **non `external`**, ou **pas le droit `plugins.<id>`** (même réponse : un jeton ne peut savoir ni quels plugins sont installés, ni leurs commandes de page ; sur le PC, l'historique note `access_denied` avec la raison `right`) |
| 429 | `too_many_pending` | déjà 20 appels en attente pour ce plugin |
| 503 | `plugin_not_running` / `plugin_not_listening` | arrêté, ou son flux d'événements n'est pas ouvert |
| 504 | `plugin_timeout` | pas de réponse en 10 s |

Les journaux ne gardent jamais les arguments ni la réponse : celui de l'appelant montre la route et son code, celui du plugin appelé « Appelé par VoiceAttack : mining.estimate (200) ».

## Actions sensibles

L'API envoie les actions sensibles comme les autres, sans confirmation : autodestruction, éjection, sortie d'urgence, coupure de la puissance générale, déverrouillage des portes.
Vérifie le nom de l'action avant de l'appeler.

## Versions

- Le contrat suit le versionnage sémantique. Une version mineure ajoute des champs ou des points d'accès et n'en retire aucun.
- Lis `info.version` dans `/api/v1/openapi.json` pour savoir quel contrat l'appli sert.
- Les changements sont listés dans les [notes de version](../../CHANGELOG.fr.md).
