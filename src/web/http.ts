// SPDX-License-Identifier: MPL-2.0
import crypto from "node:crypto";
import net from "node:net";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Lang } from "../catalog/labels.js";
import { isLoopback } from "./lan.js";
import { isStopped, PLUGIN_PREFIX, TOKEN_PREFIX, viewRightAllows, type AccessStore, type AccessToken, type Caller, type DangerPolicy } from "./access.js";
import type { JournalLike, LogSource } from "./journal.js";
import { capabilitiesOf, isCategoryRight } from "./rights.js";

export type Method = "GET" | "POST" | "PUT" | "DELETE";

export type Ctx = {
	params: Record<string, string>;
	query: URLSearchParams;
	body: unknown;
	lang: Lang;
	req: IncomingMessage;
	res: ServerResponse;
	/** Appelant : jeton principal, jeton externe, ou anonyme (routes publiques). */
	caller: Caller;
	/** Marque la requête comme action dangereuse envoyée (journal du jeton, historique sur disque avec son nom). */
	mark: (tag: "sensitive", action?: string) => void;
};

/** Réponse d'une route ; `stream` : la route écrit elle-même la réponse (Server-Sent Events). */
/** `denied`: refusal reason written in the history (`access_denied`) while the caller gets another answer (a 404). */
export type Reply = { status: number; json?: unknown; text?: string; data?: Buffer; contentType?: string; denied?: string } | { stream: true };

export type Route = {
	method: Method;
	/** Chemin au format OpenAPI, ex. `/api/v1/actions/{name}/trigger`. */
	path: string;
	/** Accessible sans jeton (documentation, page). */
	public?: boolean;
	/**
	 * Droit (`can`) qu'un jeton externe doit avoir pour cette route (`read.ship`…), ou `dynamic` : la route vérifie
	 * elle-même le droit de ce qu'elle envoie (catégorie de l'action, dangereuse, morse). Absent = jetons admin et
	 * mobile seulement (liste blanche).
	 */
	right?: string;
	/** Route d'administration (réseau local, jetons, plugins, réglage des mises à jour) : jeton admin seulement. */
	admin?: true;
	/** Route des vues : ouverte aux seuls jetons de plugin qui ont ce droit (jamais aux jetons externes). */
	views?: "read" | "create" | "edit";
	/**
	 * Route de l'appelant lui-même (`GET /api/v1/access/me`) : ouverte à tout appelant authentifié, quel que soit son
	 * niveau. Un jeton externe stoppé ou appelé hors du PC sans la case « réseau local » reste refusé.
	 */
	self?: true;
	/** Read by the page of an overlay: also open, on the PC, to the read-only overlay key. */
	overlay?: true;
	/** Taille maximale du corps en octets (64 Ko par défaut). */
	maxBody?: number;
	handle(ctx: Ctx): Promise<Reply>;
};

const MAX_BODY = 64 * 1024;

type Compiled = Route & { regex: RegExp; names: string[] };

function compile(route: Route): Compiled {
	const names: string[] = [];
	const pattern = route.path.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\\?\{([^}]+)\\?\}|\{([^}]+)\}/g, (_m, a, b) => {
		names.push(a ?? b);
		return "([^/]+)";
	});
	return { ...route, regex: new RegExp(`^${pattern}$`), names };
}

/** Jeton de la requête : en-tête `Authorization: Bearer …`, sinon paramètre `t`. */
function tokenOf(req: IncomingMessage, query: URLSearchParams): string | undefined {
	const header = req.headers.authorization;
	if (header?.startsWith("Bearer ")) return header.slice(7).trim();
	return query.get("t") ?? undefined;
}

