// SPDX-License-Identifier: MPL-2.0
import type { PluginOverlay } from "../overlays.js";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ACCESS_LEVELS, cleanCalls, parseCalls, type AccessLevel, type AccessStore, type PluginGrant, type ViewGrant } from "../access.js";
import type { WebSettings } from "../config.js";
import { cleanRights, isCustomRight, parseRightsInput, rightAllowedAt } from "../rights.js";
import type { AuditEvent, LogData } from "../journal.js";
import type { CallBy, CallTarget } from "../plugin-calls.js";
import { compareVersions, type LatestRelease } from "../update-check.js";
import { externalCommands, fingerprint, readPlugin, validPluginId, type ExecFinder, type PageCommandSpec, type PluginManifest, type PluginRead } from "./manifest.js";
import { nodeMajor, nodePluginArgs } from "./node-args.js";

type PageCommands = Record<string, PageCommandSpec>;

/**
 * Lanceur de plugins : chaque plugin est un programme séparé, lancé **sans shell** dans son dossier, avec un
 * environnement minimal et un jeton éphémère (`SC_TELEMETRY_TOKEN`) au niveau accordé par le joueur. Un plugin
 * nouveau ou modifié ne se lance jamais seul. Un plugin Node est lancé avec le modèle de permissions de Node : il ne
 * lit que son dossier et n'écrit que dans `data/`.
 */

/**
 * Ce que le joueur a accordé, gardé dans `settings.json` (`plugins`). `page` : port de la page du plugin que le joueur
 * a accepté d'afficher dans un onglet de l'appli (sans effet si le manifeste annonce un autre port), ou `"auto"` pour
 * une page dont l'appli choisit le port (`page: {}`).
 */
export type SavedPlugin = {
	enabled: boolean;
	hash: string;
	grant: PluginGrant;
	page?: PageConsent;
	pageLan?: PageConsent;
	/** Where the player wants its page, when it differs from what its manifest asks for. */
	pageTab?: PageTab;
	/** The player accepted its page over the game. */
	overlay?: true;
	/** What its manifest asked for when the player last accepted it: the next version shows what is new. */
	asked?: AskedRights;
	/** Rights the player refused « for good » (until its files change): it may not ask for them again. */
	noAsk?: string[];
	/** Version (from its manifest) the player last accepted: a new version shows « before → now ». */
	version?: string;
	/** Newer release the player chose to ignore (no more alert for that number). */
	skipUpdate?: string;
};
/** A newer stable release of a plugin, found on its GitHub repository (`skipped`: the player ignores it). */
export type PluginUpdate = LatestRelease & { skipped?: true };
/** A fixed page port, or `"auto"`: the page whose port the app picks at each launch. */
export type PageConsent = number | "auto";
/** Where a page shows: a tab of its own, or the shared « Plugin settings » tab. */
export const PAGE_TABS = ["own", "settings"] as const;
export type PageTab = (typeof PAGE_TABS)[number];
/** Level and rights a manifest asks for. */
/** `external`: its commands open to other tools (absent for an older consent). */
export type AskedRights = { access: AccessLevel; rights: string[]; external?: string[] };
/** A running plugin asks the player for rights its manifest lists but that are not granted (PC only, in memory). */
export type RightsRequest = { rights: string[]; reason?: string; at: string };
export type RightsRequestResult = "pending" | "granted" | "not_running" | "bad_request" | "not_in_manifest" | "protected" | "already_pending" | "refused_recently" | "refused_until_update";
/** Rights the player answered about (event `rights.answer` on the plugin's own stream). */
export type RightsAnswer = { granted: string[]; refused: string[] };
/** Page of a plugin shown in an app tab (the player accepted it); `relay`: also relayed to tablets and phones. */
export type PluginPage = { id: string; name: string; state: PluginState; port: number; relay: boolean; tab: PageTab };

export type PluginState = "new" | "running" | "stopped" | "disabled" | "failed" | "changed" | "invalid";
export type OutputLine = { at: string; stream: "out" | "err" | "app"; text: string };

export type PluginInfo = {
	id: string;
	state: PluginState;
	/** Raison d'un plugin invalide (manifeste, commande, empreinte). */
	reason?: string;
	/** Detail of the refusal, one line: the field or file, the value found, the limit (English, as in the log). */
	detail?: string;
	/** Its folder, relative to the plugins folder (`MyPlugin-1.0.0\\MyPlugin` when unzipped one level down); both for a duplicate. */
	folder?: string;
	manifest?: PluginManifest;
	/** Commande telle qu'elle sera lancée (affichage). */
	command?: string;
	/** `node` : fichiers protégés (il ne lit que son dossier) ; `none` : aucune protection. */
	protection?: "node" | "none";
	hash?: string;
	files?: number;
	grant?: PluginGrant;
	/** What its manifest asked for when the player last accepted it (absent for an older consent). */
	askedBefore?: AskedRights;
	/** Version the player last accepted (absent for an older consent). */
	acceptedVersion?: string;
	/** A newer release of an accepted plugin declaring `updates.github` (update check on). */
	update?: PluginUpdate;
	/** Its pending request for more rights, if any (only rights still not granted). */
	request?: RightsRequest;
	/** Its page is shown in an app tab (accepted for the port its manifest announces). */
	pageShown?: boolean;
	/** Its page is also relayed by the app to tablets and phones (accepted for that port). */
	pageRelay?: boolean;
	/** Where its page shows: the player's choice, otherwise what its manifest asks for. */
	pageTab?: PageTab;
	/** The running process announced its page (`self/page`, after binding its port). */
	pageAnnounced?: boolean;
	/** Other plugins declaring the same fixed page port (only one of them can open it). */
	pagePortTakenBy?: string[];
	/** Plugin with an overlay: the player accepted to list it with the overlays. */
	overlayShown?: boolean;
	pid?: number;
	/** Sorties en erreur dans la dernière minute. */
	crashes?: number;
	startedAt?: string;
};

