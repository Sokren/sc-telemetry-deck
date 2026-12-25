// SPDX-License-Identifier: MPL-2.0
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ACCESS_LEVELS, type AccessLevel } from "../access.js";
import { isCustomRight } from "../rights.js";
import { validPluginId } from "./plugin-id.js";
import { GITHUB_REPO } from "./updates.js";

/**
 * Lecture d'un plugin : `plugins/<dossier>/plugin.json` décrit un programme séparé que l'appli lance **sans shell**.
 * L'exécutable est `node` (avec un script du dossier), `python` (idem) ou un `.exe` du dossier ; tout chemin qui sort
 * du dossier (`..`, chemin absolu, lien) est refusé avec une raison.
 */

export const VIEW_RIGHTS = ["read", "edit", "create"] as const;
export type ViewRight = (typeof VIEW_RIGHTS)[number];

export type PluginManifest = {
	name: string;
	version: string;
	author?: string;
	description?: string;
	access: AccessLevel;
	/** Droits demandés sur les vues. */
	views?: ViewRight[];
	/** Droits demandés un par un (clés de `can`) ; le joueur en accorde une partie. Absent = droits du niveau. */
	rights?: string[];
	/** Version minimale du contrat d'API. */
	contract?: string;
	/**
	 * Its own web page on this PC (`http://127.0.0.1:<port>/`), shown in an app tab if the player accepts. Without
	 * `port`, the app picks a free one at each launch (`SC_TELEMETRY_PAGE_PORT`). `tab: "settings"`: a page only used
	 * to set the plugin up, shown in the shared « Plugin settings » tab instead of a tab of its own.
	 */
	page?: { port?: number; tab?: "settings" };
	/**
	 * A see-through page made to be shown over the game or in OBS, that the plugin serves itself on this PC
	 * (`http://127.0.0.1:<port><path>`); `width` × `height`: the size it is drawn for.
	 */
	overlay?: { port: number; path: string; width: number; height: number };
	/** Commands its page may send (`_sct/cmd`): checked by the app before they reach the plugin; none other exists. */
	commands?: Record<string, PageCommandSpec>;
	/** Where its new versions are published (a public GitHub repository, `owner/name`): the app shows them. */
	updates?: { github: string };
};

/** Simple argument types; a trailing « ? » makes the argument optional. */
export const COMMAND_ARG_TYPES = ["string", "number", "integer", "boolean"] as const;
export type CommandArgType = (typeof COMMAND_ARG_TYPES)[number] | `${(typeof COMMAND_ARG_TYPES)[number]}?`;
/**
 * A declared command: its arguments; `external`: other tools may also call it (`POST /api/v1/plugins/{id}/call/…`),
 * not only its page; `description`: one line shown to the player as is (120 characters at most).
 */
export type PageCommandSpec = { args: Record<string, CommandArgType>; external?: true; description?: string };
/** Limits of the manifest, shown in the guide (`examples/plugins/GUIDE.*.md`): keep both in step. */
export const MAX_NAME = 40;
export const MAX_AUTHOR = 40;
export const MAX_DESCRIPTION = 200;
export const MAX_COMMAND_DESCRIPTION = 120;
const MAX_COMMANDS = 50;
const MAX_COMMAND_ARGS = 10;

/** Only the commands other tools may call (empty when none). */
export function externalCommands(commands: Record<string, PageCommandSpec> | undefined): Record<string, PageCommandSpec> {
	return Object.fromEntries(Object.entries(commands ?? {}).filter(([, c]) => c.external === true));
}
const COMMAND_NAME = /^[a-z][a-z0-9_.-]{0,39}$/;
const ARG_NAME = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;
/** A name usable as an object key (never `constructor`, `toString`…). */
const plainKey = (k: string) => !(k in Object.prototype);

/** Commande à lancer : exécutable, script du dossier (node, python) et arguments, jamais une ligne de commande. */
export type PluginCommand = { kind: "node" | "python"; file: string; script: string; args: string[] } | { kind: "file"; file: string; args: string[] };

