import crypto from "node:crypto";
import { describe, expect, test } from "vitest";
import { AccessStore, isStopped, MAX_TOKENS, parseAccess, type AccessToken } from "../../src/web/access.js";
import type { WebSettings } from "../../src/web/config.js";

const settings = (): WebSettings => ({ port: 8743, lan: false, token: "x".repeat(32) });
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

describe("jetons externes : création et recherche", () => {
	test("jeton sct_ext_, nom nettoyé, seule l'empreinte enregistrée", () => {
		let saved = 0;
		const s = settings();
		const store = new AccessStore(s, () => saved++);
		const r = store.create({ name: " VoiceAttack ", level: "pilot", lan: false });
		if (typeof r === "string") throw new Error(r);
		expect(r.secret.startsWith("sct_ext_")).toBe(true);
		expect(r.secret).toHaveLength(51);
		expect(r.token).toMatchObject({ name: "VoiceAttack", level: "pilot", lan: false, last4: r.secret.slice(-4), hash: sha(r.secret) });
		expect(JSON.stringify(s)).not.toContain(r.secret);
		expect(s.access).toHaveLength(1);
		expect(saved).toBe(1);
		expect(store.find(r.secret)?.id).toBe(r.token.id);
		expect(store.find(`${r.secret}x`)).toBeUndefined();
		expect(store.find("")).toBeUndefined();
	});

	test.each([
		["nom vide", { name: "  ", level: "read", lan: false }],
		["nom de 33 caractères", { name: "x".repeat(33), level: "read", lan: false }],
		["niveau inconnu", { name: "a", level: "admin", lan: false }],
		["réseau local pas booléen", { name: "a", level: "read", lan: "yes" }],
	])("refus : %s", (_n, input) => {
		expect(new AccessStore(settings(), () => {}).create(input)).toBe("invalid");
	});

	test("au plus 20 jetons", () => {
		const store = new AccessStore(settings(), () => {});
		for (let i = 0; i < MAX_TOKENS; i++) expect(typeof store.create({ name: `t${i}`, level: "read", lan: false })).toBe("object");
		expect(store.create({ name: "trop", level: "read", lan: false })).toBe("too_many");
	});

	test("nom déjà pris (sans tenir compte des majuscules ni des espaces autour) : refusé à la création et à la modification", () => {
		const store = new AccessStore(settings(), () => {});
		const a = store.create({ name: "Overlay", level: "read", lan: false });
		const b = store.create({ name: "Bot", level: "read", lan: false });
		if (typeof a !== "object" || typeof b !== "object") throw new Error("création");
		expect(store.create({ name: "  overlay ", level: "pilot", lan: false })).toBe("name_taken");
		expect(store.update(b.token.id, { name: "OVERLAY" })).toBe("name_taken");
		expect(store.update(a.token.id, { name: "overlay", level: "pilot" })).toMatchObject({ name: "overlay", level: "pilot" });
		expect(store.list()).toHaveLength(2);
	});

	test("modification et révocation", () => {
		const s = settings();
		const store = new AccessStore(s, () => {});
		const r = store.create({ name: "a", level: "read", lan: false });
		if (typeof r === "string") throw new Error(r);
		expect(store.update(r.token.id, { level: "pilot_full", lan: true })).toMatchObject({ level: "pilot_full", lan: true, name: "a" });
		expect(store.update(r.token.id, { level: "god" })).toBe("invalid");
		expect(store.update("nope", { lan: true })).toBe("unknown");
		expect(store.remove(r.token.id)).toBe(true);
		expect(store.remove(r.token.id)).toBe(false);
		expect(store.find(r.secret)).toBeUndefined();
		expect(s.access).toBeUndefined();
	});
});

describe("jetons externes : renouvellement", () => {
	test("nouveau secret, même id, nom, niveau et réseau local ; l'ancien ne marche plus", () => {
		let saved = 0;
		const s = settings();
		const store = new AccessStore(s, () => saved++);
		const r = store.create({ name: "VA", level: "pilot", lan: true });
		if (typeof r === "string") throw new Error(r);
		const n = store.renew(r.token.id);
		if (typeof n === "string") throw new Error(n);
		expect(n.secret).not.toBe(r.secret);
		expect(n.secret).toHaveLength(51);
		expect(n.token).toMatchObject({ id: r.token.id, name: "VA", level: "pilot", lan: true, last4: n.secret.slice(-4), hash: sha(n.secret) });
		expect(store.find(r.secret)).toBeUndefined();
		expect(store.find(n.secret)?.id).toBe(r.token.id);
		expect(s.access).toHaveLength(1);
		expect(saved).toBe(2);
		expect(store.renew("nope")).toBe("unknown");
	});
});

