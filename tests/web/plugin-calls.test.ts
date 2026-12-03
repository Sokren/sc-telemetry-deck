import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { AccessLevel, AccessToken, Caller } from "../../src/web/access.js";
import { callablePlugins, callPlugin, type CallTarget } from "../../src/web/plugin-calls.js";
import type { CallFrom } from "../../src/web/plugin-commands.js";
import type { PageCommandSpec } from "../../src/web/plugins/manifest.js";
import { OPENAPI, startTestServer, validateResponse, type TestServer } from "./harness.js";
import { MemoryJournal } from "./memory-journal.js";

const estimate: Record<string, PageCommandSpec> = { "mining.estimate": { args: { mass: "number" }, external: true, description: "Estimates a rock" }, "page.only": { args: {} } };

const token = (o: Partial<AccessToken> = {}): Caller => ({
	kind: "external",
	token: { id: "t1", name: "VoiceAttack", level: "pilot", lan: false, hash: "h", last4: "abcd", created: "2026-12-02T00:00:00Z", ...o },
});
const pluginToken = (id: string, o: Partial<AccessToken> = {}): Caller =>
	token({ id: `plugin:${id}`, name: id === "other" ? "Other plugin" : id, plugin: { id, views: { read: false, edit: false, create: false } }, ...o });

function setup(o: { level?: AccessLevel; running?: boolean } = {}) {
	const target: CallTarget = { name: "Rock Calc", running: o.running ?? true, level: o.level ?? "read", commands: estimate };
	const noted: [string, string, string, number][] = [];
	const sent: [string, string, Record<string, unknown>, CallFrom | undefined][] = [];
	const deps = {
		plugins: {
			callTarget: (id: string) => (id === "rockcalc" ? target : undefined),
			noteCall: (id: string, by: { name: string; source: string }, command: string, status: number) => void noted.push([id, by.name, command, status]),
		},
		commands: {
			send: async (plugin: string, command: string, args: Record<string, unknown>, from?: CallFrom) => (sent.push([plugin, command, args, from]), { status: 200, json: { result: { value: 1 } } }),
		},
	};
	const call = (caller: Caller, command: string, body: unknown, id = "rockcalc") => callPlugin(deps, caller, id, command, body);
	return { call, noted, sent };
}

