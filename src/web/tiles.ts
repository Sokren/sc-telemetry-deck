// SPDX-License-Identifier: MPL-2.0
import { DANGEROUS_ACTIONS, HOLD_ACTIONS } from "../game/dangerous.js";
import { labelFor, type Lang } from "../catalog/labels.js";
import { commandFor, mergedGroup } from "../catalog/merged.js";
import { toView } from "../display/format.js";
import { renderKeySvg } from "../display/render.js";
import { isDisplayValueId, readValue } from "../display/values.js";
import type { GameApi } from "../game/types.js";
import { normalizeText, progressLines } from "../morse/encode.js";
import { isDangerState, SHIP_FUNCTION_IDS, type ShipFunctionId } from "../ship/functions.js";
import type { ShipMode } from "../ship/press.js";
import { renderShipKey, toShipView, type ShipStyle } from "../ship/render.js";
import { readShipState } from "../ship/state.js";
import type { TelemetryHub } from "../telemetry/hub.js";
import type { Tile } from "./layout.js";
import type { MorseControl } from "./morse-control.js";
import { TRIGGER_TIMEOUT_MS } from "./routes/actions.js";
import { pressShipFunction } from "./routes/ship.js";
import type { TriggerCheck } from "./rights.js";
import { renderLabelTile } from "./tile-render.js";

export type TileContext = {
	hub: Pick<TelemetryHub, "section">;
	game: Pick<GameApi, "trigger">;
	morse: MorseControl;
	lang: Lang;
};

export type TileFeedback = { feedback: "ok" | "alert"; detail?: string };

const MODES: readonly ShipMode[] = ["toggle", "on", "off"];
const STYLES: readonly ShipStyle[] = ["text", "led", "fill"];
const str = (x: unknown): string | undefined => (typeof x === "string" ? x : undefined);
const shipId = (x: unknown): ShipFunctionId =>
	(SHIP_FUNCTION_IDS as readonly unknown[]).includes(x) ? (x as ShipFunctionId) : "gear";
const modeOf = (x: unknown): ShipMode => (MODES.includes(x as ShipMode) ? (x as ShipMode) : "toggle");

/** Commande du jeu d'une tuile d'action (regroupement `group:…` + mode, ou commande seule). */
function commandOf(tile: Tile): string | undefined {
	const action = str(tile.settings.action);
	const group = mergedGroup(action);
	return group ? commandFor(group, modeOf(tile.settings.mode)) : action;
}

const ACTION_NAME = /^[a-z0-9_]{1,64}$/;

/**
 * View item drawn as a Stream Deck key (« Key » style): the plugin tile it looks like (ship function, vital or
 * action); `undefined` when there is nothing to draw. Ship actions (`v_…`) get the ship icon.
 */
export function tileForItem(item: { kind: string; ref?: unknown; display?: { style?: unknown; keyLook?: unknown; mode?: unknown } }): Tile | undefined {
	switch (item.kind) {
		case "ship_function": {
			if (!(SHIP_FUNCTION_IDS as readonly unknown[]).includes(item.ref)) return undefined;
			const style = STYLES.includes(item.display?.keyLook as ShipStyle) ? item.display?.keyLook : "text";
			return { type: "ship-toggle", settings: { function: item.ref, style, mode: modeOf(item.display?.mode) } };
		}
		case "vital":
			return isDisplayValueId(item.ref) ? { type: "actor-display", settings: { value: item.ref } } : undefined;
		case "morse":
			// Saved message (`ref` = its text), like the plugin's Morse Code key.
			return typeof item.ref === "string" && item.ref.trim() && item.ref.length <= 60 ? { type: "morse", settings: { text: item.ref.trim() } } : undefined;
		case "action":
			if (typeof item.ref !== "string" || !ACTION_NAME.test(item.ref)) return undefined;
			return { type: item.ref.startsWith("v_") ? "ship-action" : "actor-action", settings: { action: item.ref } };
		default:
			return undefined;
	}
}

/** Tuile dont l'appui doit être maintenu (éjection), comme la touche du plugin. */
export function tileNeedsHold(tile: Tile): boolean {
	if (tile.type !== "actor-action" && tile.type !== "ship-action") return false;
	const command = commandOf(tile);
	return !!command && HOLD_ACTIONS.has(command);
}

