// SPDX-License-Identifier: MPL-2.0
import { describe, expect, it } from "vitest";
import { statusMessage } from "../../src/game/auth-status.js";

describe("statusMessage (Stream Deck: game connection block)", () => {
	it("connected, with the channel", () => {
		expect(statusMessage({ state: "ok", channel: "ptu" })).toEqual({ cls: "ok", text: "● Connected: PTU / Connecté : PTU" });
		expect(statusMessage({ state: "ok", channel: "other" })).toEqual({ cls: "ok", text: "● Connected: Other / Connecté : Autre" });
		expect(statusMessage({ state: "ok", channel: "none" })).toEqual({ cls: "ok", text: "● Connected / Connecté" });
	});
	it("refused, unreachable, unknown", () => {
		expect(statusMessage({ state: "refused", channel: "none" })).toEqual({ cls: "bad", text: "● Passphrase refused / Passphrase refusée" });
		expect(statusMessage({ state: "refused", channel: "live" })).toEqual({ cls: "bad", text: "● LIVE passphrase refused / Passphrase LIVE refusée" });
		expect(statusMessage({ state: "unreachable" })).toEqual({ cls: "warn", text: "● Game unreachable / Jeu injoignable" });
		expect(statusMessage({ state: "unknown" })).toEqual({ cls: "unknown", text: "● Waiting for the game / En attente du jeu" });
	});
});

describe("sameAuth", () => {
	it("ignores the last channel", async () => {
		const { sameAuth } = await import("../../src/game/auth-status.js");
		expect(sameAuth({ ptu: "P1", mode: "auto" }, { ptu: "P1", mode: "auto", lastGood: "ptu" })).toBe(true);
		expect(sameAuth({ ptu: "P1", mode: "auto" }, { ptu: "P2", mode: "auto" })).toBe(false);
		expect(sameAuth({ ptu: "P1", mode: "auto" }, { ptu: "P1", mode: "ptu" })).toBe(false);
		expect(sameAuth({ other: "O1", mode: "auto" }, { other: "O1", otherOn: true, mode: "auto" })).toBe(false);
	});
});

describe("panelMessage (fold or unfold the block on every key)", () => {
	it("folded once the game has accepted, except on a refusal", async () => {
		const { panelMessage } = await import("../../src/game/auth-status.js");
		expect(panelMessage({ state: "ok", channel: "ptu" }, true)).toMatchObject({ cls: "ok", open: false, error: "" });
		expect(panelMessage({ state: "unreachable" }, true)).toMatchObject({ cls: "warn", open: false, error: "" });
		expect(panelMessage({ state: "unknown" }, true)).toMatchObject({ open: false });
		const refused = panelMessage({ state: "refused", channel: "ptu" }, true);
		expect(refused.open).toBe(true);
		expect(refused.error).toContain("The game refuses this passphrase");
		expect(refused.error).toContain("Le jeu refuse cette passphrase");
	});
	it("unfolded until the game has accepted once", async () => {
		const { panelMessage } = await import("../../src/game/auth-status.js");
		expect(panelMessage({ state: "unknown" }, false).open).toBe(true);
		expect(panelMessage({ state: "unreachable" }, false).open).toBe(true);
		expect(panelMessage({ state: "ok", channel: "none" }, false).open).toBe(false);
	});
	it("asks for a passphrase when none was sent", async () => {
		const { panelMessage } = await import("../../src/game/auth-status.js");
		expect(panelMessage({ state: "refused", channel: "none" }, false).error).toContain("The game asks for a passphrase");
	});
});

describe("keyFace (Game Connection key)", () => {
	it("channel in green, — in orange, ✕ in red, … in grey", async () => {
		const { keyFace } = await import("../../src/game/auth-status.js");
		expect(keyFace({ state: "ok", channel: "ptu" }, "en")).toEqual({ cls: "ok", text: "PTU" });
		expect(keyFace({ state: "ok", channel: "live" }, "fr")).toEqual({ cls: "ok", text: "LIVE" });
		expect(keyFace({ state: "ok", channel: "other" }, "fr")).toEqual({ cls: "ok", text: "AUTRE" });
		expect(keyFace({ state: "ok", channel: "none" }, "en")).toEqual({ cls: "ok", text: "OK" });
		expect(keyFace({ state: "refused", channel: "ptu" }, "en")).toEqual({ cls: "bad", text: "PTU ✕" });
		expect(keyFace({ state: "refused", channel: "none" }, "en")).toEqual({ cls: "bad", text: "✕" });
		expect(keyFace({ state: "unreachable" }, "en")).toEqual({ cls: "warn", text: "—" });
		expect(keyFace({ state: "unknown" }, "en")).toEqual({ cls: "unknown", text: "…" });
	});
});
