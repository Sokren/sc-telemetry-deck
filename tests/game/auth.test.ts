// SPDX-License-Identifier: MPL-2.0
import { describe, expect, it } from "vitest";
import { GameAuth, channelFromShard, cleanPassphrase, parseAuthConfig, type AuthStatus } from "../../src/game/auth.js";

describe("cleanPassphrase", () => {
	it("trims spaces and line breaks", () => {
		expect(cleanPassphrase(" abc-1\n")).toBe("abc-1");
	});
	it("returns undefined when empty", () => {
		expect(cleanPassphrase("")).toBeUndefined();
		expect(cleanPassphrase("  ")).toBeUndefined();
		expect(cleanPassphrase(undefined)).toBeUndefined();
	});
	it("rejects invalid passphrases", () => {
		for (const bad of ["a".repeat(129), "-abc", "abc-", "a b", "é"]) {
			expect(() => cleanPassphrase(bad)).toThrow("bad_passphrase");
		}
	});
	it("accepts 128 characters", () => {
		expect(cleanPassphrase("a".repeat(128))).toHaveLength(128);
	});
});

describe("parseAuthConfig", () => {
	it("reads Stream Deck keys", () => {
		expect(parseAuthConfig({ passLive: "L1", passPtu: "", passMode: "ptu" })).toEqual({ live: "L1", mode: "ptu" });
	});
	it("ignores invalid fields", () => {
		expect(parseAuthConfig({ mode: "x", live: 3 })).toEqual({ mode: "auto" });
		expect(parseAuthConfig(null)).toEqual({ mode: "auto" });
		expect(parseAuthConfig({ live: "-bad-" })).toEqual({ mode: "auto" });
	});
	it("reads the last channel", () => {
		expect(parseAuthConfig({ lastChannel: "ptu" }).lastGood).toBe("ptu");
		expect(parseAuthConfig({ passLastChannel: "live" }).lastGood).toBe("live");
		expect(parseAuthConfig({ lastChannel: "beta" }).lastGood).toBeUndefined();
	});
	it("reads the other channel", () => {
		expect(parseAuthConfig({ other: "O1", otherOn: true, mode: "other" })).toEqual({ other: "O1", otherOn: true, mode: "other" });
		expect(parseAuthConfig({ passOther: "O1", passOtherOn: true })).toEqual({ other: "O1", otherOn: true, mode: "auto" });
	});
});

describe("channelFromShard", () => {
	it("maps shard prefixes to channels", () => {
		expect(channelFromShard("ptu_use1b_13340069_010")).toBe("ptu");
		expect(channelFromShard("pub_ape1a_13165946_020")).toBe("live");
		expect(channelFromShard("PTU_x")).toBe("ptu");
		expect(channelFromShard("evo_x")).toBe("other");
	});
	it("returns null without a shard", () => {
		expect(channelFromShard("")).toBeNull();
		expect(channelFromShard(undefined)).toBeNull();
		expect(channelFromShard(42)).toBeNull();
	});
});

