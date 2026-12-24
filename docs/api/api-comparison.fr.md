# Notre API face à l’API de CIG

🇫🇷 Français · **EN** [English](api-comparison.md) · [API de l’appli web](web-app-api.fr.md) · [API du jeu](game-telemetry-api.fr.md)

Chaque donnée de la Telemetry API de CIG, et son équivalent dans l’API de l’appli. L’appli montre cette page avec un menu et une recherche : **⚙ Options › Aide › Notre API face à celle de CIG**.

## L’essentiel

Sur les 179 valeurs que CIG décrit dans sa trame, 128 se retrouvent dans nos routes mises en forme. Les 51 autres restent lisibles telles quelles, sous leur nom CIG, par nos routes brutes.

Pour retrouver une donnée, cherche son nom CIG ou le nôtre dans cette page (Ctrl+F). Les tableaux suivent l’ordre de la trame de CIG.

|  | API de CIG | API de SC Telemetry Deck |
| --- | --- | --- |
| Rôle | Le jeu envoie son état brut | L’appli lit celle de CIG et la sert prête à afficher |
| Version comparée | SDK 5.0, package `sc.game.telemetry.v1` | Contrat 1.25.0, celui de l’appli 0.5.6 |
| Adresse | `127.0.0.1:2942` | `http://127.0.0.1:8743` |
| Protocole | gRPC, binaire, fichiers `.proto` nécessaires | HTTP et JSON, contrat OpenAPI |
| Clé d’accès | Passphrase du jeu, `authorization: Bearer …` | Jeton de l’appli, `Authorization: Bearer …`, avec des droits par jeton |
| Temps réel | `TelemetryStream`, 20 trames par seconde | `GET /api/v1/events`, 4 envois par seconde au plus, seulement si une valeur change |
| Lecture ponctuelle | Aucune, il faut ouvrir le flux | Une route par sujet (`/character`, `/ship/status`, `/game`…) |
| Actions | `ListTriggerableActions`, `TriggerGameAction` | `GET /api/v1/actions`, `POST /api/v1/actions/{name}/trigger` |
| Langue | Noms du jeu dans la langue du jeu | Textes en anglais, français avec `?lang=fr` |

Le pont le plus direct est notre route brute, qui prend les chemins de CIG sans les traduire :

```bash
curl -H "Authorization: Bearer <JETON>" "http://127.0.0.1:8743/api/v1/raw?path=vehicle.state.name&path=vehicle.state.flight.instruments.speed"
```

`<JETON>` est ton jeton de l’appli. Pour une section entière, listes comprises, utilise `GET /api/v1/telemetry/{section}`, par exemple `/api/v1/telemetry/weapons`.

## Le même instant des deux côtés

Un Prospector posé, pilote assis : à gauche ce que le jeu a envoyé, à droite ce que notre code en fait. La trame est une vraie capture du 21 novembre 2026 (5.0 PTU).

| Donnée | CIG envoie | Nous renvoyons |
| --- | --- | --- |
| Modèle | `class_name: "MISC_Prospector"` | `name: "Prospector"`, `model.manufacturerShort: "MISC"` |
| Train | `gear: VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED` | `gear` : `state: "on"`, `word: "DEPLOYED"` |
| Phares | rien (éteints) | `lights` : `state: "off"`, `word: "OFF"` |
| Couplage | `ifcs_coupled: {enabled: true, active: true}` | `decoupled` : `state: "off"`, `word: "COUPLED"` |
| Moteurs | rien (`engines` faux) | `power_engines` : `state: "off"` |
| Boucliers | `level: 1`, `faces: [1]` | `percent: 100`, `faces: [{id: "front", percent: 100}]` |
| Voyant boucliers | `shld: ANNUNCIATOR_STATE_MINOR_ON` | `shld` : `state: "minor"`, `flashing: false` |
| Altitude radar | `radar_altitude: 4.433704` | `text: "4"`, `unit: "m"` |
| Mode maître | `mode: VEHICLE_MASTER_MODE_SCM` | `masterMode: "scm"` |
| Leurres | `type: COUNTERMEASURE_TYPE_DECOY, amount: 48` | `decoys` : `text: "48"`, `percent: 100` |
| Soif | `thirst: {current: 39.57986, max: 100}` | `thirst` : `text: "39"`, `current: 39.58`, `max: 100`, `percent: 39.6`, `level: "warn"` |
| Rythme cardiaque | `heart_rate: 60.800385` | `heart_rate` : `text: "61"`, `unit: "bpm"` |
| Air respirable | `breathable_atmosphere: true` | `breathable` : `value: true`, `text: "Yes"` |

## Ce qui change toujours

Ces règles valent pour tous les tableaux qui suivent.

