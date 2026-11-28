import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { parseAccess } from "../../src/web/access.js";
import type { RightsMap } from "../../src/web/rights.js";
import { startTestServer, type TestServer } from "./harness.js";

// Corrections de la relecture finale de l'étape 2.
let s: TestServer;
const tok: Record<string, string> = {};
beforeAll(async () => {
	// Faux jeu : une catégorie absente de l'instantané (`new_cat`), apparue « après un patch ».
	s = await startTestServer({
		game: {
			actions: [
				{ action_name: "v_new_thing", category: "new_cat" },
				{ action_name: "v_lights_on", category: "lights_controller" },
			],
		},
	});
	const make = async (name: string, level: string, rights?: RightsMap) => {
		const c = await s.call("POST", "/api/v1/access/tokens", { body: { name, level, lan: false, ...(rights ? { rights } : {}) } });
		tok[name] = c.body.secret;
	};
	await make("telemetrie-seule", "read", { "read.telemetry": true });
	await make("telemetrie-perso", "read", { "read.telemetry": true, "read.character": true });
	await make("nouvelle-cat", "pilot", { "read.actions": true, "actions.new_cat": true });
	await make("lecture", "read");
});
afterAll(() => s.close());
const as = (name: string, method: string, p: string, opts: { body?: unknown; raw?: string } = {}) =>
	opts.raw !== undefined
		? fetch(s.url + p, { method, headers: { authorization: `Bearer ${tok[name]}`, "content-type": "application/json" }, body: opts.raw }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => undefined) }))
		: s.call(method, p, { auth: false, headers: { authorization: `Bearer ${tok[name]}` }, ...(opts.body !== undefined ? { body: opts.body } : {}) });

describe("relecture de l'étape 2", () => {
	test("télémétrie brute : la section du perso demande aussi read.character", async () => {
		expect((await as("telemetrie-seule", "GET", "/api/v1/telemetry/actor")).status).toBe(403);
		expect((await as("telemetrie-seule", "GET", "/api/v1/telemetry/vehicle")).status).toBe(403);
		expect((await as("telemetrie-perso", "GET", "/api/v1/telemetry/actor")).status).not.toBe(403);
	});

	test("catégorie du jeu absente de l'instantané : vue dans can, permise si cochée, listée et envoyée pareil", async () => {
		const list = await as("nouvelle-cat", "GET", "/api/v1/actions");
		expect(list.body.groups.map((g: { category: string }) => g.category)).toEqual(["new_cat"]);
		expect((await as("nouvelle-cat", "POST", "/api/v1/actions/v_new_thing/trigger")).status).toBe(200);
		const me = await as("nouvelle-cat", "GET", "/api/v1/access/me");
		expect(me.body.can["actions.new_cat"]).toBe(true);
	});

	test("route d'action : un jeton sans aucune action est refusé (403) avant la lecture du corps", async () => {
		const r = await as("lecture", "POST", "/api/v1/morse", { raw: "{pas du json" });
		expect([r.status, r.body?.reason]).toEqual([403, "level"]);
	});

	test("settings.json abîmé (rights pas un objet) : tout refusé, jamais les droits du niveau", () => {
		const base = { id: "a1", name: "VA", level: "pilot_full", lan: false, hash: "0".repeat(64), last4: "abcd", created: "t" };
		for (const rights of ["x", [], 3, true]) expect(parseAccess([{ ...base, rights }])[0].rights, JSON.stringify(rights)).toEqual({});
		expect(parseAccess([base])[0]).not.toHaveProperty("rights");
	});
});
