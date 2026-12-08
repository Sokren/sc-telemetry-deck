import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { RightsMap } from "../../src/web/rights.js";
import { OPENAPI, startTestServer, type TestServer } from "./harness.js";

// Une seule source de vérité : pour chaque jeton et chaque route de lecture, « can dit oui » ⇔ « pas de 403 ».
const READ_ROUTES: Record<string, string> = {
	"/api/v1/status": "read.status",
	"/api/v1/events": "read.events",
	"/api/v1/character": "read.character",
	"/api/v1/vitals": "read.character",
	"/api/v1/vitals/{id}": "read.character",
	"/api/v1/ship/status": "read.ship",
	"/api/v1/ship/functions": "read.ship",
	"/api/v1/ship/functions/{id}": "read.ship",
	"/api/v1/game": "read.game",
	"/api/v1/telemetry/{section}": "read.telemetry",
	"/api/v1/raw": "read.telemetry",
	"/api/v1/actions": "read.actions",
};
const PARAMS: Record<string, string> = { id: "gear", section: "vehicle" };
const concrete = (p: string) => p.replace("/vitals/{id}", "/vitals/health").replace(/\{([^}]+)\}/g, (_m, k: string) => PARAMS[k] ?? "x");

let s: TestServer;
const tokens: Record<string, string> = {};
beforeAll(async () => {
	s = await startTestServer({ game: null });
	const make = async (name: string, level: string, rights?: RightsMap) => {
		const c = await s.call("POST", "/api/v1/access/tokens", { body: { name, level, lan: false } });
		if (rights) s.access.list().find((t) => t.id === c.body.token.id)!.rights = rights;
		tokens[name] = c.body.secret;
	};
	await make("lecture", "read");
	await make("pilotage", "pilot");
	await make("complet", "pilot_full");
	await make("perso-sans-vaisseau", "read", { "read.status": true, "read.character": true, "read.events": true, "read.actions": true });
	await make("perso-plafond", "read", { "read.ship": true, "actions.spaceship_power": true, "actions.protected": true });
});
afterAll(() => s.close());

/** Statut d'une requête GET (le flux SSE est coupé dès l'en-tête reçu). */
async function status(secret: string, p: string): Promise<number> {
	const ctrl = new AbortController();
	const r = await fetch(s.url + p, { headers: { authorization: `Bearer ${secret}` }, signal: ctrl.signal });
	ctrl.abort();
	return r.status;
}

describe("droits : une seule source de vérité pour les routes", () => {
	test.each(["lecture", "pilotage", "complet", "perso-sans-vaisseau", "perso-plafond"])("%s : can[droit] ⇔ la route ne répond pas 403", async (name) => {
		const me = await s.call("GET", "/api/v1/access/me", { auth: false, headers: { authorization: `Bearer ${tokens[name]}` } });
		expect(me.status).toBe(200);
		for (const [route, right] of Object.entries(READ_ROUTES)) {
			const code = await status(tokens[name], concrete(route));
			expect(code !== 403, `${name} ${route} (${right} = ${me.body.can[right]}, statut ${code})`).toBe(me.body.can[right] === true);
		}
	});

	test("aucune autre route de lecture n'est ouverte à un jeton externe, même Pilotage complet", async () => {
		const others = Object.entries(OPENAPI.paths as Record<string, Record<string, { security?: unknown[] }>>)
			.filter(([p, ops]) => ops.get && !(Array.isArray(ops.get.security) && ops.get.security.length === 0))
			.map(([p]) => p)
			// `plugins/calls` lists what the caller may query (its own right, checked inside the route).
			.filter((p) => !(p in READ_ROUTES) && p !== "/api/v1/access/me" && p !== "/api/v1/plugins/calls");
		expect(others.length).toBeGreaterThan(5);
		for (const p of others) expect(await status(tokens.complet, concrete(p)), p).toBe(403);
	});
});
