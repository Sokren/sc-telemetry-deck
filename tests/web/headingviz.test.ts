import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { compassPoint, degText, HEADING_LOOKS, headingOf, unwrapHeading } from "../../src/web/static/headingviz.js";
// @ts-expect-error page JS module, no types
import { unwrapHeading as fromGauges } from "../../src/web/static/gauges.js";

describe("heading on the Instrument panel", () => {
	test("looks the player can pick, compass first (the default)", () => expect(HEADING_LOOKS).toEqual(["compass", "arc", "title", "none"]));

	test("heading from the instrument text; unknown stays null", () => {
		expect(headingOf("24")).toBe(24);
		expect(headingOf("359,5")).toBe(359.5);
		expect(headingOf("360")).toBe(0);
		expect(headingOf("—")).toBeNull();
		expect(headingOf(undefined)).toBeNull();
		expect(headingOf("abc")).toBeNull();
	});

	test("value: three digits and a degree sign", () => {
		expect(degText(24)).toBe("024°");
		expect(degText(359.6)).toBe("000°");
		expect(degText(0)).toBe("000°");
	});

	test("sixteen points of the compass, west in the language", () => {
		expect(compassPoint(24)).toBe("NNE");
		expect(compassPoint(0)).toBe("N");
		expect(compassPoint(354)).toBe("N");
		expect(compassPoint(270)).toBe("W");
		expect(compassPoint(250, "O")).toBe("OSO");
		expect(compassPoint(315, "O")).toBe("NO");
	});

	test("smooth turn through north: 359 then 1 goes on to 361", () => {
		expect(unwrapHeading(null, 359)).toBe(359);
		expect(unwrapHeading(359, 1)).toBe(361);
		expect(unwrapHeading(1, 359)).toBe(-1);
		expect(fromGauges).toBe(unwrapHeading);
	});
});

describe("smooth heading", () => {
	// @ts-expect-error page JS module, no types
	const load = () => import("../../src/web/static/headingviz.js");
	test("same share of the gap per second at any frame rate", async () => {
		const { followStep } = await load();
		let a = 0;
		for (let i = 0; i < 6; i++) a = followStep(a, 90, 1 / 60);
		const b = followStep(followStep(followStep(0, 90, 1 / 30), 90, 1 / 30), 90, 1 / 30);
		expect(a).toBeCloseTo(b, 6);
		expect(a).toBeGreaterThan(0);
		expect(a).toBeLessThan(90);
	});
	test("close enough: on the target; no time: no move", async () => {
		const { followStep } = await load();
		expect(followStep(89.99, 90, 1 / 60)).toBe(90);
		expect(followStep(10, 90, 0)).toBe(10);
	});
});
