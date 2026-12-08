// SPDX-License-Identifier: MPL-2.0
// ⚙ Options › Game › « Game schema »: scan the installed game for a newer schema, save it for the next start,
// or go back to the previous / built-in one. PC only: the scan reads a file on this PC.
import fs from "node:fs";
import type { IncomingMessage } from "node:http";
import path from "node:path";
import protobuf from "protobufjs";
import { diffSchemas, sameSchema, type SchemaDiff } from "../../game/schema-diff.js";
import { flattenSchema, type FieldInfo } from "../../game/schema-fields.js";
import { extractDescriptorSet, readBuildManifest, ScanError, type BuildManifest } from "../../game/schema-scan.js";
import { loadSchema, PACKAGE } from "../../game/schema.js";
import type { WebSettings } from "../config.js";
import type { Route } from "../http.js";
import { NULL_JOURNAL, type JournalLike } from "../journal.js";
import type { SchemaChoice, SchemaMeta, SchemaStore } from "../schema-store.js";

const pcOnly = { status: 403, json: { error: "forbidden", reason: "pc_only" } } as const;
const badRequest = { status: 400, json: { error: "bad_request" } } as const;
const CHANNELS = ["live", "ptu"] as const;
type ChannelKey = (typeof CHANNELS)[number];
const CHANNEL_NAME: Record<ChannelKey, SchemaMeta["channel"]> = { live: "LIVE", ptu: "PTU" };
/** Usual install folder of the RSI Launcher. */
export const DEFAULT_ROOT = "C:\\Program Files\\Roberts Space Industries\\StarCitizen";
/** A folder on a network drive or a missing disk must not hang the window. */
const STAT_TIMEOUT_MS = 2000;
const MAX_FOLDER = 400;

export type FolderInfo = { path: string; found: boolean; size?: number; modified?: string };
export type ScanResult = { kind: "new" | "same" | "refused" | "notfound"; build?: BuildManifest; diff?: SchemaDiff };
export type ScanState = { state: "idle" | "running" | "done" | "failed"; read?: number; total?: number; result?: ScanResult; error?: string };

export type SchemaRoutesDeps = {
	store: SchemaStore;
	/** Schema loaded at startup. */
	choice: SchemaChoice;
	/** Schema the next start would load (same rules as at startup, read again now). */
	next: () => SchemaChoice;
	settings: WebSettings;
	save: () => void;
	isLocal: (req: IncomingMessage) => boolean;
	/** Paths used by raw items of the saved views (warning when a scan drops one). */
	rawPaths: () => string[];
	journal?: JournalLike;
	/** Install root for the default folders (tests). */
	defaultRoot?: string;
};

const exeOf = (folder: string) => path.join(folder, "Bin64", "StarCitizen.exe");

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
	return new Promise((resolve) => {
		const timer = setTimeout(() => resolve(fallback), ms);
		p.then(
			(v) => (clearTimeout(timer), resolve(v)),
			() => (clearTimeout(timer), resolve(fallback)),
		);
	});
}

/** Network folder (`\\server\share`, `//server/share`): never read, a lost server can block disk calls for long. */
const isNetwork = (folder: string) => /^[\\/]{2}/.test(folder);

/** Whether `folder` holds an installed game channel (exe + readable build manifest), with the exe size and date. */
async function folderInfo(folder: string): Promise<FolderInfo> {
	const missing: FolderInfo = { path: folder, found: false };
	if (isNetwork(folder)) return missing;
	const look = async (): Promise<FolderInfo> => {
		const exe = await fs.promises.stat(exeOf(folder));
		return exe.isFile() && readBuildManifest(folder) ? { path: folder, found: true, size: exe.size, modified: exe.mtime.toISOString() } : missing;
	};
	return withTimeout(look(), STAT_TIMEOUT_MS, missing);
}

function fieldsOf(file: string): Map<string, FieldInfo> {
	return flattenSchema(loadSchema(file));
}

function fieldsOfSet(set: Uint8Array): Map<string, FieldInfo> {
	const root = protobuf.Root.fromDescriptor(set);
	return flattenSchema({ root, type: (name) => root.lookupType(`${PACKAGE}.${name}`) });
}

