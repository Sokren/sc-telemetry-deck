// SPDX-License-Identifier: MPL-2.0
import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { FOLD_PLACES, LIGHTS_PLACES, foldSummary, litState, litWords, readFolded, toggleFolded, withWarningLights } from "../../src/web/static/instrument-lights.js";
import { I18N } from "../../src/web/static/i18n.js";
import { VIEW_TEMPLATES } from "../../src/web/view-templates.js";

const template = () => VIEW_TEMPLATES.find((x) => x.id === "instrument_panel")!.build("fr");

describe("lit state of a ship function", () => {
	test("coupling: lit when COUPLED, its switch side too; the others as they are", () => {
		const words = { on: "DECOUPLED", off: "COUPLED" };
		expect(litState({ id: "decoupled", state: "off" })).toBe("on");
		expect(litState({ id: "decoupled", state: "on" })).toBe("off");
		expect(litState({ id: "decoupled", state: "unavailable" })).toBe("unavailable");
		expect(litWords({ id: "decoupled", words })).toEqual({ on: "COUPLED", off: "DECOUPLED" });
		expect(litState({ id: "gsafe", state: "on" })).toBe("on");
		expect(litState(undefined)).toBe("unknown");
	});
});

describe("warning lights on the Instrument panel tab", () => {
	test("strip at the top by default, inside the Ship card, or none", () => {
		expect(LIGHTS_PLACES).toEqual(["top", "ship", "none"]);
	});

	test("top: a full-width section before the others", () => {
		const view = withWarningLights(template(), "top", "Voyants");
		expect(view.sections[0]).toEqual({ id: "lights", title: "Voyants", width: "full", items: [{ id: "annunciators", kind: "annunciators", size: 4 }] });
		expect(view.sections.slice(1).map((s: { id: string }) => s.id)).toEqual(template().sections.map((s: { id: string }) => s.id));
	});

	test("ship: at the end of the Ship card, no new section", () => {
		const view = withWarningLights(template(), "ship", "Voyants");
		expect(view.sections.map((s: { id: string }) => s.id)).toEqual(template().sections.map((s: { id: string }) => s.id));
		expect(view.sections.find((s: { id: string }) => s.id === "ship")!.items.at(-1)).toEqual({ id: "annunciators", kind: "annunciators", size: 4 });
	});

	test("none or unknown place: the template as it is", () => {
		expect(withWarningLights(template(), "none", "Voyants")).toEqual(template());
		expect(withWarningLights(template(), "nope", "Voyants")).toEqual(template());
	});

	test("the template itself is not changed", () => {
		const tpl = template();
		withWarningLights(tpl, "top", "Voyants");
		withWarningLights(tpl, "ship", "Voyants");
		expect(tpl).toEqual(template());
	});
});

describe("Instrument panel: folded cards", () => {
	test("reads the saved ids: strings only, no repeats, nothing when unreadable", () => {
		expect(readFolded('["lights","perf","lights",3,""]')).toEqual(["lights", "perf"]);
		expect(readFolded(null)).toEqual([]);
		expect(readFolded("{oops")).toEqual([]);
		expect(readFolded('{"a":1}')).toEqual([]);
	});

	test("a tap folds an open card and opens a folded one", () => {
		expect(toggleFolded([], "ship")).toEqual(["ship"]);
		expect(toggleFolded(["ship", "perf"], "ship")).toEqual(["perf"]);
	});
});