| Sujet | CIG | Nous |
| --- | --- | --- |
| Écriture des noms | `snake_case` : `crime_stat` | `camelCase` pour les champs : `crimeStat` ; `snake_case` pour les identifiants : `heart_rate` |
| Proportions | De 0 à 1 | De 0 à 100 (`percent`) |
| Jauges | `current` et `max` | Les mêmes `current` et `max`, plus `percent` sur l’échelle complète. Si le jeu baisse `max`, `cap` donne ce plafond en pourcentage |
| Oui ou non | `true`, `false` | `state: "on"` ou `"off"`, mot `ON` ou `OFF` |
| Réglage de vol coupé | Un objet vide : `ifcs_g_safe: {}` | `state: "off"`, mot `OFF` |
| État nommé | `ifcs_coupled`, `gimbals_locked`, `DEPLOYED`… | Le même mot dans `word` : `COUPLED`, `LOCKED`, `DEPLOYED`… |
| Énumérations | `ACTOR_LOCOMOTION_STATE_SEATED` | `seated`, plus un libellé : `Seated` |
| Nombres sans jauge (vitesse, cap, pouls…) | Nombre exact | Texte arrondi (`text`) et unité ; le nombre exact est dans `/api/v1/raw` |
| Valeur à 0, `false` ou vide | Pas envoyée (règle de Protocol Buffers) | Toujours présente |
| Donnée absente | Section ou champ `optional` absent | `available: false`, `null` ou `text: "—"` |
| Section muette | Rien n’arrive | Effacée après 3 secondes |
| Pas assis dans un vaisseau | Pas de section `vehicle` | `ship/status` répond `available: false`, chaque fonction `unknown` |
| Couleur d’alerte | Aucune | `level` : `ok`, `warn`, `bad` ou `none` |

Dans les tableaux, **brut** veut dire : pas de champ mis en forme chez nous, à lire par `/api/v1/raw` ou `/api/v1/telemetry/{section}`.

## Personnage (`actor`)

Chez nous : `GET /api/v1/character` pour tout le personnage, `GET /api/v1/vitals` et `GET /api/v1/vitals/{id}` pour les constantes seules.

### Constantes (`actor.vitals`, `actor.environment`)

| Champ CIG | Type et unité | Constante chez nous | À savoir |
| --- | --- | --- | --- |
| `vitals.health` | Gauge | `health` | Blessure grave, `current: 80` et `max: 80` : nous disons `percent: 80`, `cap: 80`, pas 100 % |
| `vitals.oxygen` | Gauge, de 0 à 1 | `oxygen` | `percent` de 0 à 100, `cap` si le max baisse |
| `vitals.hunger` | Gauge | `hunger` | `percent`, `cap` si le max baisse. Diminue avec le temps |
| `vitals.thirst` | Gauge | `thirst` | `percent`, `cap` si le max baisse. Diminue avec le temps |
| `vitals.body_temperature` | Gauge, °C | `body_temperature` | `current` et `max` repris tels quels |
| `vitals.heart_rate` | float, battements par minute | `heart_rate` | Texte arrondi, `bpm` |
| `vitals.gravity` | float, G | `gravity` | 2 décimales |
| `vitals.pressure` | float, atmosphères | `pressure` | 2 décimales, sans unité |
| `vitals.intoxication_level` | int32, de 0 à 3 | `intoxication` | `step` garde le nombre ; `text` dit Sober, Mild, Intoxicated ou Overdose |
| `environment.external_temperature` | float, °C | `external_temperature` | Texte arrondi |
| `environment.ambient_radiation_rate` | float | `radiation` | Même donnée, autre nom |
| `environment.breathable_atmosphere` | bool | `breathable` | `value` garde le booléen |
| `state.uec_balance` | int64, aUEC | `balance` | Rangé avec les constantes ; `amount` est le montant exact, `text` est abrégé (12.3k) |

### Situation (`actor.state`)

| Champ CIG | Type | Champ de `/character` | À savoir |
| --- | --- | --- | --- |
| `locomotion` | enum | `locomotion` | `on_foot`, `eva`, `seated` ou `unknown` |
| `crew_role` | enum | `crewRole` | `pilot`, `gunner`, `crew` ou `none` |
| `seat_name` | string | `seat` | Nom technique ; `seatLabel` en tire un mot lisible |
| `operator_mode` | enum, optional | `mode` | Mêmes modes, en minuscules : `flight`, `mining`, `salvage`… |
| `player_name` | string | `playerName` | `null` si vide |
| `crime_stat` | uint32 | `crimeStat` |  |
| `location.hierarchy[]` | liste de `{id, display_name}` | `location[]`, `place` | Noms seulement ; `place` est le plus précis ; `id` sert si le nom manque |
| `location.jurisdiction` | `{id, display_name}`, optional | `jurisdiction` | Le nom seulement |
| `location.armistice_zone` | bool | `armistice` | `null` quand le lieu n’est pas envoyé |

### Mission suivie (`actor.state.tracked_contract`)

CIG envoie `details` une seule fois par `revision`. Notre appli garde le dernier reçu : `mission` reste donc remplie.

| Champ CIG | Type | Champ de `/character` |
| --- | --- | --- |
| `revision` | uint32 | brut, l’appli s’en sert en interne |
| `details.contract_id` | string | brut |
| `details.title` | string | `mission.title` |
| `details.giver_name` | string | `mission.giver` |
| `details.current_objective.text` | string | `mission.objective` |
| `details.objectives_completed` | uint32 | `mission.done` |
| `details.objectives_total` | uint32 | `mission.total` |
| `details.ends_at_unix_ms` | int64, optional | `mission.endsAt` |

## Vaisseau (`vehicle.state`)

Chez nous : `GET /api/v1/ship/status`. Les instruments sont une liste (`instruments[]`), chacun avec `id`, `label`, `text`, `unit`, `level` et parfois `percent`.

### Identité et état général