describe("GameAuth", () => {
	it("empty config sends no header", () => {
		expect(new GameAuth().header()).toBeUndefined();
	});

	it("auto tries last good first", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", mode: "auto" });
		expect(auth.header()).toBe("Bearer L1");
		expect(auth.refused()).toBe(true);
		expect(auth.header()).toBe("Bearer P1");
		auth.succeeded();
		expect(auth.status()).toEqual({ state: "ok", channel: "ptu" });
		auth.set({ live: "L1", ptu: "P1", mode: "auto" });
		expect(auth.header()).toBe("Bearer P1");
	});

	it("auto ends with no header", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", mode: "auto" });
		expect(auth.refused()).toBe(true);
		expect(auth.refused()).toBe(true);
		expect(auth.header()).toBeUndefined();
		expect(auth.refused()).toBe(false);
		expect(auth.status().state).toBe("refused");
	});

	it("forced mode never switches", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", mode: "live" });
		expect(auth.refused()).toBe(false);
		expect(auth.status()).toEqual({ state: "refused", channel: "live" });
		expect(auth.header()).toBe("Bearer L1");
	});

	it("forced empty channel sends no header", () => {
		const auth = new GameAuth({ ptu: "P1", mode: "live" });
		expect(auth.header()).toBeUndefined();
		auth.succeeded();
		expect(auth.status()).toEqual({ state: "ok", channel: "none" });
	});

	it("ignored header", () => {
		const auth = new GameAuth({ ptu: "P1", mode: "auto" });
		auth.succeeded();
		expect(auth.status()).toEqual({ state: "ok", channel: "ptu" });
	});

	it("after unreachable, last good goes first", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", mode: "auto" });
		auth.refused();
		auth.succeeded();
		auth.unreachable();
		expect(auth.header()).toBe("Bearer P1");
	});

	it("after a full refusal, last good goes first", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", mode: "auto", lastGood: "ptu" });
		auth.refused();
		auth.refused();
		expect(auth.refused()).toBe(false);
		expect(auth.header()).toBe("Bearer P1");
	});

	it("stale refusal does not move the order", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", mode: "auto" });
		const old = auth.ticket();
		auth.refused();
		auth.succeeded();
		expect(auth.refused(old)).toBe(true);
		expect(auth.status()).toEqual({ state: "ok", channel: "ptu" });
		expect(auth.header()).toBe("Bearer P1");
	});

	it("stale success is ignored", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", mode: "auto" });
		const old = auth.ticket();
		auth.refused();
		auth.succeeded(old);
		expect(auth.status().state).toBe("unknown");
		expect(auth.header()).toBe("Bearer P1");
	});

	it("reply from before a change is ignored", () => {
		const auth = new GameAuth({ live: "L1", mode: "auto" });
		const old = auth.ticket();
		auth.set({ ptu: "P1", mode: "auto" });
		auth.succeeded();
		auth.unreachable(old);
		expect(auth.refused(old)).toBe(true);
		expect(auth.status()).toEqual({ state: "ok", channel: "ptu" });
	});

	it("headerOf follows the ticket", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", mode: "auto" });
		const t = auth.ticket();
		auth.refused();
		expect(auth.headerOf(t)).toBe("Bearer L1");
		expect(auth.headerOf(auth.ticket())).toBe("Bearer P1");
	});

	it("last good survives a restart", () => {
		expect(new GameAuth({ live: "L1", ptu: "P1", mode: "auto", lastGood: "ptu" }).header()).toBe("Bearer P1");
	});

	it("config() never returns values", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", other: "O1", otherOn: true, mode: "auto" });
		const json = JSON.stringify(auth.config());
		for (const v of ["L1", "P1", "O1"]) expect(json).not.toContain(v);
		expect(auth.config()).toEqual({ live: true, ptu: true, other: true, otherOn: true, mode: "auto" });
	});

	it("onChange fires once per change", () => {
		const seen: AuthStatus[] = [];
		const auth = new GameAuth({ ptu: "P1", mode: "auto" }, (s) => seen.push(s));
		auth.succeeded();
		auth.succeeded();
		expect(seen).toEqual([{ state: "ok", channel: "ptu" }]);
	});

	it("unreachable", () => {
		const auth = new GameAuth({ ptu: "P1", mode: "auto" });
		auth.unreachable();
		expect(auth.status()).toEqual({ state: "unreachable" });
	});

	it("other only when enabled", () => {
		expect(new GameAuth({ other: "O1", otherOn: false, mode: "auto" }).header()).toBeUndefined();
		expect(new GameAuth({ other: "O1", otherOn: true, mode: "auto" }).header()).toBe("Bearer O1");
		expect(new GameAuth({ other: "O1", otherOn: false, mode: "other" }).config().mode).toBe("auto");
	});

	it("secrets lists the passphrases", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", mode: "auto" });
		expect(auth.secrets().sort()).toEqual(["L1", "P1"]);
	});
});

describe("GameAuth with the game on another PC", () => {
	it("Automatic sends no passphrase and asks for a channel", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", mode: "auto" });
		auth.setRemote(true);
		expect(auth.header()).toBeUndefined();
		expect(auth.refused()).toBe(false);
		expect(auth.needsChannel()).toBe(true);
	});

	it("a chosen channel sends only its passphrase", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", mode: "ptu" });
		auth.setRemote(true);
		expect(auth.header()).toBe("Bearer P1");
		expect(auth.refused()).toBe(false);
		expect(auth.header()).toBe("Bearer P1");
		expect(auth.needsChannel()).toBe(false);
	});

	it("stays remote after new settings", () => {
		const auth = new GameAuth({ live: "L1", mode: "live" });
		auth.setRemote(true);
		auth.set({ live: "L1", ptu: "P1", mode: "auto" });
		expect(auth.header()).toBeUndefined();
	});

	it("back on this PC, Automatic tries them again", () => {
		const auth = new GameAuth({ live: "L1", ptu: "P1", mode: "auto" });
		auth.setRemote(true);
		auth.setRemote(false);
		expect(auth.header()).toBe("Bearer L1");
		expect(auth.needsChannel()).toBe(false);
	});
});
