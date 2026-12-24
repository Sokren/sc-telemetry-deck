# Our API next to CIG's API

**EN** English · 🇫🇷 [Français](api-comparison.fr.md) · [Web app API](web-app-api.md) · [Game API](game-telemetry-api.md)

Each value of CIG's Telemetry API, and what it is called in the app's API. The app shows this page with a menu and a search: **⚙ Options › Help › Our API next to CIG's**.

## In short

Out of the 179 values that CIG describes in its frame, 128 are in our formatted routes. The other 51 can be read as they are, under their CIG name, through our raw routes.

To find a value, search for its CIG name or ours on this page (Ctrl+F). The tables follow the order of CIG's frame.

|  | CIG's API | SC Telemetry Deck's API |
| --- | --- | --- |
| Role | The game sends its raw state | The app reads CIG's API and serves it ready to display |
| Version compared | SDK 5.0, package `sc.game.telemetry.v1` | Contract 1.25.0, the one of app 0.5.6 |
| Address | `127.0.0.1:2942` | `http://127.0.0.1:8743` |
| Protocol | gRPC, binary, `.proto` files needed | HTTP and JSON, OpenAPI contract |
| Access key | The game's passphrase, `authorization: Bearer …` | A token of the app, `Authorization: Bearer …`, with rights for each token |
| Real time | `TelemetryStream`, 20 frames per second | `GET /api/v1/events`, at most 4 messages per second, only when a value changes |
| Single read | None, you have to open the stream | One route per subject (`/character`, `/ship/status`, `/game`…) |
| Actions | `ListTriggerableActions`, `TriggerGameAction` | `GET /api/v1/actions`, `POST /api/v1/actions/{name}/trigger` |
| Language | Names in the language of the game | Texts in English, French with `?lang=fr` |

The most direct bridge is our raw route, which takes CIG's paths without translating them:

```bash
curl -H "Authorization: Bearer <TOKEN>" "http://127.0.0.1:8743/api/v1/raw?path=vehicle.state.name&path=vehicle.state.flight.instruments.speed"
```

`<TOKEN>` is your token of the app. For a whole section, lists included, use `GET /api/v1/telemetry/{section}`, for example `/api/v1/telemetry/weapons`.

## The same moment on both sides

A landed Prospector, pilot seated: on the left what the game sent, on the right what our code makes of it. The frame is a real capture from November 21, 2026 (5.0 PTU).

| Value | CIG sends | We return |
| --- | --- | --- |
| Model | `class_name: "MISC_Prospector"` | `name: "Prospector"`, `model.manufacturerShort: "MISC"` |
| Landing gear | `gear: VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED` | `gear` : `state: "on"`, `word: "DEPLOYED"` |
| Lights | nothing (off) | `lights` : `state: "off"`, `word: "OFF"` |
| Coupling | `ifcs_coupled: {enabled: true, active: true}` | `decoupled` : `state: "off"`, `word: "COUPLED"` |
| Engines | nothing (`engines` is false) | `power_engines` : `state: "off"` |
| Shields | `level: 1`, `faces: [1]` | `percent: 100`, `faces: [{id: "front", percent: 100}]` |
| Shield warning light | `shld: ANNUNCIATOR_STATE_MINOR_ON` | `shld` : `state: "minor"`, `flashing: false` |
| Radar altitude | `radar_altitude: 4.433704` | `text: "4"`, `unit: "m"` |
| Master mode | `mode: VEHICLE_MASTER_MODE_SCM` | `masterMode: "scm"` |
| Decoys | `type: COUNTERMEASURE_TYPE_DECOY, amount: 48` | `decoys` : `text: "48"`, `percent: 100` |
| Thirst | `thirst: {current: 39.57986, max: 100}` | `thirst` : `text: "39"`, `current: 39.58`, `max: 100`, `percent: 39.6`, `level: "warn"` |
| Heart rate | `heart_rate: 60.800385` | `heart_rate` : `text: "61"`, `unit: "bpm"` |
| Breathable air | `breathable_atmosphere: true` | `breathable` : `value: true`, `text: "Yes"` |

## What always changes

