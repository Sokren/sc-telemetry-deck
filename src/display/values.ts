// SPDX-License-Identifier: MPL-2.0
/** Données du personnage affichables, dans l'ordre de la liste (et de la rotation des molettes). */
export const DISPLAY_VALUES = [
	"health",
	"oxygen",
	"hunger",
	"thirst",
	"body_temperature",
	"external_temperature",
	"heart_rate",
	"gravity",
	"pressure",
	"radiation",
	"intoxication",
	"breathable",
	"balance",
] as const;

export type DisplayValueId = (typeof DISPLAY_VALUES)[number];

export function isDisplayValueId(x: unknown): x is DisplayValueId {
	return typeof x === "string" && (DISPLAY_VALUES as readonly string[]).includes(x);
}

/** Niveau de couleur ; `none` = donnée sans seuil (texte neutre). */
export type Level = "ok" | "warn" | "bad" | "none";

export type Reading =
	| { available: false }
	/** `cap`: the most the gauge can come back to, in percent, when the game lowers its max (e.g. health after an injury). */
	| { available: true; kind: "percent"; percent: number; level: Level; cap?: number }
	| { available: true; kind: "number"; value: number; bar?: number; level: Level }
	| { available: true; kind: "bool"; value: boolean }
	| { available: true; kind: "money"; value: string };

const UNAVAILABLE: Reading = { available: false };
const BODY_SCALE = { min: 30, max: 42 };

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | undefined => (x && typeof x === "object" ? (x as Obj) : undefined);
/** Champ numérique d'une section fraîche : absent = 0 (proto3 ne transmet pas les zéros). */
const num = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function gaugeLevel(percent: number): Level {
	if (percent >= 50) return "ok";
	if (percent >= 25) return "warn";
	return "bad";
}

function bodyLevel(c: number): Level {
	if (c >= 35 && c <= 38) return "ok";
	if (c >= 34 && c <= 39) return "warn";
	return "bad";
}

/** `Gauge{current, max}` as the game sends it; proto3 drops zeros, so a missing field is 0. `undefined` without the gauge. */
export function rawGauge(id: DisplayValueId, actor: Obj | undefined): { current: number; max: number } | undefined {
	if (!GAUGE_VALUES.has(id)) return undefined;
	const g = obj(obj(actor?.vitals)?.[id]);
	return g ? { current: num(g.current), max: num(g.max) } : undefined;
}
const GAUGE_VALUES: ReadonlySet<DisplayValueId> = new Set(["health", "oxygen", "hunger", "thirst", "body_temperature"]);

/**
 * Full scale of a gauge. The game lowers `max` along with `current` (an injury caps the health that can come back), so
 * `current / max` would read 100 % while the game shows 80 %. Health, hunger and thirst go to 100; the game sends
 * oxygen from 0 to 1.
 */
function fullScale(id: "health" | "oxygen" | "hunger" | "thirst", max: number): number {
	return Math.max(id === "oxygen" && max <= 1 ? 1 : 100, max);
}

/**
 * Gauge in percent of its full scale. `max` below the full scale becomes `cap`: the value can only come back up to it.
 * Without the gauge → unavailable; without a `max`, health is still read (scale of 100), the others are unavailable.
 */
function percentOf(id: "health" | "oxygen" | "hunger" | "thirst", actor: Obj): Reading {
	const g = rawGauge(id, actor);
	if (!g || (g.max <= 0 && id !== "health")) return UNAVAILABLE;
	const full = fullScale(id, g.max);
	const percent = clamp((g.current / full) * 100, 0, 100);
	const reading: Reading = { available: true, kind: "percent", percent, level: gaugeLevel(percent) };
	if (g.max > 0 && g.max < full) reading.cap = Math.max((g.max / full) * 100, percent);
	return reading;
}

/**
 * Lit une donnée dans la section `actor` du flux. `actor` absente (ou périmée, donc `undefined`)
 * → indisponible ; champ scalaire absent dans une section présente → 0 / faux.
 */
export function readValue(id: DisplayValueId, actor: Obj | undefined): Reading {
	if (!actor) return UNAVAILABLE;
	const vitals = obj(actor.vitals) ?? {};
	const env = obj(actor.environment) ?? {};
	const state = obj(actor.state) ?? {};
	const plain = (value: number): Reading => ({ available: true, kind: "number", value, level: "none" });

	switch (id) {
		case "health":
		case "oxygen":
		case "hunger":
		case "thirst":
			return percentOf(id, actor);
		case "body_temperature": {
			const g = obj(vitals.body_temperature);
			if (!g) return UNAVAILABLE;
			const value = num(g.current);
			const bar = clamp(((value - BODY_SCALE.min) / (BODY_SCALE.max - BODY_SCALE.min)) * 100, 0, 100);
			return { available: true, kind: "number", value, bar, level: bodyLevel(value) };
		}
		case "external_temperature":
			return plain(num(env.external_temperature));
		case "heart_rate":
			return plain(num(vitals.heart_rate));
		case "gravity":
			return plain(num(vitals.gravity));
		case "pressure":
			return plain(num(vitals.pressure));
		case "radiation":
			return plain(num(env.ambient_radiation_rate));
		case "intoxication":
			return plain(num(vitals.intoxication_level));
		case "breathable":
			return { available: true, kind: "bool", value: env.breathable_atmosphere === true };
		case "balance": {
			const b = state.uec_balance;
			return { available: true, kind: "money", value: typeof b === "string" || typeof b === "number" ? String(b) : "0" };
		}
	}
}