| Champ CIG | Type | Chez nous | À savoir |
| --- | --- | --- | --- |
| `name` | string | brut | Nom affiché par le jeu ; notre `name` vient de `class_name` |
| `class_name` | string | `name`, `model.code`, `model.manufacturer`, `model.name` | `ANVL_Arrow` donne « Anvil Aerospace » et « Arrow » |
| `manufacturer` | string | brut | Notre constructeur vient d’une liste de codes intégrée à l’appli |
| `type` | enum | `model.type` | `spaceship`, `ground`, `gravlev`, `boat` |
| `health` | float de 0 à 1, optional | instrument `hull` | Chez CIG : état de tous les composants, dégâts Maelstrom compris. Nous l’appelons « Hull » |
| `master_mode.mode` | enum | `masterMode`, fonction `master_nav` | `nav`, `scm`, `stealth` |
| `master_mode.spooled` | bool | brut | Faux pendant le changement de mode |
| `flight.state.is_landed` | bool | `landed` |  |

### Instruments (`flight.instruments`)

| Champ CIG | Type et unité | Instrument chez nous | À savoir |
| --- | --- | --- | --- |
| `speed` | float, m/s | `speed` |  |
| `vertical_speed_indicator` | float, m/s | `vertical_speed` | Signe affiché : `+11`, `−16` |
| `radar_altitude` | float, m | `radar_altitude` | Au-dessus du sol ; `—` quand elle ne s’applique pas |
| `altitude` | float, m, optional | brut | Au-dessus du niveau de la mer |
| `heading` | float, degrés | `heading` |  |
| `hydrogen_fuel` | float de 0 à 1 | `hydrogen` | Réservoir vide et donnée absente donnent tous deux `—` |
| `quantum_fuel` | float de 0 à 1, optional | `quantum` | `—` si le vaisseau n’a pas de réservoir quantique. C’est le carburant ; le saut est dans `quantum`, à la racine de la réponse |
| `g_meter.current` | float, G | `g_force` |  |
| `g_meter.max` | float, G | brut | Pic subi, remis à zéro par `v_ifcs_reset_gmeter_max` |
| `atmospheric_density` | float, kg/m³ | brut |  |
| `boost.reserves` | float de 0 à 1 | `boost` |  |
| `boost.critical` | bool | `level: "bad"` de `boost` |  |
| `boost.engaged` | bool | `boostEngaged` |  |
| `boost.output` | float de 0 à 1 | brut | Poussée en cours |

### Boucliers (`shields`)

| Champ CIG | Type | Chez nous | À savoir |
| --- | --- | --- | --- |
| `level` | float de 0 à 1 | `shields.percent`, instrument `shields` |  |
| `faces[0]` | float de 0 à 1 | `shield_front`, `shields.faces[]` | Avec une seule face (bulle), elle s’appelle quand même `front` |
| `faces[1]` | float de 0 à 1 | `shield_back` |  |
| `faces[2]` | float de 0 à 1 | `shield_left` |  |
| `faces[3]` | float de 0 à 1 | `shield_right` |  |

### Saut quantique (`quantum_travel`)

| Champ CIG | Type et unité | Chez nous | À savoir |
| --- | --- | --- | --- |
| `state` | enum | `quantum.state` | `off`, `idle`, `aligning`, `traveling`, `cooldown` |
| `spool_ratio` | float de 0 à 1 | `quantum.spool` | De 0 à 100 |
| `calibration_ratio` | float de 0 à 1 | `quantum.calibration` | De 0 à 100 |
| `destination` | `{id, display_name}`, optional | `quantum.destination` | Le nom seulement |
| `eta_seconds` | float, s, optional | `quantum.etaSeconds`, `etaText` |  |
| `remaining_distance_m` | double, m, optional | `quantum.distanceM`, `distanceText` |  |

### Voyants (`annunciators`)

Les 10 identifiants sont les mêmes des deux côtés : `pwr`, `wpn`, `thr`, `shld`, `cool`, `qdrv`, `radr`, `prox`, `hit`, `misl`. Seul l’état change de forme :

| État CIG (`ANNUNCIATOR_STATE_…`) | `state` | `flashing` |
| --- | --- | --- |
| `NOMINAL` | `nominal` | `false` |
| `OFF` | `off` | `false` |
| `MINOR_FLASHING` | `minor` | `true` |
| `MINOR_ON` | `minor` | `false` |
| `MAJOR_FLASHING` | `major` | `true` |
| `MAJOR_ON` | `major` | `false` |

## Fonctions du vaisseau

CIG donne l’état d’un côté et les actions de l’autre. Nous réunissons les deux en 25 fonctions : `GET /api/v1/ship/functions/{id}` lit l’état, `POST /api/v1/ship/functions/{id}/press` agit.

Les réglages de vol de CIG ont deux booléens, `enabled` et `active`. Voici comment nous les lisons, d’après des essais en jeu le 24 décembre 2026 :

| CIG envoie | `state` chez nous | Sens |
| --- | --- | --- |
| `{enabled: true, active: true}` | `on` | Le réglage est activé et agit |
| `{enabled: true}` | `on` | Le réglage est activé, mais n’a rien à faire pour l’instant : l’aide de proximité loin de tout obstacle, par exemple |
| `{}` (vide) | `off` | Le joueur a coupé le réglage |
| Champ absent, ou tous les réglages vides | `unavailable` | Le vaisseau ne l’a pas |

