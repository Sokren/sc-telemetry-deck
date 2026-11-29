import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { startTestServer, type TestServer } from "./harness.js";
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

async function token(level: "read" | "pilot" | "pilot_full"): Promise<{ id: string; secret: string }> {
	const c = await s.call("POST", "/api/v1/access/tokens", { body: { name: `outil ${level}`, level, lan: false } });
	return { id: c.body.token.id, secret: c.body.secret };
}
const as = (secret: string) => ({ auth: false as const, headers: { authorization: `Bearer ${secret}` } });
const denied = () => journal.audits.filter((a) => a.event === "access_denied");

describe("historique : refus", () => {
	test("jeton Lecture sur une route Pilotage : raison level, source = identifiant du jeton, route OpenAPI", async () => {
		const t = await token("read");
		journal.audits.length = 0;
		await s.call("POST", "/api/v1/actions/emote_wave/trigger", as(t.secret));
		expect(denied()).toEqual([{ event: "access_denied", source: `api:ext:${t.id}`, reason: "level", data: { route: "/api/v1/actions/{name}/trigger" } }]);
		expect(JSON.stringify(journal.audits)).not.toContain(t.secret);
	});

	test("sans jeton : raison unauthorized, source app", async () => {
		await s.call("GET", "/api/v1/status", { auth: false });
		expect(denied()).toEqual([{ event: "access_denied", source: "app", reason: "unauthorized", data: { route: "/api/v1/status" } }]);
	});

	test("paired device that changes an administration route: reason pc_only", async () => {
		await s.call("POST", "/api/v1/lan/invite", { auth: "mobile" });
		expect(denied()).toEqual([{ event: "access_denied", source: "api:mobile", reason: "pc_only", data: { route: "/api/v1/lan/invite" } }]);
	});

	test("page d'une tablette qui vérifie ses boutons (lecture d'une route du PC) : rien dans l'historique", async () => {
		for (const p of ["/api/v1/lan", "/api/v1/access/tokens", "/api/v1/plugins", "/api/v1/logs"]) expect((await s.call("GET", p, { auth: "mobile" })).status).toBe(403);
		expect(denied()).toEqual([]);
	});

	test("action protégée refusée au niveau Pilotage : raison dangerous_action", async () => {
		const t = await token("pilot");
		journal.audits.length = 0;
		await s.call("POST", "/api/v1/actions/v_eject/trigger", as(t.secret));
		expect(denied()).toEqual([{ event: "access_denied", source: `api:ext:${t.id}`, reason: "dangerous_action", data: { route: "/api/v1/actions/{name}/trigger" } }]);
	});
});

describe("historique : actions dangereuses", () => {
	test("éjection envoyée par le jeton admin : nom de l'action et réponse", async () => {
		const r = await s.call("POST", "/api/v1/actions/v_eject/trigger");
		const d = journal.audits.filter((a) => a.event === "dangerous_action");
		expect(d).toEqual([{ event: "dangerous_action", source: "api:admin", data: { action: "v_eject", status: r.status } }]);
	});

	test("action ordinaire : rien dans l'historique", async () => {
		await s.call("POST", "/api/v1/actions/emote_wave/trigger");
		expect(journal.audits).toEqual([]);
	});
});
