// SPDX-License-Identifier: MPL-2.0
import type { FieldInfo } from "./schema-fields.js";
import { USED_PATHS } from "./used-paths.js";

export type SchemaChange = { path: string; what: "type" | "number" | "enum"; added?: string[]; removed?: string[] };
export type SchemaDiff = {
	/** New paths; a new message lists only itself, not its fields. */
	added: string[];
	/** Paths gone; a removed message lists only itself. */
	removed: string[];
	changed: SchemaChange[];
	/** Paths the app reads that are gone or changed type / number: the schema must be refused. */
	brokenUsed: string[];
	/** Paths of raw view items that are gone or changed type: a warning only. */
	lostRaw: string[];
};

const parentOf = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf(".")));
const sorted = (a: Iterable<string>) => [...a].sort();

/** What changes from `before` to `after` (both from `flattenSchema`). */
export function diffSchemas(
	before: Map<string, FieldInfo>,
	after: Map<string, FieldInfo>,
	opts: { used?: readonly string[]; raw?: readonly string[] } = {},
): SchemaDiff {
	// Only the top of a new or removed branch: its parent is not new (resp. removed) itself.
	const onlyIn = (p: string, side: Map<string, FieldInfo>, other: Map<string, FieldInfo>) => side.has(p) && !other.has(p);
	const added = sorted([...after.keys()].filter((p) => onlyIn(p, after, before) && !onlyIn(parentOf(p), after, before)));
	const removed = sorted([...before.keys()].filter((p) => onlyIn(p, before, after) && !onlyIn(parentOf(p), before, after)));
	const changed: SchemaChange[] = [];
	const retyped = new Set<string>();
	const renumbered = new Set<string>();
	for (const [path, old] of before) {
		const now = after.get(path);
		if (!now) continue;
		if (old.type !== now.type || old.kind !== now.kind || !!old.repeated !== !!now.repeated || !!old.map !== !!now.map) {
			changed.push({ path, what: "type" });
			retyped.add(path);
		} else if (old.id !== now.id) {
			changed.push({ path, what: "number" });
			renumbered.add(path);
		} else if (old.kind === "enum") {
			const was = old.enumValues ?? [];
			const is = now.enumValues ?? [];
			const plus = is.filter((v) => !was.includes(v));
			const minus = was.filter((v) => !is.includes(v));
			if (plus.length || minus.length) changed.push({ path, what: "enum", added: plus, removed: minus });
		}
	}
	changed.sort((a, b) => a.path.localeCompare(b.path));
	const broken = (p: string) => before.has(p) && (!after.has(p) || retyped.has(p) || renumbered.has(p));
	return {
		added,
		removed,
		changed,
		brokenUsed: sorted(new Set((opts.used ?? USED_PATHS).filter(broken))),
		lostRaw: sorted(new Set((opts.raw ?? []).filter((p) => before.has(p) && (!after.has(p) || retyped.has(p))))),
	};
}

/** No difference at all. */
export function sameSchema(d: SchemaDiff): boolean {
	return !d.added.length && !d.removed.length && !d.changed.length;
}
