// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
import type { IncomingMessage } from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import type { WebSettings } from "../../src/web/config.js";
import type { Route } from "../../src/web/http.js";
import { schemaRoutes } from "../../src/web/routes/schema.js";
import { pickSchema, SchemaStore } from "../../src/web/schema-store.js";
import { builtinFiles, gameFolder, withField } from "../game/fake-exe.js";
import { MemoryJournal } from "./memory-journal.js";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "sctd-schema-api-"));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
const req = { headers: {}, socket: {} } as unknown as IncomingMessage;
const TYPE_FLOAT = 2;

function setup(o: { local?: boolean; raw?: string[]; start?: Partial<WebSettings> } = {}) {
	const settings = { port: 1, lan: false, token: "t".repeat(32), ...o.start } as WebSettings;
	const store = new SchemaStore(fs.mkdtempSync(path.join(root, "store-")));
	const choice = pickSchema({ builtinDesc: "schema/sc_extrait.desc", builtinInfo: "schema/schema-info.json", store, log: () => {} });
	const journal = new MemoryJournal();
	const routes = schemaRoutes({
		store,
		choice,
		settings,
		save: () => {},
		isLocal: () => o.local ?? true,
		rawPaths: () => o.raw ?? [],
		journal,
		defaultRoot: path.join(root, "nowhere"),
	});
	const call = async (method: string, p: string, body?: unknown) => {
		const route = routes.find((r) => r.method === method && r.path === p) as Route;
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
	const scanned = async () => {
		for (let i = 0; i < 500; i++) {
			const r = await call("GET", "/api/v1/schema/scan");
			if (r.json.state !== "running") return r.json;
			await new Promise((ok) => setTimeout(ok, 10));
		}
		throw new Error("scan never ended");
	};
	return { settings, store, journal, call, scanned };
}

describe("schema routes", () => {
	test("refused outside the PC", async () => {
		const { call } = setup({ local: false });
		for (const [m, p] of [
			["GET", "/api/v1/schema"],
			["PUT", "/api/v1/schema/folders"],
			["POST", "/api/v1/schema/scan"],
			["GET", "/api/v1/schema/scan"],
			["DELETE", "/api/v1/schema/scan"],
			["POST", "/api/v1/schema/apply"],
			["POST", "/api/v1/schema/revert"],
		])
			expect(await call(m!, p!, {})).toEqual({ status: 403, json: { error: "forbidden", reason: "pc_only" } });
	});

	test("state at start: built-in schema, default folders not found, PTU by default", async () => {
		const { call } = setup();
		const r = await call("GET", "/api/v1/schema");
		expect(r.status).toBe(200);
		expect(r.json).toMatchObject({ source: "builtin", builtin: { changelist: 13273298 }, pendingRestart: false, newPaths: [], defaultChannel: "ptu", scan: { state: "idle" } });
		expect(r.json.folders.ptu).toMatchObject({ path: path.join(root, "nowhere", "PTU"), found: false });
	});

	test("the last channel seen picks LIVE by default", async () => {
		const { call } = setup({ start: { gamePassphrase: { lastChannel: "live" } } });
		expect((await call("GET", "/api/v1/schema")).json.defaultChannel).toBe("live");
	});

	test("folders: relative path refused, missing folder found false, game folder found", async () => {
		const { call, settings } = setup();
		expect(await call("PUT", "/api/v1/schema/folders", { ptu: "relative\\PTU" })).toEqual({ status: 400, json: { error: "bad_folder" } });
		const missing = await call("PUT", "/api/v1/schema/folders", { live: path.join(root, "no", "LIVE") });
		expect(missing.json.live).toMatchObject({ found: false });
		const game = gameFolder(root);
		const ok = await call("PUT", "/api/v1/schema/folders", { ptu: game });
		expect(ok.json.ptu).toMatchObject({ path: game, found: true });
		expect(ok.json.ptu.size).toBeGreaterThan(0);
		expect(settings.schemaFolders).toEqual({ live: path.join(root, "no", "LIVE"), ptu: game });
	});

	test("scanning a folder without the game is refused", async () => {
		const { call } = setup();
		await call("PUT", "/api/v1/schema/folders", { ptu: path.join(root, "nope") });
		expect(await call("POST", "/api/v1/schema/scan", { channel: "ptu" })).toEqual({ status: 400, json: { error: "folder_not_found" } });
		expect(await call("POST", "/api/v1/schema/scan", { channel: "eptu" })).toEqual({ status: 400, json: { error: "bad_request" } });
	});

	test("the same schema ends in 'same' and cannot be applied", async () => {
		const { call, scanned } = setup();
		await call("PUT", "/api/v1/schema/folders", { ptu: gameFolder(root) });
		expect((await call("POST", "/api/v1/schema/scan", { channel: "ptu" })).status).toBe(202);
		expect(await scanned()).toMatchObject({ state: "done", result: { kind: "same", build: { changelist: 13359551 } } });
		expect(await call("POST", "/api/v1/schema/apply")).toEqual({ status: 409, json: { error: "nothing_to_apply" } });
	});

	test("a new field ends in 'new'; apply saves it and asks for a restart", async () => {
		const { call, scanned, store, journal } = setup();
		const files = withField(builtinFiles(), "ActorVitals", { name: "stamina", number: 99, type: 11, typeName: ".sc.game.telemetry.v1.Gauge" } as never);
		await call("PUT", "/api/v1/schema/folders", { ptu: gameFolder(root, files) });
		await call("POST", "/api/v1/schema/scan", { channel: "ptu" });
		const s = await scanned();
		expect(s.result.kind).toBe("new");
		expect(s.result.diff.added).toEqual(["actor.vitals.stamina"]);
		expect(s.result.diff.brokenUsed).toEqual([]);
		const a = await call("POST", "/api/v1/schema/apply");
		expect(a.status).toBe(200);
		expect(store.current()?.meta).toMatchObject({ channel: "PTU", changelist: 13359551, added: ["actor.vitals.stamina"] });
		expect((await call("GET", "/api/v1/schema")).json).toMatchObject({ pendingRestart: true, saved: { changelist: 13359551 } });
		expect(journal.audits.some((e) => e.event === "schema_applied")).toBe(true);
	});

	test("a scan that would break a used path is refused and cannot be applied", async () => {
		const { call, scanned } = setup();
		await call("PUT", "/api/v1/schema/folders", { ptu: gameFolder(root, withField(builtinFiles(), "VehicleState", null, "lights_enabled")) });
		await call("POST", "/api/v1/schema/scan", { channel: "ptu" });
		const s = await scanned();
		expect(s.result.kind).toBe("refused");
		expect(s.result.diff.brokenUsed).toContain("vehicle.state.lights_enabled");
		expect(await call("POST", "/api/v1/schema/apply")).toEqual({ status: 409, json: { error: "nothing_to_apply" } });
	});

	test("raw view items that lose their field are listed", async () => {
		const { call, scanned } = setup({ raw: ["actor.vitals.heart_rate"] });
		await call("PUT", "/api/v1/schema/folders", { ptu: gameFolder(root, withField(builtinFiles(), "ActorVitals", null, "heart_rate")) });
		await call("POST", "/api/v1/schema/scan", { channel: "ptu" });
		expect((await scanned()).result.diff.lostRaw).toEqual(["actor.vitals.heart_rate"]);
	});

	test("an exe without a schema ends in 'notfound'", async () => {
		const { call, scanned } = setup();
		await call("PUT", "/api/v1/schema/folders", { ptu: gameFolder(root, []) });
		await call("POST", "/api/v1/schema/scan", { channel: "ptu" });
		expect((await scanned()).result.kind).toBe("notfound");
	});

	test("a second scan while one runs gets 409 scan_busy, and a scan can be stopped", async () => {
		const { call, scanned } = setup();
		await call("PUT", "/api/v1/schema/folders", { ptu: gameFolder(root) });
		expect((await call("POST", "/api/v1/schema/scan", { channel: "ptu" })).status).toBe(202);
		expect(await call("POST", "/api/v1/schema/scan", { channel: "ptu" })).toEqual({ status: 409, json: { error: "scan_busy" } });
		expect((await call("DELETE", "/api/v1/schema/scan")).status).toBe(200);
		expect((await scanned()).state).toMatch(/idle|done/);
	});

	test("revert to built-in and to previous ask for a restart; nothing to revert is 409", async () => {
		const { call, store } = setup();
		expect(await call("POST", "/api/v1/schema/revert", { to: "builtin" })).toEqual({ status: 409, json: { error: "nothing_to_revert" } });
		expect(await call("POST", "/api/v1/schema/revert", { to: "previous" })).toEqual({ status: 409, json: { error: "nothing_to_revert" } });
		expect(await call("POST", "/api/v1/schema/revert", { to: "other" })).toEqual({ status: 400, json: { error: "bad_request" } });
		store.save(fs.readFileSync("schema/sc_extrait.desc"), {
			channel: "PTU",
			changelist: 13359551,
			version: "x",
			scannedAt: "2026-12-08T00:00:00.000Z",
			exeSize: 1,
			exeMtime: "2026-12-08T00:00:00.000Z",
			added: [],
		});
		expect((await call("GET", "/api/v1/schema")).json.pendingRestart).toBe(true);
		const r = await call("POST", "/api/v1/schema/revert", { to: "builtin" });
		expect(r.status).toBe(200);
		expect(store.current()).toBeNull();
		expect(r.json.pendingRestart).toBe(false);
		expect((await call("POST", "/api/v1/schema/revert", { to: "previous" })).json.pendingRestart).toBe(true);
	});
});
