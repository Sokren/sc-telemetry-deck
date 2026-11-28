// SPDX-License-Identifier: MPL-2.0
import type { Route } from "../http.js";
import type { Tile } from "../layout.js";
import { pressTile, renderTile, tileForItem, type TileContext, type TileFeedback } from "../tiles.js";

export type LayoutDeps = Omit<TileContext, "lang"> & {
	/** Grille courante (figée dans cette étape). */
	layout: () => readonly Tile[];
	/** Prévenu après chaque appui de tuile (retour ✔ / ⚠ vers les pages connectées). */
	onFeedback?: (index: number, feedback: TileFeedback) => void;
};

export function layoutRoutes(deps: LayoutDeps): Route[] {
	return [
		{
			method: "GET",
			path: "/api/v1/layout",
			handle: async ({ lang }) => ({
				status: 200,
				json: { tiles: deps.layout().map((t) => ({ ...t, image: renderTile(t, { ...deps, lang }) })) },
			}),
		},
		{
			// « Key » style of a view item: the same drawing as the plugin key, with the live state (page only).
			method: "GET",
			path: "/api/v1/keys/image",
			handle: async ({ query, lang }) => {
				const tile = tileForItem({
					kind: query.get("kind") ?? "",
					ref: query.get("ref") ?? undefined,
					display: { keyLook: query.get("keyLook") ?? undefined, mode: query.get("mode") ?? undefined },
				});
				if (!tile) return { status: 400, json: { error: "invalid_key" } };
				return { status: 200, json: { image: renderTile(tile, { ...deps, lang }) } };
			},
		},
		{
			method: "POST",
			path: "/api/v1/layout/tiles/{index}/press",
			handle: async ({ params, mark }) => {
				const index = Number(params.index);
				const tile = Number.isInteger(index) ? deps.layout()[index] : undefined;
				if (!tile) return { status: 404, json: { error: "not_found" } };
				const feedback = await pressTile(tile, deps, (action) => mark("sensitive", action));
				deps.onFeedback?.(index, feedback);
				return { status: 200, json: feedback };
			},
		},
	];
}
