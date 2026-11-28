// SPDX-License-Identifier: MPL-2.0
// Live updates arrive about 4 times per second: only the parts of the page that the shown tab displays are redrawn
// (the others are drawn when their tab is opened). Spares old tablets.

/**
 * Parts of the page drawn from the live state for this tab.
 * @param {string} tab `grid`, `character`, `ship`, `instrument`, `debug` or `view:<id>`
 * @returns {Set<"character" | "ship" | "instrument" | "debug" | "view">}
 */
export function partsFor(tab) {
	if (tab.startsWith("view:")) return new Set(["view"]);
	return new Set(["character", "ship", "instrument", "debug"].includes(tab) ? [tab] : []);
}
