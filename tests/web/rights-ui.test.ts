import { describe, expect, test } from "vitest";
// @ts-expect-error module JS de la page, sans types
import { bodyFor, ceilingOf, detectLevel, groupsFor, presetRights, setRight, warningsOf } from "../../src/web/static/rights-ui.js";

type Rights = Record<string, boolean>;
const keysOf = (cats: string[] = []): string[] => groupsFor(cats).flatMap((g: { keys: string[] }) => g.keys);

describe("écran des droits : niveaux et personnalisé", () => {
	test("préréglages : Pilotage = tout sauf protégées ; Lecture = lecture seule", () => {
		const keys = keysOf();
		const p: Rights = presetRights("pilot", keys);
		expect(p["actions.protected"]).toBe(false);
		expect(p["actions.dangerous"] && p["morse.send"] && p["actions.unknown"] && p["read.game"]).toBe(true);
		const read: Rights = presetRights("read", keys);
		expect(Object.entries(read).filter(([, v]) => v).map(([k]) => k).every((k) => k.startsWith("read."))).toBe(true);
		expect(presetRights("pilot_full", keys)["actions.protected"]).toBe(true);
	});

	test("décocher une case → personnalisé ; recocher → le niveau revient", () => {
		const keys = keysOf();
		const r = setRight(presetRights("pilot", keys), "actions.spaceship_power", false);
		expect(detectLevel(r, keys)).toBe("custom");
		expect(detectLevel(setRight(r, "actions.spaceship_power", true), keys)).toBe("pilot");
	});

	test("liens : protégées ⇒ dangereuses ; morse ⇒ phares", () => {
		expect(setRight({}, "actions.protected", true)["actions.dangerous"]).toBe(true);
		expect(setRight({ "actions.protected": true, "actions.dangerous": true }, "actions.dangerous", false)["actions.protected"]).toBe(false);
		expect(setRight({}, "morse.send", true)["actions.lights_controller"]).toBe(true);
		expect(setRight({ "morse.send": true, "actions.lights_controller": true }, "actions.lights_controller", false)["morse.send"]).toBe(false);
	});

	test("setRight ne modifie pas la carte reçue", () => {
		const r: Rights = { "read.ship": true };
		setRight(r, "read.ship", false);
		expect(r["read.ship"]).toBe(true);
	});

	test("plafond : protégées → pilot_full ; une action → pilot ; rien → read", () => {
		expect(ceilingOf({ "actions.protected": true })).toBe("pilot_full");
		expect(ceilingOf({ "read.ship": true, "morse.send": true })).toBe("pilot");
		expect(ceilingOf({ "read.ship": true, "actions.spaceship_radar": false })).toBe("read");
	});

	test("corps : niveau détecté → rights null ; personnalisé → carte complète, clés inconnues gardées", () => {
		const keys = keysOf();
		expect(bodyFor(presetRights("read", keys), keys)).toEqual({ level: "read", rights: null });
		const r = { ...setRight(presetRights("pilot", keys), "actions.player_emotes", false), "actions.new_cat": true };
		const b = bodyFor(r, keys);
		expect(b.level).toBe("pilot");
		expect(b.rights["actions.player_emotes"]).toBe(false);
		expect(b.rights["actions.new_cat"]).toBe(true);
		for (const k of keys) expect(typeof b.rights[k], k).toBe("boolean");
	});

	test("plugin : une clé non demandée n'est jamais cochée par un préréglage", () => {
		const keys = keysOf();
		const asked = new Set(["read.ship", "actions.lights_controller"]);
		const p: Rights = presetRights("pilot", keys, (k: string) => asked.has(k));
		expect(Object.keys(p).filter((k) => p[k])).toEqual(["read.ship", "actions.lights_controller"]);
		expect(presetRights("read", keys, (k: string) => asked.has(k))["actions.lights_controller"]).toBe(false);
		expect(detectLevel(p, keys, (k: string) => asked.has(k))).toBe("pilot");
	});

	test("catégorie vivante inconnue → groupe Nouveautés", () => {
		const news = groupsFor(["spaceship_power", "new_cat"]).find((g: { id: string }) => g.id === "news");
		expect(news.keys).toContain("actions.new_cat");
		expect(keysOf(["spaceship_power"]).filter((k) => k === "actions.spaceship_power")).toHaveLength(1);
	});

	test("couverture : chaque droit réglable du serveur a sa case", async () => {
		const { CUSTOM_RIGHTS } = await import("../../src/web/rights.js");
		const keys = keysOf();
		for (const k of CUSTOM_RIGHTS) expect(keys, k).toContain(k);
	});

	test("avertissements", () => {
		expect(warningsOf({ "actions.protected": true, "actions.dangerous": true, "read.events": true }, false)).toEqual(["rightsWarnProtected"]);
		expect(warningsOf({ "actions.dangerous": true }, true)).toEqual(["rightsWarnDangerous", "rightsWarnLan", "rightsWarnBlind"]);
		expect(warningsOf({ "read.status": true }, false)).toEqual([]);
	});
});