export type PluginRead = { ok: true; id: string; manifest: PluginManifest; command: PluginCommand } | ({ ok: false; id: string } & PluginProblem);

export type PluginInvalidReason =
	| "folder_name"
	| "manifest_unreadable"
	| "manifest_invalid"
	| "exec_invalid"
	| "exec_outside"
	| "exec_type"
	| "exec_missing"
	| "script_missing"
	| "script_outside"
	| "node_missing"
	| "python_missing"
	| "contract_too_new"
	| "path_invalid"
	/** Two copies of the same plugin in the plugins folder (two versions unzipped side by side…). */
	| "duplicate";

/**
 * Why a plugin cannot run: a reason code (the app's translated message) and one line of detail for the plugin's log:
 * the field, the value found and the limit broken. Detail is English, like the other technical logs.
 */
export type PluginProblem = { reason: PluginInvalidReason; detail: string };

/** Où trouver les interpréteurs (le node de l'appli, ou ceux du PATH). */
export type ExecFinder = { node: () => string | undefined; python: () => string | undefined };

export { PLUGIN_ID, validPluginId } from "./plugin-id.js";
const VERSION = /^[0-9A-Za-z.+-]{1,20}$/;
/** One slash first, never two (`//host` would be another address). */
const OVERLAY_PATH = /^\/(?!\/)[A-Za-z0-9/_.-]{0,99}$/;
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
/** Caractères d'une ligne de commande : jamais dans `exec` (le lancement se fait sans shell, mais on refuse net). */
const SHELL_CHARS = /[&|;<>^"%`$\n\r\0]/;
const MAX_ARGS = 20;
const MAX_ARG = 200;
const MAX_FILES = 5000;
const MAX_BYTES = 100 * 1024 * 1024;

const invalid = (detail: string): PluginProblem => ({ reason: "manifest_invalid", detail });
const isProblem = (x: unknown): x is PluginProblem => !!x && typeof x === "object" && "reason" in x && "detail" in x;
const obj = (x: unknown): Record<string, unknown> | undefined => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : undefined);
/** Valeur telle qu'on la montre dans un message (JSON), « missing » si absente. */
const shown = (v: unknown): string => (v === undefined ? "missing" : JSON.stringify(v));
const kindOf = (x: unknown): string => (x === null ? "null" : Array.isArray(x) ? "a list" : typeof x);
/** Texte d'un champ, borné en caractères ; sinon la raison du refus. */
function textField(value: unknown, field: string, max: number): string | PluginProblem {
	if (typeof value !== "string") return invalid(`${field}: must be a text, got ${kindOf(value)}`);
	const t = value.trim();
	if (!t) return invalid(`${field}: empty`);
	const n = [...t].length;
	return n > max ? invalid(`${field}: ${n} characters, maximum ${max}`) : t;
}

/** `a` est-il au moins `b` (versions x.y.z) ? */
export function versionAtLeast(a: string, b: string): boolean {
	const x = SEMVER.exec(a);
	const y = SEMVER.exec(b);
	if (!x || !y) return false;
	for (let i = 1; i <= 3; i++) if (Number(x[i]) !== Number(y[i])) return Number(x[i]) > Number(y[i]);
	return true;
}

/**
 * Chemin réel de `rel` s'il reste dans `dir` (liens résolus) ; `"outside"` sinon ; `"missing"` s'il n'existe pas ;
 * `"invalid"` pour un flux NTFS (`main.mjs:cache`, invisible pour l'empreinte) ou un fichier de `data/` (le plugin
 * y écrit : il pourrait changer son propre code sans changer l'empreinte).
 */
function inside(dir: string, rel: string): string | "outside" | "missing" | "invalid" {
	if (path.isAbsolute(rel) || /^[A-Za-z]:/.test(rel)) return "outside";
	if (rel.includes(":")) return "invalid";
	const target = path.resolve(dir, rel);
	const within = (p: string) => {
		const r = path.relative(dir, p);
		return r !== "" && !r.startsWith("..") && !path.isAbsolute(r);
	};
	if (!within(target)) return "outside";
	let real: string;
	try {
		real = fs.realpathSync(target);
	} catch {
		return "missing";
	}
	if (!within(real) || !fs.statSync(real).isFile()) return within(real) ? "missing" : "outside";
	if (path.relative(dir, real).split(path.sep)[0].toLowerCase() === "data") return "invalid";
	return real;
}