These rules apply to all the tables that follow.

| Subject | CIG | Ours |
| --- | --- | --- |
| Names | `snake_case` : `crime_stat` | `camelCase` for fields: `crimeStat`; `snake_case` for identifiers: `heart_rate` |
| Proportions | From 0 to 1 | From 0 to 100 (`percent`) |
| Gauges | `current` and `max` | The same `current` and `max`, plus `percent` on the full scale. If the game lowers `max`, `cap` gives that ceiling as a percentage |
| Yes or no | `true`, `false` | `state: "on"` or `"off"`, word `ON` or `OFF` |
| Flight setting turned off | An empty object: `ifcs_g_safe: {}` | `state: "off"`, word `OFF` |
| Named state | `ifcs_coupled`, `gimbals_locked`, `DEPLOYED`… | The same word in `word`: `COUPLED`, `LOCKED`, `DEPLOYED`… |
| Enumerations | `ACTOR_LOCOMOTION_STATE_SEATED` | `seated`, plus a label: `Seated` |
| Numbers without a gauge (speed, heading, heart rate…) | Exact number | Rounded text (`text`) and unit; the exact number is in `/api/v1/raw` |
| Value that is 0, `false` or empty | Not sent (rule of Protocol Buffers) | Always present |
| Missing value | Section or `optional` field absent | `available: false`, `null` or `text: "—"` |
| Silent section | Nothing comes | Cleared after 3 seconds |
| Not seated in a ship | No `vehicle` section | `ship/status` answers `available: false`, each function `unknown` |
| Warning colour | None | `level`: `ok`, `warn`, `bad` or `none` |

In the tables, **raw** means: no formatted field on our side, read it through `/api/v1/raw` or `/api/v1/telemetry/{section}`.

## Character (`actor`)

Our side: `GET /api/v1/character` for the whole character, `GET /api/v1/vitals` and `GET /api/v1/vitals/{id}` for the vitals alone.

### Vitals (`actor.vitals`, `actor.environment`)

| CIG field | Type and unit | Our vital | Good to know |
| --- | --- | --- | --- |
| `vitals.health` | Gauge | `health` | Serious injury, `current: 80` and `max: 80`: we say `percent: 80`, `cap: 80`, not 100% |
| `vitals.oxygen` | Gauge, from 0 to 1 | `oxygen` | `percent` from 0 to 100, `cap` if the max drops |
| `vitals.hunger` | Gauge | `hunger` | `percent`, `cap` if the max drops. Goes down with time |
| `vitals.thirst` | Gauge | `thirst` | `percent`, `cap` if the max drops. Goes down with time |
| `vitals.body_temperature` | Gauge, °C | `body_temperature` | `current` and `max` kept as they are |
| `vitals.heart_rate` | float, beats per minute | `heart_rate` | Rounded text, `bpm` |
| `vitals.gravity` | float, G | `gravity` | 2 decimals |
| `vitals.pressure` | float, atmospheres | `pressure` | 2 decimals, no unit |
| `vitals.intoxication_level` | int32, from 0 to 3 | `intoxication` | `step` keeps the number; `text` says Sober, Mild, Intoxicated or Overdose |
| `environment.external_temperature` | float, °C | `external_temperature` | Rounded text |
| `environment.ambient_radiation_rate` | float | `radiation` | Same value, another name |
| `environment.breathable_atmosphere` | bool | `breathable` | `value` keeps the boolean |
| `state.uec_balance` | int64, aUEC | `balance` | Stored with the vitals; `amount` is the exact amount, `text` is shortened (12.3k) |

### Situation (`actor.state`)

| CIG field | Type | Field of `/character` | Good to know |
| --- | --- | --- | --- |
| `locomotion` | enum | `locomotion` | `on_foot`, `eva`, `seated` or `unknown` |
| `crew_role` | enum | `crewRole` | `pilot`, `gunner`, `crew` or `none` |
| `seat_name` | string | `seat` | Technical name; `seatLabel` makes a readable word from it |
| `operator_mode` | enum, optional | `mode` | Same modes, in lower case: `flight`, `mining`, `salvage`… |
| `player_name` | string | `playerName` | `null` if empty |
| `crime_stat` | uint32 | `crimeStat` |  |
| `location.hierarchy[]` | list of `{id, display_name}` | `location[]`, `place` | Names only; `place` is the most precise one; `id` is used if the name is missing |
| `location.jurisdiction` | `{id, display_name}`, optional | `jurisdiction` | The name only |
| `location.armistice_zone` | bool | `armistice` | `null` when the location is not sent |

