// SPDX-License-Identifier: MPL-2.0
import type { IncomingMessage } from "node:http";
import { DEFAULT_GAME_ADDRESS, formatGameAddress, parseGameAddress } from "../../game/address.js";
import type { GameAuth } from "../../game/auth.js";
import type { WebSettings } from "../config.js";
import type { Route } from "../http.js";
import { NULL_JOURNAL, type JournalLike } from "../journal.js";

const pcOnly = { status: 403, json: { error: "forbidden", reason: "pc_only" } } as const;
const badAddress = { status: 400, json: { error: "bad_address" } } as const;
const fixedByEnv = { status: 409, json: { error: "fixed_by_env" } } as const;

export type GameAddressRoutesDeps = {
	settings: WebSettings;
	save: () => void;
	/** Passphrase state starts again: the game at the new address may want another one. */
	auth: GameAuth;
	/** Only the PC reads or sets the game address (like the passphrase). */
	isLocal: (req: IncomingMessage) => boolean;
	journal?: JournalLike;
	/** `SCTD_GAME_ADDRESS` was set at start: the address in use is that one, the setting cannot change it. */
	fixed: boolean;
	/** The address in use when fixed (else the setting). */
	current?: () => string;
	/** Connects to the game at this address at once. */
	apply: (address: string) => void;
};

/** `GET` / `PUT /api/v1/game/address`: where the app finds the game (this PC or the private network). PC only. */
export function gameAddressRoutes(deps: GameAddressRoutesDeps): Route[] {
	const journal = deps.journal ?? NULL_JOURNAL;
	const view = () => {
		const text = deps.fixed && deps.current ? deps.current() : (deps.settings.gameAddress ?? DEFAULT_GAME_ADDRESS);
		const a = parseGameAddress(text);
		const address = a ? formatGameAddress(a) : text;
		const host = a?.host ?? text;
		const port = a?.port ?? 0;
		return { address, host, port, local: a?.local ?? false, default: address === DEFAULT_GAME_ADDRESS, fixed: deps.fixed };
	};
	return [
		{
			method: "GET",
			path: "/api/v1/game/address",
			handle: async ({ req }) => (deps.isLocal(req) ? { status: 200, json: view() } : pcOnly),
		},
		{
			method: "PUT",
			path: "/api/v1/game/address",
			handle: async ({ req, body }) => {
				if (!deps.isLocal(req)) return pcOnly;
				if (deps.fixed) return fixedByEnv;
				const text = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>).address : undefined;
				if (typeof text !== "string") return { status: 400, json: { error: "bad_request" } };
				const a = parseGameAddress(text);
				if (!a) return badAddress;
				const address = formatGameAddress(a);
				if (address === DEFAULT_GAME_ADDRESS) delete deps.settings.gameAddress;
				else deps.settings.gameAddress = address;
				deps.save();
				deps.auth.setRemote(!a.local);
				deps.auth.restart();
				deps.apply(address);
				journal.audit("game_address_changed", "app", { data: { local: a.local, port: a.port } });
				return { status: 200, json: view() };
			},
		},
	];
}
