// SPDX-License-Identifier: MPL-2.0
// Raw telemetry value at a schema path (`vehicle.state.lights_enabled`…), for « raw field » tiles: a field the app
// does not know yet can still be shown, with the proto3 rules (a plain field not sent = its default value).
import type { FieldInfo } from "../game/schema-fields.js";

export type RawValue = { state: "ok"; value: boolean | number | string | Record<string, unknown> } | { state: "missing" } | { state: "unknown" };
export type RawSection = { name: string; value: Record<string, unknown>; at: number };

/** A section older than this is no longer trusted (frames can hold only some sections). */
export const RAW_STALE_MS = 3000;
export const RAW_PATH = /^[a-z0-9_]+(\.[a-z0-9_]+){0,15}$/;
const MAX_RAW_PATH = 200;
/** A schema path a view or a request may name: lower-case segments, 1 to 16 of them, 200 characters at most. */
export const isRawPath = (x: unknown): x is string => typeof x === "string" && x.length <= MAX_RAW_PATH && RAW_PATH.test(x);

export function readRawValue(sections: RawSection[], fields: Map<string, FieldInfo>, path: string, now: number): RawValue {
	const field = fields.get(path);
	if (!field || field.repeated || field.map) return { state: "unknown" };
	const parts = path.split(".");
	const section = sections.find((s) => s.name === parts[0]);
	if (!section || now - section.at >= RAW_STALE_MS) return { state: "missing" };
	let node: unknown = section.value;
	for (let i = 1; i < parts.length; i++) {
		const next = (node as Record<string, unknown>)[parts[i]!];
		if (next !== undefined && next !== null) {
			node = next;
			continue;
		}
		// Only the leaf can fall back to its default; a parent message not sent tells nothing.
		if (i < parts.length - 1 || field.optional || field.default === undefined) return { state: "missing" };
		return { state: "ok", value: field.default };
	}
	if (node !== null && typeof node === "object" && !Array.isArray(node)) return { state: "ok", value: withDefaults(node as Record<string, unknown>, fields, path) };
	return { state: "ok", value: node as boolean | number | string };
}

/** A message as sent, plus the proto3 defaults of its plain fields (a gauge at 0 is sent as `{ max: 100 }`). */
function withDefaults(message: Record<string, unknown>, fields: Map<string, FieldInfo>, path: string): Record<string, unknown> {
	const out = { ...message };
	for (const [p, f] of fields) {
		if (!p.startsWith(`${path}.`)) continue;
		const name = p.slice(path.length + 1);
		if (name.includes(".") || f.optional || f.default === undefined || out[name] !== undefined) continue;
		out[name] = f.default;
	}
	return out;
}