### Tracked mission (`actor.state.tracked_contract`)

CIG sends `details` only once per `revision`. Our app keeps the last one received, so `mission` stays filled.

| CIG field | Type | Field of `/character` |
| --- | --- | --- |
| `revision` | uint32 | raw, used inside the app |
| `details.contract_id` | string | raw |
| `details.title` | string | `mission.title` |
| `details.giver_name` | string | `mission.giver` |
| `details.current_objective.text` | string | `mission.objective` |
| `details.objectives_completed` | uint32 | `mission.done` |
| `details.objectives_total` | uint32 | `mission.total` |
| `details.ends_at_unix_ms` | int64, optional | `mission.endsAt` |

## Ship (`vehicle.state`)

Our side: `GET /api/v1/ship/status`. The instruments are a list (`instruments[]`), each with `id`, `label`, `text`, `unit`, `level` and sometimes `percent`.

### Identity and general state

| CIG field | Type | Our side | Good to know |
| --- | --- | --- | --- |
| `name` | string | raw | Name shown by the game; our `name` comes from `class_name` |
| `class_name` | string | `name`, `model.code`, `model.manufacturer`, `model.name` | `ANVL_Arrow` gives “Anvil Aerospace” and “Arrow” |
| `manufacturer` | string | raw | Our maker comes from a list of codes built into the app |
| `type` | enum | `model.type` | `spaceship`, `ground`, `gravlev`, `boat` |
| `health` | float from 0 to 1, optional | instrument `hull` | For CIG: state of all the components, Maelstrom damage included. We call it “Hull” |
| `master_mode.mode` | enum | `masterMode`, function `master_nav` | `nav`, `scm`, `stealth` |
| `master_mode.spooled` | bool | raw | False while the mode is changing |
| `flight.state.is_landed` | bool | `landed` |  |

### Instruments (`flight.instruments`)

| CIG field | Type and unit | Our instrument | Good to know |
| --- | --- | --- | --- |
| `speed` | float, m/s | `speed` |  |
| `vertical_speed_indicator` | float, m/s | `vertical_speed` | Sign shown: `+11`, `−16` |
| `radar_altitude` | float, m | `radar_altitude` | Above the ground; `—` when it does not apply |
| `altitude` | float, m, optional | raw | Above sea level |
| `heading` | float, degrees | `heading` |  |
| `hydrogen_fuel` | float from 0 to 1 | `hydrogen` | An empty tank and a missing value both give `—` |
| `quantum_fuel` | float from 0 to 1, optional | `quantum` | `—` if the ship has no quantum tank. This is the fuel; the travel is in `quantum`, at the root of the answer |
| `g_meter.current` | float, G | `g_force` |  |
| `g_meter.max` | float, G | raw | Highest G taken, reset by `v_ifcs_reset_gmeter_max` |
| `atmospheric_density` | float, kg/m³ | raw |  |
| `boost.reserves` | float from 0 to 1 | `boost` |  |
| `boost.critical` | bool | `level: "bad"` of `boost` |  |
| `boost.engaged` | bool | `boostEngaged` |  |
| `boost.output` | float from 0 to 1 | raw | Thrust in progress |

### Shields (`shields`)

| CIG field | Type | Our side | Good to know |
| --- | --- | --- | --- |
| `level` | float from 0 to 1 | `shields.percent`, instrument `shields` |  |
| `faces[0]` | float from 0 to 1 | `shield_front`, `shields.faces[]` | With a single face (bubble), it is still called `front` |
| `faces[1]` | float from 0 to 1 | `shield_back` |  |
| `faces[2]` | float from 0 to 1 | `shield_left` |  |
| `faces[3]` | float from 0 to 1 | `shield_right` |  |

