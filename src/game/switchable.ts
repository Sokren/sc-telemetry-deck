// SPDX-License-Identifier: MPL-2.0
import type { GameApi, StreamSubscription, TelemetryFrame } from "./types.js";

/**
 * A game client that can be swapped while the app runs (new game address): every caller keeps this object,
 * the calls go to the current client. The previous one is closed, so nothing reconnects to the old address.
 */
export class SwitchableGame implements GameApi {
	#inner: GameApi;

	constructor(inner: GameApi) {
		this.#inner = inner;
	}

	replace(next: GameApi): void {
		const old = this.#inner;
		this.#inner = next;
		if (old !== next) old.close();
	}

	listActions(timeoutMs: number) {
		return this.#inner.listActions(timeoutMs);
	}

	trigger(name: string, timeoutMs: number, holdMs?: number) {
		return this.#inner.trigger(name, timeoutMs, holdMs);
	}

	openStream(onFrame: (frame: TelemetryFrame) => void, onEnd: (err?: Error) => void): StreamSubscription {
		return this.#inner.openStream(onFrame, onEnd);
	}

	close(): void {
		this.#inner.close();
	}
}
