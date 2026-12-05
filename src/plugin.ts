// SPDX-License-Identifier: MPL-2.0
import { fileURLToPath } from "node:url";
import streamDeck from "@elgato/streamdeck";
import type { JsonObject, JsonValue } from "@elgato/utils";
import { ActorAction } from "./actions/actor-action.js";
import { ActorDisplayAction } from "./actions/actor-display-action.js";
import { GameConnectionAction } from "./actions/game-connection-action.js";
import { TRIGGER_TIMEOUT_MS } from "./actions/category-action.js";
import { MorseCodeAction } from "./actions/morse-code-action.js";
import { ShipAction } from "./actions/ship-action.js";
import { ShipDisplayAction } from "./actions/ship-display-action.js";
import { ShipToggleRegistered } from "./actions/ship-toggle-registered.js";
import { toLang } from "./catalog/labels.js";
import { ActionSource, readSnapshot } from "./catalog/source.js";
import { GameAuth, parseAuthConfig, type AuthConfig } from "./game/auth.js";
import { panelMessage, sameAuth } from "./game/auth-status.js";
import { createGameApi } from "./game/create.js";
import { MorsePlayer } from "./morse/player.js";
import { TelemetryHub } from "./telemetry/hub.js";

// bin/plugin.js → dossier du plugin ; data/ est rempli par la construction depuis schema/.
const dataFile = (name: string) => fileURLToPath(new URL(`../data/${name}`, import.meta.url));

streamDeck.logger.setLevel("info");

// Game passphrase (5.0 PTU), shared by every key: plugin global settings, typed in the « Game connection »
// block of each key's settings. The last accepted channel (its name only) is saved there too, and `passEverOk`
// once the game has accepted a connection: from then on the block is folded, except after a refusal.
let globals: JsonObject = {};
const authListeners = new Set<() => void>();
const sendAuthStatus = () =>
	streamDeck.ui.sendToPropertyInspector({ event: "gameAuthStatus", ...panelMessage(gameAuth.status(), globals.passEverOk === true) });
const gameAuth: GameAuth = new GameAuth(undefined, (s) => {
	const last = gameAuth.lastGood();
	const everOk = globals.passEverOk === true || s.state === "ok";
	if ((last && globals.passLastChannel !== last) || everOk !== (globals.passEverOk === true)) {
		globals = { ...globals, ...(last ? { passLastChannel: last } : {}), ...(everOk ? { passEverOk: true } : {}) };
		void streamDeck.settings.setGlobalSettings(globals);
	}
	void sendAuthStatus();
	for (const l of [...authListeners]) l();
});
let authConfig: AuthConfig | undefined;

const game = createGameApi(dataFile("sc_extrait.desc"), (msg) => streamDeck.logger.error(msg), undefined, gameAuth);
const source = new ActionSource(game, () => readSnapshot(dataFile("actions.json")));

streamDeck.actions.registerAction(
	new ActorAction({
		game,
		source,
		lang: () => toLang(streamDeck.info.application.language ?? "en"),
		sendToPropertyInspector: (payload) => streamDeck.ui.sendToPropertyInspector(payload),
		log: (msg) => streamDeck.logger.info(msg),
	}),
);

/** Attente interrompue dès que l'émission est arrêtée. */
const wait = (ms: number, signal: AbortSignal) =>
	new Promise<void>((resolve) => {
		if (signal.aborted) return resolve();
		const timer = setTimeout(resolve, ms);
		signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
	});

// Un seul lecteur pour toutes les touches Morse : la torche est commune.
const morsePlayer = new MorsePlayer(async () => (await game.trigger("toggle_flashlight", TRIGGER_TIMEOUT_MS)).ok, wait);
streamDeck.actions.registerAction(
	new MorseCodeAction({
		player: morsePlayer,
		log: (msg) => streamDeck.logger.info(msg),
		trigger: async (action) => (await game.trigger(action, TRIGGER_TIMEOUT_MS)).ok,
	}),
);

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

streamDeck.actions.registerAction(
	new GameConnectionAction({
		status: () => gameAuth.status(),
		onStatus: (l) => (authListeners.add(l), () => void authListeners.delete(l)),
		reconnect: () => hub.reconnect(),
		hub,
		lang: () => toLang(streamDeck.info.application.language ?? "en"),
	}),
);

/** New global settings: reconnect only when a passphrase, the switch or the channel changed. */
function applyGlobals(g: JsonObject): void {
	globals = g;
	const cfg = parseAuthConfig(g);
	if (authConfig && sameAuth(cfg, authConfig)) return;
	authConfig = cfg;
	gameAuth.set(cfg);
	hub.reconnect();
}
streamDeck.settings.onDidReceiveGlobalSettings((ev) => applyGlobals(ev.settings));
streamDeck.ui.onDidAppear(() => void sendAuthStatus());
streamDeck.ui.onSendToPlugin((ev) => {
	const p = ev.payload as { event?: unknown } | null;
	if (p && typeof p === "object" && p.event === "gameAuthStatus") void sendAuthStatus();
});

streamDeck
	.connect()
	.then(() => streamDeck.settings.getGlobalSettings())
	.then(applyGlobals)
	.catch((err: unknown) => streamDeck.logger.error(`Global settings: ${String(err)}`));
