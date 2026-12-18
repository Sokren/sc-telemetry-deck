// SPDX-License-Identifier: MPL-2.0
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test } from "vitest";
import { GameAuth, type AuthConfig } from "../../src/game/auth.js";
import { GameClient } from "../../src/game/client.js";
import { loadSchema } from "../../src/game/schema.js";
import type { TelemetryFrame } from "../../src/game/types.js";
import { DESC_PATH, startFakeGame, type FakeHandlers } from "./fake-server.js";

const schema = loadSchema(fileURLToPath(DESC_PATH));

let cleanup: (() => Promise<void>)[] = [];
afterEach(async () => {
	await Promise.all(cleanup.map((f) => f()));
	cleanup = [];
});

async function clientFor(h: FakeHandlers, config?: AuthConfig): Promise<{ client: GameClient; auth: GameAuth }> {
	const game = await startFakeGame(h);
	const auth = new GameAuth(config);
	const client = new GameClient(schema, `127.0.0.1:${game.port}`, auth);
	cleanup.push(async () => {
		client.close();
		await game.stop();
	});
	return { client, auth };
}

function readStream(client: GameClient): Promise<{ frames: TelemetryFrame[]; ends: (Error | undefined)[] }> {
	const frames: TelemetryFrame[] = [];
	const ends: (Error | undefined)[] = [];
	return new Promise((resolve) => {
		client.openStream(
			(f) => frames.push(f),
			(err) => {
				ends.push(err);
				setTimeout(() => resolve({ frames, ends }), 50);
			},
		);
	});
}

const FRAME = { actor: { vitals: { health: { current: 50, max: 100 } } } };