Trois fonctions ont leur propre règle. `decoupled` est `off` quand `ifcs_coupled` est actif, sinon `on`. `ifcs_core` suit `active` seulement. `cruise` est `off` quand rien n’arrive.

| Champ CIG (sous `vehicle.state`) | Fonction chez nous | Actions CIG : marche, arrêt, bascule |
| --- | --- | --- |
| `flight.state.gear` | `gear` | `v_deploy_landing_system`, `v_retract_landing_system`, `v_toggle_landing_system` |
| `flight.state.vtol` | `vtol` | `v_vtol_on`, `v_vtol_off`, `v_vtol_toggle` |
| `flight.state.transformation` | `transform` | `v_transform_deploy`, `v_transform_retract`, `v_transform_cycle` |
| `lights_enabled` | `lights` | `v_lights_on`, `v_lights_off`, `v_lights` |
| `flight.settings.ifcs_coupled` | `decoupled` (**sens inversé**) | `v_ifcs_vector_decoupling_toggle` ; `_on` et `_off` sont ignorées par le jeu |
| `flight.settings.ifcs_g_safe` | `gsafe` | `v_ifcs_gsafe_on`, `v_ifcs_gsafe_off`, `v_ifcs_toggle_gforce_safety` |
| `flight.settings.ifcs_cruise_mode` | `cruise` | Aucune, lecture seule |
| `flight.settings.ifcs_proximity_assist` | `proximity` | `v_ifcs_proximity_assist_on`, `_off`, `_toggle` |
| `flight.settings.ifcs_esp` | `esp` | Lecture seule chez nous : `v_ifcs_toggle_esp` est ignorée par le jeu |
| `flight.settings.ifcs_speed_limiter` | `speed_limiter` | `v_ifcs_speed_limiter_on`, `_off`, `_toggle` |
| `flight.settings.ifcs_gravity_compensation` | `gravity_comp` | `v_ifcs_gravity_compensation_on`, `_off`, `_toggle` |
| `flight.settings.ifcs_stability` | `stability` | Lecture seule chez nous : `v_ifcs_stability_on`, `_off` et `_toggle` sont ignorées par le jeu |
| `flight.settings.ifcs_wind_compensation` | `wind_comp` | `v_ifcs_wind_compensation_on`, `_off`, `_toggle` |
| `flight.settings.ifcs_core` | `ifcs_core` | `v_ifcs_core_on`, `_off`, `_toggle` |
| `flight.settings.advanced_hud_enabled_scm`, `advanced_hud_enabled_nav` | `advanced_hud`, selon le mode en cours | `v_flight_advanced_hud_on`, `_off`, `_toggle` |
| `flight.settings.flight_light_amplification` | `night_vision` | `v_light_amplification_on`, `_off`, `_toggle` |
| `master_mode.mode` | `master_nav` (`on` = NAV, `off` = SCM ou furtif, à lire dans `word`) | `v_master_mode_set_nav`, `v_master_mode_set_scm`, `v_master_mode_cycle` |
| `power.powerplants` | `power_main` | `v_power_set_on`, `v_power_set_off`, `v_power_toggle` |
| `power.engines` | `power_engines` | `v_power_set_thrusters_on`, `_off`, `v_power_toggle_thrusters` |
| `power.weapons` | `power_weapons` | `v_power_set_weapons_on`, `_off`, `v_power_toggle_weapons` |
| `power.shield_generators` | `power_shields` | `v_power_set_shields_on`, `_off`, `v_power_toggle_shields` |
| `doors.open_state` | `doors_closed` (`on` = fermées) | `v_close_all_doors`, `v_open_all_doors`, `v_toggle_all_doors` |
| `doors.lock_state` | `doors_locked` (`on` = verrouillées) | `v_lock_all_doors`, `v_unlock_all_doors`, `v_toggle_all_doorlocks` |
| `weapons.settings.gimbals_locked` | `gimbals` (`on` = verrouillés) | `v_weapon_gimbals_state_set_locked`, `_set_unlocked`, `_toggle` |
| `weapons.settings.staggered_fire` | `staggered_fire` | `v_weapon_staggered_fire_on`, `_off`, `_toggle` |

Une fonction en lecture seule porte `readOnly: true`. Un appui dessus répond `409`, avec `code: "no_command"`.

Le train, le VTOL et la transformation passent par quatre états :

| État CIG (`VEHICLE_COMPONENT_DEPLOYMENT_STATE_…`) | `state` chez nous |
| --- | --- |
| `DEPLOYED` | `on` |
| `RETRACTED` | `off` |
| `DEPLOYING` | `moving-on` |
| `RETRACTING` | `moving-off` |
| Champ absent (le vaisseau n’en a pas) | `unavailable` |

Ces réglages et circuits de CIG n’ont pas de fonction chez nous, ils sont bruts :

