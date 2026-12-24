// SPDX-License-Identifier: MPL-2.0
// ⚙ Options in tabs: which section goes in which tab, which tab opens, and when the Game tab needs attention.
// Pure module (no DOM), tested in tests/web/options-tabs.test.ts; app.js builds the tabs from it.

/** Tabs in order. `device`: settings kept on this device only (small « this device » tag). */
export const OPT_TABS = [
	{
		id: "display",
		icon: "🎨",
		key: "optTabDisplay",
		device: true,
		sections: ["opt-s-look", "opt-s-lang", "opt-s-numbers", "opt-s-recap", "opt-s-heading", "opt-s-lights", "opt-s-ship", "opt-s-sides", "opt-s-ping", "opt-s-fold", "opt-s-danger", "opt-s-auto"],
	},
	{ id: "game", icon: "🎮", key: "optTabGame", device: false, sections: ["opt-pass", "opt-addr", "opt-schema"] },
	{ id: "links", icon: "📱", key: "optTabLinks", device: false, sections: ["opt-s-lan", "opt-overlays", "opt-access", "opt-plugins"] },
	{ id: "system", icon: "🛠️", key: "optTabSystem", device: false, sections: ["opt-s-update", "opt-logs", "opt-s-advanced"] },
	{ id: "help", icon: "❓", key: "optTabHelp", device: false, sections: ["opt-s-help"] },
];

/** Last tab used, on this device. */
export const OPT_TAB_KEY = "sctd-opt-tab";

/** Red « ! » badge: the game refuses the passphrase (a closed game needs no change). */
export const needsAttention = (status) => status?.state === "refused";

/** Tabs with at least one section shown (PC-only sections are hidden on a phone). */
export const visibleTabs = (isShown) => OPT_TABS.filter((tab) => tab.sections.some((id) => isShown(id))).map((tab) => tab.id);

/** Tab to open: Game when it needs attention, else the last one used, else the first one shown. */
export function startTab(saved, visible, attention) {
	if (attention && visible.includes("game")) return "game";
	if (saved && visible.includes(saved)) return saved;
	return visible[0] ?? "display";
}

/** Tab that holds a section (« ← Options » from a window opened in that section). */
export const tabOfSection = (sectionId) => OPT_TABS.find((tab) => tab.sections.includes(sectionId))?.id;
