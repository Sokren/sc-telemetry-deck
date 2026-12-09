// SPDX-License-Identifier: MPL-2.0
import type { IncomingMessage } from "node:http";
import qrcode from "qrcode-generator";
import type { DangerPolicy } from "../access.js";
import type { DeviceStore } from "../devices.js";
import { sourceOf, type Route } from "../http.js";
import { NULL_JOURNAL, type JournalLike } from "../journal.js";
import { isLoopback, type LanChange, type LanManager } from "../lan.js";

const VIEW_ID = /^[A-Za-z0-9_-]{1,32}$/;
const DANGER: readonly DangerPolicy[] = ["press", "confirm", "never"];
const pcOnly = { status: 403, json: { error: "forbidden", reason: "pc_only" } } as const;
/** Stream mark of a paired device (`EventHub.connect`, `closeFor`). */
export const deviceStream = (id: string) => `device:${id}`;

export type LanRoutesDeps = {
	lan: LanManager;
	devices: DeviceStore;
	/** L'appel vient-il du PC lui-même ? Seul le PC règle l'accès réseau, invite et retire les appareils. */
	isLocal: (req: IncomingMessage) => boolean;
	/** Adresses distantes des pages connectées (flux d'événements ouverts). */
	remotes: () => string[];
	/** Marks of the open streams (`device:<id>` for a paired device). */
	streams: () => string[];
	/** Marks of the open streams that came over plain HTTP (absent: none known). */
	plainStreams?: () => string[];
	/** Closes the streams of a removed device. */
	closeDevice: (id: string) => void;
	/** Historique : accès réseau activé / coupé, appareil ajouté ou retiré (jamais son jeton ni son nom). */
	journal?: JournalLike;
};

function parseChange(x: unknown): LanChange | undefined {
	if (!x || typeof x !== "object" || Array.isArray(x)) return undefined;
	const o = x as Record<string, unknown>;
	const change: LanChange = {};
	for (const key of ["enabled", "all", "https", "http"] as const) {
		if (o[key] === undefined) continue;
		if (typeof o[key] !== "boolean") return undefined;
		change[key] = o[key];
	}
	if (o.network !== undefined) {
		if (typeof o.network !== "string" || !o.network || o.network.length > 256) return undefined;
		change.network = o.network;
	}
	if (o.dangerous !== undefined) {
		if (!DANGER.includes(o.dangerous as DangerPolicy)) return undefined;
		change.dangerous = o.dangerous as DangerPolicy;
	}
	return change;
}

