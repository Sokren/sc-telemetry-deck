// SPDX-License-Identifier: MPL-2.0
// Warning lights on the Instrument panel tab, where the player puts them in ⚙ Options > Display: a full-width strip
// at the top of the tab (default), inside the Ship card under the gauges, or none. The instrument_panel template
// stays as it is (a view made from it gets no lights): the lights are added to a copy, on this device only.
// Also here: the folded cards (a tap or a click on a card's title folds it), kept on this device, and the short summary
// a folded card shows beside its title. Cards fold on a phone or a tablet, and on a PC too if ⚙ Options says so.

import { remaining } from "./situation.js";

const FLIPPED = { on: "off", off: "on", "moving-on": "moving-off", "moving-off": "moving-on" };

/**
 * State a ship function shows as: `on` = lit. Same as its `state`, except the coupling: its API function is
 * `decoupled`, but it lights up when the ship is COUPLED and goes out when it is DECOUPLED.
 * @param {{ id: string, state: string } | undefined} f
 */
export const litState = (f) => (f?.id === "decoupled" ? (FLIPPED[f.state] ?? f.state) : (f?.state ?? "unknown"));

/** Words of the two sides of a switch, in the same order as `litState` (`on` = lit side). */
export const litWords = (f) => (f?.id === "decoupled" ? { on: f.words.off, off: f.words.on } : f?.words);

/** Places offered in ⚙ Options, the default first. */
export const LIGHTS_PLACES = ["top", "ship", "none"];

/**
 * Copy of the template with the warning lights where asked; the template itself is not changed.
 * @param {{ sections: Array<{ id: string, items: object[] }> }} view instrument_panel template
 * @param {string} place "top" | "ship" | "none" (anything else: none)
 * @param {string} title section title for the strip at the top
 */
export function withWarningLights(view, place, title) {
	const copy = structuredClone(view);
	const lights = { id: "annunciators", kind: "annunciators", size: 4 };
	if (place === "top") copy.sections.unshift({ id: "lights", title, width: "full", items: [lights] });
	else if (place === "ship") copy.sections.find((s) => s.id === "ship")?.items.push(lights);
	return copy;
}

/** Where cards fold, offered in ⚙ Options, the default first: on a phone or a tablet only, or everywhere. */
export const FOLD_PLACES = ["touch", "all"];

/** Storage key of the folded cards (section ids, JSON array). */
export const FOLDED_KEY = "sctd-instrument-folded";

/** Folded section ids saved on this device: strings only, no repeats; anything unreadable gives none. */
export function readFolded(raw) {
	try {
		const list = JSON.parse(raw ?? "[]");
		return Array.isArray(list) ? [...new Set(list.filter((x) => typeof x === "string" && x))] : [];
	} catch {
		return [];
	}
}

/** The list with `id` folded if it was open, or open again if it was folded. */
export function toggleFolded(list, id) {
	return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

const LIT = ["minor", "major"];
const pct = (i) => (i && i.percent !== undefined && i.text !== "—" ? `${i.text} ${i.unit}`.trim() : null);

/**
 * Summary of a folded card, from the game data only: `null` when there is nothing to show. `wide` (tablet) gives the
 * long form, otherwise the short one that fits a phone. Each part is a value in bold with a word before or after it.
 * @returns {{ level: "none" | "ok" | "warn" | "bad", parts: Array<{ before?: string, value: string, after?: string }> } | null}
 */
export function foldSummary(section, state, t, wide, now = Date.now()) {
	if (!state) return null;
	const ship = state.shipStatus;
	const sum = (parts, level = "none") => (parts.length ? { level, parts } : null);
	switch (section.id) {
		case "lights": {
			const list = ship?.annunciators ?? [];
			if (!list.length) return null;
			const lit = list.filter((a) => LIT.includes(a.state));
			if (!lit.length) return sum([{ value: t("sumOk") }], "ok");
			const level = lit.some((a) => a.state === "major") ? "bad" : "warn";
			return sum([{ value: String(lit.length), after: t(lit.length > 1 ? "sumAlerts" : "sumAlert") }], level);
		}
		case "ship": {
			if (!ship?.available) return null;
			const find = (id) => ship.instruments?.find((i) => i.id === id);
			const hull = pct(find("hull"));
			const shields = pct(find("shields"));
			const parts = [];
			if (hull) parts.push({ before: t("sumHull"), value: hull });
			if (wide && shields) parts.push({ before: t("sumShields"), value: shields });
			if (wide && ship.masterModeLabel) parts.push({ value: ship.masterModeLabel });
			return sum(parts);
		}
		case "quantum": {
			const q = ship?.available ? ship.quantum : null;
			if (!q || q.state === "off" || q.state === "idle" || q.state === "unknown") return null;
			if (q.state === "traveling") return sum([{ before: t("sumJump"), value: q.etaText }]);
			return sum([{ value: q.label }]);
		}
		case "functions": {
			const refs = section.items.filter((i) => i.kind === "ship_function").map((i) => i.ref);
			const fns = (state.ship ?? []).filter((f) => refs.includes(f.id) && f.state !== "unknown");
			if (!fns.length) return null;
			return sum([{ value: `${fns.filter((f) => litState(f) === "on").length}/${fns.length}`, after: "ON" }]);
		}
		case "character": {
			const refs = section.items.filter((i) => i.kind === "vital").map((i) => i.ref);
			const vitals = (state.vitals ?? []).filter((v) => refs.includes(v.id) && v.available && v.percent !== undefined);
			const parts = [];
			let level = "none";
			if (vitals.length) {
				const low = vitals.reduce((a, b) => (b.percent < a.percent ? b : a));
				parts.push({ before: low.label, value: pct(low) });
				if (low.level === "warn" || low.level === "bad") level = low.level;
			}
			const crime = state.character?.available ? state.character.crimeStat : null;
			if (wide && crime !== null && crime !== undefined) {
				parts.push({ before: "CrimeStat", value: String(crime) });
				if (crime > 0) level = "bad";
			}
			return sum(parts, level);
		}
		case "mission": {
			if (!state.character?.available) return null;
			const m = state.character.mission;
			if (!m) return sum([{ value: t("sumNone") }]);
			const parts = [];
			if (m.total) parts.push({ value: `${m.done}/${m.total}`, after: wide ? t("sumObjectives") : undefined });
			if (m.endsAt) parts.push({ value: remaining(m.endsAt, now, t) });
			return sum(parts);
		}
		case "perf": {
			const p = state.game?.available ? state.game.perf : null;
			if (!p) return null;
			const parts = [];
			if (p.fps != null) parts.push({ value: String(Math.round(p.fps)), after: "FPS" });
			if (wide && p.pingMs != null) parts.push({ value: String(Math.round(p.pingMs)), after: "ms" });
			return sum(parts);
		}
	}
	return null;
}
