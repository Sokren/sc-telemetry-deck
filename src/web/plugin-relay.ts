// SPDX-License-Identifier: MPL-2.0
import crypto from "node:crypto";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { isLoopback } from "./lan.js";

/**
 * Relay of a plugin's own page to tablets and phones: the device only talks to the app, the app fetches the page on
 * `http://127.0.0.1:<port>/` (the plugin stays closed to the network) and passes it on. Address
 * `/plugin-pages/<plugin>/<ticket>/<path>`: the ticket (short-lived, per plugin) is the only credential; the device's
 * token never reaches the plugin. Only safe headers go through, both ways, and the app imposes its own page rules
 * (isolated frame: no access to the app's storage, so not to its token).
 *
 * Only `GET` reaches the plugin (files). The page's commands go to `POST …/_sct/cmd`, answered by the app itself: it
 * checks them against `plugin.json` and hands them to the plugin's own event stream (see `plugin-commands.ts`).
 * `/_sct/…` belongs to the app: never forwarded.
 */

/** Absolute life of a ticket (never extended: a copied address stops working); the app page asks a new one before. */
const TICKET_TTL_MS = 60 * 60_000;
/** Tickets per token (a page that renews or reopens often drops its own oldest, never another device's). */
const MAX_PER_TOKEN = 20;
/** A page command's body (`{ command, args }`). */
const MAX_COMMAND_BODY = 4096;
const COMMAND_PATH = "/_sct/cmd";
const APP_PATHS = "/_sct/";
const POST_HINT =
	"Plugin pages send commands with sct.send (POST _sct/cmd), declared in plugin.json « commands »; the plugin's own port only serves files. — FR : les pages de plugins envoient leurs commandes avec sct.send (POST _sct/cmd), déclarées dans « commands » de plugin.json ; le port du plugin ne sert que des fichiers.";
const MAX_RESPONSE = 5 * 1024 * 1024;
const PATH = /^\/plugin-pages\/([A-Za-z0-9_-]{1,64})\/([0-9a-f]{32})(\/.*)?$/;
const PREFIX = "/plugin-pages/";
/** Request headers passed to the plugin (never authorization, cookie, host…). */
const REQUEST_HEADERS = ["accept", "accept-language"];
/** Response headers passed back (never set-cookie, the plugin's own page rules, its cache rules…). */
const RESPONSE_HEADERS = ["content-type", "content-length", "etag", "last-modified"];
/**
 * Rules imposed by the app on every relayed answer. Framed only by the app's page, named by the address the device
 * used (`Host`, already checked by the app): with `sandbox` the page has no origin, so `'self'` would match nothing.
 * No CORS permission at all (not even `null`, which every sandboxed frame sends): another site cannot read an answer.
 * Never stored by a cache, whatever the request.
 */
const imposed = (host: string | undefined, secure = false) => ({
	"content-security-policy": `sandbox allow-scripts allow-forms; frame-ancestors ${host ? `${secure ? "https" : "http"}://${host}` : "'none'"}`,
	"x-content-type-options": "nosniff",
	"referrer-policy": "no-referrer",
	"cache-control": "no-store",
	vary: "*",
});

/** Fingerprint of a token (never the token itself): a ticket remembers which token asked for it. */
export const tokenKey = (token: string): string => crypto.createHash("sha256").update(token).digest("hex").slice(0, 32);

/**
 * Page tickets, in memory only (a restart of the app ends them). Each one is bound to a plugin and to the token that
 * asked for it (`key`, see `tokenKey`): when that token is replaced (« New token ») or revoked, `alive(key)` turns
 * false and its tickets end at once, for good.
 */
export class PageTickets {
	#tickets = new Map<string, { plugin: string; key: string; until: number }>();
	readonly #now: () => number;
	readonly #alive: (key: string) => boolean;
	constructor(o: { now?: () => number; alive: (key: string) => boolean }) {
		this.#now = o.now ?? Date.now;
		this.#alive = o.alive;
	}

