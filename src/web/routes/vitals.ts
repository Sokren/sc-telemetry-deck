// SPDX-License-Identifier: MPL-2.0
import type { Lang } from "../../catalog/labels.js";
import { toView } from "../../display/format.js";
import { DISPLAY_VALUES, isDisplayValueId, rawGauge, readValue, type DisplayValueId } from "../../display/values.js";
import type { TelemetryHub } from "../../telemetry/hub.js";
import en from "../labels.en.json" with { type: "json" };
import fr from "../labels.fr.json" with { type: "json" };
import type { Route } from "../http.js";

export type Vital = {
	id: DisplayValueId;
	label: string;
	available: boolean;
	text: string;
	unit: string;
	percent?: number;
	/** Solde seulement : montant brut en chiffres (le texte est compact : 12,3 k), mis en forme par la page. */
	amount?: string;
	/** Yes / no values only (breathable air): the raw value, `text` being a word in the page's language. */
	value?: boolean;
	/** Intoxication only: the game's level, 0 sober, 1 mild, 2 intoxicated, 3 overdose (`text` is its word). */
	step?: number;
	/** Gauges only: `current` and `max` as the game sends them (oxygen goes from 0 to 1, the others to 100). */
	current?: number;
	max?: number;
	/** When the game lowers a gauge's max (e.g. health after an injury): the most it can come back to, in percent (0–100). */
	cap?: number;
	level: "ok" | "warn" | "bad" | "none";
};

/** Intoxication level from the game (`actor.vitals.intoxication_level`, CIG: 0 sober … 3 overdosed) → color. */
const INTOX_LEVEL: Vital["level"][] = ["ok", "warn", "bad", "bad"];

/** Constante du perso telle qu'affichée sur une touche Actor Display, en données. */
export function vitalOf(id: DisplayValueId, actor: Record<string, unknown> | undefined, lang: Lang): Vital {
	const reading = readValue(id, actor);
	const view = toView(id, reading, lang);
	const vital: Vital = { id, label: view.long, available: reading.available, text: view.text, unit: view.unit, level: "none" };
	const gauge = rawGauge(id, actor);
	if (gauge) {
		// Three decimals: enough for oxygen (0–1), without an event for each tiny change.
		vital.current = Math.round(gauge.current * 1000) / 1000;
		vital.max = Math.round(gauge.max * 1000) / 1000;
	}
	if (reading.available && reading.kind === "percent") vital.percent = Math.round(reading.percent * 10) / 10;
	if (reading.available && reading.kind === "percent" && reading.cap !== undefined) vital.cap = Math.round(reading.cap * 10) / 10;
	if (reading.available && (reading.kind === "percent" || reading.kind === "number")) vital.level = reading.level;
	if (reading.available && reading.kind === "money") vital.amount = reading.value;
	if (reading.available && reading.kind === "bool") vital.value = reading.value;
	if (id === "intoxication" && reading.available && reading.kind === "number") {
		const step = Math.min(3, Math.max(0, Math.round(reading.value)));
		vital.step = step;
		vital.text = (lang === "fr" ? fr : en).intoxication[step];
		vital.level = INTOX_LEVEL[step];
	}
	return vital;
}

export function vitalRoutes(deps: { hub: Pick<TelemetryHub, "section"> }): Route[] {
	return [
		{
			method: "GET",
			path: "/api/v1/vitals",
			right: "read.character",
			handle: async ({ lang }) => ({ status: 200, json: DISPLAY_VALUES.map((id) => vitalOf(id, deps.hub.section("actor"), lang)) }),
		},
		{
			method: "GET",
			path: "/api/v1/vitals/{id}",
			right: "read.character",
			handle: async ({ params, lang }) =>
				isDisplayValueId(params.id)
					? { status: 200, json: vitalOf(params.id, deps.hub.section("actor"), lang) }
					: { status: 404, json: { error: "not_found" } },
		},
	];
}
