// SPDX-License-Identifier: MPL-2.0
// « Effects » card of the RPG sheet: states computed from values the app already sends (no new game data).

/** Number from the app's text (French « 12,5 » or English « 12.5 »); NaN when there is none. */
const numberOf = (text) => Number.parseFloat(String(text ?? "").replace(/\s/g, "").replace(",", "."));
/** Gauge level → tone of the effect: warn = mid, bad = bad, otherwise none. */
const toneOf = (level) => (level === "bad" ? "bad" : level === "warn" ? "mid" : null);
const YES = new Set(["oui", "yes"]);

/**
 * Effects on the character and wanted level, in display order (good first).
 * @param {any} state live state (`character`, `vitals`)
 * @returns {{ effects: { id: string, tone: "good" | "mid" | "bad" }[], wanted: number | null } | null} null when no character
 */
export function effectsOf(state) {
	const c = state?.character;
	if (!c?.available) return null;
	const vital = (id) => state.vitals?.find((v) => v.id === id && v.available);
	const effects = [];
	const add = (id, tone) => tone && effects.push({ id, tone });

	if (c.armistice) add("armistice", "good");
	const air = vital("breathable");
	if (air) add(YES.has(String(air.text).toLowerCase()) ? "breathable" : "unbreathable", YES.has(String(air.text).toLowerCase()) ? "good" : "bad");
	add("hurt", toneOf(vital("health")?.level));
	add("low_oxygen", toneOf(vital("oxygen")?.level));
	add("hungry", toneOf(vital("hunger")?.level));
	add("thirsty", toneOf(vital("thirst")?.level));
	const iv = vital("intoxication");
	// `step` since the level words; before that, only the number in `text`.
	const intox = iv?.step ?? (numberOf(iv?.text) > 0 ? 1 : 0);
	if (intox >= 3) add("overdose", "bad");
	else if (intox > 0) add("intoxicated", intox >= 2 ? "bad" : "mid");
	if (numberOf(vital("radiation")?.text) > 0) add("irradiated", "mid");
	const body = vital("body_temperature");
	const bodyTone = toneOf(body?.level);
	if (bodyTone) add(numberOf(body.text) < 36.5 ? "cold" : "hot", bodyTone);

	return { effects, wanted: typeof c.crimeStat === "number" ? c.crimeStat : null };
}

/** Icon of each effect. */
export const EFFECT_ICON = {
	armistice: "🛡",
	breathable: "🌬",
	unbreathable: "😮‍💨",
	hurt: "🩸",
	low_oxygen: "🫁",
	hungry: "🍖",
	thirsty: "💧",
	intoxicated: "🍺",
	overdose: "☠",
	irradiated: "☢",
	cold: "🥶",
	hot: "🥵",
};

const el = (tag, cls, text) => {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text !== undefined) e.textContent = text;
	return e;
};

/** « Effects » card: effect chips (or « none »), then the wanted level in stars (CrimeStat, 5 at most). */
export function effectsCard(state, t) {
	const box = el("div", "shipcard fxcard");
	const fx = effectsOf(state);
	if (!fx) {
		box.append(el("p", "hint", t("notSpawned")));
		return box;
	}
	const chips = el("div", "fx-list");
	if (!fx.effects.length) chips.append(el("span", "fx-none", t("fxNone")));
	for (const e of fx.effects) chips.append(el("span", `fx ${e.tone}`, `${EFFECT_ICON[e.id]} ${t(`fx_${e.id}`)}`));
	box.append(chips);
	if (fx.wanted !== null) {
		const row = el("div", "fx-wanted");
		const n = Math.min(Math.max(fx.wanted, 0), 5);
		const stars = el("span", `fx-stars${fx.wanted > 0 ? " bad" : ""}`, "★".repeat(n));
		stars.append(el("i", "", "★".repeat(5 - n)));
		row.append(el("span", "sc-l", t("fxWanted")), stars, el("span", "fx-cs", `${t("crimeStat")} ${fx.wanted}`));
		box.append(row);
	}
	return box;
}