function parseCommands(raw: unknown): Record<string, PageCommandSpec> | PluginProblem {
	const o = obj(raw);
	if (!o) return invalid(`commands: must be an object, got ${kindOf(raw)}`);
	if (Object.keys(o).length > MAX_COMMANDS) return invalid(`commands: ${Object.keys(o).length} commands, maximum ${MAX_COMMANDS}`);
	const out: Record<string, PageCommandSpec> = {};
	for (const [name, spec] of Object.entries(o)) {
		const at = `commands.${name}`;
		if (!COMMAND_NAME.test(name) || !plainKey(name)) return invalid(`commands."${name}": the name must be 1 to 40 characters, lowercase letters, digits, "_", "." or "-", starting with a letter`);
		const c = obj(spec);
		if (!c) return invalid(`${at}: must be an object such as { "args": {} }, got ${kindOf(spec)}`);
		const unknown = Object.keys(c).find((k) => k !== "args" && k !== "external" && k !== "description");
		if (unknown !== undefined) return invalid(`${at}: unknown key "${unknown}" (allowed: args, external, description)`);
		if (c.external !== undefined && c.external !== true) return invalid(`${at}.external: must be true, or left out`);
		let description: string | undefined;
		if (c.description !== undefined) {
			if (typeof c.description !== "string") return invalid(`${at}.description: must be a text, got ${kindOf(c.description)}`);
			const d = c.description.trim();
			if (!d) return invalid(`${at}.description: empty (remove the key, or write one line)`);
			if (/[\r\n]/.test(d)) return invalid(`${at}.description: must be one line (no line break)`);
			if ([...d].length > MAX_COMMAND_DESCRIPTION) return invalid(`${at}.description: ${[...d].length} characters, maximum ${MAX_COMMAND_DESCRIPTION}`);
			description = d;
		}
		const args = c.args === undefined ? {} : obj(c.args);
		if (!args) return invalid(`${at}.args: must be an object such as { "name": "string" }, got ${kindOf(c.args)}`);
		if (Object.keys(args).length > MAX_COMMAND_ARGS) return invalid(`${at}.args: ${Object.keys(args).length} arguments, maximum ${MAX_COMMAND_ARGS}`);
		const typed: Record<string, CommandArgType> = {};
		for (const [a, t] of Object.entries(args)) {
			if (!ARG_NAME.test(a) || !plainKey(a)) return invalid(`${at}.args."${a}": the name must be 1 to 32 characters, letters, digits or "_", starting with a letter`);
			if (typeof t !== "string" || !(COMMAND_ARG_TYPES as readonly string[]).includes(t.replace(/\?$/, ""))) return invalid(`${at}.args.${a}: ${shown(t)} is not one of ${COMMAND_ARG_TYPES.join(", ")} (add "?" to make it optional)`);
			typed[a] = t as CommandArgType;
		}
		out[name] = { args: typed, ...(c.external === true ? { external: true as const } : {}), ...(description ? { description } : {}) };
	}
	return out;
}

