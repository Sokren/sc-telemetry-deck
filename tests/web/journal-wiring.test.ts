import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test, vi } from "vitest";
import { watchGame } from "../../src/web/app.js";
import { createHandler } from "../../src/web/http.js";
import { readLines } from "../../src/web/journal.js";
import { startServer, VERSION } from "../../src/web/server-core.js";
import { MemoryJournal } from "./memory-journal.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
	vi.useRealTimers();
	for (const c of cleanups.splice(0)) await c();
});

describe("journal branché à l'appli", () => {
	test("démarrage et arrêt : app_start (versions) puis app_stop, dans <réglages>/logs", async () => {
		const settingsDir = fs.mkdtempSync(path.join(os.tmpdir(), "sc-jw-"));
		cleanups.push(() => fs.rmSync(settingsDir, { recursive: true, force: true }));
		const s = await startServer({
			settingsDir,
			dataDir: path.join(root, "schema"),
			staticDir: path.join(root, "src/web/static"),
			openapiFile: path.join(root, "src/web/openapi.json"),
			port: 0,
			gameAddress: "127.0.0.1:1",
			openBrowser: false,
			log: () => {},
		});
		await s.close();
		const lines = readLines(path.join(settingsDir, "logs"), "audit");
		expect(lines[0]).toMatchObject({ source: "app", event: "app_start", data: { version: VERSION, contract: "1.15.0" } });
		expect(lines.at(-1)).toMatchObject({ source: "app", event: "app_stop" });
	});

	test("erreur interne : une ligne de diagnostic, sans le texte de l'exception", async () => {
		const journal = new MemoryJournal();
		const handler = createHandler(
			[{ method: "GET", path: "/api/v1/boom", public: true, handle: async () => { throw new Error("C:\\Users\\quelqu-un sct_ext_secret"); } }],
			{ main: () => "m".repeat(32), mobile: () => "n".repeat(32), journal },
		);
		const server = http.createServer(handler);
		await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
		cleanups.push(() => new Promise<void>((r) => server.close(() => r())));
		const r = await fetch(`http://127.0.0.1:${(server.address() as { port: number }).port}/api/v1/boom`);
		expect(r.status).toBe(500);
		expect(journal.diags).toEqual([{ level: "error", source: "app", event: "internal", msg: "Internal error", data: { method: "GET", route: "/api/v1/boom" } }]);
		expect(JSON.stringify(journal.diags)).not.toMatch(/quelqu-un|sct_ext/);
	});

	test("données du jeu : arrivée et perte journalisées seulement quand l'état change", () => {
		vi.useFakeTimers();
		const journal = new MemoryJournal();
		let state: "live" | "no_data" = "no_data";
		const stop = watchGame(() => state, journal, 5000);
		vi.advanceTimersByTime(5000);
		expect(journal.diags).toEqual([]);
		state = "live";
		vi.advanceTimersByTime(15_000);
		state = "no_data";
		vi.advanceTimersByTime(5000);
		stop();
		state = "live";
		vi.advanceTimersByTime(5000);
		expect(journal.diags.map((d) => [d.level, d.source, d.event, d.msg])).toEqual([
			["info", "game", "game_data", "Game data received"],
			["warn", "game", "game_data_lost", "No more game data"],
		]);
	});
});

describe("wired journal: malformed address", () => {
	test("invalid %-encoding in the path: 400 bad_request, no internal error", async () => {
		const journal = new MemoryJournal();
		const handler = createHandler([{ method: "GET", path: "/api/v1/views/{id}", public: true, handle: async () => ({ status: 200, json: {} }) }], {
			main: () => "m".repeat(32),
			mobile: () => "n".repeat(32),
			journal,
		});
		const server = http.createServer(handler);
		await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
		cleanups.push(() => new Promise<void>((r) => server.close(() => r())));
		const r = await fetch(`http://127.0.0.1:${(server.address() as { port: number }).port}/api/v1/views/%E0%A4%A`);
		expect([r.status, ((await r.json()) as { error?: string }).error]).toEqual([400, "bad_request"]);
		expect(journal.diags).toEqual([]);
	});
});
