// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Lang } from "../catalog/labels.js";
import type { ActionSource } from "../catalog/source.js";
import type { GameApi } from "../game/types.js";
import type { TelemetryHub } from "../telemetry/hub.js";
import { newToken, type WebSettings } from "./config.js";
import { createHandler, type Route } from "./http.js";
import { AccessStore } from "./access.js";
import { accessMeRoute, accessRoutes } from "./routes/access.js";
import { pluginCallRoutes, pluginPageRoutes, pluginRoutes } from "./routes/plugins.js";
import { checkCommand, CommandHub } from "./plugin-commands.js";
import { createPluginRelay, PageTickets, tokenKey } from "./plugin-relay.js";
import { PluginManager } from "./plugins/manager.js";
import type { ExecFinder } from "./plugins/manifest.js";
import { spawn } from "node:child_process";
import { isLoopback, LanManager } from "./lan.js";
import { MorseControl } from "./morse-control.js";
import { openFolderInFront } from "./open-folder.js";
import { ConditionTracker } from "../display/condition.js";
import { CountermeasureTracker } from "../display/countermeasures.js";
import { ShieldTracker } from "../display/shields.js";
import { ActionCapability } from "./capability.js";
import { EventHub } from "./events.js";
import { actionRoutes } from "./routes/actions.js";
import { deviceRoutes, deviceStream, lanRoutes } from "./routes/lan.js";
import { DeviceStore } from "./devices.js";
import { keyRoutes } from "./routes/keys.js";
import { morseRoutes } from "./routes/morse.js";
import { panelRoutes } from "./routes/panels.js";
import { shipRoutes } from "./routes/ship.js";
import { telemetryRoutes } from "./routes/telemetry.js";
import { rawRoutes } from "./routes/raw.js";
import { debugRoutes } from "./routes/debug.js";
import { DebugRecorder } from "./debug.js";
import { ActionLog, originOf } from "./action-log.js";
import { characterOf } from "./panels.js";
import { UpdateChecker, type LatestRelease } from "./update-check.js";
import { PluginUpdates } from "./plugins/updates.js";
import { updateRoutes } from "./routes/update.js";
import type { SchemaField } from "../game/schema-tree.js";
import { flattenSchema, type FieldInfo } from "../game/schema-fields.js";
import { loadSchema } from "../game/schema.js";
import { viewsRoutes, visibleViews } from "./routes/view.js";
import { vitalRoutes } from "./routes/vitals.js";
import { ViewStore, type NamedView } from "./view.js";
import { schemaRoutes } from "./routes/schema.js";
import type { SchemaChoice, SchemaStore } from "./schema-store.js";
import { NULL_JOURNAL, type JournalLike } from "./journal.js";
import { describeCaller } from "./rights.js";
import { KnownActions } from "./known-actions.js";
import { logsRoutes } from "./routes/logs.js";
import { overlayRoutes, type OverlayProgram } from "./routes/overlays.js";
import { overlaySources, OverlayStore } from "./overlays.js";
import { gameAddressRoutes } from "./routes/game-address.js";
import { gameAuthFromSettings, gameAuthRoutes } from "./routes/game-auth.js";
import type { GameAuth } from "../game/auth.js";

/**
 * Surveille l'arrivée des données du jeu : une ligne de diagnostic à chaque changement d'état (jamais à chaque
 * sondage). Au démarrage, « pas de données » n'est pas une perte. Renvoie l'arrêt.
 */
export function watchGame(read: () => "live" | "no_data", journal: JournalLike, everyMs = 5000): () => void {
	let last: "live" | "no_data" | undefined;
	const timer = setInterval(() => {
		const now = read();
		if (now === last) return;
		if (now === "live") journal.diag("info", "game", "game_data", "Game data received");
		else if (last === "live") journal.diag("warn", "game", "game_data_lost", "No more game data");
		last = now;
	}, everyMs);
	timer.unref?.();
	return () => clearInterval(timer);
}

