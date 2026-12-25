// SPDX-License-Identifier: MPL-2.0
// Live updates arrive about 4 times per second: only the parts of the page that the shown tab displays are redrawn
// (the others are drawn when their tab is opened). Spares old tablets.

/**
 * Parts of the page drawn from the live state for this tab.
 * @param {string} tab `character`, `quick`, `rpg`, `ship`, `instrument`, `debug` or `view:<id>`
 * @returns {Set<"deck" | "instrument" | "debug" | "view">}
 */
export function partsFor(tab) {
	if (tab.startsWith("view:")) return new Set(["view"]);
	// Character, Quick Commands and RPG sheet: one drawing (static/deck.js).
	if (["character", "quick", "rpg"].includes(tab)) return new Set(["deck"]);
	// Ship: always a view.
	return new Set(["instrument", "debug"].includes(tab) ? [tab] : []);
}
