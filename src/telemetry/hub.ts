// SPDX-License-Identifier: MPL-2.0
import type { GameApi, StreamSubscription, TelemetryFrame } from "../game/types.js";

export type TelemetryHubOptions = {
	/** Âge au-delà duquel une section est considérée absente. */
	staleMs?: number;
	/** Attentes successives avant de rouvrir le flux ; la dernière sert de plafond. */
	retryMs?: number[];
	/** Fréquence de vérification de la péremption. */
	checkMs?: number;
	/** Flux ouvert sans aucune frame pendant ce délai → annulé et rouvert (ex. ouvert avant le spawn). */
	silenceMs?: number;
	now?: () => number;
};

/**
 * Un seul abonnement `TelemetryStream` partagé par tous les afficheurs.
 * Le flux est ouvert tant qu'il y a au moins un abonné ; chaque section de premier niveau
 * (`actor`, `vehicle`…) garde sa dernière valeur et son heure de réception.
 */
export class TelemetryHub {
	readonly #game: Pick<GameApi, "openStream">;
	readonly #staleMs: number;
	readonly #retryMs: number[];
	readonly #checkMs: number;
	readonly #silenceMs: number;
	readonly #now: () => number;

	readonly #listeners = new Set<() => void>();
	readonly #frameListeners = new Set<(frame: TelemetryFrame, at: number) => void>();
	readonly #sections = new Map<string, { value: Record<string, unknown>; at: number; stale: boolean }>();
	#stream: StreamSubscription | undefined;
	#retryTimer: ReturnType<typeof setTimeout> | undefined;
	#checkTimer: ReturnType<typeof setInterval> | undefined;
	#attempt = 0;
	/** Heure d'ouverture du flux ou de la dernière frame reçue. */
	#lastActivity = 0;

	constructor(game: Pick<GameApi, "openStream">, opts: TelemetryHubOptions = {}) {
		this.#game = game;
		this.#staleMs = opts.staleMs ?? 3000;
		this.#retryMs = opts.retryMs ?? [1000, 2000, 4000, 5000];
		this.#checkMs = opts.checkMs ?? 500;
		this.#silenceMs = opts.silenceMs ?? 10_000;
		this.#now = opts.now ?? Date.now;
	}

	/** Abonne `listener` (appelé à chaque frame et quand une section se périme). Renvoie le désabonnement. */
	subscribe(listener: () => void): () => void {
		const wrapped = () => listener();
		this.#listeners.add(wrapped);
		if (this.#listeners.size === 1) this.#start();
		return () => {
			if (!this.#listeners.delete(wrapped)) return;
			if (this.#listeners.size === 0) this.#stop();
		};
	}

	/**
	 * Écoute chaque frame brute telle que reçue, avec son heure (mode debug, enregistrement). N'ouvre pas le flux :
	 * il faut aussi un abonné `subscribe`. Renvoie le désabonnement.
	 */
	onFrame(listener: (frame: TelemetryFrame, at: number) => void): () => void {
		this.#frameListeners.add(listener);
		return () => void this.#frameListeners.delete(listener);
	}

	/** Toutes les sections déjà reçues, même périmées, avec leur heure de réception (mode debug). */
	sections(): { name: string; value: Record<string, unknown>; at: number }[] {
		return [...this.#sections].map(([name, s]) => ({ name, value: s.value, at: s.at }));
	}

	/** Dernière valeur reçue de la section si elle est assez récente, sinon `undefined`. */
	section(name: string): Record<string, unknown> | undefined {
		const s = this.#sections.get(name);
		if (!s || this.#now() - s.at >= this.#staleMs) return undefined;
		return s.value;
	}

	/** Closes the stream and opens it again at once (new game passphrase); nothing without a subscriber. */
	reconnect(): void {
		if (this.#listeners.size === 0) return;
		clearTimeout(this.#retryTimer);
		this.#retryTimer = undefined;
		const old = this.#stream;
		this.#stream = undefined;
		old?.cancel();
		this.#attempt = 0;
		this.#open();
	}

	#start(): void {
		this.#attempt = 0;
		this.#open();
		this.#checkTimer = setInterval(() => this.#checkStale(), this.#checkMs);
	}

	#stop(): void {
		this.#stream?.cancel();
		this.#stream = undefined;
		clearTimeout(this.#retryTimer);
		clearInterval(this.#checkTimer);
		this.#retryTimer = undefined;
		this.#checkTimer = undefined;
	}

	#open(): void {
		this.#retryTimer = undefined;
		this.#lastActivity = this.#now();
		this.#stream = this.#game.openStream(
			(frame) => this.#onFrame(frame),
			() => this.#onEnd(),
		);
	}

	#onFrame(frame: TelemetryFrame): void {
		this.#attempt = 0;
		const at = this.#now();
		this.#lastActivity = at;
		for (const [name, value] of Object.entries(frame)) {
			if (!value || typeof value !== "object") continue;
			const prev = this.#sections.get(name)?.value;
			const kept = name === "actor" ? keepContractDetails(prev, value as Record<string, unknown>) : (value as Record<string, unknown>);
			this.#sections.set(name, { value: kept, at, stale: false });
		}
		for (const l of this.#frameListeners) l(frame, at);
		this.#notify();
	}

	#onEnd(): void {
		this.#stream = undefined;
		if (this.#listeners.size === 0) return;
		const delay = this.#retryMs[Math.min(this.#attempt, this.#retryMs.length - 1)];
		this.#attempt++;
		this.#retryTimer = setTimeout(() => this.#open(), delay);
	}

	#checkStale(): void {
		if (this.#stream && this.#now() - this.#lastActivity >= this.#silenceMs) {
			// Flux accepté mais muet : on le relance comme s'il s'était terminé.
			this.#stream.cancel();
			this.#onEnd();
		}
		let changed = false;
		for (const s of this.#sections.values()) {
			if (!s.stale && this.#now() - s.at >= this.#staleMs) {
				s.stale = true;
				changed = true;
			}
		}
		if (changed) this.#notify();
	}

	#notify(): void {
		for (const l of [...this.#listeners]) l();
	}
}

type Obj = Record<string, unknown>;
const objOf = (x: unknown): Obj | undefined => (x && typeof x === "object" && !Array.isArray(x) ? (x as Obj) : undefined);

/**
 * The game sends `actor.state.tracked_contract.details` once per `revision` (first frame of that revision, or shortly
 * after), then leaves it unset: « keep the last details received » (CIG SDK proto). Puts the last details back into a
 * frame of the same revision that has none. A new revision without details, or no tracked contract, drops them.
 */
export function keepContractDetails(prev: Obj | undefined, next: Obj): Obj {
	const state = objOf(next.state);
	const contract = objOf(state?.tracked_contract);
	if (!state || !contract || contract.details !== undefined) return next;
	const before = objOf(objOf(prev?.state)?.tracked_contract);
	// proto3 does not send 0: a missing revision is revision 0.
	const rev = (c: Obj | undefined) => (typeof c?.revision === "number" ? c.revision : 0);
	if (!before || before.details === undefined || rev(before) !== rev(contract)) return next;
	return { ...next, state: { ...state, tracked_contract: { ...contract, details: before.details } } };
}