describe("jetons externes : stop", () => {
	test("stop sans limite, stop pour une durée, reprise ; gardé dans settings.json", () => {
		const s = settings();
		const store = new AccessStore(s, () => {});
		const r = store.create({ name: "VA", level: "pilot", lan: false });
		if (typeof r === "string") throw new Error(r);
		expect(isStopped(r.token)).toBe(false);
		const off = store.stop(r.token.id);
		if (typeof off === "string") throw new Error(off);
		expect(off.stopped).toEqual({ until: null });
		expect(isStopped(off)).toBe(true);
		const now = Date.parse("2026-11-25T10:00:00.000Z");
		const tmp = store.stop(r.token.id, 15, now);
		if (typeof tmp === "string") throw new Error(tmp);
		expect(tmp.stopped).toEqual({ until: "2026-11-25T10:15:00.000Z" });
		expect(isStopped(tmp, now + 14 * 60_000)).toBe(true);
		expect(isStopped(tmp, now + 15 * 60_000)).toBe(false);
		expect(parseAccess(JSON.parse(JSON.stringify(s.access)))[0].stopped).toEqual({ until: "2026-11-25T10:15:00.000Z" });
		const on = store.start(r.token.id);
		if (typeof on === "string") throw new Error(on);
		expect(on).not.toHaveProperty("stopped");
		expect(store.stop(r.token.id, 0)).toBe("invalid");
		expect(store.stop(r.token.id, 1441)).toBe("invalid");
		expect(store.stop(r.token.id, 1.5)).toBe("invalid");
		expect(store.stop("nope")).toBe("unknown");
		expect(store.start("nope")).toBe("unknown");
	});
});

describe("jetons externes : journal en mémoire", () => {
	test("100 dernières entrées, refus comptés, dernière utilisation", () => {
		const store = new AccessStore(settings(), () => {});
		const r = store.create({ name: "a", level: "read", lan: false });
		if (typeof r === "string") throw new Error(r);
		expect(store.log(r.token.id)).toEqual({ entries: [], refused: 0, lastUsed: null });
		for (let i = 0; i < 101; i++) store.record(r.token.id, { at: `t${String(i).padStart(3, "0")}`, method: "GET", path: "/p", status: i % 10 === 1 ? 403 : 200 });
		const log = store.log(r.token.id);
		expect(log.entries).toHaveLength(100);
		expect(log.entries.at(-1)?.at).toBe("t100");
		expect(log.entries[0].at).toBe("t001");
		expect(log.refused).toBe(10);
		expect(log.lastUsed).toBe("t100");
	});

	test("un appel en alerte (403, 400, 5xx) reste visible même chassé par 100 appels normaux ; 404 ne compte pas", () => {
		const store = new AccessStore(settings(), () => {});
		const r = store.create({ name: "a", level: "read", lan: false });
		if (typeof r === "string") throw new Error(r);
		const at = (i: number) => `2026-11-25T10:00:${String(i).padStart(3, "0")}Z`;
		store.record(r.token.id, { at: at(0), method: "GET", path: "/api/v1/access/tokens", status: 403 });
		store.record(r.token.id, { at: at(1), method: "GET", path: "/api/v1/telemetry/{section}", status: 404 });
		store.record(r.token.id, { at: at(2), method: "POST", path: "/api/v1/actions/{name}/trigger", status: 502 });
		for (let i = 3; i < 203; i++) store.record(r.token.id, { at: at(i), method: "GET", path: "/api/v1/status", status: 200 });
		const log = store.log(r.token.id);
		expect(log.entries.map((e) => e.status).slice(0, 3)).toEqual([403, 502, 200]);
		expect(log.entries).toHaveLength(102);
		expect(log.entries.some((e) => e.status === 404)).toBe(false);
		expect(log.lastUsed).toBe(at(202));
	});

	test("une action sensible reste visible même chassée par 100 appels normaux", () => {
		const store = new AccessStore(settings(), () => {});
		const r = store.create({ name: "a", level: "pilot", lan: false });
		if (typeof r === "string") throw new Error(r);
		const at = (i: number) => `2026-11-25T10:00:${String(i).padStart(3, "0")}Z`;
		store.record(r.token.id, { at: at(0), method: "POST", path: "/api/v1/actions/{name}/trigger", status: 200, sensitive: true });
		for (let i = 1; i < 201; i++) store.record(r.token.id, { at: at(i), method: "GET", path: "/api/v1/status", status: 200 });
		const log = store.log(r.token.id);
		expect(log.entries[0]).toEqual({ at: at(0), method: "POST", path: "/api/v1/actions/{name}/trigger", status: 200, sensitive: true });
		expect(log.entries).toHaveLength(101);
	});

	test("des erreurs ne chassent pas les actions sensibles, et l'inverse ; tri par date ; 50 de chaque au plus", () => {
		const store = new AccessStore(settings(), () => {});
		const r = store.create({ name: "a", level: "pilot", lan: false });
		if (typeof r === "string") throw new Error(r);
		const at = (i: number) => `2026-11-25T10:${String(i).padStart(4, "0")}Z`;
		let i = 0;
		store.record(r.token.id, { at: at(i++), method: "POST", path: "/api/v1/actions/{name}/trigger", status: 502, sensitive: true });
		for (let k = 0; k < 60; k++) store.record(r.token.id, { at: at(i++), method: "GET", path: "/api/v1/status", status: 500 });
		store.record(r.token.id, { at: at(i++), method: "POST", path: "/api/v1/ship/functions/{id}/press", status: 200, sensitive: true });
		for (let k = 0; k < 60; k++) store.record(r.token.id, { at: at(i++), method: "POST", path: "/api/v1/actions/{name}/trigger", status: 200, sensitive: true });
		for (let k = 0; k < 200; k++) store.record(r.token.id, { at: at(i++), method: "GET", path: "/api/v1/status", status: 200 });
		const log = store.log(r.token.id);
		const old = log.entries.slice(0, log.entries.length - 100);
		expect(old.filter((e) => e.sensitive)).toHaveLength(50);
		expect(old.filter((e) => !e.sensitive)).toHaveLength(50);
		expect(old.map((e) => e.at)).toEqual([...old.map((e) => e.at)].sort());
		// Les 50 sensibles gardées sont les plus récentes : la toute première (502) a été évincée par les suivantes.
		expect(old.some((e) => e.at === at(0))).toBe(false);
	});
});

