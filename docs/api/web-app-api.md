# SC Telemetry Deck web app API

**EN** English · 🇫🇷 [Français](web-app-api.fr.md) · Game API: [game-telemetry-api.md](game-telemetry-api.md)

The SC Telemetry Deck web app exposes a REST API over HTTP.
It reads the game state and triggers game actions for you, so other software does not need gRPC or the game schema: stream overlays, bots, dashboards, home automation.
This page is a summary.
The full contract is the OpenAPI file that the app serves.

| Property | Value |
|---|---|
| Base URL | `http://127.0.0.1:8743` |
| Contract | OpenAPI 3, version **1.25.0** (0.5.5: 1.24.0; 0.5.4: 1.23.0; 0.5.2: 1.22.0; 0.5.1: 1.21.0; 0.4.0: 1.17.0) |
| Contract file | `GET /api/v1/openapi.json` (no token needed) |
| Interactive docs | Swagger UI at `http://127.0.0.1:8743/api/docs` |
| Format | JSON, UTF-8 |
| Language | Texts in English. Add `?lang=fr` for French (since contract 1.25.0, `Accept-Language` is not read) |
| Real time | Server-Sent Events (SSE) at `/api/v1/events` |

## Prerequisites

- The web app runs (`sc-telemetry-web-<version>.exe`, the portable zip, or `npm run start:web`).
- For game data: Star Citizen runs with the local API turned on, and your character has spawned. See [the game API](game-telemetry-api.md#enable-the-api).

## Authentication

Every endpoint except `/api/v1/openapi.json` needs a token.

| Token | Where it works | Rights |
|---|---|---|
| Admin token | This PC only | Everything |
| Device token (`sct_dev_…`) | Everywhere: one per paired tablet or phone | The page's rights, without the administration routes |
| External token (`sct_ext_…`) | This PC, or the network if its option is set | Its level, or rights chosen one by one (see below) |
| Plugin token (`sct_plg_…`) | This PC only | What the player granted the plugin: a level or rights chosen one by one, plus the allowed views |
| Overlay key (`sct_ovl_…`) | This PC only | Reading only, on the few routes an overlay page uses. It is in the address of the overlays (`?overlay=<id>&t=<KEY>`) |

- Send the token in a header: `Authorization: Bearer <TOKEN>`.
- The app stores the admin token in `%APPDATA%\SC Telemetry Deck\settings.json`, and only the hash of each device token.
- Browsers cannot add headers to `EventSource` or to a page link: pass the admin or device token as `?t=<TOKEN>` instead.
- External tokens work only in the `Authorization` header, and only on the routes their rights allow. They are created from the PC with `POST /api/v1/access/tokens`.
- The app gives a plugin token when it starts the plugin, in the `SC_TELEMETRY_TOKEN` environment variable (with `SC_TELEMETRY_URL`, and `SC_TELEMETRY_PAGE_PORT` for a plugin with a page). It is new at each start, kept in memory only, and works like an external token: in the `Authorization` header, on this PC, within its rights (`GET /api/v1/access/me`).
- Administration routes: `/api/v1/lan*`, `/api/v1/overlays*` (except `GET /api/v1/overlays/page`), `/api/v1/access/*`, `/api/v1/plugins*` (except `GET /api/v1/plugins/pages` and `POST /api/v1/plugins/{id}/page-ticket`, also used by a phone's page, and `POST /api/v1/plugins/self/page`, `POST /api/v1/plugins/self/reply` and `POST /api/v1/plugins/self/rights-request`, for the plugin's own token, and `GET /api/v1/plugins/calls` and `POST /api/v1/plugins/{id}/call/{command}`, for calling a plugin), `PUT /api/v1/update`, `POST /api/v1/update/check`. Not `POST /api/v1/lan/pair` (no token: the invitation code) nor `PUT /api/v1/lan/devices/self` (the device's own token).
- A device gets its token by pairing: ⚙ Options → Tablet / phone → **Add a device** shows a QR code (one-time link `?pair=<code>`, 2 minutes); the device's page calls `POST /api/v1/lan/pair` with the code and gets its token once. **Remove** (`DELETE /api/v1/lan/devices/{id}`) ends that token at once.
- Devices join over **HTTPS** by default (since contract 1.18.0), on the same port: TLS 1.3 with a certificate from a local authority made on this PC (1 year, limited to private addresses), or the player's own certificate. Plain HTTP can stay open as well (`"http": true` in `PUT /api/v1/lan`, at least one of the two). The PC itself (`127.0.0.1`) always stays in HTTP. `GET /ca.crt` (no token) downloads the local authority, to install on a device so the browser stops warning.
- A tool on **another machine** (external token with its network option) uses the same port. In HTTPS, give it the local authority (DER file from `/ca.crt`; convert to PEM if needed with `openssl x509 -inform der -in ca.crt -out ca.pem`): `curl --cacert ca.pem`, `NODE_EXTRA_CA_CERTS=ca.pem` for Node, `verify="ca.pem"` for Python `requests`. In plain HTTP it works only while HTTP is open; otherwise it gets a `308` to `https://`, and its token has already gone in clear. A tool on the PC itself (`127.0.0.1`) stays in HTTP and changes nothing. Updating from 0.4.0 keeps HTTP open when devices are paired or an external token is allowed on the network.
- Dangerous actions from a device follow the rule chosen in the same window: one press, a confirmation (default: `428 confirm_required` until the request is sent again with `"confirm": true`), or never (`403 dangerous_action`).

A request without a valid token gets `401`. The admin token used off the PC, or a device token on an administration route, gets `403` `{"error": "forbidden", "reason": "pc_only"}`.

### Levels of external tokens

| Level | Allows |
|---|---|
| `read` (Read) | Game state, events |
| `pilot` (Pilot) | Read, plus actions, ship functions and Morse, without the protected actions |
| `pilot_full` (Full pilot) | Pilot, plus eject, self-destruct and unlocking the ship |

A token can also have rights chosen one by one (`rights`), never above its level.
An action category added by a game patch stays closed for such a token, unless its `actions.unknown` right is set.

### Your rights

`GET /api/v1/access/me` answers every running token, whatever its level.
A stopped token, or one used off the PC without its `lan` option, is still refused.

After **5 refused calls** (`401`, `403`) within 10 minutes, the app **pauses** the external token: every call gets `403` with the reason `stopped`, until the player resumes it. A tool that gets `level` should therefore stop repeating the call. A plugin's token is never paused.

- Rights are checked on every call: read them at start, and again after a 403.
- Test the rights in `can`, not the level name. Ignore keys you do not know.
- `rev` changes when the rights change. The events stream sends it first, in an `access` event.

### More rights for a plugin

A plugin that needs a right it does not have can get it two ways. The player always accepts it in the app, on the PC.

1. **New version**: add the right to `rights` in `plugin.json`. Its files change, so the app stops it and asks the player again; the enable window marks the rights that are **new** since the last consent, never ticked by default.
2. **While it runs**: `POST /api/v1/plugins/self/rights-request` `{"rights": ["actions.spaceship_power"], "reason": "…"}` with its own token. Only rights its `plugin.json` lists and the player did not grant. Never `actions.protected` (`403 protected`: eject, self destruct and unlock are granted only in the enable window), never a right its `plugin.json` does not list (`403 not_in_manifest`).
   - `202` `{"request": "pending"}`: the player sees it in « Needs your attention » (Plugins window, and « ⚠ N to check » in the top bar) and answers on the PC. Nothing appears on tablets or phones.
   - The answer comes on the plugin's events stream: `rights.answer` `{"granted": […], "refused": […]}`. When rights are granted, the stream then closes and reopens with a new `rev`: read `GET /api/v1/access/me` again. This stream needs the `read.events` right: list it in `plugin.json` (and have it ticked), otherwise the plugin does not hear the answer and must read `GET /api/v1/access/me` from time to time to see its new rights.
   - One request at a time (`409 already_pending`); it ends when the process exits.
   - A refused right waits 30 minutes (`429 refused_recently`, `retryAfter` in seconds), or until the plugin's next version if the player chose « never » (`429 refused_until_update`). Restarting the plugin does not reset this.
   - The `reason` (one line, 140 characters) is shown to the player as written by the plugin, not checked.

### Versions and updates of a plugin

- `version` in `plugin.json`: `x.y.z`, changed at **every** release. When its files change, the Plugins window shows « 1.0.0 → 1.1.0 » (`acceptedVersion` in `GET /api/v1/plugins`) and asks the player to review it.
- `updates` (optional, since contract 1.17.0): `{ "github": "owner/repository" }`, a **public** GitHub repository. Once a day, and only while « Check for updates » is on in ⚙ Options, the app reads its releases (stable `x.y.z` tags only; drafts and pre-releases ignored). A newer version of an accepted plugin shows in « Needs your attention » with the link to its release page (`update` in `GET /api/v1/plugins`). The app never downloads or installs anything: the player unzips the new version into the plugins folder, then reviews it.
- « Ignore this version » (`POST /api/v1/plugins/{id}/skip-update` `{"version": "1.1.0"}`, PC only): no more alert for that number; the next release alerts again.
- Publish a release with a tag `vX.Y.Z` (not marked pre-release), the zip of the plugin folder and notes. A private repository cannot be read by the app.

## Network access

By default, the app listens on this PC only (`127.0.0.1`).

- ⚙ Options → Tablet / phone → **Allow access from the local network** adds one network card of the PC.
- The connection is not encrypted. Use it on a home network only.
- The administration routes answer only to the admin token on the PC itself. Other callers get `403`.

## Errors

Errors return a JSON body:

```json
{ "error": "not_found" }
```

| Code | Meaning |
|---|---|
| `400` | Invalid body or parameter |
| `401` | Token missing or wrong |
| `403` | Refused: see [Refusal codes](#refusal-codes) |
| `404` | Unknown name or ID |
| `409` | Not possible now (for example the ship lacks the function, or 10 views already exist) |
| `422` | Nothing to send (empty Morse message) |
| `502` | The game refused the action or cannot be reached |

### Refusal codes

These codes are stable: new ones may be added, none is renamed or removed.

| Status | `error` | Meaning |
|---|---|---|
| `401` | `unauthorized` | Token missing or wrong |
| `403` | `forbidden` | Not allowed, with a `reason`: `level`, `lan`, `stopped`, `view`, `pc_only`, `dangerous_action` |
| `403` | `bad_host` | `Host` header with a domain name: only localhost or an IP address is accepted |
| `403` | `lan_disabled` | Call from the local network while that access is off |

## Endpoints

### Status and game

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/status` | App version, telemetry (`live` or `no_data`), character (`spawned` or `unknown`), schema version |
| `GET` | `/api/v1/game` | Game state (`front_end`, `loading`, `in_game`), menu open, performance (FPS, GPU, video memory, ping, shard), `channel` (`live`, `ptu`, `other` from the server name, or `null`; since contract 1.18.0) |
| `GET` / `PUT` | `/api/v1/game/passphrase` | Game passphrase (5.0 PTU, game option « Game Telemetry Passphrase »): which ones are set for LIVE, PTU and the other channel (never their value), channel mode (`auto`, `live`, `ptu`, `other`) and connection state. Admin token, PC only. Since contract 1.18.0 |
| `GET` / `PUT` | `/api/v1/game/address` | Where the app finds the game: this PC (default `127.0.0.1:2942`) or a private network address (game option « Local Services Access: External »), port 1 to 65535. A change connects to the game there at once. Refused: a public address or a computer name (`400 bad_address`), an address set by `SCTD_GAME_ADDRESS` (`409 fixed_by_env`). The connection to the game is not encrypted: with the game on another PC, `GET /api/v1/game/passphrase` says `remote: true`, `auto` sends no passphrase and a chosen channel sends only its own. Admin token, from the PC only. Since contract 1.19.0 |
| `GET` | `/api/v1/schema` | Game schema: the one loaded at startup (built-in, scanned from the game or `sc_extrait.desc` next to the exe), the one saved for the next start, the previous one, the LIVE and PTU folders and the scan state. Admin token, PC only. Since contract 1.18.0 |
| `PUT` | `/api/v1/schema/folders` | LIVE and PTU install folders (the one that holds `Bin64\StarCitizen.exe`). Admin token, PC only. Since contract 1.18.0 |
| `POST` / `GET` / `DELETE` | `/api/v1/schema/scan` | Start, follow or stop a scan of `StarCitizen.exe` for its schema (`new`, `same`, `refused`, `notfound`). Never reads the game memory. Admin token, PC only. Since contract 1.18.0 |
| `POST` | `/api/v1/schema/apply` | Saves the scanned schema for the next start (restart the app to load it). Admin token, PC only. Since contract 1.18.0 |
| `POST` | `/api/v1/schema/revert` | Back to the previous schema (`previous`) or the built-in one (`builtin`), at the next start. Admin token, PC only. Since contract 1.18.0 |
| `GET` | `/api/v1/openapi.json` | This contract (public) |

### Character

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/character` | Position, crew role, condition (alive, downed, dead), mode, location, armistice zone, CrimeStat, tracked mission |
| `GET` | `/api/v1/vitals` | All vitals with text, unit, level (`ok`, `warn`, `bad`) and percent. Gauges (`health`, `oxygen`, `hunger`, `thirst`, `body_temperature`) also carry `current` and `max` as the game sends them (since contract 1.25.0) |
| `GET` | `/api/v1/vitals/{id}` | One vital (`health`, `oxygen`, `hunger`, `thirst`, `body_temperature`…) |

`percent` is on the full scale. When the game lowers a gauge's `max`, for example health after a serious injury, `cap` says how far it can come back: health at 80 with a max of 80 gives `percent: 80`, `cap: 80`, not 100 %.

### Ship

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/ship/status` | Ship card, instruments, warning lights, quantum travel, shields in detail (`shields`: faces, down, weakest face, recharging, since 1.20.0) |
| `GET` | `/api/v1/ship/functions` | The 25 ship functions and their state |
| `GET` | `/api/v1/ship/functions/{id}` | One function (`gear`, `lights`, `vtol`, `decoupled`, `master_nav`, `power_engines`…) |
| `POST` | `/api/v1/ship/functions/{id}/press` | Press a function. Body: `{"mode": "toggle" \| "on" \| "off"}` |

`press` reads the state first:

- `toggle` sends the command opposite to the state read.
- `on` and `off` send nothing when the function is already in that state (`decision: "noop"`).
- `409` when the ship lacks the function (`code: "unavailable"`) or no command fits the state read (`code: "no_command"`: unknown state with no toggle, read-only cruise control, ESP and stability).
- In stealth mode, `master_nav` is `off` with the word `STEALTH` (since contract 1.25.0): `toggle` and `on` send NAV, `off` sends SCM.
- Main power, doors and locks work both ways: turning off, opening and unlocking are sent.

### Actions

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/actions` | Actions the game accepts, grouped by category, with labels |
| `POST` | `/api/v1/actions/{name}/trigger` | Trigger one action by name (`v_lights_on`, `emote_wave`…). Optional body: `{"hold_ms": 1500}` |

`hold_ms` (since contract 1.25.0) keeps the action pressed, like the game's own field: 0 to 10,000 ms, only for actions listed with `holdable: true`. For example, `v_invoke_ping` held sends a charged ping. A value out of range gives `400 invalid_hold_ms`; the game refuses a hold on another action (`502`, `TRIGGER_GAME_ACTION_STATUS_HOLD_NOT_ALLOWED`).

### Morse

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/v1/morse` | Send a message in Morse with the flashlight or the ship lights (`202`, `409` if a message is already playing) |
| `DELETE` | `/api/v1/morse` | Stop the message |

### Views

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/keys/image` | “Stream Deck key” image of a view item (page only) |
| `GET` | `/api/v1/views` | List the views (10 at most) |
| `POST` | `/api/v1/views` | Create a view, blank or from a template (`{"template": "instrument_panel", "name": "…"}`) |
| `GET` | `/api/v1/views/templates` | View templates (`character_tab`, `quick_tab`, `rpg_tab`, `ship_tab`, `instrument_panel`, `xeneon_pilot`…), `?lang=fr` or `en` |
| `PUT` | `/api/v1/views/tabs/{tab}` | Replace a default tab (`character`, `quick`, `rpg`, `ship`, `instrument`) with your version of it |
| `DELETE` | `/api/v1/views/tabs/{tab}` | Bring the original tab back |
| `PUT` | `/api/v1/views/{id}` | Save a view |
| `DELETE` | `/api/v1/views/{id}` | Delete a view |
| `GET` | `/api/v1/views/export` | Export one view (`?id=`) or all, as JSON or as a `SCTD1:` code (`&as=code`) |
| `POST` | `/api/v1/views/import` | Import views (`?dry_run=1` for a preview) |

### Overlays

Since contract 1.25.0, on the PC only.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/overlays` | What can be shown over the game or in OBS (cards, views and their sections, plugins), with its tab, parts, address, place, width and background |
| `PUT` | `/api/v1/overlays` | Shared state: `placing`, `hidden`, `look` (display options the overlays follow) |
| `PUT` | `/api/v1/overlays/{id}` | One overlay: `on`, `x`, `y`, `width` (px), `opacity` (background, 0 to 100), `captured` (shown in screen captures too), `hide` (ids of the `parts` left out) |
| `GET` | `/api/v1/overlays/page?id=…` | What the page of an overlay needs (overlay key) |
| `POST` | `/api/v1/overlays/start` | Start the overlay program (`404 not_installed` if its folder is not next to the app) |
| `POST` | `/api/v1/overlays/program` | Sign of life of the overlay program (`{"running": true}`, every second) |

### Tablet and phone access

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/lan` | Network access settings |
| `PUT` | `/api/v1/lan` | Turn network access on or off; `https` / `http` choose how devices connect (`400 scheme_required` if both closed) |
| `POST` | `/api/v1/lan/invite` | Invite a device (one-time QR code, 2 minutes) |
| `DELETE` | `/api/v1/lan/invite` | Cancel the invitation |
| `GET` | `/api/v1/lan/qr` | QR code of the invitation, `?view=` picks the view it opens (`instrument` for the Instrument panel tab), `?scheme=http` a plain HTTP link (`409 http_closed` if HTTP is closed) |
| `PUT` | `/api/v1/lan/devices/{id}/name` | Rename a device |
| `DELETE` | `/api/v1/lan/devices/{id}` | Remove a device |
| `DELETE` | `/api/v1/lan/devices` | Remove every device |
| `POST` | `/api/v1/lan/pair` | Pair with the invitation code (no token; the device's page) |
| `PUT` | `/api/v1/lan/devices/self` | Rename this device (its own token) |

### Debug and updates

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/telemetry/{section}` | One raw stream section (`vehicle`, `actor`, `weapons`, `game`…) |
| `GET` | `/api/v1/raw?path=…` | Raw values at schema paths (1 to 40 `path`): `ok` with the value (proto3 default if not sent), `missing` or `unknown`. Right `read.telemetry` plus the section's right. Since contract 1.18.0 |
| `GET` | `/api/v1/debug` | Everything the game sends, merged with the schema, plus the action log |
| `POST` | `/api/v1/debug/recording` | Start recording raw frames (10 000 at most) |
| `DELETE` | `/api/v1/debug/recording` | Stop and download the recording |
| `DELETE` | `/api/v1/debug/actions` | Clear the action log |
| `GET` | `/api/v1/update` | Update check state |
| `PUT` | `/api/v1/update` | Turn the daily check on or off |
| `POST` | `/api/v1/update/check` | Check now |

## Examples

The outputs below come from a test game. Values change with your game.
Replace `<TOKEN>` with your token.

### Read the status

```bash
curl -H "Authorization: Bearer <TOKEN>" http://127.0.0.1:8743/api/v1/status
```

```json
{"app":"sc-telemetry-web","version":"0.3.15","telemetry":"live","character":"spawned","schema":"5.0.202.22326 PTU (build 13260598)","actions":"available"}
```

### Read the landing gear

```bash
curl -H "Authorization: Bearer <TOKEN>" http://127.0.0.1:8743/api/v1/ship/functions/gear
```

```json
{"id":"gear","name":"Landing gear","label":"Gear","state":"on","word":"DEPLOYED","words":{"on":"DEPLOYED","off":"RETRACTED"}}
```

`state` is `on`, `off`, `moving-on`, `moving-off`, `unavailable` (the ship has no such function) or `unknown` (no reliable data).

### Turn on the lights

```bash
curl -X POST -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" -d "{\"mode\": \"on\"}" http://127.0.0.1:8743/api/v1/ship/functions/lights/press
```

```json
{"decision":"sent","action":"v_lights_on","ok":true}
```

### Trigger an action

```bash
curl -X POST -H "Authorization: Bearer <TOKEN>" http://127.0.0.1:8743/api/v1/actions/emote_wave/trigger
```

```json
{"ok":true}
```

### Read the game performance

```bash
curl -H "Authorization: Bearer <TOKEN>" http://127.0.0.1:8743/api/v1/game
```

```json
{"available":true,"state":"in_game","label":"In game","menuOpen":false,"mode":"SC_Default","perf":{"fps":51.9,"frameMs":17.2,"gpuMs":12.3,"vramUsedMb":9600,"vramBudgetMb":11468,"pingMs":38,"serverFps":22,"shard":"EUW-01 #034"}}
```

The `perf` object is shortened here.

## Real-time events

`GET /api/v1/events` keeps the connection open and sends Server-Sent Events.
Use it instead of polling.

```bash
curl -N "http://127.0.0.1:8743/api/v1/events?t=<TOKEN>"
```

```text
event: status
data: {"app":"sc-telemetry-web","version":"0.3.15","telemetry":"live","character":"spawned","schema":"5.0.202.22326 PTU (build 13260598)","actions":"available"}

event: views
data: {"views":[…]}
```

| Event | When | Content |
|---|---|---|
| `status` | On connection, then when it changes | Same object as `GET /api/v1/status` |
| `state` | When a value changes, 4 per second at most | `vitals`, `ship`, `character`, `shipStatus`, `game`, `morse` |
| `views` | On connection, then when a view is created, saved or deleted | Same object as `GET /api/v1/views` |

The server sends a `: ping` comment every 15 seconds.

In a browser:

```js
const events = new EventSource("http://127.0.0.1:8743/api/v1/events?t=<TOKEN>");
events.addEventListener("state", (e) => console.log(JSON.parse(e.data).vitals));
```

## Plugin pages

A plugin with its own web page shows it in a 🧩 tab, inside a fully isolated frame (sandbox without `allow-same-origin`, opaque origin) served by the app at `/plugin-pages/{id}/{ticket}/`.

- **Its port**: write `"page": {}` in `plugin.json` and the app picks a free port at each launch, given in the `SC_TELEMETRY_PAGE_PORT` environment variable (since contract 1.16.0): two plugins never fight over a port. A fixed port (`"page": { "port": 8811 }`) still works and is given in the same variable; the Plugins window warns when two plugins declare the same one. Bind `127.0.0.1` on that port, then announce it with `POST /api/v1/plugins/self/page` `{"port": <port>}` and the plugin's token.
- **Its place**: a page only used to set the plugin up writes `"page": { "tab": "settings" }` (since contract 1.24.0). It goes in the shared **Plugin settings** tab, with the others, instead of a tab of its own. The player can choose the other place in the Plugins window. An older app ignores `tab`: do not raise `contract` for it.
- **Its overlay**: a plugin that draws a see-through page of its own writes `"overlay": { "port": 8815, "path": "/overlay.html", "width": 320, "height": 320 }` (since contract 1.25.0). The app lists it with its overlays if the player accepts it (`overlay` of `POST /api/v1/plugins/{id}/enable`). The plugin serves this page itself on `127.0.0.1`, without a token, so it must hold nothing private. An older app ignores `overlay`.

- Buttons send commands with `POST _sct/cmd` (`{ "command", "args" }`); the app checks them against `commands` in `plugin.json`. Its preflight (`OPTIONS`) is always granted to the frame, so a refusal stays readable: `403 ticket_invalid` (ticket ended, for instance after a restart of the app) or `503 page_unavailable` (plugin stopped, page withdrawn).
- On `403 ticket_invalid`, the page can ask the app for a new ticket: `window.parent.postMessage({ type: "sct.renew" }, "*")`. The app accepts it only from one of its plugin frames, at most once every 10 seconds per plugin, and reloads the frame with a new ticket, like the ↻ Reload button.
- The app sends the frame its **language and theme** with `postMessage`, on each load of the frame and whenever the player changes the theme, the accent or the language:

```json
{ "type": "sct.host", "lang": "fr", "theme": { "scheme": "dark", "colors": { "bg": "#0a0d11", "accent": "#e2b84a" } } }
```

| Field | Value |
|---|---|
| `lang` | `fr` or `en`: the app's language on this device |
| `theme.scheme` | `light` for a light theme, otherwise `dark` |
| `theme.colors` | Lowercase `#rrggbb` colors among `bg`, `panel`, `card`, `line`, `text`, `muted`, `accent` (the chosen accent), `ok`, `warn`, `bad`; a color that cannot be given this way is left out |

The message holds no token and no state. Its target origin is `"*"`, the only one an opaque frame accepts. On the page side, accept it only when `event.source === window.parent`, `event.origin === location.origin` and `type === "sct.host"`, and keep only colors matching `^#[0-9a-f]{6}$`; ignore any other message.

Recommendation to authors: show the page in the app's language when the plugin offers it, otherwise in English, otherwise in its only language. Follow the app's colors unless the player chose another theme in the plugin's own settings.

## Calling a plugin from another tool

Since contract 1.17.0, another tool (an external token, another plugin, the app) can ask a plugin something, through one door chosen by the app. A plugin never creates a route.

**Plugin side.** Mark the commands other tools may call with `"external": true` in `plugin.json`, with an optional `description` (one line, 120 characters, shown as written):

```json
"commands": {
  "mining.estimate": { "args": { "rock": "string", "mass": "number" }, "external": true, "description": "Estimates a rock's value" },
  "page.refresh": { "args": {} }
}
```

- A command without `external` stays for its page only. A plugin without a page may declare `commands` if all of them are `external`.
- The call arrives on the plugin's own events stream (it needs `read.events`): `plugin.call` `{ "id", "command", "args", "from": { "kind": "external" | "plugin" | "app", "name": "VoiceAttack" } }`. `from` is written by the app, never by the caller. Answer with `POST /api/v1/plugins/self/reply` `{ "id", "result" }` or `{ "id", "error" }`, as for a page command. The answer is 64 KB at most.
- The enable window shows these commands. Nothing opens until the player ticks « Query <name> » for a token or another plugin; callers then act with the plugin's rights.

**Caller side.** `POST /api/v1/plugins/{id}/call/{command}` with the arguments as the body (a JSON object, 4 KB at most), from the PC only. A paired device never calls (`403 pc_only`).

- A token needs the `plugins.<id>` right (`can["plugins.rockcalc"]` in `GET /api/v1/access/me`). No level gives it: the player ticks it one by one. The tick is enough, whatever the levels: the plugin answers with its own rights, so tick only plugins you trust with what they may do.
- `GET /api/v1/plugins/calls` lists the plugins this caller may query, with their `external` commands (name, arguments, description) and whether they run.

| Code | Body | When |
|---|---|---|
| 200 | `{ "result": … }` | the plugin answered (64 KB at most, otherwise 502 `reply_too_big`) |
| 422 | `{ "error": "command_failed", "reason": "…" }` | the plugin answered with an error |
| 400 | `bad_arguments` | arguments missing, extra or of the wrong type; `self_call`: a plugin calling itself |
| 404 | `unknown_command` | unknown plugin, unknown command, command **not `external`**, or **no `plugins.<id>` right** (same answer: a token cannot learn which plugins are installed nor their page commands; on the PC, the history notes `access_denied` with reason `right`) |
| 429 | `too_many_pending` | already 20 calls waiting for this plugin |
| 503 | `plugin_not_running` / `plugin_not_listening` | stopped, or its events stream is not open |
| 504 | `plugin_timeout` | no answer in 10 s |

Logs never hold the arguments nor the answer: the caller's log shows the route and its status, the called plugin's log « Called by VoiceAttack: mining.estimate (200) ».

## Sensitive actions

The API sends sensitive actions like any other, with no confirmation: self-destruct, eject, emergency exit, main power off, unlocking doors.
Check the action name before you call it.

## Versioning

- The contract follows semantic versioning. A minor version adds fields or endpoints and does not remove any.
- Read `info.version` in `/api/v1/openapi.json` to know which contract the app serves.
- Changes are listed in the [changelog](../../CHANGELOG.md).
