// SPDX-License-Identifier: MPL-2.0
import type { IncomingMessage } from "node:http";
import qrcode from "qrcode-generator";
import { sourceOf, type Route } from "../http.js";
import { NULL_JOURNAL, type JournalLike } from "../journal.js";
import { isLoopback, type LanChange, type LanManager } from "../lan.js";

const VIEW_ID = /^[A-Za-z0-9_-]{1,32}$/;
const pcOnly = { status: 403, json: { error: "pc_only" } } as const;

export type LanRoutesDeps = {
	lan: LanManager;
	/** L'appel vient-il du PC lui-même ? Seul le PC règle l'accès réseau et voit le lien. */
	isLocal: (req: IncomingMessage) => boolean;
	/** Adresses distantes des pages connectées (flux d'événements ouverts). */
	remotes: () => string[];
	/** Nouveau jeton mobile : ferme les flux des mobiles (ils devront rescanner le lien). */
	onToken: () => void;
	/** Historique : accès réseau activé / coupé, nouveau jeton mobile (jamais sa valeur). */
	journal?: JournalLike;
};

function parseChange(x: unknown): LanChange | undefined {
	if (!x || typeof x !== "object" || Array.isArray(x)) return undefined;
	const o = x as Record<string, unknown>;
	const change: LanChange = {};
	for (const key of ["enabled", "all"] as const) {
		if (o[key] === undefined) continue;
		if (typeof o[key] !== "boolean") return undefined;
		change[key] = o[key];
	}
	if (o.network !== undefined) {
		if (typeof o.network !== "string" || !o.network || o.network.length > 256) return undefined;
		change.network = o.network;
	}
	return change;
}

/** Tablette / téléphone : accès depuis le réseau local, jeton, QR code. Réservé au PC. */
export function lanRoutes(deps: LanRoutesDeps): Route[] {
	const state = async () => {
		const remotes = deps.remotes();
		const others = new Set(remotes.filter((a) => !isLoopback(a))).size;
		return { ...(await deps.lan.state()), devices: { pc: remotes.some(isLoopback), others } };
	};
	return [
		{
			method: "GET",
			path: "/api/v1/lan",
			handle: async ({ req }) => (deps.isLocal(req) ? { status: 200, json: await state() } : pcOnly),
		},
		{
			method: "PUT",
			path: "/api/v1/lan",
			handle: async ({ req, body, caller }) => {
				if (!deps.isLocal(req)) return pcOnly;
				const change = parseChange(body);
				if (!change) return { status: 400, json: { error: "invalid_lan" } };
				const before = (await deps.lan.state()).enabled;
				const result = await deps.lan.set(change);
				if (result !== "ok") return { status: 500, json: { error: "listen_failed" } };
				const now = await state();
				if (now.enabled !== before) (deps.journal ?? NULL_JOURNAL).audit(now.enabled ? "lan_enabled" : "lan_disabled", sourceOf(caller));
				return { status: 200, json: now };
			},
		},
		{
			method: "POST",
			path: "/api/v1/lan/token",
			handle: async ({ req, caller }) => {
				if (!deps.isLocal(req)) return pcOnly;
				const token = deps.lan.rotateMobileToken();
				(deps.journal ?? NULL_JOURNAL).audit("mobile_token_renewed", sourceOf(caller));
				// Après la réponse : seuls les flux ouverts avec le jeton mobile sont fermés (la page du PC reste connectée).
				setImmediate(deps.onToken);
				return { status: 200, json: { token } };
			},
		},
		{
			method: "GET",
			path: "/api/v1/lan/qr",
			handle: async ({ req, query }) => {
				if (!deps.isLocal(req)) return pcOnly;
				const s = await deps.lan.state();
				if (!s.enabled) return { status: 409, json: { error: "lan_disabled" } };
				if (!s.url) return { status: 404, json: { error: "no_network" } };
				const view = query.get("view");
				const url = view && VIEW_ID.test(view) ? `${s.url}&view=${view}` : s.url;
				const qr = qrcode(0, "M");
				qr.addData(url);
				qr.make();
				return { status: 200, text: qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true }), contentType: "image/svg+xml" };
			},
		},
	];
}