function parseManifest(raw: unknown, contract: string, appPort?: number): PluginManifest | PluginProblem {
	const o = obj(raw);
	if (!o) return invalid(`plugin.json: must be a JSON object, got ${kindOf(raw)}`);
	const name = textField(o.name, "name", MAX_NAME);
	if (isProblem(name)) return name;
	if (typeof o.version !== "string" || !VERSION.test(o.version)) return invalid(`version: ${shown(o.version)} must be x.y.z (letters, digits, ".", "+" or "-", 20 characters at most)`);
	if (!(ACCESS_LEVELS as readonly unknown[]).includes(o.access)) return invalid(`access: ${shown(o.access)} must be one of ${ACCESS_LEVELS.join(", ")}`);
	const m: PluginManifest = { name, version: o.version, access: o.access as AccessLevel };
	if (o.author !== undefined) {
		const author = textField(o.author, "author", MAX_AUTHOR);
		if (isProblem(author)) return author;
		m.author = author;
	}
	if (o.description !== undefined) {
		const description = textField(o.description, "description", MAX_DESCRIPTION);
		if (isProblem(description)) return description;
		m.description = description;
	}
	if (o.views !== undefined) {
		if (!Array.isArray(o.views)) return invalid(`views: must be a list (${VIEW_RIGHTS.join(", ")}), got ${kindOf(o.views)}`);
		const bad = o.views.find((v) => !(VIEW_RIGHTS as readonly unknown[]).includes(v));
		if (bad !== undefined) return invalid(`views: ${shown(bad)} is not one of ${VIEW_RIGHTS.join(", ")}`);
		m.views = [...new Set(o.views as ViewRight[])];
	}
	if (o.rights !== undefined) {
		if (!Array.isArray(o.rights)) return invalid(`rights: must be a list of right keys, got ${kindOf(o.rights)}`);
		const bad = o.rights.find((r) => typeof r !== "string" || !isCustomRight(r));
		if (bad !== undefined) return invalid(`rights: ${shown(bad)} is not a known right (a key of "can", e.g. "read.status" or "actions.spaceship_power")`);
		m.rights = [...new Set(o.rights as string[])];
	}
	if (o.contract !== undefined) {
		if (typeof o.contract !== "string" || !SEMVER.test(o.contract)) return invalid(`contract: ${shown(o.contract)} must be x.y.z`);
		if (!versionAtLeast(contract, o.contract)) return { reason: "contract_too_new", detail: `contract: the plugin needs API contract ${o.contract} or newer, this app provides ${contract}` };
		m.contract = o.contract;
	}
	if (o.page !== undefined) {
		const page = obj(o.page);
		if (!page) return invalid(`page: must be an object such as {} or { "port": number }, got ${kindOf(o.page)}`);
		// No port: the app picks one. Otherwise a registered port (not a system one), never the app's own port.
		if (!("port" in page)) m.page = {};
		else {
			const port = page.port;
			if (!Number.isInteger(port) || (port as number) < 1024 || (port as number) > 65535) return invalid(`page.port: ${shown(port)} must be a whole number from 1024 to 65535`);
			if (port === appPort) return invalid(`page.port: ${port} is the port the app itself uses: choose another one, or leave "port" out`);
			m.page = { port: port as number };
		}
		if (page.tab !== undefined) {
			if (page.tab !== "settings") return invalid(`page.tab: ${shown(page.tab)} must be "settings", or left out (a tab of its own)`);
			m.page.tab = "settings";
		}
	}
	if (o.overlay !== undefined) {
		const v = obj(o.overlay);
		if (!v) return invalid(`overlay: must be { "port": number, "path": "/…", "width": number, "height": number }, got ${kindOf(o.overlay)}`);
		const extra = Object.keys(v).find((k) => !["port", "path", "width", "height"].includes(k));
		if (extra !== undefined) return invalid(`overlay: unknown key "${extra}" (allowed: port, path, width, height)`);
		if (!Number.isInteger(v.port) || (v.port as number) < 1024 || (v.port as number) > 65535) return invalid(`overlay.port: ${shown(v.port)} must be a whole number from 1024 to 65535`);
		if (v.port === appPort) return invalid(`overlay.port: ${v.port} is the port the app itself uses: choose another one`);
		if (typeof v.path !== "string" || !OVERLAY_PATH.test(v.path)) return invalid(`overlay.path: ${shown(v.path)} must start with "/" (letters, digits, "/", "_", "-", ".", 100 characters at most)`);
		const size = (["width", "height"] as const).find((k) => !Number.isInteger(v[k]) || (v[k] as number) < 50 || (v[k] as number) > 2000);
		if (size) return invalid(`overlay.${size}: ${shown(v[size])} must be a whole number from 50 to 2000`);
		m.overlay = { port: v.port as number, path: v.path, width: v.width as number, height: v.height as number };
	}
	if (o.commands !== undefined) {
		const commands = parseCommands(o.commands);
		if (isProblem(commands)) return commands;
		// Only a page sends page commands; a plugin without a page may only declare commands for other tools.
		const own = m.page ? undefined : Object.entries(commands).find(([, c]) => c.external !== true)?.[0];
		if (own !== undefined) return invalid(`commands.${own}: without "page", only commands with "external": true are allowed (only a page sends the others)`);
		m.commands = commands;
	}
	if (o.updates !== undefined) {
		const u = obj(o.updates);
		if (!u) return invalid(`updates: must be { "github": "owner/repository" }, got ${kindOf(o.updates)}`);
		const extra = Object.keys(u).find((k) => k !== "github");
		if (extra !== undefined) return invalid(`updates: unknown key "${extra}" (only "github" is allowed)`);
		if (typeof u.github !== "string" || !GITHUB_REPO.test(u.github)) return invalid(`updates.github: ${shown(u.github)} must be "owner/repository" of a public GitHub repository`);
		m.updates = { github: u.github };
	}
	return m;
}

