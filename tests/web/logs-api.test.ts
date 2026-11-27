import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { IncomingMessage } from "node:http";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { Journal, readLines } from "../../src/web/journal.js";
import { startTestServer, validateResponse, type TestServer } from "./harness.js";
import { unzip } from "./unzip.js";

let s: TestServer;
let journal: Journal;
let dir: string;
const opened: string[] = [];
beforeAll(async () => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "sc-logs-"));
	let settings: { token: string; mobileToken: string } | undefined;
	journal = new Journal({ dir, secrets: () => (settings ? [settings.token, settings.mobileToken] : []) });
	s = await startTestServer({ game: null, extra: { journal, isLocal: (_req: IncomingMessage) => true, logsOpenFolder: (d: string) => opened.push(d) } });
	settings = s.deps.settings;
});
afterAll(async () => {
	await s.close();
	await journal.close();
	fs.rmSync(dir, { recursive: true, force: true });
});

describe("/api/v1/logs", () => {
	test("état : dossier, fichiers, total, plafond (≈ 11 Mo), conforme au contrat", async () => {
		journal.audit("app_start", "app", { data: { version: "test" } });
		await journal.flush();
		const r = await s.call("GET", "/api/v1/logs");
		expect(r.status).toBe(200);
		validateResponse("/api/v1/logs", "GET", 200, r.body);
		expect(r.body).toMatchObject({ dir, maxBytes: 11534336, failed: false });
		expect(r.body.files.map((f: { name: string }) => f.name)).toContain("audit.jsonl");
		expect(r.body.totalBytes).toBeGreaterThan(0);
	});

	test("jeton mobile : refusé (PC et jeton admin seulement)", async () => {
		const r = await s.call("GET", "/api/v1/logs", { auth: "mobile" });
		expect(r.status).toBe(403);
	});

	test("ouvrir le dossier", async () => {
		const r = await s.call("POST", "/api/v1/logs/open-folder");
		expect(r.status).toBe(204);
		expect(opened).toEqual([dir]);
	});

	test("aperçu : les plus récentes d'abord, sans IP", async () => {
		journal.audit("access_denied", "api:ext:tk_9", { reason: "lan", data: { route: "/api/v1/status", ip: "192.168.1.9" } });
		await s.call("POST", "/api/v1/access/tokens", { body: { name: "Overlay", level: "read", lan: false } });
		await journal.flush();
		const r = await s.call("GET", "/api/v1/logs/preview?limit=50");
		expect(r.status).toBe(200);
		validateResponse("/api/v1/logs/preview", "GET", 200, r.body);
		const events = r.body.entries.map((e: { event: string }) => e.event);
		expect(events.indexOf("token_created")).toBeLessThan(events.indexOf("access_denied"));
		expect(JSON.stringify(r.body)).not.toMatch(/"ip"|192\.168/);
	});

	test("export : zip avec historique, diagnostic et info, sans secret ni IP ; trace logs_exported", async () => {
		journal.diag("warn", "game", "game_data_lost", "Plus de données du jeu / No more game data");
		await journal.flush();
		const res = await fetch(`${s.url}/api/v1/logs/export`, { headers: { authorization: `Bearer ${s.token}` } });
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toBe("application/zip");
		const files = unzip(Buffer.from(await res.arrayBuffer()));
		expect([...files.keys()].sort()).toEqual(["app.jsonl", "audit.jsonl", "info.json"]);
		const all = [...files.values()].map((b) => b.toString("utf-8")).join("\n");
		expect(all).not.toContain(s.token);
		expect(all).not.toContain(s.mobileToken);
		expect(all).not.toMatch(/"ip"|192\.168|sct_ext_/);
		const info = JSON.parse(files.get("info.json")!.toString("utf-8"));
		expect(info).toMatchObject({ version: "0.0.0-test", contract: "1.14.0", schema: "test", lan: false, tokens: 1 });
		await journal.flush();
		expect(readLines(dir, "audit").at(-1)).toMatchObject({ event: "logs_exported", source: "api:admin" });
	});

	test("vider : il ne reste que logs_cleared", async () => {
		const r = await s.call("DELETE", "/api/v1/logs");
		expect(r.status).toBe(204);
		await journal.flush();
		expect(readLines(dir, "audit").map((l) => l.event)).toEqual(["logs_cleared"]);
		expect(readLines(dir, "app")).toEqual([]);
	});
});
