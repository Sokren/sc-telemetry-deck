# Create a plugin for SC Telemetry Deck

🇬🇧 English · [🇫🇷 Français](GUIDE.fr.md)

This guide explains how to write a plugin: a small program the app starts on the player's PC. It starts from the
`bonjour-telemetrie` example and the `sct-plugin-kit.mjs` kit, and covers rights, updates, the APIs available,
troubleshooting and publishing.

## 1. What a plugin is

A plugin is **a separate program** that the app starts from the `plugins/<folder>/` folder next to the exe:

- started **without a shell**: `node <script>`, `python <script>` or an `.exe` in the folder; nothing outside the folder;
- receives five variables: `SC_TELEMETRY_URL`, `SC_TELEMETRY_TOKEN`, `SC_TELEMETRY_PLUGIN_DIR`,
  `SC_TELEMETRY_DATA_DIR` (the only folder it may write to) and `SC_TELEMETRY_PAGE_PORT` (if it has a page);
- talks to the app **only through its HTTP API**, with the token in `Authorization: Bearer …` (never in the URL);
- **never** talks to the game directly (no gRPC on port 2942, no game memory, no game files);
- can have **its own page**, shown in a 🧩 tab and, if the player allows it, on their tablets;
- never starts on its own: a new or **changed** plugin (SHA-256 fingerprint of the folder, `data/` excluded) must be
  enabled again by the player.

Life cycle: exit with a code ≠ 0 → restarted after 2 s; **3 errors within 1 minute → "Failed"**, no more restarts.
Exit with code 0 = intended stop, no restart.

## 2. Getting started

1. Copy `examples/plugins/bonjour-telemetrie` (read only, no dependency) or `examples/plugins/page-telemetrie`
   (with a page) as a starting point.
2. Copy `kit/sct-plugin-kit.mjs` next to `main.mjs`. The kit is one file, with no dependency, under the MIT license.
3. In `main.mjs`:

```js
import { startPlugin } from "./sct-plugin-kit.mjs";

const plugin = await startPlugin({
	contract: "1.17.0",            // the minimum API contract you need
	commands: {
		sum: ({ a, b }) => a + b,  // one command: its return value is the "result"
	},
});
plugin.log("Ready.");
```

The kit:

- checks the app's environment and contract before anything else; if something is wrong, it stops with a precise
  message (see section 10);
- reads the rights (`plugin.can("read.status")`) and follows them when they change;
- opens **one** events stream, reopens it with a growing delay (1 s → 30 s), and stops on `401` / `403`;
- answers the commands of its page (`page.command`) and the calls from other tools (`plugin.call`);
- serves its page on `127.0.0.1` (files only) and announces its port at each launch, if you pass `page`.

The kit's messages are in English: they go to the plugin's log.

## 3. The `plugin.json` file

| Field | Role |
|---|---|
| `name`, `version`, `author`, `description` | shown in the Plugins window (`version` as `x.y.z`) |
| `run.exec` | `node` or `python` (with a script from the folder as first argument), or an `.exe` in the folder — never a command line |
| `run.args` | arguments, one per entry |
| `access` | `read`, `pilot` or `pilot_full`: the **lowest** level that is enough (`read` first; `pilot_full` almost never) |
| `views` | rights on views: `read`, `edit`, `create` (optional) |
| `rights` | rights one by one, keys of `can` (e.g. `["read.status", "actions.lights_controller"]`). The player grants some of them, never above `access` |
| `contract` | minimum API contract version (otherwise a readable `contract_too_new` refusal) |
| `page` | `{}` for a page (port picked by the app at each launch), or `{ "port": 8811 }` for a fixed port (1024–65535). A page only used to set the plugin up adds `"tab": "settings"`: it goes in the shared **Plugin settings** tab (contract 1.24.0; an older app ignores it and gives it its own tab). The player can choose the other place |
| `overlay` | `{ "port": 8815, "path": "/overlay.html", "width": 320, "height": 320 }`: a see-through page the plugin serves itself on `127.0.0.1`, listed with the app's overlays (over the game, OBS). `width` × `height`: the size it is drawn for, 50 to 2000. Contract 1.25.0; an older app ignores it |
| `commands` | commands its page may send: `{ "name": { "args": { "x": "number" } } }`. With `"external": true` (and a one-line `description`), other tools may call them |
| `updates` | `{ "github": "owner/repository" }` of a **public** GitHub repository (optional), to report new versions |

