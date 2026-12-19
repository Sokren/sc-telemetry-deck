// SPDX-License-Identifier: MIT
// SC Telemetry Deck — kit de plugin / plugin kit (Node, un seul fichier, sans dépendance / no dependency).
//
// À copier dans le dossier de ton plugin, à côté de main.mjs / Copy it into your plugin folder, next to main.mjs:
//   import { startPlugin } from "./sct-plugin-kit.mjs";
//
// Ce que le kit fait / What the kit does:
//   - vérifie l'environnement et le contrat de l'appli avant tout (arrêt propre, code 0, si ça ne va pas) ;
//   - lit les droits (`GET /api/v1/access/me`) et suit leur changement (`rev`) ;
//   - ouvre UN seul flux d'événements, le relit avec un délai croissant, et s'arrête sur 401 / 403 ;
//   - dispatche les commandes de sa page (`page.command`) et les appels d'autres outils (`plugin.call`) ;
//   - sert sa page sur 127.0.0.1 (fichiers seulement) et annonce le port à chaque lancement, si `page` est donné.
//
// Versions : kit 1.x ↔ contrat 1.17.0 et plus / kit 1.x ↔ contract 1.17.0 and later.
// Le kit ne se met pas à jour tout seul : copie la version que tu as testée, et note-la dans ta release.
// The kit never updates itself: copy the version you tested and note it in your release.
// Les messages du kit sont en anglais : ils vont dans le journal du plugin / Kit messages are in English: they go to the plugin log.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";

export const KIT_VERSION = "1.0.0";

/** Code de sortie : arrêt voulu, pas de relance / intended stop, not relaunched. */
const EXIT_STOP = 0;
/** Code de sortie : erreur, relancée ; 3 en 1 minute = « En échec » / error, relaunched; 3 in a minute = failed. */
const EXIT_ERROR = 1;

const MAX_REASON = 200;
const CONTENT_TYPES = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".mjs": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".gif": "image/gif",
	".ico": "image/x-icon",
	".txt": "text/plain; charset=utf-8",
	".woff2": "font/woff2",
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Compare deux versions `x.y.z` : `a >= b` ? Compare two `x.y.z` versions: is `a >= b`?
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function versionAtLeast(a, b) {
	const pa = String(a).split(".").map(Number);
	const pb = String(b).split(".").map(Number);
	for (let i = 0; i < 3; i++) {
		const d = (pa[i] ?? 0) - (pb[i] ?? 0);
		if (d !== 0) return d > 0;
	}
	return true;
}

/**
 * Lit un flux Server-Sent Events et appelle `onEvent(nom, données)` pour chaque événement.
 * Reads a Server-Sent Events stream and calls `onEvent(name, data)` for each event.
 * Les commentaires (`: ping`) sont ignorés ; les données JSON sont décodées.
 */
export async function readSse(body, onEvent) {
	const reader = body.getReader();
	const decoder = new TextDecoder();
	let buffer = "";
	for (;;) {
		const { value, done } = await reader.read();
		if (done) return;
		buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
		let end;
		while ((end = buffer.indexOf("\n\n")) >= 0) {
			const block = buffer.slice(0, end);
			buffer = buffer.slice(end + 2);
			let name = "message";
			const data = [];
			for (const line of block.split("\n")) {
				if (line.startsWith(":")) continue;
				if (line.startsWith("event:")) name = line.slice(6).trim();
				else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
			}
			if (data.length === 0) continue;
			let parsed;
			try {
				parsed = JSON.parse(data.join("\n"));
			} catch {
				parsed = data.join("\n");
			}
			onEvent(name, parsed);
		}
	}
}

/**
 * Démarre le plugin. / Starts the plugin.
 *
 * @param {object} options
 * @param {string} options.contract  version minimale du contrat dont tu as besoin, ex. "1.17.0"
 * @param {Record<string, (args: object, ctx: {from?: object, plugin: object}) => Promise<unknown> | unknown>} [options.commands]
 *        commandes de ta page et, si `external` dans plugin.json, des autres outils. Retour = `result`.
 *        Commands from your page and, if `external` in plugin.json, from other tools. Return value = `result`.
 * @param {(state: object) => void} [options.onState]        événement `state` (valeurs du jeu) / game values
 * @param {(name: string, data: unknown) => void} [options.onEvent]  autres événements / other events
 * @param {(me: object) => void} [options.onAccess]          droits changés (relus) / rights changed (re-read)
 * @param {(answer: object) => void} [options.onRightsAnswer] réponse à ta demande de droits / answer to your rights request
 * @param {{ dir: string }} [options.page]                   ta page : dossier de fichiers, relatif au plugin / your page folder
 * @param {(message: string) => void} [options.log]          journal (par défaut : console.log) / log (default console.log)
 */
