import type { IncomingMessage } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { LanManager } from "../../src/web/lan.js";
import { startTestServer, type TestServer } from "./harness.js";
import { MemoryJournal } from "./memory-journal.js";

let s: TestServer;
const journal = new MemoryJournal();
beforeAll(async () => {
	s = await startTestServer({
		game: null,
		extra: {
			journal,
			isLocal: (_req: IncomingMessage) => true,
			lanFactory: (settings, save) =>
				new LanManager({ settings, save, listen: async () => true, cards: () => [{ id: "Wi-Fi", name: "Wi-Fi", address: "10.0.0.5" }], route: async () => "10.0.0.5" }),
		},
	});
});
afterAll(() => s.close());
beforeEach(() => {
	journal.audits.length = 0;
});

describe("historique : jetons externes", () => {
	test("créé, niveau changé, renouvelé, révoqué : 4 lignes, sans nom ni valeur du jeton", async () => {
		const c = await s.call("POST", "/api/v1/access/tokens", { body: { name: "Mon VoiceAttack secret", level: "read", lan: false } });
		const id = c.body.token.id;
		await s.call("PUT", `/api/v1/access/tokens/${id}`, { body: { name: "Mon VoiceAttack secret", level: "pilot", lan: false } });
		await s.call("PUT", `/api/v1/access/tokens/${id}`, { body: { name: "Autre nom", level: "pilot", lan: true } });
		const r = await s.call("POST", `/api/v1/access/tokens/${id}/renew`);
		await s.call("DELETE", `/api/v1/access/tokens/${id}`);
		expect(journal.audits).toEqual([
			{ event: "token_created", source: "api:admin", data: { token: id, level: "read", lan: false } },
			{ event: "token_level_changed", source: "api:admin", data: { token: id, from: "read", to: "pilot" } },
			{ event: "token_renewed", source: "api:admin", data: { token: id } },
			{ event: "token_revoked", source: "api:admin", data: { token: id } },
		]);
		const text = JSON.stringify(journal.audits);
		expect(text).not.toContain("VoiceAttack");
		expect(text).not.toContain(c.body.secret);
		expect(text).not.toContain(r.body.secret);
	});
});

describe("historique : réseau local", () => {
	test("activé, désactivé, nouveau jeton mobile", async () => {
		await s.call("PUT", "/api/v1/lan", { body: { enabled: true } });
		await s.call("PUT", "/api/v1/lan", { body: { enabled: true } });
		await s.call("PUT", "/api/v1/lan", { body: { enabled: false } });
		await s.call("POST", "/api/v1/lan/token");
		expect(journal.audits.map((a) => [a.event, a.source])).toEqual([
			["lan_enabled", "api:admin"],
			["lan_disabled", "api:admin"],
			["mobile_token_renewed", "api:admin"],
		]);
		expect(JSON.stringify(journal.audits)).not.toContain(s.deps.settings.mobileToken);
	});
});

describe("history: rights chosen one by one (review)", () => {
	test("custom token created: real level plus custom; level and rights changed together: a single line", async () => {
		const c = await s.call("POST", "/api/v1/access/tokens", { body: { name: "Perso", level: "pilot", lan: false, rights: { "read.status": true } } });
		const id = c.body.token.id;
		await s.call("PUT", `/api/v1/access/tokens/${id}`, { body: { level: "read", rights: null } });
		expect(journal.audits).toEqual([
			{ event: "token_created", source: "api:admin", data: { token: id, level: "pilot", lan: false, custom: true } },
			{ event: "token_level_changed", source: "api:admin", data: { token: id, from: "custom", to: "read" } },
		]);
	});
});
