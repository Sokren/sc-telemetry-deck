import { fileURLToPath } from "node:url";
import streamDeck from "@elgato/streamdeck";
import type { JsonValue } from "@elgato/utils";
import { ActorDisplayAction } from "./actions/actor-display-action.js";
import { ShipAction } from "./actions/ship-action.js";
import { ShipDisplayAction } from "./actions/ship-display-action.js";
import { ShipToggleRegistered } from "./actions/ship-toggle-registered.js";
import { toLang } from "./catalog/labels.js";
import { ActionSource, readSnapshot } from "./catalog/source.js";
import { createGameApi } from "./game/create.js";
import { TelemetryHub } from "./telemetry/hub.js";

// bin/plugin.js → dossier du plugin ; data/ est rempli par la construction depuis schema/.
const dataFile = (name: string) => fileURLToPath(new URL(`../data/${name}`, import.meta.url));

streamDeck.logger.setLevel("info");

const game = createGameApi(dataFile("sc_extrait.desc"), (msg) => streamDeck.logger.error(msg));
const source = new ActionSource(game, () => readSnapshot(dataFile("actions.json")));

// LIVE 4.10.3 edition: no action API in the game, so no Actor Action (emotes) and no Morse Code.

// Un seul flux de télémétrie pour tous les afficheurs ; ouvert seulement s'il y en a un de visible.
const hub = new TelemetryHub(game);
streamDeck.actions.registerAction(
	new ActorDisplayAction({
		hub,
		lang: () => toLang(streamDeck.info.application.language ?? "en"),
		sendToPropertyInspector: (payload) => streamDeck.ui.sendToPropertyInspector(payload),
	}),
);

streamDeck.actions.registerAction(
	new ShipDisplayAction({
		hub,
		lang: () => toLang(streamDeck.info.application.language ?? "en"),
		sendToPropertyInspector: (payload) => streamDeck.ui.sendToPropertyInspector(payload),
	}),
);

const shipDeps = {
	hub,
	game,
	source,
	lang: () => toLang(streamDeck.info.application.language ?? "en"),
	sendToPropertyInspector: (payload: JsonValue) => streamDeck.ui.sendToPropertyInspector(payload),
	log: (msg: string) => streamDeck.logger.info(msg),
};
// Ship Toggle (ancienne action, masquée) et Ship Action partagent le même code.
streamDeck.actions.registerAction(new ShipToggleRegistered(shipDeps));
streamDeck.actions.registerAction(new ShipAction(shipDeps));

streamDeck.connect();