| Champ CIG (sous `vehicle.state`) | Sens |
| --- | --- |
| `flight.settings.ifcs_proximity_assist_landing` | Aide de proximité, train sorti seulement |
| `flight.settings.ifcs_command_behaviour` | Les gouvernes gardent l’assiette |
| `flight.settings.ifcs_spacebreak_enables_boost` | Le frein spatial lance aussi le boost |
| `flight.settings.ifcs_g_safe_disabled_by_boost` | Le boost coupe G-Safe |
| `flight.settings.advanced_hud_labels` | Étiquettes en plus sur le HUD |
| `flight.settings.course_prediction` | Trajectoire prévue sur le HUD (grands vaisseaux) |
| `power.coolers` | Refroidisseurs |
| `power.life_support` | Support de vie |
| `power.gravity_generators` | Générateurs de gravité |
| `power.sensors` | Radar et capteurs |
| `power.shield_emitters` | Émetteurs de boucliers |

## Armes (`weapons`)

Chez nous : des instruments de `GET /api/v1/ship/status`.

| Champ CIG | Type | Chez nous | À savoir |
| --- | --- | --- | --- |
| `preset_index` | uint32 | `weapon_group` | Affiché si le groupe n’a pas de nom ; 0 devient « All » |
| `preset_name` | string | `weapon_group` |  |
| `weapons[].ready_to_fire` | bool | `weapons_ready` | Un compte : `2 / 2` |
| `weapons[].name` | string | brut |  |
| `weapons[].is_powered` | bool | brut |  |
| `weapons[].contained_in_preset` | bool | brut |  |
| `countermeasures[]` de type `DECOY` | uint32 (`amount`) | `decoys` | Leurres ; `percent` se compare au plus grand stock vu, car CIG ne donne pas le maximum |
| `countermeasures[]` de type `NOISE` | uint32 (`amount`) | `noise` | Brouilleurs, même règle |
| `settings.gimbals_locked` | bool | instrument et fonction `gimbals` |  |
| `settings.staggered_fire` | bool | fonction `staggered_fire` |  |
| `settings.fallback_convergence_distance` | bool | brut | Convergence de secours sans cible |
| `settings.magnified_ui` | bool | brut | Affichage agrandi |
| `settings.precision_lines` | bool | brut | Lignes de visée |
| `settings.use_lag_pips` | bool | brut | Repères de visée en retard |
| `settings.use_single_pips` | bool | brut | Un seul repère pour toutes les armes |
| `settings.use_fading_pips` | bool | brut | Repères qui s’estompent |

Les champs bruts de `weapons[]` se lisent par `/api/v1/telemetry/weapons` : `/api/v1/raw` n’accepte pas les listes.

## Jeu et performances (`game`)

Chez nous : `GET /api/v1/game`. CIG remplit `debug` seulement avec l’option du jeu **Game Telemetry Debug Info**, une fois par seconde. Sans elle, `perf` vaut `null`.

| Champ CIG | Type et unité | Chez nous |
| --- | --- | --- |
| `state` | enum | `state` : `front_end`, `loading`, `in_game` |
| `menu_open` | bool | `menuOpen` |
| `game_mode` | string | `mode` |
| `debug.fps` | float | `perf.fps` |
| `debug.frame_time_ms` | float, ms | `perf.frameMs` |
| `debug.main_thread_ms` | float, ms | `perf.mainMs` |
| `debug.render_thread_ms` | float, ms | `perf.renderMs` |
| `debug.gpu_ms` | float, ms, optional | `perf.gpuMs` |
| `debug.vram.used_mb` | uint32, Mio | `perf.vramUsedMb` |
| `debug.vram.budget_mb` | uint32, Mio | `perf.vramBudgetMb` |
| `debug.network.ping_ms` | float, ms | `perf.pingMs` |
| `debug.network.packet_loss_percent` | float, % | `perf.lossPercent` |
| `debug.network.bits_per_second_in` | uint32, bit/s | `perf.inBps` |
| `debug.network.bits_per_second_out` | uint32, bit/s | `perf.outBps` |
| `debug.server.fps` | float | `perf.serverFps` |
| `debug.server.max_frame_time_ms` | float, ms | `perf.serverMaxMs` |
| `debug.server.min_frame_time_ms` | float, ms | brut |
| `debug.server.hitch_count` | uint32 | `perf.hitches` |
| `debug.shard_name` | string, optional | `perf.shard` (l’identifiant si le nom manque) |
| `debug.shard_id` | string, optional | `perf.shardId`, et `channel` : `live`, `ptu` ou `other` |
| `debug.universe_time_unix_ms` | int64, ms | brut |

## Événements (`events`)

CIG envoie des événements ponctuels. Nous en tirons un état durable, `condition`, dans `GET /api/v1/character`, avec la santé en secours si un événement manque.

| Événement CIG (`GAME_EVENT_TYPE_…`) | `condition` chez nous |
| --- | --- |
| `ACTOR_SPAWN`, `ACTOR_RESPAWN` | `alive` |
| `ACTOR_DOWNED` | `downed` |
| `ACTOR_DEAD` | `dead` |
| `ACTOR_ENTER_SEAT`, `ACTOR_LEAVE_SEAT` | Pas repris ; `locomotion` dit si tu es assis |

## Le reste de la trame

Ces sections n’ont pas de route mise en forme chez nous.

| Champ CIG | Type | Sens | Chez nous |
| --- | --- | --- | --- |
| `header.sequence` | uint64 | Numéro de trame ; s’il n’avance plus, le flux est figé | brut |
| `header.game_time_unix_ms` | int64, ms | Heure du jeu, synchronisée au serveur | brut |
| `turret.light_amplification` | bool | Vision nocturne de la tourelle | brut |
| `force_feedback.angular`, `linear` | `resistance` et `damping` sur x, y et z | Effort dans le manche | brut, pas encore rempli par CIG |
| `force_feedback.gunfire` | float de 0 à 1 | Recul du tir | brut, pas encore rempli par CIG |
| `force_feedback.stick_shaker` | float de 0 à 1 | Vibration d’alerte | brut, pas encore rempli par CIG |