describe("GameClient with a passphrase", () => {
	test("sends the bearer header on actions", async () => {
		const { client, auth } = await clientFor({ passphrase: "P1", actions: [] }, { ptu: "P1", mode: "auto" });
		expect(await client.listActions(1500)).toEqual([]);
		expect(auth.status()).toEqual({ state: "ok", channel: "ptu" });
	});

	test("switches channel on refusal", async () => {
		const seen: (string | undefined)[] = [];
		const { client, auth } = await clientFor({ passphrase: "P1", seenAuth: seen }, { live: "L1", ptu: "P1", mode: "auto" });
		expect(await client.trigger("x", 2000)).toEqual({ ok: true });
		expect(seen).toEqual(["Bearer L1", "Bearer P1"]);
		expect(auth.status()).toEqual({ state: "ok", channel: "ptu" });
	});

	test("forced wrong channel is refused", async () => {
		const { client, auth } = await clientFor({ passphrase: "P1" }, { live: "L1", ptu: "P1", mode: "live" });
		expect(await client.trigger("x", 2000)).toMatchObject({ ok: false, reason: "UNAUTHENTICATED" });
		expect(auth.status()).toEqual({ state: "refused", channel: "live" });
	});

	test("stream sends the header", async () => {
		const { client, auth } = await clientFor({ passphrase: "P1", frames: [FRAME] }, { ptu: "P1", mode: "auto" });
		const { frames } = await readStream(client);
		expect(frames).toHaveLength(1);
		expect(auth.status()).toEqual({ state: "ok", channel: "ptu" });
	});

	test("stream switches channel at once on refusal", async () => {
		const seen: (string | undefined)[] = [];
		const { client, auth } = await clientFor({ passphrase: "P1", frames: [FRAME], seenAuth: seen }, { live: "L1", ptu: "P1", mode: "auto" });
		const { frames, ends } = await readStream(client);
		expect(seen).toEqual(["Bearer L1", "Bearer P1"]);
		expect(frames).toHaveLength(1);
		expect(ends).toEqual([undefined]);
		expect(auth.status()).toEqual({ state: "ok", channel: "ptu" });
	});

	test("stream ends once every passphrase is refused", async () => {
		const seen: (string | undefined)[] = [];
		const { client, auth } = await clientFor({ passphrase: "P9", frames: [FRAME], seenAuth: seen }, { live: "L1", ptu: "P1", mode: "auto" });
		const { frames, ends } = await readStream(client);
		expect(seen).toEqual(["Bearer L1", "Bearer P1", undefined]);
		expect(frames).toHaveLength(0);
		expect(ends).toHaveLength(1);
		expect(auth.status().state).toBe("refused");
	});

	test("blocked a moment after a wrong passphrase (RESOURCE_EXHAUSTED): waits, then the right one passes", async () => {
		const seen: (string | undefined)[] = [];
		const { client, auth } = await clientFor({ passphrase: "P1", throttleMs: 800, seenAuth: seen }, { live: "L1", ptu: "P1", mode: "auto" });
		const start = Date.now();
		expect(await client.trigger("x", 2000)).toEqual({ ok: true });
		expect(Date.now() - start).toBeGreaterThanOrEqual(1000);
		expect(seen).toEqual(["Bearer L1", "Bearer P1", "Bearer P1"]);
		expect(auth.status()).toEqual({ state: "ok", channel: "ptu" });
	});

	test("no time left to wait: the action fails with RESOURCE_EXHAUSTED, the state does not change", async () => {
		const { client, auth } = await clientFor({ passphrase: "P1", throttleMs: 800 }, { live: "L1", ptu: "P1", mode: "auto" });
		expect(await client.trigger("x", 500)).toMatchObject({ ok: false, reason: "RESOURCE_EXHAUSTED" });
		expect(auth.status().state).toBe("unknown");
	});

	test("stream blocked after a wrong passphrase: waits, then opens with the right one", async () => {
		const seen: (string | undefined)[] = [];
		const { client, auth } = await clientFor({ passphrase: "P1", frames: [FRAME], throttleMs: 800, seenAuth: seen }, { live: "L1", ptu: "P1", mode: "auto" });
		const { frames, ends } = await readStream(client);
		expect(seen).toEqual(["Bearer L1", "Bearer P1", "Bearer P1"]);
		expect(frames).toHaveLength(1);
		expect(ends).toEqual([undefined]);
		expect(auth.status()).toEqual({ state: "ok", channel: "ptu" });
	});

	test("a slow action does not mark the game unreachable", async () => {
		const { client, auth } = await clientFor({ passphrase: "P1", frames: [FRAME], holdOpen: true, triggerDelayMs: 600 }, { ptu: "P1", mode: "auto" });
		const sub = client.openStream(() => {}, () => {});
		await new Promise((r) => setTimeout(r, 200));
		expect(auth.status()).toEqual({ state: "ok", channel: "ptu" });
		expect(await client.trigger("x", 150)).toMatchObject({ ok: false, reason: "DEADLINE_EXCEEDED" });
		expect(auth.status()).toEqual({ state: "ok", channel: "ptu" });
		sub.cancel();
	});

	test("no auth, no header", async () => {
		const seen: (string | undefined)[] = [];
		const game = await startFakeGame({ seenAuth: seen, actions: [] });
		const client = new GameClient(schema, `127.0.0.1:${game.port}`);
		cleanup.push(async () => {
			client.close();
			await game.stop();
		});
		await client.listActions(1500);
		expect(seen).toEqual([undefined]);
	});

	test("empty config sends no header", async () => {
		const seen: (string | undefined)[] = [];
		const { client } = await clientFor({ seenAuth: seen, actions: [] }, { mode: "auto" });
		await client.listActions(1500);
		expect(seen).toEqual([undefined]);
	});

	test("unreachable", async () => {
		const auth = new GameAuth({ ptu: "P1", mode: "auto" });
		const client = new GameClient(schema, "127.0.0.1:1", auth);
		cleanup.push(async () => client.close());
		await expect(client.listActions(800)).rejects.toThrow();
		expect(auth.status()).toEqual({ state: "unreachable" });
	});

	test("stream refusal ends the stream", async () => {
		const seen: (string | undefined)[] = [];
		const { client, auth } = await clientFor({ passphrase: "P1", frames: [FRAME], seenAuth: seen }, { live: "L1", mode: "live" });
		const { frames, ends } = await readStream(client);
		expect(frames).toHaveLength(0);
		expect(ends).toHaveLength(1);
		expect(ends[0]).toBeInstanceOf(Error);
		expect(seen).toEqual(["Bearer L1"]);
		expect(auth.status()).toEqual({ state: "refused", channel: "live" });
	});
});
