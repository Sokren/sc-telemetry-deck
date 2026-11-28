import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { RightsMap } from "../../src/web/rights.js";
import { startTestServer, type TestServer } from "./harness.js";

let s: TestServer;
const tok: Record<string, { id: string; secret: string }> = {};
beforeAll(async () => {
	s = await startTestServer({ game: null });
	const make = async (name: string, level: string, rights?: RightsMap) => {
		const c = await s.call("POST", "/api/v1/access/tokens", { body: { name, level, lan: false, ...(rights ? { rights } : {}) } });
		tok[name] = { id: c.body.token.id, secret: c.body.secret };
	};
	await make("lecture", "read");
	await make("sans-perso", "read", { "read.events": true, "read.status": true, "read.ship": true });
	await make("a-changer", "read", { "read.events": true });
});
afterAll(() => s.close());

/** Premiers événements du flux (nom → données), jusqu'au premier « state » ou 1,5 s. */
async function firstEvents(secret: string | undefined): Promise<Map<string, unknown>> {
	const res = await fetch(`${s.url}/api/v1/events`, { headers: secret ? { authorization: `Bearer ${secret}` } : { authorization: `Bearer ${s.token}` } });
	const reader = res.body!.getReader();
	const out = new Map<string, unknown>();
	let buf = "";
	const end = Date.now() + 1500;
	while (Date.now() < end && !out.has("state")) {
		const r = await Promise.race([reader.read(), new Promise<{ done: true; value: undefined }>((ok) => setTimeout(() => ok({ done: true, value: undefined }), 300))]);
		if (r.value) buf += new TextDecoder().decode(r.value);
		for (const block of buf.split("\n\n").slice(0, -1)) {
			const ev = /^event: (.+)$/m.exec(block)?.[1];
			const data = /^data: (.+)$/m.exec(block)?.[1];
			if (ev && data && !out.has(ev)) out.set(ev, JSON.parse(data));
		}
		buf = buf.slice(buf.lastIndexOf("\n\n") + 2);
		if (r.done && !r.value) break;
	}
	await reader.cancel();
	return out;
}
const me = async (secret: string) => (await s.call("GET", "/api/v1/access/me", { auth: false, headers: { authorization: `Bearer ${secret}` } })).body;

describe("flux d'événements filtré par les droits", () => {
	test("jeton sans read.character : ni constantes ni personnage dans « state »", async () => {
		const ev = await firstEvents(tok["sans-perso"].secret);
		const state = ev.get("state") as Record<string, unknown>;
		expect(state).toBeDefined();
		expect(state).not.toHaveProperty("vitals");
		expect(state).not.toHaveProperty("character");
		expect(state).not.toHaveProperty("game");
		expect(state).toHaveProperty("ship");
		expect(ev.has("status")).toBe(true);
	});

	test("premier événement « access » : le même rev que /access/me", async () => {
		const ev = await firstEvents(tok["sans-perso"].secret);
		expect(ev.get("access")).toEqual({ rev: (await me(tok["sans-perso"].secret)).rev });
	});

	test("jeton de niveau Lecture : flux complet comme avant ; jeton de l'appli : pas d'événement « access »", async () => {
		const lv = (await firstEvents(tok.lecture.secret)).get("state") as Record<string, unknown>;
		for (const k of ["vitals", "ship", "character", "game", "morse", "shipStatus"]) expect(lv).toHaveProperty(k);
		const main = await firstEvents(undefined);
		expect(main.has("access")).toBe(false);
		expect(main.get("state")).toHaveProperty("vitals");
	});

	test("droits changés : rev différent", async () => {
		const before = (await me(tok["a-changer"].secret)).rev;
		await s.call("PUT", `/api/v1/access/tokens/${tok["a-changer"].id}`, { body: { rights: { "read.events": true, "read.game": true } } });
		expect((await me(tok["a-changer"].secret)).rev).not.toBe(before);
		expect(before).toMatch(/^[0-9a-f]{12}$/);
	});
});

describe("flux : retour d'appui des tuiles", () => {
	test("pas envoyé à un jeton sans read.ship", async () => {
		const c = await s.call("POST", "/api/v1/access/tokens", { body: { name: "sans-vaisseau-fb", level: "read", lan: false, rights: { "read.events": true, "read.status": true } } });
		const res = await fetch(`${s.url}/api/v1/events`, { headers: { authorization: `Bearer ${c.body.secret}` } });
		const reader = res.body!.getReader();
		await reader.read();
		await s.call("POST", "/api/v1/layout/tiles/0/press");
		let text = "";
		const end = Date.now() + 800;
		while (Date.now() < end) {
			const r = await Promise.race([reader.read(), new Promise<{ done: true; value: undefined }>((ok) => setTimeout(() => ok({ done: true, value: undefined }), 200))]);
			if (r.value) text += new TextDecoder().decode(r.value);
		}
		await reader.cancel();
		expect(text).not.toContain("event: feedback");
	});
});