describe("calling a plugin from another tool (decision)", () => {
	test("no right → answered exactly like an unknown plugin (404, nothing revealed), the refusal kept for the history", async () => {
		const { call, sent } = setup({ level: "pilot" });
		const refused = await call(token({ calls: [] }), "mining.estimate", { mass: 3 });
		const unknown = await call(token({ calls: [] }), "mining.estimate", { mass: 3 }, "ghost");
		const seen = (a: { status: number; json: unknown }) => ({ status: a.status, json: a.json });
		expect(seen(refused)).toEqual({ status: 404, json: { error: "unknown_command" } });
		expect(seen(unknown)).toEqual(seen(refused));
		expect(seen(await call(token({ calls: [] }), "page.only", {}))).toEqual(seen(refused));
		expect(refused).toMatchObject({ denied: "right" });
		expect(sent).toEqual([]);
	});

	test("the ticked right is enough: a read token may query a plugin granted pilot", async () => {
		const { call, sent } = setup({ level: "pilot" });
		expect(await call(token({ level: "read", calls: ["rockcalc"] }), "mining.estimate", { mass: 3 })).toEqual({ status: 200, json: { result: { value: 1 } } });
		expect(sent).toHaveLength(1);
	});

	test("a page-only command answers exactly like an unknown command and an unknown plugin (404, not noted)", async () => {
		const { call, noted } = setup();
		const main: Caller = { kind: "main" };
		const a = await call(main, "page.only", {});
		expect(a).toEqual({ status: 404, json: { error: "unknown_command" } });
		expect(await call(main, "nope", {})).toEqual(a);
		expect(await call(main, "mining.estimate", { mass: 1 }, "ghost")).toEqual(a);
		expect(await call(main, "constructor", {})).toEqual(a);
		expect(noted).toEqual([]);
	});

	test("a paired device or an anonymous caller is refused (pc_only)", async () => {
		const { call } = setup();
		for (const c of [{ kind: "mobile" } as const, { kind: "anonymous" } as const]) expect(await call(c, "mining.estimate", { mass: 1 })).toEqual({ status: 403, json: { error: "forbidden", reason: "pc_only" } });
	});

	test("a plugin calling itself → 400 self_call; stopped plugin → 503 plugin_not_running", async () => {
		expect(await setup().call(pluginToken("rockcalc", { calls: ["rockcalc"] }), "mining.estimate", { mass: 1 })).toEqual({ status: 400, json: { error: "self_call" } });
		expect(await setup({ running: false }).call({ kind: "main" }, "mining.estimate", { mass: 1 })).toEqual({ status: 503, json: { error: "plugin_not_running" } });
	});

	test.each([[[]], ["x"], [null], [{}], [{ mass: 1, from: { kind: "app", name: "x" } }], [{ mass: "3" }]])("bad body %j → 400 bad_arguments", async (body) => {
		const { call, sent } = setup();
		expect(await call({ kind: "main" }, "mining.estimate", body)).toEqual({ status: 400, json: { error: "bad_arguments" } });
		expect(sent).toEqual([]);
	});

	test("from is written by the app: app, plugin name, token name", async () => {
		const { call, sent } = setup();
		await call({ kind: "main" }, "mining.estimate", { mass: 1 });
		await call(pluginToken("other", { calls: ["rockcalc"] }), "mining.estimate", { mass: 2 });
		await call(token({ calls: ["rockcalc"] }), "mining.estimate", { mass: 3 });
		expect(sent.map((s) => s[3])).toEqual([
			{ kind: "app", name: "SC Telemetry Deck" },
			{ kind: "plugin", name: "Other plugin" },
			{ kind: "external", name: "VoiceAttack" },
		]);
		expect(sent[2].slice(0, 3)).toEqual(["rockcalc", "mining.estimate", { mass: 3 }]);
	});

	test("every call past the 404 is noted for the called plugin, with its status", async () => {
		const { call, noted } = setup({ level: "pilot" });
		await call(token({ calls: [] }), "mining.estimate", { mass: 1 });
		await call({ kind: "main" }, "mining.estimate", { mass: 1 });
		expect(noted).toEqual([
			["rockcalc", "VoiceAttack", "mining.estimate", 404],
			["rockcalc", "SC Telemetry Deck", "mining.estimate", 200],
		]);
	});

	test("the published contract: no level or right refusal on calls, an unticked plugin answers 404 like an unknown one", () => {
		const responses = OPENAPI.paths["/api/v1/plugins/{id}/call/{command}"].post.responses;
		expect(responses["403"].description).not.toMatch(/\blevel\b|niveau|\bright\b/);
		expect(responses["404"].description).toMatch(/tick/);
		validateResponse("/api/v1/plugins/{id}/call/{command}", "POST", 404, { error: "unknown_command" });
	});

	test("discovery lists only the plugins the caller may query, never page-only commands", () => {
		const targets: Record<string, CallTarget> = {
			rockcalc: { name: "Rock Calc", running: true, level: "read", commands: estimate },
			pilotplug: { name: "Pilot", running: false, level: "pilot", commands: { "x.y": { args: {}, external: true } } },
		};
		const plugins = { list: () => [{ id: "pagey" }, { id: "pilotplug" }, { id: "rockcalc" }] as { id: string }[], callTarget: (id: string) => targets[id] };
		const rockcalc = { id: "rockcalc", name: "Rock Calc", running: true, level: "read", commands: [{ name: "mining.estimate", args: { mass: "number" }, description: "Estimates a rock" }] };
		expect(callablePlugins(plugins, token({ level: "read", calls: ["rockcalc"] }))).toEqual([rockcalc]);
		expect(callablePlugins(plugins, token({ level: "read", calls: ["rockcalc", "pilotplug"] })).map((p) => p.id)).toEqual(["pilotplug", "rockcalc"]);
		expect(callablePlugins(plugins, pluginToken("rockcalc", { calls: ["rockcalc"] }))).toEqual([]);
		expect(callablePlugins(plugins, { kind: "main" }).map((p) => p.id)).toEqual(["pilotplug", "rockcalc"]);
	});
});

/** Plugin answering `plugin.call` on its own event stream: `who` returns the `from` it got, the rest `{ value: 1 }`. */
const callee = `const auth = { authorization: "Bearer " + process.env.SC_TELEMETRY_TOKEN };
const ev = await fetch(process.env.SC_TELEMETRY_URL + "/api/v1/events", { headers: auth });
console.log("LISTENING");
let buf = "";
for await (const chunk of ev.body) {
	buf += Buffer.from(chunk).toString();
	let i;
	while ((i = buf.indexOf("\\n\\n")) >= 0) {
		const block = buf.slice(0, i);
		buf = buf.slice(i + 2);
		if (!block.startsWith("event: plugin.call")) continue;
		const msg = JSON.parse(block.split("\\n").find((l) => l.startsWith("data: ")).slice(6));
		const answer = { id: msg.id, result: msg.command === "who" ? { from: msg.from } : { value: 1 } };
		await fetch(process.env.SC_TELEMETRY_URL + "/api/v1/plugins/self/reply", { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify(answer) });
	}
}`;