## Actions

Les noms d’actions sont identiques des deux côtés. Seule la manière de les demander change.

| Sujet | CIG | Nous |
| --- | --- | --- |
| Lister | `ListTriggerableActions` : `action_name`, `category`, `holdable` | `GET /api/v1/actions` : `groups[]`, avec `name`, `label` et `holdable` |
| Déclencher | `TriggerGameAction` avec `action_name` | `POST /api/v1/actions/{name}/trigger` |
| Maintenir une touche | `hold_ms`, 10 secondes au plus | Le même `hold_ms`, dans le corps de la requête : `{"hold_ms": 1500}`. Hors de 0 à 10 000, réponse `400`. Exemple : `v_invoke_ping` maintenu envoie un ping chargé |
| Réponse réussie | `TRIGGER_GAME_ACTION_STATUS_OK` | `{"ok": true}` |
| Refus du jeu | Un statut et `message` | Code HTTP `502`, avec le statut CIG recopié dans `reason` |
| Protection | L’option **Game Telemetry Actions** du jeu | La même option, plus les droits du jeton (`403`) et une confirmation sur téléphone (`428`) |

### Statuts de refus

Tu retrouves ces noms dans `reason`, précédés de `TRIGGER_GAME_ACTION_STATUS_`.

| Statut | Sens |
| --- | --- |
| `UNKNOWN_ACTION` | L’action n’existe pas |
| `MAP_INACTIVE` | Pas disponible dans ta situation, par exemple une action de vaisseau à pied |
| `RATE_LIMITED` | Même action envoyée trop vite, ou maintien en cours |
| `FAILED` | Le jeu a refusé |
| `HOLD_NOT_ALLOWED` | `hold_ms` envoyé pour une action qui ne se maintient pas |
| `FILTERED` | Bloquée pour l’instant : cinématique, menu, pilote inconscient |

### Commandes que le jeu ignore

Le jeu répond `TRIGGER_GAME_ACTION_STATUS_OK` à ces commandes, mais rien ne change. Essayé en jeu sur la version 5.0 LIVE, le 24 décembre 2026.

| Action CIG | Ce que nous faisons |
| --- | --- |
| `v_ifcs_vector_decoupling_on`, `v_ifcs_vector_decoupling_off` | La fonction `decoupled` envoie `v_ifcs_vector_decoupling_toggle`, qui marche |
| `v_ifcs_toggle_esp` | La fonction `esp` est en lecture seule : change l’ESP en jeu, l’état suit |
| `v_ifcs_stability_on`, `v_ifcs_stability_off`, `v_ifcs_stability_toggle` | La fonction `stability` est en lecture seule |

`POST /api/v1/actions/{name}/trigger` envoie quand même ces actions si tu les demandes par leur nom.

### Les 191 actions

Liste du jeu 5.0.205.33738 LIVE. Un astérisque marque les 5 actions qui se maintiennent.

