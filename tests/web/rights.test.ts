import { describe, expect, test } from "vitest";
import type { AccessLevel, AccessToken, Caller } from "../../src/web/access.js";
import { READ_RIGHTS, capabilitiesOf, cleanRights, describeCaller, levelRights } from "../../src/web/rights.js";

const CATS = ["spaceship_power", "lights_controller"];
const ext = (level: AccessLevel, over: Partial<AccessToken> = {}): Caller => ({
	kind: "external",
	token: { id: "a", name: "VA", level, lan: false, hash: "0".repeat(64), last4: "abcd", created: "t", ...over },
});

describe("capabilitiesOf", () => {
	test("toutes les clés connues sont présentes, false compris", () => {
		const can = capabilitiesOf(ext("read"), CATS);
		expect(Object.keys(can)).toEqual([
			...READ_RIGHTS,
			"read.debug",
			"actions.lights_controller",
			"actions.spaceship_power",
			"actions.unknown",
			"actions.dangerous",
			"actions.protected",
			"morse.send",
			"views.read",
			"views.edit",
			"views.create",
			"net.lan",
			"admin",
		]);
	});

	test("catégories dédoublonnées et triées", () => {
		const keys = Object.keys(capabilitiesOf(ext("read"), ["b_cat", "a_cat", "b_cat"])).filter((k) => k.endsWith("_cat"));
		expect(keys).toEqual(["actions.a_cat", "actions.b_cat"]);
	});

	test.each([
		["read", false, false],
		["pilot", true, false],
		["pilot_full", true, true],
	] as const)("niveau %s : actions %s, protégées %s", (level, act, prot) => {
		const can = capabilitiesOf(ext(level), CATS);
		for (const k of READ_RIGHTS) expect(can[k]).toBe(true);
		expect(can["read.debug"]).toBe(false);
		for (const k of ["actions.spaceship_power", "actions.lights_controller", "actions.unknown", "actions.dangerous", "morse.send"]) expect(can[k]).toBe(act);
		expect(can["actions.protected"]).toBe(prot);
		expect(can).toMatchObject({ "views.read": false, "views.edit": false, "views.create": false, admin: false });
	});

	test("net.lan suit la case du jeton ; plugin : jamais, vues recopiées", () => {
		expect(capabilitiesOf(ext("read", { lan: true }), CATS)["net.lan"]).toBe(true);
		expect(capabilitiesOf(ext("read"), CATS)["net.lan"]).toBe(false);
		const plg = ext("pilot", { lan: true, plugin: { id: "overlay", views: { read: true, edit: ["v1"], create: false } } });
		expect(capabilitiesOf(plg, CATS)).toMatchObject({ "net.lan": false, "views.read": true, "views.edit": ["v1"], "views.create": false, "actions.dangerous": true });
	});

	test("main et mobile", () => {
		expect(capabilitiesOf({ kind: "main" }, CATS)).toMatchObject({ admin: true, "net.lan": false, "read.debug": true, "actions.protected": true, "views.edit": "all", "views.create": true });
		expect(capabilitiesOf({ kind: "mobile" }, CATS)).toMatchObject({ admin: false, "net.lan": true, "actions.protected": true, "views.edit": "all" });
	});

	test("anonyme : tout faux", () => {
		const can = capabilitiesOf({ kind: "anonymous" }, CATS);
		expect(Object.values(can).every((v) => v === false)).toBe(true);
	});
});

describe("describeCaller", () => {
	test("plugin, externe, main ; jamais de secret", () => {
		const plg = ext("pilot", { name: "Overlay", plugin: { id: "overlay", views: { read: false, edit: false, create: false } } });
		expect(describeCaller(plg, CATS)).toMatchObject({ kind: "plugin", name: "Overlay", plugin: "overlay", level: "pilot", custom: false });
		expect(describeCaller(ext("read"), CATS)).toMatchObject({ kind: "external", name: "VA", plugin: null, level: "read" });
		expect(describeCaller({ kind: "main" }, CATS)).toMatchObject({ kind: "main", name: null, plugin: null, level: null, custom: false });
		expect(describeCaller({ kind: "mobile" }, CATS)).toMatchObject({ kind: "mobile", level: null });
		const text = JSON.stringify(describeCaller(ext("read", { stopped: { until: null } }), CATS));
		for (const s of ["abcd", "0".repeat(64), "\"id\"", "created", "stopped", "hash"]) expect(text).not.toContain(s);
	});
});

