import { describe, expect, test } from "vitest";
// @ts-expect-error JS module of the overlay program, no types
import { KEYS, shortcuts, windowsKeys } from "../../overlay/keys.js";

const CTRL = 0x11;
const O = KEYS.place.code;
const P = KEYS.hide.code;
function setup() {
	const down = new Set<number>();
	const done: string[] = [];
	let time = 0;
	const keys = shortcuts({ place: () => done.push("O"), hide: () => done.push("P") }, (k: number) => down.has(k), () => time);
	const hold = (...k: number[]) => {
		down.clear();
		for (const x of k) down.add(x);
		time += 30;
		keys.look();
	};
	return { keys, done, hold, wait: (ms: number) => (time += ms) };
}

describe("shortcuts looked at while the game holds the mouse", () => {
	test("once per press, only without Ctrl, Alt or Shift", () => {
		const { done, hold, wait } = setup();
		hold(CTRL, O);
		expect(done).toEqual([]);
		hold();
		hold(O);
		wait(5000);
		hold(O);
		expect(done).toEqual(["O"]);
		hold();
		hold(P);
		expect(done).toEqual(["O", "P"]);
	});

	test("held for long, with Windows repeating it: still one press", () => {
		const { keys, done, hold } = setup();
		for (let i = 0; i < 200; i++) {
			hold(P);
			keys.press("hide");
		}
		expect(done).toEqual(["P"]);
	});

	test("reported by Windows just before it is seen: one press; two quick presses: two", () => {
		const { keys, done, hold } = setup();
		keys.press("place");
		hold(O);
		keys.press("place");
		expect(done).toEqual(["O"]);
		for (let i = 0; i < 6; i++) hold();
		hold(O);
		expect(done).toEqual(["O", "O"]);
	});

	test("keys always seen as up (game run as administrator): Windows is still followed", () => {
		const { keys, done, hold } = setup();
		hold();
		keys.press("hide");
		expect(done).toEqual(["P"]);
	});

	test("keys that cannot be looked at: Windows alone, its repeats left out", () => {
		let time = 0;
		let count = 0;
		const alone = shortcuts({ place: () => count++ }, undefined, () => time);
		alone.look();
		for (const t of [0, 1000, 1033, 1066, 5000, 5500]) {
			time = t;
			alone.press("place");
		}
		expect(count).toBe(2);
	});

	test("asks Windows through user32; no crash without the library", () => {
		const isDown = windowsKeys(() => ({ load: (dll: string) => ({ func: () => (k: number) => (dll === "user32.dll" && k === CTRL ? -32768 : 1) }) }));
		expect([isDown(CTRL), isDown(O)]).toEqual([true, false]);
		expect(
			windowsKeys(() => {
				throw new Error("missing");
			}),
		).toBeUndefined();
	});
});
