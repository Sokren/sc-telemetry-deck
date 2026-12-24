// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { flattenSchema } from "../../src/game/schema-fields.js";
import { loadSchema } from "../../src/game/schema.js";
import { USED_PATHS } from "../../src/game/used-paths.js";

const fields = flattenSchema(loadSchema("schema/sc_extrait.desc"));

describe("flattenSchema", () => {
	it("flattens nested fields with number, type and proto3 default", () => {
		expect(fields.get("vehicle.state.lights_enabled")).toMatchObject({ type: "bool", kind: "scalar", default: false });
		expect(fields.get("vehicle.state.lights_enabled")?.id).toBeGreaterThan(0);
		expect(fields.get("vehicle.state.flight.state.gear")).toMatchObject({ kind: "enum", optional: true });
		expect(fields.get("vehicle.state.flight.state.gear")?.enumValues?.length).toBeGreaterThan(1);
		expect(fields.get("actor.vitals.health")).toMatchObject({ kind: "message", type: "Gauge" });
		expect(fields.get("actor.vitals.health.current")).toMatchObject({ kind: "scalar" });
		expect(fields.get("vehicle.state.shields.faces")).toMatchObject({ repeated: true });
	});
	it("keeps the section roots", () => {
		expect(fields.get("vehicle")).toMatchObject({ kind: "message" });
		expect(fields.get("actor")).toMatchObject({ kind: "message" });
	});
});

describe("USED_PATHS", () => {
	it("every used path exists in the built-in schema", () => {
		expect(USED_PATHS.length).toBeGreaterThan(20);
		expect(USED_PATHS.filter((p) => !fields.has(p))).toEqual([]);
	});
});

describe("schema-info.json", () => {
	it("names the built-in build", () => {
		expect(JSON.parse(fs.readFileSync("schema/schema-info.json", "utf-8"))).toEqual({ channel: "LIVE", changelist: 13468618, version: "5.0.205.33738" });
	});
});