| Catégorie | Nombre | Actions |
| --- | --- | --- |
| `lights_controller` | 3 | `v_lights`, `v_lights_off`, `v_lights_on` |
| `player` | 5 | `mobiglas`, `toggle_flashlight`, `v_starmap`, `visor_wipe`, `toggleEquipHelmet` |
| `player_choice` | 1 | `pc_pit_inventory` |
| `player_emotes` | 34 | `emote_` suivi de : agree, angry, atease, attention, blah, bored, bow, burp, cheer, chicken, clap, come, cry, dance, disagree, failure, flex, flirt, gasp, gloat, greet, laugh, launch, point, rude, salute, sit, sleep, smell, taunt, threaten, wait, wave, whistle |
| `player_input_optical_tracking` | 7 | `foip_cyclechannel`, `foip_viewownplayer` \*, `headtrack_enabled`, `headtrack_recenter_device`, `hmd_recenter`, `hmd_theater_mode_toggle`, `hmd_toggle` |
| `seat_general` | 26 | `v_eject`, `v_emergency_exit`, `v_enter_remote_turret_1`, `v_enter_remote_turret_2`, `v_enter_remote_turret_3`, `v_light_amplification_off`, `v_light_amplification_on`, `v_light_amplification_toggle`, `v_operator_mode_cycle_back`, `v_operator_mode_cycle_forward`, `v_set_flight_mode`, `v_set_guns_mode`, `v_set_mining_mode`, `v_set_quantum_mode`, `v_set_refuel_mode`, `v_set_salvage_mode`, `v_set_scan_mode`, `v_close_all_doors`, `v_open_all_doors`, `v_toggle_all_doors`, `v_lock_all_doors`, `v_unlock_all_doors`, `v_toggle_all_doorlocks`, `v_lock_all_ports`, `v_unlock_all_ports`, `v_toggle_all_portlocks` |
| `spaceship_docking` | 1 | `v_toggle_docking_request` |
| `spaceship_general` | 2 | `v_flightready`, `v_self_destruct` |
| `spaceship_mining` | 6 | `v_jettison_volatile_cargo`, `v_mining_use_consumable1`, `v_mining_use_consumable2`, `v_mining_use_consumable3`, `v_mining_use_permanent_modifier`, `v_toggle_mining_laser_type` |
| `spaceship_movement` | 51 | `v_atc_request`, `v_atc_loading_area_request`, `v_deploy_landing_system`, `v_retract_landing_system`, `v_toggle_landing_system`, `v_flight_advanced_hud_off`, `v_flight_advanced_hud_on`, `v_flight_advanced_hud_toggle`, `v_ifcs_gsafe_off`, `v_ifcs_gsafe_on`, `v_ifcs_toggle_gforce_safety`, `v_ifcs_proximity_assist_off`, `v_ifcs_proximity_assist_on`, `v_ifcs_proximity_assist_toggle`, `v_ifcs_reset_gmeter_max`, `v_ifcs_toggle_esp`, `v_ifcs_vector_decoupling_off`, `v_ifcs_vector_decoupling_on`, `v_ifcs_vector_decoupling_toggle`, `v_ifcs_command_off`, `v_ifcs_command_on`, `v_ifcs_command_toggle`, `v_ifcs_core_off`, `v_ifcs_core_on`, `v_ifcs_core_toggle`, `v_ifcs_gravity_compensation_off`, `v_ifcs_gravity_compensation_on`, `v_ifcs_gravity_compensation_toggle`, `v_ifcs_speed_limiter_down` \*, `v_ifcs_speed_limiter_up` \*, `v_ifcs_speed_limiter_off`, `v_ifcs_speed_limiter_on`, `v_ifcs_speed_limiter_toggle`, `v_ifcs_stability_off`, `v_ifcs_stability_on`, `v_ifcs_stability_toggle`, `v_ifcs_throttle_set_normal`, `v_ifcs_throttle_set_sticky`, `v_ifcs_throttle_swap_mode`, `v_ifcs_wind_compensation_off`, `v_ifcs_wind_compensation_on`, `v_ifcs_wind_compensation_toggle`, `v_master_mode_cycle`, `v_master_mode_set_nav`, `v_master_mode_set_scm`, `v_transform_cycle`, `v_transform_deploy`, `v_transform_retract`, `v_vtol_off`, `v_vtol_on`, `v_vtol_toggle` |
| `spaceship_power` | 12 | `v_power_set_off`, `v_power_set_on`, `v_power_toggle`, `v_power_set_shields_off`, `v_power_set_shields_on`, `v_power_toggle_shields`, `v_power_set_thrusters_off`, `v_power_set_thrusters_on`, `v_power_toggle_thrusters`, `v_power_set_weapons_off`, `v_power_set_weapons_on`, `v_power_toggle_weapons` |
| `spaceship_quantum` | 1 | `v_toggle_qdrive_engagement` |
| `spaceship_radar` | 1 | `v_invoke_ping` \* |
| `spaceship_salvage` | 16 | `tractor_beam_vehicle_decrease_distance`, `tractor_beam_vehicle_increase_distance`, `v_salvage_cycle_modifiers_focused`, `v_salvage_cycle_modifiers_left`, `v_salvage_cycle_modifiers_right`, `v_salvage_cycle_modifiers_structural`, `v_salvage_decrease_beam_spacing`, `v_salvage_increase_beam_spacing`, `v_salvage_toggle_beam_spacing_axis`, `v_salvage_focus_all_heads`, `v_salvage_focus_disintegrate`, `v_salvage_focus_fracture`, `v_salvage_focus_left`, `v_salvage_focus_right`, `v_salvage_reset_gimbal`, `v_salvage_toggle_gimbal_mode` |
| `spaceship_scanning` | 3 | `v_dec_scan_focus_level`, `v_inc_scan_focus_level`, `v_scanning_trigger_scan` \* |
| `spaceship_target_hailing` | 1 | `v_target_hail` |
| `spaceship_weapons` | 21 | `v_weapon_gimbals_state_set_locked`, `v_weapon_gimbals_state_set_unlocked`, `v_weapon_gimbals_state_toggle`, `v_weapon_pip_combination_type_set_combined_weapon_group`, `v_weapon_pip_combination_type_set_single`, `v_weapon_pip_combination_type_toggle`, `v_weapon_pip_fade_off`, `v_weapon_pip_fade_on`, `v_weapon_pip_fade_toggle`, `v_weapon_pip_prec_line_off`, `v_weapon_pip_prec_line_on`, `v_weapon_pip_prec_line_toggle`, `v_weapon_pip_set_lag`, `v_weapon_pip_set_lead`, `v_weapon_pip_toggle_lead_lag`, `v_weapon_staggered_fire_off`, `v_weapon_staggered_fire_on`, `v_weapon_staggered_fire_toggle`, `v_weapon_ui_scale_off`, `v_weapon_ui_scale_on`, `v_weapon_ui_scale_toggle` |

## Ce que nous ajoutons

Ces données et services n’existent pas chez CIG. L’appli les calcule ou les fournit elle-même.

