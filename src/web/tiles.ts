// SPDX-License-Identifier: MPL-2.0
import { labelFor, type Lang } from "../catalog/labels.js";
import { mergedGroup } from "../catalog/merged.js";
import { toView } from "../display/format.js";
import { renderKeySvg } from "../display/render.js";
import { isDisplayValueId, readValue } from "../display/values.js";
import { normalizeText, progressLines } from "../morse/encode.js";
import { isDangerState, SHIP_FUNCTION_IDS, type ShipFunctionId } from "../ship/functions.js";
import type { ShipMode } from "../ship/press.js";
import { renderShipKey, toShipView, type ShipStyle } from "../ship/render.js";
import { readShipState } from "../ship/state.js";
import type { TelemetryHub } from "../telemetry/hub.js";
import type { MorseControl } from "./morse-control.js";
import { renderLabelTile } from "./tile-render.js";

/** Key types: the same as the plugin actions, with the same settings. */
export type TileType = "actor-action" | "actor-display" | "ship-toggle" | "ship-action" | "morse";

/** A Stream Deck key drawn on the page (« Key » style of a view item). */
export type Tile = { type: TileType; settings: Record<string, unknown> };

export type TileContext = {
	hub: Pick<TelemetryHub, "section">;
	morse: MorseControl;
	lang: Lang;
};

const MODES: readonly ShipMode[] = ["toggle", "on", "off"];
const STYLES: readonly ShipStyle[] = ["text", "led", "fill"];
const str = (x: unknown): string | undefined => (typeof x === "string" ? x : undefined);
const shipId = (x: unknown): ShipFunctionId =>
	(SHIP_FUNCTION_IDS as readonly unknown[]).includes(x) ? (x as ShipFunctionId) : "gear";
const modeOf = (x: unknown): ShipMode => (MODES.includes(x as ShipMode) ? (x as ShipMode) : "toggle");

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

/** Image d'une tuile, avec les mêmes dessins que les touches du plugin quand ils existent. */
export function renderTile(tile: Tile, ctx: TileContext): string {
	switch (tile.type) {
		case "ship-toggle": {
			const id = shipId(tile.settings.function);
			const style = STYLES.includes(tile.settings.style as ShipStyle) ? (tile.settings.style as ShipStyle) : "text";
			const state = readShipState(id, ctx.hub.section("vehicle"), ctx.hub.section("actor"), ctx.hub.section("weapons"));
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