	issue(plugin: string, key: string): { ticket: string; expiresAt: string } {
		const t = this.#now();
		for (const [k, v] of this.#tickets) if (v.until <= t || !this.#alive(v.key)) this.#tickets.delete(k);
		const mine = [...this.#tickets].filter(([, v]) => v.key === key);
		// Oldest first (insertion order): this token's own, never another's.
		for (const [k] of mine.slice(0, Math.max(0, mine.length - MAX_PER_TOKEN + 1))) this.#tickets.delete(k);
		const ticket = crypto.randomBytes(16).toString("hex");
		const until = t + TICKET_TTL_MS;
		this.#tickets.set(ticket, { plugin, key, until });
		return { ticket, expiresAt: new Date(until).toISOString() };
	}

	/** Valid for this plugin, before its absolute end, and while the token that asked for it is still the same. */
	valid(plugin: string, ticket: string): boolean {
		const v = this.#tickets.get(ticket);
		if (!v || v.plugin !== plugin || v.until <= this.#now()) return false;
		if (!this.#alive(v.key)) {
			this.#tickets.delete(ticket);
			return false;
		}
		return true;
	}
}

const sendError = (res: ServerResponse, status: number, error: string, extra: Record<string, string> = {}, more: Record<string, string> = {}) => {
	res.writeHead(status, { "content-type": "application/json; charset=utf-8", ...imposed(undefined), ...extra });
	res.end(JSON.stringify({ error, ...more }));
};

/**
 * The isolated frame has no origin: its requests say `Origin: null`. Only then may it read the answer of `_sct/cmd`
 * (a site's page sends its own origin and reads nothing); the ticket in the path is what proves the page.
 */
const frameCors = (req: IncomingMessage): Record<string, string> => (req.headers.origin === "null" ? { "access-control-allow-origin": "null" } : {});

/**
 * Handler of the relay addresses: `true` when the request was one (answered here), `false` otherwise.
 * `target(id)`: port of a running plugin whose relay the player accepted, otherwise undefined.
 */
export function createPluginRelay(o: {
	/** `lan`: the request comes from another device (the relay to tablets must be accepted). */
	target: (id: string, o: { lan: boolean }) => number | undefined;
	tickets: Pick<PageTickets, "valid">;
	/** A page command (`_sct/cmd`, JSON already read): the app's check and the plugin's answer. */
	command?: (id: string, body: unknown) => Promise<{ status: number; json: unknown }>;
	/** The request comes from this PC (default: loopback address). */
	isLocal?: (req: IncomingMessage) => boolean;
	timeoutMs?: number;
	onRelay?: (id: string, status: number) => void;
}): (req: IncomingMessage, res: ServerResponse) => boolean {
	const timeoutMs = o.timeoutMs ?? 10_000;
	const isLocal = o.isLocal ?? ((req: IncomingMessage) => isLoopback(req.socket.remoteAddress));
	return (req, res) => {
		const url = new URL(req.url ?? "/", "http://localhost");
		if (!url.pathname.startsWith(PREFIX)) return false;
		const method = (req.method ?? "GET").toUpperCase();
		const m = PATH.exec(url.pathname);
		const ticketOk = !!m && o.tickets.valid(m[1], m[2]);
		const port = m && ticketOk ? o.target(m[1], { lan: !isLocal(req) }) : undefined;
		if (m?.[3] === COMMAND_PATH) {
			pageCommand(req, res, method, m[1], !ticketOk ? "ticket_invalid" : port === undefined ? "page_unavailable" : "ok");
			return true;
		}
		// Only GET reaches the plugin; no preflight is granted here (only on _sct/cmd).
		if (method === "POST") {
			sendError(res, 405, "method_not_allowed", {}, { hint: POST_HINT });
			return true;
		}
		if (method !== "GET") {
			sendError(res, 405, "method_not_allowed");
			return true;
		}
		if (!m || port === undefined || m[3]?.startsWith(APP_PATHS)) {
			sendError(res, 404, "not_found");
			return true;
		}
		// The isolated frame has no cookies: a cookie means another context (a site, a tool); never passed on.
		if (req.headers.cookie !== undefined) {
			sendError(res, 400, "cookie_refused");
			return true;
		}
		// The page's folder: its relative links stay under the relay address.
		if (m[3] === undefined) {
			res.writeHead(301, { location: `${PREFIX}${m[1]}/${m[2]}/`, "cache-control": "no-store", vary: "*" });
			res.end();
			return true;
		}
		url.searchParams.delete("t");
		const search = url.searchParams.toString();
		const headers: Record<string, string> = {};
		for (const h of REQUEST_HEADERS) {
			const v = req.headers[h];
			if (typeof v === "string") headers[h] = v;
		}
		let done = false;
		req.resume();
		const finish = (status: number, error?: string) => {
			if (done) return;
			done = true;
			o.onRelay?.(m[1], status);
			if (error && !res.headersSent) sendError(res, status, error);
			else if (error) res.destroy();
		};
		const out = http.request({ host: "127.0.0.1", port, method, path: `${m[3]}${search ? `?${search}` : ""}`, headers, timeout: timeoutMs }, (pr) => {
			const status = pr.statusCode ?? 502;
			// A redirect could lead anywhere: never followed, never passed on.
			if (status >= 300 && status < 400) {
				pr.resume();
				return finish(502, "redirect_refused");
			}
			// The app's page is framed over HTTPS on the local network: frame-ancestors must name the same scheme.
			const back: Record<string, string> = { ...imposed(req.headers.host, (req.socket as { encrypted?: boolean }).encrypted === true) };
			for (const h of RESPONSE_HEADERS) {
				const v = pr.headers[h];
				if (typeof v === "string") back[h] = v;
			}
			res.writeHead(status, back);
			let size = 0;
			pr.on("data", (c: Buffer) => {
				size += c.length;
				if (size > MAX_RESPONSE) {
					pr.destroy();
					return finish(502, "too_large");
				}
				res.write(c);
			});
			pr.on("end", () => {
				res.end();
				finish(status);
			});
			pr.on("error", () => finish(502, "plugin_error"));
		});
		out.on("timeout", () => {
			out.destroy();
			finish(504, "plugin_timeout");
		});
		out.on("error", () => finish(502, "plugin_unreachable"));
		out.end();
		return true;
	};

	/**
	 * `POST _sct/cmd`: what only a page's `fetch` sends (JSON, `cors` mode), read here, checked by the app. The preflight
	 * is granted whatever the ticket (it gives access to nothing): the POST then says why it is refused, readably for the
	 * page (403 `ticket_invalid` after a restart of the app, 503 `page_unavailable`), instead of « Failed to fetch ».
	 */
	function pageCommand(req: IncomingMessage, res: ServerResponse, method: string, id: string, check: "ok" | "ticket_invalid" | "page_unavailable"): void {
		const cors = frameCors(req);
		if (method === "OPTIONS") {
			res.writeHead(204, {
				...imposed(undefined),
				...cors,
				"access-control-allow-methods": "POST",
				"access-control-allow-headers": "content-type",
				"access-control-max-age": "600",
			});
			res.end();
			return;
		}
		if (method !== "POST") return sendError(res, 405, "method_not_allowed", {}, { hint: POST_HINT });
		req.resume();
		if (check === "ticket_invalid") return sendError(res, 403, "ticket_invalid", cors);
		if (check === "page_unavailable") return sendError(res, 503, "page_unavailable", cors);
		if (req.headers.cookie !== undefined) return sendError(res, 400, "cookie_refused", cors);
		// A form post or a navigation is not a page's fetch (headers only checked when the browser sends them).
		const mode = req.headers["sec-fetch-mode"];
		const dest = req.headers["sec-fetch-dest"];
		if ((mode !== undefined && mode !== "cors") || (dest !== undefined && dest !== "empty")) return sendError(res, 403, "not_a_fetch", cors);
		if (!/^application\/json\s*(;|$)/i.test(req.headers["content-type"] ?? "")) return sendError(res, 415, "json_required", cors);
		if (Number(req.headers["content-length"] ?? 0) > MAX_COMMAND_BODY) return sendError(res, 413, "too_large", cors);
		const chunks: Buffer[] = [];
		let size = 0;
		let over = false;
		req.removeAllListeners("data");
		req.on("data", (c: Buffer) => {
			size += c.length;
			if (size > MAX_COMMAND_BODY) over = true;
			else chunks.push(c);
		});
		req.on("end", async () => {
			if (over) return sendError(res, 413, "too_large", cors);
			let body: unknown;
			try {
				body = JSON.parse(Buffer.concat(chunks).toString("utf-8"));
			} catch {
				return sendError(res, 400, "bad_request", cors);
			}
			const answer = o.command ? await o.command(id, body) : { status: 404, json: { error: "not_found" } };
			o.onRelay?.(id, answer.status);
			res.writeHead(answer.status, { "content-type": "application/json; charset=utf-8", ...imposed(undefined), ...cors });
			res.end(JSON.stringify(answer.json));
		});
	}
}
