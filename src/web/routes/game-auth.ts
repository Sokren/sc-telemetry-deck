// SPDX-License-Identifier: MPL-2.0
import type { IncomingMessage } from "node:http";
import { GameAuth, cleanPassphrase, parseAuthConfig, type ChannelMode } from "../../game/auth.js";
import { savedPassphrase, type WebSettings } from "../config.js";
import type { Route } from "../http.js";
import { NULL_JOURNAL, type JournalLike } from "../journal.js";

const pcOnly = { status: 403, json: { error: "forbidden", reason: "pc_only" } } as const;
const badRequest = { status: 400, json: { error: "bad_request" } } as const;
const badPassphrase = { status: 400, json: { error: "bad_passphrase" } } as const;
const MODES: readonly ChannelMode[] = ["auto", "live", "ptu", "other"];
const FIELDS = ["live", "ptu", "other"] as const;

export type GameAuthRoutesDeps = {
	auth: GameAuth;
	settings: WebSettings;
	save: () => void;
	/** Only the PC sets or reads the passphrase state (like external access). */
	isLocal: (req: IncomingMessage) => boolean;
	/** History: passphrases changed (which ones are set, never a value). */
	journal?: JournalLike;
	/** Reopens the game stream at once with the new passphrase (otherwise only at its next reconnection). */
	reconnect?: () => void;
};

/**
 * The game passphrase settings of the app, with the last accepted channel saved in `settings.json`
 * (only its name), so it is tried first at the next start.
 */
export function gameAuthFromSettings(settings: WebSettings, save: () => void): GameAuth {
	const auth: GameAuth = new GameAuth(parseAuthConfig(settings.gamePassphrase), () => {
		const last = auth.lastGood();
		if (!last || settings.gamePassphrase?.lastChannel === last) return;
		settings.gamePassphrase = { ...settings.gamePassphrase, lastChannel: last };
		save();
	});
	return auth;
}

/** `GET` / `PUT /api/v1/game/passphrase`: which passphrases are set (never their value), channel, state. PC only. */
export function gameAuthRoutes(deps: GameAuthRoutesDeps): Route[] {
	const journal = deps.journal ?? NULL_JOURNAL;
	const view = () => {
		const c = deps.auth.config();
		return { live: { set: c.live }, ptu: { set: c.ptu }, other: { set: c.other, on: c.otherOn }, mode: c.mode, remote: deps.auth.remote(), status: deps.auth.status() };
	};
	return [
		{
			method: "GET",
			path: "/api/v1/game/passphrase",
			handle: async ({ req }) => (deps.isLocal(req) ? { status: 200, json: view() } : pcOnly),
		},
		{
			method: "PUT",
			path: "/api/v1/game/passphrase",
			handle: async ({ req, body }) => {
				if (!deps.isLocal(req)) return pcOnly;
				if (!body || typeof body !== "object" || Array.isArray(body)) return badRequest;
				const o = body as Record<string, unknown>;
				const cfg = parseAuthConfig(deps.settings.gamePassphrase);
				for (const key of FIELDS) {
					const v = o[key];
					if (v === undefined) continue;
					if (v !== null && typeof v !== "string") return badRequest;
					let clean: string | undefined;
					try {
						clean = cleanPassphrase(v);
					} catch {
						return badPassphrase;
					}
					if (clean) cfg[key] = clean;
					else delete cfg[key];
				}
				if (o.otherOn !== undefined) {
					if (typeof o.otherOn !== "boolean") return badRequest;
					cfg.otherOn = o.otherOn;
				}
				if (o.mode !== undefined) {
					if (!MODES.includes(o.mode as ChannelMode)) return badRequest;
					cfg.mode = o.mode as ChannelMode;
				}
				const saved = savedPassphrase(cfg);
				if (saved) deps.settings.gamePassphrase = saved;
				else delete deps.settings.gamePassphrase;
				deps.save();
				deps.auth.set(cfg);
				deps.reconnect?.();
				journal.audit("game_passphrase_changed", "app", {
					data: { live: !!cfg.live, ptu: !!cfg.ptu, other: !!cfg.other, otherOn: cfg.otherOn === true, mode: cfg.mode },
				});
				return { status: 200, json: view() };
			},
		},
	];
}
