// SPDX-License-Identifier: MPL-2.0
import type { ActionSource } from "../catalog/source.js";
import type { GameAction } from "../game/types.js";

/**
 * Actions connues de l'appli web, pour les droits : la dernière liste reçue du jeu (une catégorie apparue après un
 * patch y est), complétée par l'instantané `schema/actions.json` (lu une fois). Même forme qu'`ActionSource`, qu'elle
 * enveloppe sans la changer (partagée avec le plugin Stream Deck) : `getActions` interroge le jeu (cache 60 s) et
 * retient la liste ; `getSnapshot` ne fait jamais attendre.
 */
export class KnownActions {
	#snapshot: GameAction[] | undefined;
	#live: GameAction[] | undefined;

	constructor(private readonly source: Pick<ActionSource, "getActions" | "getSnapshot">) {}

	async getActions(): Promise<{ actions: GameAction[]; live: boolean }> {
		const r = await this.source.getActions();
		if (r.live) this.#live = r.actions;
		return r;
	}

	/** Liste du jeu reçue en dernier (sinon rien), puis les actions de l'instantané qu'elle ne contient pas. */
	getSnapshot(): GameAction[] {
		const snapshot = (this.#snapshot ??= this.source.getSnapshot());
		if (!this.#live) return snapshot;
		const live = new Set(this.#live.map((a) => a.name));
		return [...this.#live, ...snapshot.filter((a) => !live.has(a.name))];
	}
}
