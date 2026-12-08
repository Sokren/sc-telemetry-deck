// SPDX-License-Identifier: MPL-2.0
import { defaultFinder } from "./plugins/find.js";
import { loadSchema } from "../game/schema.js";
import { streamSchemaTree, type SchemaField } from "../game/schema-tree.js";
import { exec } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { ActionSource, readSnapshot } from "../catalog/source.js";
import { createGameApi } from "../game/create.js";
import { gameAuthFromSettings } from "./routes/game-auth.js";
import { TelemetryHub } from "../telemetry/hub.js";
import { createApp } from "./app.js";
import { pickSchema, SchemaStore } from "./schema-store.js";
import { Journal } from "./journal.js";
import { loadSettings, saveSettings } from "./config.js";
import { isLoopback, LanManager } from "./lan.js";
import { staticFiles } from "./static-files.js";

export const VERSION = "0.4.1-dev";

/**
 * Name shown next to the app's name (page title, top bar, console) when `SCTD_LABEL` is set: tells a test copy of the
 * app from the usual one. Trimmed, 20 characters at most, without control characters; empty: none.
 */
export function instanceLabel(env: NodeJS.ProcessEnv): string | undefined {
	const label = [...(env.SCTD_LABEL ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim()].slice(0, 20).join("");
	return label || undefined;
}

export type ServerOptions = {
	settingsDir: string;
	/** Dossier contenant `sc_extrait.desc` et `actions.json`. */
	dataDir: string;
	staticDir: string;
	openapiFile: string;
	swaggerDir?: string;
	/** Port imposé (0 = libre, pour les tests) ; sinon celui des réglages. */
	port?: number;
	gameAddress?: string;
	openBrowser: boolean;
	log: (msg: string) => void;
	/** Console interactive : la ligne de la page dit qu'Entrée la rouvre (voir `openPage`). */
	reopenHint?: boolean;
	/** `sc_extrait.desc` placed next to the exe: used before any other schema. */
	overrideDesc?: string;
	/** Dossier des plugins (à côté de l'exe) ; absent → pas de plugins. */
	pluginsDir?: string;
	/** Lancé depuis l'exe (Node SEA) : `node` des plugins cherché dans le PATH. */
	isSea?: boolean;
};

export type RunningServer = {
	url: string;
	pageUrl: string;
	token: string;
	/** Ouvre la page dans le navigateur, jeton compris (la console, elle, ne montre jamais le jeton). */
	openPage(): void;
	close(): Promise<void>;
};

/** Ouvre une adresse dans le navigateur par défaut (Windows). */
function openInBrowser(url: string): void {
	exec(`start "" "${url}"`, { windowsHide: true });
}

/**
 * Écoute HTTP sur plusieurs adresses (même port, même gestionnaire). Changer d'adresses ferme les écoutes retirées
 * (leurs connexions sont coupées un peu plus tard, le temps de répondre à la requête en cours) et ouvre les nouvelles.
 */
class Listener {
	readonly #servers = new Map<string, http.Server>();
	port = 0;

	constructor(
		private readonly handler: http.RequestListener,
		private readonly wantedPort: number,
	) {}

	/**
	 * Écoute sur exactement ces adresses. `false` : une adresse réseau n'a pas pu être ouverte (le PC reste
	 * joignable) ; erreur levée (avec son `code`) : 127.0.0.1 lui-même n'a pas pu être ouvert (autre instance…).
	 */
	async listen(hosts: string[]): Promise<boolean> {
		const removed: http.Server[] = [];
		for (const [host, server] of [...this.#servers]) {
			if (hosts.includes(host)) continue;
			this.#servers.delete(host);
			server.close();
			server.closeIdleConnections();
			removed.push(server);
		}
		// Connexions encore ouvertes sur les écoutes retirées (pages, flux) coupées un peu plus tard, une fois la
		// nouvelle écoute en place : la réponse en cours (ce réglage même) part d'abord.
		const cutLater = () => {
			if (!removed.length) return;
			const timer = setTimeout(() => removed.forEach((server) => server.closeAllConnections()), 1500);
			timer.unref?.();
		};
		// Le PC d'abord : s'il échoue, c'est l'appli entière qui ne peut pas tourner.
		const ordered = [...hosts].sort((a, b) => Number(b === "127.0.0.1") - Number(a === "127.0.0.1"));
		const opened: string[] = [];
		try {
			for (const host of ordered) {
				if (this.#servers.has(host)) continue;
				const server = http.createServer(this.handler);
				try {
					await this.#open(server, host);
				} catch (e) {
					if (host === "127.0.0.1") throw e;
					for (const h of opened.filter((x) => x !== "127.0.0.1")) {
						this.#servers.get(h)?.close();
						this.#servers.delete(h);
					}
					return false;
				}
				this.#servers.set(host, server);
				opened.push(host);
			}
			return true;
		} finally {
			cutLater();
		}
	}

	/** Ouvre une écoute ; adresse encore occupée par l'écoute qu'on vient de fermer → quelques essais. */
	async #open(server: http.Server, host: string): Promise<void> {
		for (let attempt = 0; ; attempt++) {
			try {
				await new Promise<void>((resolve, reject) => {
					server.once("error", reject);
					server.listen(this.port || this.wantedPort, host, () => {
						server.off("error", reject);
						resolve();
					});
				});
				this.port ||= (server.address() as { port: number }).port;
				return;
			} catch (e) {
				if ((e as NodeJS.ErrnoException).code !== "EADDRINUSE" || attempt >= 4) throw e;
				await new Promise((r) => setTimeout(r, 100));
			}
		}
	}

	async close(): Promise<void> {
		await Promise.all(
			[...this.#servers.values()].map((server) => {
				server.closeAllConnections();
				return new Promise<void>((r) => server.close(() => r()));
			}),
		);
		this.#servers.clear();
	}
}

/**
 * Démarre l'appli web : connexion au jeu, API, page. Écoute sur 127.0.0.1, plus le réseau local si l'accès
 * tablette / téléphone est activé (réglages enregistrés).
 */
export async function startServer(o: ServerOptions): Promise<RunningServer> {
	const settings = loadSettings(o.settingsDir);
	// SCTD_GAME_ADDRESS (tests) : un faux jeu sur une autre adresse que 127.0.0.1:2942, sans toucher au plugin.
	// Game passphrase (PTU 5.0+): sent with every call, the last accepted channel saved in settings.json.
	const gameAuth = gameAuthFromSettings(settings, () => saveSettings(o.settingsDir, settings));
	// Schema: the file next to the exe, else the one scanned from the game (Options › Game), else the built-in one.
	const schemaStore = new SchemaStore(path.join(o.settingsDir, "schema"));
	const pickOptions = {
		builtinDesc: path.join(o.dataDir, "sc_extrait.desc"),
		builtinInfo: path.join(o.dataDir, "schema-info.json"),
		...(o.overrideDesc ? { overrideDesc: o.overrideDesc } : {}),
		store: schemaStore,
	};
	const schemaChoice = pickSchema({ ...pickOptions, log: o.log });
	const game = createGameApi(
		schemaChoice.path,
		o.log,
		o.gameAddress ?? (process.env.SCTD_GAME_ADDRESS || undefined),
		gameAuth,
	);
	const hub = new TelemetryHub(game);
	const snapshotFile = path.join(o.dataDir, "actions.json");
	let schemaVersion = "?";
	try {
		schemaVersion = String(JSON.parse(fs.readFileSync(snapshotFile, "utf-8")).game_version ?? "?");
	} catch {
		/* instantané absent : version inconnue */
	}
	const openapi = JSON.parse(fs.readFileSync(o.openapiFile, "utf-8"));
	const label = instanceLabel(process.env);
	// Première ligne, avant tout ce qui peut échouer (port occupé…) : de quoi s'y retrouver dans une capture.
	const schemaFrom =
		schemaChoice.source === "scanned"
			? `scanné / scanned ${schemaChoice.meta?.channel} ${schemaChoice.meta?.version} (build ${schemaChoice.meta?.changelist})`
			: schemaChoice.source === "override"
				? "sc_extrait.desc (exe)"
				: `intégré / built-in ${schemaChoice.builtin.channel} ${schemaChoice.builtin.version} (build ${schemaChoice.builtin.changelist})`;
	o.log(`SC Telemetry Deck ${VERSION}${label ? ` [${label}]` : ""} — API ${openapi.info?.version ?? "?"} — schéma / schema ${schemaVersion} (${schemaFrom})`);
	// Journaux sur disque, à côté des réglages ; un échec d'écriture est signalé une fois et n'arrête pas l'appli.
	const journal = new Journal({
		dir: path.join(o.settingsDir, "logs"),
		secrets: () => [settings.token, ...gameAuth.secrets()],
		onFailure: (e) => o.log(`Journaux : écriture impossible / Logs: cannot write (${(e as NodeJS.ErrnoException).code ?? "?"})`),
	});
	journal.audit("app_start", "app", {
		data: { version: VERSION, contract: String(openapi.info?.version ?? "?"), schema: schemaVersion, schemaSource: schemaChoice.source, ...(schemaChoice.meta ? { schemaBuild: schemaChoice.meta.changelist } : {}) },
	});
	if (schemaChoice.notice === "fallback") journal.diag("warn", "app", "schema_fallback", "The scanned schema could not be used", { source: schemaChoice.source });
	let debugSchema: SchemaField[] | null = null;
	try {
		debugSchema = streamSchemaTree(loadSchema(schemaChoice.path));
	} catch {
		/* schéma illisible : déjà signalé par createGameApi ; le debug montre seulement ce qui arrive */
	}
	const files = staticFiles(o.staticDir, () => (app.plugins?.pages() ?? []).length > 0);
	const app = createApp({
		settings,
		debugSchema,
		// Test de la vérification de version : faire semblant d'être une version plus ancienne.
		...(process.env.SCTD_PRETEND_VERSION ? { updateVersion: process.env.SCTD_PRETEND_VERSION } : {}),
		version: VERSION,
		...(label ? { label } : {}),
		schemaVersion,
		game,
		hub,
		source: new ActionSource(game, () => readSnapshot(snapshotFile)),
		openapi,
		swaggerDir: o.swaggerDir,
		viewFile: path.join(o.settingsDir, "view.json"),
		saveSettings: () => saveSettings(o.settingsDir, settings),
		...(o.pluginsDir ? { plugins: { dir: o.pluginsDir, finder: defaultFinder(!!o.isSea), apiUrl: () => `http://127.0.0.1:${listener.port}` } } : {}),
		lanFactory: (s, save) => new LanManager({ settings: s, save, listen: (hosts) => listener.listen(hosts), port: () => listener.port }),
		// The page's files (frames: only the accepted plugin pages); the app answers `/plugin-pages/…` (relay) before.
		fallback: files,
		journal,
		gameAuth,
		schema: { store: schemaStore, choice: schemaChoice, next: () => pickSchema({ ...pickOptions, log: () => {} }) },
	});
	// Accès réseau coupé : rien d'autre que le PC, même si une écoute réseau n'est pas encore fermée.
	const guarded: http.RequestListener = (req, res) => {
		if (!settings.lan && !isLoopback(req.socket.remoteAddress)) {
			journal.audit("access_denied", "app", { reason: "lan_disabled", data: { ip: req.socket.remoteAddress ?? "" } });
			res.writeHead(403, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
			res.end(JSON.stringify({ error: "lan_disabled" }));
			return;
		}
		app.handler(req, res);
	};
	const listener = new Listener(guarded, o.port ?? settings.port);
	try {
		await app.lan.start();
	} catch (e) {
		const code = (e as NodeJS.ErrnoException).code;
		journal.diag("error", "app", code === "EADDRINUSE" ? "port_in_use" : "listen_failed", "The app could not start", {
			port: listener.port || (o.port ?? settings.port),
			...(code ? { code } : {}),
		});
		app.close();
		game.close();
		await journal.close();
		throw e;
	}
	const url = `http://127.0.0.1:${listener.port}`;
	const pageUrl = `${url}/?t=${settings.token}`;
	// Jamais le jeton admin dans la console (captures d'écran, stream) : le navigateur le reçoit, la console non.
	o.log(`Page : ${url}${o.reopenHint ? " — Entrée pour la rouvrir / Enter to reopen it" : ""}`);
	o.log(`API : ${url}/api/docs`);
	if (o.openBrowser) openInBrowser(pageUrl);
	// Plugins activés et inchangés : lancés maintenant que l'API répond. Un nouveau plugin ne se lance jamais seul.
	// Sortie du processus, même brutale : les plugins sont tués avec lui (ils ne survivent pas à l'appli).
	const killPlugins = () => app.plugins?.killAllSync();
	process.on("exit", killPlugins);
	if (app.plugins) {
		await app.plugins.startEnabled();
		const running = app.plugins.list().filter((p) => p.state === "running").length;
		o.log(`Plugins : ${running} lancé(s) / started — ${app.plugins.dir}`);
	}
	return {
		url,
		pageUrl,
		token: settings.token,
		openPage: () => openInBrowser(pageUrl),
		async close() {
			process.off("exit", killPlugins);
			await app.plugins?.close();
			app.close();
			await listener.close();
			game.close();
			journal.audit("app_stop", "app");
			await journal.close();
		},
	};
}
