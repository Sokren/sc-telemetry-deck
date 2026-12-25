import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { tabForGrid } from "../../src/web/static/grid-migration.js";

describe("page: a device that had the former Grid tab open", () => {
	test("its « Quick commands » view (French or English name) when it was made", () => {
		expect(tabForGrid([{ id: "q", name: "Quick commands" }])).toBe("view:q");
		expect(tabForGrid([{ id: "main", name: "Ma vue" }, { id: "c", name: "Commandes rapides" }])).toBe("view:c");
	});
	test("else the Quick Commands tab, nothing is created", () => expect(tabForGrid([{ id: "main", name: "Ma vue" }])).toBe("quick"));
});