describe("écran des droits : textes FR et EN", () => {
	test("chaque groupe, droit et message existe dans les deux langues", async () => {
		const { I18N } = await import("../../src/web/static/i18n.js");
		// @ts-expect-error module JS de la page, sans types
		const { labelKey } = await import("../../src/web/static/rights-ui.js");
		const needed = [
			...keysOf().map((k) => labelKey(k)),
			...groupsFor([]).map((g: { id: string }) => `rightsGroup_${g.id}`),
			...["rightsWarnProtected", "rightsWarnDangerous", "rightsWarnLan", "rightsWarnBlind", "rightsWarn", "rightsWarnSep","rightsCustom", "rightsAsked", "rightsNotAsked", "rightsAboveLevel","rightsNoteCustom", "rightsNoteLevel", "rightsGroupAll", "rightsLevel"],
		];
		for (const lang of ["fr", "en"] as const) for (const k of needed) expect((I18N[lang] as Record<string, string>)[k], `${lang} ${k}`).toBeTruthy();
		expect(labelKey("read.status")).toBe("right_read_status");
	});
});

describe("écran des droits : relecture finale", () => {
	test("une case au-dessus du niveau permis (plugin) n'est pas cochable", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { canTick } = await import("../../src/web/static/rights-ui.js");
		const all = () => true;
		expect(canTick("actions.protected", "pilot", all)).toBe(false);
		expect(canTick("actions.lights_controller", "read", all)).toBe(false);
		expect(canTick("actions.protected", "pilot_full", all)).toBe(true);
		expect(canTick("read.ship", "read", all)).toBe(true);
		expect(canTick("read.ship", "pilot_full", (k: string) => k !== "read.ship")).toBe(false);
	});

	test("morse sans les phares demandés : pas cochable (il ne marcherait pas)", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { canTick } = await import("../../src/web/static/rights-ui.js");
		expect(canTick("morse.send", "pilot", (k: string) => k === "morse.send")).toBe(false);
		expect(canTick("morse.send", "pilot", (k: string) => k === "morse.send" || k === "actions.lights_controller")).toBe(true);
	});

	test("case de groupe : comptée sur les cases cochables seulement", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { groupState } = await import("../../src/web/static/rights-ui.js");
		const ship = groupsFor([]).find((g: { id: string }) => g.id === "ship");
		const ok = (k: string) => k === "actions.lights_controller";
		expect(groupState(ship, { "actions.lights_controller": true }, ok)).toEqual({ n: 1, total: 1, all: true });
		expect(groupState(ship, {}, ok)).toEqual({ n: 0, total: 1, all: false });
	});

	test("droits enregistrés plafonnés par le niveau à l'ouverture (comme le serveur)", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { capRights } = await import("../../src/web/static/rights-ui.js");
		const r = capRights({ "read.ship": true, "actions.spaceship_power": true, "actions.protected": true }, "read");
		expect(r).toEqual({ "read.ship": true, "actions.spaceship_power": false, "actions.protected": false });
		expect(ceilingOf(r)).toBe("read");
		expect(capRights({ "actions.protected": true, "actions.dangerous": true }, "pilot")).toEqual({ "actions.protected": false, "actions.dangerous": true });
	});
});

describe("écran des droits : jeton dont le niveau a baissé par l'API", () => {
	test("ouvrir puis enregistrer sans rien changer ne remonte pas le niveau", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { capRights } = await import("../../src/web/static/rights-ui.js");
		const keys = keysOf();
		const shown = capRights({ ...presetRights("pilot", keys), "actions.spaceship_power": true }, "read");
		expect(bodyFor(shown, keys).level).toBe("read");
	});
});