describe("Instrument panel: summary of a folded card", () => {
	const t = (k: string) => ({ sumOk: "OK", sumAlert: "alerte", sumAlerts: "alertes", sumHull: "Coque", sumShields: "Boucl.", sumJump: "Saut", sumObjectives: "objectifs", sumNone: "Aucune", missionEnded: "terminée" })[k] ?? k;
	const now = 1_000_000;
	const section = (id: string) => template().sections.find((s) => s.id === id)!;
	const text = (r: { parts: Array<{ before?: string; value: string; after?: string }> } | null) =>
		r?.parts.map((p) => [p.before, p.value, p.after].filter(Boolean).join(" ")).join(" · ") ?? null;
	const state = {
		shipStatus: {
			available: true,
			masterModeLabel: "SCM",
			quantum: { state: "traveling", label: "En saut", etaText: "1 min 20 s" },
			instruments: [
				{ id: "hull", text: "100", unit: "%", percent: 100 },
				{ id: "shields", text: "85", unit: "%", percent: 85 },
			],
			annunciators: [
				{ id: "pwr", state: "nominal" },
				{ id: "wpn", state: "minor" },
				{ id: "shd", state: "minor" },
			],
		},
		ship: [
			{ id: "gear", state: "on" },
			{ id: "lights", state: "off" },
			{ id: "doors_closed", state: "on" },
		],
		vitals: [
			{ id: "health", label: "Santé", available: true, text: "100", unit: "%", percent: 100, level: "ok" },
			{ id: "thirst", label: "Soif", available: true, text: "19", unit: "%", percent: 19, level: "warn" },
		],
		character: { available: true, crimeStat: 0, mission: { title: "Livraison", done: 2, total: 5, endsAt: now + 12 * 60_000 } },
		game: { available: true, perf: { fps: 96.6, pingMs: 33 } },
	};

	test("short form on a phone, long form on a tablet", () => {
		expect(text(foldSummary(section("ship"), state, t, false, now))).toBe("Coque 100 %");
		expect(text(foldSummary(section("ship"), state, t, true, now))).toBe("Coque 100 % · Boucl. 85 % · SCM");
		expect(text(foldSummary(section("quantum"), state, t, false, now))).toBe("Saut 1 min 20 s");
		expect(text(foldSummary(section("functions"), state, t, false, now))).toBe("2/3 ON");
		expect(text(foldSummary(section("mission"), state, t, false, now))).toBe("2/5 · 12 min");
		expect(text(foldSummary(section("mission"), state, t, true, now))).toBe("2/5 objectifs · 12 min");
		expect(text(foldSummary(section("perf"), state, t, false, now))).toBe("97 FPS");
		expect(text(foldSummary(section("perf"), state, t, true, now))).toBe("97 FPS · 33 ms");
		expect(foldSummary(section("commands"), state, t, true, now)).toBeNull();
	});

	test("warning lights and vitals carry their level", () => {
		const lights = { id: "lights", items: [] };
		expect(foldSummary(lights, state, t, false, now)).toEqual({ level: "warn", parts: [{ value: "2", after: "alertes" }] });
		const calm = { ...state, shipStatus: { ...state.shipStatus, annunciators: [{ id: "pwr", state: "nominal" }] } };
		expect(foldSummary(lights, calm, t, false, now)).toEqual({ level: "ok", parts: [{ value: "OK" }] });
		const ch = foldSummary(section("character"), state, t, true, now);
		expect([ch?.level, text(ch)]).toEqual(["warn", "Soif 19 % · CrimeStat 0"]);
	});

	test("nothing out of a jump, « Aucune » without a tracked mission", () => {
		const idle = { ...state, shipStatus: { ...state.shipStatus, quantum: { state: "idle" } }, character: { ...state.character, mission: null } };
		expect(foldSummary(section("quantum"), idle, t, true, now)).toBeNull();
		expect(text(foldSummary(section("mission"), idle, t, true, now))).toBe("Aucune");
		expect(foldSummary(section("ship"), null, t, true, now)).toBeNull();
	});
});

describe("where cards fold on the Instrument panel tab", () => {
	test("on a phone or a tablet by default, or everywhere", () => {
		expect(FOLD_PLACES).toEqual(["touch", "all"]);
	});

	test.each(["fr", "en"] as const)("every choice has a name (%s)", (lang) => {
		for (const k of ["optFold", "optFoldHint", "foldOpenAll", "foldCloseAll", ...FOLD_PLACES.map((id: string) => `fold_${id}`)]) expect(I18N[lang][k], k).toBeTruthy();
	});
});
