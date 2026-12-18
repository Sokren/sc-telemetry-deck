import { describe, expect, test } from "vitest";
import { readShields, shieldFace, ShieldTracker } from "../../src/display/shields.js";

describe("readShields", () => {
	test("no message → undefined; missing level → 0", () => {
		expect(readShields({})).toBeUndefined();
		expect(readShields(undefined)).toBeUndefined();
		expect(readShields({ shields: {} })).toMatchObject({ percent: 0, faces: [], down: true, weakest: null, level: "bad" });
	});

	test("4 faces in the order front, back, left, right; the weakest; orange under 25 %", () => {
		const r = readShields({ shields: { level: 0.8, faces: [1, 0.2, 0.9, 0.2] } })!;
		expect(r.faces.map((f) => f.id)).toEqual(["front", "back", "left", "right"]);
		expect(r.faces.map((f) => Math.round(f.percent))).toEqual([100, 20, 90, 20]);
		// The first one on a tie.
		expect(r.weakest?.id).toBe("back");
		expect(r).toMatchObject({ down: false, level: "warn" });
		expect(shieldFace(r, "left")?.percent).toBeCloseTo(90);
	});

	test("2 faces: no left or right; bubble: one face", () => {
		const two = readShields({ shields: { level: 0.5, faces: [0.6, 0.4] } });
		expect(shieldFace(two, "back")?.percent).toBeCloseTo(40);
		expect(shieldFace(two, "left")).toBeUndefined();
		expect(readShields({ shields: { level: 1, faces: [1] } })?.faces).toHaveLength(1);
	});

	test("down: every face at 0, even when the overall level lags", () => {
		expect(readShields({ shields: { level: 0.01, faces: [0, 0] } })).toMatchObject({ down: true, level: "bad" });
		expect(readShields({ shields: { level: 0.3, faces: [0, 0.6] } })).toMatchObject({ down: false, level: "warn" });
	});

	test("out-of-range values clamped to 0..100, faces past 4 ignored", () => {
		const r = readShields({ shields: { level: 1.4, faces: [-1, 2, 0.5, 0.5, 0.5] } })!;
		expect(r.percent).toBe(100);
		expect(r.faces.map((f) => f.percent)).toEqual([0, 100, 50, 50]);
	});
});

describe("ShieldTracker", () => {
	const st = (level: number | undefined, class_name = "ANVL_Arrow") => ({ class_name, ...(level === undefined ? {} : { shields: { level } }) });

	test("a rise over a reading at least 500 ms old → recharging, held 1.5 s", () => {
		const t = new ShieldTracker();
		expect(t.observe(st(0.4), 0)).toBe(false);
		// Rise too recent to be compared.
		expect(t.observe(st(0.42), 300)).toBe(false);
		expect(t.observe(st(0.43), 600)).toBe(true);
		expect(t.recharging(2100)).toBe(true);
		expect(t.recharging(2101)).toBe(false);
	});

	test("same value repeated or tiny rise: no recharging", () => {
		const t = new ShieldTracker();
		t.observe(st(0.5), 0);
		expect(t.observe(st(0.5), 600)).toBe(false);
		expect(t.observe(st(0.501), 1200)).toBe(false);
	});

	test("a drop or full shields clear recharging", () => {
		const t = new ShieldTracker();
		t.observe(st(0.4), 0);
		expect(t.observe(st(0.5), 600)).toBe(true);
		expect(t.observe(st(0.3), 700)).toBe(false);
		t.observe(st(0.9), 1300);
		expect(t.observe(st(1), 1900)).toBe(false);
	});

	test("ship change or missing shields: history cleared", () => {
		const t = new ShieldTracker();
		t.observe(st(0.2), 0);
		expect(t.observe(st(0.6, "AEGS_Gladius"), 600)).toBe(false);
		expect(t.observe(st(undefined, "AEGS_Gladius"), 700)).toBe(false);
		expect(t.observe(st(0.7, "AEGS_Gladius"), 1300)).toBe(false);
	});

	test("sparse readings (no frame for 10 s): compared with the last one", () => {
		const t = new ShieldTracker();
		t.observe(st(0.2), 0);
		expect(t.observe(st(0.6), 10_000)).toBe(true);
	});
});
