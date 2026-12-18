# Plugins — exemples, kit et guides / examples, kit and guides

**FR** — Un plugin est un **programme** que l'appli lance sur le PC, avec tes droits. N'active que du code que tu peux
lire, d'une source que tu connais.

- Pour en écrire un : [le guide en français](GUIDE.fr.md) (démarrage, `plugin.json` et ses limites, droits, mises à
  jour, API, page, tests, dépannage, publication).
- Pour l'essayer : copie `bonjour-telemetrie` dans le dossier `plugins` de l'appli (⚙ Options → Plugins → 📂 Ouvrir le
  dossier), puis **Rescanner** et **Activer…**.
- Le kit [`kit/sct-plugin-kit.mjs`](kit/sct-plugin-kit.mjs) : un fichier, MIT, sans dépendance. Tests du kit :
  `node --test examples/plugins/kit/test/`.
- Exemples : [`bonjour-telemetrie`](bonjour-telemetrie/) (lecture seule, sans page) et
  [`page-telemetrie`](page-telemetrie/) (une page, une commande, avec le kit).

**EN** — A plugin is a **program** the app starts on the PC, with your rights. Only enable code you can read, from a
source you know.

- To write one: [the English guide](GUIDE.en.md) (getting started, `plugin.json` and its limits, rights, updates, APIs,
  page, tests, troubleshooting, publishing).
- To try it: copy `bonjour-telemetrie` into the app's `plugins` folder (⚙ Options → Plugins → 📂 Open the folder), then
  **Scan again** and **Enable…**.
- The kit [`kit/sct-plugin-kit.mjs`](kit/sct-plugin-kit.mjs): one file, MIT, no dependency. Kit tests:
  `node --test examples/plugins/kit/test/`.
- Examples: [`bonjour-telemetrie`](bonjour-telemetrie/) (read only, no page) and [`page-telemetrie`](page-telemetrie/)
  (one page, one command, with the kit).

## Licence / License

**FR** — `bonjour-telemetrie` est sous [licence MIT](bonjour-telemetrie/LICENSE) : copie-le comme point de départ,
même pour un plugin fermé, en gardant l'avis de copyright. Le kit et `page-telemetrie` sont aussi sous MIT.

**EN** — `bonjour-telemetrie` is under the [MIT License](bonjour-telemetrie/LICENSE): copy it as a starting point,
even for a closed-source plugin, keeping the copyright notice. The kit and `page-telemetrie` are MIT too.