/** Lit et vérifie un plugin (manifeste, commande) sans rien lancer. */
export function readPlugin(dir: string, opts: { finder: ExecFinder; contract: string; appPort?: number }): PluginRead {
	const id = path.basename(dir);
	const fail = (reason: PluginInvalidReason, detail: string): PluginRead => ({ ok: false, id, reason, detail });
	if (!validPluginId(id)) return fail("folder_name", `folder "${id}": use letters, digits, "-" or "_" only (64 characters at most), and no reserved JavaScript name`);
	let raw: unknown;
	try {
		raw = JSON.parse(fs.readFileSync(path.join(dir, "plugin.json"), "utf-8"));
	} catch (err) {
		const e = err as NodeJS.ErrnoException;
		const detail = e.code === "ENOENT" ? "plugin.json: not found in the folder" : err instanceof SyntaxError ? `plugin.json: not valid JSON (${e.message})` : `plugin.json: cannot be read (${e.code ?? e.message})`;
		return fail("manifest_unreadable", detail);
	}
	const manifest = parseManifest(raw, opts.contract, opts.appPort);
	if (isProblem(manifest)) return fail(manifest.reason, manifest.detail);
	const run = obj(obj(raw)?.run);
	const exec = run?.exec;
	const args = run?.args ?? [];
	if (exec === undefined) return fail("manifest_invalid", "run.exec: missing");
	if (typeof exec !== "string" || !exec.trim()) return fail("manifest_invalid", `run.exec: ${shown(exec)} must be "node", "python" or an .exe of the folder`);
	if (!Array.isArray(args)) return fail("manifest_invalid", `run.args: must be a list of text, got ${kindOf(args)}`);
	if (args.length > MAX_ARGS) return fail("manifest_invalid", `run.args: ${args.length} entries, maximum ${MAX_ARGS}`);
	const badArg = args.findIndex((a) => typeof a !== "string" || a.length > MAX_ARG || a.includes("\0"));
	if (badArg !== -1) return fail("manifest_invalid", `run.args[${badArg}]: must be text of ${MAX_ARG} characters at most, without NUL`);
	const shell = SHELL_CHARS.exec(exec);
	if (shell) return fail("exec_invalid", `run.exec: contains ${JSON.stringify(shell[0])}: give the program only, its arguments go in run.args (no command line)`);

	const root = fs.realpathSync(dir);
	const forbidden = (rel: string) => `${JSON.stringify(rel)} is not allowed here (a ":" in the name, or a file of data/, the plugin's own storage)`;
	if (exec === "node" || exec === "python") {
		const first = args[0];
		if (first === undefined) return fail("script_missing", `run.args[0]: the script of the folder must come first (e.g. "main.mjs"): missing`);
		if (first.startsWith("-")) return fail("script_missing", `run.args[0]: the script of the folder must come first (e.g. "main.mjs"), found the option ${JSON.stringify(first)}`);
		const script = inside(root, first);
		if (script === "outside") return fail("script_outside", `run.args[0]: ${JSON.stringify(first)} leaves the plugin folder (absolute path or "..")`);
		if (script === "invalid") return fail("path_invalid", `run.args[0]: ${forbidden(first)}`);
		if (script === "missing") return fail("script_missing", `run.args[0]: ${JSON.stringify(first)} not found in the plugin folder`);
		const file = exec === "node" ? opts.finder.node() : opts.finder.python();
		if (!file) return fail(exec === "node" ? "node_missing" : "python_missing", `${exec}: no ${exec === "node" ? "Node.js" : "Python"} found (the app could not locate one)`);
		return { ok: true, id, manifest, command: { kind: exec, file, script, args: args.slice(1) } };
	}
	if (path.isAbsolute(exec) || /^[A-Za-z]:/.test(exec) || path.relative(root, path.resolve(root, exec)).startsWith("..")) return fail("exec_outside", `run.exec: ${JSON.stringify(exec)} leaves the plugin folder (absolute path or "..")`);
	if (exec.includes(":")) return fail("path_invalid", `run.exec: ${forbidden(exec)}`);
	// Sans shell, Windows ne lance que des .exe (un .cmd ou .bat passerait par cmd.exe).
	if (process.platform === "win32" && path.extname(exec).toLowerCase() !== ".exe") return fail("exec_type", `run.exec: ${JSON.stringify(exec)} must be an .exe on Windows (.cmd and .bat go through a shell and are refused), or "node" / "python" with a script`);
	const file = inside(root, exec);
	if (file === "outside") return fail("exec_outside", `run.exec: ${JSON.stringify(exec)} leaves the plugin folder (absolute path or "..")`);
	if (file === "invalid") return fail("path_invalid", `run.exec: ${forbidden(exec)}`);
	if (file === "missing") return fail("exec_missing", `run.exec: ${JSON.stringify(exec)} not found in the plugin folder`);
	return { ok: true, id, manifest, command: { kind: "file", file, args } };
}