function sameToken(given: string | undefined, expected: string): boolean {
	if (!given) return false;
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Language of the texts in a response: English, like the game's own API, unless the caller asks for French with
 * `?lang=fr` (the web app does, for a page in French). `Accept-Language` is not read: the same request gives the same
 * answer from a script and from a browser.
 */
export function langOf(query: URLSearchParams): Lang {
	return query.get("lang") === "fr" ? "fr" : "en";
}

function readBody(req: IncomingMessage, limit: number): Promise<string> {
	return new Promise((resolve, reject) => {
		let size = 0;
		const chunks: Buffer[] = [];
		req.on("data", (c: Buffer) => {
			size += c.length;
			if (size > limit) {
				reject(new Error("too_large"));
				req.destroy();
			} else chunks.push(c);
		});
		req.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
		req.on("error", reject);
	});
}

export function send(res: ServerResponse, reply: Exclude<Reply, { stream: true }>): void {
	const headers: Record<string, string> = { "cache-control": "no-store" };
	let payload: string | Buffer = "";
	if (reply.json !== undefined) {
		headers["content-type"] = "application/json; charset=utf-8";
		payload = JSON.stringify(reply.json);
	} else if (reply.data) {
		headers["content-type"] = reply.contentType ?? "application/octet-stream";
		payload = reply.data;
	} else if (reply.text !== undefined) {
		headers["content-type"] = reply.contentType ?? "text/plain; charset=utf-8";
		payload = reply.text;
	}
	res.writeHead(reply.status, headers);
	res.end(payload);
}

/**
 * Jetons acceptés : l'admin (en-tête ou `?t=`, depuis le PC seulement), celui d'un appareil appairé (en-tête ou `?t=`,
 * partout, sans les routes d'administration) et les jetons externes (en-tête seulement).
 */
export type Auth = {
	main: () => string;
	/** Paired device of this token (tablet, phone), if any; `seen` is called for each of its requests. */
	device?: (token: string) => { id: string } | undefined;
	seen?: (id: string) => void;
	/** Rule for dangerous actions from a device (default: confirmation on the device). */
	dangerous?: () => DangerPolicy;
	store?: AccessStore;
	/** Read-only key of the overlay pages (`?t=` in their address), once made: reads of the `overlay` routes only, on the PC. */
	overlayKey?: () => string | undefined;
	isLocal?: (req: IncomingMessage) => boolean;
	/** Journaux sur disque (refus, actions dangereuses, erreurs internes) ; absent → rien n'est écrit. */
	journal?: JournalLike;
};

/**
 * Codes de refus du contrat, gelés : on peut en ajouter, jamais en renommer ni en retirer (outils et plugins s'appuient
 * dessus ; test `refusal-codes`). `reason` d'un 403 `forbidden` ; `dangerous_action` est renvoyée par les routes d'action.
 */
export const FORBIDDEN_REASONS = ["level", "lan", "stopped", "view", "pc_only", "dangerous_action"] as const;
/** `error` d'un refus : 401 `unauthorized`, 403 `forbidden` / `bad_host` / `lan_disabled`. */
export const REFUSAL_ERRORS = ["unauthorized", "forbidden", "bad_host", "lan_disabled"] as const;
export type ForbiddenReason = (typeof FORBIDDEN_REASONS)[number];

/** Le jeton peut-il envoyer au moins une action (une catégorie ouverte, ou `actions.unknown`) ? */
function mayAct(token: AccessToken): boolean {
	const categories = Object.keys(token.rights ?? {})
		.filter(isCategoryRight)
		.map((k) => k.slice("actions.".length));
	const can = capabilitiesOf({ kind: "external", token }, categories);
	return Object.entries(can).some(([k, v]) => v === true && (isCategoryRight(k) || k === "actions.unknown"));
}

/** Source d'une ligne de journal : un jeton est désigné par son identifiant, jamais par son nom ni sa valeur. */
export function sourceOf(caller: Caller): LogSource {
	if (caller.kind === "main") return "api:admin";
	if (caller.kind === "mobile") return "api:mobile";
	if (caller.kind === "external") return caller.token.plugin ? `plugin:${caller.token.plugin.id}` : `api:ext:${caller.token.id}`;
	return "app";
}

/** Refus (403), avec la raison. `pc_only` : jeton admin hors du PC, ou jeton mobile sur une route d'administration. */
const forbidden = (reason: Exclude<ForbiddenReason, "dangerous_action">) => ({ status: 403, json: { error: "forbidden", reason } });

/**
 * En-tête `Host` accepté : `localhost` ou une adresse IP littérale (IPv4, `[IPv6]`), avec ou sans port. Un nom de
 * domaine est refusé : une page web qui fait pointer son domaine vers 127.0.0.1 (rebinding DNS) n'atteint pas l'appli.
 */
export function hostAllowed(host: string | undefined): boolean {
	if (!host) return false;
	let name: string;
	let port: string | undefined;
	if (host.startsWith("[")) {
		const end = host.indexOf("]");
		if (end < 0) return false;
		name = host.slice(1, end);
		const rest = host.slice(end + 1);
		if (rest && !rest.startsWith(":")) return false;
		port = rest ? rest.slice(1) : undefined;
		if (name.includes("%") || !net.isIPv6(name)) return false;
	} else {
		const i = host.lastIndexOf(":");
		name = i < 0 ? host : host.slice(0, i);
		port = i < 0 ? undefined : host.slice(i + 1);
		if (name.toLowerCase() !== "localhost" && !net.isIPv4(name)) return false;
	}
	return port === undefined || (/^\d{1,5}$/.test(port) && Number(port) >= 1 && Number(port) <= 65535);
}

/** Gestionnaire HTTP : routage, jeton, corps JSON, langue. */
export function createHandler(
	routes: Route[],
	auth: Auth,
	fallback?: (req: IncomingMessage, res: ServerResponse) => boolean,
): (req: IncomingMessage, res: ServerResponse) => void {
	const compiled = routes.map(compile);
	// « Sur le PC » : adresse de la connexion en boucle locale ; jamais ouvert par défaut si l'appelant ne la fournit pas.
	const isLocal = auth.isLocal ?? ((req: IncomingMessage) => isLoopback(req.socket.remoteAddress));
	return (req, res) => {
		// Pour le diagnostic d'une erreur interne : la route (format OpenAPI), jamais le texte de l'exception.
		let routePath = "?";
		let caller: Caller = { kind: "anonymous" };
		// Historique : chaque refus (regroupé en rafale par le journal) ; l'IP n'est gardée que pour un refus réseau.
		const deny = (reason: string, route?: string) =>
			auth.journal?.audit("access_denied", sourceOf(caller), {
				reason,
				data: { ...(route ? { route } : {}), ...(reason === "lan" && req.socket.remoteAddress ? { ip: req.socket.remoteAddress } : {}) },
			});
		void (async () => {
			if (!hostAllowed(req.headers.host)) {
				deny("bad_host");
				send(res, { status: 403, json: { error: "bad_host" } });
				return;
			}
			const url = new URL(req.url ?? "/", "http://localhost");
			const method = (req.method ?? "GET").toUpperCase();
			let match: { route: Compiled; params: Record<string, string> } | undefined;
			for (const route of compiled) {
				if (route.method !== method) continue;
				const m = route.regex.exec(url.pathname);
				if (m) {
					let params: Record<string, string>;
					try {
						params = Object.fromEntries(route.names.map((n, i) => [n, decodeURIComponent(m[i + 1])]));
					} catch {
						// Invalid %-encoding in the path: a client error, not an internal error of the app.
						send(res, { status: 400, json: { error: "bad_request" } });
						return;
					}
					match = { route, params };
					routePath = route.path;
					break;
				}
			}
			if (!match) {
				if (!fallback?.(req, res)) send(res, { status: 404, json: { error: "not_found" } });
				return;
			}
			const route = match.route.path;
			if (!match.route.public) {
				const given = tokenOf(req, url.searchParams);
				const header = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : undefined;
				const external = header?.startsWith(TOKEN_PREFIX) || header?.startsWith(PLUGIN_PREFIX) ? auth.store?.find(header) : undefined;
				const device = !external && given ? auth.device?.(given) : undefined;
				const overlayKey = auth.overlayKey?.();
				if (sameToken(given, auth.main())) caller = { kind: "main" };
				else if (device) {
					caller = { kind: "mobile", device: device.id, dangerous: auth.dangerous?.() ?? "confirm" };
					auth.seen?.(device.id);
				} else if (external) caller = { kind: "external", token: external };
				else if (overlayKey && sameToken(given, overlayKey)) {
					const reason = !isLocal(req) ? "lan" : !match.route.overlay ? "level" : undefined;
					if (reason) {
						deny(reason, route);
						send(res, forbidden(reason));
						return;
					}
					// Reads like a paired page (no device behind it).
					caller = { kind: "mobile" };
				}
				else {
					deny("unauthorized", route);
					send(res, { status: 401, json: { error: "unauthorized" } });
					return;
				}
				// Jeton admin : jamais hors du PC (un lien qui fuit ne donne pas l'administration).
				if (caller.kind === "main" && !isLocal(req)) {
					deny("pc_only", route);
					send(res, forbidden("pc_only"));
					return;
				}
				if (caller.kind === "mobile" && match.route.admin) {
					// Une page de tablette lit ces routes pour savoir quels boutons montrer : une simple lecture refusée
					// n'est pas un geste à retenir ; une tentative de modification, si.
					if (method !== "GET") deny("pc_only", route);
					send(res, forbidden("pc_only"));
					return;
				}
			}
			let sensitive = false;
			let sensitiveAction: string | undefined;
			const record = (status: number) => {
				if (caller.kind !== "external") return;
				// A call from another machine: how it came (the PC itself stays in HTTP, nothing to show).
				const via = isLocal(req) ? undefined : (req.socket as { encrypted?: boolean }).encrypted === true ? ("https" as const) : ("http" as const);
				const entry = { at: new Date().toISOString(), method, path: match.route.path, status, ...(sensitive ? { sensitive: true as const } : {}), ...(via ? { via } : {}) };
				auth.store?.record(caller.token.id, entry);
			};
			if (caller.kind === "external") {
				const refusal = isStopped(caller.token)
					? forbidden("stopped")
					: !caller.token.lan && !isLocal(req)
						? forbidden("lan")
					: match.route.self
						? undefined
					: match.route.views
						? !caller.token.plugin
							? forbidden("level")
							: !viewRightAllows(caller.token.plugin.views, match.route.views)
								? forbidden("view")
								: undefined
					: !match.route.right
						? forbidden("level")
						: match.route.right === "dynamic"
							? // Route d'action : au moins une catégorie d'actions ouverte, sinon refusé avant même de lire le corps.
								mayAct(caller.token)
								? undefined
								: forbidden("level")
							: capabilitiesOf(caller, [])[match.route.right] === true
								? undefined
								: forbidden("level");
				if (refusal) {
					record(403);
					deny(refusal.json.reason, route);
					send(res, refusal);
					return;
				}
			}
			let body: unknown;
			if (method === "POST" || method === "PUT") {
				try {
					const text = await readBody(req, match.route.maxBody ?? MAX_BODY);
					body = text.trim() ? JSON.parse(text) : undefined;
				} catch {
					record(400);
					send(res, { status: 400, json: { error: "bad_request" } });
					return;
				}
			}
			const reply = await match.route.handle({
				params: match.params,
				query: url.searchParams,
				body,
				lang: langOf(url.searchParams),
				req,
				res,
				caller,
				mark: (_tag, action) => {
					sensitive = true;
					sensitiveAction = action;
				},
			});
			const status = "stream" in reply ? 200 : reply.status;
			record(status);
			if (sensitive) auth.journal?.audit("dangerous_action", sourceOf(caller), { data: { action: sensitiveAction ?? "?", status } });
			// Refus décidé par la route elle-même (action protégée, route du PC seulement…).
			const refused = "stream" in reply ? undefined : (reply.json as { error?: unknown; reason?: unknown } | undefined);
			if ((status === 401 || status === 403) && refused?.error === "forbidden" && typeof refused.reason === "string") deny(refused.reason, route);
			else if (!("stream" in reply) && reply.denied) deny(reply.denied, route);
			if (!("stream" in reply)) send(res, reply);
		})().catch(() => {
			auth.journal?.diag("error", "app", "internal", "Internal error", { method: (req.method ?? "GET").toUpperCase(), route: routePath });
			if (!res.headersSent) send(res, { status: 500, json: { error: "internal" } });
			else res.end();
		});
	};
}
