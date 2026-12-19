import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { partsFor } from "../../src/web/static/tab-parts.js";

describe("page: only the shown tab is redrawn on each live update", () => {
	test.each([
		["grid", []],
		["character", ["deck"]],
		["quick", ["deck"]],
		["rpg", ["deck"]],
		["ship", ["ship"]],
		["instrument", ["instrument"]],
		["debug", ["debug"]],
		["view:main", ["view"]],
		["view:mining", ["view"]],
	])("tab %s → %j", (tab, parts) => {
		expect([...partsFor(tab)].sort()).toEqual(parts);
	});

	test("unknown tab: nothing to draw", () => {
		expect([...partsFor("something")]).toEqual([]);
	});
});
