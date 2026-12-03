// SPDX-License-Identifier: MPL-2.0
import type { Route } from "../http.js";
import { renderTile, tileForItem, type TileContext } from "../tiles.js";

export type KeyDeps = Omit<TileContext, "lang">;

export function keyRoutes(deps: KeyDeps): Route[] {
	return [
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
	];
}
