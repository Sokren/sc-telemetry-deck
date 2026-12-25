// SPDX-License-Identifier: MPL-2.0
// Overlays (⚙ Options › Links › Overlays): list, places, shared state with the overlay program. Admin token
// only, from the PC; the page of an overlay itself reads `/api/v1/overlays/page` with the read-only overlay key.
import type { IncomingMessage } from "node:http";
import type { Lang } from "../../catalog/labels.js";
import type { Route } from "../http.js";
import { naturalWidth, type OverlaySource, type OverlayStore } from "../overlays.js";

const pcOnly = { status: 403, json: { error: "forbidden", reason: "pc_only" } } as const;
const badRequest = { status: 400, json: { error: "bad_request" } } as const;
const notFound = { status: 404, json: { error: "not_found" } } as const;

export type OverlayProgram = {
	/** The overlay program is next to the app. */
	installed: () => boolean;
	/** Starts it (it does nothing when one already runs); `false`: it could not be started. */
	start: () => boolean;
};

export type OverlayDeps = {
	store: OverlayStore;
	sources: (lang: Lang) => OverlaySource[];
	program: OverlayProgram;
	/** Read-only key put in the address of an overlay page (made on first use). */
	key: () => string;
	isLocal: (req: IncomingMessage) => boolean;
};

/** Answer of every admin route: the list and the shared state. Addresses are paths: the caller knows the app's port. */
function stateOf(d: OverlayDeps, lang: Lang) {
	return {
		overlays: d.sources(lang).map((s) => ({
			id: s.id,
			kind: s.kind,
			name: s.name,
			tab: s.tab,
			from: s.from,
			naturalWidth: naturalWidth(s, d.store.place(s).hide),
			...(s.parts ? { parts: s.parts } : {}),
			...(s.height ? { naturalHeight: s.height } : {}),
			url: s.url ?? `/?overlay=${encodeURIComponent(s.id)}&t=${d.key()}`,
			...d.store.place(s),
		})),
		placing: d.store.placing,
		hidden: d.store.hidden,
		...(d.store.look["sctd-lang"] ? { lang: d.store.look["sctd-lang"] } : {}),
		program: { installed: d.program.installed(), running: d.store.running },
	};
}

export function overlayRoutes(d: OverlayDeps): Route[] {
	const { store } = d;
	const guard =
		(handle: Route["handle"]): Route["handle"] =>
		async (ctx) =>
			d.isLocal(ctx.req) ? handle(ctx) : pcOnly;
	return [
		{
			method: "GET",
			path: "/api/v1/overlays",
			admin: true,
			handle: guard(async ({ lang }) => ({ status: 200, json: stateOf(d, lang) })),
		},
		{
			method: "PUT",
			path: "/api/v1/overlays",
			admin: true,
			handle: guard(async ({ body, lang }) => {
				const b = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
				if (!Object.keys(b).length || Object.keys(b).some((k) => !["placing", "hidden", "look"].includes(k))) return badRequest;
				if ([b.placing, b.hidden].some((x) => x !== undefined && typeof x !== "boolean")) return badRequest;
				if (b.look !== undefined && !store.setLook(b.look)) return badRequest;
				if (typeof b.placing === "boolean") {
					store.placing = b.placing;
					// Moving something that cannot be seen makes no sense.
					if (b.placing) store.hidden = false;
				}
				if (typeof b.hidden === "boolean") {
					store.hidden = b.hidden;
					if (b.hidden) store.placing = false;
				}
				return { status: 200, json: stateOf(d, lang) };
			}),
		},
		{
			method: "GET",
			path: "/api/v1/overlays/page",
			handle: guard(async ({ query, lang }) => {
				const source = d.sources(lang).find((s) => s.id === query.get("id"));
				if (!source) return notFound;
				const { opacity, hide, pageHeight } = store.place(source);
				const page = { naturalWidth: naturalWidth(source, hide), ...(pageHeight ? { pageHeight } : {}) };
				return { status: 200, json: { look: store.look, opacity, hide, placing: store.placing, ...page, ...(source.shown ? { shown: source.shown } : {}) } };
			}),
		},
		{
			method: "POST",
			path: "/api/v1/overlays/program",
			admin: true,
			handle: guard(async ({ body, lang }) => {
				const running = (body as { running?: unknown } | undefined)?.running;
				if (typeof running !== "boolean") return badRequest;
				if (running) store.seen();
				else store.closed();
				return { status: 200, json: stateOf(d, lang) };
			}),
		},
		{
			method: "POST",
			path: "/api/v1/overlays/start",
			admin: true,
			handle: guard(async () => {
				if (!d.program.installed()) return { status: 404, json: { error: "not_installed" } };
				return d.program.start() ? { status: 202, json: { ok: true } } : { status: 500, json: { error: "start_failed" } };
			}),
		},
		{
			method: "PUT",
			path: "/api/v1/overlays/{id}",
			admin: true,
			handle: guard(async ({ params, body, lang }) => {
				const source = d.sources(lang).find((s) => s.id === params.id);
				if (!source) return notFound;
				if (!store.update(source, body)) return badRequest;
				// Turned on while all are hidden: the player wants to see it.
				if ((body as { on?: unknown }).on === true) store.hidden = false;
				return { status: 200, json: stateOf(d, lang) };
			}),
		},
	];
}