A plugin without a page can only declare `external` commands.

**Limits** (beyond them, the app refuses the plugin and writes in its log the field at fault, the value found and the limit):

- `name`: 40 characters; `author`: 40; plugin `description`: **200 characters**; `version`: 20 characters (`x.y.z`).
- command `description`: **120 characters, on one line**.
- Commands: 50 at most, 10 arguments per command at most; `run.args`: 20 entries at most, 200 characters each.

Example of a refusal in the log: `description: 212 characters, maximum 200`.

## 4. Rights: ask for the minimum

- Test rights in `can` (`plugin.can("actions.spaceship_power")`), **never** the level name. Ignore the keys you do not know.
- A dangerous action (self-destruct, eject, emergency exit, main power off, doors and locks) needs a specific right:
  ask for it only if your plugin needs it, and say why in the description.
- A missing right must not crash the plugin: show "right missing" and carry on.
- To ask for one more right while it runs: `plugin.requestRights(["actions.spaceship_power"], "short reason")`.
  The right must already be in `rights` of `plugin.json`. The player accepts or refuses on the PC; a refusal blocks a
  new request for 30 minutes.

## 5. Updates: best practices

A plugin is a program the player has read and accepted. Each update must stay **readable and predictable** for them.

1. **One number per release.** `version` in `plugin.json` changes at **every** release, even for a fix. The app shows
   "1.0.0 → 1.1.0" and asks the player to review it.
2. **Semantic versioning.**
   - `x.y.Z` (patch): a fix, without new rights or commands.
   - `x.Y.0` (minor): a feature or command added, nothing removed.
   - `X.0.0` (major): a command removed, arguments changed, an incompatible data format.
3. **Never add a right silently.** A right added to `rights` stops the plugin at update; the player sees the **new**
   rights (an "Added in this version" badge, never ticked by default) and grants them again. Say so at the top of the release notes.
4. **An honest minimum contract.** Raise `contract` only when you use a new route. Test with the oldest contract you
   claim (`node --test` with a fake server, as in `kit/test/`).
5. **Never erase the player's data.** `data/` is not in the fingerprint; a format change must read the old format,
   convert it and keep a version in the file (`"format": 2`).
6. **Deprecate in two steps.** A command being removed is first marked deprecated (log + note) for one minor version,
   then removed in a major one. The contract never removes a route without a major version.
7. **One GitHub release per version**, tagged `vX.Y.Z`, **not** marked "pre-release" (the app ignores pre-releases).
   Attach the zip of the folder and its **SHA-256**, plus a README and notes in **FR + EN**.
8. **Public repository.** For the app to report updates (`updates.github`), the repository must be public. The app
   never downloads or installs anything: the player unzips the new version themselves.
9. **Do not assume the player read the notes.** A clear message at start (version, rights change) is better than a
   behavior that changes without warning.
10. **Betas stay apart.** To test, publish a pre-release or a separate zip, never a stable `vX.Y.Z` tag.

## 6. The APIs available: assume nothing

The app evolves. A plugin must check what it uses and degrade cleanly.

- **The contract**: `GET /api/v1/openapi.json` (public, no token) gives `info.version`. The kit reads it at start and
  compares it with your `contract`.
- **A route**: `plugin.hasEndpoint("GET", "/api/v1/status")` tells whether the app knows it. Useful for a route from a
  recent minor version.
- **Rights**: `plugin.can(...)` before acting; after a `403`, read `GET /api/v1/access/me` again (`rev` changes when
  rights change).
- **The game may be absent**: game closed, character not yet spawned, telemetry off. Handle missing or `null` values.
  A missing value is not "false": it is "unknown".
- **Error answers**: `403 ticket_invalid` (page to reload), `503 page_unavailable` or `503 plugin_not_listening`
  (plugin stopped or stream closed), `504 plugin_timeout` (no answer within 10 s), `429` (too many calls waiting).
  Show the message, do not crash.
- **The events stream** is the only real-time channel: **no request loop** every second. The kit does not reopen in a
  tight loop (1 s → 30 s), and stops on `401` / `403`.
