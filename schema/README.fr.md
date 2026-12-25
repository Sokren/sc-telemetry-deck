# Schéma de l'API

**EN** [English](README.md) · 🇫🇷 **Français**

CIG ne publie pas le `.proto`. Il est reconstruit à partir des descripteurs protobuf embarqués dans `StarCitizen.exe`.

**Version actuelle : Star Citizen 5.0.205.33738 LIVE (build 13468618)**. Le descripteur a été extrait de la 5.0.202.35026 PTU (build 13273298) le 2026-11-25 et n'a pas changé depuis. Ajouts seulement (56 champs : section `game`, `header`, saut quantique, mode, lieu, contrat suivi, CrimeStat ; `quantum_fuel`, `altitude` et `health` deviennent `optional`) ; 948 noms de commandes identiques au build 13260598. `actions.json` vient du build 5.0.205.26720 (13461600, 18 décembre 2026), le premier qui rouvre l'API locale : 191 actions (79 nouvelles, aucune retirée), dont 5 à maintenir.

Vérifié le 2026-12-20 avec Star Citizen 5.0.205.33738 LIVE (build 13468618) : `sc_extrait.desc` est identique ; la table des noms de commandes compte maintenant 1301 noms (361 nouveaux, 8 disparus), enregistrés dans `command_names.json`. Le 2026-12-22, le jeu lancé a donné les mêmes 191 actions déclenchables que `actions.json`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `sc_extrait.desc` | **Référence.** `FileDescriptorSet` binaire (`types.proto` + `api.proto`) : chargé par le plugin, les scripts de `tools/` et `grpcurl -protoset` |
| `sc_extrait.proto` | Version lisible, pour consultation (les deux fichiers concaténés : non compilable tel quel par `protoc`) |
| `actions.json` | Instantané de `ListTriggerableActions` (191 actions) : documentation et liste de secours quand le jeu est fermé ; le plugin interroge toujours le jeu d'abord |
| `command_names.json` | Table des noms de commandes lue dans `StarCitizen.exe` (1301 noms, déclenchables ou non) : référence pour repérer les commandes ajoutées par un patch |
| `schema-info.json` | Version du jeu de ce schéma (canal, build, version) : le seul endroit où l'appli la lit |

- Package : `sc.game.telemetry.v1`
- Service : `GameTelemetryService` (`TelemetryStream`, `ListTriggerableActions`, `TriggerGameAction`)

Les scripts de `tools/` cherchent `sc_extrait.desc` à côté d'eux, puis dans `schema/`.
Le plugin copie `sc_extrait.desc` et `actions.json` dans son dossier `data/` à chaque construction.

## Mettre à jour après un patch

Écrire d'abord la nouvelle version du jeu dans `schema-info.json`. L'appli et ses journaux ne la lisent que là. Mettre ensuite à jour la version actuelle ci-dessus et le build dans les deux README principaux : un test échoue tant qu'ils sont différents.

Depuis le dossier `schema/` :

```powershell
$exe = "J:\Jeux\Roberts Space Industries\StarCitizen\PTU\Bin64\StarCitizen.exe"   # adapter
Copy-Item sc_extrait.desc ancien.desc
python ..\tools\sc_extract_proto.py $exe --compare ancien.desc
Remove-Item ancien.desc
```

Repérer les nouvelles commandes (sans le jeu), puis enregistrer la nouvelle référence :

```powershell
python ..\tools\sc_actions_diff.py exe $exe --compare command_names.json
python ..\tools\sc_actions_diff.py exe $exe --save command_names.json
```

Puis, jeu lancé et perso spawné :

```powershell
python ..\tools\sc_champs_inconnus.py   # doit ne rien afficher si le schéma est complet
python ..\tools\sc_actions_diff.py live  # actions déclenchables ajoutées / retirées
python ..\tools\sc_actions_diff.py live --update   # met à jour actions.json
```

Les nouvelles actions apparaissent seules dans le plugin (la liste vient du jeu) ; ajouter leurs libellés FR / EN dans `src/catalog/labels.*.json`.

La version du jeu est dans `Game.log` (`FileVersion:` et `Build(…)`).
Vérifier les différences avec `git diff`, et nommer le commit avec la version du jeu, par ex. `schema: 5.0 PTU build 13273298`.
