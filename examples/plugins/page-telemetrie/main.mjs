// SPDX-License-Identifier: MIT
// Exemple avec page, construit sur le kit (sct-plugin-kit.mjs, à côté de ce fichier).
// Example with a page, built on the kit (sct-plugin-kit.mjs, next to this file).
import { startPlugin } from "./sct-plugin-kit.mjs";

const plugin = await startPlugin({
	contract: "1.17.0",
	page: { dir: "page" },
	commands: {
		// Appelée par le bouton de la page (et par les autres outils si « external » est mis dans plugin.json).
		// Called by the page button (and by other tools if "external" is set in plugin.json).
		status: async () => {
			const r = await plugin.api("GET", "/api/v1/status");
			if (!r.ok) throw new Error(`status ${r.status}`);
			return r.json;
		},
	},
});

plugin.log("Page ready.");