export function schemaRoutes(deps: SchemaRoutesDeps): Route[] {
	const journal = deps.journal ?? NULL_JOURNAL;
	const root = deps.defaultRoot ?? DEFAULT_ROOT;
	let scan: ScanState = { state: "idle" };
	let starting = false;
	let abort: AbortController | undefined;
	/** Scanned schema waiting for « Use this schema ». */
	let pending: { set: Uint8Array; meta: SchemaMeta } | undefined;
	let inUse: Map<string, FieldInfo> | undefined;

	const folderOf = (c: ChannelKey) => deps.settings.schemaFolders?.[c] ?? path.join(root, CHANNEL_NAME[c]);
	const folders = async () => {
		const [live, ptu] = await Promise.all([folderInfo(folderOf("live")), folderInfo(folderOf("ptu"))]);
		return { live, ptu };
	};
	/** The next start would load another schema than the one loaded now (the file next to the exe always wins). */
	const pendingRestart = (next: SchemaChoice) => deps.choice.source !== "override" && (next.path !== deps.choice.path || next.meta?.scannedAt !== deps.choice.meta?.scannedAt);

	const view = async () => {
		const next = deps.next();
		// What the next start loads, as picked at startup (a damaged file falls back to the previous one).
		const saved = next.source === "scanned" ? next.meta : undefined;
		const previous = deps.store.previous()?.meta;
		return {
			source: deps.choice.source,
			builtin: deps.choice.builtin,
			...(deps.choice.meta ? { active: deps.choice.meta } : {}),
			...(saved ? { saved } : {}),
			...(previous ? { previous } : {}),
			...(deps.choice.notice ? { notice: deps.choice.notice } : {}),
			pendingRestart: pendingRestart(next),
			newPaths: deps.choice.meta?.added ?? [],
			folders: await folders(),
			defaultChannel: deps.settings.gamePassphrase?.lastChannel === "live" ? "live" : "ptu",
			scan,
		};
	};

	async function run(channel: ChannelKey, folder: string, signal: AbortSignal): Promise<void> {
		const exe = exeOf(folder);
		try {
			const build = readBuildManifest(folder) ?? undefined;
			const stat = await fs.promises.stat(exe);
			const set = await extractDescriptorSet(exe, { signal, onProgress: (p) => (scan = { state: "running", ...p }) });
			if (!set) {
				scan = { state: "done", result: { kind: "notfound", ...(build ? { build } : {}) } };
				return;
			}
			inUse ??= fieldsOf(deps.choice.path);
			const diff = diffSchemas(inUse, fieldsOfSet(set), { raw: deps.rawPaths() });
			const kind = diff.brokenUsed.length ? "refused" : sameSchema(diff) ? "same" : "new";
			if (kind === "new" && build)
				pending = {
					set,
					meta: {
						channel: CHANNEL_NAME[channel],
						changelist: build.changelist,
						version: build.version,
						scannedAt: new Date().toISOString(),
						exeSize: stat.size,
						exeMtime: stat.mtime.toISOString(),
						added: diff.added,
					},
				};
			scan = { state: "done", result: { kind, ...(build ? { build } : {}), diff } };
		} catch (e) {
			const code = e instanceof ScanError ? e.code : "unreadable";
			scan = code === "aborted" ? { state: "idle" } : { state: "failed", error: code };
		}
	}

	const guard =
		(handle: Route["handle"]): Route["handle"] =>
		async (ctx) =>
			deps.isLocal(ctx.req) ? handle(ctx) : pcOnly;

	return [
		{ method: "GET", path: "/api/v1/schema", handle: guard(async () => ({ status: 200, json: await view() })) },
		{
			method: "PUT",
			path: "/api/v1/schema/folders",
			handle: guard(async ({ body }) => {
				if (!body || typeof body !== "object" || Array.isArray(body)) return badRequest;
				const o = body as Record<string, unknown>;
				const next = { ...deps.settings.schemaFolders };
				for (const c of CHANNELS) {
					const v = o[c];
					if (v === undefined) continue;
					if (typeof v !== "string" || !v.trim() || v.length > MAX_FOLDER || !path.isAbsolute(v.trim()))
						return { status: 400, json: { error: "bad_folder" } };
					next[c] = path.normalize(v.trim());
				}
				deps.settings.schemaFolders = next;
				deps.save();
				return { status: 200, json: await folders() };
			}),
		},
		{
			method: "POST",
			path: "/api/v1/schema/scan",
			handle: guard(async ({ body }) => {
				const channel = (body as Record<string, unknown> | undefined)?.channel;
				if (!CHANNELS.includes(channel as ChannelKey)) return badRequest;
				if (scan.state === "running" || starting) return { status: 409, json: { error: "scan_busy" } };
				// Busy from now on: a second click during the folder check must not start a second scan.
				starting = true;
				const folder = folderOf(channel as ChannelKey);
				try {
					if (!(await folderInfo(folder)).found) return { status: 400, json: { error: "folder_not_found" } };
				} finally {
					starting = false;
				}
				pending = undefined;
				abort = new AbortController();
				scan = { state: "running", read: 0 };
				void run(channel as ChannelKey, folder, abort.signal);
				return { status: 202, json: scan };
			}),
		},
		{ method: "GET", path: "/api/v1/schema/scan", handle: guard(async () => ({ status: 200, json: scan })) },
		{
			method: "DELETE",
			path: "/api/v1/schema/scan",
			handle: guard(async () => {
				abort?.abort();
				return { status: 200, json: scan };
			}),
		},
		{
			method: "POST",
			path: "/api/v1/schema/apply",
			handle: guard(async () => {
				if (scan.state !== "done" || scan.result?.kind !== "new" || !pending) return { status: 409, json: { error: "nothing_to_apply" } };
				deps.store.save(pending.set, pending.meta);
				journal.audit("schema_applied", "app", { data: { channel: pending.meta.channel, build: pending.meta.changelist, added: pending.meta.added.length } });
				pending = undefined;
				return { status: 200, json: await view() };
			}),
		},
		{
			method: "POST",
			path: "/api/v1/schema/revert",
			handle: guard(async ({ body }) => {
				const to = (body as Record<string, unknown> | undefined)?.to;
				if (to !== "previous" && to !== "builtin") return badRequest;
				// Back to built-in: whenever the next start would load a scanned schema (saved, or a fallback to the previous one).
				if (to === "builtin" ? deps.next().source !== "scanned" : !deps.store.previous()) return { status: 409, json: { error: "nothing_to_revert" } };
				if (to === "builtin") deps.store.revertBuiltin();
				else deps.store.revertPrevious();
				journal.audit("schema_reverted", "app", { data: { to } });
				return { status: 200, json: await view() };
			}),
		},
	];
}
