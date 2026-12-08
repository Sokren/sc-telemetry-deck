// SPDX-License-Identifier: MPL-2.0
import type { TelemetryHub } from "../../telemetry/hub.js";
import type { Route } from "../http.js";
import { capabilitiesOf } from "../rights.js";

/**
 * Droit de lecture d'une section brute, en plus de `read.telemetry` : la section du perso dit la même chose que
 * `/character` et `/vitals`, celles du vaisseau la même chose que `/ship/*`. Un droit retiré n'est lisible nulle part.
 */
export const SECTION_RIGHTS: Record<string, string> = {
	actor: "read.character",
	vehicle: "read.ship",
	weapons: "read.ship",
	turret: "read.ship",
	force_feedback: "read.ship",
	game: "read.game",
};

/** Dernière section brute du flux (`actor`, `vehicle`…), si elle a moins de 3 s. */
export function telemetryRoutes(deps: { hub: Pick<TelemetryHub, "section"> }): Route[] {
	return [
		{
			method: "GET",
			path: "/api/v1/telemetry/{section}",
			right: "read.telemetry",
			handle: async ({ params, caller }) => {
				const needed = SECTION_RIGHTS[params.section];
				if (needed && capabilitiesOf(caller, [])[needed] !== true) return { status: 403, json: { error: "forbidden", reason: "level" } };
				const section = deps.hub.section(params.section);
				return section ? { status: 200, json: section } : { status: 404, json: { error: "no_data" } };
			},
		},
	];
}
