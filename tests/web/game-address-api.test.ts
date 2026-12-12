// SPDX-License-Identifier: MPL-2.0
import type { IncomingMessage } from "node:http";
import { afterEach, describe, expect, test } from "vitest";
import type { WebSettings } from "../../src/web/config.js";
import type { Route } from "../../src/web/http.js";
import { gameAuthFromSettings } from "../../src/web/routes/game-auth.js";
import { gameAddressRoutes } from "../../src/web/routes/game-address.js";
import { startTestServer, validateResponse, type TestServer } from "./harness.js";
import { MemoryJournal } from "./memory-journal.js";

const req = { headers: {}, socket: {} } as unknown as IncomingMessage;

function setup(opts: { start?: Partial<WebSettings>; fixed?: boolean; local?: boolean } = {}) {
	const settings = { port: 1, lan: false, token: "t".repeat(32), ...opts.start } as WebSettings;
	let saves = 0;
	const save = () => void saves++;
	const auth = gameAuthFromSettings(settings, save);
	const journal = new MemoryJournal();
	const applied: string[] = [];
	const routes = gameAddressRoutes({
		settings,
		save,
		auth,
		isLocal: () => opts.local ?? true,
		journal,
		fixed: opts.fixed ?? false,
		apply: (a) => void applied.push(a),
	});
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
	return { settings, auth, journal, applied, call, saves: () => saves };
}

describe("game address routes", () => {
	test("another PC: the passphrase waits for a chosen channel, back on this PC it does not", async () => {
		const { call, auth } = setup({ start: { gamePassphrase: { live: "L1", ptu: "P1" } } });
		await call("PUT", { address: "192.168.1.20" });
		expect(auth.needsChannel()).toBe(true);
		expect(auth.header()).toBeUndefined();
		await call("PUT", { address: "" });
		expect(auth.needsChannel()).toBe(false);
		expect(auth.header()).toBe("Bearer L1");
	});

	test("GET gives the default address", async () => {
		const { call } = setup();
		const r = await call("GET");
		expect(r.status).toBe(200);
		expect(r.json).toEqual({ address: "127.0.0.1:2942", host: "127.0.0.1", port: 2942, local: true, default: true, fixed: false });
	});

	test("PUT saves, applies at once and logs without the host", async () => {
		const { call, settings, applied, journal, saves } = setup();
		const r = await call("PUT", { address: " 192.168.1.20:2942 " });
		expect(r.status).toBe(200);
		expect(r.json).toMatchObject({ address: "192.168.1.20:2942", local: false, default: false });
		expect(settings.gameAddress).toBe("192.168.1.20:2942");
		expect(saves()).toBe(1);
		expect(applied).toEqual(["192.168.1.20:2942"]);
		const line = journal.audits.find((l) => l.event === "game_address_changed");
		expect(line?.data).toEqual({ local: false, port: 2942 });
		expect(JSON.stringify([journal.audits, journal.diags])).not.toContain("192.168.1.20");
	});

	test('PUT "" goes back to the default and removes the setting', async () => {
		const { call, settings, applied } = setup({ start: { gameAddress: "127.0.0.1:2950" } });
		expect((await call("GET")).json).toMatchObject({ address: "127.0.0.1:2950", default: false });
		const r = await call("PUT", { address: "" });
		expect(r.json).toMatchObject({ address: "127.0.0.1:2942", default: true });
		expect(settings.gameAddress).toBeUndefined();
		expect(applied).toEqual(["127.0.0.1:2942"]);
	});

	test("PUT refuses a public address", async () => {
		const { call, settings, applied, saves } = setup();
		const r = await call("PUT", { address: "8.8.8.8:2942" });
		expect(r).toEqual({ status: 400, json: { error: "bad_address" } });
		expect(settings.gameAddress).toBeUndefined();
		expect(applied).toEqual([]);
		expect(saves()).toBe(0);
	});

	test("PUT refuses a body without a string address", async () => {
		const { call } = setup();
		expect((await call("PUT", { address: 2942 })).status).toBe(400);
		expect((await call("PUT", null)).status).toBe(400);
	});

	test("PUT resets the passphrase state", async () => {
		const { call, auth } = setup();
		auth.succeeded(auth.ticket());
		expect(auth.status().state).toBe("ok");
		await call("PUT", { address: "127.0.0.1:2950" });
		expect(auth.status().state).toBe("unknown");
	});

	test("fixed by SCTD_GAME_ADDRESS", async () => {
		const { call, applied } = setup({ fixed: true });
		expect((await call("GET")).json.fixed).toBe(true);
		expect(await call("PUT", { address: "127.0.0.1:2950" })).toEqual({ status: 409, json: { error: "fixed_by_env" } });
		expect(applied).toEqual([]);
	});

	test("a tablet gets pc_only", async () => {
		const { call } = setup({ local: false });
		expect((await call("GET")).status).toBe(403);
		expect((await call("PUT", { address: "" })).json).toEqual({ error: "forbidden", reason: "pc_only" });
	});
});

describe("game address over HTTP", () => {
	let server: TestServer | undefined;
	afterEach(async () => {
		await server?.close();
		server = undefined;
	});

	test("GET /api/v1/game/address matches the contract", async () => {
		server = await startTestServer();
		const r = await server.call("GET", "/api/v1/game/address");
		expect(r.status).toBe(200);
		validateResponse("/api/v1/game/address", "get", 200, r.body);
		expect(r.body.address).toBe("127.0.0.1:2942");
	});
});
