import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { AccessStore, type PluginGrant } from "../../src/web/access.js";
import type { WebSettings } from "../../src/web/config.js";
import { parseSavedPlugins, PluginManager, REFUSAL_MS, type RightsAnswer } from "../../src/web/plugins/manager.js";

let root: string;
let settings: WebSettings;
let mgr: PluginManager;
let clock: number;
const closed: string[] = [];
const told: [string, RightsAnswer][] = [];
const audit: [string, string, unknown][] = [];

const grant = (over: Partial<PluginGrant> = {}): PluginGrant => ({ level: "read", views: { read: false, edit: false, create: false }, ...over });
const KEEP_ALIVE = "setInterval(() => {}, 1000);";
const RIGHTS = ["read.status", "read.character", "actions.lights_controller", "actions.spaceship_power", "actions.protected"];

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "sc-rr-"));
	settings = { port: 8743, lan: false, token: "PRINCIPAL-".padEnd(40, "x") };
	clock = Date.parse("2026-11-29T10:00:00Z");
	closed.length = 0;
	told.length = 0;
	audit.length = 0;
	mgr = new PluginManager({
		dir: root,
		settings,
		save: () => {},
		access: new AccessStore(settings, () => {}),
		apiUrl: () => "http://127.0.0.1:8743",
		contract: "1.16.0",
		finder: { node: () => process.execPath, python: () => undefined },
		closeStreams: (id) => closed.push(id),
		notify: (id, a) => told.push([id, a]),
		onEvent: (event, id, data) => audit.push([event, id, data]),
		now: () => clock,
		restartDelayMs: 20,
	});
});
afterEach(async () => {
	await mgr.close();
	fs.rmSync(root, { recursive: true, force: true });
});

function write(id: string, manifest: Record<string, unknown> = {}, script = KEEP_ALIVE): void {
	const dir = path.join(root, id);
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify({ name: id, version: "1.0.0", run: { exec: "node", args: ["main.mjs"] }, access: "pilot", rights: RIGHTS, ...manifest }));
	fs.writeFileSync(path.join(dir, "main.mjs"), script);
}
const waitFor = async (cond: () => boolean, ms = 8000) => {
	const end = Date.now() + ms;
	while (!cond()) {
		if (Date.now() > end) throw new Error("timeout");
		await new Promise((r) => setTimeout(r, 20));
	}
};
const info = (id: string) => mgr.get(id)!;
/** Enabled with only read.status and read.character (level Read), running. */
async function running(id = "p", manifest: Record<string, unknown> = {}) {
	write(id, manifest);
	mgr.scan();
	const r = mgr.enable(id, { hash: info(id).hash!, grant: { ...grant(), rights: { "read.status": true, "read.character": true } } });
	if (typeof r === "string") throw new Error(r);
	await waitFor(() => info(id).state === "running");
}

describe("plugin rights request: what may be asked", () => {
	test("only while running", async () => {
		write("p");
		mgr.scan();
		expect(mgr.requestRights("p", { rights: ["actions.lights_controller"] })).toBe("not_running");
	});

	test("malformed bodies are refused", async () => {
		await running();
		for (const body of [null, [], {}, { rights: [] }, { rights: "x" }, { rights: [1] }, { rights: ["a".repeat(81)] }, { rights: Array(11).fill("read.status") }, { rights: ["read.status"], extra: 1 }, { rights: ["actions.lights_controller"], reason: "" }, { rights: ["actions.lights_controller"], reason: "x".repeat(141) }, { rights: ["actions.lights_controller"], reason: "a\nb" }, { rights: ["actions.lights_controller"], reason: 3 }]) {
			expect(mgr.requestRights("p", body), JSON.stringify(body)).toBe("bad_request");
		}
	});

	test("never a right its plugin.json does not list, never the protected actions", async () => {
		await running();
		expect(mgr.requestRights("p", { rights: ["read.ship"] })).toBe("not_in_manifest");
		expect(mgr.requestRights("p", { rights: ["actions.lights_controller", "actions.player"] })).toBe("not_in_manifest");
		expect(mgr.requestRights("p", { rights: ["actions.protected"] })).toBe("protected");
		expect(info("p").request).toBeUndefined();
	});

	test("a plugin without rights in its manifest has nothing to ask", async () => {
		write("m", { rights: undefined });
		mgr.scan();
		mgr.enable("m", { hash: info("m").hash!, grant: grant() });
		await waitFor(() => info("m").state === "running");
		expect(mgr.requestRights("m", { rights: ["actions.lights_controller"] })).toBe("not_in_manifest");
	});

	test("rights already granted: nothing to ask", async () => {
		await running();
		expect(mgr.requestRights("p", { rights: ["read.status"] })).toBe("granted");
		expect(info("p").request).toBeUndefined();
	});
});

