// SPDX-License-Identifier: MPL-2.0
import { describe, expect, test } from "vitest";
import { I18N } from "../../src/web/static/i18n.js";
// @ts-expect-error page JS module, no types
import { OPT_TABS, needsAttention, startTab, tabOfSection, visibleTabs } from "../../src/web/static/options-tabs.js";

type Tab = { id: string; icon: string; key: string; device: boolean; sections: string[] };
const TABS = OPT_TABS as Tab[];
const ALL = TABS.map((t) => t.id);

describe("Options in tabs", () => {
	test("five tabs, every section in exactly one", () => {
		expect(ALL).toEqual(["display", "game", "links", "system", "help"]);
		const sections = TABS.flatMap((t) => t.sections);
		expect(new Set(sections).size).toBe(sections.length);
		for (const id of ["opt-pass", "opt-plugins", "opt-access", "opt-overlays", "opt-logs"]) expect(sections).toContain(id);
	});

	test("the Game tab holds the passphrase, the game address, then the game schema", () => {
		expect(TABS.find((t) => t.id === "game")!.sections).toEqual(["opt-pass", "opt-addr", "opt-schema"]);
	});

	test("ship summary and red outline are display choices", () => {
		expect(TABS[0].sections).toEqual(["opt-s-look", "opt-s-lang", "opt-s-numbers", "opt-s-recap", "opt-s-heading", "opt-s-lights", "opt-s-ship", "opt-s-sides", "opt-s-ping", "opt-s-fold", "opt-s-danger", "opt-s-auto"]);
		for (const lang of ["fr", "en"] as const) expect(I18N[lang].optRecap).toBeTruthy();
	});

	test.each(["fr", "en"] as const)("every tab name exists (%s)", (lang) => {
		for (const tab of TABS) expect(I18N[lang][tab.key], tab.key).toBeTruthy();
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
		expect(visibleTabs((id: string) => !hidden.includes(id))).toEqual(["display", "system", "help"]);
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
});
