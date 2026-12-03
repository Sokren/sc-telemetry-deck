import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { checkCommand, CommandHub, MAX_REPLY_BYTES, type CallFrom, type PageCommandMessage } from "../../src/web/plugin-commands.js";
import type { PageCommandSpec } from "../../src/web/plugins/manifest.js";

const commands: Record<string, PageCommandSpec> = {
	"lights.set": { args: { on: "boolean", level: "integer?", name: "string?", gain: "number?" } },
	ping: { args: {} },
};

describe("checkCommand: only declared commands with the declared types", () => {
	test("declared command, right types: kept (optional arguments may be left out)", () => {
		expect(checkCommand(commands, { command: "lights.set", args: { on: true, level: 3, gain: 0.5 } })).toEqual({
			ok: true,
			command: "lights.set",
			args: { on: true, level: 3, gain: 0.5 },
		});
		expect(checkCommand(commands, { command: "ping" })).toEqual({ ok: true, command: "ping", args: {} });
	});

	test.each([
		["no commands declared", undefined, { command: "ping" }, "unknown_command"],
		["undeclared command", commands, { command: "self_destruct" }, "unknown_command"],
		["inherited name", commands, { command: "constructor" }, "unknown_command"],
		["not an object", commands, "ping", "bad_request"],
		["command not a string", commands, { command: 1 }, "bad_request"],
		["other key", commands, { command: "ping", extra: 1 }, "bad_request"],
		["args not an object", commands, { command: "ping", args: [] }, "bad_arguments"],
		["missing required argument", commands, { command: "lights.set", args: {} }, "bad_arguments"],
		["undeclared argument", commands, { command: "ping", args: { x: 1 } }, "bad_arguments"],
		["wrong type (string for boolean)", commands, { command: "lights.set", args: { on: "true" } }, "bad_arguments"],
		["integer with decimals", commands, { command: "lights.set", args: { on: true, level: 1.5 } }, "bad_arguments"],
		["number not finite (null)", commands, { command: "lights.set", args: { on: true, gain: null } }, "bad_arguments"],
		["nested object as string", commands, { command: "lights.set", args: { on: true, name: { a: 1 } } }, "bad_arguments"],
	])("%s → %s", (_name, declared, body, error) => {
		expect(checkCommand(declared, body)).toEqual({ ok: false, error });
	});
});

describe("CommandHub: hands the command to the plugin's stream, waits for its reply", () => {
	let sent: { plugin: string; msg: PageCommandMessage }[];
	let listening: boolean;
	let hub: CommandHub;
	beforeEach(() => {
		vi.useFakeTimers();
		sent = [];
		listening = true;
		hub = new CommandHub({
			deliver: (plugin, _event, msg) => {
				if (listening) sent.push({ plugin, msg });
				return listening;
			},
			timeoutMs: 10_000,
			maxPending: 2,
		});
	});
	afterEach(() => vi.useRealTimers());

	test("delivered with a random id; the plugin's result comes back (200)", async () => {
		const p = hub.send("board", "ping", {});
		expect(sent).toHaveLength(1);
		const { id } = sent[0].msg;
		expect(sent[0]).toEqual({ plugin: "board", msg: { id, command: "ping", args: {} } });
		expect(id).toMatch(/^[0-9a-f]{32}$/);
		expect(hub.reply("board", { id, result: { pong: true } })).toBe("ok");
		expect(await p).toEqual({ status: 200, json: { result: { pong: true } } });
	});

	test("the plugin refuses: 422 with its reason", async () => {
		const p = hub.send("board", "ping", {});
		expect(hub.reply("board", { id: sent[0].msg.id, error: "lights broken" })).toBe("ok");
		expect(await p).toEqual({ status: 422, json: { error: "command_failed", reason: "lights broken" } });
	});

	test("a reply only counts once, from the plugin the command went to", async () => {
		const p = hub.send("board", "ping", {});
		const { id } = sent[0].msg;
		expect(hub.reply("radio", { id, result: 1 })).toBe("unknown_id");
		expect(hub.reply("board", { id, result: 2 })).toBe("ok");
		expect(hub.reply("board", { id, result: 3 })).toBe("unknown_id");
		expect(await p).toEqual({ status: 200, json: { result: 2 } });
	});

	test.each([[null], [{ result: 1 }], [{ id: 5 }], [{ id: "a".repeat(32), error: 3 }], [{ id: "a".repeat(32), error: "x".repeat(201) }], [{ id: "a".repeat(32), result: 1, error: "x" }]])(
		"bad reply %j: bad_reply",
		(body) => {
			expect(hub.reply("board", body)).toBe("bad_reply");
		},
	);

	test("plugin not listening to its stream: 503 at once", async () => {
		listening = false;
		expect(await hub.send("board", "ping", {})).toEqual({ status: 503, json: { error: "plugin_not_listening" } });
	});

	test("no reply in time: 504, and the late reply is refused", async () => {
		const p = hub.send("board", "ping", {});
		vi.advanceTimersByTime(10_001);
		expect(await p).toEqual({ status: 504, json: { error: "plugin_timeout" } });
		expect(hub.reply("board", { id: sent[0].msg.id, result: 1 })).toBe("unknown_id");
	});

	test("too many commands waiting for one plugin: 429, nothing delivered; other plugins unaffected", async () => {
		hub.send("board", "ping", {});
		hub.send("board", "ping", {});
		expect(await hub.send("board", "ping", {})).toEqual({ status: 429, json: { error: "too_many_pending" } });
		expect(sent).toHaveLength(2);
		hub.send("radio", "ping", {});
		expect(sent).toHaveLength(3);
	});

	test("plugin stopped: its waiting commands end with 503", async () => {
		const p = hub.send("board", "ping", {});
		hub.drop("board");
		expect(await p).toEqual({ status: 503, json: { error: "plugin_stopped" } });
	});
});

