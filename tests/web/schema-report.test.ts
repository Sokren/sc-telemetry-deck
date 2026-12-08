// SPDX-License-Identifier: MPL-2.0
import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { diffLines, issueUrl, searchUrl } from "../../src/web/static/schema-report.js";

const diff = {
	added: ["actor.vitals.stamina", "vehicle.state.cargo"],
	removed: ["actor.state.legacy_id"],
	changed: [
		{ path: "vehicle.state.master_mode.mode", what: "enum", added: ["A", "B"] },
		{ path: "vehicle.state.speed", what: "type" },
		{ path: "actor.vitals.oxygen", what: "number" },
	],
	brokenUsed: [],
	lostRaw: [],
};
const sample = { channel: "PTU", build: { changelist: 13359551, version: "5.0.203.55743" }, builtin: { channel: "PTU", changelist: 13273298, version: "5.0.202.35026" }, appVersion: "0.4.1", date: "2026-12-08", diff, refused: false };
const body = (u: string) => new URL(u).searchParams.get("body")!;

describe("schema report", () => {
	test("issue url is English, has no local path, and names the build", () => {
		const u = new URL(issueUrl(sample));
		expect(u.origin + u.pathname).toBe("https://github.com/Sokren/sc-telemetry-deck/issues/new");
		expect(u.searchParams.get("title")).toBe("New fields: PTU 5.0.203.55743 (build 13359551)");
		expect(u.searchParams.get("labels")).toBe("schema");
		const b = body(issueUrl(sample));
		expect(b).toBe(
			[
				"**Test date:** 2026-12-08",
				"",
				"- **App:** SC Telemetry Deck 0.4.1",
				"- **Built-in schema:** PTU 5.0.202.35026 (build 13273298)",
				"- **New schema:** PTU 5.0.203.55743 (build 13359551)",
				"",
				"### Changes (6)",
				"",
				"```diff",
				"# actor",
				"+ actor.vitals.stamina",
				"- actor.state.legacy_id",
				"~ actor.vitals.oxygen: number changed",
				"",
				"# vehicle",
				"+ vehicle.state.cargo",
				"~ vehicle.state.master_mode.mode: 2 more values",
				"~ vehicle.state.speed: type changed",
				"```",
				"",
				"### Paths used by the app",
				"",
				"All present.",
			].join("\n"),
		);
		expect(b).not.toMatch(/[A-Z]:\\|Program Files|\/Users\//);
	});

	test("refused scan: title and the missing paths", () => {
		const r = { ...sample, refused: true, diff: { ...diff, brokenUsed: ["vehicle.state.lights_enabled", "actor.vitals.health"] } };
		expect(new URL(issueUrl(r)).searchParams.get("title")).toBe("Schema change: PTU 5.0.203.55743 (build 13359551)");
		expect(body(issueUrl(r))).toMatch(/### Paths used by the app\n\nNow missing:\n- `vehicle\.state\.lights_enabled`\n- `actor\.vitals\.health`$/);
	});

	test("long lists are cut to keep the url short", () => {
		const huge = { ...sample, diff: { ...diff, added: Array.from({ length: 2000 }, (_, i) => `vehicle.state.field_number_${i}`) } };
		const u = issueUrl(huge);
		expect(u.length).toBeLessThan(6000);
		expect(body(u)).toMatch(/…and \d+ more\n```/);
		expect(body(u)).toMatch(/\nAll present\.$/);
	});

	test("search url looks for the build in the issues", () => {
		expect(searchUrl(13359551)).toBe("https://github.com/Sokren/sc-telemetry-deck/issues?q=is%3Aissue+13359551");
	});

	test("diff lines for the window: grouped by section, in French or English", () => {
		const lines = diffLines(diff, (k: string) => ({ schemaMoreValues: "{n} valeurs de plus", schemaFewerValues: "{n} valeurs de moins", schemaTypeChanged: "type changé", schemaNumberChanged: "numéro changé", schemaSep: " : " })[k] ?? k);
		expect(lines).toEqual([
			{ group: "actor" },
			{ cls: "add", text: "+ actor.vitals.stamina" },
			{ cls: "del", text: "− actor.state.legacy_id" },
			{ cls: "chg", text: "~ actor.vitals.oxygen : numéro changé" },
			{ group: "vehicle" },
			{ cls: "add", text: "+ vehicle.state.cargo" },
			{ cls: "chg", text: "~ vehicle.state.master_mode.mode : 2 valeurs de plus" },
			{ cls: "chg", text: "~ vehicle.state.speed : type changé" },
		]);
	});
});