describe("écran des droits : petits défauts de la relecture", () => {
	test("1. un nom de catégorie du jeu inattendu n'a pas de case (sinon l'enregistrement serait refusé)", () => {
		const news = groupsFor(["new_cat", "Bad-Name", "x".repeat(65), "", "a.b"]).find((g: { id: string }) => g.id === "news");
		expect(news.keys).toEqual(["actions.unknown", "actions.new_cat"]);
	});

	test("2. un niveau qui ne change rien par rapport au précédent n'est pas proposé", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { levelsOffered } = await import("../../src/web/static/rights-ui.js");
		const keys = keysOf();
		expect(levelsOffered(keys, () => true, "pilot_full")).toEqual(["read", "pilot", "pilot_full"]);
		const noProtected = (k: string) => k !== "actions.protected";
		expect(levelsOffered(keys, noProtected, "pilot_full")).toEqual(["read", "pilot"]);
		expect(levelsOffered(keys, () => true, "pilot")).toEqual(["read", "pilot"]);
	});

	test("4. une catégorie refusée puis retirée du jeu garde sa case (le refus reste visible)", () => {
		const news = groupsFor([], { "actions.gone_cat": false, "read.ship": true, "actions.unknown": false }).find((g: { id: string }) => g.id === "news");
		expect(news.keys).toEqual(["actions.unknown", "actions.gone_cat"]);
	});
});

describe("rights screen: query plugins", () => {
	const names: Record<string, string> = { wingrock: "WingRock", wingpulse: "WingPulse", me: "Me", page: "Page" };
	const p = (id: string, level: string, external: string[], o: Record<string, unknown> = {}) => ({
		id,
		state: "running",
		grant: { level },
		manifest: { name: names[id], commands: Object.fromEntries([...external.map((c) => [c, { args: {}, external: true }]), ["page.only", { args: {} }]]) },
		...o,
	});

	test("call choices: unticked by default, any level (the tick is the consent), never the plugin itself", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { callChoices } = await import("../../src/web/static/rights-ui.js");
		const plugins = [p("wingrock", "read", ["mining.estimate", "mining.prices"]), p("wingpulse", "pilot", ["group.status"]), p("me", "read", ["x.y"]), p("page", "read", [])];
		expect(callChoices(plugins, [], "me")).toEqual([
			{ id: "wingrock", name: "WingRock", level: "read", count: 2, commands: ["mining.estimate", "mining.prices"], details: [{ name: "mining.estimate" }, { name: "mining.prices" }], checked: false },
			{ id: "wingpulse", name: "WingPulse", level: "pilot", count: 1, commands: ["group.status"], details: [{ name: "group.status" }], checked: false },
		]);
		expect(callChoices(plugins, ["wingpulse"]).find((c: { id: string }) => c.id === "wingpulse")).toMatchObject({ checked: true });
		// Descriptions written by the plugin come with the commands (« show »).
		const described = { ...p("wingrock", "read", []), manifest: { name: "WingRock", commands: { "a.b": { args: {}, external: true, description: "Estimates" } } } };
		expect(callChoices([described], [])[0].details).toEqual([{ name: "a.b", description: "Estimates" }]);
		// Not accepted yet (no grant): not offered.
		expect(callChoices([p("wingrock", "read", ["a.b"], { grant: undefined, state: "new" })], [])).toEqual([]);
	});

	test("calls sent: ticked ones, plus ids of plugins not offered right now (removed plugin keeps its right)", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { callChoices, callsToSend } = await import("../../src/web/static/rights-ui.js");
		const choices = callChoices([p("wingrock", "read", ["a.b"]), p("wingpulse", "pilot", ["c.d"])], ["wingrock", "gone"]);
		expect(callsToSend(choices, ["wingrock", "gone"])).toEqual(["wingrock", "gone"]);
	});

	test("level presets never tick a call right", () => {
		const keys = keysOf();
		for (const level of ["read", "pilot", "pilot_full"]) {
			expect(Object.keys(presetRights(level, keys)).some((k) => k.startsWith("plugins."))).toBe(false);
			expect(Object.keys(bodyFor(presetRights(level, keys), keys))).not.toContain("calls");
		}
	});
});
