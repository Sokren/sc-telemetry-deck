// SPDX-License-Identifier: MPL-2.0
import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { normalView, viewVars } from "../../src/web/static/viewcolors.js";

describe("colours of a view", () => {
	test("nothing chosen: no variable, the page's theme stays", () => expect(viewVars(undefined)).toEqual({}));
	test("the alert colours are never touched", () => {
		const names = Object.keys(viewVars({ accent: "#ff4fd8", bg: "#000000", card: "#111111", text: "#ffffff" }));
		expect(names.length).toBeGreaterThan(3);
		expect(names.filter((n) => /ok|warn|bad|danger/.test(n))).toEqual([]);
	});
	test("two equal views compare equal whatever the order of their keys", () => {
		const a = { name: "V", look: "deck", sections: [], colors: { accent: "#ffffff", theme: "blue" } };
		const b = { colors: { theme: "blue", accent: "#ffffff" }, sections: [], look: "deck", name: "V" };
		expect(normalView(a)).toEqual(normalView(b));
	});
});
