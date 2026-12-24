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

// schema-info.json is the only place where the game version is written for the app: the other files must not carry
// their own copy, and the READMEs, written by hand, must name the same one.
describe("schema-info.json", () => {
	const read = (f: string) => fs.readFileSync(f, "utf-8");
	const info = JSON.parse(read("schema/schema-info.json"));

	it("names the built-in build", () => {
		expect(info).toEqual({ channel: expect.stringMatching(/^(LIVE|PTU)$/), changelist: expect.any(Number), version: expect.stringMatching(/^\d+(\.\d+){3}$/) });
	});

	it.each(["schema/actions.json", "schema/command_names.json"])("%s has no version of its own", (f) => {
		expect(JSON.parse(read(f))).not.toHaveProperty("game_version");
	});

	it.each(["schema/README.md", "schema/README.fr.md"])("%s gives the same current version", (f) => {
		const current = read(f).split("\n").find((l) => /^\*\*(Current version|Version actuelle)/.test(l));
		expect(current).toContain(`Star Citizen ${info.version} ${info.channel} (build ${info.changelist})**`);
	});

	it.each(["README.md", "README.fr.md"])("%s gives the same build", (f) => {
		const line = read(f).split("\n").find((l) => l.startsWith("| `ListTriggerableActions`"));
		expect(line).toContain(`build ${info.version},`);
	});
});