- **The contract says what exists, not what is filled in**: a field can be missing from a reply. Check it before reading,
  and never read an empty value as a real one.

## 7. The plugin's page

- Listen on `127.0.0.1` **only**, on the port given in `SC_TELEMETRY_PAGE_PORT` (the kit does it).
- A page **serves files**. Its buttons send a command with `POST _sct/cmd` (`{ "command", "args" }`); the app checks it
  against `commands` before handing it over. The reply is `{ "result": … }`.
- Relative everywhere (`_sct/cmd`, `app.js`), never `/…`: the page is also served to the tablet.
- **Tab icon**: declare it in the page, not in `plugin.json`. For example
  `<link rel="icon" href="favicon.svg" type="image/svg+xml">` with `favicon.svg` in the page folder; without this
  link, the app looks for `favicon.ico` at the root. Only small images are shown (PNG, ICO, SVG, GIF, WebP, JPEG,
  100 KB at most), and the link must stay relative: a link to another site is ignored.
  Example: `page-telemetrie/page/favicon.svg`.
- **Theme and language**: the app sends them through `postMessage` (`sct.host`): `lang`, `theme.scheme` and
  `theme.colors` (`bg`, `panel`, `card`, `line`, `text`, `muted`, `accent`, `ok`, `warn`, `bad`, as `#rrggbb`). Accept
  the message only when `event.source === window.parent` and `type === "sct.host"`. Do not compare `event.origin` with
  `location.origin`: a sandboxed page has the origin `"null"`, while the message carries the app's origin, so the
  comparison would reject everything. Keep only `#rrggbb` colors, and store them in CSS variables.
  The example `page-telemetrie/page/app.js` does this.

### The plugin's overlay

A plugin can also draw over the game (contract 1.25.0). It serves a see-through page, and the app does the rest: the
window, its place, its size, the shortcuts and whether OBS sees it.

1. Declare it in `plugin.json`: `"overlay": { "port": 8815, "path": "/overlay.html", "width": 320, "height": 320 }`.
   The port is **fixed**: choose one other plugins do not use.
1. Serve the page on `127.0.0.1`. With the kit: `servePage("overlay", 8815).listen(8815, "127.0.0.1")`, where `overlay`
   is the folder of the page.
1. Keep the background see-through: `html, body { margin: 0; background: transparent; overflow: hidden }`.
1. Draw for `width` × `height`: the app scales the whole page when the player changes the size.

Good to know:

- The mouse goes through the page: no button, link or hover. Settings go in the plugin's page.
- The page has **no token** and cannot call the API. Your plugin reads the game, and the page asks it what to show (for
  example `fetch("state.json")` on the same port). Any program on the PC can read this port: put nothing private there.
- `servePage` only serves files. For data, write your own small server, and refuse requests whose `Host` header is not `127.0.0.1:<port>`: a website must not be able to read it.
- In the overlay program, the page only reads its own address: no Internet, no other port, no microphone, camera or
  keyboard. Put its images, fonts and scripts in the plugin.
- Sound starts without a click in the overlay, like in OBS.
- It appears in **Choose the overlays**, **Plugins** tab, if the player ticked *Offer its
  overlay* when turning on the plugin, and only while it runs. **OBS link** gives its address.
- Adding or changing `overlay` changes `plugin.json`: the player has to review and turn on the plugin again.

## 8. Calling a plugin from another tool

A command marked `"external": true` can be called by another tool, if the player ticks "Query <name>". The plugin
receives it as `plugin.call` (the kit handles it like a page command) and answers with `result` or `error`.
The reply is 64 KB at most. Never put personal information in a log.

## 9. Testing before you publish

**The kit's tests** (`kit/test/`) use a **fake app server**: they cover commands, clean stops, a refused token, an old
contract and page serving. Run them with `node --test kit/test/`, and use the same approach for your plugin.

**A test instance of the app**, so your real configuration is not touched. In PowerShell, from the app's source folder
(run `npm run build:web` first):

