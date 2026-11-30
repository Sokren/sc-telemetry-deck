import { describe, expect, test } from "vitest";
// @ts-expect-error page module, no types
import { rightsChanges } from "../../src/web/static/plugins.js";

describe("rights a new version asks for (re-enable window)", () => {
	const before = { access: "read", rights: ["read.status", "read.events"] };

	test("added, dropped, and the level it asked for before when it rises", () => {
		expect(rightsChanges({ access: "pilot", rights: ["read.status", "actions.lights_controller"] }, before)).toEqual({
			added: ["actions.lights_controller"],
			removed: ["read.events"],
			levelFrom: "read",
		});
	});

	test("same request: nothing new; a lower level is not a rise", () => {
		expect(rightsChanges({ access: "read", rights: ["read.status", "read.events"] }, before)).toEqual({ added: [], removed: [], levelFrom: null });
		expect(rightsChanges({ access: "read", rights: [] }, { access: "pilot", rights: [] }).levelFrom).toBeNull();
	});

	test("no earlier record (older consent): nothing marked new", () => {
		expect(rightsChanges({ access: "pilot", rights: ["read.status"] }, undefined)).toEqual({ added: [], removed: [], levelFrom: null });
	});

	test("a manifest without rights: only the level counts", () => {
		expect(rightsChanges({ access: "pilot" }, { access: "read", rights: [] })).toEqual({ added: [], removed: [], levelFrom: "read" });
	});
});
