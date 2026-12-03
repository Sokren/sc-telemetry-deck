// SPDX-License-Identifier: MPL-2.0
import crypto from "node:crypto";

/**
 * Paired devices (tablets, phones): each one has its own token, shown once at pairing; only its SHA-256 is saved
 * (`settings.json`). A device is added by a one-time invitation (QR code or link, 2 minutes): showing it on the PC
 * is the player's consent. Removing a device ends its token at once.
 */
export type Device = {
	id: string;
	/** Name given on the device ("" for the old shared mobile link, shown as « old link »). */
	name: string;
	hash: string;
	added: string;
	lastSeen?: string;
	/** The old shared mobile link, kept once at the update. */
	legacy?: true;
};

/** What the PC window lists: never the token nor its hash. */
export type DeviceView = { id: string; name: string; legacy?: true; added: string; lastSeen?: string; isNew: boolean };

export type InviteState = { expiresAt: string } | { usedBy: string };

export const DEVICE_PREFIX = "sct_dev_";
export const INVITE_MS = 120_000;
export const MAX_DEVICES = 20;
export const MAX_DEVICE_NAME = 32;
const DEFAULT_NAME = "Appareil";
/** A device added less than a day ago is marked « new » in the list. */
const NEW_MS = 24 * 3600_000;
/** Last seen: saved to disk at most this often. */
const SEEN_SAVE_MS = 10 * 60_000;
const HASH = /^[0-9a-f]{64}$/;
const ID = /^[A-Za-z0-9_-]{1,32}$/;

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const newId = () => crypto.randomBytes(9).toString("base64url");

/** Name: trimmed, at most 32 characters; `undefined` if empty or not a string. */
export function cleanDeviceName(x: unknown): string | undefined {
	if (typeof x !== "string") return undefined;
	const name = [...x.trim()].slice(0, MAX_DEVICE_NAME).join("").trim();
	return name || undefined;
}

/** Devices read from `settings.json`; an invalid entry is dropped. */
export function parseDevices(raw: unknown): Device[] {
	if (!Array.isArray(raw)) return [];
	const out: Device[] = [];
	for (const x of raw) {
		if (!x || typeof x !== "object" || Array.isArray(x)) continue;
		const o = x as Record<string, unknown>;
		if (typeof o.id !== "string" || !ID.test(o.id) || out.some((d) => d.id === o.id)) continue;
		const legacy = o.legacy === true;
		const name = legacy && o.name === "" ? "" : cleanDeviceName(o.name);
		if (name === undefined || typeof o.hash !== "string" || !HASH.test(o.hash) || typeof o.added !== "string") continue;
		const seen = typeof o.lastSeen === "string" && !Number.isNaN(Date.parse(o.lastSeen)) ? o.lastSeen : undefined;
		out.push({ id: o.id, name, hash: o.hash, added: o.added, ...(seen ? { lastSeen: seen } : {}), ...(legacy ? { legacy: true as const } : {}) });
	}
	return out;
}

/** The old shared mobile token, kept once as a device of its own (« old link »), removable like the others. */
export function legacyDevice(token: string, added: string): Device {
	return { id: newId(), name: "", hash: sha256(token), added, legacy: true };
}

export type DeviceStoreDeps = {
	settings: { devices?: Device[] };
	save: () => void;
	now?: () => number;
};

export class DeviceStore {
	#invite: { code: string; expires: number } | { usedBy: string } | undefined;
	readonly #now: () => number;

	constructor(private readonly deps: DeviceStoreDeps) {
		this.#now = deps.now ?? Date.now;
	}

	get #devices(): Device[] {
		return this.deps.settings.devices ?? [];
	}

	#set(devices: Device[]): void {
		if (devices.length) this.deps.settings.devices = devices;
		else delete this.deps.settings.devices;
		this.deps.save();
	}

	/** New invitation (replaces the previous one): its code goes in the QR code / link. */
	invite(): { code: string; expiresAt: string } {
		const code = crypto.randomBytes(24).toString("base64url");
		const expires = this.#now() + INVITE_MS;
		this.#invite = { code, expires };
		return { code, expiresAt: new Date(expires).toISOString() };
	}

	/** Current invitation code, if one is waiting. */
	inviteCode(): string | undefined {
		const i = this.#invite;
		return i && "code" in i && i.expires > this.#now() ? i.code : undefined;
	}

	inviteState(): InviteState | undefined {
		const i = this.#invite;
		if (!i) return undefined;
		if ("usedBy" in i) return { usedBy: i.usedBy };
		if (i.expires <= this.#now()) return undefined;
		return { expiresAt: new Date(i.expires).toISOString() };
	}

	cancelInvite(): void {
		this.#invite = undefined;
	}

	/** Pairs a device with the waiting invitation (once): its token, shown only now. */
	pair(code: string, name: unknown): { token: string; device: { id: string; name: string } } | "invite_invalid" | "too_many" {
		const waiting = this.inviteCode();
		if (!waiting || typeof code !== "string") return "invite_invalid";
		const a = Buffer.from(code);
		const b = Buffer.from(waiting);
		if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return "invite_invalid";
		if (this.#devices.length >= MAX_DEVICES) return "too_many";
		const token = DEVICE_PREFIX + crypto.randomBytes(32).toString("base64url");
		const device: Device = { id: newId(), name: cleanDeviceName(name) ?? DEFAULT_NAME, hash: sha256(token), added: new Date(this.#now()).toISOString() };
		this.#invite = { usedBy: device.id };
		this.#set([...this.#devices, device]);
		return { token, device: { id: device.id, name: device.name } };
	}

	/** Device of this token, if it is still paired. */
	find(token: string | undefined): Device | undefined {
		if (!token) return undefined;
		const hash = sha256(token);
		return this.#devices.find((d) => d.hash === hash);
	}

	has(id: string): boolean {
		return this.#devices.some((d) => d.id === id);
	}

	/** Seen now: kept in memory, saved at most every 10 minutes. */
	seen(id: string): void {
		const d = this.#devices.find((x) => x.id === id);
		if (!d) return;
		const now = this.#now();
		const saved = Date.parse(d.lastSeen ?? d.added) || 0;
		if (now - saved < SEEN_SAVE_MS) return;
		d.lastSeen = new Date(now).toISOString();
		this.deps.save();
	}

	rename(id: string, name: unknown): { id: string; name: string } | undefined {
		const d = this.#devices.find((x) => x.id === id);
		const clean = cleanDeviceName(name);
		if (!d || !clean) return undefined;
		d.name = clean;
		delete d.legacy;
		this.deps.save();
		return { id, name: clean };
	}

	remove(id: string): boolean {
		const left = this.#devices.filter((d) => d.id !== id);
		if (left.length === this.#devices.length) return false;
		this.#set(left);
		return true;
	}

	/** Removes every device; their ids (to close their streams). */
	removeAll(): string[] {
		const ids = this.#devices.map((d) => d.id);
		this.#set([]);
		return ids;
	}

	list(): DeviceView[] {
		const now = this.#now();
		return [...this.#devices]
			.sort((a, b) => b.added.localeCompare(a.added))
			.map((d) => ({
				id: d.id,
				name: d.name,
				...(d.legacy ? { legacy: true as const } : {}),
				added: d.added,
				...(d.lastSeen ? { lastSeen: d.lastSeen } : {}),
				isNew: !d.legacy && now - Date.parse(d.added) < NEW_MS,
			}));
	}
}
