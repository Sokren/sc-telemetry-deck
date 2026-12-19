import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { effectsOf } from "../../src/web/static/effects.js";

type V = { id: string; available?: boolean; text?: string; percent?: number; level?: string; step?: number };
const vital = ({ id, available = true, text = "", percent, level = "none", step }: V) => ({ id, label: id, available, text, unit: "", level, ...(percent !== undefined ? { percent } : {}), ...(step !== undefined ? { step } : {}) });
const state = (vitals: V[], character: Record<string, unknown> = {}) => ({
	character: { available: true, armistice: null, crimeStat: null, ...character },
	vitals: vitals.map(vital),
});
const ids = (s: unknown) => effectsOf(s).effects.map((e: { id: string; tone: string }) => `${e.id}:${e.tone}`);

describe("RPG sheet: effects computed from existing values", () => {
	test("no character: nothing to show", () => {
		expect(effectsOf(undefined)).toBeNull();
		expect(effectsOf({ character: { available: false }, vitals: [] })).toBeNull();
	});

	test("all fine: only the good effects (armistice, breathable air)", () => {
		const s = state([{ id: "breathable", text: "Oui" }, { id: "health", percent: 100, level: "ok" }], { armistice: true });
		expect(ids(s)).toEqual(["armistice:good", "breathable:good"]);
	});

	test("breathable air: the app's yes / no text, French or English", () => {
		expect(ids(state([{ id: "breathable", text: "Yes" }]))).toEqual(["breathable:good"]);
		expect(ids(state([{ id: "breathable", text: "Non" }]))).toEqual(["unbreathable:bad"]);
		expect(ids(state([{ id: "breathable", available: false }]))).toEqual([]);
	});

	test("low gauges: warn → mid, bad → bad", () => {
		const s = state([
			{ id: "health", percent: 40, level: "warn" },
			{ id: "oxygen", percent: 10, level: "bad" },
			{ id: "hunger", percent: 30, level: "warn" },
			{ id: "thirst", percent: 5, level: "bad" },
		]);
		expect(ids(s)).toEqual(["hurt:mid", "low_oxygen:bad", "hungry:mid", "thirsty:bad"]);
	});

	test("intoxication by the game's level: mild and intoxicated, then overdose", () => {
		expect(ids(state([{ id: "intoxication", text: "Sober", step: 0 }]))).toEqual([]);
		expect(ids(state([{ id: "intoxication", text: "Mild", step: 1 }]))).toEqual(["intoxicated:mid"]);
		expect(ids(state([{ id: "intoxication", text: "Intoxicated", step: 2 }]))).toEqual(["intoxicated:bad"]);
		expect(ids(state([{ id: "intoxication", text: "Overdose", step: 3 }]))).toEqual(["overdose:bad"]);
	});

	test("intoxication and radiation above 0 (French or English number format)", () => {
		expect(ids(state([{ id: "intoxication", text: "12,5" }, { id: "radiation", text: "0.3" }]))).toEqual(["intoxicated:mid", "irradiated:mid"]);
		expect(ids(state([{ id: "intoxication", text: "0" }, { id: "radiation", text: "0,0" }]))).toEqual([]);
	});

	test("body temperature out of range: cold or hot", () => {
		expect(ids(state([{ id: "body_temperature", text: "33,8", level: "bad" }]))).toEqual(["cold:bad"]);
		expect(ids(state([{ id: "body_temperature", text: "38.6", level: "warn" }]))).toEqual(["hot:mid"]);
		expect(ids(state([{ id: "body_temperature", text: "36,5", level: "ok" }]))).toEqual([]);
	});

	test("wanted level: CrimeStat, null when unknown", () => {
		expect(effectsOf(state([], { crimeStat: 2 })).wanted).toBe(2);
		expect(effectsOf(state([], { crimeStat: 0 })).wanted).toBe(0);
		expect(effectsOf(state([])).wanted).toBeNull();
	});
});
