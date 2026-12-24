// SPDX-License-Identifier: MPL-2.0
// Construction de l'appli web autonome → dist-web/. Séparée de rollup.config.mjs (plugin Stream Deck).
import commonjs from "@rollup/plugin-commonjs";
import json from "@rollup/plugin-json";
import nodeResolve from "@rollup/plugin-node-resolve";
import typescript from "@rollup/plugin-typescript";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { thirdPartyNotices } from "./scripts/third-party-notices.mjs";
import { writeNews } from "./scripts/whats-new.mjs";
import { writePages } from "./scripts/api-comparison.mjs";

const out = "dist-web";
const require = createRequire(import.meta.url);
const swaggerDir = path.dirname(require.resolve("swagger-ui-dist/package.json"));

/** Copie la page, le contrat, le schéma et Swagger UI à côté du serveur construit. */
const copies = [
	["src/web/openapi.json", `${out}/openapi.json`],
	["schema/sc_extrait.desc", `${out}/data/sc_extrait.desc`],
	["schema/actions.json", `${out}/data/actions.json`],
	["schema/schema-info.json", `${out}/data/schema-info.json`],
	...["index.html", "app.js", "view.js", "lan.js", "access.js", "plugins.js", "rights-ui.js", "log-groups.js", "redraw-guard.js", "schema-scan.js", "schema-report.js", "logs.js", "overlay.js", "overlays.js", "passphrase.js", "game-address.js", "news.js", "news-data.js", "options-tabs.js", "options-icons.js", "autoswitch.js", "shipcard.js", "situation.js", "effects.js", "share.js", "setup.js", "hold.js", "connection-guard.js", "tab-parts.js", "grid-migration.js", "plugin-tabs.js", "debug.js", "gauges.js", "shieldviz.js", "holo.js", "holo-view.js", "holo-draw.js", "holo-mesh.js", "holo-data.js", "top-menu.js", "docs.html", "docs.js", "docs.css", "ships.html", "ships.js", "ships.css", "holo-names.js", "api-comparison.fr.html", "api-comparison.en.html", "api-comparison.js", "api-comparison.css", "headingviz.js", "instrument-lights.js", "numbers.js", "themes.js", "theme-boot.js", "i18n.js", "style.css", "deck.js", "deck-icons.js", "vitalsign.js", "playerstatus.js", "deck.css", "SpaceGrotesk_400Regular.woff", "SpaceGrotesk_700Bold.woff", "BarlowCondensed_700Bold.woff", "DMMono_400Regular.woff", "favicon.svg", "logo.svg", "apple-touch-icon.png", "viewcolors.js", "tab-character-fr.webp", "tab-character-en.webp", "tab-quick-fr.webp", "tab-quick-en.webp", "tab-rpg-fr.webp", "tab-rpg-en.webp", "tab-ship-fr.webp", "tab-ship-en.webp", "tab-instrument-fr.webp", "tab-instrument-en.webp", "template-xeneon_pilot-fr.webp", "template-xeneon_pilot-en.webp"].map((f) => [`src/web/static/${f}`, `${out}/static/${f}`]),
	...["swagger-ui.css", "swagger-ui-bundle.js", "favicon-32x32.png"].map((f) => [path.join(swaggerDir, f), `${out}/swagger/${f}`]),
];

/** @type {import('rollup').RollupOptions} */
export default {
	input: "src/web/server.ts",
	output: { file: `${out}/server.mjs`, format: "es", inlineDynamicImports: true },
	plugins: [
		{
			name: "copy-web-files",
			buildStart() {
				// « What's new » window: always the text of docs/releases/.
				writeNews();
				// « Our API next to CIG's » pages: always the text of docs/api/api-comparison(.fr).md.
				writePages();
				for (const [from, to] of copies) {
					fs.mkdirSync(path.dirname(to), { recursive: true });
					fs.copyFileSync(from, to);
					this.addWatchFile(from);
				}
			},
		},
		typescript({ include: ["src/**/*.ts"], noEmitOnError: true }),
		json(),
		nodeResolve({ browser: false, exportConditions: ["node"], preferBuiltins: true }),
		commonjs(),
		// dist-web/THIRD_PARTY_NOTICES.txt : paquets embarqués, Swagger UI (copié) et Node.js (exe, zip portable).
		thirdPartyNotices({
			packages: ["swagger-ui-dist"],
			extras: [
				{ title: "swagger-ui-bundle.js — components bundled by Swagger UI / composants inclus par Swagger UI", file: "node_modules/swagger-ui-dist/swagger-ui-bundle.js.LICENSE.txt" },
				{ title: "Space Grotesk — page font / police de la page (SIL OFL 1.1)", file: "scripts/licenses/space-grotesk.txt" },
				{ title: "Barlow Condensed — page font / police de la page (SIL OFL 1.1)", file: "scripts/licenses/barlow-condensed.txt" },
				{ title: "DM Mono — page font / police de la page (SIL OFL 1.1)", file: "scripts/licenses/dm-mono.txt" },
				{ title: "Lucide v1.8.0 — page icons (static/deck-icons.js) / icônes de la page (ISC, parts MIT)", file: "scripts/licenses/lucide.txt" },
				{ title: "Node.js v24 — runtime of sc-telemetry-web.exe and of the portable zip / moteur de l'exe et du zip portable", file: "scripts/licenses/node.txt" },
			],
		}),
		{
			name: "emit-module-package-file",
			generateBundle() {
				this.emitFile({ fileName: "package.json", source: `{ "type": "module" }`, type: "asset" });
			},
		},
	],
};
