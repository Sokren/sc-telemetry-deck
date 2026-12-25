// SPDX-License-Identifier: MPL-2.0
import { DANGEROUS_ACTIONS, PROTECTED_ACTIONS } from "../../game/dangerous.js";
import type { Lang } from "../../catalog/labels.js";
import type { GameApi } from "../../game/types.js";
import { isDangerState, isReadOnly, SHIP_FUNCTION_IDS, shipFunction, type ShipFunctionId } from "../../ship/functions.js";
import { decidePress, type ShipMode } from "../../ship/press.js";
import { shipFunctionName, toShipView, type ShipView } from "../../ship/render.js";
import { isStealthMode, readShipState, type ShipState } from "../../ship/state.js";
import type { TelemetryHub } from "../../telemetry/hub.js";
import type { Route } from "../http.js";
import { actionRights, confirmRequired, isCategoryRight, needsConfirm, type TriggerCheck } from "../rights.js";
import type { ActionSource } from "../../catalog/source.js";
import { MASTER_MODE_LABELS } from "../panels.js";
import { TRIGGER_TIMEOUT_MS } from "./actions.js";

/** `readOnly` (seulement s'il est vrai) : aucune commande du jeu, l'état se lit mais un appui ne fait rien. */
/** `danger` (seulement s'il est vrai) : état dangereux, ex. portes ouvertes. */
/** `words` : mots des deux états (interrupteur de « Ma vue » : SCM / NAV, RENTRÉ / SORTI…). */
export type ShipFunctionState = {
	id: ShipFunctionId;
	name: string;
	label: string;
	state: ShipState;
	word: string;
	words: { on: string; off: string };
	readOnly?: true;
	danger?: true;
};

const isId = (x: string): x is ShipFunctionId => (SHIP_FUNCTION_IDS as readonly string[]).includes(x);
const MODES: readonly ShipMode[] = ["toggle", "on", "off"];

/**
 * State of a function and its words. In stealth mode, `master_nav` is `off` (NAV is off) and says STEALTH instead of
 * SCM; everything else is `readShipState`.
 */
export function shipViewOf(id: ShipFunctionId, hub: Pick<TelemetryHub, "section">, lang: Lang): { state: ShipState; view: ShipView; stealth: boolean } {
	const stealth = id === "master_nav" && isStealthMode(hub.section("vehicle"), hub.section("actor"));
	const state = stealth ? "off" : readShipState(id, hub.section("vehicle"), hub.section("actor"), hub.section("weapons"));
	const view = toShipView(id, state, lang);
	return { state, view: stealth ? { ...view, word: MASTER_MODE_LABELS[lang].stealth.toUpperCase() } : view, stealth };
}

export function shipStateOf(id: ShipFunctionId, hub: Pick<TelemetryHub, "section">, lang: Lang): ShipFunctionState {
	const { state, view, stealth } = shipViewOf(id, hub, lang);
	const words = { on: toShipView(id, "on", lang).word, off: stealth ? view.word : toShipView(id, "off", lang).word };
	const base = { id, name: shipFunctionName(id, lang), label: view.label, state, word: view.word, words };
	return {
		...base,
		...(isReadOnly(shipFunction(id)) ? { readOnly: true as const } : {}),
		...(isDangerState(id, state) ? { danger: true as const } : {}),
	};
}

/** Code stable d'un refus (indépendant de la langue). */
export type RefusalCode = "unavailable" | "no_command";

const REFUSALS: Record<RefusalCode, Record<Lang, string>> = {
	unavailable: { fr: "Ce vaisseau n'a pas cette fonction.", en: "This ship does not have this function." },
	no_command: { fr: "Aucune commande sûre pour ce mode dans l'état actuel.", en: "No safe command for this mode in the current state." },
};

export type PressOutcome =
	| { status: 403; json: { error: "forbidden"; reason: "dangerous_action" | "level" } }
	| { status: 428; json: { error: "confirm_required"; action: string } }
	| { status: 200; json: { decision: "sent"; action: string; ok: true } | { decision: "noop" } }
	| { status: 409; json: { decision: "refused"; code: RefusalCode; reason: string } }
	| { status: 502; json: { decision: "sent"; action: string; ok: false; reason: string; message?: string } };

