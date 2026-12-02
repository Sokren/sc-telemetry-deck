// SPDX-License-Identifier: MPL-2.0
/** A plugin's id is its folder name. */
export const PLUGIN_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Nom de dossier valable : `PLUGIN_ID`, et pas un nom réservé de JavaScript (`__proto__`, `constructor`, `toString`…)
 * qui, utilisé comme clé des réglages, changerait l'objet au lieu d'y ajouter une entrée.
 */
export function validPluginId(id: string): boolean {
	return PLUGIN_ID.test(id) && id !== "__proto__" && !(id in Object.prototype);
}
