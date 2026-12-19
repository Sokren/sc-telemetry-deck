import { describe, expect, test } from "vitest";
import { vitalOf } from "../../src/web/routes/vitals.js";

const actor = (level?: number) => ({ vitals: level === undefined ? {} : { intoxication_level: level } });

describe("intoxication: the game's level as a word and a color", () => {
	test.each([
		[undefined, 0, "Sobre", "Sober", "ok"],
		[1, 1, "Légère", "Mild", "warn"],
		[2, 2, "Intoxiqué", "Intoxicated", "bad"],
		[3, 3, "Overdose", "Overdose", "bad"],
	] as const)("level %s", (level, step, fr, en, color) => {
		expect(vitalOf("intoxication", actor(level), "fr")).toMatchObject({ available: true, step, text: fr, level: color });
		expect(vitalOf("intoxication", actor(level), "en")).toMatchObject({ text: en });
	});

	test("an unknown level stays within 0 to 3", () => {
		expect(vitalOf("intoxication", actor(7), "en")).toMatchObject({ step: 3, text: "Overdose" });
	});

	test("no character: unavailable, no step", () => {
		const v = vitalOf("intoxication", undefined, "en");
		expect(v.available).toBe(false);
		expect(v.step).toBeUndefined();
	});
});
