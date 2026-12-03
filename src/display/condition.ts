// SPDX-License-Identifier: MPL-2.0

/**
 * Character condition: alive, downed or dead. Comes from the game events (`ACTOR_DOWNED`, `ACTOR_DEAD`, `ACTOR_SPAWN`,
 * `ACTOR_RESPAWN`, field `events` of the stream), with health as a fallback because events are sometimes missed (4.10.3
 * sends none): health 0 means downed, never dead (health is already 0 while downed, and stays 0 until the respawn), so
 * dead comes only from `ACTOR_DEAD`; health rising after being downed means healed (we do not know whether the game
 * sends an event for that), health rising again after a death means respawned.
 */
export type Condition = "alive" | "downed" | "dead" | "unknown";

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | undefined => (x && typeof x === "object" && !Array.isArray(x) ? (x as Obj) : undefined);

/** Health rise (in percent points) that counts as a heal while downed, above small changes. */
const HEAL_STEP = 5;

/** Health in percent from a frame's `actor` section; `undefined` when the frame carries no health. */
function healthOf(actor: Obj | undefined): number | undefined {
	const g = obj(obj(actor?.vitals)?.health);
	if (!g) return undefined;
	const max = typeof g.max === "number" && g.max > 0 ? g.max : 100;
	// proto3: a current value of 0 is not sent.
	const current = typeof g.current === "number" && Number.isFinite(g.current) ? g.current : 0;
	return (current / max) * 100;
}

export class ConditionTracker {
	#state: "alive" | "downed" | "dead" = "alive";
	/** Lowest health seen while downed or dead (a heal or a respawn is a rise above it). */
	#low: number | undefined;
	#lastHealth: number | undefined;

	/** Reads one raw frame of the stream (may hold only some sections). */
	observe(frame: Obj): void {
		const list = obj(frame.events)?.events;
		if (Array.isArray(list)) {
			for (const e of list) {
				const type = obj(e)?.type;
				if (type === "GAME_EVENT_TYPE_ACTOR_DOWNED" || type === "GAME_EVENT_TYPE_ACTOR_DEAD") {
					this.#state = type === "GAME_EVENT_TYPE_ACTOR_DEAD" ? "dead" : "downed";
					this.#low = this.#lastHealth;
				} else if (type === "GAME_EVENT_TYPE_ACTOR_SPAWN" || type === "GAME_EVENT_TYPE_ACTOR_RESPAWN") this.#state = "alive";
			}
		}
		const health = healthOf(obj(frame.actor));
		if (health === undefined) return;
		this.#lastHealth = health;
		if (health <= 0) {
			if (this.#state === "alive") this.#state = "downed";
			this.#low = 0;
		} else if (this.#state !== "alive") {
			if (this.#low === undefined || health < this.#low) this.#low = health;
			else if (health >= this.#low + HEAL_STEP) this.#state = "alive";
		}
	}

	/** Condition now; `unknown` when the character section is missing (game closed, not spawned, stream lost). */
	current(actor: Obj | undefined): Condition {
		return actor ? this.#state : "unknown";
	}
}
