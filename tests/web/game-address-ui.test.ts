// SPDX-License-Identifier: MPL-2.0
import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { ADDR_KEYS, addressView, errorOf, joinAddress, splitAddress } from "../../src/web/static/game-address.js";
import { I18N } from "../../src/web/static/i18n.js";

const fr = (k: string) => I18N.fr[k];
const en = (k: string) => I18N.en[k];

const state = (o: Record<string, unknown> = {}) => ({ address: "127.0.0.1:2942", host: "127.0.0.1", port: 2942, local: true, default: true, fixed: false, ...o });

describe("Options: game address section", () => {
	test.each(["fr", "en"] as const)("every text exists (%s)", (lang) => {
		for (const k of ADDR_KEYS) expect(I18N[lang][k], k).toBeTruthy();
	});

	test("no warning on this PC, warning elsewhere", () => {
		expect(addressView(state(), true, fr)).toMatchObject({ warn: null, resetDisabled: true, readOnly: false });
		expect(addressView(state({ port: 2950, default: false }), true, fr)).toMatchObject({ warn: null, resetDisabled: false });
		const remote = addressView(state({ host: "192.168.1.20", local: false, default: false }), false, fr);
		expect(remote.warn).toBe(fr("addrWarn"));
		expect(remote.resetDisabled).toBe(false);
	});

	test("read-only when fixed by SCTD_GAME_ADDRESS", () => {
		expect(addressView(state({ fixed: true }), true, en)).toMatchObject({ readOnly: true });
	});

	test("connection line", () => {
		expect(addressView(state(), true, fr).line).toEqual({ cls: "ok", text: "Jeu connecté · Jeu sur ce PC." });
		expect(addressView(state({ local: false }), false, en).line).toEqual({ cls: "warn", text: "Waiting for the game at this address" });
	});

	test("refusal texts", () => {
		expect(errorOf("bad_address", fr)).toBe(fr("addrErrBad"));
		expect(errorOf("fixed_by_env", en)).toBe(en("addrFixed"));
		expect(errorOf("other", fr)).toBe(fr("addrErrBad"));
	});

	test("split and join the address fields", () => {
		expect(splitAddress("192.168.1.20:2950")).toEqual({ host: "192.168.1.20", port: "2950" });
		expect(splitAddress("[::1]:2942")).toEqual({ host: "::1", port: "2942" });
		expect(joinAddress(" 192.168.1.20 ", " 2950 ")).toBe("192.168.1.20:2950");
		expect(joinAddress("::1", "2942")).toBe("[::1]:2942");
		expect(joinAddress("127.0.0.1", "")).toBe("127.0.0.1");
		expect(joinAddress("", "")).toBe("");
	});
});

describe("Options: game address warning", () => {
	test("says every saved passphrase may cross the network", () => {
		expect(fr("addrWarn")).toContain("Tes passphrases enregistrées");
		expect(en("addrWarn")).toContain("Your saved passphrases");
	});
});
