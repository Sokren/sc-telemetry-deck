import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { RightsMap } from "../../src/web/rights.js";
import { startTestServer, type TestServer } from "./harness.js";

let s: TestServer;
const tok: Record<string, string> = {};
beforeAll(async () => {
	s = await startTestServer({ game: null });
	const make = async (name: string, level: string, rights?: RightsMap) => {
		const c = await s.call("POST", "/api/v1/access/tokens", { body: { name, level, lan: false } });
		if (rights) s.access.list().find((t) => t.id === c.body.token.id)!.rights = rights;
		tok[name] = c.body.secret;
	};
	await make("lecture", "read");
	await make("pilotage", "pilot");
	await make("sans-alim", "pilot", { "read.actions": true, "actions.lights_controller": true, "morse.send": true });
	await make("alim-sans-danger", "pilot", { "actions.spaceship_power": true });
	await make("morse-sans-phares", "pilot", { "morse.send": true });
});
afterAll(() => s.close());

const as = (name: string, method: string, p: string, body?: unknown) =>
	s.call(method, p, { auth: false, headers: { authorization: `Bearer ${tok[name]}` }, ...(body !== undefined ? { body } : {}) });

describe("droits : actions, fonctions du vaisseau, morse", () => {
	test("catégorie refusée : l'action et la fonction du vaisseau répondent 403 level", async () => {
		const a = await as("sans-alim", "POST", "/api/v1/actions/v_power_set_thrusters_off/trigger");
		expect([a.status, a.body.reason]).toEqual([403, "level"]);
		const f = await as("sans-alim", "POST", "/api/v1/ship/functions/power_engines/press");
		expect([f.status, f.body.reason]).toEqual([403, "level"]);
	});

	test("catégorie accordée sans actions.dangerous : l'action dangereuse répond 403 dangerous_action, une ordinaire passe", async () => {
		const d = await as("alim-sans-danger", "POST", "/api/v1/actions/v_power_set_off/trigger");
		expect([d.status, d.body.reason]).toEqual([403, "dangerous_action"]);
		expect((await as("alim-sans-danger", "POST", "/api/v1/actions/v_power_set_thrusters_off/trigger")).status).not.toBe(403);
	});

	test("morse : demande aussi les phares (actions.lights_controller)", async () => {
		const start = await as("morse-sans-phares", "POST", "/api/v1/morse", { text: "SOS" });
		expect([start.status, start.body.reason]).toEqual([403, "level"]);
		expect((await as("morse-sans-phares", "DELETE", "/api/v1/morse")).status).toBe(403);
		expect((await as("sans-alim", "DELETE", "/api/v1/morse")).status).not.toBe(403);
	});

	test("niveaux : Lecture refusé (level), Pilotage comme avant (dangereuse non protégée permise)", async () => {
		const r = await as("lecture", "POST", "/api/v1/actions/emote_wave/trigger");
		expect([r.status, r.body.reason]).toEqual([403, "level"]);
		expect((await as("pilotage", "POST", "/api/v1/actions/v_power_set_off/trigger")).status).not.toBe(403);
		const p = await as("pilotage", "POST", "/api/v1/actions/v_eject/trigger");
		expect([p.status, p.body.reason]).toEqual([403, "dangerous_action"]);
	});

	test("liste des actions d'un jeton personnalisé : seulement ses catégories, sans les dangereuses refusées", async () => {
		const r = await as("sans-alim", "GET", "/api/v1/actions");
		expect(r.status).toBe(200);
		expect(r.body.groups.map((g: { category: string }) => g.category)).toEqual(["lights_controller"]);
	});
});