/** Why the folder cannot be fingerprinted, in words for the log. */
const FINGERPRINT_DETAIL = {
	symlink: "a symbolic link or a junction is inside the folder: not allowed (it could change the code without changing the fingerprint)",
	too_big: `more than ${MAX_FILES} files or ${MAX_BYTES / 1024 / 1024} MB (data/ not counted)`,
	unreadable: "a file or a folder of the plugin cannot be read",
} as const;
export type FingerprintError = keyof typeof FINGERPRINT_DETAIL;

/**
 * Empreinte SHA-256 de tous les fichiers du plugin (chemins + contenus), hors dossier `data/` (où le plugin écrit).
 * Un lien (symbolique, jonction) dans le dossier est refusé : il pourrait faire changer le code sans changer l'empreinte.
 */
export function fingerprint(dir: string): { hash: string; files: number } | { error: FingerprintError; detail: string } {
	const entries: string[] = [];
	let bytes = 0;
	const walk = (rel: string): FingerprintError | undefined => {
		for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
			const r = rel ? `${rel}/${e.name}` : e.name;
			if (!rel && e.name === "data" && e.isDirectory()) continue;
			if (e.isSymbolicLink()) return "symlink";
			if (e.isDirectory()) {
				const bad = walk(r);
				if (bad) return bad;
			} else if (e.isFile()) {
				const content = fs.readFileSync(path.join(dir, r));
				bytes += content.length;
				if (entries.length >= MAX_FILES || bytes > MAX_BYTES) return "too_big";
				entries.push(`${r}\0${crypto.createHash("sha256").update(content).digest("hex")}`);
			}
		}
		return undefined;
	};
	try {
		const bad = walk("");
		if (bad) return { error: bad, detail: FINGERPRINT_DETAIL[bad] };
	} catch {
		return { error: "unreadable", detail: FINGERPRINT_DETAIL.unreadable };
	}
	entries.sort();
	return { hash: crypto.createHash("sha256").update(entries.join("\n")).digest("hex"), files: entries.length };
}
