import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { CHARGE_MAX_MS, CHARGE_MIN_MS, chargeFor, chargeTime, countdown, dialCap, EMOTE_GROUPS, esc, FAV_MAX, readCharge, readFavorites, toggleFavorite } from "../../src/web/static/deck.js";
import { MAX_HOLD_MS } from "../../src/web/routes/actions.js";
import actions from "../../schema/actions.json" with { type: "json" };

describe("deck: favorite emotes", () => {
	test("saved list read with tolerance: emote names only, no repeats, at most FAV_MAX", () => {
		expect(readFavorites(null)).toEqual([]);
		expect(readFavorites("not json")).toEqual([]);
		expect(readFavorites('{"a":1}')).toEqual([]);
		expect(readFavorites('["emote_wave","emote_wave",3,"v_eject","emote_dance"]')).toEqual(["emote_wave", "emote_dance"]);
		const many = JSON.stringify(Array.from({ length: 20 }, (_, i) => `emote_x${i}`));
		expect(readFavorites(many)).toHaveLength(FAV_MAX);
	});

	test("star toggles an emote; a full list refuses a new one", () => {
		expect(toggleFavorite([], "emote_wave")).toEqual(["emote_wave"]);
		expect(toggleFavorite(["emote_wave", "emote_dance"], "emote_wave")).toEqual(["emote_dance"]);
		const full = Array.from({ length: FAV_MAX }, (_, i) => `emote_x${i}`);
		expect(toggleFavorite(full, "emote_wave")).toBeNull();
		expect(toggleFavorite(full, "emote_x0")).toHaveLength(FAV_MAX - 1);
	});
});

describe("deck: charged ping", () => {
	test("the time held is the hold sent: a tap is a normal ping, the game's limit is never passed", () => {
		expect(chargeFor(120)).toBe(0);
		expect(chargeFor(1499.6)).toBe(1500);
		expect(chargeFor(60_000)).toBe(MAX_HOLD_MS);
		expect(CHARGE_MAX_MS).toBe(MAX_HOLD_MS);
	});
	test("a time typed in seconds stays within what the game accepts", () => {
		expect(chargeTime("2,5", 1000)).toBe(2500);
		expect(chargeTime("4.26", 1000)).toBe(4300);
		expect(chargeTime("0", 1000)).toBe(CHARGE_MIN_MS);
		expect(chargeTime("60", 1000)).toBe(MAX_HOLD_MS);
		for (const bad of ["", " ", "abc"]) expect(chargeTime(bad, 1000)).toBe(1000);
	});
	test("choices kept on the device, with defaults for anything else", () => {
		const fresh = { times: [1000, 3000, 5000], press: false, pick: 1 };
		for (const raw of [null, "", "oops", "3000", "[]", '{"times":["x"],"pick":9}']) expect(readCharge(raw)).toEqual(fresh);
		expect(readCharge('{"times":[2000,99999],"press":true,"pick":0}')).toEqual({ times: [2000, MAX_HOLD_MS, 5000], press: true, pick: 0 });
	});
});

describe("deck: helpers", () => {
	test("game texts escaped before they go into the markup", () => {
		expect(esc(`<img src=x onerror="a">'&`)).toBe("&lt;img src=x onerror=&quot;a&quot;&gt;&#39;&amp;");
		expect(esc(null)).toBe("");
	});

	test("mission countdown", () => {
		expect(countdown(null, 0)).toBeNull();
		expect(countdown(768_000, 0)).toBe("12:48");
		expect(countdown(3_725_000, 0)).toBe("1:02:05");
		expect(countdown(1_000, 5_000)).toBe("00:00");
	});

	test("every emote of the game snapshot has its group (none falls into « Others »)", () => {
		const grouped = new Set(EMOTE_GROUPS.flatMap(([, , list]: [string, string, [string, string][]]) => list.map(([id]) => `emote_${id}`)));
		const game = actions.actions.filter((a) => a.category === "player_emotes").map((a) => a.action_name);
		expect(game.filter((n) => !grouped.has(n))).toEqual([]);
	});
});

describe("deck: health cap on the dial", () => {
	test("drawn only while the game's max is below 100, never under the value", () => {
		expect(dialCap(87, 95)).toBe(95);
		expect(dialCap(87, undefined)).toBeNull();
		expect(dialCap(87, 100)).toBeNull();
		expect(dialCap(null, 95)).toBeNull();
		expect(dialCap(97, 95)).toBe(97);
	});
});