/** Tablette / téléphone : accès depuis le réseau local, invitation (QR code), appareils appairés. Réservé au PC. */
export function lanRoutes(deps: LanRoutesDeps): Route[] {
	const journal = deps.journal ?? NULL_JOURNAL;
	const state = async () => {
		const s = await deps.lan.state();
		const remotes = deps.remotes();
		const others = new Set(remotes.filter((a) => !isLoopback(a))).size;
		const open = new Set(deps.streams());
		const plain = new Set(deps.plainStreams?.() ?? []);
		// Connected device: how (one plain HTTP page is enough to say « http »).
		const paired = deps.devices.list().map((d) => {
			const mark = deviceStream(d.id);
			const connected = open.has(mark);
			return { ...d, connected, ...(connected ? { scheme: plain.has(mark) ? ("http" as const) : ("https" as const) } : {}) };
		});
		const code = deps.devices.inviteCode();
		const invite = deps.devices.inviteState();
		return {
			...s,
			devices: { pc: remotes.some(isLoopback), others },
			paired,
			// Invitation link only while one waits (and only for the PC, like everything here).
			...(invite ? { invite: code && s.url ? { ...invite, url: `${s.url}?pair=${code}` } : invite } : {}),
		};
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
				const was = await deps.lan.state();
				const before = was.enabled;
				const result = await deps.lan.set(change);
				if (result === "scheme_required") return { status: 400, json: { error: "scheme_required" } };
				if (result !== "ok") return { status: 500, json: { error: "listen_failed" } };
				const now = await deps.lan.state();
				// Access turned off: a waiting invitation ends with it.
				if (!now.enabled) deps.devices.cancelInvite();
				if (now.enabled !== before) journal.audit(now.enabled ? "lan_enabled" : "lan_disabled", sourceOf(caller));
				if (now.https !== was.https) journal.audit(now.https ? "lan_https_on" : "lan_https_off", sourceOf(caller));
				if (now.http !== was.http) journal.audit(now.http ? "lan_http_on" : "lan_http_off", sourceOf(caller));
				return { status: 200, json: await state() };
			},
		},
		{
			method: "POST",
			path: "/api/v1/lan/invite",
			handle: async ({ req }) => {
				if (!deps.isLocal(req)) return pcOnly;
				const s = await deps.lan.state();
				if (!s.enabled) return { status: 409, json: { error: "lan_disabled" } };
				if (!s.url) return { status: 404, json: { error: "no_network" } };
				deps.devices.invite();
				return { status: 200, json: await state() };
			},
		},
		{
			method: "DELETE",
			path: "/api/v1/lan/invite",
			handle: async ({ req }) => {
				if (!deps.isLocal(req)) return pcOnly;
				deps.devices.cancelInvite();
				return { status: 200, json: await state() };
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
				const code = deps.devices.inviteCode();
				if (!code) return { status: 409, json: { error: "no_invite" } };
				const view = query.get("view");
				// QR in plain HTTP, only on request and only while HTTP is open (the page shows it in red).
				const plain = query.get("scheme") === "http";
				if (plain && !s.http) return { status: 409, json: { error: "http_closed" } };
				const base = plain ? s.url.replace(/^https:/, "http:") : s.url;
				const url = `${base}?pair=${code}${view && VIEW_ID.test(view) ? `&view=${view}` : ""}`;
				const qr = qrcode(0, "M");
				qr.addData(url);
				qr.make();
				return { status: 200, text: qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true }), contentType: "image/svg+xml" };
			},
		},
		{
			method: "DELETE",
			path: "/api/v1/lan/devices/{id}",
			handle: async ({ req, params, caller }) => {
				if (!deps.isLocal(req)) return pcOnly;
				if (!deps.devices.remove(params.id)) return { status: 404, json: { error: "not_found" } };
				journal.audit("device_removed", sourceOf(caller), { data: { device: params.id } });
				// After the answer: only that device's streams end.
				setImmediate(() => deps.closeDevice(params.id));
				return { status: 200, json: await state() };
			},
		},
		{
			// Rename from the PC (a device proposes « Android », « iPad »…). Its own path: `/devices/self` stays the device's.
			method: "PUT",
			path: "/api/v1/lan/devices/{id}/name",
			maxBody: 1024,
			handle: async ({ req, params, body }) => {
				if (!deps.isLocal(req)) return pcOnly;
				if (!deps.devices.has(params.id)) return { status: 404, json: { error: "not_found" } };
				const r = deps.devices.rename(params.id, (body as { name?: unknown } | undefined)?.name);
				return r ? { status: 200, json: await state() } : { status: 400, json: { error: "invalid_name" } };
			},
		},
		{
			method: "DELETE",
			path: "/api/v1/lan/devices",
			handle: async ({ req, caller }) => {
				if (!deps.isLocal(req)) return pcOnly;
				const ids = deps.devices.removeAll();
				if (ids.length) journal.audit("device_removed", sourceOf(caller), { data: { count: ids.length } });
				setImmediate(() => ids.forEach(deps.closeDevice));
				return { status: 200, json: await state() };
			},
		},
	];
}

/**
 * Routes of the devices themselves (not administration): pairing with the invitation code (no token yet), and a
 * device renaming itself.
 */
export function deviceRoutes(deps: { devices: DeviceStore; journal?: JournalLike }): Route[] {
	return [
		{
			method: "POST",
			path: "/api/v1/lan/pair",
			public: true,
			maxBody: 1024,
			handle: async ({ body }) => {
				const o = (body && typeof body === "object" ? body : {}) as { code?: unknown; name?: unknown };
				const r = deps.devices.pair(typeof o.code === "string" ? o.code : "", o.name);
				if (r === "invite_invalid") return { status: 410, json: { error: "invite_invalid" } };
				if (r === "too_many") return { status: 409, json: { error: "too_many_devices" } };
				(deps.journal ?? NULL_JOURNAL).audit("device_paired", "app", { data: { device: r.device.id } });
				return { status: 200, json: r };
			},
		},
		{
			method: "PUT",
			path: "/api/v1/lan/devices/self",
			maxBody: 1024,
			handle: async ({ body, caller }) => {
				// Not a paired device's own token (the PC's, an external one): there is no such device.
				if (caller.kind !== "mobile" || !caller.device) return { status: 404, json: { error: "not_a_device" } };
				const r = deps.devices.rename(caller.device, (body as { name?: unknown } | undefined)?.name);
				return r ? { status: 200, json: r } : { status: 400, json: { error: "invalid_name" } };
			},
		},
	];
}
