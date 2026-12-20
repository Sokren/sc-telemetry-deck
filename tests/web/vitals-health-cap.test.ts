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

	test("other gauges carry no cap", () => {
		expect(vitalOf("oxygen", { vitals: { oxygen: { current: 50, max: 80 } } }, "en").cap).toBeUndefined();
	});
});