describe("jetons externes : lecture de settings.json", () => {
	test("entrées invalides ignorées", () => {
		const ok = { id: "abc", name: "VA", level: "pilot", lan: false, hash: "a".repeat(64), last4: "wxyz", created: "2026-11-24T10:00:00.000Z" };
		expect(parseAccess([ok, { id: "x" }, { ...ok, id: "def", level: "god" }, "zzz", { ...ok, id: "ghi", hash: "court" }])).toEqual([ok]);
		expect(parseAccess(undefined)).toEqual([]);
		expect(parseAccess({})).toEqual([]);
	});
});

describe("droits personnalisés dans settings.json", () => {
	test("lus s'ils sont valides, nettoyés sinon ; ancien fichier sans rights inchangé", () => {
		const base = { id: "a1", name: "VA", level: "pilot", lan: false, hash: "0".repeat(64), last4: "abcd", created: "t" };
		const [withRights, without, junk] = parseAccess([
			{ ...base, rights: { "read.status": true, "admin": true, "x": 1 } },
			{ ...base, id: "a2", name: "VB" },
			{ ...base, id: "a3", name: "VC", rights: "n'importe quoi" },
		]);
		expect(withRights.rights).toEqual({ "read.status": true });
		expect(without).not.toHaveProperty("rights");
		// Abîmé : personnalisé sans aucun droit, jamais ceux du niveau.
		expect(junk.rights).toEqual({});
	});
});

describe("external tokens: level lowered without new rights (review)", () => {
	test("rights above the new level do not stay in the file", async () => {
		const { AccessStore } = await import("../../src/web/access.js");
		const settings: Record<string, unknown> = {};
		const store = new AccessStore(settings as never, () => {});
		const r = store.create({ name: "Bas", level: "pilot", lan: false, rights: { "read.ship": true, "actions.lights_controller": true } });
		if (typeof r === "string") throw new Error(r);
		const u = store.update(r.token.id, { level: "read" });
		if (typeof u === "string") throw new Error(u);
		expect(u.rights).toEqual({ "read.ship": true, "actions.lights_controller": false });
	});
});

