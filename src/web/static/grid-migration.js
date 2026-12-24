// SPDX-License-Identifier: MPL-2.0
// The Grid tab is gone: a device that had it open gets its « Quick commands » view if it was made, else the Quick
// Commands tab.

/** Names of the view made from the former template (French, English). */
const NAMES = new Set(["Commandes rapides", "Quick commands"]);

/**
 * Tab to open in place of the former Grid tab.
 * @param {{ id: string, name: string }[]} views
 */
export function tabForGrid(views) {
	const existing = views.find((v) => NAMES.has(v.name));
	return existing ? `view:${existing.id}` : "quick";
}
