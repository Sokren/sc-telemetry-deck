import { describe, expect, test, vi } from "vitest";
// @ts-expect-error page JS module, no types
import { quickCommandsFor } from "../../src/web/static/grid-migration.js";

const created = (id: string) => vi.fn(async (_body: unknown) => ({ id }));

describe("page: a device that had the former Grid tab open gets « Quick commands »", () => {
	test("another tab was open: nothing done", async () => {
		const create = created("new");
		expect(await quickCommandsFor({ savedTab: "character", views: [], create })).toBeNull();
		expect(await quickCommandsFor({ savedTab: null, views: [], create })).toBeNull();
		expect(create).not.toHaveBeenCalled();
	});

	test("Grid was open: the view is created from the template and its id returned", async () => {
		const create = created("v1");
		expect(await quickCommandsFor({ savedTab: "grid", views: [{ id: "main", name: "Ma vue" }], create })).toBe("v1");
		expect(create).toHaveBeenCalledWith({ template: "quick_commands" });
	});

	test("already made (other device, French or English name): reused, not created twice", async () => {
		const create = created("v2");
		expect(await quickCommandsFor({ savedTab: "grid", views: [{ id: "q", name: "Quick commands" }], create })).toBe("q");
		expect(await quickCommandsFor({ savedTab: "grid", views: [{ id: "c", name: "Commandes rapides" }], create })).toBe("c");
		expect(create).not.toHaveBeenCalled();
	});

	test("cannot be created (no right, 10 views): null, the first view stays open", async () => {
		const create = vi.fn(async () => {
			throw new Error("409");
		});
		expect(await quickCommandsFor({ savedTab: "grid", views: [], create })).toBeNull();
	});
});
