// SPDX-License-Identifier: MPL-2.0
// Shortcuts while the game holds the mouse: Windows does not pass global shortcuts on when the game in front reads the
// keyboard directly. So the state of the few keys of our shortcuts is also looked at, like OBS does: no other key is
// read, nothing is recorded and nothing is sent to the game.
"use strict";

/** Our shortcuts: Windows key code, and Electron's name. In Star Citizen, Home is only used by default to set the depth of field of the camera. */
const KEYS = { place: { code: 0x24, name: "Home" }, hide: { code: 0x2d, name: "Insert" } };
/** Shift, Ctrl, Alt: with one of them, the same key is another shortcut (Shift + Insert pastes…). */
const MODIFIERS = [0x10, 0x11, 0x12];
const POLL_MS = 30;
/** Windows repeats a shortcut while it is held (first repeat after 1 s at most): one press counts once. */
const REPEAT_MS = 1100;
/** Windows may report a press just before it is seen here. */
const SAME_PRESS_MS = 200;

/** `isDown(key code)`; `undefined` when it cannot be asked (the usual shortcuts remain). */
function windowsKeys(load = () => require("koffi")) {
	try {
		const state = load().load("user32.dll").func("__stdcall", "GetAsyncKeyState", "short", ["int"]);
		return (key) => (state(key) & 0x8000) !== 0;
	} catch (e) {
		console.error(`Shortcuts may not work in the game: ${e.message}`);
		return undefined;
	}
}

/**
 * Calls the action of a shortcut once per press, whichever way it is noticed.
 * @param {Record<string, () => void>} actions by shortcut name
 */
function shortcuts(actions, isDown, now = Date.now) {
	const never = Number.NEGATIVE_INFINITY;
	/** Last time by shortcut: reported by Windows, done because of it, seen here. */
	const reported = {};
	const done = {};
	const seen = {};
	const held = {};
	const since = (times, name) => now() - (times[name] ?? never);
	return {
		/** Reported by Windows: of use when the keys cannot be looked at (missing library, game run as administrator). */
		press(name) {
			const repeated = since(reported, name) < REPEAT_MS;
			reported[name] = now();
			if (repeated || held[name] || since(seen, name) < REPEAT_MS) return;
			done[name] = now();
			actions[name]();
		},
		/** Looks at the keys once. */
		look() {
			if (!isDown) return;
			const alone = !MODIFIERS.some((key) => isDown(key));
			for (const name of Object.keys(actions)) {
				const down = isDown(KEYS[name].code);
				if (down && alone && !held[name] && since(done, name) >= SAME_PRESS_MS) actions[name]();
				if (down) seen[name] = now();
				held[name] = down;
			}
		},
	};
}

module.exports = { KEYS, POLL_MS, shortcuts, windowsKeys };