const HASH = /^[0-9a-f]{64}$/;
const VERSION = /^[0-9A-Za-z.+-]{1,20}$/;
const VIEW_ID = /^[A-Za-z0-9_-]{1,32}$/;
const MAX_OUTPUT = 200;
const MAX_LINE = 500;
const CRASH_WINDOW_MS = 60_000;
const MAX_CRASHES = 3;
/** Variables reprises de l'environnement de l'appli (le reste n'est pas transmis). */
const KEPT_ENV = ["PATH", "SYSTEMROOT", "TEMP", "TMP", "PATHEXT", "COMSPEC", "WINDIR"];
/** Ports the app picks a page port from (below Windows' dynamic range, 49152 and up). */
const PAGE_PORT_MIN = 20000;
const PAGE_PORT_MAX = 39999;

/**
 * A page port for a plugin declaring `page: {}`: random in 20000-39999, never one of `avoid`. Taken by another program
 * all the same: the plugin cannot open it, exits, and its restart gets another port.
 */
export function pickPagePort(avoid: ReadonlySet<number>, random: () => number = Math.random): number {
	const span = PAGE_PORT_MAX - PAGE_PORT_MIN + 1;
	const start = Math.floor(random() * span);
	for (let i = 0; i < span; i++) {
		const port = PAGE_PORT_MIN + ((start + i) % span);
		if (!avoid.has(port)) return port;
	}
	return PAGE_PORT_MIN + start;
}

/** What the player's page consent is about: the fixed port, or `"auto"`. */
const pageKey = (m: PluginManifest): PageConsent | undefined => (m.page ? (m.page.port ?? "auto") : undefined);
/** Where a page shows when the player has not chosen. */
const defaultTab = (m: PluginManifest): PageTab => m.page?.tab ?? "own";
const isPageTab = (x: unknown): x is PageTab => (PAGE_TABS as readonly unknown[]).includes(x);
const consent = (x: unknown): x is PageConsent => x === "auto" || (Number.isInteger(x) && (x as number) >= 1024 && (x as number) <= 65535);

/** Port of the app address given to plugins; `undefined` if it cannot be read. */
const portOf = (url: string): number | undefined => {
	try {
		return Number(new URL(url).port) || undefined;
	} catch {
		return undefined;
	}
};
const obj = (x: unknown): Record<string, unknown> | undefined => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : undefined);

function parseViewGrant(x: unknown): ViewGrant | undefined {
	const o = obj(x);
	if (!o || typeof o.read !== "boolean" || typeof o.create !== "boolean") return undefined;
	const edit = o.edit === false || o.edit === "all" ? o.edit : Array.isArray(o.edit) && o.edit.length <= 10 && o.edit.every((v) => typeof v === "string" && VIEW_ID.test(v)) ? [...new Set(o.edit as string[])] : undefined;
	return edit === undefined ? undefined : { read: o.read, edit, create: o.create };
}

/** Droits accordés (corps d'activation ou réglages) ; `undefined` s'ils sont mal formés. */
export function parseGrant(x: unknown): PluginGrant | undefined {
	const o = obj(x);
	const views = parseViewGrant(o?.views);
	if (!o || !(ACCESS_LEVELS as readonly unknown[]).includes(o.level) || !views) return undefined;
	const rights = cleanRights(o.rights);
	const calls = cleanCalls(o.calls);
	return { level: o.level as PluginGrant["level"], views, ...(rights ? { rights } : {}), ...(calls ? { calls } : {}) };
}

/** Plugins enregistrés dans `settings.json` ; une entrée invalide est ignorée. */
export function parseSavedPlugins(raw: unknown): Record<string, SavedPlugin> {
	const o = obj(raw);
	const out: Record<string, SavedPlugin> = {};
	if (!o) return out;
	for (const [id, v] of Object.entries(o)) {
		const p = obj(v);
		const grant = parseGrant(p?.grant);
		if (!validPluginId(id) || !p || typeof p.enabled !== "boolean" || typeof p.hash !== "string" || !HASH.test(p.hash) || !grant) continue;
		const page = consent(p.page) ? { page: p.page } : {};
		// Relay only with the page consent for the same port.
		const pageLan = consent(p.page) && p.pageLan === p.page ? { pageLan: p.page } : {};
		const pageTab = consent(p.page) && isPageTab(p.pageTab) ? { pageTab: p.pageTab } : {};
		const overlay = p.overlay === true ? { overlay: true as const } : {};
		const askedRaw = obj(p.asked);
		const rightList = (x: unknown): string[] | undefined => (Array.isArray(x) && x.length <= 100 && x.every((k) => typeof k === "string" && isCustomRight(k)) ? [...new Set(x as string[])] : undefined);
		const askedRights = rightList(askedRaw?.rights);
		// Commands open to other tools when last accepted (the next version marks the new ones).
		const askedExternal = Array.isArray(askedRaw?.external) ? [...new Set((askedRaw.external as unknown[]).filter((x): x is string => typeof x === "string" && x.length <= 40))].slice(0, 50) : undefined;
		const asked = askedRaw && (ACCESS_LEVELS as readonly unknown[]).includes(askedRaw.access) && askedRights ? { asked: { access: askedRaw.access as AccessLevel, rights: askedRights, ...(askedExternal ? { external: askedExternal } : {}) } } : {};
		const noAskList = rightList(p.noAsk);
		const noAsk = noAskList?.length ? { noAsk: noAskList } : {};
		const version = typeof p.version === "string" && VERSION.test(p.version) ? { version: p.version } : {};
		const skipUpdate = typeof p.skipUpdate === "string" && VERSION.test(p.skipUpdate) ? { skipUpdate: p.skipUpdate } : {};
		out[id] = { enabled: p.enabled, hash: p.hash, grant, ...page, ...pageLan, ...pageTab, ...overlay, ...asked, ...noAsk, ...version, ...skipUpdate };
	}
	return out;
}

/**
 * Plugins found in the plugins folder, by id: a folder with a `plugin.json` is a plugin named after it; a folder without
 * one but with exactly one subfolder that has one (a zip unzipped into its own folder, `MyPlugin-1.0.0\\MyPlugin`) is
 * that subfolder, named after it. Never deeper. Two folders for one id: a duplicate.
 */