describe("CommandHub: calls from other tools (plugin.call)", () => {
	type Sent = [string, string, PageCommandMessage & { from?: CallFrom }];
	let sent: Sent[];
	let hub: CommandHub;
	beforeEach(() => {
		sent = [];
		hub = new CommandHub({ deliver: (p, ev, m) => (sent.push([p, ev, m]), true) });
	});

	test("a call from another tool goes out as plugin.call with the app-written from", async () => {
		const done = hub.send("wingrock", "mining.estimate", { mass: 3 }, { kind: "external", name: "VoiceAttack" });
		expect(sent[0][1]).toBe("plugin.call");
		expect(sent[0][2]).toMatchObject({ command: "mining.estimate", args: { mass: 3 }, from: { kind: "external", name: "VoiceAttack" } });
		hub.reply("wingrock", { id: sent[0][2].id, result: { value: 12 } });
		expect(await done).toEqual({ status: 200, json: { result: { value: 12 } } });
	});

	test("a page command still goes out as page.command, without from", () => {
		void hub.send("wingrock", "ping", {});
		expect(sent[0][1]).toBe("page.command");
		expect(Object.keys(sent[0][2]).sort()).toEqual(["args", "command", "id"]);
	});

	test("a reply over 64 KiB ends the call with 502 reply_too_big; exactly 64 KiB passes", async () => {
		expect(MAX_REPLY_BYTES).toBe(64 * 1024);
		const ok = hub.send("wingrock", "ping", {}, { kind: "app", name: "SC Telemetry Deck" });
		const big = hub.send("wingrock", "ping", {}, { kind: "app", name: "SC Telemetry Deck" });
		// JSON.stringify of a string adds its two quotes.
		expect(hub.reply("wingrock", { id: sent[0][2].id, result: "x".repeat(MAX_REPLY_BYTES - 2) })).toBe("ok");
		expect(hub.reply("wingrock", { id: sent[1][2].id, result: "x".repeat(MAX_REPLY_BYTES - 1) })).toBe("ok");
		expect((await ok).status).toBe(200);
		expect(await big).toEqual({ status: 502, json: { error: "reply_too_big" } });
	});

	test("the plugin stops while a call waits: 503 plugin_stopped at once", async () => {
		const done = hub.send("wingrock", "mining.estimate", {}, { kind: "plugin", name: "Other" });
		hub.drop("wingrock");
		expect(await done).toEqual({ status: 503, json: { error: "plugin_stopped" } });
	});
});