describe("plugin rights request: the player answers", () => {
	test("pending until answered; one at a time; logged", async () => {
		await running();
		expect(mgr.requestRights("p", { rights: ["actions.spaceship_power", "read.status"], reason: "To cut the weapons when selling." })).toBe("pending");
		expect(info("p").request).toEqual({ rights: ["actions.spaceship_power"], reason: "To cut the weapons when selling.", at: "2026-11-29T10:00:00.000Z" });
		expect(mgr.requestRights("p", { rights: ["actions.lights_controller"] })).toBe("already_pending");
		expect(audit).toContainEqual(["plugin_rights_requested", "p", { rights: "actions.spaceship_power" }]);
	});

	test("grant: rights added, level raised to what they need (never above the manifest), applied at once, plugin told", async () => {
		await running();
		mgr.requestRights("p", { rights: ["actions.spaceship_power"] });
		closed.length = 0;
		const r = mgr.answerRights("p", { grant: true });
		expect(typeof r).toBe("object");
		expect(settings.plugins!.p.grant).toMatchObject({ level: "pilot", rights: { "read.status": true, "read.character": true, "actions.spaceship_power": true } });
		expect(told).toEqual([["p", { granted: ["actions.spaceship_power"], refused: [] }]]);
		expect(closed).toEqual(["plugin:p"]);
		expect(info("p").request).toBeUndefined();
		expect(audit).toContainEqual(["plugin_rights_changed", "p", { level: "pilot", granted: "actions.spaceship_power" }]);
		expect(mgr.answerRights("p", { grant: true })).toBe("no_request");
	});

	test("refuse: not asked again for 30 minutes, even after a restart", async () => {
		await running();
		mgr.requestRights("p", { rights: ["actions.spaceship_power"] });
		mgr.answerRights("p", { grant: false });
		expect(settings.plugins!.p.grant.rights!["actions.spaceship_power"]).toBeUndefined();
		expect(told).toEqual([["p", { granted: [], refused: ["actions.spaceship_power"] }]]);
		expect(closed).toEqual([]);
		expect(mgr.requestRights("p", { rights: ["actions.spaceship_power"] })).toBe("refused_recently");
		expect(mgr.retryAfter("p", { rights: ["actions.spaceship_power"] })).toBe(REFUSAL_MS / 1000);
		// Another right may still be asked.
		expect(mgr.requestRights("p", { rights: ["actions.lights_controller"] })).toBe("pending");
		mgr.answerRights("p", { grant: false });
		await mgr.restart("p");
		await waitFor(() => info("p").state === "running");
		expect(mgr.requestRights("p", { rights: ["actions.spaceship_power"] })).toBe("refused_recently");
		clock += REFUSAL_MS;
		expect(mgr.requestRights("p", { rights: ["actions.spaceship_power"] })).toBe("pending");
		expect(audit).toContainEqual(["plugin_rights_refused", "p", { rights: "actions.spaceship_power", never: false }]);
	});

	test("refuse for good: kept in settings until its files change", async () => {
		await running();
		mgr.requestRights("p", { rights: ["actions.spaceship_power"] });
		mgr.answerRights("p", { grant: false, never: true });
		expect(settings.plugins!.p.noAsk).toEqual(["actions.spaceship_power"]);
		clock += REFUSAL_MS * 10;
		expect(mgr.requestRights("p", { rights: ["actions.spaceship_power"] })).toBe("refused_until_update");
		// Same files, rights edited: still refused.
		mgr.enable("p", { hash: info("p").hash!, grant: grant() });
		expect(mgr.requestRights("p", { rights: ["actions.spaceship_power"] })).toBe("refused_until_update");
		// New version: it may ask again.
		fs.appendFileSync(path.join(root, "p", "main.mjs"), "\n// v2\n");
		mgr.scan();
		await waitFor(() => info("p").state === "changed");
		mgr.enable("p", { hash: info("p").hash!, grant: grant() });
		await waitFor(() => info("p").state === "running");
		expect(settings.plugins!.p.noAsk).toBeUndefined();
		expect(mgr.requestRights("p", { rights: ["actions.spaceship_power"] })).toBe("pending");
	});

	test("the request ends with the process; rights granted meanwhile in the Plugins window close it", async () => {
		await running();
		mgr.requestRights("p", { rights: ["actions.spaceship_power"] });
		await mgr.stop("p");
		expect(info("p").request).toBeUndefined();
		await mgr.start("p");
		await waitFor(() => info("p").state === "running");
		mgr.requestRights("p", { rights: ["actions.spaceship_power"] });
		mgr.enable("p", { hash: info("p").hash!, grant: { ...grant({ level: "pilot" }), rights: { "read.status": true, "actions.spaceship_power": true } } });
		expect(info("p").request).toBeUndefined();
	});

	test("bad answers", async () => {
		await running();
		expect(mgr.answerRights("nope", { grant: true })).toBe("unknown");
		expect(mgr.answerRights("p", { grant: "yes" })).toBe("invalid");
		expect(mgr.answerRights("p", { grant: true })).toBe("no_request");
	});
});

describe("what the manifest asked for, remembered at each consent", () => {
	test("saved at enable and shown as askedBefore; read back from settings.json", async () => {
		await running();
		expect(settings.plugins!.p.asked).toEqual({ access: "pilot", rights: RIGHTS, external: [] });
		expect(info("p").askedBefore).toEqual({ access: "pilot", rights: RIGHTS, external: [] });
		const back = parseSavedPlugins(JSON.parse(JSON.stringify(settings.plugins)));
		expect(back.p.asked).toEqual({ access: "pilot", rights: RIGHTS, external: [] });
	});

	test("bad asked / noAsk entries are dropped, the plugin stays", () => {
		const base = { enabled: true, hash: "a".repeat(64), grant: grant() };
		const back = parseSavedPlugins({ x: { ...base, asked: { access: "root", rights: [] }, noAsk: ["not.a.right"] }, y: { ...base, asked: { access: "read", rights: ["read.zzz"] } } });
		expect(back.x).toEqual(base);
		expect(back.y).toEqual(base);
	});
});
