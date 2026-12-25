import { describe, expect, test } from "vitest";
import { vitalOf } from "../../src/web/routes/vitals.js";

const actor = (health: Record<string, number>) => ({ vitals: { health } });

describe("health: the game's lowered max as `cap`", () => {
	test("an injury lowers the max: health stays on 100, cap is the max", () => {
		expect(vitalOf("health", actor({ current: 87, max: 95 }), "en")).toMatchObject({ available: true, percent: 87, cap: 95 });
	});

	test("no cap at a full max, or when the game sends no max", () => {
		expect(vitalOf("health", actor({ current: 87, max: 100 }), "en").cap).toBeUndefined();
		expect(vitalOf("health", actor({ current: 87 }), "en").cap).toBeUndefined();
	});

	test("cap never under the value, one decimal", () => {
		expect(vitalOf("health", actor({ current: 90, max: 80 }), "en")).toMatchObject({ percent: 90, cap: 90 });
		expect(vitalOf("health", actor({ current: 50, max: 72.345 }), "en")).toMatchObject({ cap: 72.3 });
	});

	test("same rule for the other gauges; the game sends oxygen from 0 to 1", () => {
		const vital = (id: "oxygen" | "hunger" | "thirst", current: number, max: number) => vitalOf(id, { vitals: { [id]: { current, max } } }, "en");
		expect(vital("hunger", 50, 80)).toMatchObject({ percent: 50, cap: 80, current: 50, max: 80 });
		expect(vital("thirst", 40, 100).cap).toBeUndefined();
		expect(vital("oxygen", 0.5, 0.8)).toMatchObject({ percent: 50, cap: 80, current: 0.5, max: 0.8 });
		expect(vital("oxygen", 1, 1)).toMatchObject({ percent: 100, current: 1, max: 1 });
		expect(vital("oxygen", 1, 1).cap).toBeUndefined();
	});

	test("current and max as the game sends them; only gauges carry them", () => {
		expect(vitalOf("health", actor({ current: 80, max: 80 }), "en")).toMatchObject({ current: 80, max: 80, percent: 80, cap: 80 });
		expect(vitalOf("heart_rate", { vitals: { heart_rate: 70 } }, "en")).not.toHaveProperty("current");
		expect(vitalOf("health", undefined, "en")).not.toHaveProperty("max");
	});
});
