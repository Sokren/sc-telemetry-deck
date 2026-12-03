// SPDX-License-Identifier: MPL-2.0
import crypto from "node:crypto";
import type { PageCommandSpec } from "./plugins/manifest.js";

/**
 * Command hub of plugin pages: a page sends `{ command, args }` to the relay (`_sct/cmd`); the app checks it against
 * the commands its `plugin.json` declares, hands it to the plugin on the event stream the plugin opened with its own
 * token (`page.command`), and waits for the plugin's reply (`POST /api/v1/plugins/self/reply`). The plugin's port only
 * serves files: no page ever reaches code of the plugin that the app did not check first.
 */

export type PageCommandMessage = { id: string; command: string; args: Record<string, unknown> };
/** Who calls a plugin's command from outside its page: always written by the app, never taken from the request. */
export type CallFrom = { kind: "external" | "plugin" | "app"; name: string };
export type CommandEvent = "page.command" | "plugin.call";
type Deliver = (plugin: string, event: CommandEvent, msg: PageCommandMessage & { from?: CallFrom }) => boolean;
export type CommandCheck = { ok: true; command: string; args: Record<string, unknown> } | { ok: false; error: "bad_request" | "unknown_command" | "bad_arguments" };
type Answer = { status: number; json: unknown };

const MAX_REASON = 200;
/** Largest reply a plugin may send (its JSON `result`), in bytes: above it the call ends with 502 `reply_too_big`. */
export const MAX_REPLY_BYTES = 64 * 1024;
const ID = /^[0-9a-f]{32}$/;
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const record = (x: unknown): Record<string, unknown> | undefined => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : undefined);

const typeOk: Record<string, (v: unknown) => boolean> = {
	string: (v) => typeof v === "string",
	number: (v) => typeof v === "number" && Number.isFinite(v),
	integer: (v) => typeof v === "number" && Number.isSafeInteger(v),
	boolean: (v) => typeof v === "boolean",
};

/** The command, checked against the declared ones: unknown name, missing, extra or mistyped argument → refused. */
export function checkCommand(commands: Record<string, PageCommandSpec> | undefined, body: unknown): CommandCheck {
	const o = record(body);
	if (!o || typeof o.command !== "string" || Object.keys(o).some((k) => k !== "command" && k !== "args")) return { ok: false, error: "bad_request" };
	const spec = commands && own(commands, o.command) ? commands[o.command] : undefined;
	if (!spec) return { ok: false, error: "unknown_command" };
	const args = o.args === undefined ? {} : record(o.args);
	if (!args) return { ok: false, error: "bad_arguments" };
	if (Object.keys(args).some((k) => !own(spec.args, k))) return { ok: false, error: "bad_arguments" };
	for (const [name, type] of Object.entries(spec.args)) {
		const optional = type.endsWith("?");
		if (!own(args, name)) {
			if (optional) continue;
			return { ok: false, error: "bad_arguments" };
		}
		if (!typeOk[type.replace(/\?$/, "")](args[name])) return { ok: false, error: "bad_arguments" };
	}
	return { ok: true, command: o.command, args: { ...args } };
}

export class CommandHub {
	readonly #pending = new Map<string, { plugin: string; done: (a: Answer) => void; timer: ReturnType<typeof setTimeout> }>();
	readonly #deliver: Deliver;
	readonly #timeoutMs: number;
	readonly #maxPending: number;

	/** `deliver`: writes the command on the plugin's own stream(s); false when none is open. */
	constructor(o: { deliver: Deliver; timeoutMs?: number; maxPending?: number }) {
		this.#deliver = o.deliver;
		this.#timeoutMs = o.timeoutMs ?? 10_000;
		this.#maxPending = o.maxPending ?? 20;
	}

	/**
	 * Hands a checked command to the plugin; the answer for the caller (result, refusal, timeout…). Without `from` it is a
	 * command of the plugin's own page (`page.command`); with it, a call from another tool (`plugin.call`).
	 */
	send(plugin: string, command: string, args: Record<string, unknown>, from?: CallFrom): Promise<Answer> {
		if ([...this.#pending.values()].filter((p) => p.plugin === plugin).length >= this.#maxPending) {
			return Promise.resolve({ status: 429, json: { error: "too_many_pending" } });
		}
		const id = crypto.randomBytes(16).toString("hex");
		return new Promise<Answer>((resolve) => {
			const timer = setTimeout(() => this.#end(id, { status: 504, json: { error: "plugin_timeout" } }), this.#timeoutMs);
			this.#pending.set(id, { plugin, done: resolve, timer });
			const delivered = from ? this.#deliver(plugin, "plugin.call", { id, command, args, from: { ...from } }) : this.#deliver(plugin, "page.command", { id, command, args });
			if (!delivered) this.#end(id, { status: 503, json: { error: "plugin_not_listening" } });
		});
	}

	/** The plugin's reply `{ id, result }` or `{ id, error }`; only once, only from the plugin the command went to. */
	reply(plugin: string, body: unknown): "ok" | "unknown_id" | "bad_reply" {
		const o = record(body);
		if (!o || typeof o.id !== "string" || !ID.test(o.id)) return "bad_reply";
		const failed = own(o, "error");
		if (failed && (own(o, "result") || typeof o.error !== "string" || [...o.error].length > MAX_REASON)) return "bad_reply";
		if (this.#pending.get(o.id)?.plugin !== plugin) return "unknown_id";
		if (failed) this.#end(o.id, { status: 422, json: { error: "command_failed", reason: o.error } });
		else {
			const result = o.result ?? null;
			const tooBig = Buffer.byteLength(JSON.stringify(result)) > MAX_REPLY_BYTES;
			this.#end(o.id, tooBig ? { status: 502, json: { error: "reply_too_big" } } : { status: 200, json: { result } });
		}
		return "ok";
	}

	/** The plugin stopped: its waiting commands end now. */
	drop(plugin: string): void {
		for (const [id, p] of [...this.#pending]) if (p.plugin === plugin) this.#end(id, { status: 503, json: { error: "plugin_stopped" } });
	}

	#end(id: string, answer: Answer): void {
		const p = this.#pending.get(id);
		if (!p) return;
		this.#pending.delete(id);
		clearTimeout(p.timer);
		p.done(answer);
	}
}
