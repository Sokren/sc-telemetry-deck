import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { airWarning, playerStatus, statusIcon } from "../../src/web/static/playerstatus.js";

const ch = (over: Record<string, unknown> = {}) => ({ available: true, locomotion: "on_foot", crewRole: "none", condition: "alive", ...over });
const of = (character: unknown, game: unknown = { available: true, menuOpen: false }) => playerStatus({ character, game }).id;

describe("player status", () => {
	test("position and crew role", () => {
		expect(of(ch())).toBe("on_foot");
		expect(of(ch({ locomotion: "eva" }))).toBe("eva");
		expect(of(ch({ locomotion: "seated", crewRole: "pilot" }))).toBe("pilot");
		expect(of(ch({ locomotion: "seated", crewRole: "gunner" }))).toBe("gunner");
		expect(of(ch({ locomotion: "seated", crewRole: "crew" }))).toBe("crew");
		expect(of(ch({ locomotion: "seated" }))).toBe("seated");
	});

	test("urgent states first: no character, menu open, dead, downed", () => {
		expect(of(undefined)).toBe("none");
		expect(of({ available: false })).toBe("none");
		expect(of(ch({ condition: "dead" }), { available: true, menuOpen: true })).toBe("menu");
		expect(of(ch({ locomotion: "seated", crewRole: "pilot", condition: "dead" }))).toBe("dead");
		expect(of(ch({ locomotion: "eva", condition: "downed" }))).toBe("downed");
		// No game section (older builds): the menu is unknown, never assumed open.
		expect(of(ch(), { available: false, menuOpen: true })).toBe("on_foot");
	});

	test("unbreathable air goes next to the status: a small mark in EVA, an alert elsewhere", () => {
		expect(airWarning("eva", false)).toBe("mark");
		for (const id of ["on_foot", "pilot", "gunner", "crew", "seated"]) expect(airWarning(id, false)).toBe("alert");
		for (const id of ["none", "menu", "dead", "downed"]) expect(airWarning(id, false)).toBeNull();
		expect(airWarning("eva", true)).toBeNull();
		expect(airWarning("on_foot", null)).toBeNull();
	});

	test("every status has its icon, coloured by the text colour", () => {
		for (const icon of ["on_foot", "pilot", "aboard", "gunner", "eva", "downed", "dead", "menu", "none", "mining", "salvage"]) {
			expect(statusIcon(icon)).toMatch(/^<svg class="st-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">.+<\/svg>$/);
		}
		expect(playerStatus({ character: ch({ locomotion: "eva" }) }).icon).toBe("eva");
		expect(statusIcon("unknown")).toBe("");
	});
});
