import { describe, expect, test } from "vitest";
// @ts-expect-error module JS de la page, sans types
import { idMap, startPage } from "../../src/web/static/plugins.js";

describe("fenêtre Plugins : tables par id", () => {
	test("un plugin « __proto__ » ou « constructor » sans journal n'a pas d'entrée (la fenêtre restait vide)", () => {
		const logs = idMap();
		expect(logs["__proto__"]).toBeUndefined();
		expect(logs["constructor"]).toBeUndefined();
		logs["__proto__"] = { calls: { entries: [] }, output: [] };
		expect(Object.keys(logs)).toEqual(["__proto__"]);
	});

	test("« vu » relu depuis le stockage : __proto__ reste une entrée, une valeur invalide donne une table vide", () => {
		expect(idMap(JSON.parse('{"__proto__": "2026-11-25T10:00:00Z", "a": "x"}'))["__proto__"]).toBe("2026-11-25T10:00:00Z");
		expect(Object.keys(idMap([1, 2]))).toEqual([]);
		expect(Object.keys(idMap(null))).toEqual([]);
	});
});

describe("journaux : rouge = alerte", () => {
	test("même règle dans la page et dans l'appli : 400, 401, 403 et 5xx ; 404 et 409 restent neutres", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { isAlert } = await import("../../src/web/static/access.js");
		const { isAlertStatus } = await import("../../src/web/access.js");
		for (const s of [200, 201, 204, 400, 401, 403, 404, 409, 422, 500, 502, 503]) expect(isAlert(s)).toBe(isAlertStatus(s));
		expect([200, 400, 401, 403, 404, 409, 502].filter(isAlert)).toEqual([400, 401, 403, 502]);
	});
});

describe("fenêtre Plugins : niveau présélectionné", () => {
	test("jamais Pilotage complet d'office ; un accord existant au plus égal à la demande est gardé", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { defaultLevel } = await import("../../src/web/static/plugins.js");
		expect(defaultLevel("pilot_full")).toBe("pilot");
		expect(defaultLevel("pilot")).toBe("pilot");
		expect(defaultLevel("read")).toBe("read");
		expect(defaultLevel("pilot_full", "pilot_full")).toBe("pilot_full");
		expect(defaultLevel("pilot_full", "read")).toBe("read");
		expect(defaultLevel("pilot", "pilot_full")).toBe("pilot");
		expect(defaultLevel("read", "pilot")).toBe("read");
	});
});

describe("fenêtre Plugins : avertissement Pilotage complet", () => {
	test("dit que toute action dangereuse est marquée à tous les niveaux, et que le journal n'empêche rien (FR + EN)", async () => {
		const { I18N } = await import("../../src/web/static/i18n.js");
		expect(I18N.fr.pluginsFullWarn).toContain("chaque action dangereuse, à tous les niveaux");
		expect(I18N.fr.pluginsFullWarn).toContain("il n'empêche pas");
		expect(I18N.fr.pluginsFullWarn).not.toContain("protégée");
		expect(I18N.en.pluginsFullWarn).toContain("every dangerous action");
		expect(I18N.en.pluginsFullWarn).toContain("it does not block");
		expect(I18N.en.pluginsFullWarn).not.toContain("protected");
	});
});

describe("fenêtre Plugins : droits choisis un par un", () => {
	test("grantBody : sans rights dans le manifeste, pas de clé rights", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { grantBody } = await import("../../src/web/static/plugins.js");
		expect(grantBody({ access: "pilot" }, {}, "pilot")).toEqual({ level: "pilot" });
	});

	test("grantBody : droits demandés et cochés → plafond et carte des clés demandées", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { grantBody } = await import("../../src/web/static/plugins.js");
		const m = { access: "pilot", rights: ["read.ship", "actions.lights_controller"] };
		expect(grantBody(m, { "read.ship": true, "actions.lights_controller": true, "actions.spaceship_power": true }, "pilot")).toEqual({
			level: "pilot",
			rights: { "read.ship": true, "actions.lights_controller": true },
		});
		expect(grantBody(m, { "read.ship": true }, "pilot")).toEqual({ level: "read", rights: { "read.ship": true, "actions.lights_controller": false } });
	});

	test("grantBody : jamais au-dessus du niveau du manifeste", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { grantBody } = await import("../../src/web/static/plugins.js");
		const m = { access: "read", rights: ["read.ship", "actions.lights_controller"] };
		expect(grantBody(m, { "read.ship": true, "actions.lights_controller": true }, "read")).toEqual({
			level: "read",
			rights: { "read.ship": true, "actions.lights_controller": false },
		});
	});
});

describe("fenêtre Plugins : badge de la carte", () => {
	test("droits égaux à un niveau → ce niveau ; sinon Personnalisé ; sans droits → niveau accordé", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { grantBadge } = await import("../../src/web/static/plugins.js");
		const m = { access: "pilot", rights: ["read.status", "read.ship", "actions.lights_controller"] };
		expect(grantBadge(m, { level: "pilot", rights: { "read.status": true, "read.ship": true, "actions.lights_controller": true } })).toBe("pilot");
		expect(grantBadge(m, { level: "read", rights: { "read.status": true, "read.ship": true, "actions.lights_controller": false } })).toBe("read");
		expect(grantBadge(m, { level: "pilot", rights: { "read.status": false, "read.ship": true, "actions.lights_controller": true } })).toBe("custom");
		expect(grantBadge({ access: "pilot" }, { level: "read" })).toBe("read");
	});
});

