// SPDX-License-Identifier: MPL-2.0
// GET /api/v1/raw?path=…: raw telemetry values by schema path (« raw field » tiles).
import type { FieldInfo } from "../../game/schema-fields.js";
import type { TelemetryHub } from "../../telemetry/hub.js";
import type { Route } from "../http.js";
import { RAW_PATH, readRawValue, type RawValue } from "../raw-values.js";
import { capabilitiesOf } from "../rights.js";
import { SECTION_RIGHTS } from "./telemetry.js";

const MAX_PATHS = 40;

export function rawRoutes(deps: { hub: Pick<TelemetryHub, "sections">; fields: () => Map<string, FieldInfo>; now?: () => number }): Route[] {
	const now = deps.now ?? Date.now;
	return [
		{
			method: "GET",
			path: "/api/v1/raw",
			right: "read.telemetry",
			handle: async ({ query, caller }) => {
				const paths = [...new Set(query.getAll("path"))];
				if (!paths.length || paths.length > MAX_PATHS || paths.some((p) => !RAW_PATH.test(p))) return { status: 400, json: { error: "bad_path" } };
				// Same rule as /telemetry/{section}: the actor section needs read.character, the ship ones read.ship…
				const can = capabilitiesOf(caller, []);
				if (paths.some((p) => SECTION_RIGHTS[p.split(".")[0]!] && can[SECTION_RIGHTS[p.split(".")[0]!]!] !== true))
					return { status: 403, json: { error: "forbidden", reason: "level" } };
				const sections = deps.hub.sections();
				const fields = deps.fields();
				const t = now();
				const values: Record<string, RawValue> = {};
				for (const p of paths) values[p] = readRawValue(sections, fields, p, t);
				return { status: 200, json: { values } };
			},
		},
	];
}
