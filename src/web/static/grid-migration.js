// SPDX-License-Identifier: MPL-2.0
// The Grid tab is gone: a device that had it open gets the « Quick commands » view (its buttons and more) instead.

/** Names of the template's view (French, English): an existing one is reused, not created twice. */
const NAMES = new Set(["Commandes rapides", "Quick commands"]);

/**
 * View to open in place of the former Grid tab.
 * @param {{ savedTab: string | null, views: { id: string, name: string }[], create: (body: { template: string }) => Promise<{ id: string }> }} o
 * @returns {Promise<string | null>} view id; null when the Grid was not open or the view cannot be created
 */
export async function quickCommandsFor({ savedTab, views, create }) {
	if (savedTab !== "grid") return null;
	const existing = views.find((v) => NAMES.has(v.name));
	if (existing) return existing.id;
	try {
		return (await create({ template: "quick_commands" })).id;
	} catch {
		return null;
	}
}