describe("fenêtre Plugins : droits de départ", () => {
	test("accord enregistré plafonné par son niveau ; morse sans phares jamais coché", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { startRights } = await import("../../src/web/static/plugins.js");
		const m = { access: "pilot", rights: ["read.ship", "actions.lights_controller", "morse.send"] };
		const kept = startRights(m, { level: "read", rights: { "read.ship": true, "actions.lights_controller": true } }, "read");
		expect([kept["read.ship"], kept["actions.lights_controller"]]).toEqual([true, false]);
		const fresh = startRights({ access: "pilot", rights: ["read.ship", "morse.send"] }, undefined, "pilot");
		expect([fresh["read.ship"], fresh["morse.send"]]).toEqual([true, false]);
	});
});

describe("fenêtre Plugins : modifier les droits d'un plugin activé", () => {
	test("mode de la fenêtre d'accord selon l'état ; pas de case de confiance pour modifier", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { consentMode } = await import("../../src/web/static/plugins.js");
		const g = { level: "pilot", views: { read: false, edit: false, create: false } };
		expect(consentMode({ state: "new" })).toBe("enable");
		expect(consentMode({ state: "disabled", grant: g })).toBe("enable");
		expect(consentMode({ state: "changed", grant: g })).toBe("review");
		for (const state of ["running", "stopped", "failed"]) expect(consentMode({ state, grant: g }), state).toBe("edit");
		expect(consentMode({ state: "invalid", grant: g })).toBe(null);
	});
});

describe("fenêtre Plugins : badge (relecture)", () => {
	test("3. droits posés par l'API égaux à un autre niveau : le badge montre ce niveau", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { grantBadge } = await import("../../src/web/static/plugins.js");
		const m = { access: "pilot", rights: ["read.status", "actions.lights_controller"] };
		expect(grantBadge(m, { level: "pilot", rights: { "read.status": true, "actions.lights_controller": false } })).toBe("read");
	});
});

describe("plugin window: its page in an app tab", () => {
	test("ticked by default when the plugin has a page, on first activation and for a new version", () => {
		const page = { page: {} };
		expect(startPage({ state: "new", manifest: page })).toBe(true);
		expect(startPage({ state: "disabled", manifest: page })).toBe(true);
		expect(startPage({ state: "changed", manifest: page, grant: { level: "read" } })).toBe(true);
	});

	test("no page: not ticked", () => {
		expect(startPage({ state: "new", manifest: {} })).toBe(false);
	});

	test("editing the rights of an enabled plugin keeps the player's choice", () => {
		const page = { page: {} };
		expect(startPage({ state: "running", manifest: page, grant: { level: "read" }, pageShown: false })).toBe(false);
		expect(startPage({ state: "running", manifest: page, grant: { level: "read" }, pageShown: true })).toBe(true);
	});
});

describe("enable window: commands open to other tools", () => {
	test("external commands: listed with description, new ones marked", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { externalList } = await import("../../src/web/static/plugins.js");
		expect(externalList({ commands: { a: { args: {} }, b: { args: {}, external: true, description: "Estimates" }, c: { args: {}, external: true } } }, { external: ["b"] })).toEqual([
			{ name: "b", description: "Estimates", isNew: false },
			{ name: "c", isNew: true },
		]);
		// No earlier consent (first enable): nothing is « new », as for rights.
		expect(externalList({ commands: { c: { args: {}, external: true } } }, undefined)).toEqual([{ name: "c", isNew: false }]);
		expect(externalList({}, undefined)).toEqual([]);
	});
});

describe("enable window: who may query this plugin", () => {
	test("tokens and plugins with its id in calls; sorted, stopped ones marked", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { whoCanQuery } = await import("../../src/web/static/plugins.js");
		const plugins = [
			{ id: "rockcalc", manifest: { name: "Rock Calc" }, grant: { level: "pilot" } },
			{ id: "squad", manifest: { name: "Squad Status" }, grant: { level: "pilot", calls: ["rockcalc"] } },
			{ id: "other", manifest: { name: "Other" }, grant: { level: "read", calls: ["x"] } },
			{ id: "fresh", manifest: { name: "Fresh" } },
		];
		const tokens = [
			{ id: "t1", name: "VoiceAttack", level: "read", calls: ["rockcalc"] },
			{ id: "t2", name: "Overlay", level: "pilot_full", calls: ["rockcalc"], stopped: { until: null } },
			{ id: "t3", name: "Nothing", level: "pilot" },
		];
		expect(whoCanQuery("rockcalc", plugins, tokens)).toEqual([
			{ kind: "token", name: "Overlay", stopped: true },
			{ kind: "token", name: "VoiceAttack", stopped: false },
			{ kind: "plugin", name: "Squad Status", stopped: false },
		]);
		expect(whoCanQuery("other", plugins, tokens)).toEqual([]);
	});
});

describe("enable window: « what it will be able to do » names the plugins it may query", () => {
	test("a query line only when calls are given", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { canDo } = await import("../../src/web/static/plugins.js");
		const m = { access: "read" };
		expect(canDo(m, {}, "read", { calls: ["Rock Calc"] })).toContainEqual({ kind: "query", names: ["Rock Calc"] });
		expect(canDo(m, {}, "read", { calls: [] }).some((l: { kind: string }) => l.kind === "query")).toBe(false);
	});
});