### Quantum travel (`quantum_travel`)

| CIG field | Type and unit | Our side | Good to know |
| --- | --- | --- | --- |
| `state` | enum | `quantum.state` | `off`, `idle`, `aligning`, `traveling`, `cooldown` |
| `spool_ratio` | float from 0 to 1 | `quantum.spool` | From 0 to 100 |
| `calibration_ratio` | float from 0 to 1 | `quantum.calibration` | From 0 to 100 |
| `destination` | `{id, display_name}`, optional | `quantum.destination` | The name only |
| `eta_seconds` | float, s, optional | `quantum.etaSeconds`, `etaText` |  |
| `remaining_distance_m` | double, m, optional | `quantum.distanceM`, `distanceText` |  |

### Warning lights (`annunciators`)

The 10 identifiers are the same on both sides: `pwr`, `wpn`, `thr`, `shld`, `cool`, `qdrv`, `radr`, `prox`, `hit`, `misl`. Only the state changes form:

| CIG state (`ANNUNCIATOR_STATE_…`) | `state` | `flashing` |
| --- | --- | --- |
| `NOMINAL` | `nominal` | `false` |
| `OFF` | `off` | `false` |
| `MINOR_FLASHING` | `minor` | `true` |
| `MINOR_ON` | `minor` | `false` |
| `MAJOR_FLASHING` | `major` | `true` |
| `MAJOR_ON` | `major` | `false` |

## Ship functions

CIG gives the state on one side and the actions on the other. We join them in 25 functions: `GET /api/v1/ship/functions/{id}` reads the state, `POST /api/v1/ship/functions/{id}/press` acts.

CIG's flight settings have two booleans, `enabled` and `active`. Here is how we read them, from tests in game on December 24, 2026:

| CIG sends | Our `state` | Meaning |
| --- | --- | --- |
| `{enabled: true, active: true}` | `on` | The setting is on and acts |
| `{enabled: true}` | `on` | The setting is on but has nothing to do right now: proximity assist far from any obstacle, for example |
| `{}` (empty) | `off` | The player turned the setting off |
| Field absent, or all settings empty | `unavailable` | The ship does not have it |

Three functions have their own rule. `decoupled` is `off` when `ifcs_coupled` is active, otherwise `on`. `ifcs_core` follows `active` only. `cruise` is `off` when nothing comes.

