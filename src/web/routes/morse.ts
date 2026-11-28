// SPDX-License-Identifier: MPL-2.0
import type { Caller } from "../access.js";
import type { Route } from "../http.js";
import { MorseControl, type MorseRequest } from "../morse-control.js";
import { capabilitiesOf } from "../rights.js";

/** Le morse envoie des actions de phares en rafale : il demande `morse.send` ET `actions.lights_controller`. */
const mayMorse = (caller: Caller) => {
	const can = capabilitiesOf(caller, ["lights_controller"]);
	return can["morse.send"] === true && can["actions.lights_controller"] === true;
};
const refused = { status: 403, json: { error: "forbidden", reason: "level" } } as const;

export function morseRoutes(deps: { morse: MorseControl }): Route[] {
	return [
		{
			method: "POST",
			path: "/api/v1/morse",
			right: "dynamic",
			handle: async ({ body, caller }) => {
				if (!mayMorse(caller)) return refused;
				const request = (body && typeof body === "object" ? body : {}) as MorseRequest;
				const result = deps.morse.start(request);
				if (result === "busy") return { status: 409, json: { error: "already_playing" } };
				if (result === "empty") return { status: 422, json: { error: "nothing_to_send" } };
				return { status: 202, json: MorseControl.settings(request) };
			},
		},
		{
			method: "DELETE",
			path: "/api/v1/morse",
			right: "dynamic",
			handle: async ({ caller }) => {
				if (!mayMorse(caller)) return refused;
				return deps.morse.stop() ? { status: 204 } : { status: 404, json: { error: "not_playing" } };
			},
		},
	];
}