describe("droits personnalisés (étape 2)", () => {
	test("seuls les droits cochés, jamais au-dessus du niveau", () => {
		const can = capabilitiesOf(ext("read", { rights: { "read.status": true, "actions.spaceship_power": true, "actions.protected": true } }), CATS);
		expect(can["read.status"]).toBe(true);
		expect(can["read.ship"]).toBe(false);
		expect(can["actions.spaceship_power"]).toBe(false);
		expect(can["actions.protected"]).toBe(false);
		expect(can["read.debug"]).toBe(false);
		expect(can.admin).toBe(false);
	});

	test("Pilotage personnalisé : catégories choisies ; catégorie inconnue fermée, sauf actions.unknown coché", () => {
		const one = capabilitiesOf(ext("pilot", { rights: { "actions.lights_controller": true } }), [...CATS, "new_cat"]);
		expect(one).toMatchObject({ "actions.lights_controller": true, "actions.spaceship_power": false, "actions.new_cat": false, "actions.unknown": false });
		const open = capabilitiesOf(ext("pilot", { rights: { "actions.unknown": true } }), [...CATS, "new_cat"]);
		expect(open).toMatchObject({ "actions.new_cat": true, "actions.unknown": true, "actions.spaceship_power": true });
		// Jeton de niveau : une catégorie nouvelle suit le niveau, comme avant.
		expect(capabilitiesOf(ext("pilot"), [...CATS, "new_cat"])["actions.new_cat"]).toBe(true);
	});

	test("actions.protected implique actions.dangerous (sous le plafond)", () => {
		expect(capabilitiesOf(ext("pilot_full", { rights: { "actions.protected": true } }), CATS)).toMatchObject({ "actions.protected": true, "actions.dangerous": true });
		expect(capabilitiesOf(ext("pilot", { rights: { "actions.protected": true } }), CATS)).toMatchObject({ "actions.protected": false, "actions.dangerous": false });
	});

	test("custom vrai seulement avec des droits personnalisés ; main et mobile inchangés", () => {
		expect(describeCaller(ext("pilot", { rights: { "read.status": true } }), CATS).custom).toBe(true);
		expect(describeCaller(ext("pilot"), CATS).custom).toBe(false);
		expect(capabilitiesOf({ kind: "main" }, CATS)).toMatchObject({ "actions.protected": true, "read.debug": true, admin: true });
	});

	test("cleanRights : booléens seulement, clés inconnues ignorées ; un objet vide reste personnalisé (tout refusé)", () => {
		expect(cleanRights({ "read.status": true, "actions.player": false, "admin": true, "read.debug": true, "nope": true, "morse.send": "oui" })).toEqual({ "read.status": true, "actions.player": false });
		expect(cleanRights({})).toEqual({});
		expect(cleanRights("x")).toEqual({});
		expect(cleanRights(undefined)).toBeUndefined();
	});

	test("levelRights : la table des trois niveaux", () => {
		expect(levelRights("read", CATS)).toMatchObject({ "read.ship": true, "actions.spaceship_power": false, "morse.send": false });
		expect(levelRights("pilot", CATS)).toMatchObject({ "actions.spaceship_power": true, "actions.dangerous": true, "actions.protected": false });
		expect(levelRights("pilot_full", CATS)).toMatchObject({ "actions.protected": true });
	});
});

describe("capabilitiesOf: query a plugin (plugins.<id>)", () => {
	test("true for each granted plugin only, never from a level", () => {
		const can = capabilitiesOf(ext("pilot_full", { calls: ["wingrock"] }), CATS);
		expect(can["plugins.wingrock"]).toBe(true);
		expect(can["plugins.wingpulse"]).toBeUndefined();
		expect(Object.keys(capabilitiesOf(ext("pilot_full"), CATS)).some((k) => k.startsWith("plugins."))).toBe(false);
	});
});
