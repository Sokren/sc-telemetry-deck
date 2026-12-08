// SPDX-License-Identifier: MPL-2.0
import protobuf from "protobufjs";
import { PACKAGE, type GameSchema } from "./schema.js";
import { isOptional } from "./schema-tree.js";

/** One field of the game schema, addressed by its dotted path from `TelemetryStreamResponse`. */
export type FieldInfo = {
	/** Field number on the wire. */
	id: number;
	/** Scalar type name, or short name of the enum / message. */
	type: string;
	kind: "scalar" | "enum" | "message";
	repeated?: true;
	optional?: true;
	map?: true;
	/** Enum value names, in declaration order. */
	enumValues?: string[];
	/** proto3 value when a plain field is not sent (absent for messages, lists and `optional`). */
	default?: boolean | number | string;
};

const shortName = (t: protobuf.ReflectionObject) => t.fullName.replace(/^\./, "").replace(`${PACKAGE}.`, "");

function walk(type: protobuf.Type, prefix: string, open: Set<string>, out: Map<string, FieldInfo>): void {
	for (const f of type.fieldsArray) {
		f.resolve();
		const path = prefix ? `${prefix}.${f.name}` : f.name;
		const info: FieldInfo = { id: f.id, type: f.type, kind: "scalar" };
		if (f.repeated) info.repeated = true;
		if (f instanceof protobuf.MapField) info.map = true;
		if (isOptional(f)) info.optional = true;
		const r = f.resolvedType;
		const plain = !info.repeated && !info.map && !info.optional;
		if (r instanceof protobuf.Enum) {
			info.kind = "enum";
			info.type = shortName(r);
			info.enumValues = Object.keys(r.values);
			const zero = Object.entries(r.values).find(([, v]) => v === 0)?.[0];
			if (zero !== undefined && plain) info.default = zero;
		} else if (r instanceof protobuf.Type) {
			info.kind = "message";
			info.type = shortName(r);
		} else if (plain) {
			info.default = f.type === "bool" ? false : f.type === "string" || f.type === "bytes" ? "" : 0;
		}
		out.set(path, info);
		if (r instanceof protobuf.Type && !info.map && !open.has(r.fullName)) walk(r, path, new Set([...open, r.fullName]), out);
	}
}

/** Every field of the stream, messages included; a type already open higher up is not walked again (loops). */
export function flattenSchema(schema: GameSchema): Map<string, FieldInfo> {
	const root = schema.type("TelemetryStreamResponse");
	const out = new Map<string, FieldInfo>();
	walk(root, "", new Set([root.fullName]), out);
	return out;
}