/** Ce dont l'appli a besoin ; complété au fil des étapes. */
export type AppDeps = {
	settings: WebSettings;
	version: string;
	/** Name of this copy of the app (`SCTD_LABEL`), shown next to its name: a test copy, for instance. */
	label?: string;
	/** Version du jeu du schéma / de l'instantané embarqués. */
	schemaVersion: string;
	game: GameApi;
	hub: TelemetryHub;
	source: ActionSource;
	/** Dernière release publiée (par défaut : lue sur GitHub). */
	latestRelease?: () => Promise<LatestRelease>;
	/** Latest release of a plugin's GitHub repository (tests: never GitHub); `fetchLatestRelease` by default. */
	pluginRelease?: (repo: string) => Promise<LatestRelease>;
	/** Version comparée à la dernière release (par défaut `version` ; un test peut faire semblant d'être plus vieux). */
	updateVersion?: string;
	/** Sections et champs du schéma du jeu (mode debug : champs prévus mais pas envoyés) ; absent → inconnus. */
	debugSchema?: SchemaField[] | null;
	/** Le jeu accepte-t-il les actions ? (par défaut : vérifié sur `game` toutes les 30 s). */
	capability?: ActionCapability;
	/** Refused calls before an external token is paused (0 = never); `PAUSE_AFTER_REFUSALS` by default. */
	pauseAfter?: number;
	/** Émission morse (par défaut : créée sur `game`). */
	morse?: MorseControl;
	/** Dossier de `swagger-ui-dist` (par défaut : résolu depuis node_modules). */
	swaggerDir?: string;
	/** Contrat OpenAPI (par défaut : `openapi.json` à côté de ce module). */
	openapi?: unknown;
	/** Fichier des vues « Ma vue » (`view.json`) ; absent → vues gardées en mémoire seulement. */
	viewFile?: string;
	/** Places of the overlays (`overlays.json`); absent → kept in memory only. */
	overlayFile?: string;
	/** Overlay program next to the app (default: not installed). */
	overlayProgram?: OverlayProgram;
	/** Réécrit `settings.json` (par défaut : rien, réglages en mémoire). */
	saveSettings?: () => void;
	/** Accès réseau local (par défaut : sans effet, écoute gérée par le serveur réel). */
	lanFactory?: (settings: WebSettings, save: () => void) => LanManager;
	/** L'appel vient-il du PC ? (par défaut : adresse distante locale). */
	isLocal?: (req: IncomingMessage) => boolean;
	/**
	 * Plugins lancés par l'appli (dossier `plugins` à côté de l'exe) ; absent → pas de plugins. `apiUrl` : adresse
	 * donnée aux plugins (par défaut `http://127.0.0.1:<port des réglages>`) ; `openFolder` : explorateur Windows.
	 */
	plugins?: { dir: string; finder: ExecFinder; apiUrl?: () => string; openFolder?: (dir: string) => void };
	/** Fichiers statiques de la page (étape suivante). */
	fallback?: (req: IncomingMessage, res: ServerResponse) => boolean;
	/** Journaux sur disque (historique + diagnostic) ; absent → rien n'est écrit. */
	journal?: JournalLike;
	/** Game passphrase used by `game` (default: one read from the settings, not linked to `game`). */
	gameAuth?: GameAuth;
	/** Options › Game › Game address: connects to the game elsewhere at once; `fixed` when `SCTD_GAME_ADDRESS` is set. */
	gameAddress?: { fixed: boolean; current: () => string; apply: (address: string) => void };
	/** Ouvre le dossier des journaux (par défaut : explorateur Windows). */
	logsOpenFolder?: (dir: string) => void;
	/** Schema scan (Options › Game): scanned schemas and the one loaded at startup; absent → no scan routes. */
	schema?: { store: SchemaStore; choice: SchemaChoice; next: () => SchemaChoice };
};

export type App = {
	routes: Route[];
	handler: ReturnType<typeof createHandler>;
	lan: LanManager;
	access: AccessStore;
	/** Lanceur de plugins (absent sans `deps.plugins`). */
	plugins?: PluginManager;
	/** Tickets of plugin pages relayed to tablets and phones (checked by the relay, outside the API routes). */
	pageTickets: PageTickets;
	/** Paired tablets and phones. */
	devices: DeviceStore;
	/** Starts the overlay program when it is installed and at least one overlay is shown. */
	startOverlays(): void;
	close(): void;
};

const DOC_FILES: Record<string, string> = {
	"swagger-ui.css": "text/css; charset=utf-8",
	"swagger-ui-bundle.js": "text/javascript; charset=utf-8",
	"favicon-32x32.png": "image/png",
};

