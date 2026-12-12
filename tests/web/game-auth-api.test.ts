// SPDX-License-Identifier: MPL-2.0
import type { IncomingMessage } from "node:http";
import { afterEach, describe, expect, test } from "vitest";
import { GameAuth } from "../../src/game/auth.js";
import type { WebSettings } from "../../src/web/config.js";
import type { Route } from "../../src/web/http.js";
import { gameAuthFromSettings, gameAuthRoutes } from "../../src/web/routes/game-auth.js";
import { startTestServer, validateResponse, type TestServer } from "./harness.js";
import { MemoryJournal } from "./memory-journal.js";

const req = { headers: {}, socket: {} } as unknown as IncomingMessage;

function setup(start: Partial<WebSettings> = {}) {
	const settings = { port: 1, lan: false, token: "t".repeat(32), ...start } as WebSettings;
	let saves = 0;
	const save = () => void saves++;
	const auth = gameAuthFromSettings(settings, save);
	const journal = new MemoryJournal();
	let reconnects = 0;
	const routes = gameAuthRoutes({ auth, settings, save, isLocal: () => true, journal, reconnect: () => void reconnects++ });
	const call = async (method: string, body?: unknown) => {
		const route = routes.find((r) => r.method === method) as Route;
		const reply = await route.handle({
			params: {},
			query: new URLSearchParams(),
			body,
			lang: "en",
			req,
			res: undefined as never,
			caller: { kind: "main" },
			mark: () => {},
		});
		if ("stream" in reply) throw new Error("stream");
		return reply as { status: number; json: any };
	};
	return { settings, auth, journal, call, saves: () => saves, reconnects: () => reconnects };
}

describe("game passphrase routes", () => {
	test("GET says whether the game is on another PC", async () => {
		const { call, auth } = setup();
		expect((await call("GET")).json.remote).toBe(false);
		auth.setRemote(true);
		expect((await call("GET")).json.remote).toBe(true);
	});

	test("GET never returns a passphrase", async () => {
		const { call } = setup();
		await call("PUT", { ptu: "P1secret" });
		const r = await call("GET");
		expect(r.status).toBe(200);
		expect(JSON.stringify(r.json)).not.toContain("P1secret");
		expect(r.json).toEqual({
			live: { set: false },
			ptu: { set: true },
			other: { set: false, on: false },
			mode: "auto",
			remote: false,
			status: { state: "unknown" },
		});
	});

	test("PUT trims and validates", async () => {
		const { call } = setup();
		const ok = await call("PUT", { live: " L1 \n" });
		expect(ok.status).toBe(200);
		expect(ok.json.live).toEqual({ set: true });
		expect(await call("PUT", { live: "-x" })).toEqual({ status: 400, json: { error: "bad_passphrase" } });
		expect(await call("PUT", { mode: "beta" })).toEqual({ status: 400, json: { error: "bad_request" } });
		expect(await call("PUT", { live: 3 })).toEqual({ status: 400, json: { error: "bad_request" } });
		expect(await call("PUT", { otherOn: "yes" })).toEqual({ status: 400, json: { error: "bad_request" } });
		expect(await call("PUT", [])).toEqual({ status: 400, json: { error: "bad_request" } });
	});

	test("PUT null clears", async () => {
		const { call, settings } = setup({ gamePassphrase: { live: "L1", ptu: "P1" } });
		expect((await call("PUT", { live: null })).json.live).toEqual({ set: false });
		expect((await call("PUT", { ptu: "" })).json.ptu).toEqual({ set: false });
		expect(settings.gamePassphrase?.live).toBeUndefined();
	});

	test("saved to settings", async () => {
		const { call, settings, auth, saves } = setup();
		await call("PUT", { ptu: "P1", other: "O1", otherOn: true, mode: "other" });
		expect(saves()).toBe(1);
		expect(settings.gamePassphrase).toMatchObject({ ptu: "P1", other: "O1", otherOn: true, mode: "other" });
		expect(auth.config()).toEqual({ live: false, ptu: true, other: true, otherOn: true, mode: "other" });
		expect(auth.header()).toBe("Bearer O1");
	});

	test("a change reconnects to the game at once", async () => {
		const { call, reconnects } = setup();
		await call("PUT", { ptu: "P1" });
		expect(reconnects()).toBe(1);
		await call("PUT", { live: "-x" });
		expect(reconnects()).toBe(1);
	});

	test("absent fields stay unchanged", async () => {
		const { call, settings } = setup({ gamePassphrase: { live: "L1", mode: "live" } });
		await call("PUT", { ptu: "P1" });
		expect(settings.gamePassphrase).toMatchObject({ live: "L1", ptu: "P1", mode: "live" });
	});

	test("journal never has the value", async () => {
		const { call, journal } = setup();
		await call("PUT", { ptu: "P1secret", mode: "ptu" });
		expect(journal.audits).toHaveLength(1);
		expect(journal.audits[0]?.event).toBe("game_passphrase_changed");
		expect(journal.audits[0]?.data).toMatchObject({ live: false, ptu: true, mode: "ptu" });
		expect(JSON.stringify(journal.audits)).not.toContain("P1secret");
	});

	test("last channel saved on success", () => {
		const settings = { port: 1, lan: false, token: "t".repeat(32), gamePassphrase: { live: "L1", ptu: "P1" } } as WebSettings;
		let saves = 0;
		const auth = gameAuthFromSettings(settings, () => void saves++);
		auth.refused();
		auth.succeeded();
		expect(settings.gamePassphrase).toEqual({ live: "L1", ptu: "P1", lastChannel: "ptu" });
		expect(saves).toBe(1);
		auth.unreachable();
		auth.succeeded();
		expect(saves).toBe(1);
	});

	test("last channel read at start", () => {
		const settings = { port: 1, lan: false, token: "t".repeat(32), gamePassphrase: { live: "L1", ptu: "P1", lastChannel: "ptu" } } as WebSettings;
		expect(gameAuthFromSettings(settings, () => {}).header()).toBe("Bearer P1");
	});
});

describe("/api/v1/game/passphrase over HTTP", () => {
	let s: TestServer | undefined;
	afterEach(async () => {
		await s?.close();
		s = undefined;
	});

	test("GET and PUT follow the contract", async () => {
		s = await startTestServer({ game: null, extra: { gameAuth: new GameAuth() } });
		const put = await s.call("PUT", "/api/v1/game/passphrase", { body: { ptu: "P1", mode: "auto" } });
		expect(put.status).toBe(200);
		validateResponse("/api/v1/game/passphrase", "put", 200, put.body);
		const get = await s.call("GET", "/api/v1/game/passphrase");
		validateResponse("/api/v1/game/passphrase", "get", 200, get.body);
		expect(get.body.ptu).toEqual({ set: true });
		const bad = await s.call("PUT", "/api/v1/game/passphrase", { body: { live: "-x" } });
		expect(bad.status).toBe(400);
		validateResponse("/api/v1/game/passphrase", "put", 400, bad.body);
	});

	test("refused for a paired device", async () => {
		s = await startTestServer({ game: null });
		const r = await s.call("GET", "/api/v1/game/passphrase", { auth: "mobile" });
		expect(r.status).toBe(403);
	});
});