/** Image d'une tuile, avec les mêmes dessins que les touches du plugin quand ils existent. */
export function renderTile(tile: Tile, ctx: Omit<TileContext, "game">): string {
	switch (tile.type) {
		case "ship-toggle": {
			const id = shipId(tile.settings.function);
			const style = STYLES.includes(tile.settings.style as ShipStyle) ? (tile.settings.style as ShipStyle) : "text";
			const state = readShipState(id, ctx.hub.section("vehicle"), ctx.hub.section("actor"));
			const danger = tile.settings.dangerAlert !== false && isDangerState(id, state);
			const mode = modeOf(tile.settings.mode);
			return renderShipKey(toShipView(id, state, ctx.lang), style, danger, mode === "toggle" ? undefined : mode);
		}
		case "actor-display": {
			const id = isDisplayValueId(tile.settings.value) ? tile.settings.value : "oxygen";
			return renderKeySvg(toView(id, readValue(id, ctx.hub.section("actor")), ctx.lang));
		}
		case "morse": {
			const text = normalizeText(str(tile.settings.text) ?? "SOS") || "SOS";
			const active = ctx.morse.playing && ctx.morse.text === text;
			// Pendant l'envoi : la lettre en cours et son code.
			const p = active ? ctx.morse.progress : undefined;
			if (p) {
				const [letter, code] = progressLines(p);
				return renderLabelTile({ kind: "morse", label: letter, sub: code, active, bare: true });
			}
			return renderLabelTile({ kind: "morse", label: text, sub: "Morse", active });
		}
		case "ship-action": {
			const group = mergedGroup(tile.settings.action);
			if (group) {
				const mode = modeOf(tile.settings.mode);
				const label = toShipView(group.fn, "unknown", ctx.lang).label;
				const sub = mode === "toggle" ? undefined : toShipView(group.fn, mode, ctx.lang).word;
				return renderLabelTile({ kind: "ship", label, sub });
			}
			return renderLabelTile({ kind: "ship", label: labelFor(str(tile.settings.action) ?? "", ctx.lang) });
		}
		case "actor-action":
			return renderLabelTile({ kind: "actor", label: labelFor(str(tile.settings.action) ?? "", ctx.lang) });
	}
}

/** Appui sur une tuile : mêmes règles que les touches du plugin (actions dangereuses jamais envoyées). */
/**
 * `guard` (a paired device): `allow` refuses an action (dangerous ones when set to « never »), `confirm` asks for the
 * player's confirmation first; both answer « ⚠ » with `dangerous_action` / `confirm_required`, nothing is sent.
 */
export async function pressTile(
	tile: Tile,
	ctx: Omit<TileContext, "lang">,
	onSensitive?: (action: string) => void,
	guard: { allow?: (action: string) => TriggerCheck; confirm?: (action: string) => boolean } = {},
): Promise<TileFeedback> {
	switch (tile.type) {
		case "actor-display":
			return { feedback: "ok" };
		case "morse": {
			if (ctx.morse.stop()) return { feedback: "ok" };
			const r = ctx.morse.start(tile.settings);
			return r === "started" ? { feedback: "ok" } : { feedback: "alert", detail: r };
		}
		case "ship-toggle": {
			const outcome = await pressShipFunction(shipId(tile.settings.function), modeOf(tile.settings.mode), ctx, "en", { allowProtected: true, onSensitive, ...guard });
			if (outcome.status === 200) return { feedback: "ok" };
			if (outcome.status === 428) return { feedback: "alert", detail: "confirm_required" };
			// Détail indépendant de la langue : code de refus, ou statut renvoyé par le jeu.
			return { feedback: "alert", detail: outcome.status === 409 ? outcome.json.code : outcome.json.reason };
		}
		case "actor-action":
		case "ship-action": {
			const command = commandOf(tile);
			if (!command) return { feedback: "alert", detail: "no_action" };
			if ((guard.allow?.(command) ?? "ok") !== "ok") return { feedback: "alert", detail: "dangerous_action" };
			if (guard.confirm?.(command)) return { feedback: "alert", detail: "confirm_required" };
			// Action dangereuse envoyée : signalée pour l'historique (journal sur disque), comme par l'API.
			if (DANGEROUS_ACTIONS.has(command)) onSensitive?.(command);
			const result = await ctx.game.trigger(command, TRIGGER_TIMEOUT_MS);
			return result.ok ? { feedback: "ok" } : { feedback: "alert", detail: result.reason };
		}
	}
}
