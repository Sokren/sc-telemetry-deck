// SPDX-License-Identifier: MPL-2.0
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { I18N } from "../../src/web/static/i18n.js";
// @ts-expect-error page JS module, no types
import { OPT_TABS, matchesSearch, needsAttention, sectionsOf, startTab, tabOfSection, visibleTabs } from "../../src/web/static/options-tabs.js";

type Tab = { id: string; icon: string; key: string; device: boolean; groups: { key?: string; sections: string[] }[] };
const TABS = OPT_TABS as Tab[];
const ALL = TABS.map((t) => t.id);

describe("Options in tabs", () => {
	test("six tabs, every section of the page in exactly one", () => {
		expect(ALL).toEqual(["display", "ship", "game", "links", "system", "help"]);
		const sections = TABS.flatMap(sectionsOf) as string[];
		const html = readFileSync(new URL("../../src/web/static/index.html", import.meta.url), "utf8");
		const inPage = [...html.matchAll(/<section class="opt-section[^"]*" id="([^"]+)"/g)].map((m) => m[1]);
		expect([...sections].sort()).toEqual(inPage.sort());
		expect(new Set(sections).size).toBe(sections.length);
		for (const id of ["opt-pass", "opt-plugins", "opt-access", "opt-overlays", "opt-logs"]) expect(sections).toContain(id);
	});

	test("the Game tab holds the passphrase, the game address, then the game schema", () => {
		expect(sectionsOf(TABS.find((t) => t.id === "game"))).toEqual(["opt-pass", "opt-addr", "opt-schema"]);
	});

	test("ship settings have their own tab, kept on this device like Display", () => {
		const ship = TABS.find((t) => t.id === "ship")!;
		expect(sectionsOf(ship)).toEqual(["opt-s-sides", "opt-s-ship", "opt-s-ships", "opt-s-heading", "opt-s-lights", "opt-s-recap", "opt-s-danger", "opt-s-ping"]);
		expect(TABS.filter((t) => t.device).map((t) => t.id)).toEqual(["display", "ship"]);
	});

	test.each(["fr", "en"] as const)("every tab name exists (%s)", (lang) => {
		for (const tab of TABS) expect(I18N[lang][tab.key], tab.key).toBeTruthy();
		for (const g of TABS.flatMap((tab) => tab.groups)) if (g.key) expect(I18N[lang][g.key], g.key).toBeTruthy();
		for (const id of TABS.flatMap(sectionsOf)) expect(I18N[lang][`optFind_${id}`], String(id)).toBeTruthy();
		expect(I18N[lang].optThisDevice).toBeTruthy();
		expect(I18N[lang].optNeedsAttention).toBeTruthy();
	});

	test("headings no longer say this device", () => {
		for (const k of ["optLook", "optLang", "optNumbers", "optAuto", "optDanger", "optAdvanced", "optRecap"]) {
			expect(I18N.fr[k]).not.toContain("cet appareil");
			expect(I18N.en[k]).not.toContain("this device");
		}
	});

	test("badge only when refused", () => {
		expect(needsAttention({ state: "refused" })).toBe(true);
		for (const state of ["ok", "unreachable", "unknown"]) expect(needsAttention({ state })).toBe(false);
		expect(needsAttention(null)).toBe(false);
		expect(needsAttention(undefined)).toBe(false);
	});

	test("empty tabs are hidden", () => {
		const hidden = ["opt-pass", "opt-addr", "opt-schema", "opt-s-lan", "opt-overlays", "opt-access", "opt-plugins"];
		expect(visibleTabs((id: string) => !hidden.includes(id))).toEqual(["display", "ship", "system", "help"]);
	});

	test("opening tab", () => {
		expect(startTab("system", ALL, false)).toBe("system");
		expect(startTab("system", ALL, true)).toBe("game");
		expect(startTab("game", ["display", "help"], true)).toBe("display");
		expect(startTab("nope", ALL, false)).toBe("display");
		expect(startTab(null, [], false)).toBe("display");
	});

	test("tab holding a section (back from a window opened in Options)", () => {
		expect(tabOfSection("opt-plugins")).toBe("links");
		expect(tabOfSection("opt-logs")).toBe("system");
		expect(tabOfSection("nope")).toBeUndefined();
	});

	test("search: start of words, any order, no accents", () => {
		const text = `${I18N.fr.optSides} ${I18N.fr.sides_four}`;
		for (const q of ["bouclier", "4 cotes", "CÔTÉS boucl", " "]) expect(matchesSearch(q, text), q).toBe(true);
		expect(matchesSearch("ouclier", text)).toBe(false);
		expect(matchesSearch("bouclier zzz", text)).toBe(false);
		expect(matchesSearch("cap", "capture")).toBe(true);
	});
});