| CIG field (under `vehicle.state`) | Our function | CIG actions: on, off, toggle |
| --- | --- | --- |
| `flight.state.gear` | `gear` | `v_deploy_landing_system`, `v_retract_landing_system`, `v_toggle_landing_system` |
| `flight.state.vtol` | `vtol` | `v_vtol_on`, `v_vtol_off`, `v_vtol_toggle` |
| `flight.state.transformation` | `transform` | `v_transform_deploy`, `v_transform_retract`, `v_transform_cycle` |
| `lights_enabled` | `lights` | `v_lights_on`, `v_lights_off`, `v_lights` |
| `flight.settings.ifcs_coupled` | `decoupled` (**reversed**) | `v_ifcs_vector_decoupling_toggle`; the game ignores `_on` and `_off` |
| `flight.settings.ifcs_g_safe` | `gsafe` | `v_ifcs_gsafe_on`, `v_ifcs_gsafe_off`, `v_ifcs_toggle_gforce_safety` |
| `flight.settings.ifcs_cruise_mode` | `cruise` | None, read only |
| `flight.settings.ifcs_proximity_assist` | `proximity` | `v_ifcs_proximity_assist_on`, `_off`, `_toggle` |
| `flight.settings.ifcs_esp` | `esp` | Read only on our side: the game ignores `v_ifcs_toggle_esp` |
| `flight.settings.ifcs_speed_limiter` | `speed_limiter` | `v_ifcs_speed_limiter_on`, `_off`, `_toggle` |
| `flight.settings.ifcs_gravity_compensation` | `gravity_comp` | `v_ifcs_gravity_compensation_on`, `_off`, `_toggle` |
| `flight.settings.ifcs_stability` | `stability` | Read only on our side: the game ignores `v_ifcs_stability_on`, `_off` and `_toggle` |
| `flight.settings.ifcs_wind_compensation` | `wind_comp` | `v_ifcs_wind_compensation_on`, `_off`, `_toggle` |
| `flight.settings.ifcs_core` | `ifcs_core` | `v_ifcs_core_on`, `_off`, `_toggle` |
| `flight.settings.advanced_hud_enabled_scm`, `advanced_hud_enabled_nav` | `advanced_hud`, for the current mode | `v_flight_advanced_hud_on`, `_off`, `_toggle` |
| `flight.settings.flight_light_amplification` | `night_vision` | `v_light_amplification_on`, `_off`, `_toggle` |
| `master_mode.mode` | `master_nav` (`on` = NAV, `off` = SCM or stealth, read it in `word`) | `v_master_mode_set_nav`, `v_master_mode_set_scm`, `v_master_mode_cycle` |
| `power.powerplants` | `power_main` | `v_power_set_on`, `v_power_set_off`, `v_power_toggle` |
| `power.engines` | `power_engines` | `v_power_set_thrusters_on`, `_off`, `v_power_toggle_thrusters` |
| `power.weapons` | `power_weapons` | `v_power_set_weapons_on`, `_off`, `v_power_toggle_weapons` |
| `power.shield_generators` | `power_shields` | `v_power_set_shields_on`, `_off`, `v_power_toggle_shields` |
| `doors.open_state` | `doors_closed` (`on` = closed) | `v_close_all_doors`, `v_open_all_doors`, `v_toggle_all_doors` |
| `doors.lock_state` | `doors_locked` (`on` = locked) | `v_lock_all_doors`, `v_unlock_all_doors`, `v_toggle_all_doorlocks` |
| `weapons.settings.gimbals_locked` | `gimbals` (`on` = locked) | `v_weapon_gimbals_state_set_locked`, `_set_unlocked`, `_toggle` |
| `weapons.settings.staggered_fire` | `staggered_fire` | `v_weapon_staggered_fire_on`, `_off`, `_toggle` |

A read-only function has `readOnly: true`. Pressing it answers `409`, with `code: "no_command"`.

The landing gear, the VTOL and the transformation go through four states:

| CIG state (`VEHICLE_COMPONENT_DEPLOYMENT_STATE_…`) | Our `state` |
| --- | --- |
| `DEPLOYED` | `on` |
| `RETRACTED` | `off` |
| `DEPLOYING` | `moving-on` |
| `RETRACTING` | `moving-off` |
| Field absent (the ship has none) | `unavailable` |

These CIG settings and circuits have no function on our side, they are raw:

| CIG field (under `vehicle.state`) | Meaning |
| --- | --- |
| `flight.settings.ifcs_proximity_assist_landing` | Proximity assist, only with the landing gear out |
| `flight.settings.ifcs_command_behaviour` | The controls hold the attitude |
| `flight.settings.ifcs_spacebreak_enables_boost` | The space brake also starts the boost |
| `flight.settings.ifcs_g_safe_disabled_by_boost` | The boost turns G-Safe off |
| `flight.settings.advanced_hud_labels` | More labels on the HUD |
| `flight.settings.course_prediction` | Predicted course on the HUD (large ships) |
| `power.coolers` | Coolers |
| `power.life_support` | Life support |
| `power.gravity_generators` | Gravity generators |
| `power.sensors` | Radar and sensors |
| `power.shield_emitters` | Shield emitters |

## Weapons (`weapons`)

Our side: instruments of `GET /api/v1/ship/status`.