/** Appui sur une fonction vaisseau, mêmes règles que la touche Ship Toggle (`decidePress`). */
export async function pressShipFunction(
	id: ShipFunctionId,
	mode: ShipMode,
	deps: { hub: Pick<TelemetryHub, "section">; game: Pick<GameApi, "trigger"> },
	lang: Lang = "en",
	/**
	 * `allowProtected: false` : une commande protégée (déverrouillage) est refusée sans rien envoyer.
	 * `onSensitive` : appelé juste avant l'envoi de toute commande dangereuse (protégée ou non).
	 * `confirm` : true when this action still needs the player's confirmation (paired device) → 428, nothing sent.
	 */
	guard: { allowProtected: boolean; onSensitive?: (action: string) => void; allow?: (action: string) => TriggerCheck; confirm?: (action: string) => boolean } = {
		allowProtected: true,
	},
): Promise<PressOutcome> {
	const fn = shipFunction(id);
	const state = readShipState(id, deps.hub.section("vehicle"), deps.hub.section("actor"), deps.hub.section("weapons"));
	// Stealth reads as `unknown` here: « off » still sends SCM, and a toggle goes to NAV instead of cycling blindly.
	const stealth = id === "master_nav" && isStealthMode(deps.hub.section("vehicle"), deps.hub.section("actor"));
	const decision = decidePress(fn, state, stealth && mode === "toggle" ? "on" : mode);
	if (decision.kind === "noop") return { status: 200, json: { decision: "noop" } };
	if (decision.kind === "refuse") {
		// La raison de `decidePress` (module partagé) est en français : on expose un code stable et une raison traduite.
		const code: RefusalCode = state === "unavailable" ? "unavailable" : "no_command";
		return { status: 409, json: { decision: "refused", code, reason: REFUSALS[code][lang] } };
	}
	if (PROTECTED_ACTIONS.has(decision.action) && !guard.allowProtected) return { status: 403, json: { error: "forbidden", reason: "dangerous_action" } };
	// Droits de l'appelant sur l'action réellement envoyée (catégorie, dangereuse, protégée).
	const allowed = guard.allow?.(decision.action) ?? "ok";
	if (allowed !== "ok") return { status: 403, json: { error: "forbidden", reason: allowed } };
	if (guard.confirm?.(decision.action)) return confirmRequired(decision.action);
	if (DANGEROUS_ACTIONS.has(decision.action)) guard.onSensitive?.(decision.action);
	const result = await deps.game.trigger(decision.action, TRIGGER_TIMEOUT_MS);
	return result.ok
		? { status: 200, json: { decision: "sent", action: decision.action, ok: true } }
		: { status: 502, json: { decision: "sent", action: decision.action, ok: false, reason: result.reason, ...(result.message ? { message: result.message } : {}) } };
}

export function shipRoutes(deps: { hub: Pick<TelemetryHub, "section">; game: Pick<GameApi, "trigger">; source: Pick<ActionSource, "getActions" | "getSnapshot"> }): Route[] {
	return [
		{
			method: "GET",
			path: "/api/v1/ship/functions",
			right: "read.ship",
			handle: async ({ lang }) => ({ status: 200, json: SHIP_FUNCTION_IDS.map((id) => shipStateOf(id, deps.hub, lang)) }),
		},
		{
			method: "GET",
			path: "/api/v1/ship/functions/{id}",
			right: "read.ship",
			handle: async ({ params, lang }) =>
				isId(params.id) ? { status: 200, json: shipStateOf(params.id, deps.hub, lang) } : { status: 404, json: { error: "not_found" } },
		},
		{
			method: "POST",
			path: "/api/v1/ship/functions/{id}/press",
			right: "dynamic",
			handle: async ({ params, body, lang, caller, mark }) => {
				await deps.source.getActions();
				const { can, check } = actionRights(caller, deps.source.getSnapshot());
				// Aucune catégorie d'actions accordée (jeton Lecture) : refusé avant même de chercher la fonction.
				if (!Object.entries(can).some(([k, v]) => v === true && isCategoryRight(k)) && can["actions.unknown"] !== true) return { status: 403, json: { error: "forbidden", reason: "level" } };
				if (!isId(params.id)) return { status: 404, json: { error: "not_found" } };
				const asked = (body as { mode?: unknown } | undefined)?.mode;
				const confirmed = (body as { confirm?: unknown } | undefined)?.confirm === true;
				if (asked !== undefined && !MODES.includes(asked as ShipMode)) return { status: 400, json: { error: "bad_request" } };
				// La fonction suit la catégorie de ses actions (Q2) : refusée d'emblée si l'une d'elles est hors des droits,
				// quel que soit l'état du vaisseau ; puis l'action choisie est vérifiée (dangereuse, protégée).
				const fn = shipFunction(params.id);
				if ([fn.on, fn.off, fn.toggle].some((a) => a !== undefined && check(a) === "level")) return { status: 403, json: { error: "forbidden", reason: "level" } };
				return pressShipFunction(params.id, (asked as ShipMode | undefined) ?? "toggle", deps, lang, {
					allowProtected: true,
					allow: check,
					confirm: (action) => !confirmed && needsConfirm(caller, action),
					onSensitive: (action) => mark("sensitive", action),
				});
			},
		},
	];
}