export async function startPlugin(options = {}) {
	const { contract, commands = {}, onState, onEvent, onAccess, onRightsAnswer, page } = options;
	const log = options.log ?? ((m) => console.log(m));
	const errorLog = (m) => console.error(m);

	const url = process.env.SC_TELEMETRY_URL;
	const token = process.env.SC_TELEMETRY_TOKEN;
	if (!url || !token) {
		errorLog(
			`Not started by the app: SC_TELEMETRY_URL ${url ? "is set" : "is missing"}, SC_TELEMETRY_TOKEN ${token ? "is set" : "is missing"}. ` +
				"Start the plugin from the app (Enable), or set both variables for a test. Stopping.",
		);
		process.exit(EXIT_STOP);
	}
	const base = url.replace(/\/+$/, "");
	const pluginDir = process.env.SC_TELEMETRY_PLUGIN_DIR ?? process.cwd();

	/** Le kit expose ce qui sert au plugin. / What the plugin uses from the kit. */
	const plugin = {
		url: base,
		kitVersion: KIT_VERSION,
		/** Dossier où écrire (seul endroit permis) / folder where to write (the only allowed place) */
		dataDir: process.env.SC_TELEMETRY_DATA_DIR,
		/** Contrat servi par l'appli / contract served by the app */
		contract: undefined,
		/** Droits courants (`GET /api/v1/access/me`) / current rights */
		access: null,
		/** Fichier OpenAPI de l'appli / the app's OpenAPI file */
		openapi: null,
		log,
		/** `can(key)` : vrai si le droit est accordé / true if the right is granted */
		can(key) {
			const v = plugin.access?.can?.[key];
			return v === true || v === "all";
		},
		/** `hasEndpoint("GET", "/api/v1/events")` : l'appli a-t-elle cette route ? / does the app have this route? */
		hasEndpoint(method, route) {
			return plugin.openapi?.paths?.[route]?.[method.toLowerCase()] !== undefined;
		},
		/** Appel brut de l'API avec le jeton / raw API call with the token */
		api,
		/** Répond à une commande reçue / answers a received command */
		reply,
		/** Demande un droit de plus (il faut qu'il soit dans plugin.json) / asks for a right (it must be in plugin.json) */
		requestRights(rights, reason) {
			return api("POST", "/api/v1/plugins/self/rights-request", { rights, ...(reason ? { reason } : {}) });
		},
		/** Arrête le plugin proprement / stops the plugin cleanly */
		stop,
	};

	let stopping = false;
	let eventsController = null;
	let server = null;

	async function api(method, route, body) {
		const headers = { authorization: `Bearer ${token}` };
		if (body !== undefined) headers["content-type"] = "application/json";
		const res = await fetch(base + route, {
			method,
			headers,
			body: body === undefined ? undefined : JSON.stringify(body),
			signal: AbortSignal.timeout(15000),
		});
		const text = await res.text();
		let json = null;
		try {
			json = text ? JSON.parse(text) : null;
		} catch {
			json = null;
		}
		return { status: res.status, ok: res.ok, json };
	}

	async function reply(id, outcome) {
		if (typeof id !== "string") return;
		const body = outcome.error !== undefined
			? { id, error: String(outcome.error).slice(0, MAX_REASON) }
			: { id, result: outcome.result ?? null };
		const r = await api("POST", "/api/v1/plugins/self/reply", body);
		if (!r.ok) errorLog(`Reply to command ${id} refused (HTTP ${r.status}): ${r.json?.error ?? "no detail"}.`);
	}

	/** Une commande (page ou autre outil) : on la lance et on répond. / A command (page or other tool): run and answer. */
	async function handleCommand(data) {
		const { id, command, args = {}, from } = data ?? {};
		const fn = commands[command];
		if (typeof fn !== "function") {
			await reply(id, { error: `unknown_command: ${command}` });
			return;
		}
		try {
			const result = await fn(args, { from, plugin });
			await reply(id, { result: result ?? null });
		} catch (e) {
			await reply(id, { error: e?.message ?? String(e) });
		}
	}

	async function dispatch(name, data) {
		try {
			if (name === "access") {
				// Premier événement du flux : son `rev` change quand les droits changent.
				if (data?.rev && plugin.access && data.rev !== plugin.access.rev) {
					const me = await api("GET", "/api/v1/access/me");
					if (me.ok) {
						plugin.access = me.json;
						onAccess?.(me.json);
					}
				}
			} else if (name === "page.command" || name === "plugin.call") {
				await handleCommand(data);
			} else if (name === "rights.answer") {
				onRightsAnswer?.(data);
			} else if (name === "state") {
				onState?.(data);
			} else {
				onEvent?.(name, data);
			}
		} catch (e) {
			errorLog(`Event "${name}" failed: ${e.message}`);
		}
	}

	/** Un seul flux, relu avec un délai croissant (1 s → 30 s). / One stream, reopened with growing delay (1 s → 30 s). */
	async function eventsLoop() {
		let delay = 1000;
		while (!stopping) {
			try {
				eventsController = new AbortController();
				const res = await fetch(`${base}/api/v1/events`, {
					headers: { authorization: `Bearer ${token}`, accept: "text/event-stream" },
					signal: eventsController.signal,
				});
				if (res.status === 401 || res.status === 403) {
					errorLog(`Token refused (HTTP ${res.status}) on the event stream: the plugin was stopped or its rights changed. Stopping.`);
					await stop(EXIT_STOP);
					return;
				}
				if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
				delay = 1000;
				// Le serveur ferme le flux quand les droits changent : on le rouvre tout de suite.
				await readSse(res.body, (name, data) => {
					dispatch(name, data);
				});
			} catch (e) {
				if (stopping) return;
				errorLog(`Event stream lost (${e.message}), retrying in ${delay / 1000} s.`);
			}
			if (!stopping) await sleep(delay);
			delay = Math.min(delay * 2, 30000);
		}
	}

	async function stop(code = EXIT_STOP) {
		if (stopping) return;
		stopping = true;
		eventsController?.abort();
		if (server) await new Promise((resolve) => server.close(resolve));
		process.exit(code);
	}

	// 1. Le contrat de l'appli (public, sans jeton) / the app's contract (public, no token)
	let spec = null;
	for (let attempt = 1; spec === null; attempt++) {
		try {
			const r = await fetch(`${base}/api/v1/openapi.json`, { signal: AbortSignal.timeout(5000) });
			if (r.ok) spec = await r.json();
			else throw new Error(`HTTP ${r.status}`);
		} catch (e) {
			if (attempt >= 3) {
				errorLog(`App unreachable at ${base} (${e.message}), tried ${attempt} times. Is the app running? Stopping.`);
				process.exit(EXIT_ERROR);
			}
			await sleep(2000);
		}
	}
	plugin.openapi = spec;
	plugin.contract = spec.info?.version;
	if (contract && !versionAtLeast(plugin.contract, contract)) {
		errorLog(`The app has contract ${plugin.contract}, this plugin needs ${contract} or later: update the app. Stopping.`);
		process.exit(EXIT_STOP);
	}

	// 2. Les droits / rights
	const me = await api("GET", "/api/v1/access/me");
	if (me.status === 401 || me.status === 403) {
		errorLog(`Token refused at start (HTTP ${me.status}) on GET /api/v1/access/me: the plugin was stopped or its rights changed. Stopping.`);
		process.exit(EXIT_STOP);
	}
	if (!me.ok) {
		errorLog(`Rights unreadable (HTTP ${me.status}) on GET /api/v1/access/me. Stopping.`);
		process.exit(EXIT_ERROR);
	}
	plugin.access = me.json;

	// 3. La page, si le plugin en a une / the page, if the plugin has one
	if (page) {
		const port = Number(process.env.SC_TELEMETRY_PAGE_PORT);
		if (!Number.isInteger(port) || port < 1024 || port > 65535) {
			errorLog(`SC_TELEMETRY_PAGE_PORT must be a port from 1024 to 65535 (got "${process.env.SC_TELEMETRY_PAGE_PORT ?? ""}"). Page disabled.`);
		} else {
			server = servePage(path.join(pluginDir, page.dir), port);
			await new Promise((resolve, reject) => {
				server.once("error", reject);
				server.listen(port, "127.0.0.1", resolve);
			}).catch((e) => {
				errorLog(`Page port ${port} is busy (${e.message}). Stopping.`);
				process.exit(EXIT_ERROR);
			});
			// À chaque lancement : l'appli oublie le port quand le processus s'arrête.
			// Every launch: the app forgets the port when the process stops.
			const announced = await api("POST", "/api/v1/plugins/self/page", { port });
			if (!announced.ok) errorLog(`The app refused page port ${port} (HTTP ${announced.status}): the page will not be shown.`);
		}
	}

	process.on("SIGTERM", () => stop(EXIT_STOP));
	process.on("SIGINT", () => stop(EXIT_STOP));

	log(`Plugin ready (contract ${plugin.contract}, kit ${KIT_VERSION}).`);
	eventsLoop();
	return plugin;
}

