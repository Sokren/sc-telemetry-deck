# SC Telemetry Deck

**EN** English · 🇫🇷 [Français](README.fr.md) · 📜 [Changelog](CHANGELOG.md)

**Web app** for **Star Citizen**, built on the game's local telemetry API (gRPC, `127.0.0.1:2942`): your ship, your character and your commands in a browser, on the PC, a tablet or a phone.

<p align="center"><img src="docs/images/app-pc-tablet-phone.png" width="100%" alt="The app on a PC (Instrument panel), a tablet (Quick Commands) and a phone (Ship)"></p>

- See the state of your ship and your character live: shields, hull, fuel, speed, health, oxygen, temperatures…
- Trigger the actions the game exposes (emotes, flashlight, lights, landing gear, master mode…) and see the real ship state on the button.
- Build your own views, one per screen.
- Open the game to your other tools: documented API, VoiceAttack, plugins.
- No game modification, no memory reading: only the local API the client provides.
- 🤖 Designed and tested in game by Sokren, developed with AI help (Claude Code): see [Use of AI](#use-of-ai).
- You have a Stream Deck? Use [StarDeck](https://developers.robertsspaceindustries.com/resources/streamdeck/), CIG's official plugin. The Stream Deck plugin of this project is [deprecated](#stream-deck-plugin).

> [!NOTE]
> **Star Citizen 5.0 is LIVE.** The game's local API needs a **passphrase**: copy it from the game's options and paste it in the app (see [Installation](#star-citizen-50-live-game-options)).

> ⚠️ Unofficial community project, not affiliated with Cloud Imperium Games or Elgato. CIG documents the game's telemetry API since December 18, 2026, without any guarantee that it stays the same: it can change with any patch. Problems or ideas: [Issues](../../issues).
>
> This is an unofficial Star Citizen fan site, not affiliated with the Cloud Imperium group of companies. All content on this site not authored by its host or users are property of their respective owners. Official website: [robertsspaceindustries.com](https://robertsspaceindustries.com).
>
> Some ships of the hologram are drawn by eye with the help of CIG's official Fankit. This site is not endorsed by or affiliated with the Cloud Imperium or Roberts Space Industries group of companies. All game content and materials are copyright Cloud Imperium Rights LLC and Cloud Imperium Rights Ltd.. Star Citizen®, Squadron 42®, Roberts Space Industries®, and Cloud Imperium® are registered trademarks of Cloud Imperium Rights LLC. All rights reserved.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/made-by-the-community-white.png">
    <img src="docs/images/made-by-the-community-black.png" width="150" alt="Star Citizen: Made by the Community">
  </picture>
</p>

## Contents

- [Demo](#-demo)
- [Features at a glance](#features-at-a-glance)
  - [Screenshots](#screenshots)
- [What's new in 0.5.6](#whats-new-in-056)
- [What's new in 0.5.5](#whats-new-in-055)
- [Requirements](#requirements)
- [Installation](#installation)
- [Plugins](#plugins)
  - [Stream Deck plugin](#stream-deck-plugin) (deprecated)
  - [Plugins by the same author](#plugins-by-the-same-author)
- [Web app](#web-app)
  - [Tabs](#tabs)
  - [Views](#views)
  - [Overlays](#overlays)
  - [Options](#options)
  - [Game on another PC](#game-on-another-pc)
  - [Game schema](#game-schema)
  - [5.0 data](#50-data)
  - [Debug tab](#debug-tab)
  - [Logs](#logs)
- [Tablet and phone](#tablet-and-phone)
- [Connect other tools](#connect-other-tools)
  - [Public API](#public-api)
  - [External access](#external-access)
  - [VoiceAttack](#voiceattack)
  - [Install and manage plugins](#install-and-manage-plugins)
- [The game API at a glance](#the-game-api-at-a-glance)
- [Known limitations](#known-limitations)
- [Development](#development)
- [Contributing](#contributing)
- [Use of AI](#use-of-ai)
- [License](#license)

## 🎬 Demo

[![SC Telemetry Deck — demo video](https://img.youtube.com/vi/m7dSLhBj_5g/hqdefault.jpg)](https://youtu.be/m7dSLhBj_5g)

[Watch on YouTube](https://youtu.be/m7dSLhBj_5g)

Shorts:

<table>
  <tr>
    <td width="33%" align="center" valign="top"><a href="https://youtube.com/shorts/qpHkDwWMgmc"><img src="docs/images/short-whats-new.jpg" width="240" alt="What's new in 0.5.6"></a><br><b>What's new in 0.5.6</b><br>30 seconds</td>
    <td width="33%" align="center" valign="top"><a href="https://youtube.com/shorts/JdnSEFixclM"><img src="docs/images/short-overlays.jpg" width="240" alt="Overlays: install and usage"></a><br><b>Overlays: install and usage</b><br>42 seconds</td>
    <td width="33%" align="center" valign="top"><a href="https://youtube.com/shorts/msgEhhEgfoI"><img src="docs/images/short-devices.jpg" width="240" alt="Connect a phone or a tablet"></a><br><b>Connect a phone or a tablet</b><br>1 min 20 s</td>
  </tr>
</table>

## Features at a glance

| Feature | What you can do |
|---|---|
| 📊 **Live state** | Follow your ship (shields, hull, fuel, speed, warning lights, weapons, quantum travel) and your character (health, pulse, oxygen, hunger, thirst, temperatures, tracked mission). See [Tabs](#tabs). |
| 🎛️ **Commands** | Landing gear, lights, VTOL, power, doors, ATC, charged pings, 34 emotes… The buttons show the real state of the ship, and you must hold the button to eject or to cut the power. |
| 🪟 **Overlays** | Show the cards you choose over the game, place them with **Home** and hide them with **Insert**. See [Overlays](#overlays). |
| 🎥 **Stream and OBS** | Show a view, a section or a card in OBS: copy its **OBS link** and paste it in a **Browser** source. Each overlay can also be hidden from captures. See [Overlays](#overlays). |
| 🧩 **Views and cards** | Build up to 10 views, change the app's tabs, choose the content, size and style of each item, then share a view with a code. See [Views](#views). |
| 🎨 **Themes** | Pick one of 6 themes and your accent color, a palette per view, a color per section or per item. See [Options](#options). |
| 🚀 **Hologram** | See your ship in 3D in the middle of the shields, with its landing gear, wings and hull state: 197 ships, made with AI help. |
| 📱 **Tablet and phone** | Turn an Android device, an iPhone or an iPad into a touch panel: one QR code to scan, nothing to install. See [Tablet and phone](#tablet-and-phone). |
| 🔒 **Security** | Keep your data at home: the app reads the game's local API, on your PC, and sends your game data to no online service. To the tablet and phone, the connection is **encrypted (HTTPS)** by default. Each device has its own access, which you can remove. See [Security](#security). |
| 🔁 **Automatic view** | Open the right tab by itself when you are on foot, in EVA, piloting, mining or salvaging. |
| 🎙️ **VoiceAttack plugin** | Fly by voice with the **VoiceAttack 2** plugin, included in each release: orders, spoken answers and alerts, in English and French. See [VoiceAttack](#voiceattack). |
| 🔌 **Other plugins and API** | Add plugins such as [WingRock](https://github.com/Sokren/wingrock) (mining), or connect your own programs with the documented API, each with its own rights. See [Plugins by the same author](#plugins-by-the-same-author) and [Public API](#public-api). |
| 🌍 **English and French** | Change the language and the number format in the Options, on each device. |

### Screenshots

The overlay screenshots come from real gameplay. The others show the real app with simulated data.

<p align="center"><img src="docs/images/overlay-shields-health.jpg" width="100%" alt="Health and shield overlays over the game, in front of a moon"></p>

<table>
  <tr>
    <td width="50%"><img src="docs/images/app-ship.png" width="100%" alt="Ship tab"><br><b>Ship</b> — shields, gauges, flight and weapons</td>
    <td width="50%"><img src="docs/images/app-character.png" width="100%" alt="Character tab"><br><b>Character</b> — vital signs, environment and mission</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/app-quick-commands.png" width="100%" alt="Quick Commands tab"><br><b>Quick Commands</b> — the piloting and navigation buttons</td>
    <td width="50%"><img src="docs/images/app-rpg-sheet.png" width="100%" alt="RPG sheet tab"><br><b>RPG sheet</b> — identity, mission and resources</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/app-ship-holograms.png" width="100%" alt="Page of the ships in 3D"><br><b>Every ship</b> — the 3D page, without starting the game</td>
    <td width="50%"><img src="docs/images/app-xeneon-view.png" width="100%" alt="Xeneon Edge – pilot view, on a wide screen"><br><b>Xeneon Edge – pilot</b> — a view ready for a wide screen</td>
  </tr>
</table>

The same cards in the six themes (**⚙ Options › Display**):

<p align="center"><img src="docs/images/themes.png" width="100%" alt="The six themes: Default, Green cockpit, Amber, Night blue, Cyan (HUD) and Light (day)"></p>

## What's new in 0.5.6

- **Overlays over the game**: show the cards of the app, your views or a plugin over Star Citizen, on a see-through background. **Home** places them, **Insert** hides them. Each one can be left out of OBS. This needs an optional program: see [Overlays](#overlays).
- **Tabs and views your way**: change the app's own tabs, copy them into a view, pick your colors, and go back to the original when you like. See [Views](#views).
- **Ship tab redrawn** in the style of Character and Quick Commands, with every ship function as a key.
- **Xeneon Edge – pilot view redrawn**: a large Ship · Flight screen on the left, the same sizes in every look and more modern bars. A view already made keeps its items: make a new one to get them.
- **Charged pings**: three buttons in Quick Commands, with the time you choose (⚙ Options › Ship).
- **Ships with 1 or 2 shields**: they now always show four sides. An option shows them as the game sends them.
- **Coupling, G-Safe, speed limiter, proximity**: their tiles show the right state, and their buttons work again. ESP and Stability are display only, because the game ignores their commands.
- **External access under watch**: after 5 refused calls within 10 minutes, the app pauses the access and tells you. In the logs, identical calls take a single line, and those that need your attention are highlighted.
- **Lowered gauges**: when the game lowers the max of a gauge, for example health after a serious injury, the part out of reach is hatched red.
- **API in English**: the texts of the app's API are in English by default, with the game's own words (COUPLED, DEPLOYED…). Add `?lang=fr` for French. The app stays in the language you chose.
- **Hologram**: nine ships redrawn look more like the real ones, and a page shows every ship in 3D, without the game (**☰** › **Docs**, at the top of the app).
- **What's new in the app**: it shows the first time you start a new version, and you can read it again in ⚙ Options › Help › What's new.
- The app always opens on the **Character** tab.

## What's new in 0.5.5

- **Hologram of your ship**: the ship you fly shows in 3D in the middle of the shields, with its flame, landing gear, wings and hull state; a tap opens it in large. The ships were made with AI help, from pictures of the ships: there may be mistakes. **⚙ Options › Ship** brings the app icon back.
- **Character status**: a badge in the Character tab says where your character is (on foot, pilot, gunner, EVA, downed…), with a warning next to it when the air is not breathable.
- **Plugin settings**: one tab holds the pages only used to set a plugin up. A plugin tab no longer stays on "This content is blocked" after the app restarts.

The details of these versions and all the earlier ones are in the [changelog](CHANGELOG.md).

## Requirements

| | Minimum version |
|---|---|
| Star Citizen | **5.0 (LIVE)**: display and actions |
| Stream Deck software | 7.1 (only for the deprecated Stream Deck plugin) |
| Windows | 10 or 11 (the web app also runs on Linux with Wine) |
| Node.js | 24 (development only) |

## Installation

### 1. Enable telemetry in Star Citizen

The local telemetry server is **disabled by default**. Turn it on in the game options or in `user.cfg`. The web app repeats these steps with the **❓ Enable telemetry** button, shown while the game sends nothing.

#### Star Citizen 5.0 (LIVE): game options

These steps follow CIG's official guide, [Telemetry API › Enable the Service](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/#enable-the-service).

1. In the game, open **Options** and select the **Comms, FOIP, VR & Head Tracking** tab.
1. Set **Game Telemetry** to **Yes**. The service starts at once and listens on `127.0.0.1:2942`.
1. To trigger actions from the keys and the web app, set **Game Telemetry Actions** to **Yes** (off by default).
1. Optional: set **Game Telemetry Debug Info** to **Yes** to add the frame rate, the thread and GPU times, the ping and the shard (refreshed once per second). The FPS and ping displays need it.
1. Leave **Local Services Access** on **Local Only**, unless the game runs on another PC (see [Game on another PC](#game-on-another-pc)).
1. Click **Game Telemetry Passphrase** to copy it, then paste it in the web app (**⚙ Options › Game › Game passphrase**) or in the Stream Deck plugin (**Game connection**, at the bottom of a key's settings). **Regenerate** makes a new passphrase and the game closes the open connections: paste the new one.
1. Spawn your character. The character, ship and weapon values arrive once it exists. Until then, the keys and the web page show "—".

| Setting | Effect |
|---|---|
| **Local Services Access** | **Local Only** accepts connections from this PC only. |
| **Game Telemetry** | Turns the service on. |
| **Game Telemetry Actions** | Lets the apps trigger game actions. Off by default. |
| **Game Telemetry Debug Info** | Adds the debug statistics to each frame. Off by default. |
| **Game Telemetry Passphrase** | The passphrase the apps must send. |
| **New Game Telemetry Passphrase** | **Regenerate** makes a new passphrase and closes the open connections. |

##### Or with `user.cfg`

1. Close the game, then open the folder of the channel you play on, for example:

   ```text
   C:\Program Files\Roberts Space Industries\StarCitizen\LIVE\
   ```

   Your install folder can be different.
1. Open the `user.cfg` file in that folder. If it does not exist, create it with Notepad: **File > Save as**, name `user.cfg`, type **All files** (not `user.cfg.txt`).
1. Add these lines and save. Each line is one of the options above: **Game Telemetry**, **Game Telemetry Actions** and **Game Telemetry Debug Info**.

   ```ini
   server.game.telemetry.enabled = 1
   server.game.telemetry.trigger.actions.enabled = 1
   server.game.telemetry.debug.displayinfo = 1
   ```

   To choose the passphrase yourself, add `server.game.telemetry.passphrase = <PASSPHRASE>`, where `<PASSPHRASE>` is up to 128 printable ASCII characters. Use no space and no hyphen at either end: the app refuses a passphrase that contains a space, or that starts or ends with `-`. Without this line, the game makes one and saves it in your profile. The same lines work in the game console, without the `=`, for example `server.game.telemetry.enabled 1`.
1. Start the game, then copy the passphrase as in step 6 above.

##### Troubleshooting

- Check that **Game Telemetry** is set to **Yes** in the game options.
- If the game refuses the passphrase, copy it from the game again: a new passphrase replaces the old one.
- Check that no firewall blocks `localhost` port `2942`.
- In `Game.log` (in the channel folder), you must find these lines:

  ```text
  <Register Service> Service 'sc.game.telemetry.v1.GameTelemetryService' registered
  <GameTelemetry> Local services server is running on 127.0.0.1:2942
  ```

  If they are missing, your build does not open the API (builds 5.0.202.35026 to 5.0.205.24958).
- To test the connection without this app, use CIG's **Telemetry Viewer**, in the [Star Citizen SDK](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/).

The service asks for the passphrase but does not encrypt the connection. With **Local Only**, only this PC can connect. Switch it to **External** only on a network you trust.

##### Learn more

Official references from CIG:

- [RSI Developers](https://developers.robertsspaceindustries.com/): the [Telemetry API](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/), the [API reference](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/) and the [SDK downloads](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/).
- [StarDeck](https://developers.robertsspaceindustries.com/resources/streamdeck/): CIG's official Stream Deck plugin, free and open source ([download on the Elgato Marketplace](https://marketplace.elgato.com/), [source code](https://github.com/cig-oss/sc-stardeck-plugin)), a reference implementation of the API.

#### Linux (Wine / LUG)

Thanks to [u173487](https://github.com/u173487) for the first Linux steps ([issue #1](../../issues/1)). The game options or the `user.cfg` lines above should be enough, since the file is in the game folder, inside the Wine prefix. A community member tested it on Linux and it worked for them. The Stream Deck plugin is Windows only. On Linux, use the web app: run `sc-telemetry-web-<version>.exe` with Wine, in the same prefix.

### 2. Download the web app

Get the files from the latest [release](../../releases/latest):

| File | For whom | Installation |
|---|---|---|
| `sc-telemetry-web-<version>.exe` | Browser, tablet, phone, other tools | One file, nothing to install: double-click it and the page opens. The first time, Windows SmartScreen can warn you (unsigned file): **More info > Run anyway**. |
| `sc-telemetry-web-<version>-portable.zip` | PCs where **Smart App Control** blocks the exe (a "potentially dangerous app" window with only **OK**) | Right-click the zip > **Properties** > tick **Unblock**, then **Extract all** and double-click `SC Telemetry Web.cmd`. Same app, started with the official signed `node.exe`, with the [overlay](#overlays) program. Smart App Control may block this program, which is not signed: the rest still works. Details in the zip's `README.txt`. |
| `sc-telemetry-voiceattack-<version>.zip` | You use VoiceAttack 2 | See [VoiceAttack](#voiceattack). |
| `sc-telemetry-overlay-<version>.zip` | You use the exe and want cards of the app over the game | Optional, already in the portable version. See [Overlays](#overlays). |

**You have a Stream Deck?** Use [StarDeck](https://developers.robertsspaceindustries.com/resources/streamdeck/), CIG's official plugin, from the [Elgato Marketplace](https://marketplace.elgato.com/). The SC Telemetry Deck Stream Deck plugin is no longer attached to the releases; its last version, [0.5.0](../../releases/tag/v0.5.0), keeps working with the web app.

To check a downloaded file, compare its SHA-256 fingerprint with the one in the release notes or in the attached `SHA256SUMS.txt` file:

```powershell
Get-FileHash .\sc-telemetry-web-*.exe -Algorithm SHA256
```

If the two fingerprints differ, do not run the file and download it again from the release page.

After a game patch, you can put an updated `sc_extrait.desc` and `actions.json` next to the exe.

## Plugins

### Stream Deck plugin

> [!WARNING]
> **Deprecated.** This Stream Deck plugin is no longer maintained. CIG has released its official Stream Deck plugin, [StarDeck](https://developers.robertsspaceindustries.com/resources/streamdeck/): free and open source, on the [Elgato Marketplace](https://marketplace.elgato.com/) ([source code](https://github.com/cig-oss/sc-stardeck-plugin)). Use StarDeck for your Stream Deck.
>
> The plugin described below is no longer attached to the releases. Its last version, [0.5.0](../../releases/tag/v0.5.0), stays available but gets no more fixes. The web app is not affected.

| Action | Role |
|---|---|
| **Actor Action** | Triggers a character action (mobiGlas, flashlight, star map, visor) or an emote (34). The list comes from the game if it runs, else from the `schema/actions.json` snapshot. ✔ if the game accepts, ⚠ otherwise (reason in the plugin log). |
| **Morse Code** | Flashes the **flashlight** or the **ship's lights** in Morse code: text, dot length (100 to 2000 ms) and repeats are adjustable. While sending, the key shows the current letter and its code. A press stops sending and turns the light off. The flashlight must be off at the start, because the game does not expose its state. Ship lights: seated in a ship, switched on and off, off at the end. A–Z, 0–9 and spaces; accents are removed, other characters ignored. **This is a macro for role-play**: one press sends a series of light toggles. It gives no advantage in game: it only turns a light on and off, as you could with your own key. If CIG asks, the project removes it. |
| **Actor Display** | Shows a character value: health, oxygen, hunger, thirst, temperatures, heart rate, gravity, pressure, radiation, intoxication, breathable air, balance. Since 5.0: mode, location, CrimeStat, armistice zone, tracked mission, FPS and ping. |
| **Ship Display** | Shows a ship value: countermeasures, weapons ready, weapon group, gimbals, model, shields, hull, speed, vertical speed, radar altitude, G-force, boost reserve, hydrogen. Since 5.0: quantum travel, distance left and calibration. |
| **Ship Action** | Ship and seat commands (flight ready, ATC, ping, hail, quantum, modes…). Functions with a state (landing gear, lights, VTOL, decoupled, G-safe, night vision, power, doors, locks…) **show their real state** on the key. |

On **Actor Display** and **Ship Display**:

- A key shows the value and a colored gauge (green ≥ 50 %, orange 25 to 50 %, red < 25 %).
- A Stream Deck + dial shows the value on the touch strip; **rotate the dial to change the value**.
- "—" means: game closed, character not spawned yet, not seated, or a value this ship does not send.
- The game does not send the maximum stock of countermeasures and hydrogen: 100 % = the largest stock seen for this ship model while a display is visible.
- G-force has no known limit, so no color.
- Display only: the game does not allow firing countermeasures, changing the weapon group or locking gimbals from a key.
- FPS and ping need **Game Telemetry Debug Info** in the game options (`server.game.telemetry.debug.displayinfo`).

On **Ship Action**:

- **Mode**: toggle from the state read, turn on only, or turn off only. "Turn on" on a function already on sends nothing.
- **Image**: A text, B indicator, C colored fill, or a fixed icon without state.
- **Red warning**: red outline and ⚠ when doors or locks are open.
- Mode, image and warning are ignored for single commands.
- Sensitive actions (self-destruct, emergency exit, doors, power off…) go out on one press. **Eject** needs a 1.5 s hold: a red ring fills, releasing early cancels.
- Cruise is read-only: use Alt+C in game.
- *Ship Toggle* keys from before 0.3.14 keep working.

Labels follow the Stream Deck software language (French, else English). On keys that draw their own image, the **title** typed in Stream Deck replaces the displayed name; an empty title keeps the default name.

**Game connection** (bottom of every key's settings, shared by all keys): the game passphrase for LIVE, for PTU and, with the **Other channel** box, for another channel; then the channel to use. **Automatic** tries the one that worked last time, then the others. Copy it from the game: **Options › Game Telemetry Passphrase**. Empty = nothing is sent. The state line: green connected, orange game unreachable, red passphrase refused. Once the game has accepted a connection, only the state line and **Change** stay on each key; a refusal unfolds the full block again.

**Game Connection** key: shows the state (channel in green, **—** game unreachable, **✕** passphrase refused, **…** waiting for the game). Press: reconnect at once. Its settings always show the full block.

Plugin log: `com.sokren.sc-telemetry.sdPlugin\logs\`.

### Plugins by the same author

These tools come from the author of SC Telemetry Deck. They work **with the web app only**, not with the Stream Deck plugin on its own.

| Plugin | What it does | Status |
|---|---|---|
| **VoiceAttack 2** | Fly the ship by voice: orders, spoken answers, values on demand and threshold alerts. Included in the release (`sc-telemetry-voiceattack-<version>.zip`). | Available, see [VoiceAttack](#voiceattack) |
| [**WingRock**](https://github.com/Sokren/wingrock) | Mining companion: tells you if a rock breaks with your ship alone, with a gadget, or with several ships. Data from api.star-citizen.wiki. | Available |
| **WingPulse** | Share your own vitals (health, condition) with your group through a relay your org hosts. | Development on hold, see [CIG's terms](#wingpulse-and-wingcrew-on-hold) |
| **WingCrew** | Twitch bot: viewers spend channel points to trigger the game actions the streamer ticked. Dangerous actions stay off unless the streamer enables them. | Development on hold, see [CIG's terms](#wingpulse-and-wingcrew-on-hold) |
| **WingRoom** | Your room follows the game: your lights react to hits, shields going down, low health and more, through Home Assistant or a Philips Hue bridge. Each effect can be turned off, and a gentle mode softens the light changes. | In development, soon |
| **WingDroid** | A small droid on your screen reacts to your flight with moves, beeps and a voice. It can also show on your stream. [Watch the Short](https://youtube.com/shorts/-89o1dSi50A) | In development, soon |

#### WingPulse and WingCrew on hold

Their development is on hold because of CIG's terms for tools that connect to the game, the *Star Citizen Developer Terms*.

**WingPulse** shares your vitals with other players. [Section 5, Player data and security](https://github.com/cig-oss/starcitizen-sdk/blob/6142464dc436238ea2b69ba714de5605272742ea/LICENSE#L49):

> Keep telemetry on the player’s device and connected local peripherals unless the documentation expressly permits a specific transfer and the player enables it. Do not sell player data, pool telemetry across players […]

**WingCrew** lets viewers trigger game actions. [Section 4, Approved interfaces and player control](https://github.com/cig-oss/starcitizen-sdk/blob/6142464dc436238ea2b69ba714de5605272742ea/LICENSE#L39):

> Send only documented commands that the player deliberately initiates, including through a physical button or accessible input.

## Web app

A small local app serves the page to your browser. Run `sc-telemetry-web-<version>.exe`: the page `http://127.0.0.1:8743/` opens with your access token.

### Tabs

- **Character**: name, role or ship, place and status badge (on foot, pilot, gunner, EVA, downed…), vitals (health, pulse, body temperature, oxygen, food, water), environment (breathable air, outside temperature, pressure, gravity, radiation, intoxication), tracked mission, an **Actions** row (star map, mobiGlas, flashlight, helmet, visor, inventory, SOS in Morse) and the **Emotes** menu with its 34 emotes. The star next to an emote pins it in **Favorite emotes** (12 at most, kept on this device).
- **Quick Commands**: Stream Deck-like keys for piloting (gear, lights, VTOL, decoupled, G-safe, night vision, speed limiter, and stability as display only), navigation (ATC, docking, ping, three charged pings with a time you set, quantum), personal actions, power (flight ready, power cut held 1.5 s, shields, weapons) and your favorite emotes.
- **RPG sheet**: identity, balance, place, jurisdiction, armistice zone, CrimeStat, effects, tracked mission, resources and physiology.
- **Ship**: a character summary at the top (health, oxygen, food, water, and a warning when the air cannot be breathed), then the shields and the compass around the hologram of the ship, dials for the hull, boost, hydrogen and quantum fuel, the warning lights, flight, weapons and quantum jump values, and keys grouped by use: **Controls** (with **Flight ready**), **Flight aids**, and **Power, weapons and navigation**. All 25 ship functions are there, clickable except cruise, ESP and stability (display only). Cutting the power and ejecting need a 1.5 s hold.
- **🧭 Instrument panel**: a ready-made view for a tablet next to the keyboard. The warning lights come first, then the Ship section (hologram in the shield ring, speed, radar altitude, notched gauges for hull, hydrogen, quantum fuel and boost, NAV switch), **Navigation** (system, what you are near, the place, jurisdiction, armistice zone, then the quantum drive and an **Open the star map** button: the API cannot choose a destination), the function tiles, the **Commands** card (ATC, flight ready, eject by holding…), the character, the tracked mission and the performance. It does not count in your 10 views.
- **Your views**: see [Views](#views).
- **Plugin tabs**: a plugin can show its page in its own tab. The pages only used to set a plugin up share the **Plugin settings** tab. See [Install and manage plugins](#install-and-manage-plugins).
- **🐞 Debug**: off by default, see [Debug tab](#debug-tab).

A click on a card's title folds it or opens it again. The button on the right of the tabs does it for every card: **Open all** or **Fold all**. The button beside the padlock shows the open tab only, in full screen; **☰** › **Full screen: everything** shows the whole app (both are hidden when the browser does not allow it, for example on iPhone).

### Views

A view is your own layout of items. You can have 10, for example one per screen (PC, tablet, phone).

- **Create**: **＋ New view**. For each of the app's tabs (*Character*, *Quick Commands*, *RPG sheet*, *Ship*, *Instrument panel*), take a full **copy** or an **empty** view with the same look. Or start from a blank view, or from *Xeneon Edge – pilot*, a cockpit for a wide 2560×720 touch screen: it fills the screen without scrolling, best with the **Full screen: this tab only** button. A copy has “(copy)” in its name; rename it when you like.
- **Edit**: open the padlock, then add items with the **Add** menu (vitals, instruments, warning lights, ship functions, actions, emotes, Morse) and move them by drag and drop, with the mouse or a finger. Arrange them in named sections: full width, two thirds, half or third, tall or not. Close the padlock to use the view.
- **Change one of the app's tabs**: open the padlock on *Character*, *Quick Commands*, *RPG sheet*, *Ship* or *Instrument panel*. Every item can be moved, renamed, resized, recolored or removed, health and oxygen included. An orange dot marks a tab you changed. **↺ Reset** brings the original back, and **⧉ Duplicate** copies the tab into a new view. A changed tab does not count towards the 10 views. The overlays of a tab follow your changes.
- **Customize**: pick the view's **look** (*Standard*, *Ship HUD*, *Cockpit*, *Instrument panel*, *Character HUD*). The **⚙** button of an item changes its display name and its style: card, ring, arc, bar, segments, large number, line, heading tape or arc, switch, Stream Deck key, and the drawings of the *Character* and *Quick Commands* tabs (dial, notched bar, pulse trace, HUD key…). Shields have their own **ring** and **segments** styles (one arc per face, the recharge animates), and each face can be its own item. Sensitive actions can require a **slide** or a **1.5 s hold**. An item's width goes from 1 to 16 slots (**−** / **+** buttons).
- **Colors**: **🎨 Colors** sets a ready-made palette for the view, or your own accent, background, card and text colors. **🎨** on a section and **⚙** on an item change their color only. The green, orange and red alert colors stay the same.
- **Morse** (a role-play macro, see **Morse Code** in [Stream Deck plugin](#stream-deck-plugin)): an item sends a saved message (text, flashlight or lights, speed, repeats, set with ✏️), or a message typed on the spot.
- **📡 Ghost signal** (⚙ Options › System › Advanced, this device): the **📡 Ghost** tab of the **Add** menu puts any game field in an item, read as is. The game gives no name or unit: you choose them, and a text or gauge display. The new fields of the last [schema scan](#game-schema) come first. A raw item has a dashed border and a "raw" tag.
- **Share**: **⇪ Export** and **📥 Import** one view or all your views, as a `.json` file or as an `SCTD1:…` code to copy and paste (Discord, Reddit…). The import preview lists the items your version cannot read; imported views are added to yours. Views ready to import are in [`docs/vues/`](docs/vues/).
- **🔁 Auto** (⚙ Options, per device): opens the chosen tab by itself when your character is on foot, in EVA, piloting (seated in a ship), mining or salvaging, after 2 s in the same situation and never while you edit a view. Every tab of the bar can be chosen, plugin pages included. Mining and salvage follow Pilot unless you pick a tab for them.

**Choose your cards**

<table>
  <tr>
    <td width="50%"><img src="docs/images/add-card.png" width="100%" alt="Add menu, with the list of character items"><br><b>1. Add</b> — pick an item: character, ship, game, actions, emotes or Morse</td>
    <td width="50%"><img src="docs/images/card-style.png" width="100%" alt="Settings of an item: name, color and style"><br><b>2. Set up</b> — change its name, color and style with <b>⚙</b></td>
  </tr>
</table>

To go faster, **＋ New view** starts from a tab or a ready-made template:

<p align="center"><img src="docs/images/new-view.png" width="75%" alt="New view window: copy a tab or start from a template"></p>

Views are saved in `view.json`, next to `settings.json`, and survive an app restart. A link ending in `?view=<id>` opens a view directly.

### Overlays

Show parts of the app over the game, on a see-through background: a card of the Character, RPG sheet, Ship or Instrument panel tab, a [view](#views) you made, one section of it, or a [plugin](#install-and-manage-plugins) that offers one.

[Watch the Short: install and usage](https://youtube.com/shorts/JdnSEFixclM) (42 seconds)

1. With the portable version, the overlay program is already there: skip this step. With the exe, download `sc-telemetry-overlay-<version>.zip` from the [release](../../releases/latest) and extract its `overlay` folder next to the app.
1. In the game, open **Options › Graphics** and set **Window Mode** to **Borderless Window**. A game in full screen hides the overlays.
1. Open **⚙ Options › Connections › 🪟 Choose the overlays** and turn on what you want to see. The choices are sorted by tab, and each overlay follows its tab: same content, look and colors, your own changes included. The overlay program starts by itself. The **📖 Guide** button of this window gives these steps too.
1. **Settings**, on each overlay, opens its background, content and OBS. **Content** chooses what it shows: only the health in **Vital signs**, for example.
1. Drag each overlay where you want it, change its size, then press **OK**. A side closes or opens the empty room, and the text keeps its size. A corner makes everything bigger or smaller. The button next to **OK** opens and closes the options of the overlay: original size (**↺**), background (**◐**), OBS, and **✕** to stop showing it.

Choosing the cards and their content, then placing them in the game with **Home**:

<p align="center"><img src="docs/images/choose-overlays.png" width="75%" alt="Overlays window: choice of the cards and their content"></p>

<p align="center"><img src="docs/images/overlay-placement.jpg" width="100%" alt="Placing the overlays in the game, with a frame around each one"></p>

| Shortcut | Effect |
|---|---|
| Home | Place the overlays (the game lets go of the mouse meanwhile), or finish placing |
| Insert | Hide or show all the overlays |

The overlay program looks at the state of these keys only (Home, Insert, and Shift, Ctrl and Alt, which must be up), so that they also work while the game holds the mouse. If the game runs as administrator, Windows may block them.

> [!WARNING]
> **Buttons cannot be clicked in an overlay.** In the game, the mouse goes through it. Buttons show their state (lights on, gear down…), but to press them, use the app in a browser, on a tablet or on a phone.

Overlays appear as soon as the game sends data, from its main menu on, with dashes until your character is in the world. Once there, a card about a ship, a jump or a mission shows only when there is one.

In combat, shields down:

<p align="center"><img src="docs/images/overlay-combat.jpg" width="100%" alt="Overlays during a fight, shields down"></p>

The overlay program only shows pages of the app and of the plugins you accepted, in its own windows. It does not touch the game: no change to its files, no memory reading. It stops when you close the app.

**Visible in OBS**, in the **Settings** of each overlay, chooses who sees it (also the **OBS** button while placing):

- **On**: OBS shows it with a **Display Capture**, like Discord and Windows screenshots. **Game Capture** only films the game, so it never shows overlays.
- **Off**: it stays on your screen only (Windows 10 version 2004 or later).

**OBS links**: **OBS link**, in the same **Settings**, copies the address of an overlay. Paste it in a **Browser** source, with the width given when you hover the button. This works without the overlay program, and for an overlay hidden from captures. The link only works on this PC and only reads the game state. Do not show it on stream. OBS can keep about five of these links live at the same time: to show more cards, put them in one view and use its link.

### Options

**⚙ Options** has six tabs:

- **Display** (this device): color theme (Default, Green cockpit, Amber, Night blue, Cyan (HUD), Light (day)) and accent color, language, number format (`1 234,5` or `1,234.5`), automatic view, foldable cards.
- **Ship** (this device): four sides for ships with 1 or 2 shields, hologram or app icon in the middle of the shields, position of the heading on the Instrument panel and Ship tabs, position of the warning lights on the Instrument panel, character summary at the top of the Ship tab, red outline in a dangerous state, charge time of the pings in seconds.
- **Game**: the game passphrase (PC only), the [game address](#game-on-another-pc) (PC only) and the [game schema](#game-schema) (scan on the PC only, read-only elsewhere). A red **!** on **⚙ Options** and on this tab means the game refuses the passphrase.
- **Connections**: Tablet / phone, External access, Plugins and [Overlays](#overlays) (PC only).
- **System**: updates, Logs (PC only), Advanced (Debug mode and 📡 Ghost signal, this device).
- **Help**: getting started, What's new, About. The What's new window also opens by itself on the PC, the first time you start a new version.

**Find an option…**, at the top of the window, searches every tab: type “shield” or “ping”, for example. Options opens on the last tab used, or on **Game** when the game refuses the passphrase.

**☰**, next to **⚙ Options**, holds the full screen of the whole app, **Docs** (every ship in 3D, the API pages and the guides) and the app's version. In the top bar, 🧩 counts the plugins running and 🔑 the new calls of external access: their text shows when something needs your attention. On a phone, they are in **☰** as long as all is well.

**Updates**: the app checks GitHub at startup, then every day, for a newer main version (pre-releases ignored). It sends no data and downloads nothing: a **⬆ x.y.z available** badge leads to the version's page. You can turn the check off.

### Game on another PC

By default the app finds the game on this PC, port `2942`. **⚙ Options › Game › Game address** (PC only) changes it:

- **Another port**: if the game, or you, move its local API to another port.
- **Another PC of your network**: the game must allow it (game option **Local Services Access: External**). Only this PC or a private network address works (`192.168…`, `10…`, `172.16` to `31…`), never an Internet address or a computer name.

**Apply** connects at once, and the address is kept in `settings.json`. With the game on another PC, choose the version you started (LIVE, PTU…) under the address or in **Game passphrase › Channel**: **Automatic** is not offered there, and the app sends only the passphrase of that channel. Until you choose, it sends none. **Default** goes back to `127.0.0.1:2942`.

> ⚠️ The connection to the game is not encrypted. With the game on another PC, the passphrase of the chosen channel and the game data cross your network in clear text, and a red warning reminds you. If you can, keep the game on **Local Only** and run the app on the game PC: it reaches your tablets and phones over HTTPS.

The Stream Deck plugin always talks to the game on its own PC (`127.0.0.1:2942`).

### Game schema

The app reads the game data with a schema built into each version. After a patch, the game can send fields this schema does not know yet. **⚙ Options › Game › Scan the game…** (PC only) reads the schema inside `StarCitizen.exe`:

1. Pick the LIVE or PTU folder (found by itself in most cases).
1. The scan reads the exe (a few seconds) and compares it with the schema in use.
1. If the game has new fields, **Use this schema** keeps it for the next start: close and open the app again.

The new fields then show in the Debug tab and in [📡 Ghost signal](#views) items. A scan that would remove a field the app uses is refused. **Back to the previous schema** and **Back to the built-in schema** undo it, after a restart too. Each result has a pre-filled GitHub report (in English, field names only) and a link to look for an existing one.

### 5.0 data

The app shows this data when the game sends it. It came with build 13273298 and is checked in game again since build 5.0.205.26720.

- Top bar: **game state** (main menu, loading, in game, menu open).
- Ship tab: **Place**, and a **Navigation** card for quantum travel (state, destination, distance, time left, calibration). Seated in a ship, the game sends only the system; on foot, it also sends the planet or station and the place.
- Character tab: player name, place, armistice zone (on foot) and **tracked mission**.
- RPG sheet: jurisdiction, armistice zone and **CrimeStat**.
- View items only: the **mode** (flight, combat, mining, salvage…).
- Debug tab: **Performance** section (FPS, CPU, render and GPU times, video memory, ping, packet loss, server, shard).

All this data also exists as view items (**Add** menu, **Game** tab).

### Debug tab

The Debug tab shows everything the game sends. Use it to check what your ship really exposes, or to attach data to a bug report. Turn it on in **⚙ Options > System > Advanced > Debug mode**.

- Each section updates live and shows its age (green up to date, orange stale, grey never received).
- The full tree shows in grey the schema fields the game does not send.
- **⏺ Record** keeps up to 12,000 raw frames (about 10 min) in a `.json` file. This file contains your game data (player name, location, balance, mission).
- The log lists the last 200 actions sent, with the game's answer and the response time.

<p align="center"><img src="docs/images/debug.png" width="800" alt="Debug tab: raw telemetry tree and log of the actions sent"></p>

### Logs

The app keeps two logs on disk, in `%APPDATA%\SC Telemetry Deck\logs\`:

- the **history** (`audit.jsonl`) says who did what: app started or stopped, tokens created or revoked, local network access, plugins, dangerous actions sent, refused access;
- the **diagnostic** (`app.jsonl`) tracks errors: game data lost or back, port in use, internal errors.

They never contain a token, nor player name, location, balance, mission or plugin output. An IP address only appears truncated (`192.168.1.0/24`). They take 11 MB at most.

**⚙ Options > System > Logs** shows their size and opens the folder. **Export for support…** makes a zip after a readable preview, without IP addresses: send this zip rather than the folder.

## Tablet and phone

Use your phone or an old tablet as a touch panel for the game. You install nothing on the device.

<p align="center">
  <img src="docs/images/phone-shields.png" width="24%" alt="Shields and vitals on a phone">
  <img src="docs/images/phone-buttons.png" width="24%" alt="Command buttons on a phone">
  <img src="docs/images/phone-instrument-panel.png" width="24%" alt="Instrument panel on a phone">
  <img src="docs/images/phone-status.png" width="24%" alt="Gauges and warning lights on a phone">
</p>

### Connect a device

[Watch the Short: connect a phone or a tablet](https://youtube.com/shorts/msgEhhEgfoI) (1 min 20 s). It also shows the HTTPS warning, the certificate on an iPad, and how to rename or remove a device.

<p align="center"><img src="docs/images/tablet-qr.png" width="60%" alt="Tablet / phone window on the PC, with its QR code"></p>

1. On the PC, open **⚙ Options > Connections > Tablet / phone** and turn on **Allow access from the local network**.
1. Click **Add a device**, then **👁 Show** to see the QR code.
1. Scan the QR code with the camera of the tablet or phone, on the same Wi-Fi as the PC. The page opens in its browser.

The QR code works **once** and ends after **2 minutes**: the device then gets its own token. **Open on** picks the view the device opens.

The first time, Windows can ask you to allow the app in the firewall: tick **Private networks**.

### Manage devices

- The window lists the devices: connected, last seen, "new" for one day.
- **Rename** changes a device's name. **Remove** disconnects it at once. **Remove every device** disconnects them all; the PC stays connected.
- **Dangerous actions from a device** (self-destruct, eject…): *like on the PC*, *ask for a confirmation on the device* (default) or *never*.
- A removed device, or an old link, shows "scan the QR code again".

### Security

- Access is off by default: the app then only listens on this PC (`127.0.0.1`). When on, it also listens on the network adapter you choose; virtual adapters (WSL, Hyper-V, VirtualBox, VPN…) are left out.
- **One QR code = one device**: the invitation works once. The device that scans it gets its own token; a second device that scans the same QR code is refused.
- The PC only keeps the fingerprint (SHA-256) of each device token. Removing a device stops its token at once, without touching the others.
- A token is not tied to the hardware: someone who copies it from the device's browser can use it. Lost a device? Remove it on the PC.
- A device has the page's rights, without the settings: only the PC changes the local network, tokens, plugins and updates. The app's admin token only works on the PC.
- The QR code and the IP address stay hidden until you click **👁 Show**: you can stream safely. **Copy link** works even when hidden.
- The connection is **encrypted (HTTPS)** by default. The first time, the device shows a security warning because the certificate is made on your PC: that is expected, accept it once.
- The browser may cross out "https": it cannot check a certificate your PC made for an address of your network. The connection is still encrypted. Accept this warning only for the address of your PC.
- **Unencrypted (HTTP)** is an option. It can still be on if you paired devices before version 0.5.0: untick it once they all use HTTPS. With HTTP, everything crosses the Wi-Fi in clear text, including the device's token.
- Even with HTTPS, use the app at home, not on public Wi-Fi. An unknown device in the list? Remove it.
- Advanced option, **at your own risk**: **Listen on all interfaces (0.0.0.0)** exposes the app on every network adapter of the PC. Anyone on those networks who gets the link can control the game.

### The page does not load on the device

- On the PC, the Windows network must be **Private**, not Public.
- The firewall must not have a **Block** rule for the app: check in **Windows Firewall > Allow an app through firewall**.

## Connect other tools

### Public API

The web app exposes a documented REST API for stream overlays, bots, dashboards or home automation.

- Open the Swagger UI at `http://127.0.0.1:8743/api/docs` to read the OpenAPI contract (version **1.25.0**) and try each request. The contract is also at `/api/v1/openapi.json`.
- Read the character, the ship instruments, the warning lights and the ship functions.
- Trigger actions, press ship functions and manage views.
- Get real-time updates with Server-Sent Events (SSE) on `/api/v1/events`.
- The texts are in English. Add `?lang=fr` to a request for French.
- Each request needs a token (`Authorization: Bearer …`). The app's admin token, saved in `%APPDATA%\SC Telemetry Deck\settings.json`, only works on the PC.

Every endpoint, with examples: [web app API reference](docs/api/web-app-api.md).

To find a value of CIG's API in ours: [our API next to CIG's API](docs/api/api-comparison.md), also in **☰** › **Docs** in the app.

<p align="center"><img src="docs/images/api-swagger.png" width="800" alt="Swagger UI of the web app API"></p>

### External access

**⚙ Options > Connections > External access** (on the PC) creates **named tokens** for your other software. Each token has a level:

| Level | What it allows |
|---|---|
| **Read** | Read the game state and receive events. |
| **Pilot** | Read, plus actions, ship functions and Morse, without eject, self-destruct or unlock. |
| **Full pilot ⚠** | Pilot, plus these protected actions. Always shown in red. |

- Untick a box to choose rights one by one: the level becomes **Custom**. A token never goes above its level.
- An action category that appears after a game patch stays closed, unless you allow `actions.unknown`.
- The **Mining** right (modules, laser type) is part of the Pilot level.
- Choose whether the token also works from the local network.
- The token is shown once. Afterwards, you can **renew** it (the old one stops working at once), **stop** it for 15 min, 1 h or until resumed, or **revoke** it.
- A **live log** shows its latest calls, identical ones on one line. Those that need your attention are highlighted, with the reason; each dangerous action is marked "sensitive action".
- After **5 refused calls** within 10 minutes, the app **pauses** the access and tells you at the top of the page. Check its rights, then click **Resume**.
- A tool learns its own rights with `GET /api/v1/access/me`.

### VoiceAttack

The `sc-telemetry-voiceattack-<version>.zip` file contains a **VoiceAttack 2** plugin (C# DLL, open source) and **French and English** profiles to fly the ship by voice with a **Pilot** token:

- orders: "gear down", lights, VTOL, quantum travel, modes, emotes, helmet ("put on helmet", "take off helmet": a warning first if the air is not breathable), mining modules…;
- answers spoken by VoiceAttack: "Gear: down.", "Protected action.", "Game unreachable.";
- values on demand: fuel, shields by face ("Shields: front 100, back 30."), hull, health, thirst, tracked mission, "where am I"…;
- threshold alerts: shields (or a low face, shields down, shields recharged), hull, fuel, oxygen, health, thirst, game lost.

Installation and commands: [VoiceAttack guide](examples/voiceattack/README.md).

### Install and manage plugins

**⚙ Options > Connections > Plugins** (on the PC) manages **programs** that the app starts next to itself: Node, Python or `.exe`.

**Install a plugin**

1. Put it in the `plugins` folder next to the app: one folder per plugin, with its `plugin.json`. A zip extracted into its own folder also works, for example `plugins\MyPlugin-1.0.0\MyPlugin`.
1. Open **⚙ Options > Connections > Plugins**. The plugin is in **To enable**.
1. Read the enable panel: the exact command (started without a shell), the files and their fingerprint, what the plugin will be able to do and the rights it asks for.
1. Tick the trust box and enable it.

> [!CAUTION]
> **A plugin is a program that runs with your Windows rights.** Only enable code you can read, from a source you know. A Node plugin can only read its own folder; the others do not have this protection. The rights limit what a plugin does with the app's API, not with the game: the app keeps the game passphrase in clear text in `settings.json`, and a plugin that is not Node can read it and talk to the game directly.

**What the app guarantees**

- A **new or changed plugin never starts on its own**: you review it first.
- Each plugin has its own token (`sct_plg_…`), which only exists while it runs and only works from this PC.
- A plugin only has the rights you ticked. It can ask for more while it runs: you grant, refuse, or "Do not ask me again". A new version that asks for a new right is reviewed again, with this right marked "Added in this version" and never ticked for you.
- The **Needs your attention** section gathers what waits for your decision: a new version, an update available on the plugin's GitHub page (nothing is downloaded for you), a rights request, a failed plugin.
- In the top bar, **🧩 N plugins** is green, orange if there are unseen errors, red if a plugin has **failed** (3 errors in 1 minute).

**A plugin's page**

A plugin can have its own web page on this PC and show it in an app **tab**, if you tick *Show its page in the app*. A page only used to set the plugin up goes in the shared **Plugin settings** tab. With *Also on tablets and phones*, the app relays its page to the connected devices; the plugin itself stays closed to the network.

**A plugin's overlay**

A plugin that draws a see-through page appears in **⚙ Options › Connections › 🪟 Choose the overlays**, **Plugins** tab, if you tick *Offer its overlay* when you turn it on, and while it runs. You place it, hide it and leave it out of captures like the other [overlays](#overlays).

The plugin draws what it wants in this overlay, and can play sounds in it. In the game, this page gets neither your clicks nor your keyboard. The overlay program refuses it the microphone, the camera, downloads and the Internet: it only reads the plugin's address on this PC. **Insert** hides it at once.

**Query a plugin**

Another tool (VoiceAttack, a bot, another plugin) can call the commands a plugin opens to others, from the PC only, if you ticked "Query <name>" for its token. Without the box, the tool gets the same answer as for a plugin that does not exist.

Write a plugin: see the [plugin example](examples/plugins/) and the [API reference](docs/api/web-app-api.md).

## The game API at a glance

Full page (status by game version, stream sections, useful paths, limitations): [Star Citizen local telemetry API](docs/api/game-telemetry-api.md).

Service `sc.game.telemetry.v1.GameTelemetryService`:

| RPC | Role |
|---|---|
| `TelemetryStream` | Continuous stream (20 frames/s by default): character, ship, weapons, events, turret, game state. The force feedback section exists but the game does not fill it yet. |
| `ListTriggerableActions` | List of triggerable actions (191 in build 5.0.205.33738, see [schema/actions.json](schema/actions.json)). |
| `TriggerGameAction` | Triggers an action by name (`action_name`, optional `hold_ms`). |

The server does not support gRPC reflection: you need the schema (`.proto` or `.desc`). The schema is embedded in `StarCitizen.exe`; `tools/sc_extract_proto.py` rebuilds it (see [schema/](schema/README.md)).

Quick test with [grpcurl](https://github.com/fullstorydev/grpcurl):

```cmd
grpcurl -plaintext -protoset schema/sc_extrait.desc -H "authorization: Bearer <PASSPHRASE>" -d "{}" 127.0.0.1:2942 sc.game.telemetry.v1.GameTelemetryService/ListTriggerableActions
```

Replace `<PASSPHRASE>` with the one copied from the game options. `Bearer` takes a capital B.

## Known limitations

- **Overlays**: Windows only, with the game in **Borderless Window**, and their buttons cannot be clicked.
- **Game version**: actions (emotes, ship commands, Morse) need **5.0**. With an older version, only display works: keys show ⚠ and the web page shows a banner.
- **Passphrase**: since build 5.0.205.26720, the API needs the game passphrase. Builds 5.0.202.35026 to 5.0.205.24958 did not open the local API.
- The **Stream Deck plugin** is Windows only. The web app also runs on Linux with Wine: see [Linux (Wine / LUG)](#linux-wine--lug).
- The **flashlight** state is not exposed: only the `toggle_flashlight` action exists.
- Death and respawn events are irregular: the app also relies on health.
- A frame can contain only some sections, and zero values (`0`, `false`) are not sent (proto3).
- Some game actions are **dangerous** (`v_self_destruct`, `v_eject`, `v_power_set_off`, unlocking doors…) and the game runs them without confirmation. On the PC, the web app sends them on one press, except eject, jettison of volatile cargo and the power cut of the Quick Commands and Ship tabs (1.5 s hold). From a tablet or a phone, the app asks for a confirmation by default. The scripts in `tools/` do not filter them.

## Development

### Stream Deck plugin and web app

```powershell
npm install
npm test                 # tests (fake gRPC server built on the real schema)
npm run build            # builds the plugin and copies schema\ into data\
npx streamdeck validate com.sokren.sc-telemetry.sdPlugin
npx streamdeck link com.sokren.sc-telemetry.sdPlugin   # once, then restart the Stream Deck software
npm run watch            # rebuilds and restarts the plugin on every change
npm run build:web
npm run start:web        # opens the page (add -- --no-open to not open it)
npm run build:exe        # makes dist\sc-telemetry-web-<version>.exe (one file, Node SEA)
npm run build:portable   # makes dist\sc-telemetry-web-<version>-portable.zip
npm run build:voiceattack  # makes dist\sc-telemetry-voiceattack-<version>.zip (.NET 8 SDK)
npm run build:overlay    # makes dist\sc-telemetry-overlay-<version>.zip (downloads Electron and Koffi)
```

### Publish a release

1. Update `VERSION` in `src/web/server-core.ts`.
1. Update `schema/actions.json` for the current game version, in a separate commit that names that version.
1. Read the README files again in full, in English and French, and compare them with the code and the changelog.
1. Write the notes in `docs/releases/vX.Y.Z.md`, in English then French, separated by a `---` line. The app shows them in its What's new window: once the changelog has its date, run `npm run news:build`.
1. Run the tests and builds above, then `npm run license:check`.
1. Copy the exe, the portable zip, the VoiceAttack zip, the overlay zip and `dist-web/THIRD_PARTY_NOTICES.txt` into `dist/release`.
1. Write the SHA-256 fingerprints of these files into `dist/release/SHA256SUMS.txt` and into the notes.
1. Create the tag and the release:

   ```powershell
   git tag -a vX.Y.Z -m "SC Telemetry Deck X.Y.Z"; git push origin main vX.Y.Z
   gh release create vX.Y.Z dist\release\* --title "SC Telemetry Deck X.Y.Z" --notes-file docs\releases\vX.Y.Z.md
   ```

### Tools (`tools/`)

Standalone Python scripts (`pip install grpcio protobuf`).

> [!NOTE]
> These scripts do not send the game passphrase yet. Since build 5.0.205.26720, the game refuses the ones that talk to it: `sc_champs_inconnus.py`, `sc_bridge.py`, `sc_morse.py`, `toggle_flashlight.pyw` and the live part of `sc_actions_diff.py`. The ones that read `StarCitizen.exe` work.

| Script | Role |
|---|---|
| `sc_extract_proto.py` | Extracts the schema from `StarCitizen.exe` and compares it with an existing schema. |
| `sc_champs_inconnus.py` | Shows the fields the game sends that are missing from the schema. |
| `sc_actions_diff.py` | After a patch: lists the commands added or removed in `StarCitizen.exe` (without the game) and the triggerable actions added or removed (game running), and updates `schema/actions.json`. |
| `sc_bridge.py` | HTTP/JSON to gRPC bridge (`http://127.0.0.1:8742/action/<name>`, `/state`, `/value/<path>`). |
| `sc_morse.py` | Flashes the flashlight in Morse code (`python sc_morse.py SOS`). |
| `toggle_flashlight.pyw` | Triggers the action named like the file, without a console window. |

## Contributing

Reports, ideas and pull requests are welcome: read [CONTRIBUTING.md](CONTRIBUTING.md) first.

**README rule:** both README files, English and French, always have a table of contents. At each release, read them again
in full and compare every part with the code and the changelog, not only the new features.

## Use of AI

The idea, the choices and the in-game testing are Sokren's. The code is written with **Claude Code**, the AI by Anthropic, which is also used for the documentation, the translations and the ship holograms. The logo is drawn by [Eman Graphic](https://www.fiverr.com/eman_graphic).

The app itself uses no AI and sends your game data to no AI. Its code is open: you can read it, and [report a mistake](../../issues) if you see one.

## License

SC Telemetry Deck is distributed under the [Mozilla Public License 2.0](LICENSE) (MPL-2.0), from version 0.4.0. You can use, change and redistribute it, including in a larger project under another license. The files of this project that you change and redistribute must stay under MPL-2.0, with their source code available.

The **examples** ([`examples/`](examples/): example plugin, VoiceAttack plugin) are under the **MIT License**, each with its `LICENSE`: copy them as a starting point, even for a closed plugin, keeping the copyright notice.

**Forks, in short**: a file taken from this project keeps its license header (MPL 2.0 §3.4); the new files you write are yours, under the license you choose. The licenses of the third-party software shipped in the plugin, the web app and the exe are in `THIRD_PARTY_NOTICES.txt`, next to them.

**Logo and icons**: © Sokren, all rights reserved. They are covered neither by the MPL-2.0 nor by the examples' MIT License: you cannot reuse them, including in a fork (use your own icon). This covers `favicon.svg`, `logo.svg` and `apple-touch-icon.png` of the web app (`src/web/static/`) and the plugin icons in `com.sokren.sc-telemetry.sdPlugin/imgs/plugin/`. Only the logo is drawn by [Eman Graphic](https://www.fiverr.com/eman_graphic).

**"Made by the Community" logo**: it belongs to Cloud Imperium and comes from its official Fankit. None of the licenses above cover it.

Third party: the web app's QR codes are made with [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase (MIT License). "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
