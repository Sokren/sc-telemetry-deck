# API schema

**EN** English · 🇫🇷 [Français](README.fr.md)

CIG does not publish the `.proto`. It is rebuilt from the protobuf descriptors embedded in `StarCitizen.exe`.

**Current version: Star Citizen 5.0.205.33738 LIVE (build 13468618)**. The descriptor was extracted from 5.0.202.35026 PTU (build 13273298) on 2026-11-25 and has not changed since. Additions only (56 fields: `game` section, `header`, quantum travel, operator mode, location, tracked contract, CrimeStat; `quantum_fuel`, `altitude` and `health` become `optional`); 948 command names identical to build 13260598. `actions.json` comes from build 5.0.205.26720 (13461600, December 18, 2026), the first build that opens the local API again: 191 actions (79 new, none removed), 5 of them holdable.

Checked on 2026-12-20 against Star Citizen 5.0.205.33738 LIVE (build 13468618): `sc_extrait.desc` is identical; the command name table now reads 1301 names (361 new, 8 gone), saved in `command_names.json`. On 2026-12-22, the running game listed the same 191 triggerable actions as `actions.json`.

## Files

| File | Purpose |
|---|---|
| `sc_extrait.desc` | **Reference.** Binary `FileDescriptorSet` (`types.proto` + `api.proto`): loaded by the plugin, the `tools/` scripts and `grpcurl -protoset` |
| `sc_extrait.proto` | Readable version, for reference (both files concatenated: not compilable as is by `protoc`) |
| `actions.json` | Snapshot of `ListTriggerableActions` (191 actions): documentation and fallback list when the game is closed; the plugin always asks the game first |
| `command_names.json` | Command name table read from `StarCitizen.exe` (1301 names, triggerable or not): reference to spot commands added by a patch |
| `schema-info.json` | Game version of this schema (channel, build, version): the only place the app reads it |

- Package: `sc.game.telemetry.v1`
- Service: `GameTelemetryService` (`TelemetryStream`, `ListTriggerableActions`, `TriggerGameAction`)

The `tools/` scripts look for `sc_extrait.desc` next to themselves, then in `schema/`.
The plugin copies `sc_extrait.desc` and `actions.json` into its `data/` folder on every build.

## Updating after a patch

First write the new game version in `schema-info.json`. The app and its logs read it only there. Then update the current version above and the build in the two main READMEs: a test fails while they differ.

From the `schema/` folder:

```powershell
$exe = "J:\Jeux\Roberts Space Industries\StarCitizen\PTU\Bin64\StarCitizen.exe"   # adjust
Copy-Item sc_extrait.desc ancien.desc
python ..\tools\sc_extract_proto.py $exe --compare ancien.desc
Remove-Item ancien.desc
```

Spot new commands (no game needed), then save the new reference:

```powershell
python ..\tools\sc_actions_diff.py exe $exe --compare command_names.json
python ..\tools\sc_actions_diff.py exe $exe --save command_names.json
```

Then, with the game running and your character spawned:

```powershell
python ..\tools\sc_champs_inconnus.py   # should print nothing if the schema is complete
python ..\tools\sc_actions_diff.py live  # triggerable actions added / removed
python ..\tools\sc_actions_diff.py live --update   # refresh actions.json
```

New actions show up in the plugin automatically (the list comes from the game); add their FR / EN labels in `src/catalog/labels.*.json`.

The game version is in `Game.log` (`FileVersion:` and `Build(…)`).
Check the differences with `git diff`, and name the commit after the game version, e.g. `schema: 5.0 PTU build 13273298`.
