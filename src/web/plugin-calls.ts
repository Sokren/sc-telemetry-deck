// SPDX-License-Identifier: MPL-2.0
import type { AccessLevel, Caller } from "./access.js";
import { sourceOf } from "./http.js";
import { checkCommand, type CallFrom, type CommandHub } from "./plugin-commands.js";
import { externalCommands, type CommandArgType, type PageCommandSpec } from "./plugins/manifest.js";

/**
 * Calls to a plugin from another tool (an external token, another plugin, the app): one door, chosen by the app —
 * `POST /api/v1/plugins/{id}/call/{command}`. Only the commands its `plugin.json` marks `external`, only for a token
 * the player ticked this plugin for (the tick is the consent, whatever the levels; without it the plugin answers like an
 * unknown one, so a token cannot learn which plugins are installed). The plugin gets the call on its own
 * event stream (`plugin.call`) with who calls (`from`, written here), and its answer is always wrapped by the app.
 */

/** A plugin that can be called: accepted, enabled, with at least one `external` command. */
export type CallTarget = { name: string; running: boolean; level: AccessLevel; commands: Record<string, PageCommandSpec> };
/** Who called, for the called plugin's log: shown name, and journal source (never a token's name in the journal). */
export type CallBy = { name: string; source: string };
/** `denied`: a refusal the app writes in its history but does not tell the caller (it gets the 404 of an unknown plugin). */
type Answer = { status: number; json: unknown; denied?: "right" };

export const APP_NAME = "SC Telemetry Deck";
const notFound: Answer = { status: 404, json: { error: "unknown_command" } };
const forbidden = (reason: "pc_only"): Answer => ({ status: 403, json: { error: "forbidden", reason } });

/** Who calls, as the plugin sees it: always written by the app, never taken from the request. */
function fromOf(caller: Caller): CallFrom | undefined {
	if (caller.kind === "main") return { kind: "app", name: APP_NAME };
	if (caller.kind !== "external") return undefined;
	return { kind: caller.token.plugin ? "plugin" : "external", name: caller.token.name };
}

/** Checks a call in a fixed order (the first refusal answers), then hands it to the plugin. */
export async function callPlugin(
	deps: { plugins: { callTarget(id: string): CallTarget | undefined; noteCall(id: string, by: CallBy, command: string, status: number): void }; commands: Pick<CommandHub, "send"> },
	caller: Caller,
	id: string,
	command: string,
	body: unknown,
): Promise<Answer> {
	const from = fromOf(caller);
	if (!from) return forbidden("pc_only");
	const target = deps.plugins.callTarget(id);
	const commands = target ? externalCommands(target.commands) : {};
	const known = !!target && Object.hasOwn(commands, command);
	const token = caller.kind === "external" ? caller.token : undefined;
	// Not ticked for this token: the very same answer as an unknown plugin; only the PC's history knows why.
	if (token && token.plugin?.id !== id && !token.calls?.includes(id)) {
		if (known) deps.plugins.noteCall(id, { name: from.name, source: sourceOf(caller) }, command, notFound.status);
		return { ...notFound, denied: "right" };
	}
	// Unknown plugin, unknown command and page-only command: the very same answer (nothing is revealed).
	if (!target || !known) return notFound;
	const answer = await decide(deps.commands, caller, from, id, target, commands, command, body);
	deps.plugins.noteCall(id, { name: from.name, source: sourceOf(caller) }, command, answer.status);
	return answer;
}

async function decide(hub: Pick<CommandHub, "send">, caller: Caller, from: CallFrom, id: string, target: CallTarget, commands: Record<string, PageCommandSpec>, command: string, body: unknown): Promise<Answer> {
	const token = caller.kind === "external" ? caller.token : undefined;
	if (token?.plugin?.id === id) return { status: 400, json: { error: "self_call" } };
	if (!target.running) return { status: 503, json: { error: "plugin_not_running" } };
	const c = checkCommand(commands, { command, args: body });
	if (!c.ok) return { status: 400, json: { error: "bad_arguments" } };
	return hub.send(id, c.command, c.args, from);
}

export type CallablePlugin = { id: string; name: string; running: boolean; level: AccessLevel; commands: { name: string; args: Record<string, CommandArgType>; description?: string }[] };

/** Plugins this caller may query (right ticked, not itself), with their `external` commands only. */
export function callablePlugins(plugins: { list(): { id: string }[]; callTarget(id: string): CallTarget | undefined }, caller: Caller): CallablePlugin[] {
	if (caller.kind !== "main" && caller.kind !== "external") return [];
	const token = caller.kind === "external" ? caller.token : undefined;
	return plugins.list().flatMap(({ id }) => {
		const t = plugins.callTarget(id);
		if (!t) return [];
		if (token && (token.plugin?.id === id || !token.calls?.includes(id))) return [];
		const commands = Object.entries(externalCommands(t.commands)).map(([name, spec]) => ({ name, args: { ...spec.args }, ...(spec.description ? { description: spec.description } : {}) }));
		return [{ id, name: t.name, running: t.running, level: t.level, commands }];
	});
}
