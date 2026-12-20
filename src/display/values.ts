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
	/** `cap` (health only): the most health can come back to, in percent, when the game lowers its max (an injury). */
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

/**
 * Health is read on a fixed scale of 100: the game lowers `max` along with `current` (an injury caps the health that can
 * come back), so `current / max` would read 100 % while the game shows 95 %.
 */
const HEALTH_SCALE = 100;

/**
 * Jauge `Gauge{current, max}` en pourcentage borné ; sous-message absent ou sans `max` → indisponible.
 * `scale` remplace `max` comme référence quand elle est donnée (santé).
 */
function percentOf(gauge: unknown, scale?: number): Reading {
	const g = obj(gauge);
	if (!g) return UNAVAILABLE;
	const max = scale ?? num(g.max);
	if (max <= 0) return UNAVAILABLE;
	const percent = clamp((num(g.current) / max) * 100, 0, 100);
	return { available: true, kind: "percent", percent, level: gaugeLevel(percent) };
}

/**
 * Health's `max` from the game, in percent of the fixed scale, when it is below 100 (an injury): health can only come
 * back up to it. No cap when `max` is absent (proto3 drops 0) or at the full scale.
 */
function withHealthCap(reading: Reading, gauge: unknown): Reading {
	if (!reading.available || reading.kind !== "percent") return reading;
	const max = num(obj(gauge)?.max);
	if (max <= 0) return reading;
	const cap = clamp((max / HEALTH_SCALE) * 100, 0, 100);
	return cap < 100 ? { ...reading, cap: Math.max(cap, reading.percent) } : reading;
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
			return withHealthCap(percentOf(vitals.health, HEALTH_SCALE), vitals.health);
		case "oxygen":
		case "hunger":
		case "thirst":
			return percentOf(vitals[id]);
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
