// SPDX-License-Identifier: MPL-2.0
import type { ConditionTracker } from "../../display/condition.js";
import type { CountermeasureTracker } from "../../display/countermeasures.js";
import type { ShieldTracker } from "../../display/shields.js";
import type { TelemetryHub } from "../../telemetry/hub.js";
import type { Route } from "../http.js";
import { characterOf, gameOf, shipStatusOf } from "../panels.js";

/** Données des onglets Personnage et Vaisseau de la page, en lecture pour tout logiciel. */
export function panelRoutes(deps: { hub: Pick<TelemetryHub, "section">; countermeasures: CountermeasureTracker; shields?: ShieldTracker; condition?: ConditionTracker }): Route[] {
	return [
		{
			method: "GET",
			path: "/api/v1/game",
			right: "read.game",
			handle: async ({ lang }) => ({ status: 200, json: gameOf(deps.hub.section("game"), lang) }),
		},
		{
			method: "GET",
			path: "/api/v1/character",
			right: "read.character",
			handle: async ({ lang }) => ({ status: 200, json: characterOf(deps.hub.section("actor"), lang, deps.condition?.current(deps.hub.section("actor"))) }),
		},
		{
			method: "GET",
			path: "/api/v1/ship/status",
			right: "read.ship",
			handle: async ({ lang }) => ({ status: 200, json: shipStatusOf(deps.hub.section("vehicle"), deps.hub.section("actor"), lang, {
					weapons: deps.hub.section("weapons"),
					tracker: deps.countermeasures,
					shields: deps.shields,
				}),
			}),
		},
	];
}
