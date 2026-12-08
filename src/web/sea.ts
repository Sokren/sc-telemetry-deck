// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
import path from "node:path";
import assetKeys from "./sea-assets.json" with { type: "json" };

/**
 * Fichiers intégrés dans `sc-telemetry-web.exe` (clé = chemin relatif dans dist-web). La liste est
 * partagée avec le script de construction (scripts/build-exe.mjs) : les deux ne peuvent pas diverger.
 */
export const ASSET_KEYS: readonly string[] = assetKeys;

/** Data files replaced by a copy placed next to the exe (after a game patch). The schema is not copied: see `overrideDesc`. */
const OVERRIDABLE = ["actions.json"];
const SCHEMA = "sc_extrait.desc";

export type AppFiles = {
	dataDir: string;
	staticDir: string;
	openapiFile: string;
	swaggerDir: string;
	/** `sc_extrait.desc` placed next to the exe: used first, the built-in schema stays intact (fallback, comparison). */
	overrideDesc?: string;
};

export type PrepareOptions = {
	/** Lancé depuis l'exécutable (Node SEA) ? */
	isSea: boolean;
	/** Dossier du serveur construit (hors exécutable). */
	scriptDir: string;
	/** Dossier de l'exécutable. */
	exeDir: string;
	/** Dossier où déposer les fichiers intégrés (un sous-dossier par version). */
	cacheDir: string;
	version: string;
	getAsset: (key: string) => ArrayBuffer;
};

/**
 * Chemins des fichiers de l'appli. Hors exécutable : à côté du serveur. Dans l'exécutable : les
 * fichiers intégrés sont réécrits à chaque lancement dans `cacheDir/<version>/`, puis un `actions.json` posé à
 * côté de l'exe remplace celui intégré ; un `sc_extrait.desc` posé à côté est rendu dans `overrideDesc`.
 */
export function prepareFiles(o: PrepareOptions): AppFiles {
	const root = o.isSea ? path.join(o.cacheDir, o.version) : o.scriptDir;
	if (o.isSea) {
		for (const key of ASSET_KEYS) {
			const target = path.join(root, key);
			fs.mkdirSync(path.dirname(target), { recursive: true });
			fs.writeFileSync(target, Buffer.from(o.getAsset(key)));
		}
		for (const name of OVERRIDABLE) {
			const local = path.join(o.exeDir, name);
			if (fs.existsSync(local)) fs.copyFileSync(local, path.join(root, "data", name));
		}
	}
	const local = path.join(o.exeDir, SCHEMA);
	const overrideDesc = o.isSea && fs.existsSync(local) ? local : undefined;
	return {
		...(overrideDesc ? { overrideDesc } : {}),
		dataDir: path.join(root, "data"),
		staticDir: path.join(root, "static"),
		openapiFile: path.join(root, "openapi.json"),
		swaggerDir: path.join(root, "swagger"),
	};
}