| Chez nous | Où | D’où ça vient |
| --- | --- | --- |
| `condition` : vivant, à terre, mort | `/character` | Événements du jeu, puis santé |
| `seatLabel` : « Co-pilot », « Turret »… | `/character` | Mots reconnus dans `seat_name` |
| `cap` : maximum baissé, en pourcentage | `/vitals` | `max` de la jauge, comparé à l’échelle complète |
| `shields.recharging`, `down`, `weakest` | `/ship/status` | Évolution du niveau et comparaison des faces |
| `percent` des leurres et brouilleurs | `/ship/status` | Plus grand stock vu sur ce modèle |
| `channel` : LIVE, PTU ou autre | `/game` | Début de `shard_id` |
| `level` : couleur d’alerte | Constantes et instruments | Seuils de l’appli |
| Appui sûr `on`, `off`, `toggle` | `/ship/functions/{id}/press` | Lit l’état avant d’agir, n’envoie rien si c’est déjà fait |
| Morse | `/morse` | Torche ou phares |
| Vues | `/views` | Écrans composés dans l’appli |
| Onglets de l’appli modifiés | `/views/tabs/{tab}` | Ta version d’un onglet : `character`, `quick`, `rpg`, `ship` ou `instrument` |
| Overlays par-dessus le jeu et dans OBS | `/overlays` | Cartes, vues et pages de plugins, avec leur place, leur largeur et leur fond |
| Pause d’un accès externe | `/access` | 5 appels refusés en 10 minutes ; `stopped.reason` vaut `refused` |
| Jetons, appareils, plugins | `/access`, `/lan`, `/plugins` | Gestion des accès de l’appli |

Tous ces chemins commencent par `/api/v1`.

## Nouveautés du contrat 1.25.0

Le contrat 1.25.0 est celui de l’appli 0.5.6. L’appli 0.5.5 est au contrat 1.24.0 et n’a pas ces changements.

### Ce qui change dans les réponses

| Sujet | Avant (0.5.5) | Contrat 1.25.0 |
| --- | --- | --- |
| Langue | Celle du navigateur | Anglais, français avec `?lang=fr` |
| Mots d’état | `UP`, `DOWN`, `FREE`… | Ceux de CIG : `RETRACTED`, `DEPLOYED`, `UNLOCKED`… |
| Jauges | `percent` seul, `cap` pour la santé | `current` et `max` de CIG en plus, et `cap` aussi pour l’oxygène, la faim et la soif |
| Vaisseau sans réservoir quantique | `quantum` à `0 %`, en rouge | `quantum` à `—`, comme l’hydrogène |
| Mode furtif | `master_nav` répond `unknown` | `state: "off"`, `word: "STEALTH"` ; un appui passe en NAV |
| Réglage de vol coupé | `unavailable` | `off`, et un appui le remet |
| Réglage activé, mais en attente | `off` | `on` |
| Couplage | Envoie `_on` ou `_off`, ignorées par le jeu | Envoie la bascule, qui marche |
| ESP et stabilité | Un appui envoie une commande ignorée | Lecture seule : `readOnly: true` |
| Dernière vue | Impossible à supprimer (`409 last_view`) | Suppression permise |

### Nouvelles routes et nouveaux champs

| Méthode | Chemin | Rôle |
| --- | --- | --- |
| `POST` | `/api/v1/actions/{name}/trigger` | Nouveau champ `hold_ms`, comme chez CIG |
| `GET` | `/api/v1/overlays` | Ce qui peut s’afficher par-dessus le jeu ou dans OBS |
| `PUT` | `/api/v1/overlays` | Placer (`placing`), tout cacher (`hidden`), options d’affichage (`look`) |
| `PUT` | `/api/v1/overlays/{id}` | Un overlay : `on`, `x`, `y`, `width`, `opacity`, `captured`, `hide` |
| `GET` | `/api/v1/overlays/page?id=…` | Ce que suit la page d’un overlay |
| `POST` | `/api/v1/overlays/start` | Lancer le programme d’overlay, facultatif |
| `POST` | `/api/v1/overlays/program` | Signe de vie du programme d’overlay |
| `PUT` | `/api/v1/views/tabs/{tab}` | Remplacer un onglet de l’appli par ta version |
| `DELETE` | `/api/v1/views/tabs/{tab}` | Remettre l’onglet d’origine |
| `GET` | `/api/v1/views` | Nouveau champ `tabs` : les onglets modifiés |

Les routes d’overlay demandent le jeton administrateur et ne marchent que sur le PC. Seule `/api/v1/overlays/page` accepte aussi la clé en lecture seule qui est dans l’adresse d’un overlay.

## Sources

- CIG : [guide de la Telemetry API](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/) et [référence de l’API, SDK 5.0](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/sc-game-telemetry-v1/), lus le 22 décembre 2026. CIG précise que cette API peut changer d’une version du jeu à l’autre.
- Nous : [dépôt sc-telemetry-deck](https://github.com/Sokren/sc-telemetry-deck), contrat 1.25.0 de la version 0.5.6, fichiers `src/web/openapi.json` et `schema/sc_extrait.proto`, relus le 24 décembre 2026. Liste des actions : jeu 5.0.205.33738 LIVE (build 13468618).
- Site non officiel, fait par SC Telemetry Deck. Star Citizen et sa Telemetry API appartiennent à Cloud Imperium Games (CIG), qui n’a ni relu ni validé ces pages.
- Méthode : notre code a tourné sur une trame de test où chaque champ CIG changeait tour à tour. Un champ est dit « brut » quand aucune de nos réponses mises en forme n’a bougé.
