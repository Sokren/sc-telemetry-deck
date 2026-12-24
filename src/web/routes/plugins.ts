// SPDX-License-Identifier: MPL-2.0
import type { IncomingMessage } from "node:http";
import type { Caller } from "../access.js";
import net from "node:net";
import type { AccessStore } from "../access.js";
import type { Route } from "../http.js";
import type { PluginManager } from "../plugins/manager.js";
import type { CommandHub } from "../plugin-commands.js";
import type { PageTickets } from "../plugin-relay.js";
import { callablePlugins, callPlugin } from "../plugin-calls.js";

const pcOnly = { status: 403, json: { error: "forbidden", reason: "pc_only" } } as const;
const notFound = { status: 404, json: { error: "not_found" } } as const;

/**
 * Calls to a plugin from another tool, on the PC only: the main token, an external token or another plugin's token
 * (each call checks the ticked right, whatever the levels, see `callPlugin`). A paired device never calls.
 */
export function pluginCallRoutes(deps: { plugins: Pick<PluginManager, "list" | "callTarget" | "noteCall">; commands: Pick<CommandHub, "send"> }): Route[] {
	return [
		{
			method: "GET",
			path: "/api/v1/plugins/calls",
			self: true,
			handle: async ({ caller }) => (caller.kind === "mobile" ? pcOnly : { status: 200, json: { plugins: callablePlugins(deps.plugins, caller) } }),
		},
		{
			method: "POST",
			path: "/api/v1/plugins/{id}/call/{command}",
			self: true,
			maxBody: 4096,
			handle: async ({ caller, params, body }) => callPlugin(deps, caller, params.id, params.command, body),
		},
	];
}

/**
 * Gestion des plugins : jeton principal seulement (aucun niveau `access`), depuis le PC seulement. Activer demande
 * l'empreinte que le joueur a vue (`hash`) et les droits qu'il accorde (niveau, vues) ; rien ne se lance sans ça.
 */
/**
 * Plugin pages the player accepted to show in app tabs: read by the page on the PC (frame) and on a phone (« PC
 * only » text). No `right`: external tokens and plugins are refused.
 */
export function pluginPageRoutes(deps: {
	plugins: PluginManager;
	tickets: PageTickets;
	commands: Pick<CommandHub, "reply">;
	isLocal: (req: IncomingMessage) => boolean;
	keyOf: (caller: Caller) => string | undefined;
}): Route[] {
	return [
		{
			// The plugin's own process answers a command of its page (`page.command` on its event stream).
			method: "POST",
			path: "/api/v1/plugins/self/reply",
			self: true,
			// A result may be up to 64 KiB (MAX_REPLY_BYTES), plus its id and JSON escaping.
			maxBody: 80 * 1024,
			handle: async ({ caller, body }) => {
				const id = caller.kind === "external" ? caller.token.plugin?.id : undefined;
				if (!id) return { status: 403, json: { error: "forbidden", reason: "level" } };
				const r = deps.commands.reply(id, body);
				if (r === "bad_reply") return { status: 400, json: { error: "bad_reply" } };
				if (r === "unknown_id") return { status: 404, json: { error: "unknown_id" } };
				return { status: 200, json: { ok: true } };
			},
		},
		{
			// The plugin's own process asks the player for more rights (listed in its plugin.json); answered on the PC.
			method: "POST",
			path: "/api/v1/plugins/self/rights-request",
			self: true,
			maxBody: 4096,
			handle: async ({ caller, body }) => {
				const id = caller.kind === "external" ? caller.token.plugin?.id : undefined;
				if (!id) return { status: 403, json: { error: "forbidden", reason: "level" } };
				const r = deps.plugins.requestRights(id, body);
				if (r === "pending") return { status: 202, json: { request: "pending" } };
				if (r === "granted") return { status: 200, json: { request: "granted" } };
				if (r === "bad_request") return { status: 400, json: { error: "bad_request" } };
				if (r === "not_in_manifest" || r === "protected") return { status: 403, json: { error: r } };
				if (r === "refused_recently") return { status: 429, json: { error: r, retryAfter: deps.plugins.retryAfter(id, body) } };
				if (r === "refused_until_update") return { status: 429, json: { error: r } };
				return { status: 409, json: { error: r } };
			},
		},
		{
			// The plugin's own process: its page is ready (port bound). Without this, no tab and no relay.
			method: "POST",
			path: "/api/v1/plugins/self/page",
			self: true,
			handle: async ({ caller, body }) => {
				const id = caller.kind === "external" ? caller.token.plugin?.id : undefined;
				if (!id) return { status: 403, json: { error: "forbidden", reason: "level" } };
				const port = body && typeof body === "object" ? (body as Record<string, unknown>).port : undefined;
				// After bind(): something must already accept connections on that port.
				const pre = deps.plugins.announcePage(id, port, { dryRun: true });
				if (pre === "ok" && !(await listening(port as number))) return { status: 409, json: { error: "not_listening" } };
				const check = pre === "ok" ? deps.plugins.announcePage(id, port) : pre;
				if (check === "wrong_port" || check === "no_page") return { status: 400, json: { error: check } };
				if (check !== "ok") return { status: 409, json: { error: check } };
				return { status: 200, json: { ok: true } };
			},
		},
		{
			// Ticket for the relayed page (PC, and tablet or phone when the relay is accepted); bound to the asking token.
			method: "POST",
			path: "/api/v1/plugins/{id}/page-ticket",
			handle: async ({ params, caller, req }) => {
				const key = deps.keyOf(caller);
				if (!key) return { status: 403, json: { error: "forbidden", reason: "level" } };
				return deps.plugins.relayTarget(params.id, { lan: !deps.isLocal(req) }) === undefined ? notFound : { status: 200, json: deps.tickets.issue(params.id, key) };
			},
		},
		{
			method: "GET",
			path: "/api/v1/plugins/pages",
			handle: async () => {
				// Checked here (a connection to its port), not by the browser: a page's own headers cannot hide it.
				const pages = await Promise.all(deps.plugins.pages().map(async (p) => ({ ...p, answering: p.state === "running" && (await listening(p.port)) })));
				return { status: 200, json: { pages } };
			},
		},
	];
}