export function findPluginDirs(root: string): Map<string, string[]> {
	const out = new Map<string, string[]>();
	const subdirs = (dir: string): string[] => {
		try {
			return fs
				.readdirSync(dir, { withFileTypes: true })
				.filter((d) => d.isDirectory())
				.map((d) => d.name)
				.sort();
		} catch {
			return [];
		}
	};
	const hasManifest = (dir: string) => fs.existsSync(path.join(dir, "plugin.json"));
	for (const name of subdirs(root)) {
		const outer = path.join(root, name);
		let id = name;
		let dir = outer;
		if (!hasManifest(outer)) {
			const inner = subdirs(outer).filter((s) => hasManifest(path.join(outer, s)));
			if (inner.length === 1) {
				id = inner[0];
				dir = path.join(outer, inner[0]);
			}
		}
		out.set(id, [...(out.get(id) ?? []), dir]);
	}
	return out;
}

/** Tue un processus et tous ses descendants (Windows : `taskkill /T /F`). */
export function killTree(pid: number): Promise<void> {
	if (process.platform !== "win32") {
		try {
			process.kill(pid, "SIGKILL");
		} catch {
			/* déjà terminé */
		}
		return Promise.resolve();
	}
	return new Promise((resolve) => {
		const k = spawn("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
		k.on("close", () => resolve());
		k.on("error", () => resolve());
	});
}

type Entry = {
	read: PluginRead;
	fp: { hash: string; files: number } | { error: string; detail: string };
	/** Last refusal written to the log (`reason: detail`), to log it once per change. */
	problem?: string;
	proc?: ChildProcess;
	exited?: Promise<void>;
	/** État quand le plugin est activé et pas en marche. */
	run: "stopped" | "failed";
	intentional: boolean;
	crashes: number[];
	output: OutputLine[];
	restart?: ReturnType<typeof setTimeout>;
	startedAt?: string;
	/** Port announced by the running process (`self/page`); cleared at each launch and exit. */
	announced?: number;
	/** Page port of the running process (fixed, or picked at launch); cleared at exit. */
	pagePort?: number;
	/** Pending request for more rights (cleared when the process ends). */
	request?: RightsRequest;
	/** When the player last refused each right (kept across restarts: crashing does not reset it). */
	refusedAt: Map<string, number>;
};

export type PluginManagerOptions = {
	dir: string;
	settings: WebSettings;
	save: () => void;
	access: AccessStore;
	/** Adresse de l'API donnée aux plugins. */
	apiUrl: () => string;
	/** Version du contrat d'API de l'appli. */
	contract: string;
	finder: ExecFinder;
	/** Flux d'événements à fermer quand le jeton d'un plugin est révoqué. */
	closeStreams?: (tokenId: string) => void;
	/** Attente avant de relancer un plugin sorti en erreur (2 s par défaut). */
	restartDelayMs?: number;
	/** Langue de l'appli, transmise au plugin (`SC_TELEMETRY_LANG`). */
	lang?: () => string;
	/** Historique : cycle de vie et droits du plugin (jamais sa sortie). */
	onEvent?: (event: PluginAuditEvent, id: string, data?: LogData) => void;
	/** Journal de l'appli : un plugin refusé, une fois par changement (raison, détail en une ligne). */
	onRefused?: (id: string, reason: string, detail: string) => void;
	/** The plugin's process ended (its page's waiting commands end with it). */
	onExit?: (id: string) => void;
	/** Tells the running plugin the player's answer to its rights request (`rights.answer` on its own stream). */
	notify?: (id: string, answer: RightsAnswer) => void;
	/** Clock (tests). */
	now?: () => number;
	/** Latest release known for a GitHub repository (`PluginUpdates.get`); absent: no update shown. */
	updateOf?: (repo: string) => LatestRelease | undefined;
	/** Picks the page port of a plugin declaring `page: {}` (tests); `pickPagePort` by default. */
	pickPagePort?: (avoid: ReadonlySet<number>) => number;
};

/** A refused right may not be asked again for this long. */
export const REFUSAL_MS = 30 * 60_000;
const MAX_REQUESTED = 10;
const MAX_REASON = 140;
/** Lowest level at which a right can be granted. */
const levelFor = (k: string): AccessLevel => ACCESS_LEVELS.find((l) => rightAllowedAt(l, k)) ?? "pilot_full";
const maxLevel = (a: AccessLevel, b: AccessLevel): AccessLevel => (ACCESS_LEVELS.indexOf(a) >= ACCESS_LEVELS.indexOf(b) ? a : b);

export type PluginAuditEvent = Extract<AuditEvent, `plugin_${string}`>;

export class PluginManager {
	readonly #entries = new Map<string, Entry>();
	/** Folders of each plugin, found by the last scan (more than one: a duplicate). */
	#dirs = new Map<string, string[]>();

	constructor(private readonly o: PluginManagerOptions) {}

	get dir(): string {
		return this.o.dir;
	}

	#saved(id: string): SavedPlugin | undefined {
		const all = this.o.settings.plugins;
		return all && Object.hasOwn(all, id) ? all[id] : undefined;
	}

	/** Folder of a plugin: where the last scan found it (one level down for an unzipped folder), else `<plugins>/<id>`. */
	#dirOf(id: string): string {
		return this.#dirs.get(id)?.[0] ?? path.join(this.o.dir, id);
	}

	#readOne(id: string): Entry {
		const dir = this.#dirOf(id);
		const duplicate = (this.#dirs.get(id)?.length ?? 0) > 1;
		const copies = this.#dirs.get(id)?.length ?? 0;
		const read: PluginRead = duplicate
			? { ok: false, id, reason: "duplicate", detail: `${copies} folders hold the id "${id}": keep only one of them` }
			: readPlugin(dir, { finder: this.o.finder, contract: this.o.contract, appPort: portOf(this.o.apiUrl()) });
		const fp = read.ok ? fingerprint(dir) : { error: read.reason, detail: read.detail };
		const prev = this.#entries.get(id);
		const entry: Entry = prev ? Object.assign(prev, { read, fp }) : { read, fp, run: "stopped", intentional: false, crashes: [], output: [], refusedAt: new Map() };
		this.#entries.set(id, entry);
		// The reason is written once per change, in the plugin's log (not at each scan).
		const refusal = !read.ok ? { reason: read.reason, detail: read.detail } : "error" in fp ? { reason: fp.error, detail: fp.detail } : undefined;
		const problem = refusal ? `${refusal.reason}: ${refusal.detail}` : undefined;
		if (problem !== entry.problem) {
			entry.problem = problem;
			if (refusal) {
				this.#line(entry, "app", `Refused: ${problem}`);
				this.o.onRefused?.(id, refusal.reason, refusal.detail);
			}
		}
		return entry;
	}

	/** Relit le dossier des plugins (sans rien lancer) ; un plugin en marche dont un fichier a changé est arrêté. */
	scan(): void {
		this.#dirs = findPluginDirs(this.o.dir);
		const names = [...this.#dirs.keys()];
		for (const id of [...this.#entries.keys()]) if (!names.includes(id)) void this.stop(id).then(() => this.#entries.delete(id));
		for (const id of names) {
			const e = this.#readOne(id);
			if (e.proc && this.#fileState(id, e) !== "ok") {
				this.#line(e, "app", "Fichiers modifiés ou invalides : plugin arrêté. / Files changed or invalid: plugin stopped.");
				void this.stop(id);
			}
		}
	}

	/** Ce que disent les fichiers et les réglages : lançable (`ok`) ou non, et pourquoi. */
	#fileState(id: string, e: Entry): "invalid" | "new" | "changed" | "ok" {
		if (!e.read.ok || "error" in e.fp) return "invalid";
		const saved = this.#saved(id);
		if (!saved) return "new";
		return saved.hash === e.fp.hash ? "ok" : "changed";
	}

	/** Un processus en marche se voit toujours (pour pouvoir l'arrêter), quoi que disent ses fichiers. */
	#state(id: string, e: Entry): PluginState {
		if (e.proc) return "running";
		const files = this.#fileState(id, e);
		if (files !== "ok") return files;
		if (!this.#saved(id)?.enabled) return "disabled";
		return e.run;
	}

	#info(id: string, e: Entry): PluginInfo {
		const state = this.#state(id, e);
		const folders = this.#dirs.get(id) ?? [this.#dirOf(id)];
		const info: PluginInfo = { id, state, folder: folders.map((d) => path.relative(this.o.dir, d)).join(" · ") };
		if (!e.read.ok) return { ...info, reason: e.read.reason, detail: e.read.detail, ...(e.proc?.pid ? { pid: e.proc.pid, startedAt: e.startedAt } : {}) };
		const root = this.#dirOf(id);
		const rel = (f: string) => path.relative(fs.existsSync(root) ? fs.realpathSync(root) : root, f).split(path.sep).join("/");
		const c = e.read.command;
		info.manifest = e.read.manifest;
		info.command = [c.kind === "file" ? rel(c.file) : c.kind, ...(c.kind === "file" ? [] : [rel(c.script)]), ...c.args].join(" ");
		info.protection = c.kind === "node" ? "node" : "none";
		if ("error" in e.fp) Object.assign(info, { reason: e.fp.error, detail: e.fp.detail });
		else Object.assign(info, { hash: e.fp.hash, files: e.fp.files });
		const saved = this.#saved(id);
		if (saved) info.grant = saved.grant;
		if (saved?.asked) info.askedBefore = saved.asked;
		if (saved?.version) info.acceptedVersion = saved.version;
		const update = saved ? this.#update(e.read.manifest, saved) : undefined;
		if (update) info.update = update;
		const request = this.#openRequest(id, e);
		if (request) info.request = request;
		if (e.read.manifest.page) {
			info.pageShown = this.#pageShown(id, e);
			info.pageRelay = this.#pageRelay(id, e);
			info.pageTab = this.#pageTab(id, e.read.manifest);
			info.pageAnnounced = this.#announced(id, e);
			const fixed = e.read.manifest.page.port;
			const others = fixed === undefined ? [] : [...this.#entries].filter(([o, x]) => o !== id && x.read.ok && x.read.manifest.page?.port === fixed).map(([o]) => o).sort();
			if (others.length) info.pagePortTakenBy = others;
		}
		if (e.read.manifest.overlay) info.overlayShown = saved?.overlay === true;
		if (e.proc?.pid) Object.assign(info, { pid: e.proc.pid, startedAt: e.startedAt });
		const recent = e.crashes.filter((t) => Date.now() - t < CRASH_WINDOW_MS).length;
		if (recent) info.crashes = recent;
		return info;
	}

	/** A newer release of an accepted plugin, from the repository its manifest declares. */
	#update(m: PluginManifest, saved: SavedPlugin): PluginUpdate | undefined {
		const latest = m.updates ? this.o.updateOf?.(m.updates.github) : undefined;
		if (!latest || compareVersions(latest.version, m.version) <= 0) return undefined;
		return { version: latest.version, url: latest.url, publishedAt: latest.publishedAt, ...(saved.skipUpdate === latest.version ? { skipped: true as const } : {}) };
	}

	/** « Ignore this version »: no more alert for the release shown now (the next one alerts again). */
	skipUpdate(id: string, version: unknown): PluginInfo | "unknown" | "invalid" {
		const e = this.#entries.get(id);
		const saved = this.#saved(id);
		if (!e) return "unknown";
		const update = e.read.ok && saved ? this.#update(e.read.manifest, saved) : undefined;
		if (!saved || !update || version !== update.version) return "invalid";
		this.o.settings.plugins = { ...this.o.settings.plugins, [id]: { ...saved, skipUpdate: update.version } };
		this.o.save();
		return this.#info(id, e);
	}

	/** Page accepted by the player for the port the manifest announces now (or for « its page » with `page: {}`). */
	#pageShown(id: string, e: Entry): boolean {
		const key = e.read.ok ? pageKey(e.read.manifest) : undefined;
		return key !== undefined && this.#saved(id)?.page === key;
	}

	/** Relay to tablets and phones accepted for the port the manifest announces now (needs the page consent). */
	#pageRelay(id: string, e: Entry): boolean {
		return this.#pageShown(id, e) && this.#saved(id)?.pageLan === this.#saved(id)?.page;
	}

	#pageTab(id: string, m: PluginManifest): PageTab {
		return this.#saved(id)?.pageTab ?? defaultTab(m);
	}

	/** The running process announced its page port (a squatter on that port announces nothing). */
	#announced(_id: string, e: Entry): boolean {
		return !!e.proc && e.read.ok && e.announced !== undefined && e.announced === e.pagePort;
	}

	/**
	 * The plugin's own process says its page is ready (`POST /api/v1/plugins/self/page`, with its token, after binding
	 * the port). Only the port of this launch (declared, or picked by the app), only while it runs; a new process must
	 * announce again.
	 */
	announcePage(id: string, port: unknown, o: { dryRun?: boolean } = {}): "ok" | "unknown" | "not_running" | "no_page" | "wrong_port" {
		const e = this.#entries.get(id);
		if (!e) return "unknown";
		if (!e.proc) return "not_running";
		if (!e.read.ok || !e.read.manifest.page) return "no_page";
		if (e.pagePort === undefined || port !== e.pagePort) return "wrong_port";
		if (!o.dryRun) e.announced = e.pagePort;
		return "ok";
	}

	/** Pending request, without the rights granted since (none left: no request). */
	#openRequest(id: string, e: Entry): RightsRequest | undefined {
		if (!e.request || !e.proc) return undefined;
		const granted = this.#saved(id)?.grant.rights;
		const rights = e.request.rights.filter((k) => granted?.[k] !== true);
		if (!rights.length) {
			e.request = undefined;
			return undefined;
		}
		return { ...e.request, rights };
	}

	/**
	 * The running plugin asks for more rights (`POST /api/v1/plugins/self/rights-request`). Only rights its
	 * `plugin.json` lists (the player unticked them, or a new version added them and the player left them unticked),
	 * never the protected actions (eject, self destruct, unlock: only in the enable window), never above the level its
	 * manifest asks for. One request at a time; a refused right waits `REFUSAL_MS`, or its next version (« never »).
	 * Nothing is granted here: the player answers on the PC (`answerRights`).
	 */
	requestRights(id: string, body: unknown): RightsRequestResult {
		const e = this.#entries.get(id);
		const saved = this.#saved(id);
		if (!e?.proc || !e.read.ok || !saved) return "not_running";
		const o = obj(body);
		const list = o?.rights;
		const reason = o?.reason;
		if (!o || Object.keys(o).some((k) => k !== "rights" && k !== "reason")) return "bad_request";
		if (!Array.isArray(list) || !list.length || list.length > MAX_REQUESTED || !list.every((k) => typeof k === "string" && k.length <= 80)) return "bad_request";
		if (reason !== undefined && (typeof reason !== "string" || !reason.trim() || [...reason].length > MAX_REASON || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(reason))) return "bad_request";
		const rights = [...new Set(list as string[])];
		const m = e.read.manifest;
		if (rights.includes("actions.protected")) return "protected";
		if (rights.some((k) => !(m.rights ?? []).includes(k) || !isCustomRight(k) || !rightAllowedAt(m.access, k))) return "not_in_manifest";
		const missing = rights.filter((k) => saved.grant.rights?.[k] !== true);
		if (!missing.length) return "granted";
		if (this.#openRequest(id, e)) return "already_pending";
		if (missing.some((k) => saved.noAsk?.includes(k))) return "refused_until_update";
		const now = this.#now();
		if (missing.some((k) => now - (e.refusedAt.get(k) ?? -Infinity) < REFUSAL_MS)) return "refused_recently";
		e.request = { rights: missing, ...(typeof reason === "string" ? { reason: reason.trim() } : {}), at: new Date(now).toISOString() };
		this.o.onEvent?.("plugin_rights_requested", id, { rights: missing.join(",") });
		return "pending";
	}

	/** Seconds before a refused right of this plugin may be asked again (0: now). */
	retryAfter(id: string, body: unknown): number {
		const e = this.#entries.get(id);
		const list = obj(body)?.rights;
		if (!e || !Array.isArray(list)) return 0;
		const now = this.#now();
		const waits = list.map((k) => (typeof k === "string" ? (e.refusedAt.get(k) ?? -Infinity) + REFUSAL_MS - now : 0));
		return Math.max(0, Math.ceil(Math.max(0, ...waits) / 1000));
	}

	/**
	 * The player's answer on the PC: `grant` adds the requested rights (the level rises to what they need, never above
	 * what its manifest asks for) and applies them at once; `refuse` remembers it (`never`: until its files change).
	 * The plugin hears it on its stream (`rights.answer`), then its streams reopen with the new rights (`rev`).
	 */
	answerRights(id: string, input: { grant: unknown; never?: unknown }): PluginInfo | "unknown" | "no_request" | "invalid" {
		const e = this.#entries.get(id);
		if (!e) return "unknown";
		if (typeof input.grant !== "boolean" || (input.never !== undefined && typeof input.never !== "boolean")) return "invalid";
		const request = this.#openRequest(id, e);
		const saved = this.#saved(id);
		if (!request || !saved || !e.read.ok) return "no_request";
		const level = request.rights.map(levelFor).reduce(maxLevel, saved.grant.level);
		if (input.grant && ACCESS_LEVELS.indexOf(level) > ACCESS_LEVELS.indexOf(e.read.manifest.access)) return "invalid";
		e.request = undefined;
		if (input.grant) {
			const rights = { ...(saved.grant.rights ?? {}), ...Object.fromEntries(request.rights.map((k) => [k, true])) };
			const grant: PluginGrant = { ...saved.grant, level, rights };
			this.o.settings.plugins = { ...this.o.settings.plugins, [id]: { ...saved, grant } };
			this.o.save();
			this.o.onEvent?.("plugin_rights_changed", id, { level, granted: request.rights.join(",") });
			this.o.notify?.(id, { granted: request.rights, refused: [] });
			this.o.access.regrantPlugin(id, grant);
			// Its streams kept the old rights: closed, they reopen with the new ones (new `rev`).
			this.o.closeStreams?.(`plugin:${id}`);
		} else {
			const now = this.#now();
			for (const k of request.rights) e.refusedAt.set(k, now);
			if (input.never === true) {
				const noAsk = [...new Set([...(saved.noAsk ?? []), ...request.rights])];
				this.o.settings.plugins = { ...this.o.settings.plugins, [id]: { ...saved, noAsk } };
				this.o.save();
			}
			this.o.onEvent?.("plugin_rights_refused", id, { rights: request.rights.join(","), never: input.never === true });
			this.o.notify?.(id, { granted: [], refused: request.rights });
		}
		return this.#info(id, e);
	}

	#now(): number {
		return this.o.now?.() ?? Date.now();
	}

	/**
	 * Port to relay for this plugin: running, page announced and accepted; from another device (`lan`), the relay to
	 * tablets accepted too. Otherwise undefined. The PC goes through the relay as well (same path, same errors).
	 */
	relayTarget(id: string, o: { lan: boolean }): number | undefined {
		const e = this.#entries.get(id);
		if (!e?.read.ok || !e.read.manifest.page || !this.#announced(id, e) || !this.#pageShown(id, e)) return undefined;
		if (o.lan && !this.#pageRelay(id, e)) return undefined;
		return e.pagePort;
	}

	/** Commands its page may send (declared in its `plugin.json`). */
	commandsOf(id: string): PageCommands | undefined {
		const e = this.#entries.get(id);
		return e?.read.ok ? e.read.manifest.commands : undefined;
	}

	/**
	 * A plugin other tools may call: accepted (files unchanged), enabled, with at least one `external` command. Its
	 * granted level is only shown to callers: the ticked right alone allows a call.
	 */
	callTarget(id: string): CallTarget | undefined {
		const e = this.#entries.get(id);
		const saved = this.#saved(id);
		if (!e?.read.ok || this.#fileState(id, e) !== "ok" || !saved?.enabled || !saved.grant) return undefined;
		const commands = e.read.manifest.commands ?? {};
		if (Object.keys(externalCommands(commands)).length === 0) return undefined;
		return { name: e.read.manifest.name, running: this.#state(id, e) === "running", level: saved.grant.level, commands };
	}

	/** A call that reached this plugin's checks: one line in its log (who, which command, status; never the arguments). */
	noteCall(id: string, by: CallBy, command: string, status: number): void {
		const e = this.#entries.get(id);
		if (e) this.#line(e, "app", `Appelé par ${by.name} : ${command} (${status}) / Called by ${by.name}: ${command} (${status})`);
		this.o.onEvent?.("plugin_called", id, { by: by.source, command, status });
	}

	/** Plugin pages shown in app tabs: accepted by the player and announced by the running process. */
	pages(): PluginPage[] {
		return [...this.#entries.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.flatMap(([id, e]) =>
				e.read.ok && e.read.manifest.page && e.pagePort !== undefined && this.#pageShown(id, e) && this.#announced(id, e)
					? [{ id, name: e.read.manifest.name, state: this.#state(id, e), port: e.pagePort, relay: this.#pageRelay(id, e), tab: this.#pageTab(id, e.read.manifest) }]
					: [],
			);
	}

	/** Running plugins with a page made to be shown over the game (`overlay` in their manifest), when the player accepted it. */
	overlays(): PluginOverlay[] {
		return [...this.#entries.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.flatMap(([id, e]) => (e.read.ok && e.read.manifest.overlay && this.#saved(id)?.overlay && this.#state(id, e) === "running" ? [{ id, name: e.read.manifest.name, ...e.read.manifest.overlay }] : []));
	}

	list(): PluginInfo[] {
		return [...this.#entries.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, e]) => this.#info(id, e));
	}

	get(id: string): PluginInfo | undefined {
		const e = this.#entries.get(id);
		return e && this.#info(id, e);
	}

	output(id: string): OutputLine[] {
		return [...(this.#entries.get(id)?.output ?? [])];
	}

	/**
	 * Le joueur active le plugin après avoir vu ce qu'il demande : `hash` doit être l'empreinte qu'il a vue (sinon le
	 * plugin a changé entre-temps), les droits jamais au-dessus de ce que le manifeste demande. Lancé aussitôt.
	 */
	enable(id: string, input: { hash: unknown; grant: unknown; page?: unknown; pageLan?: unknown; pageTab?: unknown; overlay?: unknown }): PluginInfo | "unknown" | "invalid" | "hash_mismatch" {
		if (!this.#entries.has(id)) return "unknown";
		const e = this.#readOne(id);
		if (!e.read.ok || "error" in e.fp) return "invalid";
		if (input.hash !== e.fp.hash) return "hash_mismatch";
		const parsed = parseGrant(input.grant);
		if (!parsed) return "invalid";
		const m = e.read.manifest;
		// Droits un par un : seulement parmi ceux que le manifeste demande, jamais au-dessus du niveau accordé. Absents de
		// l'accord (fenêtre Plugins) : ceux déjà accordés restent.
		const rawRights = (input.grant as { rights?: unknown }).rights;
		const wanted = rawRights === undefined ? null : parseRightsInput(rawRights, parsed.level);
		if (wanted === "invalid") return "invalid";
		if (wanted && Object.entries(wanted).some(([k, v]) => v && !(m.rights ?? []).includes(k))) return "invalid";
		const { rights: _r, ...base } = parsed;
		// Sans droits dans l'accord : ceux déjà accordés restent ; à la première activation d'un plugin qui en demande,
		// ceux qu'il demande (sous le niveau), jamais tout le niveau.
		const requested = m.rights ? Object.fromEntries(m.rights.filter((k) => rightAllowedAt(parsed.level, k)).map((k) => [k, true])) : undefined;
		const kept = rawRights === undefined ? (this.#saved(id)?.grant.rights ?? requested) : (wanted ?? undefined);
		// Plugins it may query: absent from the consent, those already granted stay; an empty list removes them.
		const givenCalls = parseCalls((input.grant as { calls?: unknown }).calls);
		if (givenCalls === "invalid") return "invalid";
		const { calls: _c, ...noCalls } = base;
		const calls = givenCalls ?? this.#saved(id)?.grant.calls;
		const grant: PluginGrant = { ...noCalls, ...(kept ? { rights: kept } : {}), ...(calls?.length ? { calls } : {}) };
		const asked = new Set(m.views ?? []);
		if (ACCESS_LEVELS.indexOf(grant.level) > ACCESS_LEVELS.indexOf(m.access)) return "invalid";
		if ((grant.views.read && !asked.has("read")) || (grant.views.edit !== false && !asked.has("edit")) || (grant.views.create && !asked.has("create"))) return "invalid";
		// Page in an app tab: `page` true / false from the consent screen; absent: the previous choice stays.
		if (input.page !== undefined && typeof input.page !== "boolean") return "invalid";
		if (input.page === true && !m.page) return "invalid";
		const before = this.#saved(id)?.page;
		const page = input.page === true ? pageKey(m) : input.page === false ? undefined : before;
		// Relay to tablets and phones: only on top of the page consent (same port); absent: the previous choice stays.
		if (input.pageLan !== undefined && typeof input.pageLan !== "boolean") return "invalid";
		if (input.pageLan === true && (page === undefined || page !== pageKey(m))) return "invalid";
		const lanBefore = this.#saved(id)?.pageLan;
		const pageLan = page === undefined ? undefined : input.pageLan === true ? page : input.pageLan === false ? undefined : lanBefore === page ? page : undefined;
		// Where it shows: kept only when it differs from the manifest (otherwise a later version may still move it).
		if (input.pageTab !== undefined && (!m.page || !isPageTab(input.pageTab))) return "invalid";
		const wantedTab = input.pageTab ?? this.#saved(id)?.pageTab;
		const pageTab = page !== undefined && wantedTab !== defaultTab(m) ? wantedTab : undefined;
		// Over the game: only when the player says so; absent: the previous choice stays.
		if (input.overlay !== undefined && typeof input.overlay !== "boolean") return "invalid";
		if (input.overlay === true && !m.overlay) return "invalid";
		const overlay = m.overlay !== undefined && (input.overlay ?? this.#saved(id)?.overlay) === true;
		// What it asks for now (the next version shows what is new); « never ask again » lasts until its files change.
		const askedNow: AskedRights = { access: m.access, rights: [...(m.rights ?? [])], external: Object.keys(externalCommands(m.commands)) };
		const noAsk = this.#saved(id)?.hash === e.fp.hash ? this.#saved(id)?.noAsk : undefined;
		const skipUpdate = this.#saved(id)?.skipUpdate;
		this.o.settings.plugins = {
			...this.o.settings.plugins,
			[id]: {
				enabled: true,
				hash: e.fp.hash,
				grant,
				...(page !== undefined ? { page } : {}),
				...(pageLan !== undefined ? { pageLan } : {}),
				...(pageTab !== undefined ? { pageTab } : {}),
				...(overlay ? { overlay } : {}),
				asked: askedNow,
				...(noAsk?.length ? { noAsk } : {}),
				version: m.version,
				...(skipUpdate ? { skipUpdate } : {}),
			},
		};
		this.o.save();
		e.crashes = [];
		this.o.onEvent?.(e.proc ? "plugin_rights_changed" : "plugin_enabled", id, { level: grant.level });
		// Déjà en marche : les nouveaux droits s'appliquent tout de suite à son jeton (un niveau baissé compte aussitôt).
		if (e.proc) {
			this.o.access.regrantPlugin(id, grant);
			// Ses flux d'événements gardaient les anciens droits : fermés, ils se rouvrent avec les nouveaux.
			this.o.closeStreams?.(`plugin:${id}`);
		}
		else this.#launch(id, e);
		return this.#info(id, e);
	}

	/** Lance un plugin activé (après un arrêt ou un échec). */
	async start(id: string): Promise<PluginInfo | "unknown" | "not_enabled" | "changed" | "invalid"> {
		if (!this.#entries.has(id)) return "unknown";
		const e = this.#readOne(id);
		const state = this.#state(id, e);
		if (state === "invalid") return "invalid";
		if (state === "changed") return "changed";
		if (state === "new" || state === "disabled") return "not_enabled";
		if (!e.proc) {
			e.crashes = [];
			this.#launch(id, e);
		}
		return this.#info(id, e);
	}

	/** Arrête le processus (et ses enfants) et révoque son jeton ; il reste activé (relancé au prochain démarrage). */
	async stop(id: string): Promise<PluginInfo | "unknown"> {
		const e = this.#entries.get(id);
		if (!e) return "unknown";
		clearTimeout(e.restart);
		e.restart = undefined;
		if (e.proc) {
			e.intentional = true;
			const exited = e.exited;
			// Processus déjà sorti : son numéro a pu être donné à un autre programme, ne rien tuer.
			if (e.proc.pid && e.proc.exitCode === null && e.proc.signalCode === null) await killTree(e.proc.pid);
			await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))]);
		}
		this.#revoke(id);
		if (e.run !== "failed") e.run = "stopped";
		return this.#info(id, e);
	}

	async restart(id: string): Promise<PluginInfo | "unknown" | "not_enabled" | "changed" | "invalid"> {
		const r = await this.stop(id);
		if (r === "unknown") return r;
		return this.start(id);
	}

	/** Arrête le plugin et ne le lance plus. */
	async disable(id: string): Promise<PluginInfo | "unknown"> {
		const r = await this.stop(id);
		if (r === "unknown") return r;
		const saved = this.#saved(id);
		if (saved) {
			this.o.settings.plugins = { ...this.o.settings.plugins, [id]: { ...saved, enabled: false } };
			this.o.save();
			this.o.onEvent?.("plugin_disabled", id);
		}
		return this.get(id) ?? "unknown";
	}

	/** Démarrage de l'appli : relit le dossier et lance les plugins activés dont les fichiers n'ont pas changé. */
	async startEnabled(): Promise<void> {
		this.scan();
		for (const [id, e] of this.#entries) {
			if (this.#state(id, e) !== "stopped" || e.proc) continue;
			e.crashes = [];
			this.#launch(id, e);
		}
	}

	/** Fermeture de l'appli : tous les plugins arrêtés. */
	async close(): Promise<void> {
		await Promise.all([...this.#entries.keys()].map((id) => this.stop(id)));
	}

	#revoke(id: string): void {
		this.o.access.revokePlugin(id);
		this.o.closeStreams?.(`plugin:${id}`);
	}

	#line(e: Entry, stream: OutputLine["stream"], text: string): void {
		e.output.push({ at: new Date().toISOString(), stream, text: text.length > MAX_LINE ? `${text.slice(0, MAX_LINE)}…` : text });
		if (e.output.length > MAX_OUTPUT) e.output.splice(0, e.output.length - MAX_OUTPUT);
	}

	/**
	 * Fermeture brutale de l'appli (`process.on("exit")`, Ctrl+C, fenêtre fermée) : tue tout de suite, sans attendre.
	 */
	killAllSync(): void {
		for (const [id, e] of this.#entries) {
			const pid = e.proc?.pid;
			clearTimeout(e.restart);
			if (!pid || e.proc?.exitCode !== null || e.proc?.signalCode !== null) continue;
			e.intentional = true;
			if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
			else {
				try {
					process.kill(pid, "SIGKILL");
				} catch {
					/* déjà terminé */
				}
			}
			this.o.access.revokePlugin(id);
		}
	}

	#launch(id: string, e: Entry): void {
		clearTimeout(e.restart);
		e.restart = undefined;
		// Fichiers relus juste avant chaque lancement (relance après plantage comprise) : un plugin qui a changé
		// son propre code ne repart pas sans nouvelle confirmation.
		this.#readOne(id);
		if (this.#fileState(id, e) !== "ok") {
			this.#line(e, "app", "Fichiers modifiés ou invalides : pas lancé. / Files changed or invalid: not started.");
			return;
		}
		if (!e.read.ok || "error" in e.fp) return;
		const saved = this.#saved(id);
		if (!saved) return;
		const root = fs.realpathSync(this.#dirOf(id));
		const dataDir = path.join(root, "data");
		fs.mkdirSync(dataDir, { recursive: true });
		const page = e.read.manifest.page;
		const pagePort = page ? (page.port ?? (this.o.pickPagePort ?? pickPagePort)(this.#portsToAvoid(id))) : undefined;
		const token = this.o.access.issuePlugin(id, e.read.manifest.name, saved.grant);
		const env: Record<string, string> = {};
		for (const [k, v] of Object.entries(process.env)) if (v !== undefined && KEPT_ENV.includes(k.toUpperCase())) env[k] = v;
		Object.assign(env, {
			SC_TELEMETRY_URL: this.o.apiUrl(),
			SC_TELEMETRY_TOKEN: token,
			SC_TELEMETRY_PLUGIN_DIR: root,
			SC_TELEMETRY_DATA_DIR: dataDir,
			...(this.o.lang ? { SC_TELEMETRY_LANG: this.o.lang() } : {}),
			...(pagePort !== undefined ? { SC_TELEMETRY_PAGE_PORT: String(pagePort) } : {}),
		});
		const c = e.read.command;
		const argv =
			c.kind === "node"
				? nodePluginArgs(nodeMajor(c.file), root, dataDir, c.script, c.args)
				: c.kind === "python"
					? [c.script, ...c.args]
					: c.args;
		e.intentional = false;
		e.startedAt = new Date().toISOString();
		e.announced = undefined;
		e.pagePort = pagePort;
		let proc: ChildProcess;
		try {
			proc = spawn(c.file, argv, { cwd: root, env, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
		} catch (err) {
			this.#line(e, "app", `Lancement impossible / Cannot start: ${(err as Error).message}`);
			this.#revoke(id);
			this.#crashed(id, e);
			return;
		}
		e.proc = proc;
		this.#line(e, "app", `Lancé / Started (pid ${proc.pid ?? "?"})`);
		this.o.onEvent?.("plugin_started", id);
		for (const [stream, src] of [["out", proc.stdout], ["err", proc.stderr]] as const) {
			let buf = "";
			src?.setEncoding("utf-8");
			src?.on("data", (chunk: string) => {
				buf += chunk;
				let i: number;
				while ((i = buf.indexOf("\n")) >= 0) {
					this.#line(e, stream, buf.slice(0, i).replace(/\r$/, ""));
					buf = buf.slice(i + 1);
				}
				if (buf.length > MAX_LINE * 4) {
					this.#line(e, stream, buf);
					buf = "";
				}
			});
			src?.on("end", () => {
				if (buf) this.#line(e, stream, buf);
				buf = "";
			});
		}
		e.exited = new Promise<void>((resolve) => {
			let done = false;
			const finish = (code: number | null, error?: Error) => {
				if (done) return;
				done = true;
				if (e.proc === proc) {
					e.proc = undefined;
					e.announced = undefined;
					e.pagePort = undefined;
					// Its request ends with the process that asked.
					e.request = undefined;
				}
				this.o.onExit?.(id);
				this.#revoke(id);
				if (error) this.#line(e, "app", `Erreur / Error: ${error.message}`);
				if (e.intentional) {
					this.#line(e, "app", "Arrêté / Stopped");
					e.run = "stopped";
					this.o.onEvent?.("plugin_stopped", id);
				} else if (code === 0 && !error) {
					this.#line(e, "app", "Terminé / Finished (code 0)");
					e.run = "stopped";
					this.o.onEvent?.("plugin_stopped", id);
				} else {
					this.#line(e, "app", `Sorti en erreur / Exited with an error (code ${code ?? "?"})`);
					this.o.onEvent?.("plugin_crashed", id, { code: code ?? -1 });
					this.#crashed(id, e);
				}
				resolve();
			};
			proc.on("error", (err) => finish(null, err));
			proc.on("close", (code) => finish(code));
		});
	}

	/** Ports a picked page port must not take: the app's, fixed page ports of plugins, pages of running plugins. */
	#portsToAvoid(id: string): Set<number> {
		const avoid = new Set<number>();
		const app = portOf(this.o.apiUrl());
		if (app !== undefined) avoid.add(app);
		for (const [o, x] of this.#entries) {
			if (x.read.ok && x.read.manifest.page?.port !== undefined) avoid.add(x.read.manifest.page.port);
			if (o !== id && x.proc && x.pagePort !== undefined) avoid.add(x.pagePort);
		}
		return avoid;
	}

	#crashed(id: string, e: Entry): void {
		const now = Date.now();
		e.crashes = [...e.crashes.filter((t) => now - t < CRASH_WINDOW_MS), now];
		if (e.crashes.length >= MAX_CRASHES) {
			e.run = "failed";
			this.#line(e, "app", "En échec : 3 erreurs en 1 minute, plus relancé. / Failed: 3 errors in 1 minute, not restarted.");
			return;
		}
		e.run = "stopped";
		e.restart = setTimeout(() => {
			e.restart = undefined;
			if (!e.proc && this.#state(id, e) === "stopped") this.#launch(id, e);
		}, this.o.restartDelayMs ?? 2000);
	}
}
