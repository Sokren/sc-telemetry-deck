import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { checkCommand, CommandHub, type PageCommandMessage } from "../../src/web/plugin-commands.js";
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
			deliver: (plugin, msg) => {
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