const PAGE_HEADERS = {
	"Content-Security-Policy":
		"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'",
	"X-Content-Type-Options": "nosniff",
	"Cross-Origin-Resource-Policy": "same-origin",
	"Referrer-Policy": "no-referrer",
	"Cache-Control": "no-store",
};

/**
 * Sert les fichiers d'un dossier, rien d'autre (pas de code, pas de route).
 * Serves the files of one folder, nothing else (no code, no route).
 */
export function servePage(dir, port) {
	const root = path.resolve(dir);
	return http.createServer((req, res) => {
		if (req.method !== "GET" && req.method !== "HEAD") {
			res.writeHead(405, PAGE_HEADERS).end();
			return;
		}
		let route;
		try {
			route = decodeURIComponent(new URL(req.url ?? "/", "http://127.0.0.1").pathname);
		} catch {
			res.writeHead(400, PAGE_HEADERS).end();
			return;
		}
		if (route.endsWith("/")) route += "index.html";
		const file = path.join(root, route);
		if (!file.startsWith(root + path.sep)) {
			res.writeHead(404, PAGE_HEADERS).end();
			return;
		}
		fs.readFile(file, (err, data) => {
			if (err) {
				res.writeHead(404, PAGE_HEADERS).end();
				return;
			}
			const type = CONTENT_TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
			res.writeHead(200, { ...PAGE_HEADERS, "Content-Type": type, "Content-Length": data.length });
			res.end(req.method === "HEAD" ? undefined : data);
		});
	});
}