| CIG field | Type | Our side | Good to know |
| --- | --- | --- | --- |
| `preset_index` | uint32 | `weapon_group` | Shown if the group has no name; 0 becomes “All” |
| `preset_name` | string | `weapon_group` |  |
| `weapons[].ready_to_fire` | bool | `weapons_ready` | A count: `2 / 2` |
| `weapons[].name` | string | raw |  |
| `weapons[].is_powered` | bool | raw |  |
| `weapons[].contained_in_preset` | bool | raw |  |
| `countermeasures[]` of type `DECOY` | uint32 (`amount`) | `decoys` | Decoys; `percent` compares with the largest stock seen, because CIG does not give the maximum |
| `countermeasures[]` of type `NOISE` | uint32 (`amount`) | `noise` | Noise, same rule |
| `settings.gimbals_locked` | bool | instrument and function `gimbals` |  |
| `settings.staggered_fire` | bool | function `staggered_fire` |  |
| `settings.fallback_convergence_distance` | bool | raw | Fallback convergence without a target |
| `settings.magnified_ui` | bool | raw | Larger display |
| `settings.precision_lines` | bool | raw | Aiming lines |
| `settings.use_lag_pips` | bool | raw | Lag aiming pips |
| `settings.use_single_pips` | bool | raw | A single pip for all the weapons |
| `settings.use_fading_pips` | bool | raw | Pips that fade |

The raw fields of `weapons[]` are read through `/api/v1/telemetry/weapons`: `/api/v1/raw` does not accept lists.

## Game and performance (`game`)

Our side: `GET /api/v1/game`. CIG fills `debug` only with the game option **Game Telemetry Debug Info**, once per second. Without it, `perf` is `null`.

| CIG field | Type and unit | Our side |
| --- | --- | --- |
| `state` | enum | `state` : `front_end`, `loading`, `in_game` |
| `menu_open` | bool | `menuOpen` |
| `game_mode` | string | `mode` |
| `debug.fps` | float | `perf.fps` |
| `debug.frame_time_ms` | float, ms | `perf.frameMs` |
| `debug.main_thread_ms` | float, ms | `perf.mainMs` |
| `debug.render_thread_ms` | float, ms | `perf.renderMs` |
| `debug.gpu_ms` | float, ms, optional | `perf.gpuMs` |
| `debug.vram.used_mb` | uint32, MiB | `perf.vramUsedMb` |
| `debug.vram.budget_mb` | uint32, MiB | `perf.vramBudgetMb` |
| `debug.network.ping_ms` | float, ms | `perf.pingMs` |
| `debug.network.packet_loss_percent` | float, % | `perf.lossPercent` |
| `debug.network.bits_per_second_in` | uint32, bit/s | `perf.inBps` |
| `debug.network.bits_per_second_out` | uint32, bit/s | `perf.outBps` |
| `debug.server.fps` | float | `perf.serverFps` |
| `debug.server.max_frame_time_ms` | float, ms | `perf.serverMaxMs` |
| `debug.server.min_frame_time_ms` | float, ms | raw |
| `debug.server.hitch_count` | uint32 | `perf.hitches` |
| `debug.shard_name` | string, optional | `perf.shard` (the identifier if the name is missing) |
| `debug.shard_id` | string, optional | `perf.shardId`, and `channel`: `live`, `ptu` or `other` |
| `debug.universe_time_unix_ms` | int64, ms | raw |

## Events (`events`)

CIG sends one-off events. We turn them into a lasting state, `condition`, in `GET /api/v1/character`, with the health as a fallback if an event is missing.

| CIG event (`GAME_EVENT_TYPE_…`) | Our `condition` |
| --- | --- |
| `ACTOR_SPAWN`, `ACTOR_RESPAWN` | `alive` |
| `ACTOR_DOWNED` | `downed` |
| `ACTOR_DEAD` | `dead` |
| `ACTOR_ENTER_SEAT`, `ACTOR_LEAVE_SEAT` | Not used; `locomotion` tells whether you are seated |

## The rest of the frame

These sections have no formatted route on our side.

| CIG field | Type | Meaning | Our side |
| --- | --- | --- | --- |
| `header.sequence` | uint64 | Frame number; if it stops moving, the stream is frozen | raw |
| `header.game_time_unix_ms` | int64, ms | Game time, synchronised with the server | raw |
| `turret.light_amplification` | bool | Night vision of the turret | raw |
| `force_feedback.angular`, `linear` | `resistance` and `damping` on x, y and z | Force in the stick | raw, not filled by CIG yet |
| `force_feedback.gunfire` | float from 0 to 1 | Weapon recoil | raw, not filled by CIG yet |
| `force_feedback.stick_shaker` | float from 0 to 1 | Warning vibration | raw, not filled by CIG yet |

