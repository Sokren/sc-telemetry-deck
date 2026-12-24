// SPDX-License-Identifier: MPL-2.0
// ⚙ Options in tabs: which section goes in which tab and group, which tab opens, when the Game tab needs attention, and
// the search over every section. Pure module (no DOM), tested in tests/web/options-tabs.test.ts; app.js builds the
// tabs from it.

/**
 * Tabs in order, each cut in groups (`key`: small title over the group, none for a group alone in its tab).
 * `device`: settings kept on this device only (small « this device » tag).
 */
export const OPT_TABS = [
	{
		id: "display",
		icon: "🎨",
		key: "optTabDisplay",
		device: true,
		groups: [
			{ key: "optGroupLook", sections: ["opt-s-look", "opt-s-lang", "opt-s-numbers"] },
			{ key: "optGroupTabs", sections: ["opt-s-auto", "opt-s-fold"] },
		],
	},
	{
		id: "ship",
		icon: "🚀",
		key: "optTabShip",
		device: true,
		groups: [
			{ key: "optGroupShields", sections: ["opt-s-sides", "opt-s-ship", "opt-s-ships"] },
			{ key: "optGroupFlight", sections: ["opt-s-heading", "opt-s-lights", "opt-s-recap", "opt-s-danger"] },
			{ key: "optGroupCommands", sections: ["opt-s-ping"] },
		],
	},
	{ id: "game", icon: "🎮", key: "optTabGame", device: false, groups: [{ sections: ["opt-pass", "opt-addr", "opt-schema"] }] },
	{ id: "links", icon: "📱", key: "optTabLinks", device: false, groups: [{ sections: ["opt-s-lan", "opt-overlays", "opt-plugins", "opt-access"] }] },
	{ id: "system", icon: "🛠️", key: "optTabSystem", device: false, groups: [{ sections: ["opt-s-update", "opt-logs", "opt-s-advanced"] }] },
	{ id: "help", icon: "❓", key: "optTabHelp", device: false, groups: [{ sections: ["opt-s-help", "opt-s-news", "opt-s-about", "opt-s-api", "opt-s-compare"] }] },
];

/** Every section of a tab, in order. */
export const sectionsOf = (tab) => tab.groups.flatMap((g) => g.sections);

/** Last tab used, on this device. */
export const OPT_TAB_KEY = "sctd-opt-tab";

/** Red « ! » badge: the game refuses the passphrase (a closed game needs no change). */
export const needsAttention = (status) => status?.state === "refused";

/** Tabs with at least one section shown (PC-only sections are hidden on a phone). */
export const visibleTabs = (isShown) => OPT_TABS.filter((tab) => sectionsOf(tab).some((id) => isShown(id))).map((tab) => tab.id);

/** Tab to open: Game when it needs attention, else the last one used, else the first one shown. */
export function startTab(saved, visible, attention) {
	if (attention && visible.includes("game")) return "game";
	if (saved && visible.includes(saved)) return saved;
	return visible[0] ?? "display";
}

/** Tab that holds a section (« ← Options » from a window opened in that section). */
export const tabOfSection = (sectionId) => OPT_TABS.find((tab) => sectionsOf(tab).includes(sectionId))?.id;

/** Words of a text, lower case and without accents (« Boucliers à 4 côtés » → boucliers, a, 4, cotes). */
export const searchWords = (text) =>
	String(text ?? "")
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);

/** Every typed word starts a word of the text: « cot boucl » finds « Toujours 4 côtés » in « … boucliers ». */
export function matchesSearch(query, text) {
	const words = searchWords(text);
	return searchWords(query).every((q) => words.some((w) => w.startsWith(q)));
}