```powershell
$test = "$PWD\appli-test"
New-Item -ItemType Directory -Force "$test\appdata\SC Telemetry Deck", "$test\plugins" | Out-Null
'{"port": 8790}' | Set-Content -Encoding utf8 "$test\appdata\SC Telemetry Deck\settings.json"
$env:APPDATA = "$test\appdata"
$env:SCTD_PLUGINS_DIR = "$test\plugins"
$env:SCTD_GAME_ADDRESS = "127.0.0.1:2999"
node dist-web\server.mjs --no-open
```

Copy your plugin into `appli-test\plugins`, open `http://127.0.0.1:8790`, then **Scan again** and **Enable…**.
Stop the test instance with Ctrl+C. Its settings stay in `appli-test`.

Then check in the app: the Plugins window (state, refusal reason), the plugin's log, the page.

## 10. Troubleshooting

### Why is my plugin refused?

A refusal shows under the plugin's name, with the reason and a detail (the field, the value, the limit). The same
refusal is written once to the app's log (see "Where the logs are" below).

| Reason | Cause | Fix |
|---|---|---|
| `folder_name` | folder name not allowed | letters, digits, `-` and `_` only, 64 characters at most |
| `manifest_unreadable` | `plugin.json` missing or not valid JSON | check commas and quotes (a JSON validator helps) |
| `manifest_invalid` | a field is wrong (type, length, value) | the detail says which one, e.g. `description: 212 characters, maximum 200` |
| `contract_too_new` | `contract` newer than the app | lower `contract` to the minimum you really use |
| `exec_invalid` | `run.exec` contains `& \| ; < > ^ " % \` $` or a line break | just the program in `run.exec`; arguments go in `run.args` |
| `exec_outside` | `run.exec` leaves the folder (absolute path, `..`) | put the program inside the plugin folder |
| `exec_type` | on Windows, `run.exec` is not an `.exe` (`.cmd` and `.bat` are refused) | use an `.exe`, or `node` / `python` with a script |
| `exec_missing` | the `.exe` is not in the folder | check the name and that the file is shipped |
| `script_missing` | `node` or `python` without a script as first argument, or script not found | `run.args[0]` must be the folder's script, e.g. `main.mjs` |
| `script_outside` | the script leaves the folder | put the script in the folder |
| `path_invalid` | a `:` in a name, or a file of `data/` used as code | rename the file; never run code from `data/` |
| `node_missing` / `python_missing` | interpreter not found | install Node.js or Python, or ship an `.exe` |
| `duplicate` | same identifier in two folders | keep only one of the folders |
| `symlink` | a link or junction inside the folder | remove it |
| `too_big` | more than 5,000 files or 100 MB (`data/` not counted) | make the folder lighter |
| `unreadable` | a file or folder cannot be read | check access rights, and that no program has the file open |

### Problems at run time

- **"Failed"**: 3 exits with an error in 1 minute. The plugin's log shows the error output; fix it, then enable the
  plugin again.
- **"Changed"**: a file changed since it was enabled. The plugin is stopped; enable it again.
- **"App unreachable at …"**: the app is not running, or the plugin targets another port.
- **"Token refused"**: the plugin was stopped or its rights changed. Check the rights in the Plugins window.
- **"The app has contract X, this plugin needs Y"**: the app is too old for your `contract`. Update the app, or lower
  the contract.
- **Blank page**: open the browser console. Some built-in browsers block a plugin page's files; test in Chrome or Edge.

### Where the logs are

- **The plugin's log**: ⚙ Options → Plugins, "📜 Log" button of the plugin. The "Program output" section shows what it
  writes (`console.log`, `console.error`) and the lines the app writes about it (start, refusal, stop).
- **The app's log**: `%APPDATA%\SC Telemetry Deck\logs\app.jsonl`. Refusals are written there with the event
  `plugin_refused` and the source `plugin:<folder>`. The folder is the plugin's identifier, not its displayed name.

Never put personal information in a log.

## 11. Publishing

1. Update `version`, the README (FR + EN) and the notes.
2. Create a `vX.Y.Z` release (not a pre-release) with the zip of the folder.
3. Add the zip's **SHA-256** to the notes: the player can check it.
4. If your plugin has `updates.github`, the repository must be public.

## 12. Examples

- `bonjour-telemetrie`: read only, no dependency, no page.
- `page-telemetrie`: one page, one command, the kit.

License of the examples and the kit: MIT. The app itself is under MPL 2.0.
