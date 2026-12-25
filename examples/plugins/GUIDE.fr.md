# Créer un plugin pour SC Telemetry Deck

🇫🇷 Français · [🇬🇧 English](GUIDE.en.md)

Ce guide explique comment écrire un plugin : un petit programme que l'appli lance sur le PC du joueur. Il part de
l'exemple `bonjour-telemetrie` et du kit `sct-plugin-kit.mjs`, et couvre les droits, les mises à jour, les API
disponibles, le dépannage et la publication.

## 1. Ce qu'est un plugin

Un plugin est **un programme séparé** que l'appli lance depuis le dossier `plugins/<dossier>/` à côté de l'exe :

- lancé **sans shell** : `node <script>`, `python <script>` ou un `.exe` du dossier ; rien hors du dossier ;
- reçoit cinq variables : `SC_TELEMETRY_URL`, `SC_TELEMETRY_TOKEN`, `SC_TELEMETRY_PLUGIN_DIR`,
  `SC_TELEMETRY_DATA_DIR` (le seul dossier où écrire) et `SC_TELEMETRY_PAGE_PORT` (si page) ;
- parle à l'appli **uniquement par son API HTTP**, avec le jeton dans `Authorization: Bearer …` (jamais dans l'URL) ;
- ne parle **jamais** au jeu directement (pas de gRPC sur le port 2942, pas de mémoire, pas de fichiers du jeu) ;
- peut avoir **sa propre page**, affichée dans un onglet 🧩 et, si le joueur l'autorise, sur ses tablettes ;
- ne démarre jamais seul : nouveau ou **modifié** (empreinte SHA-256 du dossier, hors `data/`), il faut que le joueur
  le réactive.

Cycle de vie : sortie avec code ≠ 0 → relance après 2 s ; **3 erreurs en 1 minute → « En échec »**, il n'est plus
relancé. Sortie avec code 0 = arrêt voulu, pas de relance.

## 2. Démarrer

1. Copie `examples/plugins/bonjour-telemetrie` (lecture seule, sans dépendance) ou `examples/plugins/page-telemetrie`
   (avec une page) comme point de départ.
2. Copie `kit/sct-plugin-kit.mjs` à côté de `main.mjs`. Le kit est un seul fichier, sans dépendance, sous licence MIT.
3. Dans `main.mjs` :

```js
import { startPlugin } from "./sct-plugin-kit.mjs";

const plugin = await startPlugin({
	contract: "1.17.0",            // le contrat minimum dont tu as besoin
	commands: {
		sum: ({ a, b }) => a + b,  // une commande : son retour est le « result »
	},
});
plugin.log("Ready.");
```

Le kit :

- vérifie l'environnement et le contrat de l'appli avant tout ; si ça ne va pas, il s'arrête avec un message précis
  (voir la section 10) ;
- lit les droits (`plugin.can("read.status")`) et les suit quand ils changent ;
- ouvre **un seul** flux d'événements, le relit avec un délai croissant (1 s → 30 s) et s'arrête sur `401` / `403` ;
- répond aux commandes de sa page (`page.command`) et aux appels d'autres outils (`plugin.call`) ;
- sert sa page sur `127.0.0.1` (fichiers seulement) et annonce son port à chaque lancement, si tu donnes `page`.

Les messages du kit sont en anglais : ils vont dans le journal du plugin.

## 3. Le fichier `plugin.json`

