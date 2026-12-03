import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { startTestServer, validateResponse, type TestServer } from "./harness.js";
import { MemoryJournal } from "./memory-journal.js";

let s: TestServer;
const journal = new MemoryJournal();
beforeAll(async () => {
	s = await startTestServer({ game: null, extra: { journal } });
});
afterAll(() => s.close());
beforeEach(() => {
	journal.audits.length = 0;
});

const me = (secret: string) => s.call("GET", "/api/v1/access/me", { auth: false, headers: { authorization: `Bearer ${secret}` } });
let n = 0;
async function token(level: string, rights?: unknown) {
	const c = await s.call("POST", "/api/v1/access/tokens", { body: { name: `outil ${++n}`, level, lan: false, ...(rights !== undefined ? { rights } : {}) } });
	return c;
}

describe("droits personnalisés par l'API", () => {
	test("création avec des droits : enregistrés, /access/me personnalisé, conforme au contrat", async () => {
		const c = await token("pilot", { "read.status": true, "actions.lights_controller": true });
		expect(c.status).toBe(201);
		validateResponse("/api/v1/access/tokens", "POST", 201, c.body);
		expect(c.body.token.rights).toEqual({ "read.status": true, "actions.lights_controller": true });
		const m = await me(c.body.secret);
		validateResponse("/api/v1/access/me", "GET", 200, m.body);
		expect(m.body).toMatchObject({ custom: true, can: { "read.status": true, "read.ship": false, "actions.lights_controller": true, "actions.spaceship_power": false } });
	});

	test("modification : droits posés (historique to: custom), puis retirés (retour au niveau)", async () => {
		const c = await token("pilot");
		const id = c.body.token.id;
		const put = await s.call("PUT", `/api/v1/access/tokens/${id}`, { body: { name: c.body.token.name, level: "pilot", lan: false, rights: { "read.ship": true } } });
		expect(put.status).toBe(200);
		validateResponse("/api/v1/access/tokens/{id}", "PUT", 200, put.body);
		expect((await me(c.body.secret)).body.custom).toBe(true);
		const back = await s.call("PUT", `/api/v1/access/tokens/${id}`, { body: { name: c.body.token.name, level: "pilot", lan: false, rights: null } });
		expect(back.body).not.toHaveProperty("rights");
		expect((await me(c.body.secret)).body.custom).toBe(false);
		expect(journal.audits.filter((a) => a.event === "token_level_changed")).toEqual([
			{ event: "token_level_changed", source: "api:admin", data: { token: id, from: "pilot", to: "custom" } },
			{ event: "token_level_changed", source: "api:admin", data: { token: id, from: "custom", to: "pilot" } },
		]);
	});

	test("sans « rights » dans le corps : droits inchangés (la fenêtre Accès externes ne les efface pas)", async () => {
		const c = await token("pilot", { "read.ship": true });
		const put = await s.call("PUT", `/api/v1/access/tokens/${c.body.token.id}`, { body: { name: "renommé", level: "pilot", lan: true } });
		expect(put.body.rights).toEqual({ "read.ship": true });
	});

	test("droit au-dessus du niveau, ou droit inconnu : 400 invalid_token", async () => {
		expect((await token("read", { "actions.player": true })).status).toBe(400);
		expect((await token("pilot", { "actions.protected": true })).status).toBe(400);
		expect((await token("pilot", { admin: true })).status).toBe(400);
		expect((await token("pilot", "tout")).status).toBe(400);
		// Un droit à false est toujours permis (il retire).
		expect((await token("read", { "actions.player": false, "read.status": true })).status).toBe(201);
	});
});

describe("écran des droits : ce que la page envoie", () => {
	test("tout décoché : plafond Lecture, accepté, /access/me sans aucun droit", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { bodyFor, groupsFor } = await import("../../src/web/static/rights-ui.js");
		const keys: string[] = groupsFor([]).flatMap((g: { keys: string[] }) => g.keys);
		const body = bodyFor({}, keys);
		expect(body.level).toBe("read");
		const c = await token("pilot");
		const put = await s.call("PUT", `/api/v1/access/tokens/${c.body.token.id}`, { body: { name: c.body.token.name, lan: false, ...body } });
		expect(put.status).toBe(200);
		const m = (await me(c.body.secret)).body;
		expect(m.custom).toBe(true);
		expect(Object.values(m.can).filter((v) => v === true)).toEqual([]);
	});
});