## Actions

The action names are the same on both sides. Only the way to ask for them changes.

| Subject | CIG | Ours |
| --- | --- | --- |
| List | `ListTriggerableActions` : `action_name`, `category`, `holdable` | `GET /api/v1/actions`: `groups[]`, with `name`, `label` and `holdable` |
| Trigger | `TriggerGameAction` with `action_name` | `POST /api/v1/actions/{name}/trigger` |
| Hold a key | `hold_ms`, 10 seconds at most | The same `hold_ms`, in the body of the request: `{"hold_ms": 1500}`. Outside 0 to 10,000, the answer is `400`. Example: `v_invoke_ping` held sends a charged ping |
| Success | `TRIGGER_GAME_ACTION_STATUS_OK` | `{"ok": true}` |
| Refused by the game | A status and `message` | HTTP code `502`, with the CIG status copied in `reason` |
| Protection | The game option **Game Telemetry Actions** | The same option, plus the rights of the token (`403`) and a confirmation on phones (`428`) |

### Refusal statuses

You find these names in `reason`, after `TRIGGER_GAME_ACTION_STATUS_`.

| Status | Meaning |
| --- | --- |
| `UNKNOWN_ACTION` | The action does not exist |
| `MAP_INACTIVE` | Not available in your situation, for example a ship action on foot |
| `RATE_LIMITED` | Same action sent too fast, or a hold still in progress |
| `FAILED` | The game refused |
| `HOLD_NOT_ALLOWED` | `hold_ms` sent for an action that cannot be held |
| `FILTERED` | Blocked for now: cutscene, menu, unconscious pilot |

### Commands the game ignores

The game answers `TRIGGER_GAME_ACTION_STATUS_OK` to these commands, but nothing changes. Tried in game on version 5.0 LIVE, on December 24, 2026.

| CIG action | What we do |
| --- | --- |
| `v_ifcs_vector_decoupling_on`, `v_ifcs_vector_decoupling_off` | The function `decoupled` sends `v_ifcs_vector_decoupling_toggle`, which works |
| `v_ifcs_toggle_esp` | The function `esp` is read only: change ESP in the game, the state follows |
| `v_ifcs_stability_on`, `v_ifcs_stability_off`, `v_ifcs_stability_toggle` | The function `stability` is read only |

`POST /api/v1/actions/{name}/trigger` still sends these actions if you ask for them by name.

### The 191 actions

List of game version 5.0.205.33738 LIVE. An asterisk marks the 5 actions that can be held.

| Category | Count | Actions |
| --- | --- | --- |
| `lights_controller` | 3 | `v_lights`, `v_lights_off`, `v_lights_on` |
| `player` | 5 | `mobiglas`, `toggle_flashlight`, `v_starmap`, `visor_wipe`, `toggleEquipHelmet` |
| `player_choice` | 1 | `pc_pit_inventory` |
| `player_emotes` | 34 | `emote_` followed by: agree, angry, atease, attention, blah, bored, bow, burp, cheer, chicken, clap, come, cry, dance, disagree, failure, flex, flirt, gasp, gloat, greet, laugh, launch, point, rude, salute, sit, sleep, smell, taunt, threaten, wait, wave, whistle |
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

## What we add

These values and services do not exist in CIG's API. The app computes them or provides them itself.