| Champ | Rôle |
|---|---|
| `name`, `version`, `author`, `description` | affichés dans la fenêtre Plugins (`version` au format `x.y.z`) |
| `run.exec` | `node` ou `python` (avec un script du dossier en premier argument), ou un `.exe` du dossier — jamais une ligne de commande |
| `run.args` | arguments, un par case |
| `access` | `read`, `pilot` ou `pilot_full` : le niveau **le plus bas** qui suffit (`read` d'abord ; `pilot_full` presque jamais) |
| `views` | droits sur les vues : `read`, `edit`, `create` (facultatif) |
| `rights` | droits un par un, clés de `can` (ex. `["read.status", "actions.lights_controller"]`). Le joueur en accorde une partie, jamais au-dessus de `access` |
| `contract` | version minimale du contrat d'API (sinon refus lisible `contract_too_new`) |
| `page` | `{}` pour une page (port choisi par l'appli à chaque lancement), ou `{ "port": 8811 }` pour un port fixe (1024–65535). Une page qui sert seulement à régler le plugin ajoute `"tab": "settings"` : elle va dans l'onglet commun **Réglages des plugins** (contrat 1.24.0 ; une appli plus ancienne l'ignore et lui donne son onglet). Le joueur peut choisir l'autre place |
| `overlay` | `{ "port": 8815, "path": "/overlay.html", "width": 320, "height": 320 }` : une page transparente que le plugin sert lui-même sur `127.0.0.1`, listée avec les overlays de l'appli (par-dessus le jeu, OBS). `width` × `height` : la taille pour laquelle elle est dessinée, de 50 à 2000. Contrat 1.25.0 ; une appli plus ancienne l'ignore |
| `commands` | commandes que sa page peut envoyer : `{ "nom": { "args": { "x": "number" } } }`. Avec `"external": true` (et une `description` d'une ligne), d'autres outils peuvent les appeler |
| `updates` | `{ "github": "propriétaire/dépôt" }` d'un dépôt GitHub **public** (facultatif), pour signaler les nouvelles versions |

Un plugin sans page ne peut déclarer que des commandes `external`.

**Limites** (au-delà, l'appli refuse le plugin et écrit dans son journal le champ fautif, la valeur trouvée et la limite) :

- `name` : 40 caractères ; `author` : 40 ; `description` du plugin : **200 caractères** ; `version` : 20 caractères (`x.y.z`).
- `description` d'une commande : **120 caractères, sur une seule ligne**.
- Commandes : 50 au plus, 10 arguments au plus par commande ; `run.args` : 20 entrées au plus, 200 caractères chacune.

Exemple de refus dans le journal : `description: 212 characters, maximum 200`.

## 4. Droits : demande le minimum

- Teste les droits dans `can` (`plugin.can("actions.spaceship_power")`), **jamais** le nom du niveau. Ignore les clés
  que tu ne connais pas.
- Une action dangereuse (auto-destruction, éjection, sortie d'urgence, coupure générale, portes et verrous) demande un
  droit précis : ne la demande que si ton plugin en a besoin, et dis-le dans la description.
- Un droit qui manque ne doit pas faire planter le plugin : affiche « droit manquant » et continue.
- Pour un droit de plus pendant qu'il tourne : `plugin.requestRights(["actions.spaceship_power"], "short reason")`.
  Le droit doit déjà être dans `rights` de `plugin.json`. Le joueur accepte ou refuse sur le PC ; un refus bloque une
  nouvelle demande pendant 30 minutes.

## 5. Mises à jour : bonnes pratiques

Un plugin est un programme que le joueur a relu et accepté. Chaque mise à jour doit donc rester **lisible et
prévisible** pour lui.

1. **Un numéro par publication.** `version` dans `plugin.json` change à **chaque** publication, même pour une
   correction. L'appli affiche « 1.0.0 → 1.1.0 » et demande au joueur de relire.
2. **Semantic versioning.**
   - `x.y.Z` (correctif) : une correction, sans nouveau droit ni nouvelle commande.
   - `x.Y.0` (mineur) : une fonction ou une commande en plus, aucune suppression.
   - `X.0.0` (majeur) : une commande supprimée, des arguments changés, un format de données incompatible.
3. **Ne jamais ajouter un droit en silence.** Un droit ajouté à `rights` fait arrêter le plugin à la mise à jour ; le
   joueur voit les droits **nouveaux** (badge « Ajouté dans cette version », jamais cochés d'office) et les accorde à nouveau.
   Note-le en tête des notes de version.
4. **Contrat minimum honnête.** Monte `contract` seulement quand tu utilises une route nouvelle. Teste avec le plus
   ancien contrat que tu annonces (`node --test` avec un faux serveur, comme `kit/test/`).
5. **Ne jamais effacer les données du joueur.** `data/` n'entre pas dans l'empreinte ; une mise à jour de format doit
   lire l'ancien, convertir et garder une version dans le fichier (`"format": 2`).
6. **Dépréciation en deux temps.** Une commande retirée est d'abord marquée dépréciée (log + note) pendant une version
   mineure, puis retirée en majeure. Le contrat ne retire jamais une route sans version majeure.
7. **Une release GitHub par version**, tag `vX.Y.Z`, **pas** marquée « pre-release » (l'appli ignore les
   pre-releases). Joins le zip du dossier et son **SHA-256**, plus un LISEZMOI et des notes **FR + EN**.
8. **Dépôt public.** Pour que l'appli signale les mises à jour (`updates.github`), le dépôt doit être public.
   L'appli ne télécharge ni n'installe rien : le joueur dézippe lui-même la nouvelle version.
9. **Ne compte pas sur le fait que le joueur a lu les notes.** Un message clair au démarrage (version, changement de
   droits) vaut mieux qu'un comportement qui change sans prévenir.
10. **Une bêta reste à part.** Pour tester, publie une pre-release ou un zip à part, jamais un tag `vX.Y.Z` stable.

## 6. Les API disponibles : ne suppose rien

L'appli évolue. Un plugin doit vérifier ce qu'il utilise et se dégrader proprement.

- **Le contrat** : `GET /api/v1/openapi.json` (public, sans jeton) donne `info.version`. Le kit le lit au démarrage et
  compare à ton `contract`.
- **Une route** : `plugin.hasEndpoint("GET", "/api/v1/status")` dit si l'appli la connaît. Utile pour une route d'une
  version mineure récente.
- **Les droits** : `plugin.can(...)` avant d'agir ; après un `403`, relis `GET /api/v1/access/me` (le `rev` change quand
  les droits changent).
- **Le jeu peut être absent** : le jeu fermé, le personnage pas encore apparu, la télémétrie coupée. Traite les valeurs
  absentes ou `null`. Une valeur absente n'est pas « fausse » : c'est « inconnue ».
- **Les réponses d'erreur** : `403 ticket_invalid` (page à recharger), `503 page_unavailable` ou
  `503 plugin_not_listening` (plugin arrêté ou flux fermé), `504 plugin_timeout` (pas de réponse en 10 s), `429`
  (trop d'appels en attente). Affiche le message, ne plante pas.
- **Le flux d'événements** est le seul moyen temps réel : **pas de boucle de requêtes** toutes les secondes. Le kit ne
  rouvre pas en boucle serrée (1 s → 30 s), et s'arrête sur `401` / `403`.
- **Le contrat dit ce qui existe, pas ce qui est rempli** : un champ peut être absent d'une réponse. Vérifie-le avant de
  le lire, et ne lis jamais une valeur « vide » comme une valeur réelle.

## 7. Page du plugin

- Écoute sur `127.0.0.1` **seulement**, sur le port `SC_TELEMETRY_PAGE_PORT` (le kit le fait).
- Une page **sert des fichiers**. Ses boutons envoient une commande avec `POST _sct/cmd` (`{ "command", "args" }`) ;
  l'appli la vérifie contre `commands` avant de la transmettre. La réponse est `{ "result": … }`.
- Relatif partout (`_sct/cmd`, `app.js`), jamais `/…` : la page est aussi servie vers la tablette.
- **Icône de l'onglet** : déclare-la dans la page, pas dans `plugin.json`. Par exemple
  `<link rel="icon" href="favicon.svg" type="image/svg+xml">` avec `favicon.svg` dans le dossier de la page ; sans ce
  lien, l'appli cherche `favicon.ico` à la racine. Seules les petites images sont affichées (PNG, ICO, SVG, GIF, WebP,
  JPEG, 100 Ko au maximum), et le lien doit rester relatif : un lien vers un autre site est ignoré.
  Exemple : `page-telemetrie/page/favicon.svg`.
- **Thème et langue** : l'appli les envoie par `postMessage` (`sct.host`) : `lang`, `theme.scheme` et `theme.colors`
  (`bg`, `panel`, `card`, `line`, `text`, `muted`, `accent`, `ok`, `warn`, `bad`, en `#rrggbb`). Accepte le message
  seulement si `event.source === window.parent` et `type === "sct.host"`. Ne compare pas `event.origin` à
  `location.origin` : une page sandbox a l'origine `"null"`, et le message porte l'origine de l'appli, donc la
  comparaison rejetterait tout. Garde seulement les couleurs `#rrggbb`, et range-les dans des variables CSS.
  L'exemple `page-telemetrie/page/app.js` le fait.

### Overlay du plugin

Un plugin peut aussi dessiner par-dessus le jeu (contrat 1.25.0). Il sert une page transparente, et l'appli s'occupe du
reste : la fenêtre, sa place, sa taille, les raccourcis et la visibilité dans OBS.

1. Déclare-la dans `plugin.json` : `"overlay": { "port": 8815, "path": "/overlay.html", "width": 320, "height": 320 }`.
   Le port est **fixe** : choisis-en un que les autres plugins n'utilisent pas.
1. Sers la page sur `127.0.0.1`. Avec le kit :
   `servePage("overlay", 8815).listen(8815, "127.0.0.1")`, où `overlay` est le dossier de la page.
1. Laisse le fond transparent : `html, body { margin: 0; background: transparent; overflow: hidden }`.
1. Dessine pour `width` × `height` : l'appli agrandit ou réduit toute la page quand le joueur change la taille.

À savoir :

- La souris traverse la page : ni bouton, ni lien, ni survol. Les réglages vont dans la page du plugin.
- La page n'a **aucun jeton** et ne peut pas appeler l'API. Ton plugin lit le jeu, et la page lui demande quoi afficher
  (par exemple `fetch("state.json")` sur le même port). Tout programme du PC peut lire ce port : n'y mets rien de privé.
- `servePage` ne sert que des fichiers. Pour des données, écris ton petit serveur, et refuse les demandes dont l'en-tête `Host` n'est pas `127.0.0.1:<port>` : un site web ne doit pas pouvoir la lire.
- Dans le programme d'overlay, la page ne lit que sa propre adresse : ni Internet, ni autre port, ni micro, ni caméra, ni
  clavier. Mets ses images, polices et scripts dans le plugin.
- Le son démarre sans clic dans l'overlay, comme dans OBS.
- Elle apparaît dans **Choisir les overlays**, onglet **Plugins**, si le
  joueur a coché *Proposer son overlay* en activant le plugin, et seulement quand il tourne. **Lien OBS** donne son
  adresse.
- Ajouter ou changer `overlay` change `plugin.json` : le joueur doit revoir et réactiver le plugin.

## 8. Appeler un plugin depuis un autre outil

Une commande marquée `"external": true` peut être appelée par un autre outil, si le joueur coche « Interroger <nom> ».
Le plugin la reçoit en `plugin.call` (le kit la traite comme une commande de page) et répond avec `result` ou `error`.
Le retour fait 64 Ko au plus. Ne mets jamais d'information personnelle dans un journal.

## 9. Tester avant de publier

**Les tests du kit** (`kit/test/`) utilisent un faux serveur d'appli : ils couvrent les commandes, les arrêts propres,
le refus de jeton, le contrat trop ancien et le service de page. Lance-les avec `node --test kit/test/`, et reprends
cette approche pour ton plugin.

**Une appli de test isolée**, pour ne pas toucher à ta vraie configuration. Dans PowerShell, depuis le dossier de
l'appli (source, `npm run build:web` d'abord) :

```powershell
$test = "$PWD\appli-test"
New-Item -ItemType Directory -Force "$test\appdata\SC Telemetry Deck", "$test\plugins" | Out-Null
'{"port": 8790}' | Set-Content -Encoding utf8 "$test\appdata\SC Telemetry Deck\settings.json"
$env:APPDATA = "$test\appdata"
$env:SCTD_PLUGINS_DIR = "$test\plugins"
$env:SCTD_GAME_ADDRESS = "127.0.0.1:2999"
node dist-web\server.mjs --no-open
```

Copie ton plugin dans `appli-test\plugins`, ouvre `http://127.0.0.1:8790`, puis **Rescanner** et **Activer…**.
Arrête l'appli de test avec Ctrl+C. Sa configuration reste dans `appli-test`.

Vérifie ensuite dans l'appli : la fenêtre Plugins (état, raison de refus), le journal du plugin, la page.

## 10. Dépannage

### Pourquoi mon plugin est refusé ?

Un refus apparaît sous le nom du plugin, avec la raison et un détail (le champ, la valeur, la limite). Le même
refus est écrit une fois dans le journal de l'appli (section « Où sont les journaux » ci-dessous).

| Raison | Cause | Solution |
|---|---|---|
| `folder_name` | nom de dossier non valable | lettres, chiffres, `-` et `_` seulement, 64 caractères au plus |
| `manifest_unreadable` | `plugin.json` absent ou pas du JSON valide | vérifie les virgules et les guillemets (un validateur JSON aide) |
| `manifest_invalid` | un champ est faux (type, longueur, valeur) | le détail dit lequel, ex. `description: 212 characters, maximum 200` |
| `contract_too_new` | `contract` plus récent que l'appli | baisse `contract` au minimum que tu utilises vraiment |
| `exec_invalid` | `run.exec` contient `& \| ; < > ^ " % \` $` ou un saut de ligne | un programme seul dans `run.exec` ; les arguments vont dans `run.args` |
| `exec_outside` | `run.exec` sort du dossier (chemin absolu, `..`) | mets le programme dans le dossier du plugin |
| `exec_type` | sous Windows, `run.exec` n'est pas un `.exe` (`.cmd` et `.bat` sont refusés) | utilise un `.exe`, ou `node` / `python` avec un script |
| `exec_missing` | le `.exe` n'est pas dans le dossier | vérifie le nom et que le fichier est bien livré |
| `script_missing` | `node` ou `python` sans script en premier argument, ou script absent | `run.args[0]` doit être le script du dossier, ex. `main.mjs` |
| `script_outside` | le script sort du dossier | place le script dans le dossier |
| `path_invalid` | un `:` dans un nom, ou un fichier de `data/` utilisé comme code | renomme le fichier ; ne lance jamais le code depuis `data/` |
| `node_missing` / `python_missing` | interpréteur introuvable | installe Node.js ou Python, ou fournis un `.exe` |
| `duplicate` | même identifiant dans deux dossiers | garde un seul des dossiers |
| `symlink` | un lien ou une jonction dans le dossier | supprime-le |
| `too_big` | plus de 5 000 fichiers ou 100 Mo (`data/` non compté) | allège le dossier |
| `unreadable` | un fichier ou un dossier ne peut pas être lu | vérifie les droits d'accès, et qu'aucun programme n'a le fichier ouvert |

### Problèmes à l'exécution

- **« En échec »** : 3 sorties en erreur en 1 minute. Le journal du plugin montre la sortie d'erreur ; corrige, puis
  réactive le plugin.
- **« Modifié »** : un fichier a changé depuis l'activation. Le plugin est arrêté ; réactive-le.
- **« Appli injoignable » / « App unreachable at … »** : l'appli n'est pas lancée, ou le plugin vise un autre port.
- **« Token refused »** : le plugin a été arrêté ou ses droits ont changé. Vérifie les droits dans la fenêtre Plugins.
- **« The app has contract X, this plugin needs Y »** : l'appli est trop ancienne pour ton `contract`. Mets l'appli à
  jour, ou baisse le contrat.
- **Page blanche** : ouvre la console du navigateur. Certains navigateurs intégrés bloquent les fichiers d'une page de
  plugin ; teste dans Chrome ou Edge.

### Où sont les journaux

- **Le journal du plugin** : ⚙ Options → Plugins, bouton « 📜 Journal » du plugin. La section « Sortie du programme »
  montre ce qu'il écrit (`console.log`, `console.error`) et les lignes que l'appli écrit sur lui (démarrage, refus, arrêt).
- **Le journal de l'appli** : `%APPDATA%\SC Telemetry Deck\logs\app.jsonl`. Les refus y sont écrits avec l'événement
  `plugin_refused` et la source `plugin:<dossier>`. Le dossier est l'identifiant du plugin, pas son nom affiché.

Ne mets jamais d'information personnelle dans un journal.

## 11. Publier

1. Mets à jour `version`, le LISEZMOI (FR + EN) et les notes.
2. Crée une release `vX.Y.Z` (pas en pre-release) avec le zip du dossier.
3. Ajoute le **SHA-256** du zip dans les notes : le joueur peut le vérifier.
4. Si ton plugin a `updates.github`, le dépôt doit être public.

## 12. Exemples

- `bonjour-telemetrie` : lecture seule, sans dépendance, sans page.
- `page-telemetrie` : une page, une commande, le kit.

Licence des exemples et du kit : MIT. L'appli elle-même est sous MPL 2.0.
