# Changelog

**EN** English · 🇫🇷 [Français](CHANGELOG.fr.md)

All notable changes to SC Telemetry Deck (Stream Deck plugin and standalone web app for Star Citizen).
Format inspired by [Keep a Changelog](https://keepachangelog.com/); full release notes are in [`docs/releases/`](docs/releases/)
and on the [GitHub releases page](https://github.com/Sokren/sc-telemetry-deck/releases).

> **Beta** — the game's telemetry API is new; CIG documents it since December 18, 2026, but it may change with any patch.
> Star Citizen 5.0 (LIVE): display + actions.

## [0.5.6] — 2026-12-26

### Added
- **What's new in the app**: the first time you start a new version, a window on the PC shows what changed, including in the versions you skipped. Read it again in ⚙ Options > Help > What's new, with the earlier versions.
- Option **Ships with 1 or 2 shields** (⚙ Options > Ship): always show the shields as four sides (default), or as the game sends them. A single shield lowers the four sides together; with two, the top shows the front, the bottom the back, and the sides the average of the two.
- **The look of the app's tabs in your views**: **＋ New view** offers, for Character, Quick Commands, RPG sheet, Ship and Instrument panel, a full copy or an empty view with the same look. The ⚙ button of an item offers the drawings of these tabs, each with a preview: dial, notched bar, pulse trace, temperature scale, line with icon, HUD key and HUD button.
- **Change the app's own tabs**: the padlock now opens them too. Every item can be moved, renamed, resized, recolored or removed. **↺ Reset** brings the original tab back, **⧉ Duplicate** copies any tab or view into a new view, and an orange dot marks a changed tab.
- **Colors of a view**: a ready-made palette or your own accent, background, cards and text, for the whole view, one section or one item. The alert colors stay the same.
- Views: sections two thirds wide, the emotes menu and the favorite emotes as items, and a Morse light that follows where your character is.
- API contract **1.25.0**: `colors`, `color`, look `deck`, width `two_thirds`, new item kinds and styles in views; `tabs` in `GET /api/v1/views`; `PUT` and `DELETE /api/v1/views/tabs/{tab}`.
- **Overlays over the game** (⚙ Options > Connections > Choose the overlays): show a card of a tab, a view of yours or one of its sections, on a see-through background. The choices are sorted by tab. An overlay shows the same content, look and colors as its tab, your own changes to the tab included. Each overlay has its place, its size, its background and its content (only the health in Vital signs, for example). Home places them, Insert hides them. While placing, pull a side to close the empty room or a corner to make everything bigger, and one button on each overlay opens its options (original size, background, OBS). This needs a small program, already in the portable version and optional for the exe (`sc-telemetry-overlay-<version>.zip`), and the game in Borderless Window. The mouse goes through the overlays: their buttons show their state but cannot be clicked.
- **Overlay guide in the app**: the 📖 Guide button of the « Choose the overlays » window explains step by step how to install the overlay program and use it, with a link to a short video.
- **Overlays visible or not in OBS**: each overlay can be left out of screen captures (OBS, Discord, screenshots), so that only you see it.
- **OBS links**: each overlay has an address to paste in an OBS Browser source, without the overlay program. It works on this PC only and can only read.
- Plugins: a plugin can offer its own overlay page (`"overlay"` in `plugin.json`), listed with the others if you accept it when turning on the plugin. This page has no access to the keyboard, the microphone, the camera or the Internet. API contract **1.25.0**: `/api/v1/overlays`.
- External access: after **5 refused calls within 10 minutes**, the app **pauses** the access and closes its connections. The top bar and the External access window say so. Check its rights, then click **Resume**. Plugins are not concerned.
- API contract **1.25.0**: `stopped.reason` is `refused` when the app paused the token itself.
- API contract **1.25.0**: `health`, `oxygen`, `hunger`, `thirst` and `body_temperature` carry `current` and `max` as the game sends them, and `cap` (the lowered max, in percent) now exists for oxygen, hunger and thirst too.
- Web app: a gauge whose max is lowered by the game, for example health at 80 % at most after a serious injury, shows it everywhere: the part out of reach is hatched red and the label says « max 80 % ». Before, only the Health dial of the Character tab did. Not drawn on the « key » look of a view.
- API: **`hold_ms`** on `POST /api/v1/actions/{name}/trigger` keeps the action pressed, up to 10 seconds, for the actions the game lists as `holdable` (for example a charged ping).
- Web app: a **Docs page** (☰ > Docs, at the top of the app): the ships in 3D, the API and the guides in one place. The **API** link left ⚙ Options > Help.
- Web app: a **page with every ship of the hologram** (☰ > Docs): turn and zoom each one in 3D, and try its landing gear, VTOL, wings, door, engines (speed, boost, quantum), shields and hull damage, without the game. The colours of the app can be tried on the page too, and a button hides the variants with the same drawing. The list and the names are checked for Star Citizen 5.0, and ships not in the game yet are marked "concept".
- Quick Commands: three **charged ping** buttons. A press starts the charge at once, and the game sends the ping when it ends. The time of each button is set in seconds in ⚙ Options > Ship, 10 at most (the game's limit). An option replaces them with a single button to hold: the charge then lasts as long as your press, but the game only starts it when you let go.
- **Comparison with CIG's API** (☰ > Docs): each value of the game's API and its name in the app's API, with a menu and a search, without the game. Also in [`docs/api/`](docs/api/api-comparison.md).

### Changed
- **Lighter top bar**: it keeps the state of the game, the padlock, the full screen of the tab and **⚙ Options**. The full screen of the whole app, Docs and the version are in the new **☰** menu. Plugins and external access are an icon with a number, and show their text when something needs your attention. On a phone, the bar takes one row instead of three.
- **About** brought up to date: the game address can be set, what the app reads on the Internet, the credits of the logo and the license.
- **⚙ Options reorganised**: a **Find an option…** field searches every tab, accents or not. A new **Ship** tab gathers the shields, the heading, the warning lights, the red outline and the charged ping, which were in the middle of **Display**. Each setting has its own card, with a small drawing for the shield, heading and warning light choices. The window keeps the same size from one tab to the next, and a phone shows the name of every tab.
- **Ship tab redrawn** in the style of the Character and Quick Commands tabs: shields with the compass, dials, warning lights, flight, weapons and quantum jump values, and every ship function as a key, grouped by use. It adds the ATC, docking, radar ping, quantum drive, cargo area and eject keys. The character summary at the top takes the bars of the RPG sheet.
- Keys of a function the ship does not have say « Unavailable », no longer « Not in a ship ».
- Views: more modern bars in **every look**, thin, with a gradient, a lit tip and marks at each quarter. Each resource has its colour (shields, hull, hydrogen, quantum, boost…); orange and red stay for low levels, and a colour you picked is kept. On a large screen, the keys are centred and light up when the function is on.
- **Xeneon Edge – pilot template**: it keeps its Cockpit look and fills the 2560×720 screen without scrolling, with or without the full screen of the tab. The warning lights and the names are no longer cut, and **＋ New view** shows its picture. On the left, a **large Ship · Flight screen** takes the full height: the shields around the ship hologram, the flight readings beside it and the flight controls below. The heading and the warning lights are at the top right. A view already made keeps its items: make a new one from the template to get them.
- **Cockpit** look: the warning lights are in two rows, and their names are no longer cut. In a narrow item, they take more rows.
- **Xeneon Edge – pilot** view: every look takes the **sizes of the Cockpit look**. Changing the look changes the drawing and the colours, not the place or the size of the items. This also holds in a smaller window, from 1000 pixels wide: the names stay beside the bars and the text adapts to the width.
- Wide and short screen (Xeneon Edge): a view fills the height in **every look**, with gauges on one line, larger names and the warning lights in two rows. It keeps its proportions with Windows scaling (125 or 150%) or in a browser window, the header gets thinner, and the full screen of the tab enlarges the text.
- You can **delete all your views**, the last one included. The API no longer answers `409 last_view`.
- The **heading tape** of a view has a mark every 30°, like the compass, and the value in the middle no longer hides the marks. It takes the colour of the theme, of the view or of the item, like the compass. New **Heading arc** style: the arc of the Instrument panel, in an item of any view, flattened in a wide and low item.
- Views: a copy has “(copy)” in its name, and a view name can have 32 characters instead of 24.
- The app always opens on the **Character** tab. Reloading the page keeps the current tab, and a `?view=<id>` link still opens its view.
- Logs of external access and plugins: **identical calls take a single line**, with their count (“× 42”) and the time of the last one. Hover the count to see when the first one came. A tool that retries in a loop no longer fills the log.
- In these logs, calls that need your attention are **highlighted**, with the reason in plain words: red for a refusal or an error, orange for a plugin out of reach (404). The latter also counts in the ⚠ alerts.
- API: texts are in **English** by default, like the game's own API. The language of the browser (`Accept-Language`) is no longer read: add `?lang=fr` for French. The web app stays in the language you chose.
- Web app: the coupling tile is **lit when COUPLED** and off when DECOUPLED (it was the other way round).
- API and web app: the state words are the **game's own**: COUPLED / DECOUPLED, LOCKED / UNLOCKED for the gimbals, DEPLOYED / RETRACTED for the landing gear, the VTOL and the transformation, CLOSED / OPENED for the doors, LOCKED / UNLOCKED for their locks, ON / OFF where the game only says yes or no. `state` does not change.
- **ESP** and **Stability**: display only. The game answers OK to their commands and changes nothing, so the app no longer sends them. Change them in game: the tile follows. The VoiceAttack profiles no longer have the “ESP” order.
- Web app, hologram: nine ships redrawn to look closer to the real ones (Defender, Khartu-al, Hornet Mk I, Constellation, P-52 Merlin and P-72 Archimedes, Blade, Mustang, Sabre, MPUV), still made with AI help, using CIG's official Fankit as a reference. Its notice is in the About window and the README. Landed, the Defender moves its two arms back and tilts them.
- **Game schema** up to date: 5.0.205.33738 LIVE (build 13468618), shown in ⚙ Options > Game. Its content is the same as before.
- **Plugins**: the page of a plugin you just turned on shows by itself when you open its tab. You used to have to press “Reload the app”.
- The web app's file has the version in its name: `sc-telemetry-web-<version>.exe`, like the zips. Shortcuts to the old file have to be made again.

### Removed
- **New view**: the *Stream Deck keys*, *RPG sheet (former)* and *Mining* templates, and the *RPG sheet (former)* look. The views you already made from them stay as they are.

### Fixed
- Decoupled mode: the function says DECOUPLED, no longer “—”, and its button goes back to coupled.
- The coupling button works again: the game accepts the “decouple” and “couple” commands but does nothing, so the app sends its toggle.
- Flight settings turned off (G-Safe, speed limiter…): the function says OFF, no longer “—”, and its button sends the command again.
- Proximity assist: the function says ON as soon as the setting is on, even far from any obstacle. It used to stay OFF and its button seemed to do nothing. Same for G-Safe and ESP while the game keeps them waiting.
- On a ship with no quantum fuel tank, the quantum fuel shows « — », no longer 0 % in red.
- In stealth mode, the NAV / SCM function says STEALTH, no longer « — ». A press goes to NAV.
- Plugins with Node 25 or later: a warning from Node no longer counts as two errors at each start. The plugin's own errors still show.
- API docs: the game's API is documented by CIG, needs a passphrase and sends 20 frames per second; 25 ship functions, `game` in the `state` event.

## [0.5.5] — 2026-12-22

### Added
- Web app: a **3D hologram of the ship being flown** in the middle of the shields, in place of the app icon (Instrument panel, Ship tab and views). It takes the colours of the theme. Its flame grows with the speed, turns to the boost colour, then to the quantum travel colour, and goes out when the engines are off. 197 ships have a hologram. The ships were made with AI help, from pictures of the ships: there may be mistakes. The other ships and the ground vehicles keep the icon.
- Web app: the hologram shows the hull: its outline turns to the warning colour under 50 %, then the whole ship to the danger colour under 25 %. On most ships, the landing gear unfolds (hidden from above); on the Cutlass and the Prospector, the engines turn down for VTOL; on the Corsair and the Reliant, the wings fold and unfold; on the Arrow, the wings rise with the landing gear and the canopy opens with the door.
- Web app: a tap on the hologram, on the Instrument panel or in a view, opens it in large. Turn it with the mouse or a finger, with six ready-made views (the underside included) and a slow rotation.
- ⚙ Options > Display: « Ship in the middle of the shields », hologram or app icon (kept on each device).
- Web app, Character tab: the badge at the top right says where your character is, with an icon and a colour. On foot, Pilot (with Landed or Flying), Gunner, Crew, Seated, EVA, Downed (yellow), Dead (red), Menu open, No character. When the air is not breathable, a warning shows next to the badge instead of taking its place: a small orange mark in EVA, a red alert elsewhere. The same badge also heads the « Who, where, mode » card of your views, with the seat name.
- Web app, automatic view switching: the On foot, EVA and Pilot rows get the same icons as the badge, and Mining and Salvage get their own icon (pickaxe, claw) instead of the emojis.
- Web app: a **Plugin settings** tab holds the pages only used to set a plugin up, instead of one tab each. The plugins are listed on the left, above the page on a phone. The plugin says so in its `plugin.json` (`"page": { "tab": "settings" }`), and you can choose the other place in the Plugins window (**Where to show it**). API contract **1.24.0**: `tab` in `/api/v1/plugins/pages`, `pageTab` in the plugin list and when enabling.

### Changed
- Web app, Character tab: the Vital signs card has the same background as the other cards.

### Fixed
- Web app: a plugin tab could show « This content is blocked » after the app restarted with its page left open, or after the page had been opened many times. The app now notices it and opens the tab by itself, without **↻ Reload**. The plugin’s icon comes back too. When the plugin does not answer yet, the tab says so and tries again every 5 seconds.

## [0.5.4] — 2026-12-20

### Added
- Web app: a second full screen button, next to the first one. It shows the open tab only, without the header and the tabs. An **Exit** button at the top right (or Esc) leaves it. The first button still puts the whole app in full screen.
- Web app: when an injury lowers the game's health max, the health dial in the Character tab shows it. An orange mark sits at the max, the segments up to it are pale (health you can still recover), the ones above it are hatched red (blocked until the injury is treated), and « MAX 95 % » shows under HEALTH. Health stays on a scale of 100. API contract **1.23.0**: `cap` (0 to 100) on the `health` vital in `/api/v1/vitals`, only while the max is below 100.
- Web app, Character tab: the pulse shows like a medical monitor. A trace sweeps at the rate sent by the game (one beat every 60/BPM seconds) and the icon beats with it. The number, icon and trace turn orange from 100 bpm and red from 140 bpm. When Windows or the phone asks to reduce motion, the trace stays still; on touch screens it runs at 30 frames per second.
- Web app, Character tab: the body temperature takes a colour (blue below 35 °C, light blue from 35 to 35.9 °C, orange from 38 to 39.4 °C, red from 39.5 °C) and a small 32 to 42 °C scale shows where it stands. Pulse and temperature each get a thin frame, like the cards.

### Changed
- Web app: an icon replaces the shields’ « Down » word, on the Instrument panel, the Ship tab and your views. A red crossed-out shield when the shields are down, a grey shield when they are switched off (NAV mode or generators off). NAV mode used to show « Down » in red.

## [0.5.3] — 2026-12-20

### Added
- Web app: foldable cards everywhere, PC included (⚙ Options > Display > Foldable cards; on a phone or a tablet by default). A click on a card's title folds it or opens it again; folded, it shows its title and a short summary. It works on the Instrument panel, the Ship parts, Character, Quick Commands, the RPG sheet (mission strip and Physiology and environment included) and your own views. Each device keeps its folded cards.
- Web app: an **Open all / Fold all** button on the right of the tabs. On a tablet it is an icon next to full screen, so the tabs stay on one line.

### Fixed
- Health is read on a fixed scale of 100: after an injury the game lowers the maximum too, so the app showed 100 % while the game showed 95 %.
- Web app: on a phone, the RPG sheet shows the whole balance (for example "6,1 M aUEC", no longer "6,1 M…"). A value too long for its box is written smaller instead of being cut.
- Instrument panel on a phone, during a jump: "Arrival in" stays inside the ring, the "Traveling" badge no longer hides the fold arrow, the destination (or "No destination selected.") is shown whole, and the system name is no longer cut in the middle of a word.
- Instrument panel on a phone: in the Tracked mission card, the mission giver (for example "Covalex Independent Contractors") goes on its own line above the title, instead of covering "Tracked mission".

## [0.5.2] — 2026-12-19

### Added
- Web app: the ship's **warning lights** (power, weapons, thrusters, shields, cooling, quantum, radar, proximity, impact, missile) on the **Instrument panel** tab. They are at the top of the tab by default. ⚙ Options > Display moves them into the Ship card or removes them (kept on each device).
- Web app: on the Instrument panel, a Commands card under Functions, with ATC, ATC cargo, Flight ready and Eject. Functions gains Doors, Locks and Night vision: Functions holds what has a state, Commands what you trigger once.
- Web app: on a phone or a tablet, a tap on an Instrument panel card's title folds or opens it. Each device keeps its folded cards. A folded card shows a summary on the right of its title, for example the warning light alerts, the hull, the jump time, the tracked mission's objectives or the FPS.
- **Writing a plugin**: a guide (`examples/plugins/GUIDE.en.md`, French in `GUIDE.fr.md`), a small kit (`examples/plugins/kit/sct-plugin-kit.mjs`, MIT, with its tests) and a second example, `page-telemetrie`, a plugin with its own page.

### Changed
- Web app: intoxication shows the game's level, Sober, Mild, Intoxicated or Overdose, instead of a number. Mild is orange, Intoxicated and Overdose are red, and the RPG sheet shows an Overdose effect. API contract **1.22.0**: `step` (0 to 3) on the `intoxication` vital in `/api/v1/vitals`.
- Instrument panel on a phone: upright, one readable column (ring at the top, gauges on the full width, warning lights and functions in 2 columns, one performance value per line); sideways and on a tablet, functions go in 3 columns and commands fit on one row. No name or value is cut any more, even on a 360 px screen.
- Instrument panel: during a quantum jump, the Navigation card no longer shows the time left twice: it stays in the ring.
- The `bonjour-telemetrie` example writes its messages in English only, like the other technical logs.

### Fixed
- Web app: when the game is at the main menu (or loading), the top bar shows “Game connected” instead of “Waiting for the game”, and the telemetry setup help button is hidden.
- Opening or closing the doors is no longer a dangerous action: no confirmation on the phone any more, and a plugin allowed to fly can do it. Unlocking the doors stays protected.
- ⚙ Options > Display: the hint under the Heading buttons no longer touches the buttons.

## [0.5.1] — 2026-12-19

### Added
- Web app: the **Character** tab is redrawn in a HUD style (cut corners, segmented gauges, Space Grotesk / Barlow Condensed / DM Mono fonts) in the colours of the chosen theme: vitals, environment, tracked mission, actions and the emote menu.
- Web app: two new main tabs. **Quick Commands**: piloting switches, navigation (ATC, docking, ping, quantum), personal actions, power (flight ready, power cut held 1.5 s, shields, weapons) and favourite emotes. **RPG sheet**: identity, balance, place, jurisdiction, armistice, CrimeStat, effects, tracked mission, resources and physiology.
- **Favourite emotes**: a star on each emote of the Emotes menu pins it (12 at most, kept on each device); they show under Actions in Character and at the bottom of Quick Commands.
- **SOS in Morse** key in Character and Quick Commands: ship lights when seated in a ship, flashlight otherwise; it shows the letter being sent and its code, and a second press stops it.
- **Inventory** key in Character and Quick Commands.
- Plugins: a refused plugin shows the exact reason under the translated one (the field, the value found and the limit, in English, for example `description: 217 characters, maximum 200`). It is also written once in the plugin's log. API contract **1.21.0**: `detail` next to `reason` in the plugin list.

### Changed
- **Automatic view switch** simplified to five situations: on foot, EVA, pilot (seated in a ship, whatever the mode), mining and salvage. Each list offers every tab of the bar, Instrument panel and plugin pages included. Saved choices for on foot, seated, EVA, mining and salvage are kept; the other modes follow Pilot.
- **Open the folder** (Plugins, Logs) brings the Explorer window to the front and reuses it when the folder is already open.
- Install steps for 5.0 follow CIG's official guide (game options first, `user.cfg` as an option), with links to RSI Developers and StarDeck. The ❓ **Enable telemetry** help follows the same steps. Morse is described as a role-play macro, to be removed if CIG asks.
- French texts use non-breaking spaces before « : ; ! ? » and inside « ».

### Fixed
- The automatic view switch now really opens Quick Commands, RPG sheet, Instrument panel and plugin pages when they are chosen.
- The Shard value shows the shard id when the game sends no shard name.

## [0.5.0] — 2026-12-19

### Added
- **Mining group** (`spaceship_mining`): a « Mining » group in the action list and a « Mining (modules, laser type) » right for plugins: modules 1 to 3 (consumables), permanent module, laser fracture / extraction, jettison volatile cargo. New **Mining** view template (laser type, consumables, permanent module, scan, jettison, speed limiter, gear, lights, mode, night vision).
- New **ship switches** whose state the game sends (build 5.0.205.26720): speed limiter, gravity compensation, stability, wind compensation, IFCS core (red alert when off), weapon gimbals (locked / free) and staggered fire.
- **Jettison volatile cargo** is a dangerous action: hold or slide to confirm, like eject (red button; tokens need the dangerous-actions right; VoiceAttack never sends it).
- **Shields in detail**, from data the game already sends (`vehicle.state.shields.faces`):
  - Web app: the Shields card of the **Ship** tab draws the faces around the ship of the app icon (HUD ring): one face = a bubble all around, two = front and back, four = front, back, left, right; green / orange / red, the weakest face blinks when low, « Down » and a moving arc while recharging (no animation with reduced motion). In a view, the Shields item has two more styles: **Shield ring** and **Shield segments**, the drawing alone (from 2× wide, a bar per face beside it). Each face (front, back, left, right shield) can also be placed on its own in a view (**Add** menu).
  - API contract **1.20.0**: `shields` in `/api/v1/ship/status` (`percent`, `level`, `down`, `recharging`, `faces[]`, `weakest`), the instruments `shield_front`, `shield_back`, `shield_left`, `shield_right`, the view styles `shield_ring` and `shield_segments` (Shields item only), and `value` (true / false) on the yes / no vitals (`breathable`); also 7 new `ShipFunctionId` values (the switches above) and the `mining` view template. The game does not send the recharge: the app deduces it from the rising level.
- Action list snapshot (`schema/actions.json`) from game build **5.0.205.26720 PTU (13461600)**: 191 actions instead of 112 (IFCS on / off / toggle, salvage, mining, scanning, weapon settings, head tracking / VR…). The game's own list still wins when it answers. French and English labels for the new Ship Action and character actions.
- Web app: **game address** (⚙ Options › Game, PC only): the game on another port, or on another PC of the private network (game option « Local Services Access: External »). This PC or a private IPv4 only, port 1 to 65535; applied at once and kept in `settings.json` (`gameAddress`). A red warning while the game is on another PC: the connection to the game is not encrypted. There, **Automatic** is replaced by a choice of the version started: only that channel's passphrase is sent, none until you choose (`remote` in `GET /api/v1/game/passphrase`). The Stream Deck plugin stays on `127.0.0.1:2942`. API contract **1.19.0**: `GET` / `PUT /api/v1/game/address` (admin token, PC only), `game_address_changed` in the history (only « this PC or not » and the port).
- **Game passphrase** (5.0 PTU, game option « Game Telemetry Passphrase »): the web app sends it to the game as `authorization: Bearer <passphrase>`, one per channel (LIVE, PTU, and an « other » channel for Evocati or Tech Preview, off by default). **Automatic** channel: the last accepted passphrase first, then the others, then none; it remembers the last accepted channel (its name only) across restarts. An empty field sends nothing, as before (LIVE 4.10). The passphrase is never shown again, logged or sent to a tablet. API contract **1.18.0**: `GET` / `PUT /api/v1/game/passphrase` (admin token, PC only), `game_passphrase_changed` in the history.
- Stream Deck plugin: a **Game connection** block at the bottom of every key's settings, shared by all keys: the passphrase for LIVE, PTU and another channel, the channel to use and a coloured state line (green connected, orange game unreachable, red passphrase refused). Folded once the game has accepted a connection; a refusal unfolds it again.
- Stream Deck plugin: new **Game Connection** key: the channel in green, « — » game unreachable, « ✕ » passphrase refused, « … » waiting. Press: reconnect at once.
- Web app: **⚙ Options in five tabs**: Display (this device), Game (PC only, the passphrase; a red **!** when the game refuses it), Connections (Tablet / phone, External access, Plugins), System (updates, Logs, Advanced) and Help. Options opens on the last tab used.
- **Scan the game for its schema** (⚙ Options › Game, PC only): after a patch, the web app reads the schema inside `StarCitizen.exe` (LIVE or PTU folder), lists the new, removed and changed fields, and keeps the new schema for the next start. A scan that would remove a field the app uses is refused; you can go back to the previous or the built-in schema. Pre-filled GitHub report (English, field names only, label `schema`). API contract 1.18.0: `GET /api/v1/schema`, `PUT /api/v1/schema/folders`, `GET` / `POST` / `DELETE /api/v1/schema/scan`, `POST /api/v1/schema/apply`, `POST /api/v1/schema/revert` (admin token, PC only); `schemaInUse` in `GET /api/v1/status` (no file path), so a tablet shows the schema in use, read-only.
- **📡 Ghost signal** (⚙ Options › System › Advanced, per device): a **📡 Ghost** tab in a view's **Add** menu puts any game field in a raw item, with your own name, unit and text or gauge display. API contract 1.18.0: `GET /api/v1/raw?path=…` (values by schema path, same rights as `/telemetry/{section}`), `raw` view items.
- Web app: the top bar shows the **game channel** next to the game state (« In game · PTU »), read from the server name the game sends (`ptu_…` = PTU, `pub_…` = LIVE, anything else = Other). In game only, with the game option « Game Telemetry Debug Info ». API: `channel` in `GET /api/v1/game` (contract 1.18.0).
- Web app: **encrypted connection (HTTPS) for tablets and phones**, on by default, on the same port. TLS 1.3 only, with a key exchange protected against quantum computers (X25519MLKEM768). The certificate comes from a **local authority made on this PC** (valid 1 year, renewed by itself, usable only for private network addresses); the server certificate lasts 1 year too and is made again when the PC's address changes. The PC's own page stays in `http://127.0.0.1`.
- ⚙ Options → Tablet / phone → **Device connection**: two boxes, **Encrypted (HTTPS)** and **Unencrypted (HTTP)**, at least one ticked; HTTP open as well keeps devices paired with an `http://` link working. A red warning shows whenever HTTP is open.
- **Add a device**: an **HTTPS | HTTP** switch next to the title (HTTPS by default, HTTP in red, with a red frame around the QR code) when both are open.
- Paired devices: a **🔒 HTTPS** (green) or **🔓 HTTP** (red) badge on each connected device.
- ⚙ Options → External access: the same badge on a token called from another machine (its last network call) and on each such line of its log (`via` in the log entries).
- The browser warns the first time; accepting it once is enough. **Optional**: `/ca.crt` (no token) downloads the local authority, to install on a phone so the warning goes away; steps for Android (Settings → CA certificate) and iPhone / iPad in the window, folded by default.
- `tlsCert` / `tlsKey` in `settings.json`: the player's own certificate and key (PEM, e.g. from step-ca, OpenBao or Vault) instead of the local authority.
- API contract **1.18.0**: `https`, `http` and `caValidTo` in `GET /api/v1/lan`; `https` / `http` in `PUT /api/v1/lan` (`400 scheme_required` if both closed); `?scheme=http` for `/api/v1/lan/qr` (`409 http_closed`); `scheme` for each connected device; journal events `lan_https_on` / `off`, `lan_http_on` / `off`.

- **VoiceAttack example**: helmet by voice (put on / take off: one game toggle; taking it off warns when the air is not breathable, « take off helmet confirm » forces it), wipe visor, shields by face (« Shields: front 100, back 30 », the weakest of four, down, recharging), tracked mission, « where am I », mining modules and laser type, and new alerts: a low shield face, shields down, shields recharged. 78 commands in the full profiles; the demo profiles swap VTOL and the thirst question for the two helmet commands. The vitals give `value` (true / false) for breathable air.

### Changed
- Web app: the **Instrument panel** tab is redesigned. The Ship section comes first, with the shield ring on the left and speed, radar altitude and four notched gauges on the right. Quantum travel becomes **Navigation**: where you are, one line per level the game sends (system, then what you are near, then the place), the jurisdiction and an armistice badge, then the quantum drive and an « Open the star map » button: the API cannot choose a destination, so it is picked in the game's star map. The function tiles get thin icons and a state bar, and the eject tile is hatched red. CrimeStat and the mission giver sit in the section titles, the performance values fit on one line, and no text is under 14 px on a 1280 × 800 tablet.
- Web app: the **Quantum travel** card is now the **Navigation** card everywhere (Ship tab, views, Instrument panel): where you are on top, then the quantum drive. Views already saved keep it.
- Web app: the shield recharge sweep and the weak-face blink no longer jump.
- Web app: **health, hunger and thirst** show one decimal (97.5 %, 97,5 % in French) in the views, the Instrument panel and the cards; the API keeps whole numbers.
- Web app: the landing gear tile of the Instrument panel uses the Stream Deck key's icon (arrow down to the ground).
- Web app: new **Cyan (HUD)** colour theme (⚙ Options), night blue with cyan instruments.
- Web app: the **heading** on the Instrument panel tab, three ways to pick from in ⚙ Options › Display: a compass around the shield ring that turns with the ship under a fixed marker and its value (« 024° NNE », the default), an arc over the ring like the game's HUD, or a pill in the title of the Ship card. « None » hides it. Quiet numbers, N / E / S / W in the accent colour, nothing overlaps the shield numbers.
- Docs: the order of the shield faces is known (front, back, left, right, from CIG's SDK proto); what the API does not give for mining (rock, laser head, modules, laser mode).
- Rights screen: `actions.spaceship_general` now reads « Flight ready, self-destruct » and `actions.seat_general` « Seat (… doors and locks) »: build 13461600 files the doors and locks under the seat.
- Updating from 0.4.0 with paired devices, or an external token allowed on the local network: **HTTP stays open** besides HTTPS, so these devices and tools keep working; new devices arrive over HTTPS. Untick HTTP once every device and tool has moved. Tools on the PC itself (`127.0.0.1`) are not affected.

### Fixed
- **Tracked mission** missing after the first frame: the game sends the contract details once per revision, then leaves them out. The app now keeps the last details received (web app and Stream Deck plugin).
- **Game passphrase**, as CIG's telemetry docs describe it: after a burst of wrong passphrases the game blocks every call for up to 1 s, even with the right one (`RESOURCE_EXHAUSTED`). The app now waits a second and sends the same passphrase once more, so in **Automatic** the right one no longer fails just after a wrong one; an action blocked there reads « The game blocks for a second after a refused passphrase ». « Game unreachable » now explains that the game also refuses every connection until a passphrase is created in it (`UNAVAILABLE`).
- Clearer action refusals: « Same action too soon (under 0.2 s) or still held » (`RATE_LIMITED`), « Not allowed right now (cutscene, menu…) » (`FILTERED`).
- The game sends **20 frames/s** by default, not about 17: the 🐞 Debug recording keeps up to 12,000 frames (still about 10 min).

## [0.4.0] — 2026-12-03

### Added
- **Logs on disk** (`%APPDATA%\SC Telemetry Deck\logs`): the **history** of actions (tokens, local network, plugins, dangerous actions, grouped refusals) and the **diagnostic** (game data, errors), with no token or personal game data, about 11 MB at most. **⚙ Options → Logs** window: size, folder, **export for support** (zip, after a readable preview, without IP addresses), clear. API contract: `GET` / `DELETE /api/v1/logs`, `/api/v1/logs/open-folder`, `/api/v1/logs/preview`, `/api/v1/logs/export` (admin token, PC only).
- **License**: the project is now distributed under the **Mozilla Public License 2.0** (`LICENSE`); the examples (`examples/`) are under the **MIT License**, to be copied freely; contribution guide in `CONTRIBUTING.md`. The plugin, the web app, the exe and the portable zip now ship `THIRD_PARTY_NOTICES.txt` (licenses of the bundled software, Node.js included).
- **🧭 Instrument panel tab**: a built-in view for a tablet (quantum travel as a ring, notched gauges, functions, mission, performance), on top of the 10 views; the template of the same name (＋ New view) turns it into an editable view; new **« Instrument panel » look** for every view; opens directly from the QR code / the `?view=instrument` link.
- **⛶ Full screen button** in the web app's top bar (tablet, Android phone, PC); hidden where the browser does not allow it (iPhone).
- **New in game 5.0 PTU (build 13273298)**, shown when the game sends it. This build does not open the local API yet: nothing could be checked in game.
  - Top bar: **game state** (main menu, loading, in game) and **menu open**.
  - **Ship** tab: a **Quantum travel** card next to "My ship" (destination, time left, distance, spool and calibration).
  - **Character** tab: **player name**, **mode** (flight, combat, mining, salvage…), **location** and jurisdiction, **armistice zone**, **CrimeStat**, and a **Tracked mission** section (current objective, objectives done / total, time left).
  - **Debug** tab: a **Performance** section (FPS, CPU / render / GPU times, video memory, ping, packet loss, server, shard), frame number and **lost frames**.
  - **My view**: Quantum travel, Who / where / mode, Tracked mission and Performance cards, and an item for each value (**Add** menu: Character, Ship and **Game** tabs).
  - **Automatic view by the character's mode** (mining → your "Mining" view…), taking priority over position when a view is chosen.
  - Stream Deck: **Ship Display** shows quantum travel (time left and destination), distance left and calibration; **Actor Display** shows mode, location, CrimeStat, armistice zone, mission, FPS and ping.
- API contract **1.12.0**: `GET /api/v1/game`; `playerName`, `mode`, `location`, `place`, `jurisdiction`, `armistice`, `crimeStat`, `mission` in `/api/v1/character`; `quantum` in `/api/v1/ship/status`; `sequence` in `/api/v1/debug`; `quantum_card`, `who_card`, `mission_card`, `perf_card`, `game_info` items and new `character_info` / `ship_info` values; `instrument` look; `instrument_panel` template; `view=instrument` for `/api/v1/lan/qr`.
- API: **external tokens** for tools (VoiceAttack, overlay, bot…). Created from the PC (`POST /api/v1/access/tokens`) with a name and a level: **Read** (game state, events), **Pilot** (read + actions, ship functions, Morse, without the protected actions) or **Full pilot** (with eject, self destruct and unlocking the ship). Accepted only in the `Authorization` header, from the PC unless their local-network option is set, and only on the routes of their level; revocable or renewable (new token, the old one stops working at once), can be stopped for 15 min, 1 h or until resumed (refused with reason `stopped`, open connections closed), with a log of the last calls. The app token is unchanged. API contract **1.13.0**.
- Web app: **⚙ Options → External access** screen to create, change, renew, stop and revoke these tokens and see their live log. Two tokens cannot share a name (case ignored). **🔑 N calls** indicator in the top bar when their logs have something new (orange with errors). The token is shown only once; Full pilot is flagged in red, more strongly with the local network.
- **Plugins**: the web app starts **separate programs** put in the `plugins` folder next to the app (Node, Python or `.exe`), each with its own short-lived token (`sct_plg_…`, in memory only, PC only) at the granted level — Read, Pilot or Full pilot (always with the red warning) — and rights on views (read, change the ones picked, create its own, marked with the plugin). A new or changed plugin never starts on its own: **⚙ Options → Plugins** shows the exact command (run without a shell), the files and their fingerprint before enabling it. A Node plugin can only read its own folder. Stop, restart, disable, live log (API calls and program output), “Failed” after 3 errors in 1 minute, **🧩 N plugins** indicator in the top bar (green, orange: unseen errors, red: a plugin failed). A view created by a plugin shows its name and says when it is stopped. In the logs, only refusals and errors (400, 401, 403, 5xx) are red and count as alerts; they stay visible even when many normal calls push them out. Example in `examples/plugins/`. API `/api/v1/plugins`.
- API: **`GET /api/v1/access/me`** — a tool or plugin learns its kind (external, plugin…), its level and its rights (`can`, a flat list such as `read.game`, `actions.spaceship_power`, `actions.protected`, `views.edit`). Open to every token in use, whatever its level; rights changed while a plugin runs show there at once. Test the rights in `can`, not the level name, and ignore unknown keys. API contract **1.14.0**.
- API: **rights chosen one by one** for an external token or a plugin (`rights`: reading the ship, the character, the game, action categories, dangerous actions, Morse…), never above its level; an action category added by a game patch stays closed for it, unless `actions.unknown` is allowed. Every route, the ship functions, Morse, the action list and the **event stream** follow these rights. `/access/me` returns `custom` and `rev` (a fingerprint that changes with the rights, also sent first in the stream). A plugin manifest can ask for rights (`rights`). In ⚙ Options → External access, and when you enable a plugin: pick a level, or untick a box and the level becomes **Custom**; rights are grouped (See, Ship, Character and seat, Game additions, Sensitive ⚠), with plain warnings. A plugin only offers the rights it requests, marked “requested”; once enabled, “Edit rights…” reopens this screen without restarting it.
- **VoiceAttack 2 example** (`examples/voiceattack/`): open-source C# plugin and **English and French** example profiles (61 commands, plus a 20-command selection for the VoiceAttack demo) to fly the ship by voice with a **Pilot** external token — orders (gear down, lights, VTOL, quantum jump, modes, emotes…), replies spoken by VoiceAttack ("Landing gear: deployed.", "Protected action.", "Game unreachable."), values on request (fuel, shields, hull, health, thirst…) and threshold **alerts** (shields, hull, fuel, oxygen, health, thirst, game lost), once per drop below the threshold. FR / EN guide.
- API: **character condition** — `condition` (`alive`, `downed`, `dead`, `unknown`) and `conditionLabel` in `GET /api/v1/character` and in the event stream (`read.character` right), from the game events (downed, dead, respawn) with health as a fallback: health 0 = downed (never dead without the game event: health is already 0 while downed), health rising again = healed or respawned. Contract **1.15.0**. Not shown in the page yet.
- Plugins: a plugin with **its own web page** on this PC (`page: { port }` in `plugin.json`, port 1024 to 65535, never the app's) can show it in a **🧩 tab** of the app if the player ticks *Show its page in the app* (off by default, no effect if the port changes). Fully isolated frame (no pop-ups, dialogs or leaving the app), served by the app itself, on the PC as on a tablet: same paths, same errors. Stopped, failed or to confirm again: the tab says so. Tablet and phone: with *Also on tablets and phones* (off by default), the app **relays** the page (`/plugin-pages/…`: ticket of one hour at most, bound to the device's token and ended when that device is removed; token never passed to the plugin; only safe headers go through; no CORS permission, no cookie accepted, nothing cached; 5 MB and 10 s at most; no redirect followed); otherwise « available on the PC only ». Only `GET` reaches the plugin: its port only serves files. The **page's buttons** send their commands to the app (`POST …/_sct/cmd`, JSON of 4 KB at most, the only preflight granted); the app refuses any command the plugin did not declare in `plugin.json` (`commands`, simple types), or mistyped, **before** handing it to the plugin on its own event stream (`page.command`); the plugin answers with `POST /api/v1/plugins/self/reply`, and the answer goes back to the button. A `POST` elsewhere gets 405 with a text pointing to `_sct/cmd`. The enable window lists these commands. The app sends the page its **language and theme** (`sct.host` message, at each load and each change). After a restart of the app, a page button gets a readable refusal (403 `ticket_invalid`, or 503 `page_unavailable` when the plugin is stopped) instead of « Failed to fetch », and the page can ask for a new ticket (`sct.renew`, at most once every 10 s). The page only has a tab (and a relay) once **announced by the running plugin**, with its token, after binding its port (`POST /api/v1/plugins/self/page`): a program that took the port first gets nothing. `GET /api/v1/plugins/pages`, `POST /api/v1/plugins/self/page`, `POST /api/v1/plugins/self/reply` and `POST /api/v1/plugins/{id}/page-ticket` routes. Contract **1.15.0**.
- Views: **« RPG sheet »** template in ＋ New view, with its *RPG sheet* look: character and balance, colored resource bars (health, oxygen, hunger, thirst), stats, effects, wanted level, current quest and environment. New **Effects** card (armistice, breathable air or not, hurt, hungry, thirsty, intoxicated, irradiated, cold, hot, and CrimeStat in stars), computed from existing values. No ship in the sheet: the « My ship » card can be added if needed. Contract **1.15.0** (`rpg` look, `effects_card` item, `character_sheet` template).
- Views: **« Quick commands »** template in ＋ New view: the 10 buttons of the former Grid tab and other common commands (flight ready, VTOL, power, quantum, ATC, docking, night vision, hunger, thirst, flashlight, visor, mobiGlas), drawn like Stream Deck keys (8 per row, like the Grid), editable like any view.
- Views: a saved **Morse message** item now has the **⚙** button: « Card » or « Stream Deck key » style (before, the key style only came with the *Quick commands* template). Free Morse keeps the card.
- Views: **« Stream Deck key »** style (an item's ⚙ menu) for a ship function, a vital, an action or a Morse message: the same drawing as the plugin key, with its state; for a function, *Text*, *LED* or *Filled* drawing. A ship function can also **only turn on** or **only turn off** (« The button »: Toggle / Turns on only / Turns off only), like the plugin's On / Off keys. `GET /api/v1/keys/image` route (page only). Contract **1.15.0**.
- Plugins: **query a plugin from another tool**. A plugin marks the commands others may call with `"external": true` in `plugin.json` (with a one-line `description`; a plugin without a page may now declare commands, all `external`). A tool calls `POST /api/v1/plugins/{id}/call/{command}` with the arguments as the body (4 KB at most), from the PC only: an external token or another plugin needs the **« Query <name> »** right (`plugins.<id>` in `can`), never given by a level, always ticked one by one (whatever the levels: the plugin answers with its own rights, its level is shown next to the box). The plugin gets `plugin.call` on its own event stream, with who calls (`from`, written by the app), and answers with `POST /api/v1/plugins/self/reply`; its answer (64 KB at most) is always wrapped by the app. `GET /api/v1/plugins/calls` lists what a caller may query. Unknown plugin, unknown command and page-only command give the same 404. The called plugin's log shows who called which command, never the arguments nor the answer. Contract **1.17.0** (`external`, `description`, `calls`, `plugins.<id>`, `plugin.call`, `plugin_called`, reason `right`).

### Security
- **One token per device**: the app's token becomes the **admin token** and works only on the PC. Each tablet or phone gets **its own token** by scanning an **invitation QR code** (⚙ Options → Tablet / phone → *Add a device*): it works once and ends after 2 minutes; showing it on the PC is the consent; only the token's hash is saved. Devices have the page's rights without the settings (local network, external tokens, plugins, updates): 403 `forbidden` / `pc_only`. The window lists the devices (connected or last seen, « new » for a day); **Remove** disconnects one at once, **Remove every device** disconnects them all; the PC stays connected. **Rename** changes its name in the list (the device can also rename itself). **Tablets and phones already connected must scan an invitation QR code once** after the update; they show a message saying so (the shared link of 0.4.0-beta.1, if network access was on, stays recognised as « Device (old link) » until you remove it). Routes `POST` / `DELETE /api/v1/lan/invite`, `POST /api/v1/lan/pair`, `PUT /api/v1/lan/devices/self`, `PUT /api/v1/lan/devices/{id}/name`, `DELETE /api/v1/lan/devices` and `/api/v1/lan/devices/{id}`; `POST /api/v1/lan/token` removed. Contract **1.15.0**.
- **Dangerous actions from a device** (same window): *Like on the PC*, *Ask for a confirmation on the device* (default) or *Never from a device*. With the confirmation, the device asks the player before sending, except for eject where holding 1.5 s is enough (the API answers 428 `confirm_required` until the request is sent again with `confirm: true`); « never »: 403 `dangerous_action`. The PC and the Stream Deck do not change.
- The app refuses requests whose `Host` header is neither `localhost` nor an IP address (403 `bad_host`): a web page can no longer reach it by pointing its domain name at this PC (DNS rebinding).
- The event stream no longer sends views to external tokens, and only the allowed views to a plugin.

### Changed
- Web app: **no more Grid tab**. Its buttons are in the *Quick commands* template (＋ New view); a device that had it open gets that view (created once) and opens it by itself. The Grid's API is removed as well (nothing used it any more): `GET /api/v1/layout`, `POST /api/v1/layout/tiles/{index}/press` and the `tile` / `feedback` events of the live stream (contract **1.17.0**). The « Key » style of view items keeps `GET /api/v1/keys/image`.
- Web app: the console **no longer shows the access token** (screenshots, stream); **Enter** in the black window reopens the page. When the page has no token, its message says what to do (Enter, or the token from `settings.json` added to the address); on a tablet or phone, it points to the QR code.
- **Debug** tab: while recording, a warning reminds you that the file contains your game data (player name, location, balance, mission).
- Query a plugin: a token without this plugin's box gets the same **404** as an unknown plugin (instead of 403 `right`), so it can no longer guess which plugins are installed. The refusal is still written on the PC, in the history (Logs: « plugin not ticked for this token »). The `right` reason is removed from contract 1.17.0 (not released yet).
- API contract **1.17.0**: a PC-only route called from elsewhere always answers `403` `forbidden` / `pc_only`, like the other refusals; the old `{ "error": "pc_only" }` shape (`PcOnly` schema) is removed from the contract. The contract's security scheme also describes plugin tokens (`sct_plg_…`).
- API contract: the **refusal codes** (`unauthorized`, `forbidden` and its reasons, `bad_host`, `lan_disabled`) are described and frozen: new ones may be added, none is renamed or removed.
- Web app: the **first console line** shows the app version, the API contract version and the game schema version, to find your way in a screenshot.
- Update check: only **main versions** are offered (`x.y.z`). Pre-releases, betas and release candidates are ignored, even when they are not flagged as pre-release on GitHub, and a beta is never counted as newer than the version of the same number.
- `GET /api/v1/game` (game state and performance) is open to **Read** tokens.
- Token logs: **every dangerous action** is flagged “sensitive action” (⚠), even at the Pilot level — emergency exit, power off, opening the doors, on top of eject, self destruct and unlocking. The last 50 stay visible even when many ordinary calls push them out, apart from the errors.
- **Plugins** window: when a plugin asks for Full pilot, **Pilot** is checked by default; Full pilot ⚠ is for you to pick.
- Web app: **many open tabs** no longer freeze the page. A hidden tab frees its live connection after one second and reopens it on return (a browser opens only 6 connections at a time to the app); if a request gets no answer, a message suggests closing a few tabs.
- Web app: on each live update, **only the shown tab is redrawn** (the others when you open them): much less work for an old tablet.
- Game schema updated: 5.0 PTU build 13273298 (5.0.202.35026).
- Plugins: the **page port** can be picked by the app. With `"page": {}` in `plugin.json`, the app gives a free port at each launch in `SC_TELEMETRY_PAGE_PORT`: two plugins no longer fight over the same port (the second one could not open it and stopped). A fixed port still works (given in the same variable); the enable window warns when another plugin declares the same one. Contract **1.16.0** (`pagePortTakenBy`).
- Plugins: a plugin **unzipped into its own folder** is found one level down (`plugins\MyPlugin-1.0.0\MyPlugin`) and keeps the name of its folder (`MyPlugin`), so its consents from one version to the next. Two copies of the same plugin: neither starts, the Plugins window shows both folders and asks to keep one. Contract **1.16.0** (`folder`, reason `duplicate`).
- Web app: the `SCTD_LABEL` environment variable (for instance `TEST`) names a copy of the app, shown in the tab title, the top bar and the console, so it is not mistaken for the usual app. Contract **1.16.0** (`label` in `/api/v1/status`).
- Plugins: a plugin can get **more rights**, always granted by the player on the PC. A new version that adds a right to its `plugin.json` is asked again, with the **new** rights marked « New » and never ticked for you. A running plugin can also ask for a right its `plugin.json` lists but that was left unticked (`POST /api/v1/plugins/self/rights-request`): the Plugins window shows the request (🔑), with Grant, Refuse (not asked again for 30 min) or « Do not ask me again » until its next version. Never the protected actions, never above the level its `plugin.json` asks for. Contract **1.17.0** (`rights-request`, `rights-answer`, `rights.answer` event, `askedBefore`, `request`).
- Plugins: a **« Needs your attention »** section at the top of the Plugins window gathers what waits for your decision: a new version to review (« 1.0.0 → 1.1.0 »), an update available, a rights request, a failed plugin; the top bar shows « ⚠ N to check ». A plugin can declare a **public GitHub repository** (`"updates": { "github": "owner/repository" }` in `plugin.json`): once a day, while « Check for updates » is on, the app reads its releases and shows a newer version with the link to its page, « Open the folder » and « Ignore this version ». Nothing is downloaded or installed: you unzip the new version, then review it. Contract **1.17.0** (`updates`, `acceptedVersion`, `update`, `POST /api/v1/plugins/{id}/skip-update`).
- New **project icon** in the web app (tab icon, home-screen icon, logo next to the title, included in the exe) and the Stream Deck plugin (Marketplace and category icons, Emotes action). Designed by Eman Graphic; the logo and icons stay © Sokren, all rights reserved (see the README).
- **Plugins** window redesigned: the list is split into « Enabled », « To enable » and « To fix » (folded at the bottom); a plugin never enabled shows the level it asks for. The enable panel reads top to bottom: description, a « What it will be able to do » box that follows the ticked boxes (red when something is dangerous), « What changes » for a new version, then level, views, page, file protection and one warning next to the trust box. The button stays grey until the trust box is ticked; Full pilot is confirmed by its own box. Less jargon, bigger rows for touch, visible keyboard outline.
- Plugins: the commands a plugin's page may send are folded into a « 🛡 Allowed commands » block; « Show its page in the app » is ticked by default when the plugin has a page and marked « requested » (sharing it with tablets is never ticked for you).
- Plugins: a plugin's tab shows **the icon of its page** instead of 🧩 when it has one (small image from the page's own folder, through the app; looked up again when the page restarts). « 📱 Also on tablet and phone (through the app) ».

### Fixed
- Plugins: a Node plugin started with **Node 25 or later** (including the portable version) could no longer reach the app or open its page, because these Node versions also block the network. The app opens the network for it (`--allow-net`); its files stay limited to its folder.
- Tablet or phone whose link no longer works (device removed on the PC, or an old link holding the PC's token): the ship functions, emotes, Morse and view saves now show « scan the QR code again » instead of flashing ⚠ or « cannot save », and ⚙ Options is hidden on that page.

## [0.3.15] — 2026-11-24

### Added
- Web app: **view templates**. **＋** offers *Blank* or **Xeneon Edge – pilot** (pilot station for a wide 2560×720 touch screen); the new view can be edited like any other. Import files in `docs/vues/` (`npm run templates:export` regenerates them).
- Web app: **one-third** width sections (**−** / **+**: third ↔ half ↔ full) and **tall sections** (↕, two rows: two sections can stack beside it), for wide screens.
- Web app: **Cockpit** look (centered clipped-corner buttons, lit in blue; one-line gauges). Self-destruct and eject are always red.
- Web app: new item styles — **heading tape** (heading), **switch** (ship functions), **slide** or **hold** to confirm an action — and the **BOOST** light (`ship_info` / `boost`).
- Web app: **free placement** — a dragged item lands in the column where you drop it; the slots before it stay empty (to center a button, leave a gap…). On a phone, items simply follow each other.
- Web app: **Line** style for every value (name on the left, value on the right, the height of a bar), e.g. decoys and noise.
- Web app: items as narrow as **1 slot of 16** (every item except warning lights and *My ship*). Width is set with **−** and **+**, with the slots taken shown in between (1, 2, 4, 6, 8…).

### Fixed
- Web app: press-and-hold (eject) — the progress did not animate (ring on the grid, item filling up in a view).
- Web app: **Tablet / phone** window — the QR code sometimes stayed a broken image after turning on network access (or changing network card) from the window; it now shows right away, and a failed load is retried.
- API contract **1.11.0**: `GET /api/v1/views/templates`, `POST /api/v1/views` with `template`, `third` width, `0.25` size, `tall` section, `cockpit` look, `tape` / `switch` / `slide` / `hold` styles, `col` column, `line` style, `words` (both state words) on ship functions.

## [0.3.14] — 2026-11-24

### ⚠ Breaking change
- **Ship Toggle is merged into Ship Action** and no longer appears in the Stream Deck action list. **Nothing to redo**: Ship Toggle keys already on your Stream Deck keep working. Their settings (function, mode, style, red warning) are converted to Ship Action automatically the first time they appear, and they now open the Ship Action panel. For a new key with a live state, pick **Ship Action** and choose the function (landing gear, lights, VTOL…).
- **Ship Action keys set to a function with a state look different**: they show the real state instead of a fixed icon. To get the old look back: *Image* → **No state (fixed icon)**.
- **A Ship Action press takes the state into account**: "On" on a function that is already on no longer sends anything (✔). Outside a ship, or when the state is unknown, the command is sent as before.

### Added
- Ship Action: **live state on the key** for landing gear, lights, VTOL, decoupled, G-safe, cruise, ESP, advanced HUD, night vision, NAV / SCM mode, power, doors and locks. Styles A Text, B LED and C Filled, and a red warning when doors or locks are open.
- Ship Action: **the icon changes with the state** (lights with a glow, eye open or closed, padlock open or closed, door ajar, shield full or dashed…), with a short "pop" when it changes and an animation while moving (VTOL rotates, the others blink orange). The landing gear keeps its icon.
- Ship Action: **ESP** and **cruise** (display only: the game has no command for it) are in the list.

### Fixed
- **The title typed in the Stream Deck now shows** on Ship Action (function with a state), Actor Display and Ship Display, dials included. It replaces the default name ("Health", "Gear"…); empty title = default name. If "Show title" is ticked, only the Stream Deck title shows (no duplicate).

## [0.3.13] — 2026-11-23

### Added
- **Portable web app** `sc-telemetry-web-<version>-portable.zip` (`npm run build:portable`): the same app started with the official, signed `node.exe`, for PCs where **Windows Smart App Control** blocks the unsigned exe. The `README.txt` inside (EN / FR) explains how to unblock the zip or the `.cmd` if Windows still blocks it.
- Web app: **customize a view** (padlock open). View **look**: *Standard* or *Ship HUD* (cockpit-screen frames, monospaced figures, in your theme's colors). A **⚙** button on each item: a custom **display name** (any language, emojis; the API and the Stream Deck keep the game names) and a gauge **style** — card, ring, arc, bar, vertical bar, segments, vertical segments or big number. For the balance, a **scale**: auto (15.0M), thousands (15,021k), millions (15.02M) or every digit.
- Web app: **item width in slots** (1, 2, 3, 4, 6 or 8; 8 per row in a full-width section, 4 in a half section or on a phone), with a “2 → 3” button like the sections'. Existing views keep their layout.
- Web app: per-device **number format** in ⚙ Options (same as language, 1 234,5 or 1,234.5), independent of the page language.
- API contract **1.10.0**: `look` on a view; `label`, `display` (`style`, `length`) and widths 0.5 to 4 (`size`) on an item; `amount` (raw amount) on the balance.

### Changed
- **Percentages truncated like in the game** (98.87% → 98%, instead of 99), on Stream Deck keys and in the web app.
- Web app: the **language** is picked with one button per language (Français / English) in ⚙ Options.
- Web app: in edit mode, an item's buttons form a bar above its content instead of covering it.

### Fixed
- API contract: the texts still said dangerous actions were refused (wrong since 0.3.9); the `dangerous_action` refusal code, never returned, is removed.

## [0.3.12] — 2026-11-23

### Added
- Web app: **export / import a view** (padlock open, **⇪ Export** / **📥 Import**) — one view or all your views, as a dated `.json` file (backup) or as a **copy-and-paste code** `SCTD1:…` (Discord, Reddit…). Before importing, a preview shows which version exported it and lists the items your version cannot read (left out, the rest is imported); imported views are added to yours (10 at most), nothing is replaced. API contract **1.9.0**: `GET /api/v1/views/export` (`?id=`, `&as=code`), `POST /api/v1/views/import` (`?dry_run=1` for the preview).

### Changed
- READMEs brought up to date with versions 0.3.8 to 0.3.11 (sensitive actions, Flight ready, web app on Linux under Wine…).

## [0.3.11] — 2026-11-23

### Added
- Web app, **Ship** tab: a big **✈ Flight ready** button (`v_flightready`, command only — the game sends no "ready" state) and a one-line **character summary** above the ship card — health, hunger, thirst, oxygen (coloured by level) and a breathable-air note; hide it with ✕ or in ⚙ Options (per device).
- Web app, **Character** tab: an **Actions** row — star map, wipe visor, mobiGlas, flashlight.
- Web app, 🐞 **Debug** tab: **actions sent** log (last 200: time, action, origin, character position, the game's answer, response time), *Errors only* / *Copy* / *Clear*, included in the recording. A button showing ⚠ tells why when hovered. API contract **1.8.0**: `actions` in `GET /api/v1/debug` and in the recording, `DELETE /api/v1/debug/actions`.
- Web app: **update check** — at start, then daily (can be turned off in ⚙ Options → *Updates*), the app reads the latest GitHub release; a newer one shows a **⬆ x.y.z available** badge and **Open GitHub ↗**. Nothing is downloaded automatically, no data is sent. API: `GET` / `PUT /api/v1/update`, `POST /api/v1/update/check`.

### Changed
- Web app: no more references to the Stream Deck in the page and the API docs (the app stands on its own); the tile-press description no longer claims dangerous actions are never sent.

## [0.3.10] — 2026-11-23

### Added
- Web app: **🐞 Debug mode** (⚙ Options → *Advanced*, per device) — a **Debug** tab with everything the game sends, raw and read only: sections with their age or **All** at once, full tree with the schema fields the game does not send in grey, filter, freeze, copy JSON / path, last events, frames per second, and **⏺ Record** to download every raw frame as `.json` (up to 10 000 frames) for a bug report. API contract **1.7.0**: `GET /api/v1/debug`, `POST` / `DELETE /api/v1/debug/recording`.

## [0.3.9] — 2026-11-22

### Changed
- **Sensitive actions on keys and in the web app**: opening / unlocking doors and ports, self-destruct, emergency exit and turning main power off are now offered and sent in **one press** (they stay refused to the AI). **Eject** must be **held 1.5 s** — a red ring fills up with the time left, releasing earlier cancels (Ship Action key, grid tile, view item).
- **Ship Toggle**: doors (close / open), door locks (lock / unlock) and main power (on / off) now work both ways.
- **Red warning only in a dangerous state** (doors open, locks open): red outline, ⚠, state word in red — nothing when closed / locked. Turn it off per key on Stream Deck (*Warning* checkbox) or for the whole web app in ⚙ Options (per device). API: `danger: true` on ship functions in a dangerous state, `hold: true` on grid tiles that must be held. API contract **1.6.0** (also: `cruise` function, `readOnly`).

### Added
- **Cruise control** (Alt+C) as a ship function, **read only**: ON / OFF on Ship Toggle, in the web app's *Ship* tab and views (dashed outline, a press does nothing — the game has no command for it). API: `cruise` function id, `readOnly: true` on functions the game cannot control. Checked in game on the Lightning F8C. The speed limiter value (mouse wheel) and the Corsair's wings are not sent by the game, so not shown.
- Web app: **❓ Enable telemetry** button, shown while the game sends nothing (also in *About*): step-by-step guide for Star Citizen 5.0 (create `user.cfg` in the game channel folder, add `server.game.telemetry.enabled=1`, launch the game, check `Game.log`) and the 4.10.3 LIVE command, with *Copy* buttons. The app still never touches the game's files.
- Web app: **color themes** — Default, Green cockpit, Amber, Night blue and Light (day), plus an accent color of your choice, remembered per device (your tablet can differ from your PC). OK / warning / danger colors stay readable in every theme.
- Web app: **⚙ Options** window gathering appearance, language, automatic view, tablet / phone access and help (enable telemetry, About, API); the header keeps only the game status, the views padlock and ⚙ Options.

### Known limitation
- 5.0 PTU: the game does not send the door state yet and refuses the door / lock / port commands through the API (in-game keys work; tested on the Avenger Titan and Corsair). *Doors* and *Door locks* show "—" until CIG wires them.

### Fixed
- Web app: the header buttons overflowed the screen on phones; they now wrap.

## [0.3.8] — 2026-11-22

### Added
- **Morse Code** (Stream Deck) and web app API: Morse code with the **ship's lights** as well as the flashlight (*Light* setting, `light: "ship_lights"` in `POST /api/v1/morse`, contract **1.4.0**); the lights are switched on / off explicitly and left off at the end. Existing keys keep the flashlight.
- Web app: **Morse in your views** — *Morse message* item (saved text, flashlight or ship lights, dot length, repetitions, set with ✏️; lit while it is being sent) and *Free Morse* item (type a message on the spot, flashlight ⇄ ship lights; the last text is kept on the device). Pressing any Morse item during sending stops it. Views API: `settings` on `morse` / `morse_free` items, `morse` in the `state` event (contract **1.5.0**).
- **Current letter** while sending Morse: the letter and its code (lit sign highlighted, `␣` between words, current round when repeated) show on the Stream Deck **Morse Code** key, in the views' Morse items and on the grid's Morse tile. API: `morse.progress` in the `state` event.

### Changed
- GitHub repository renamed **Sokren/sc-telemetry-deck** (old links redirect); links updated.

## [0.3.7] — 2026-11-21

### Added
- **Ship Display**: **ship** (manufacturer, model, flying / landed), **shields** and **hull** (shields drain in NAV mode), **speed**, **vertical speed** (signed), **radar altitude**, **G-force** and **boost reserve** ("Boost ▲" while engaged, red when critical), **hydrogen** — checked in flight on the Arrow and the Lightning F8C.
- Web app: **My ship** card (model, manufacturer, state, mode, role, readable seat — e.g. "Co-pilot" — with the technical seat name as info, boost, key instruments) at the top of the *Ship* tab and in the views' *Add* menu; **Vertical speed**, **G-force** and **Boost** instruments; ship model in the API (`shipStatus.model`, `boostEngaged`); API contract **1.3.0** (additive, also covers the 0.3.5–0.3.6 instrument additions).

### Fixed
- Web app: radar altitude showed the game's "out of range" value (3.4e38) instead of "—".
- Web app: hull showed 0 % red when the game does not send it; now "—".

## [0.3.6] — 2026-11-21

### Added
- **Ship Display**: **weapons ready to fire** ("1 / 2", colored gauge), **active weapon group** ("All" for group 0, then 1, 2… as in game) and **gimbals** (locked / free). Display only.
- Web app: **Weapons ready**, **Weapon group** and **Gimbals** instruments (Ship tab, API, views).
- Web app: **🔁 Auto** — automatic view change per device: tab or view on foot / seated / EVA (default: on foot → *Character*, seated → *Ship*), after 2 s in the same position, never while editing; a tab changed by hand is kept until the next change of position.

## [0.3.5] — 2026-11-21

### Added
- **Ship Display** (Stream Deck): the ship's **countermeasures** live — decoys and noise together ("45 / 3") or one of them — on a key (value + colored gauge) or a Stream Deck + dial. 100 % = the largest stock seen for this ship model while a display is visible (the game does not send the maximum). Display only: the game exposes no command to fire countermeasures.
- Web app: **Decoys** and **Noise** instruments in the *Ship* tab, the API and the views' *Add* menu.

## [0.3.4] — 2026-11-21

Web app only (Stream Deck plugin unchanged since 0.3.2).

### Added
- **Your views**: build your own tabs (first one: *My view*; **＋** adds more, up to 10) with named sections (half or full
  width) and items picked from an **Add** menu: vitals, instruments, warning lights, ship functions, actions, emotes.
  Drag and drop (mouse or touch), 1× / 2× sizes, padlock to edit / rename / delete. Saved in the app (`view.json`) and kept
  across restarts; each view is saved on its own, so two screens can edit two views at once.
- `?view=<id>` link opens a given view; on a phone the tabs become a list.
- **Tablet / phone access** (📱, PC only): local network switch (off by default), **QR code** and full address hidden every
  time the window opens (no IP on screen), *Copy link*, *Open on [view]*, *New token*, connected-device count without
  addresses, network-card choice (virtual cards left out). Advanced opt-in: listen on all interfaces (0.0.0.0) with a
  warning and a confirmation.
- **About** window: app version, checked game version, whether actions are available, GitHub links.
- API contract 1.2.0: `/api/v1/views`, `/api/v1/lan`, `/api/v1/lan/token`, `/api/v1/lan/qr`, `views` event.

### Third-party
- QR codes made with [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT), built into the exe.

## [0.3.3] — 2026-11-21

### Added
- Web app: **all 34 player emotes** in the *Character* tab, read live from the game, ✔ / ⚠ when pressed.
- Web app: **app version** next to the title (hover: game version of the embedded schema).

### Docs
- **Star Citizen 4.10.3 (LIVE)** setup: `setx GRPC_CLIENT_SERVER_ENABLED true` (display only; actions need 5.0).
- Beta notice and per-version limits in the README.

### Game
- Schema checked on 5.0 PTU build 13248297 (5.0.202.10025): unchanged (112 actions).

## [0.3.2] — 2026-11-21

### Added
- Detection of game versions without action commands (e.g. 4.10), through the game's API alone:
  Stream Deck keys show ⚠ with a clear log message, the web app shows a banner, displays keep working.
- API: `actions` field (`available` / `unsupported` / `unknown`) in `GET /api/v1/status` and the `status` event
  (contract 1.1.0, additive).

## [0.3.1] — 2026-11-21

### Added
- **`sc-telemetry-web.exe`**: the web app as a single executable — no Node.js needed, the page opens on double-click.
- Updated `sc_extrait.desc` / `actions.json` placed next to the exe are used instead of the embedded ones (after a patch).

### Note
- The exe is not signed: Windows SmartScreen may warn the first time (*More info → Run anyway*).

## [0.3.0] — 2026-11-21

### Added — Stream Deck
- **Ship Toggle**: 17 ship functions with their live state (landing gear, lights, VTOL, transformation, decoupled,
  G-safe, proximity assist, ESP, advanced HUD, night vision, NAV/SCM, engine / weapon / shield power, main power,
  doors); toggle / on only / off only; three styles (text, LED, filled).
- **Ship Action**: every ship and seat command; on / off / toggle variants merged into one entry with a mode setting
  (existing keys converted automatically).
- Dangerous actions (self destruct, eject, power off, opening / unlocking doors) are never offered nor sent.

### Added — web app (preview)
- Button grid, *Character* tab (position, crew role, 13 vitals) and *Ship* tab (instruments, warning lights,
  clickable functions), live, French and English.
- Documented public API (OpenAPI / Swagger at `/api/docs`), token required, this PC only.

## [0.2.0] — 2026-11-21

### Added
- **Actor Display**: a character vital on a key (value + colored gauge) or on a **Stream Deck + dial** (rotate to change
  the value): health, oxygen, hunger, thirst, temperatures, heart rate, gravity, pressure, radiation, intoxication,
  breathable air, balance. "—" when the game is closed or the character has not spawned.
- One shared telemetry stream, opened only while a display is visible.

## [0.1.0] — 2026-11-20

First release.

### Added
- **Actor Action**: character actions (mobiGlas, flashlight, star map, visor wipe) and the 34 emotes, from a grouped list.
- **Morse Code**: flashes the flashlight in Morse code (text, dot length, repetitions).

### Known issues
- In 5.0 PTU the game accepts the `mobiglas` action but does not open the mobiGlas.

[0.5.6]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.6
[0.5.5]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.5
[0.5.4]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.4
[0.5.3]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.3
[0.5.2]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.2
[0.5.1]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.1
[0.5.0]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.5.0
[0.4.0]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.4.0
[0.3.15]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.15
[0.3.14]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.14
[0.3.13]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.13
[0.3.12]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.12
[0.3.11]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.11
[0.3.10]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.10
[0.3.9]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.9
[0.3.8]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.8
[0.3.7]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.7
[0.3.6]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.6
[0.3.5]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.5
[0.3.4]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.4
[0.3.3]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.3
[0.3.2]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.2
[0.3.1]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.1
[0.3.0]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.3.0
[0.2.0]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.2.0
[0.1.0]: https://github.com/Sokren/sc-telemetry-deck/releases/tag/v0.1.0
