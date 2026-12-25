// SPDX-License-Identifier: MPL-2.0
import { ACTOR_GROUPS, SHIP_GROUPS } from "../../catalog/dropdown.js";
import { groupLabel, labelFor } from "../../catalog/labels.js";
import type { ActionSource } from "../../catalog/source.js";
import { DANGEROUS_ACTIONS, PROTECTED_ACTIONS } from "../../game/dangerous.js";
import type { GameApi } from "../../game/types.js";
import type { Route } from "../http.js";
import { actionRights, confirmRequired, needsConfirm } from "../rights.js";

export const TRIGGER_TIMEOUT_MS = 2000;
/** Longest hold the game accepts (CIG docs: longer ones are cut to 10 s). */
export const MAX_HOLD_MS = 10_000;
/** Ordre des groupes : perso, vaisseau, puis les autres catégories par ordre alphabétique. */
const KNOWN_ORDER = [...ACTOR_GROUPS, ...SHIP_GROUPS].map((g) => g.category);

export function actionRoutes(deps: { game: Pick<GameApi, "trigger">; source: Pick<ActionSource, "getActions" | "getSnapshot"> }): Route[] {
	return [
		{
			method: "GET",
			path: "/api/v1/actions",
			right: "read.actions",
			handle: async ({ lang, caller }) => {
				const { actions, live } = await deps.source.getActions();
				const { can, check } = actionRights(caller, deps.source.getSnapshot());
				// Jeton personnalisé : seulement ce qu'il peut envoyer. Jeton de niveau (comme avant) : tout, sauf les actions
				// protégées sans « Pilotage complet ».
				const custom = caller.kind === "external" && caller.token.rights !== undefined;
				const offered = custom ? actions.filter((a) => check(a.name) === "ok") : actions.filter((a) => !PROTECTED_ACTIONS.has(a.name) || can["actions.protected"] === true);
				const categories = [...new Set(offered.map((a) => a.category))].sort((a, b) => {
					const ia = KNOWN_ORDER.indexOf(a);
					const ib = KNOWN_ORDER.indexOf(b);
					return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
				});
				const groups = categories.map((category) => ({
					category,
					label: groupLabel(category, lang),
					actions: offered
						.filter((a) => a.category === category)
						.map((a) => ({ name: a.name, label: labelFor(a.name, lang), holdable: a.holdable }))
						.sort((x, y) => x.label.localeCompare(y.label, lang)),
				}));
				return { status: 200, json: { live, groups } };
			},
		},
		{
			method: "POST",
			path: "/api/v1/actions/{name}/trigger",
			right: "dynamic",
			handle: async ({ params, body, caller, mark }) => {
				// Comparaison sans casse ni espaces : le jeu pourrait accepter « V_EJECT » ou « v_eject ».
				const name = params.name.trim().toLowerCase();
				// Absent or 0: a normal press. Whether the action can be held is the game's call (HOLD_NOT_ALLOWED).
				const holdMs = (body as { hold_ms?: unknown } | undefined)?.hold_ms ?? 0;
				if (typeof holdMs !== "number" || !Number.isInteger(holdMs) || holdMs < 0 || holdMs > MAX_HOLD_MS) return { status: 400, json: { error: "invalid_hold_ms" } };
				// Catégorie de l'action (liste connue du jeu), puis dangereuse / protégée : une seule règle, `can`.
				await deps.source.getActions();
				const allowed = actionRights(caller, deps.source.getSnapshot()).check(name);
				if (allowed !== "ok") return { status: 403, json: { error: "forbidden", reason: allowed } };
				// From a paired device set to « confirmation »: asked on the device first.
				if (needsConfirm(caller, name) && (body as { confirm?: unknown } | undefined)?.confirm !== true) return confirmRequired(name);
				// Toute action dangereuse envoyée (protégée ou non) est marquée « sensible » au journal du jeton.
				if (DANGEROUS_ACTIONS.has(name)) mark("sensitive", name);
				const result = await deps.game.trigger(params.name, TRIGGER_TIMEOUT_MS + holdMs, holdMs || undefined);
				return result.ok ? { status: 200, json: { ok: true } } : { status: 502, json: result };
			},
		},
	];
}
