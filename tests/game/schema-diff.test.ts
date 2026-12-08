// SPDX-License-Identifier: MPL-2.0
import { describe, expect, it } from "vitest";
import { diffSchemas, sameSchema } from "../../src/game/schema-diff.js";
import type { FieldInfo } from "../../src/game/schema-fields.js";

const scalar = (id: number, type = "float"): FieldInfo => ({ id, type, kind: "scalar", default: 0 });
const msg = (id: number, type = "Thing"): FieldInfo => ({ id, type, kind: "message" });
const en = (values: string[], id = 1): FieldInfo => ({ id, type: "Mode", kind: "enum", enumValues: values, default: values[0] });
const map = (o: Record<string, FieldInfo>) => new Map(Object.entries(o));

describe("diffSchemas", () => {
	it("lists added and removed paths, only the top of a new message", () => {
		const d = diffSchemas(map({ "a.x": scalar(1) }), map({ "a.x": scalar(1), "a.y": msg(2), "a.y.z": scalar(1) }), { used: [] });
		expect(d.added).toEqual(["a.y"]);
		expect(d.removed).toEqual([]);
	});
	it("lists only the top of a removed message", () => {
		const d = diffSchemas(map({ "a.y": msg(2), "a.y.z": scalar(1), "a.x": scalar(1) }), map({ "a.x": scalar(1) }), { used: [] });
		expect(d.removed).toEqual(["a.y"]);
	});
	it("a changed number or type on a used path breaks it", () => {
		const d = diffSchemas(map({ "a.x": scalar(1) }), map({ "a.x": scalar(5) }), { used: ["a.x"] });
		expect(d.changed).toEqual([{ path: "a.x", what: "number" }]);
		expect(d.brokenUsed).toEqual(["a.x"]);
		const t = diffSchemas(map({ "a.x": scalar(1) }), map({ "a.x": scalar(1, "string") }), { used: ["a.x"] });
		expect(t.changed).toEqual([{ path: "a.x", what: "type" }]);
		expect(t.brokenUsed).toEqual(["a.x"]);
	});
	it("a removed used path breaks it, even under a removed message", () => {
		const d = diffSchemas(map({ "a.y": msg(2), "a.y.z": scalar(1) }), map({}), { used: ["a.y.z"] });
		expect(d.brokenUsed).toEqual(["a.y.z"]);
	});
	it("enum values added are a change, not a break", () => {
		const d = diffSchemas(map({ "a.m": en(["A", "B"]) }), map({ "a.m": en(["A", "B", "C", "D"]) }), { used: ["a.m"] });
		expect(d.changed).toEqual([{ path: "a.m", what: "enum", added: ["C", "D"], removed: [] }]);
		expect(d.brokenUsed).toEqual([]);
	});
	it("a removed or retyped raw path is reported in lostRaw", () => {
		const d = diffSchemas(map({ "a.x": scalar(1), "a.w": scalar(2) }), map({ "a.w": scalar(2, "string") }), { used: [], raw: ["a.x", "a.w"] });
		expect(d.lostRaw).toEqual(["a.w", "a.x"]);
		expect(d.brokenUsed).toEqual([]);
	});
	it("defaults to the app's used paths", () => {
		const d = diffSchemas(map({ "vehicle.state.lights_enabled": scalar(1, "bool") }), map({}));
		expect(d.brokenUsed).toEqual(["vehicle.state.lights_enabled"]);
	});
});

describe("sameSchema", () => {
	it("true only without any difference", () => {
		const m = map({ "a.x": scalar(1), "a.m": en(["A"]) });
		expect(sameSchema(diffSchemas(m, new Map(m), { used: [] }))).toBe(true);
		expect(sameSchema(diffSchemas(m, map({ "a.x": scalar(1) }), { used: [] }))).toBe(false);
	});
});
