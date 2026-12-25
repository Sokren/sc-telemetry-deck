// SPDX-License-Identifier: MPL-2.0
import { describe, expect, test, vi } from "vitest";
import { SwitchableGame } from "../../src/game/switchable.js";
import type { GameApi } from "../../src/game/types.js";
import { TelemetryHub } from "../../src/telemetry/hub.js";

function fakeGame() {
	const game = {
		listActions: vi.fn(async () => [{ name: "a", category: "c", holdable: false }]),
		trigger: vi.fn(async () => ({ ok: true }) as const),
		openStream: vi.fn(() => ({ cancel: vi.fn() })),
		close: vi.fn(),
	};
	return game satisfies GameApi;
}

describe("SwitchableGame", () => {
	test("delegates listActions / trigger / openStream to the current client", async () => {
		const a = fakeGame();
		const g = new SwitchableGame(a);
		await g.listActions(100);
		await g.trigger("x", 100, 1500);
		g.openStream(() => {}, () => {});
		expect(a.listActions).toHaveBeenCalledWith(100);
		expect(a.trigger).toHaveBeenCalledWith("x", 100, 1500);
		expect(a.openStream).toHaveBeenCalledTimes(1);
	});

	test("replace closes the old client and the hub reopens on the new one", () => {
		const a = fakeGame();
		const b = fakeGame();
		const g = new SwitchableGame(a);
		const hub = new TelemetryHub(g, { checkMs: 60_000 });
		const off = hub.subscribe(() => {});
		expect(a.openStream).toHaveBeenCalledTimes(1);
		g.replace(b);
		hub.reconnect();
		expect(a.close).toHaveBeenCalledTimes(1);
		expect(b.openStream).toHaveBeenCalledTimes(1);
		expect(a.openStream).toHaveBeenCalledTimes(1);
		off();
	});

	test("close closes the current client only", () => {
		const a = fakeGame();
		const b = fakeGame();
		const g = new SwitchableGame(a);
		g.replace(b);
		g.close();
		expect(a.close).toHaveBeenCalledTimes(1);
		expect(b.close).toHaveBeenCalledTimes(1);
	});
});
