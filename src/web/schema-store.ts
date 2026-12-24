// SPDX-License-Identifier: MPL-2.0
// Schemas scanned from the game, kept in the settings folder (`schema/`): the one to use (`current`) and the one
// before it (`previous`). The app picks its schema once, at startup; a change applies after a restart.
import fs from "node:fs";
import path from "node:path";
import { loadSchema, SERVICE } from "../game/schema.js";

export type SchemaMeta = {
	channel: "LIVE" | "PTU" | "OTHER";
	changelist: number;
	version: string;
	scannedAt: string;
	exeSize: number;
	exeMtime: string;
	/** Paths new in this schema compared with the one in use when it was scanned. */
	added: string[];
};
export type StoredSchema = { desc: string; meta: SchemaMeta };
export type SchemaSource = "override" | "scanned" | "builtin";
export type BuiltinInfo = { channel: string; changelist: number; version: string };
/** Game version of the built-in schema, as written everywhere in the app. Its only source is `schema-info.json`. */
export const gameVersion = (b: BuiltinInfo): string => (b.changelist ? `${b.version} ${b.channel} (build ${b.changelist})` : "?");
export type SchemaChoice = {
	/** File to load. */
	path: string;
	source: SchemaSource;
	/** Scanned schema in use. */
	meta?: SchemaMeta;
	builtin: BuiltinInfo;
	notice?: "fallback" | "older_than_app" | "override";
};

const SLOTS = ["current", "previous"] as const;
type Slot = (typeof SLOTS)[number];

function isMeta(x: unknown): x is SchemaMeta {
	const m = x as SchemaMeta;
	return (
		!!m &&
		["LIVE", "PTU", "OTHER"].includes(m.channel) &&
		Number.isInteger(m.changelist) &&
		typeof m.version === "string" &&
		typeof m.scannedAt === "string" &&
		Array.isArray(m.added)
	);
}

export class SchemaStore {
	constructor(readonly dir: string) {}

	#file(slot: Slot, ext: "desc" | "json"): string {
		return path.join(this.dir, `${slot}.${ext}`);
	}

	#read(slot: Slot): StoredSchema | null {
		const desc = this.#file(slot, "desc");
		try {
			const meta: unknown = JSON.parse(fs.readFileSync(this.#file(slot, "json"), "utf-8"));
			return fs.existsSync(desc) && isMeta(meta) ? { desc, meta } : null;
		} catch {
			return null;
		}
	}

	#write(file: string, data: Uint8Array | string): void {
		fs.mkdirSync(this.dir, { recursive: true });
		const tmp = `${file}.tmp`;
		fs.writeFileSync(tmp, data);
		fs.renameSync(tmp, file);
	}

	#move(from: Slot, to: Slot): void {
		for (const ext of ["desc", "json"] as const) {
			const src = this.#file(from, ext);
			if (fs.existsSync(src)) fs.renameSync(src, this.#file(to, ext));
			else fs.rmSync(this.#file(to, ext), { force: true });
		}
	}

	#clear(slot: Slot): void {
		for (const ext of ["desc", "json"] as const) fs.rmSync(this.#file(slot, ext), { force: true });
	}

	current(): StoredSchema | null {
		return this.#read("current");
	}

	previous(): StoredSchema | null {
		return this.#read("previous");
	}

	/** The new schema becomes current; the former current (if any) becomes previous. */
	save(set: Uint8Array, meta: SchemaMeta): void {
		fs.mkdirSync(this.dir, { recursive: true });
		if (this.current()) this.#move("current", "previous");
		this.#write(this.#file("current", "desc"), set);
		this.#write(this.#file("current", "json"), JSON.stringify(meta, null, 2));
	}

	/** Swaps current and previous (previous may be the built-in schema: no current then). */
	revertPrevious(): void {
		const tmp = "swap" as Slot;
		this.#move("current", tmp);
		this.#move("previous", "current");
		this.#move(tmp, "previous");
	}

	/**
	 * Back to the built-in schema; the scanned one is kept as previous. A `current.json` marker without a `.desc`
	 * tells the next start to load the built-in schema (not the previous one as a fallback).
	 */
	revertBuiltin(): void {
		// A damaged current file must not replace a good previous one (the one loaded as a fallback).
		const current = this.current();
		if (current && usable(current.desc)) this.#move("current", "previous");
		this.#clear("current");
		this.#write(this.#file("current", "json"), JSON.stringify({ builtin: true }));
	}

	/** The player chose the built-in schema (« back to the built-in schema »). */
	builtinChosen(): boolean {
		try {
			return JSON.parse(fs.readFileSync(this.#file("current", "json"), "utf-8"))?.builtin === true;
		} catch {
			return false;
		}
	}
}

/** Readable schema file with the game service, else the reason it is not. */
function usable(desc: string): boolean {
	try {
		return !!loadSchema(desc).root.lookupService(SERVICE);
	} catch {
		return false;
	}
}

/**
 * Schema to load at startup: the file next to the exe, then the scanned one (if readable and not older than the
 * built-in one), then the previous scanned one, then the built-in one.
 */
export function pickSchema(o: { builtinDesc: string; builtinInfo: string; overrideDesc?: string; store: SchemaStore; log: (m: string) => void }): SchemaChoice {
	let builtin: BuiltinInfo = { channel: "?", changelist: 0, version: "?" };
	try {
		const info = JSON.parse(fs.readFileSync(o.builtinInfo, "utf-8"));
		builtin = { channel: String(info.channel), changelist: Number(info.changelist) || 0, version: String(info.version) };
	} catch {
		/* no info: any scanned schema counts as newer */
	}
	if (o.overrideDesc && usable(o.overrideDesc)) return { path: o.overrideDesc, source: "override", builtin, notice: "override" };
	if (o.store.builtinChosen()) return { path: o.builtinDesc, source: "builtin", builtin };
	let notice: SchemaChoice["notice"];
	const candidates: [StoredSchema | null, boolean][] = [
		[o.store.current(), false],
		[o.store.previous(), true],
	];
	for (const [stored, isPrevious] of candidates) {
		if (!stored) continue;
		if (stored.meta.changelist < builtin.changelist) {
			notice ??= "older_than_app";
			continue;
		}
		if (!usable(stored.desc)) {
			o.log(`Schéma scanné illisible, ignoré / Scanned schema unreadable, skipped: ${path.basename(stored.desc)}`);
			notice = "fallback";
			continue;
		}
		return { path: stored.desc, source: "scanned", meta: stored.meta, builtin, ...(isPrevious || notice === "fallback" ? { notice: "fallback" as const } : {}) };
	}
	return { path: o.builtinDesc, source: "builtin", builtin, ...(notice ? { notice } : {}) };
}
