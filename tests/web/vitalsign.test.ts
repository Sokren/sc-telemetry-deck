// SPDX-License-Identifier: MPL-2.0
import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { ecgWave, pulseLevel, readNumber, TEMP_SCALE, tempMarker, tempZone } from "../../src/web/static/vitalsign.js";

describe("vital signs: pulse and body temperature", () => {
	test("pulse level: green below 100, orange from 100, red from 140", () => {
		expect([60, 99, 100, 139, 140, 190].map(pulseLevel)).toEqual(["ok", "ok", "warn", "warn", "bad", "bad"]);
	});

	test("body temperature zones, in °C", () => {
		expect([33.8, 34.99, 35, 35.9, 36, 37, 37.9, 38, 39.4, 39.5, 41].map(tempZone)).toEqual(["hypo", "hypo", "cold", "cold", "ok", "ok", "ok", "fever", "fever", "hyper", "hyper"]);
	});

	test("place on the 32-42 °C scale, kept inside it", () => {
		expect(TEMP_SCALE).toEqual({ min: 32, max: 42 });
		expect(tempMarker(37)).toBe(50);
		expect(tempMarker(38.6)).toBe(66);
		expect(tempMarker(20)).toBe(0);
		expect(tempMarker(50)).toBe(100);
	});

	test("numbers read from the value's text, French or English", () => {
		expect(readNumber("37,0")).toBe(37);
		expect(readNumber("36.6")).toBe(36.6);
		expect(readNumber("72")).toBe(72);
		expect(readNumber("—")).toBeNull();
		expect(readNumber(undefined)).toBeNull();
	});

	test("ECG: flat between beats, R peak near 1 shortly after the beat", () => {
		const rr = 1;
		const peak = Math.max(...Array.from({ length: 400 }, (_, i) => ecgWave(i / 1000, rr)));
		expect(peak).toBeGreaterThan(0.95);
		expect(peak).toBeLessThan(1.05);
		expect(Math.abs(ecgWave(0.8, rr))).toBeLessThan(0.01);
		// A fast pulse keeps the same R peak.
		expect(Math.max(...Array.from({ length: 300 }, (_, i) => ecgWave(i / 1000, 60 / 160)))).toBeGreaterThan(0.95);
	});
});
