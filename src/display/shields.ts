// SPDX-License-Identifier: MPL-2.0
import type { Level } from "./values.js";

/**
 * Ship shields (`vehicle.state.shields { level, faces[] }`).
 *
 * - `level`: overall level, 0 to 1. The message is `optional`: missing means a ship without shields; `level` missing
 *   in a present message means 0 (proto3 does not send 0).
 * - `faces[]`: health of each face, 0 to 1, relative to the maximum with every generator on. Fixed order front, back,
 *   left, right; 1 face (bubble), 2 (front / back) or 4 (quadrants) depending on the ship (comment in CIG's SDK
 *   proto). A missing face is not 0: the ship does not have it.
 *
 * The game does not say whether shields are recharging: `ShieldTracker` infers it from the level going up.
 */

export const SHIELD_FACES = ["front", "back", "left", "right"] as const;
export type ShieldFaceId = (typeof SHIELD_FACES)[number];

export type ShieldFace = { id: ShieldFaceId; percent: number; level: Level };

export type ShieldReading = {
	/** Overall level, 0 to 100. */
	percent: number;
	/** Faces sent by the game, in the order front, back, left, right (empty when none). */
	faces: ShieldFace[];
	/** Every face at 0 (or the level at 0 without faces). */
	down: boolean;
	/** Weakest face (the first one on a tie); `null` without faces. */
	weakest: ShieldFace | null;
	/** `bad` when down, `warn` when a face is under `FACE_LOW`, otherwise from the overall level. */
	level: Level;
};

/** A face under this percentage is low. */
export const FACE_LOW = 25;

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | undefined => (x && typeof x === "object" && !Array.isArray(x) ? (x as Obj) : undefined);
const ratio = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);
const pct = (r: number): number => r * 100;
const gaugeLevel = (p: number): Level => (p >= 50 ? "ok" : p >= FACE_LOW ? "warn" : "bad");

/** Reads the shields in `vehicle.state`; `undefined` when the ship sends none. */
export function readShields(state: Obj | undefined): ShieldReading | undefined {
	const s = obj(state?.shields);
	if (!s) return undefined;
	const percent = pct(ratio(s.level));
	const raw = Array.isArray(s.faces) ? s.faces.slice(0, SHIELD_FACES.length) : [];
	const faces: ShieldFace[] = raw.map((v, i) => {
		const p = pct(ratio(v));
		return { id: SHIELD_FACES[i], percent: p, level: gaugeLevel(p) };
	});
	const down = faces.length ? faces.every((f) => f.percent <= 0) : percent <= 0;
	const weakest = faces.reduce<ShieldFace | null>((low, f) => (!low || f.percent < low.percent ? f : low), null);
	const level: Level = down ? "bad" : weakest && weakest.percent < FACE_LOW ? "warn" : gaugeLevel(percent);
	return { percent, faces, down, weakest, level };
}

/** One face (`undefined`: no shields, or the ship does not have this face). */
export function shieldFace(reading: ShieldReading | undefined, id: ShieldFaceId): ShieldFace | undefined {
	return reading?.faces.find((f) => f.id === id);
}

/** The level is compared with a reading at least this old. */
export const RISE_WINDOW_MS = 500;
/** Smallest rise that counts (the game may send the same value between two updates). */
export const RISE_STEP = 0.002;
/** Recharging stays on for this long after the last rise. */
export const RISE_HOLD_MS = 1500;
/** From this level on, shields are full: no more recharging. */
export const FULL = 0.999;
/** Readings kept for the comparison. */
const KEEP_MS = 5000;

/**
 * Shield recharging, inferred from successive readings of the overall level: a rise of more than `RISE_STEP` over a
 * reading at least `RISE_WINDOW_MS` old, held for `RISE_HOLD_MS`. A ship change or missing shields clear the history.
 * One instance per process, like `CountermeasureTracker`.
 */
export class ShieldTracker {
	#samples: { at: number; level: number }[] = [];
	#model: string | undefined;
	#lastRise: number | undefined;

	/** Records a `vehicle.state` reading (fresh section) and tells whether shields are recharging. */
	observe(state: Obj | undefined, now: number = Date.now()): boolean {
		const s = obj(state?.shields);
		const model = typeof state?.class_name === "string" ? state.class_name : undefined;
		if (!s || model !== this.#model) {
			this.#samples = [];
			this.#lastRise = undefined;
			this.#model = model;
			if (!s) return false;
		}
		const level = ratio(s.level);
		const last = this.#samples.at(-1);
		// Same instant (several readers of the same frame): one reading only.
		if (!last || now > last.at) this.#samples.push({ at: now, level });
		let ref: { at: number; level: number } | undefined;
		for (const x of this.#samples) if (x.at <= now - RISE_WINDOW_MS) ref = x;
		if (ref && level - ref.level > RISE_STEP && level < FULL) this.#lastRise = now;
		if (level < (ref?.level ?? level) || level >= FULL) this.#lastRise = undefined;
		const keepFrom = now - KEEP_MS;
		// Always keep the newest of the too-old readings: it is the reference for a late frame.
		while (this.#samples.length > 1 && this.#samples[1].at <= keepFrom) this.#samples.shift();
		return this.recharging(now);
	}

	/** Recharging now (without a new reading). */
	recharging(now: number = Date.now()): boolean {
		return this.#lastRise !== undefined && now - this.#lastRise <= RISE_HOLD_MS;
	}
}