/** Something accepts connections on 127.0.0.1:`port` (within 500 ms). */
function listening(port: number): Promise<boolean> {
	return new Promise((resolve) => {
		const socket = net.connect({ host: "127.0.0.1", port });
		const done = (ok: boolean) => {
			socket.destroy();
			resolve(ok);
		};
		socket.setTimeout(500, () => done(false));
		socket.once("connect", () => done(true));
		socket.once("error", () => done(false));
	});
}

export function pluginRoutes(deps: {
	plugins: PluginManager;
	access: AccessStore;
	isLocal: (req: IncomingMessage) => boolean;
	openFolder: (dir: string) => void;
}): Route[] {
	const { plugins } = deps;
	const list = () => ({ status: 200, json: { dir: plugins.dir, plugins: plugins.list() } });
	const body = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
	/** Réponse d'une commande sur un plugin : son état, ou l'erreur. */
	const reply = (r: unknown) => {
		if (r === "unknown") return notFound;
		if (typeof r === "string") return { status: 409, json: { error: r } };
		return { status: 200, json: r };
	};
	const command = (name: "start" | "stop" | "restart" | "disable"): Route => ({
		method: "POST",
		path: `/api/v1/plugins/{id}/${name}`,
		handle: async ({ req, params }) => (deps.isLocal(req) ? reply(await plugins[name](params.id)) : pcOnly),
	});
	return [
		{
			method: "GET",
			path: "/api/v1/plugins",
			handle: async ({ req }) => (deps.isLocal(req) ? list() : pcOnly),
		},
		{
			method: "POST",
			path: "/api/v1/plugins/scan",
			handle: async ({ req }) => {
				if (!deps.isLocal(req)) return pcOnly;
				plugins.scan();
				return list();
			},
		},
		{
			method: "POST",
			path: "/api/v1/plugins/open-folder",
			handle: async ({ req }) => {
				if (!deps.isLocal(req)) return pcOnly;
				deps.openFolder(plugins.dir);
				return { status: 204 };
			},
		},
		{
			method: "POST",
			path: "/api/v1/plugins/{id}/enable",
			handle: async ({ req, params, body: raw }) => {
				if (!deps.isLocal(req)) return pcOnly;
				const b = body(raw);
				// `rights` absent : ceux déjà accordés restent (le lanceur décide) ; présent (même null) : transmis tel quel.
				const r = plugins.enable(params.id, {
					hash: b.hash,
					// `calls` absent: the plugins it may already query stay; present: checked by the manager.
					grant: { level: b.level, views: b.views, ...(b.rights !== undefined ? { rights: b.rights } : {}), ...(b.calls !== undefined ? { calls: b.calls } : {}) },
					...(b.page !== undefined ? { page: b.page } : {}),
					...(b.pageLan !== undefined ? { pageLan: b.pageLan } : {}),
					...(b.pageTab !== undefined ? { pageTab: b.pageTab } : {}),
					...(b.overlay !== undefined ? { overlay: b.overlay } : {}),
				});
				if (r === "invalid") return { status: 400, json: { error: "invalid_plugin_grant" } };
				return reply(r);
			},
		},
		{
			// The player's answer to a plugin's request for more rights (PC only).
			method: "POST",
			path: "/api/v1/plugins/{id}/rights-answer",
			handle: async ({ req, params, body: raw }) => {
				if (!deps.isLocal(req)) return pcOnly;
				const b = body(raw);
				const r = plugins.answerRights(params.id, { grant: b.grant, ...(b.never !== undefined ? { never: b.never } : {}) });
				if (r === "invalid") return { status: 400, json: { error: "invalid_answer" } };
				return reply(r);
			},
		},
		{
			// « Ignore this version »: no more alert for the release shown now (PC only).
			method: "POST",
			path: "/api/v1/plugins/{id}/skip-update",
			handle: async ({ req, params, body: raw }) => {
				if (!deps.isLocal(req)) return pcOnly;
				const r = plugins.skipUpdate(params.id, body(raw).version);
				if (r === "invalid") return { status: 400, json: { error: "invalid_version" } };
				return reply(r);
			},
		},
		command("start"),
		command("stop"),
		command("restart"),
		command("disable"),
		{
			method: "GET",
			path: "/api/v1/plugins/{id}/log",
			handle: async ({ req, params }) => {
				if (!deps.isLocal(req)) return pcOnly;
				if (!plugins.get(params.id)) return notFound;
				return { status: 200, json: { calls: deps.access.log(`plugin:${params.id}`), output: plugins.output(params.id) } };
			},
		},
	];
}