| Our side | Where | Where it comes from |
| --- | --- | --- |
| `condition`: alive, downed, dead | `/character` | Game events, then health |
| `seatLabel`: “Co-pilot”, “Turret”… | `/character` | Words recognised in `seat_name` |
| `cap`: lowered maximum, as a percentage | `/vitals` | `max` of the gauge, compared with the full scale |
| `shields.recharging`, `down`, `weakest` | `/ship/status` | Change of the level and comparison of the faces |
| `percent` of decoys and noise | `/ship/status` | Largest stock seen on this model |
| `channel`: LIVE, PTU or other | `/game` | Start of `shard_id` |
| `level`: warning colour | Vitals and instruments | Thresholds of the app |
| Safe press `on`, `off`, `toggle` | `/ship/functions/{id}/press` | Reads the state before acting, sends nothing if it is already done |
| Morse | `/morse` | Flashlight or ship lights |
| Views | `/views` | Screens built in the app |
| Changed tabs of the app | `/views/tabs/{tab}` | Your version of a tab: `character`, `quick`, `rpg`, `ship` or `instrument` |
| Overlays over the game and in OBS | `/overlays` | Cards, views and plugin pages, with their place, width and background |
| Pause of an external access | `/access` | 5 refused calls in 10 minutes; `stopped.reason` is `refused` |
| Tokens, devices, plugins | `/access`, `/lan`, `/plugins` | Access management of the app |

All these paths start with `/api/v1`.

## New in contract 1.25.0

Contract 1.25.0 is the one of app 0.5.6. App 0.5.5 has contract 1.24.0 and does not have these changes.

### What changes in the answers

| Subject | Before (0.5.5) | Contract 1.25.0 |
| --- | --- | --- |
| Language | The browser's | English, French with `?lang=fr` |
| State words | `UP`, `DOWN`, `FREE`… | CIG's own: `RETRACTED`, `DEPLOYED`, `UNLOCKED`… |
| Gauges | `percent` alone, `cap` for health | CIG's `current` and `max` too, and `cap` also for oxygen, hunger and thirst |
| Ship without a quantum tank | `quantum` at `0 %`, in red | `quantum` at `—`, like hydrogen |
| Stealth mode | `master_nav` answers `unknown` | `state: "off"`, `word: "STEALTH"`; a press goes to NAV |
| Flight setting turned off | `unavailable` | `off`, and a press turns it back on |
| Setting on, but waiting | `off` | `on` |
| Coupling | Sends `_on` or `_off`, which the game ignores | Sends the toggle, which works |
| ESP and stability | A press sends an ignored command | Read only: `readOnly: true` |
| Last view | Cannot be deleted (`409 last_view`) | Can be deleted |

### New routes and new fields

| Method | Path | Role |
| --- | --- | --- |
| `POST` | `/api/v1/actions/{name}/trigger` | New field `hold_ms`, as in CIG's API |
| `GET` | `/api/v1/overlays` | What can be shown over the game or in OBS |
| `PUT` | `/api/v1/overlays` | Place (`placing`), hide all (`hidden`), display options (`look`) |
| `PUT` | `/api/v1/overlays/{id}` | One overlay: `on`, `x`, `y`, `width`, `opacity`, `captured`, `hide` |
| `GET` | `/api/v1/overlays/page?id=…` | What the page of an overlay follows |
| `POST` | `/api/v1/overlays/start` | Start the overlay program, optional |
| `POST` | `/api/v1/overlays/program` | Sign of life of the overlay program |
| `PUT` | `/api/v1/views/tabs/{tab}` | Replace a tab of the app with your version |
| `DELETE` | `/api/v1/views/tabs/{tab}` | Put the original tab back |
| `GET` | `/api/v1/views` | New field `tabs`: the changed tabs |

The overlay routes need the admin token and only work on the PC. Only `/api/v1/overlays/page` also accepts the read-only key found in the address of an overlay.

## Sources

- CIG: [Telemetry API guide](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/) and [API reference, SDK 5.0](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/sc-game-telemetry-v1/), read on December 22, 2026. CIG says that this API can change from one game version to the next.
- Ours: [sc-telemetry-deck repository](https://github.com/Sokren/sc-telemetry-deck), contract 1.25.0 of version 0.5.6, files `src/web/openapi.json` and `schema/sc_extrait.proto`, read on December 24, 2026. List of actions: game 5.0.205.33738 LIVE (build 13468618).
- Unofficial pages, made by SC Telemetry Deck. Star Citizen and its Telemetry API belong to Cloud Imperium Games (CIG), which has neither reviewed nor approved them.
- Method: our code ran on a test frame in which each CIG field changed in turn. A field is called “raw” when none of our formatted answers moved.