describe("calls: plugins a token may query (never part of rights)", () => {
	test("create keeps unique valid ids, without making the token custom", () => {
		const r = new AccessStore(settings(), () => {}).create({ name: "VA", level: "read", lan: false, calls: ["rockcalc", "rockcalc"] });
		if (typeof r === "string") throw new Error(r);
		expect(r.token.calls).toEqual(["rockcalc"]);
		expect(r.token.rights).toBeUndefined();
	});
	test.each([
		["not a list", "rockcalc"],
		["a name like a path", ["../x"]],
		["a reserved name", ["__proto__"]],
		["more than 50", Array.from({ length: 51 }, (_, i) => `p${i}`)],
	])("create refuses %s", (_n, calls) => {
		expect(new AccessStore(settings(), () => {}).create({ name: "X", level: "read", lan: false, calls })).toBe("invalid");
	});
	test("update: absent keeps them, an empty list removes them", () => {
		const store = new AccessStore(settings(), () => {});
		const r = store.create({ name: "VA", level: "read", lan: false, calls: ["rockcalc"] });
		if (typeof r === "string") throw new Error(r);
		expect(store.update(r.token.id, { name: "VA2" })).toMatchObject({ calls: ["rockcalc"] });
		expect(store.update(r.token.id, { calls: [] })).not.toHaveProperty("calls");
	});
	test("read from settings.json: invalid ids dropped, the token kept", () => {
		const saved = { id: "abc", name: "VA", level: "read", lan: false, hash: "0".repeat(64), last4: "abcd", created: "t" };
		expect(parseAccess([{ ...saved, calls: ["ok", "../bad", 3] }])[0].calls).toEqual(["ok"]);
		expect(parseAccess([{ ...saved, calls: [] }])[0]).not.toHaveProperty("calls");
	});
	test("a plugin's token gets the calls of its grant, also when regranted", () => {
		const store = new AccessStore(settings(), () => {});
		const secret = store.issuePlugin("me", "Me", { level: "read", views: { read: false, edit: false, create: false }, calls: ["other"] });
		expect(store.find(secret)?.calls).toEqual(["other"]);
		store.regrantPlugin("me", { level: "read", views: { read: false, edit: false, create: false } });
		expect(store.find(secret)?.calls).toBeUndefined();
	});
});

describe("external tokens: automatic pause after refused calls", () => {
	const T0 = Date.parse("2026-12-23T10:00:00.000Z");
	function make(pauseAfter?: number) {
		const s = settings();
		const paused: string[] = [];
		const store = new AccessStore(s, () => {}, { ...(pauseAfter !== undefined ? { pauseAfter } : {}), onPaused: (id) => paused.push(id) });
		const r = store.create({ name: "VA", level: "read", lan: false });
		if (typeof r === "string") throw new Error(r);
		const { id } = r.token;
		const call = (status: number, seconds: number) => store.record(id, { at: new Date(T0 + seconds * 1000).toISOString(), method: "GET", path: "/x", status });
		return { s, store, id, paused, call, token: () => store.list()[0] };
	}

	test("the fifth refused call pauses it, accepted calls in between or not; kept in settings.json", () => {
		const m = make();
		for (let i = 0; i < 4; i++) {
			m.call(i % 2 ? 401 : 403, i * 30);
			m.call(200, i * 30 + 1);
		}
		expect(isStopped(m.token())).toBe(false);
		m.call(403, 120);
		expect(m.token().stopped).toEqual({ until: null, reason: "refused" });
		expect(m.paused).toEqual([m.id]);
		expect(parseAccess(JSON.parse(JSON.stringify(m.s.access)))[0].stopped).toEqual({ until: null, reason: "refused" });
		// Calls refused because it is paused change nothing more.
		for (let i = 0; i < 6; i++) m.call(403, 130 + i);
		expect(m.paused).toHaveLength(1);
	});

	test("only refusals count: neither 404, 400 nor 503", () => {
		const m = make();
		for (let i = 0; i < 30; i++) m.call([404, 400, 503][i % 3], i);
		expect(m.token()).not.toHaveProperty("stopped");
	});

	test("refusals spread over more than ten minutes do not pause it", () => {
		const m = make();
		for (let i = 0; i < 12; i++) m.call(403, i * 151);
		expect(m.token()).not.toHaveProperty("stopped");
	});

	test("resumed: it works again and the count starts over", () => {
		const m = make();
		for (let i = 0; i < 5; i++) m.call(403, i);
		m.store.start(m.id);
		for (let i = 0; i < 4; i++) m.call(403, 10 + i);
		expect(m.token()).not.toHaveProperty("stopped");
		m.call(403, 20);
		expect(isStopped(m.token())).toBe(true);
	});

	test("a stop by the player has no reason; a plugin and a limit of 0 are never paused", () => {
		const m = make();
		const off = m.store.stop(m.id);
		if (typeof off === "string") throw new Error(off);
		expect(off.stopped).toEqual({ until: null });
		const none = make(0);
		for (let i = 0; i < 9; i++) none.call(403, i);
		expect(none.token()).not.toHaveProperty("stopped");
		m.store.issuePlugin("P", "P", { level: "read", views: { read: false, edit: false, create: false } });
		for (let i = 0; i < 9; i++) m.store.record("plugin:P", { at: new Date(T0 + i).toISOString(), method: "GET", path: "/x", status: 403 });
		expect(m.paused).toEqual([]);
	});
});