const DOCS_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>SC Telemetry Deck — API</title>
<link rel="icon" href="/api/docs/favicon-32x32.png" />
<link rel="stylesheet" href="/api/docs/swagger-ui.css" />
</head>
<body>
<div id="swagger-ui"></div>
<script src="/api/docs/swagger-ui-bundle.js"></script>
<script>
// Le jeton mémorisé par la page de l'appli (même origine) est repris automatiquement : pas besoin de « Authorize ».
const ui = SwaggerUIBundle({
	url: "/api/v1/openapi.json",
	dom_id: "#swagger-ui",
	persistAuthorization: true,
	// Barre de recherche : filtre les sections (General, Actions, Character, Ship…).
	filter: true,
	onComplete: () => {
		let token = null;
		try { token = localStorage.getItem("sctd-token"); } catch (e) { /* stockage indisponible */ }
		if (token) ui.preauthorizeApiKey("bearerAuth", token);
	},
});
</script>
</body>
</html>
`;

function defaultSwaggerDir(): string {
	const require = createRequire(import.meta.url);
	return path.dirname(require.resolve("swagger-ui-dist/package.json"));
}

function defaultOpenapi(): unknown {
	const here = path.dirname(fileURLToPath(import.meta.url));
	return JSON.parse(fs.readFileSync(path.join(here, "openapi.json"), "utf-8"));
}

/** Construit les routes de l'API publique v1 et le gestionnaire HTTP. */
/** Clé des flux d'événements ouverts avec le jeton mobile (les ids de jetons externes n'ont pas de `:`, ceux des plugins commencent par `plugin:`). */

/** Routes d'administration : jeton admin seulement (le jeton mobile reçoit 403 `pc_only`). */
const adminOnly = (routes: Route[]): Route[] => routes.map((r) => ({ ...r, admin: true as const }));

/** What the page of an overlay reads: open to the overlay key, reads only. */
const OVERLAY_READS = new Set(["/api/v1/status", "/api/v1/events", "/api/v1/actions", "/api/v1/views", "/api/v1/views/templates", "/api/v1/keys/image", "/api/v1/overlays/page"]);

/** Schema loaded at startup, as a phone may read it (no file path). */
function schemaInUse(c: SchemaChoice) {
	const { channel, version, changelist } = c.builtin;
	return {
		source: c.source,
		builtin: { channel, version, changelist },
		...(c.meta ? { active: { channel: c.meta.channel, version: c.meta.version, changelist: c.meta.changelist, scannedAt: c.meta.scannedAt } } : {}),
		...(c.notice ? { notice: c.notice } : {}),
	};
}

/** Fields of the schema loaded at startup, read once on first use. */
function rawFields(file: string): () => Map<string, FieldInfo> {
	let fields: Map<string, FieldInfo> | undefined;
	return () => (fields ??= flattenSchema(loadSchema(file)));
}

export function createApp(deps: AppDeps): App {
	const openapi = deps.openapi ?? defaultOpenapi();
	const swaggerDir = deps.swaggerDir ?? defaultSwaggerDir();
	const morse = deps.morse ?? new MorseControl(deps.game);
	// Le flux du jeu reste ouvert tant que l'appli tourne (état toujours à jour pour l'API) ; il nourrit le suivi
	// des contre-mesures (plus grand stock vu par modèle de vaisseau), même sans page ouverte.
	const countermeasures = new CountermeasureTracker();
	// Shield recharging: inferred from the level rising frame to frame (the game does not send it).
	const shields = new ShieldTracker();
	const unsubscribe = deps.hub.subscribe(() => {
		countermeasures.observe({ weapons: deps.hub.section("weapons"), vehicle: deps.hub.section("vehicle"), actor: deps.hub.section("actor") });
		shields.observe(deps.hub.section("vehicle")?.state as Record<string, unknown> | undefined);
	});
	// Character condition (alive, downed, dead): read from every raw frame, since game events last one frame only.
	const condition = new ConditionTracker();
	const stopCondition = deps.hub.onFrame((frame) => condition.observe(frame as Record<string, unknown>));
	// Mode debug : cadence, derniers événements et enregistrement des frames brutes (lecture seule).
	const recorder = new DebugRecorder(deps.hub);
	// Journal des actions envoyées par la page et l'API (mode debug) ; le morse garde le client brut (trop bavard).
	const actionLog = new ActionLog();
	const loggedGame = actionLog.wrap(deps.game, () => {
		const c = characterOf(deps.hub.section("actor"), "en");
		return { locomotion: c.locomotion, crewRole: c.crewRole };
	});
	const capability = deps.capability ?? new ActionCapability(deps.game);
	const status = () => {
		const actor = deps.hub.section("actor");
		// Game state alone (main menu, loading) counts too: the game is connected before the character spawns.
		const live = actor !== undefined || deps.hub.section("vehicle") !== undefined || deps.hub.section("game") !== undefined;
		return {
			app: "sc-telemetry-web",
			version: deps.version,
			...(deps.label ? { label: deps.label } : {}),
			telemetry: live ? ("live" as const) : ("no_data" as const),
			character: actor ? "spawned" : "unknown",
			schema: deps.schemaVersion,
			...(deps.schema ? { schemaInUse: schemaInUse(deps.schema.choice) } : {}),
			actions: capability.value,
		};
	};
	const journal = deps.journal ?? NULL_JOURNAL;
	// Actions connues pour les droits : liste du jeu reçue en dernier + instantané (une seule source pour toutes les routes).
	const known = new KnownActions(deps.source);
	// Diagnostic : données du jeu arrivées / perdues (lu ici, sans toucher au TelemetryHub du plugin Stream Deck).
	const stopGameWatch = watchGame(() => status().telemetry, journal);
	const save = deps.saveSettings ?? (() => {});
	// Nouvelle version de l'appli : au démarrage puis chaque jour (désactivable), ou à la demande.
	const updates = new UpdateChecker({
		current: deps.updateVersion ?? deps.version,
		latest: deps.latestRelease,
		auto: () => deps.settings.updateCheck !== false,
		setAuto: (on) => {
			if (on) delete deps.settings.updateCheck;
			else deps.settings.updateCheck = false;
			save();
		},
	});
	updates.start();
	// New versions of plugins declaring `updates.github`: same setting as the app's own check.
	const pluginUpdates = new PluginUpdates({ auto: () => deps.settings.updateCheck !== false, ...(deps.pluginRelease ? { latest: deps.pluginRelease } : {}) });
	const lan = deps.lanFactory?.(deps.settings, save) ?? new LanManager({ settings: deps.settings, save, listen: async () => true, cards: () => [] });
	const devices = new DeviceStore({ settings: deps.settings, save });
	const views = new ViewStore(deps.viewFile);
	// Jetons externes (empreintes dans settings.json) ; « sur le PC » = même règle que les routes du réseau local.
	const access = new AccessStore(deps.settings, save, {
		...(deps.pauseAfter !== undefined ? { pauseAfter: deps.pauseAfter } : {}),
		onPaused: (id) => {
			journal.audit("token_paused", "app", { data: { token: id } });
			events.closeFor(id);
		},
	});
	const isLocal = deps.isLocal ?? ((req: IncomingMessage) => isLoopback(req.socket.remoteAddress));
	const gameAuth = deps.gameAuth ?? gameAuthFromSettings(deps.settings, save);
	const events = new EventHub({ hub: deps.hub, morse, status, countermeasures, shields, condition, views: (lang) => ({ views: views.list(lang), tabs: views.tabs() }) });
	const contract = String((openapi as { info?: { version?: unknown } }).info?.version ?? "0.0.0");
	// Plugin page commands: checked here, handed to the plugin's own event stream, answered by `self/reply`.
	const commands = new CommandHub({ deliver: (plugin, event, msg) => events.sendToPlugin(plugin, event, msg) });
	const plugins = deps.plugins
		? new PluginManager({
				dir: deps.plugins.dir,
				settings: deps.settings,
				save,
				access,
				apiUrl: deps.plugins.apiUrl ?? (() => `http://127.0.0.1:${deps.settings.port}`),
				contract,
				finder: deps.plugins.finder,
				closeStreams: (id) => events.closeFor(id),
				onEvent: (event, id, data) => journal.audit(event, `plugin:${id}`, data ? { data } : {}),
				onRefused: (id, reason, detail) => journal.diag("warn", `plugin:${id}`, "plugin_refused", "Plugin refused", { reason, detail }),
				onExit: (id) => commands.drop(id),
				notify: (id, answer) => void events.sendToPlugin(id, "rights.answer", answer),
				updateOf: (repo) => pluginUpdates.get(repo),
			})
		: undefined;
	// Overlays: cards of the page, the player's views, pages of running plugins made for it.
	const overlays = new OverlayStore(deps.overlayFile);
	const overlayKey = () => {
		if (!deps.settings.overlayKey) {
			deps.settings.overlayKey = `sct_ovl_${newToken()}`;
			save();
		}
		return deps.settings.overlayKey;
	};
	const overlayList = (lang: Lang) => overlaySources(lang, views.list(lang), plugins?.overlays() ?? [], views.tabs());
	const program = deps.overlayProgram ?? { installed: () => false, start: () => false };
	const explorer = (dir: string) => openFolderInFront(dir);
	const openFolder = deps.plugins?.openFolder ?? explorer;
	// Page tickets bound to the token that asked (admin or a paired device): removing the device ends its tickets.
	const pageTickets = new PageTickets({ alive: (k) => k === tokenKey(deps.settings.token) || (k.startsWith("device:") && devices.has(k.slice("device:".length))) });
	const relay = createPluginRelay({
		target: (id, o) => plugins?.relayTarget(id, o),
		tickets: pageTickets,
		isLocal,
		command: async (id, body) => {
			const c = checkCommand(plugins?.commandsOf(id), body);
			return c.ok ? commands.send(id, c.command, c.args) : { status: 400, json: { error: c.error } };
		},
	});
	// Vue enregistrée (depuis n'importe quel appareil) → renvoyée à toutes les pages connectées.
	const stopView = views.onChange(() => events.refresh());
	// Changement de capacité (jeu relancé dans une autre version) → état renvoyé aux pages connectées.
	const stopCapability = capability.onChange(() => events.refresh());
	capability.start();

	const routes: Route[] = [
		{
			method: "GET",
			path: "/api/v1/status",
			right: "read.status",
			handle: async () => ({ status: 200, json: status() }),
		},
		{
			method: "GET",
			path: "/api/v1/events",
			right: "read.events",
			handle: async ({ req, res, lang, caller }) => {
				// Vues dans le flux : selon les droits de l'appelant (aucune pour un jeton externe).
				const see = caller.kind === "external" ? (all: unknown) => ({ views: visibleViews(caller, (all as { views: NamedView[] }).views) }) : undefined;
				const none = caller.kind === "external" && visibleViews(caller, []) === null;
				// Flux marqué par jeton : un jeton externe (révocation) ou un appareil appairé (retiré sur le PC).
				const tokenId = caller.kind === "external" ? caller.token.id : caller.kind === "mobile" && caller.device ? deviceStream(caller.device) : undefined;
				// Jeton externe : le flux suit ses droits (`can`) et commence par leur empreinte (`rev`).
				const me = caller.kind === "external" ? describeCaller(caller, known.getSnapshot().map((a) => a.category)) : undefined;
				// A plugin's own stream also carries its page's commands (`page.command`).
				const plugin = caller.kind === "external" ? caller.token.plugin?.id : undefined;
				events.connect(req, res, lang, tokenId, none ? null : see, me ? { can: me.can, rev: me.rev, ...(plugin ? { plugin } : {}) } : undefined);
				return { stream: true };
			},
		},
		...actionRoutes({ ...deps, source: known, game: loggedGame }),
		...vitalRoutes(deps),
		...telemetryRoutes(deps),
		...(deps.schema ? rawRoutes({ hub: deps.hub, fields: rawFields(deps.schema.choice.path) }) : []),
		...debugRoutes({ hub: deps.hub, recorder, actionLog, schema: deps.debugSchema ?? null, version: deps.version, schemaVersion: deps.schemaVersion }),
		...shipRoutes({ ...deps, source: known, game: loggedGame }),
		...panelRoutes({ hub: deps.hub, countermeasures, shields, condition }),
		...morseRoutes({ morse }),
		...updateRoutes({ updates }),
		accessMeRoute({ source: known }),
		...adminOnly(accessRoutes({ store: access, isLocal, closeStreams: (id) => events.closeFor(id), journal })),
		...adminOnly(plugins ? pluginRoutes({ plugins, access, isLocal, openFolder }) : []),
		...(plugins ? pluginCallRoutes({ plugins, commands }) : []),
		...(plugins
			? pluginPageRoutes({
					plugins,
					tickets: pageTickets,
					commands,
					isLocal,
					keyOf: (caller) => (caller.kind === "main" ? tokenKey(deps.settings.token) : caller.kind === "mobile" && caller.device ? deviceStream(caller.device) : undefined),
				})
			: []),
		...adminOnly(
			logsRoutes({
				journal,
				isLocal,
				openFolder: deps.logsOpenFolder ?? explorer,
				secrets: () => [deps.settings.token, ...(deps.settings.overlayKey ? [deps.settings.overlayKey] : []), ...gameAuth.secrets()],
				// Contexte pour le support : versions et réglages, jamais un jeton ni un nom choisi par le joueur.
				info: () => ({
					version: deps.version,
					contract,
					schema: deps.schemaVersion,
					os: process.platform,
					lan: deps.settings.lan,
					tokens: access.list().length,
					plugins: Object.entries(deps.settings.plugins ?? {}).filter(([, p]) => p.enabled).map(([id]) => id),
				}),
			}),
		),
		...viewsRoutes({ views, version: deps.version }),
		...adminOnly(
			lanRoutes({
				lan,
				isLocal,
				devices,
				remotes: () => events.remotes(),
				streams: () => events.streamIds(),
				plainStreams: () => events.plainStreamIds(),
				closeDevice: (id) => events.closeFor(deviceStream(id)),
				journal,
			}),
		),
		...adminOnly(gameAuthRoutes({ auth: gameAuth, settings: deps.settings, save, isLocal, journal, reconnect: () => deps.hub.reconnect() })),
		...adminOnly(
			gameAddressRoutes({
				settings: deps.settings,
				save,
				auth: gameAuth,
				isLocal,
				journal,
				fixed: deps.gameAddress?.fixed ?? false,
				...(deps.gameAddress ? { current: deps.gameAddress.current } : {}),
				apply: (address) => (deps.gameAddress ? deps.gameAddress.apply(address) : deps.hub.reconnect()),
			}),
		),
		...(deps.schema
			? adminOnly(
					schemaRoutes({
						...deps.schema,
						settings: deps.settings,
						save,
						isLocal,
						journal,
						rawPaths: () => views.list("en").flatMap((v) => v.sections.flatMap((s) => s.items.filter((i) => i.kind === "raw").map((i) => i.ref ?? ""))),
					}),
				)
			: []),
		...overlayRoutes({ store: overlays, sources: overlayList, program, key: overlayKey, isLocal }),
		...deviceRoutes({ devices, journal }),
		...keyRoutes({ hub: deps.hub, morse }),
		{ method: "GET", path: "/api/v1/openapi.json", public: true, handle: async () => ({ status: 200, json: openapi }) },
		{
			method: "GET",
			path: "/api/docs",
			public: true,
			handle: async () => ({ status: 200, text: DOCS_PAGE, contentType: "text/html; charset=utf-8" }),
		},
		{
			method: "GET",
			path: "/api/docs/{file}",
			public: true,
			handle: async ({ params }) => {
				const type = DOC_FILES[params.file];
				if (!type) return { status: 404, json: { error: "not_found" } };
				return { status: 200, data: fs.readFileSync(path.join(swaggerDir, params.file)), contentType: type };
			},
		},
	];

	// Chaque requête garde son origine (en-tête de la page) pour le journal des actions.
	const tracked: Route[] = routes.map((r) => ({ ...r, ...(r.method === "GET" && OVERLAY_READS.has(r.path) ? { overlay: true as const } : {}), handle: (ctx) => actionLog.run(originOf(ctx.req), () => r.handle(ctx)) }));

	return {
		routes: tracked,
		lan,
		access,
		...(plugins ? { plugins } : {}),
		pageTickets,
		devices,
		startOverlays: () => {
			if (program.installed() && overlayList("en").some((s) => overlays.place(s).on)) program.start();
		},
		handler: createHandler(
			tracked,
			{
				main: () => deps.settings.token,
				device: (token) => devices.find(token),
				seen: (id) => devices.seen(id),
				dangerous: () => deps.settings.lanDangerous ?? "confirm",
				store: access,
				overlayKey: () => deps.settings.overlayKey,
				isLocal,
				journal,
			},
			(req, res) => relay(req, res) || (deps.fallback?.(req, res) ?? false),
		),
		close: () => {
			// Filet : le serveur attend déjà `plugins.close()` avant ; ici, au cas où.
			void plugins?.close();
			stopGameWatch();
			stopCapability();
			stopView();
			lan.stop();
			capability.stop();
			events.close();
			recorder.close();
			stopCondition();
			updates.stop();
			unsubscribe();
		},
	};
}