describe("calling a plugin over HTTP", () => {
	let dir: string;
	let srv: TestServer;
	let local = true;
	let journal: MemoryJournal;
	beforeEach(async () => {
		dir = fs.mkdtempSync(path.join(os.tmpdir(), "sc-calls-"));
		local = true;
		journal = new MemoryJournal();
		srv = await startTestServer({ game: null, extra: { journal, isLocal: () => local, plugins: { dir, finder: { node: () => process.execPath, python: () => undefined }, openFolder: () => {} } } });
	});
	afterEach(async () => {
		await srv.close();
		fs.rmSync(dir, { recursive: true, force: true });
	});

	const waitFor = async (cond: () => Promise<boolean>, ms = 8000) => {
		const end = Date.now() + ms;
		while (!(await cond())) {
			if (Date.now() > end) throw new Error("timed out");
			await new Promise((r) => setTimeout(r, 30));
		}
	};
	async function startCallee(level: AccessLevel = "read"): Promise<void> {
		fs.mkdirSync(path.join(dir, "rockcalc"), { recursive: true });
		// No page: every command must be external (a page-only one would make the manifest invalid).
		const commands = { "mining.estimate": estimate["mining.estimate"], who: { args: {}, external: true } };
		fs.writeFileSync(path.join(dir, "rockcalc", "plugin.json"), JSON.stringify({ name: "Rock Calc", version: "1.0.0", run: { exec: "node", args: ["main.mjs"] }, access: "pilot", commands }));
		fs.writeFileSync(path.join(dir, "rockcalc", "main.mjs"), callee);
		const p = (await srv.call("POST", "/api/v1/plugins/scan")).body.plugins[0];
		await srv.call("POST", "/api/v1/plugins/rockcalc/enable", { body: { hash: p.hash, level, views: { read: false, edit: false, create: false } } });
		await waitFor(async () => (await srv.call("GET", "/api/v1/plugins/rockcalc/log")).body.output.some((l: { text: string }) => l.text === "LISTENING"));
	}
	const ext = async (o: { name?: string; level?: AccessLevel; lan?: boolean; calls?: string[] } = {}) => {
		const r = srv.access.create({ name: o.name ?? "VoiceAttack", level: o.level ?? "pilot", lan: o.lan ?? false, calls: o.calls ?? ["rockcalc"] });
		if (typeof r === "string") throw new Error(r);
		return r;
	};
	const post = (secret: string, p: string, body: unknown) =>
		fetch(srv.url + p, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: JSON.stringify(body) });

	test("the plugin gets from written by the app; its answer is wrapped in result with the app's headers only", async () => {
		await startCallee();
		const { secret } = await ext();
		await waitFor(async () => (await post(secret, "/api/v1/plugins/rockcalc/call/mining.estimate", { mass: 3 })).status === 200);
		const res = await post(secret, "/api/v1/plugins/rockcalc/call/mining.estimate", { mass: 3 });
		const body = await res.json();
		expect(res.status).toBe(200);
		validateResponse("/api/v1/plugins/{id}/call/{command}", "POST", 200, body);
		expect(body).toEqual({ result: { value: 1 } });
		expect(res.headers.get("set-cookie")).toBeNull();
		expect(res.headers.get("content-type")).toMatch(/^application\/json/);
		expect(await (await post(secret, "/api/v1/plugins/rockcalc/call/who", {})).json()).toEqual({ result: { from: { kind: "external", name: "VoiceAttack" } } });
		const unknown = await post(secret, "/api/v1/plugins/rockcalc/call/page.only", {});
		expect(unknown.status).toBe(404);
		validateResponse("/api/v1/plugins/{id}/call/{command}", "POST", 404, await unknown.json());
	});

	test("a token without the tick: an installed plugin answers exactly like an unknown one; the history keeps the reason", async () => {
		await startCallee();
		const ticked = await ext({ name: "Ticked" });
		await waitFor(async () => (await post(ticked.secret, "/api/v1/plugins/rockcalc/call/mining.estimate", { mass: 3 })).status === 200);
		const { token: t, secret } = await ext({ name: "Not ticked", calls: [] });
		journal.audits.length = 0;
		const installed = await post(secret, "/api/v1/plugins/rockcalc/call/mining.estimate", { mass: 3 });
		const ghost = await post(secret, "/api/v1/plugins/ghost/call/mining.estimate", { mass: 3 });
		const body = await installed.json();
		expect([installed.status, body]).toEqual([ghost.status, await ghost.json()]);
		expect(installed.status).toBe(404);
		validateResponse("/api/v1/plugins/{id}/call/{command}", "POST", 404, body);
		expect(journal.audits.filter((a) => a.event === "access_denied")).toContainEqual({ event: "access_denied", source: `api:ext:${t.id}`, reason: "right", data: { route: "/api/v1/plugins/{id}/call/{command}" } });
	});

	test("token level lowered after the right was ticked: the call still goes through (the tick is the consent)", async () => {
		await startCallee("pilot");
		const t = await ext({ level: "pilot" });
		await waitFor(async () => (await post(t.secret, "/api/v1/plugins/rockcalc/call/mining.estimate", { mass: 3 })).status === 200);
		expect((await srv.call("PUT", `/api/v1/access/tokens/${t.token.id}`, { body: { level: "read" } })).status).toBe(200);
		expect((await post(t.secret, "/api/v1/plugins/rockcalc/call/mining.estimate", { mass: 3 })).status).toBe(200);
	});

	test("a paired device is refused (pc_only); an external token without lan from the network is refused (lan)", async () => {
		await startCallee();
		const { secret } = await ext();
		expect((await srv.call("POST", "/api/v1/plugins/rockcalc/call/mining.estimate", { auth: "mobile", body: { mass: 1 } })).body).toEqual({ error: "forbidden", reason: "pc_only" });
		expect((await srv.call("GET", "/api/v1/plugins/calls", { auth: "mobile" })).body).toEqual({ error: "forbidden", reason: "pc_only" });
		local = false;
		expect(await (await post(secret, "/api/v1/plugins/rockcalc/call/mining.estimate", { mass: 1 })).json()).toEqual({ error: "forbidden", reason: "lan" });
	});

	test("a body over 4 KiB is refused before the plugin sees it", async () => {
		await startCallee();
		const { secret } = await ext();
		// The app stops reading and closes the connection (as for every route over its size).
		const r = await post(secret, "/api/v1/plugins/rockcalc/call/mining.estimate", { mass: 1, pad: "x".repeat(5000) }).then((x) => x.status, () => "closed");
		expect([400, 413, "closed"]).toContain(r);
		const out: { text: string }[] = (await srv.call("GET", "/api/v1/plugins/rockcalc/log")).body.output;
		expect(out.some((l) => l.text.includes("Called by"))).toBe(false);
	});

	test("discovery over HTTP: a token sees only what it may query; the main token sees all", async () => {
		await startCallee();
		const { secret } = await ext();
		const none = await ext({ name: "Nothing", calls: [] });
		const r = await fetch(`${srv.url}/api/v1/plugins/calls`, { headers: { authorization: `Bearer ${secret}` } });
		const body: any = await r.json();
		validateResponse("/api/v1/plugins/calls", "GET", 200, body);
		expect(body.plugins.map((p: { id: string }) => p.id)).toEqual(["rockcalc"]);
		expect(body.plugins[0].commands.map((c: { name: string }) => c.name)).toEqual(["mining.estimate", "who"]);
		expect(await (await fetch(`${srv.url}/api/v1/plugins/calls`, { headers: { authorization: `Bearer ${none.secret}` } })).json()).toEqual({ plugins: [] });
		expect((await srv.call("GET", "/api/v1/plugins/calls")).body.plugins).toHaveLength(1);
	});

	test("enable over HTTP saves calls: the plugins this plugin may query", async () => {
		fs.mkdirSync(path.join(dir, "caller"), { recursive: true });
		fs.writeFileSync(path.join(dir, "caller", "plugin.json"), JSON.stringify({ name: "Caller", version: "1.0.0", run: { exec: "node", args: ["main.mjs"] }, access: "read" }));
		fs.writeFileSync(path.join(dir, "caller", "main.mjs"), "setInterval(() => {}, 1000);");
		const p = (await srv.call("POST", "/api/v1/plugins/scan")).body.plugins[0];
		const on = await srv.call("POST", "/api/v1/plugins/caller/enable", { body: { hash: p.hash, level: "read", views: { read: false, edit: false, create: false }, calls: ["rockcalc"] } });
		expect(on.status).toBe(200);
		validateResponse("/api/v1/plugins/{id}/enable", "POST", 200, on.body);
		expect(on.body.grant.calls).toEqual(["rockcalc"]);
		const bad = await srv.call("POST", "/api/v1/plugins/caller/enable", { body: { hash: p.hash, level: "read", views: { read: false, edit: false, create: false }, calls: "rockcalc" } });
		expect(bad.body).toEqual({ error: "invalid_plugin_grant" });
	});

	test("the called plugin's log shows who called which command, never the arguments", async () => {
		await startCallee();
		const { secret } = await ext();
		await waitFor(async () => (await post(secret, "/api/v1/plugins/rockcalc/call/mining.estimate", { mass: 31337 })).status === 200);
		const out: { stream: string; text: string }[] = (await srv.call("GET", "/api/v1/plugins/rockcalc/log")).body.output;
		const lines = out.filter((l) => l.stream === "app" && l.text.includes("mining.estimate"));
		expect(lines.at(-1)?.text).toBe("Appelé par VoiceAttack : mining.estimate (200) / Called by VoiceAttack: mining.estimate (200)");
		expect(JSON.stringify(out)).not.toContain("31337");
	});
});
