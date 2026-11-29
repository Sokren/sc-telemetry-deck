// SPDX-License-Identifier: MPL-2.0
import { describe, expect, test } from "vitest";
import { DEVICE_PREFIX, DeviceStore, INVITE_MS, MAX_DEVICES, legacyDevice, parseDevices, type Device } from "../../src/web/devices.js";

function store(start: Device[] = []) {
	let now = Date.parse("2026-11-29T10:00:00Z");
	let saves = 0;
	const settings: { devices?: Device[] } = start.length ? { devices: start } : {};
	const s = new DeviceStore({ settings, save: () => void saves++, now: () => now });
	return { s, settings, advance: (ms: number) => (now += ms), saves: () => saves };
}

describe("device invitation (one-time QR code)", () => {
	test("an invitation pairs one device, which gets its own token; the code then no longer works", () => {
		const { s, settings } = store();
		const { code } = s.invite();
		const r = s.pair(code, "iPad");
		if (typeof r === "string") throw new Error(r);
		expect(r.token.startsWith(DEVICE_PREFIX)).toBe(true);
		expect(r.device.name).toBe("iPad");
		expect(s.find(r.token)?.id).toBe(r.device.id);
		// Only the token's SHA-256 is saved, never the token.
		expect(JSON.stringify(settings)).not.toContain(r.token);
		expect(s.pair(code, "Other")).toBe("invite_invalid");
	});

	test("an invitation ends after 2 minutes", () => {
		const { s, advance } = store();
		const { code, expiresAt } = s.invite();
		expect(Date.parse(expiresAt) - Date.parse("2026-11-29T10:00:00Z")).toBe(INVITE_MS);
		advance(INVITE_MS + 1);
		expect(s.pair(code, "iPad")).toBe("invite_invalid");
		expect(s.inviteState()).toBeUndefined();
	});

	test("a new invitation replaces the previous one; cancelled, none works", () => {
		const { s } = store();
		const first = s.invite().code;
		const second = s.invite().code;
		expect(s.pair(first, "A")).toBe("invite_invalid");
		s.cancelInvite();
		expect(s.pair(second, "A")).toBe("invite_invalid");
	});

	test("used invitation: the PC window sees which device took it", () => {
		const { s } = store();
		const { code } = s.invite();
		const r = s.pair(code, "Pixel");
		if (typeof r === "string") throw new Error(r);
		expect(s.inviteState()).toEqual({ usedBy: r.device.id });
	});

	test("unknown or malformed code: refused", () => {
		const { s } = store();
		s.invite();
		expect(s.pair("nope", "A")).toBe("invite_invalid");
		expect(s.pair(undefined as unknown as string, "A")).toBe("invite_invalid");
	});

	test("name: trimmed, at most 32 characters, a default when empty", () => {
		const { s } = store();
		const a = s.pair(s.invite().code, "   ");
		const b = s.pair(s.invite().code, "x".repeat(40));
		if (typeof a === "string" || typeof b === "string") throw new Error("pair");
		expect(a.device.name).toBe("Appareil");
		expect(b.device.name).toBe("x".repeat(32));
	});

	test(`at most ${MAX_DEVICES} devices`, () => {
		const { s } = store();
		for (let i = 0; i < MAX_DEVICES; i++) expect(typeof s.pair(s.invite().code, `D${i}`)).toBe("object");
		expect(s.pair(s.invite().code, "One more")).toBe("too_many");
	});
});

describe("device list and removal", () => {
	test("remove one: its token stops working at once; remove all", () => {
		const { s } = store();
		const a = s.pair(s.invite().code, "A");
		const b = s.pair(s.invite().code, "B");
		if (typeof a === "string" || typeof b === "string") throw new Error("pair");
		expect(s.remove(a.device.id)).toBe(true);
		expect(s.find(a.token)).toBeUndefined();
		expect(s.find(b.token)?.name).toBe("B");
		expect(s.remove("unknown")).toBe(false);
		expect(s.removeAll()).toEqual([b.device.id]);
		expect(s.list()).toEqual([]);
	});

	test("list: newest first, never the token or its hash; « new » for one day", () => {
		const { s, advance } = store();
		s.pair(s.invite().code, "Old");
		advance(25 * 3600_000);
		s.pair(s.invite().code, "Recent");
		const list = s.list();
		expect(list.map((d) => [d.name, d.isNew])).toEqual([
			["Recent", true],
			["Old", false],
		]);
		expect(JSON.stringify(list)).not.toMatch(/hash|sct_dev_/);
	});

	test("rename by the device itself", () => {
		const { s } = store();
		const r = s.pair(s.invite().code, "iPad");
		if (typeof r === "string") throw new Error(r);
		expect(s.rename(r.device.id, "  iPad du salon ")).toEqual({ id: r.device.id, name: "iPad du salon" });
		expect(s.rename(r.device.id, "")).toBeUndefined();
		expect(s.rename("unknown", "X")).toBeUndefined();
	});

	test("last seen: kept, and saved at most every 10 minutes", () => {
		const { s, advance, saves } = store();
		const r = s.pair(s.invite().code, "iPad");
		if (typeof r === "string") throw new Error(r);
		const before = saves();
		advance(60_000);
		s.seen(r.device.id);
		expect(saves()).toBe(before);
		advance(10 * 60_000);
		s.seen(r.device.id);
		expect(saves()).toBe(before + 1);
		expect(s.list()[0]?.lastSeen).toBe("2026-11-29T10:11:00.000Z");
	});
});

describe("saved devices", () => {
	const ok = { id: "abc", name: "iPad", hash: "a".repeat(64), added: "2026-11-29T10:00:00.000Z" };
	test("valid entries kept; invalid ones dropped", () => {
		expect(parseDevices([ok, { ...ok, id: "abc" }, { ...ok, id: "x", hash: "bad" }, { ...ok, id: "y", name: 3 }, null])).toEqual([ok]);
		expect(parseDevices("nope")).toEqual([]);
	});

	test("the old shared mobile link becomes one device (« old link »), with no name of its own", () => {
		const d = legacyDevice("old-mobile-token-0123456789012345678901", "2026-11-29T10:00:00.000Z");
		expect(d).toMatchObject({ name: "", legacy: true });
		const { s } = store([d]);
		expect(s.find("old-mobile-token-0123456789012345678901")?.id).toBe(d.id);
		expect(parseDevices([d])).toEqual([d]);
	});
});
