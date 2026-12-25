import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { arcPath, fillHalf, notches, shieldLayout, shieldsOff, SHIELD_SIDES, SHIELD_STYLES } from "../../src/web/static/shieldviz.js";

const face = (id: string, percent: number) => ({ id, percent, level: percent >= 50 ? "ok" : percent >= 25 ? "warn" : "bad" });

describe("shield drawing: where the faces sit", () => {
	test("two styles: ring and notches", () => expect(SHIELD_STYLES).toEqual(["shield_ring", "shield_segments"]));

	test("one face, or none sent: a bubble all around, from the overall level", () => {
		expect(shieldLayout([face("front", 82)], 82, "ok", false)).toEqual([{ id: "front", percent: 82, level: "ok", centre: 0, half: 180, gap: 0 }]);
		expect(shieldLayout([], 40, "warn", false)).toEqual([{ id: "bubble", percent: 40, level: "warn", centre: 0, half: 180, gap: 0 }]);
	});

	test("two faces: front on top, back below, halves", () => {
		const l = shieldLayout([face("front", 100), face("back", 38)], 69, "ok", false);
		expect(l.map((f: { id: string; centre: number; half: number }) => [f.id, f.centre, f.half])).toEqual([["front", 0, 90], ["back", 180, 90]]);
	});

	test("four faces: front, right, back, left at their quarter", () => {
		const l = shieldLayout([face("front", 1), face("back", 1), face("left", 1), face("right", 1)], 1, "bad");
		expect(Object.fromEntries(l.map((f: { id: string; centre: number }) => [f.id, f.centre]))).toEqual({ front: 0, back: 180, left: 270, right: 90 });
		expect(l.every((f: { half: number }) => f.half === 45)).toBe(true);
	});

	test("always four sides: one face lowers the four together, two faces keep front and back, the sides show the overall level", () => {
		const places = (faces: unknown[]) => shieldLayout(faces, 40, "warn", true).map((f: any) => [f.id, f.percent, f.centre, f.half]);
		expect(places([face("front", 82)])).toEqual([0, 90, 180, 270].map((c) => ["front", 82, c, 45]));
		expect(places([]).map((f: unknown[]) => f.slice(0, 3))).toEqual([0, 90, 180, 270].map((c) => ["bubble", 40, c]));
		expect(places([face("front", 100), face("back", 38)])).toEqual([
			["front", 100, 0, 45],
			["back", 38, 180, 45],
			["left", 40, 270, 45],
			["right", 40, 90, 45],
		]);
		const four = [face("front", 1), face("back", 2), face("left", 3), face("right", 4)];
		expect(shieldLayout(four, 3, "bad", true)).toEqual(shieldLayout(four, 3, "bad", false));
	});

	test("four sides is the default", () => {
		expect(SHIELD_SIDES).toEqual(["four", "faces"]);
		expect(shieldLayout([face("front", 82)], 82, "ok")).toHaveLength(4);
	});

	test("fill from the centre of the face, gap left out; notches lit in the middle", () => {
		const [front] = shieldLayout([face("front", 50), face("back", 0)], 25, "warn", false);
		expect(fillHalf(front)).toBe(43);
		expect(fillHalf({ ...front, percent: 150 })).toBe(86);
		const n = notches(front);
		expect(n).toEqual({ count: 19, from: 4, lit: 10 });
		expect(notches({ ...front, percent: 0 }).lit).toBe(0);
		// A face above 0 always shows one notch.
		expect(notches({ ...front, percent: 1 }).lit).toBe(1);
	});

	test("arc paths: a full turn is a circle, a quarter an arc", () => {
		expect(arcPath(38, 0, 360)).toMatch(/^M 60 22 a 38 38/);
		expect(arcPath(38, -45, 45)).toBe("M 33.13 33.13 A 38 38 0 0 1 86.87 33.13");
	});
});

describe("shields switched off rather than down", () => {
	const down = { shields: { down: true }, masterMode: "scm" };
	test("down in SCM with the generators on: down, not off", () => {
		expect(shieldsOff(down, [{ id: "power_shields", state: "on" }])).toBe(false);
		expect(shieldsOff(down, null)).toBe(false);
	});
	test("every face at 0 in NAV mode, or with the generators off: off", () => {
		expect(shieldsOff({ ...down, masterMode: "nav" }, [])).toBe(true);
		expect(shieldsOff(down, [{ id: "power_shields", state: "off" }])).toBe(true);
	});
	test("shields up, or no shields: never off", () => {
		expect(shieldsOff({ shields: { down: false }, masterMode: "nav" }, [{ id: "power_shields", state: "off" }])).toBe(false);
		expect(shieldsOff({ shields: null, masterMode: "nav" }, [])).toBe(false);
		expect(shieldsOff(null, [])).toBe(false);
	});
});
