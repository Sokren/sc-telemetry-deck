// SPDX-License-Identifier: MPL-2.0
import { describe, expect, test } from "vitest";
import { I18N } from "../../src/web/static/i18n.js";
// @ts-expect-error page JS module, no types
import { PASS_KEYS, REFRESH_CLOSED_MS, REFRESH_OPEN_MS, changesOf, errorText, modeOptions, placeholderOf, statusView } from "../../src/web/static/passphrase.js";

const fr = (k: string) => I18N.fr[k];
const en = (k: string) => I18N.en[k];

describe("Options: game passphrase section", () => {
	test.each(["fr", "en"] as const)("every text exists (%s)", (lang) => {
		for (const k of PASS_KEYS) expect(I18N[lang][k], k).toBeTruthy();
	});

	test("state colour and text", () => {
		expect(statusView({ state: "ok", channel: "ptu" }, "auto", fr)).toEqual({ cls: "ok", text: "Connecté : PTU" });
		expect(statusView({ state: "ok", channel: "other" }, "auto", en)).toEqual({ cls: "ok", text: "Connected: Other" });
		expect(statusView({ state: "ok", channel: "none" }, "auto", fr)).toEqual({ cls: "ok", text: "Connecté, sans passphrase" });
		expect(statusView({ state: "unreachable" }, "auto", fr)).toEqual({ cls: "warn", text: "Jeu injoignable" });
		expect(statusView({ state: "refused", channel: "none" }, "auto", fr)).toEqual({ cls: "bad", text: "Passphrase refusée" });
		expect(statusView({ state: "refused", channel: "live" }, "live", fr)).toEqual({ cls: "bad", text: "Passphrase LIVE refusée" });
		expect(statusView({ state: "unknown" }, "auto", fr).cls).toBe("unknown");
	});

	test("error box when refused, hint when the game does not answer (also: no passphrase created yet)", () => {
		expect(errorText({ state: "ok", channel: "ptu" }, "auto", fr)).toBe("");
		expect(errorText({ state: "unknown" }, "auto", fr)).toBe("");
		expect(errorText({ state: "unreachable" }, "auto", fr)).toContain("tant qu'il n'a pas de passphrase");
		expect(errorText({ state: "unreachable" }, "auto", en)).toContain("until it has a passphrase");
		expect(errorText({ state: "refused", channel: "none" }, "auto", fr)).toContain("Regenerate");
		expect(errorText({ state: "refused", channel: "live" }, "live", fr)).toContain("Automatique");
	});

	test("Save sends only the typed fields, trimmed", () => {
		expect(PASS_KEYS).toContain("passSave");
		expect(changesOf({ live: "  L1 ", ptu: "", other: "   " })).toEqual({ live: "L1" });
		expect(changesOf({ live: "", ptu: "", other: "" })).toBeNull();
	});

	test("reads the state slower while Options is closed", () => {
		expect(REFRESH_OPEN_MS).toBe(2000);
		expect(REFRESH_CLOSED_MS).toBe(5000);
	});

	test("a saved passphrase is never shown, only marked", () => {
		expect(placeholderOf(true, fr)).toBe("•••• enregistrée");
		expect(placeholderOf(false, en)).toBe("Empty: no passphrase");
	});
});

describe("passphrase with the game on another PC", () => {
	test("Automatic asks for the channel instead of a refusal", () => {
		expect(statusView({ state: "refused", channel: "none" }, "auto", fr, true)).toEqual({ cls: "warn", text: fr("passChoose") });
		expect(errorText({ state: "refused", channel: "none" }, "auto", fr, true)).toBe("");
		expect(statusView({ state: "ok", channel: "ptu" }, "ptu", fr, true)).toEqual({ cls: "ok", text: "Connecté : PTU" });
	});

	test("the channel list has no Automatic on another PC", () => {
		expect(modeOptions(false, false, en)).toEqual([["auto", "Automatic"], ["live", "LIVE"], ["ptu", "PTU"]]);
		expect(modeOptions(true, true, en)).toEqual([["auto", en("passChooseOpt")], ["live", "LIVE"], ["ptu", "PTU"], ["other", en("channelOther")]]);
	});
});
