// SPDX-License-Identifier: MPL-2.0
import type { ShipFunction } from "./functions.js";
import type { ShipState } from "./state.js";

/** Mode d'appui réglé sur la touche. */
export type ShipMode = "toggle" | "on" | "off";

export type PressDecision = { kind: "send"; action: string } | { kind: "noop" } | { kind: "refuse"; reason: string };

/**
 * Ce qu'un appui doit faire, d'après l'état lu et le mode de la touche.
 * L'état fait foi : on envoie la commande On / Off de l'état voulu plutôt qu'une bascule, sauf si
 * l'état est inconnu ou si la fonction n'a qu'une bascule.
 */
export function decidePress(fn: ShipFunction, state: ShipState, mode: ShipMode): PressDecision {
	const effective: ShipMode = fn.onlyOn ? "on" : mode;
	if (state === "unavailable") return { kind: "refuse", reason: `${fn.id} : fonction absente de ce vaisseau` };

	if (fn.ignored) return { kind: "refuse", reason: `${fn.id} : commande ignorée par le jeu` };

	const direct = (to: "on" | "off") => (fn.toggleOnly ? undefined : fn[to]);
	let action: string | undefined;
	if (state === "unknown") {
		action = effective === "toggle" ? fn.toggle : direct(effective);
	} else {
		const isOn = state === "on" || state === "moving-on";
		const target = effective === "toggle" ? (isOn ? "off" : "on") : effective;
		if (state === target) return { kind: "noop" };
		// État connu et différent de la cible : basculer est sûr si la fonction n'a pas de commande dédiée.
		action = direct(target) ?? fn.toggle;
	}

	if (!action) return { kind: "refuse", reason: `${fn.id} : aucune commande pour « ${effective} » (état ${state})` };
	return { kind: "send", action };
}
