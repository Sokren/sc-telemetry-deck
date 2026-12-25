import fs from "node:fs";
import { describe, expect, test } from "vitest";
import { DANGEROUS_ACTIONS } from "../../src/game/dangerous.js";
import { isDangerState, isReadOnly, SHIP_FUNCTIONS, shipFunction, type ShipFunctionId } from "../../src/ship/functions.js";
import { readShipState } from "../../src/ship/state.js";

type Obj = Record<string, unknown>;
/** Frame réelle : Avenger Titan, siège pilote, posé, train sorti (2026-11-21). */
const titan = JSON.parse(fs.readFileSync(new URL("../fixtures/titan-pilote.json", import.meta.url), "utf-8")) as { vehicle: Obj; actor: Obj };
const actions = (JSON.parse(fs.readFileSync(new URL("../../schema/actions.json", import.meta.url), "utf-8")) as { actions: { action_name: string }[] }).actions.map((a) => a.action_name);

/** Copie du vaisseau avec `vehicle.state` modifié. */
function withState(patch: (s: Obj) => void): Obj {
	const v = structuredClone(titan.vehicle) as { state: Obj };
	patch(v.state);
	return v;
}
const flight = (s: Obj) => s.flight as { state: Obj; settings: Obj };
/** `null` = section absente ou périmée. */
const read = (id: ShipFunctionId, vehicle: Obj | null = titan.vehicle, actor: Obj | null = titan.actor) =>
	readShipState(id, vehicle ?? undefined, actor ?? undefined);

describe("table des fonctions", () => {
	test("25 fonctions dans l'ordre de la spec", () => {
		expect(SHIP_FUNCTIONS.map((f) => f.id)).toEqual([
			"gear", "lights", "vtol", "transform", "decoupled", "gsafe", "cruise", "proximity", "esp", "speed_limiter", "gravity_comp",
			"stability", "wind_comp", "ifcs_core", "advanced_hud", "night_vision", "master_nav", "power_engines", "power_weapons",
			"power_shields", "power_main", "gimbals", "staggered_fire", "doors_closed", "doors_locked",
		]);
	});

	test("chaque commande existe dans le jeu", () => {
		for (const f of SHIP_FUNCTIONS) {
			for (const name of [f.on, f.off, f.toggle].filter((n): n is string => !!n)) {
				expect(actions, `${f.id} : ${name}`).toContain(name);
			}
		}
	});

	test("plus aucune fonction « On seulement » : portes, verrous et puissance générale dans les deux sens", () => {
		expect(SHIP_FUNCTIONS.filter((f) => f.onlyOn)).toEqual([]);
		expect(shipFunction("doors_locked")).toMatchObject({ on: "v_lock_all_doors", off: "v_unlock_all_doors", toggle: "v_toggle_all_doorlocks" });
	});

	test("ESP : bascule seulement", () => {
		expect(shipFunction("esp")).toMatchObject({ on: undefined, off: undefined, toggle: "v_ifcs_toggle_esp" });
	});

	test("id inconnu → train", () => {
		expect(shipFunction("v_self_destruct").id).toBe("gear");
		expect(shipFunction(undefined).id).toBe("gear");
	});

	test("liste des actions dangereuses complétée (10 noms, sans l'ouverture des portes)", () => {
		expect([...DANGEROUS_ACTIONS].sort()).toEqual(
			[
				"v_self_destruct", "v_eject", "v_emergency_exit", "v_power_set_off", "v_power_toggle",
				"v_unlock_all_doors", "v_unlock_all_ports", "v_toggle_all_doorlocks", "v_toggle_all_portlocks",
				"v_jettison_volatile_cargo",
			].sort(),
		);
	});
});

describe("état sur la frame réelle du Titan", () => {
	test.each<[ShipFunctionId, string]>([
		["gear", "on"],
		["vtol", "on"],
		["transform", "unavailable"],
		["lights", "off"],
		["decoupled", "off"],
		["gsafe", "on"],
		["proximity", "on"],
		["esp", "on"],
		["night_vision", "off"],
		["master_nav", "off"],
		["advanced_hud", "off"],
		["power_engines", "on"],
		["power_weapons", "on"],
		["power_shields", "on"],
		["power_main", "on"],
		["doors_closed", "unavailable"],
		["doors_locked", "unavailable"],
	])("%s → %s", (id, expected) => {
		expect(read(id)).toBe(expected);
	});
});

describe("absence et garde « assis »", () => {
	test("section vehicle absente ou périmée → unknown", () => {
		expect(read("gear", null)).toBe("unknown");
	});

	test("perso à pied (actor frais) → unknown même si vehicle est encore là", () => {
		const onFoot = { ...titan.actor, state: { locomotion: "ACTOR_LOCOMOTION_STATE_ON_FOOT" } };
		expect(read("gear", titan.vehicle, onFoot)).toBe("unknown");
		expect(read("gear", titan.vehicle, { state: {} })).toBe("unknown"); // locomotion non transmise (UNSPECIFIED)
	});

	test("actor absent → on se fie à vehicle", () => {
		expect(read("gear", titan.vehicle, null)).toBe("on");
	});
});

describe("déploiement", () => {
	const gear = (value: string | undefined) =>
		read("gear", withState((s) => (value === undefined ? delete flight(s).state.gear : (flight(s).state.gear = value))));

	test("en mouvement et valeurs inconnues", () => {
		expect(gear("VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYING")).toBe("moving-on");
		expect(gear("VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTING")).toBe("moving-off");
		expect(gear("VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTED")).toBe("off");
		expect(gear("VEHICLE_COMPONENT_DEPLOYMENT_STATE_UNSPECIFIED")).toBe("unknown");
		expect(gear("FUTUR")).toBe("unknown");
		expect(gear(undefined)).toBe("unavailable");
	});

	test("section flight absente → train indisponible", () => {
		expect(read("gear", withState((s) => delete s.flight))).toBe("unavailable");
	});
});

describe("réglages de vol (Availability)", () => {
	test("emptied by the game → off ; enabled without active → on, waiting ; absent → unavailable", () => {
		// Seen in game (2026-12-24): a setting the player turns off becomes `{}`.
		expect(read("gsafe", withState((s) => (flight(s).settings.ifcs_g_safe = {})))).toBe("off");
		expect(read("gsafe", withState((s) => (flight(s).settings = { ifcs_g_safe: {}, ifcs_core: {} })))).toBe("unavailable");
		expect(read("gsafe", withState((s) => (flight(s).settings.ifcs_g_safe = { enabled: true })))).toBe("on");
		// The core is the exception: enabled without active is a core that is offline.
		expect(read("ifcs_core", withState((s) => (flight(s).settings.ifcs_core = { enabled: true })))).toBe("off");
		expect(read("gsafe", withState((s) => delete flight(s).settings.ifcs_g_safe))).toBe("unavailable");
	});

	test("découplage = inverse de couplé", () => {
		expect(read("decoupled", withState((s) => (flight(s).settings.ifcs_coupled = { enabled: true })))).toBe("on");
		// Seen in game (2026-12-24): `{}` once decoupled.
		expect(read("decoupled", withState((s) => (flight(s).settings.ifcs_coupled = {})))).toBe("on");
		expect(read("decoupled", withState((s) => delete flight(s).settings.ifcs_coupled))).toBe("on");
	});

	test("no flight setting can be toggled → no decoupling either", () => {
		expect(read("decoupled", withState((s) => (flight(s).settings = {})))).toBe("unavailable");
		expect(read("decoupled", withState((s) => (flight(s).settings = { ifcs_coupled: {}, ifcs_core: {}, course_prediction: true })))).toBe("unavailable");
		expect(read("decoupled", withState((s) => delete s.flight))).toBe("unavailable");
	});

	test("phares et vision nocturne allumés", () => {
		expect(read("lights", withState((s) => (s.lights_enabled = true)))).toBe("on");
		expect(read("night_vision", withState((s) => (flight(s).settings.flight_light_amplification = true)))).toBe("on");
	});
});

describe("section flight absente (champ optional)", () => {
	test("vision nocturne et HUD avancé → indisponibles, pas « OFF »", () => {
		const noFlight = withState((s) => delete s.flight);
		expect(read("night_vision", noFlight)).toBe("unavailable");
		expect(read("advanced_hud", noFlight)).toBe("unavailable");
		expect(read("gsafe", noFlight)).toBe("unavailable");
		expect(read("cruise", noFlight)).toBe("unavailable");
	});
});

describe("croisière (lecture seule, vérifiée en jeu le 22/11/2026)", () => {
	test("activée = {enabled, active} ; coupée = champ vide ou absent → OFF, pas « indisponible »", () => {
		expect(read("cruise", withState((s) => (flight(s).settings.ifcs_cruise_mode = { enabled: true, active: true })))).toBe("on");
		expect(read("cruise", withState((s) => (flight(s).settings.ifcs_cruise_mode = {})))).toBe("off");
		expect(read("cruise", withState((s) => delete flight(s).settings.ifcs_cruise_mode))).toBe("off");
	});
	test("aucune commande du jeu : lecture seule", () => {
		expect(isReadOnly(SHIP_FUNCTIONS.find((f) => f.id === "cruise")!)).toBe(true);
		expect(SHIP_FUNCTIONS.filter(isReadOnly).map((f) => f.id)).toEqual(["cruise", "esp", "stability"]); // the last two: commands the game ignores
	});
});

describe("mode maître et HUD avancé", () => {
	const nav = (s: Obj) => (s.master_mode = { mode: "VEHICLE_MASTER_MODE_NAVIGATION" });

	test("NAV → on ; HUD lu sur l'indicateur NAV", () => {
		expect(read("master_nav", withState(nav))).toBe("on");
		expect(read("advanced_hud", withState((s) => (nav(s), (flight(s).settings.advanced_hud_enabled_nav = true))))).toBe("on");
		expect(read("advanced_hud", withState((s) => (nav(s), (flight(s).settings.advanced_hud_enabled_scm = true))))).toBe("off");
	});

	test("SCM → HUD lu sur l'indicateur SCM", () => {
		expect(read("advanced_hud", withState((s) => (flight(s).settings.advanced_hud_enabled_scm = true)))).toBe("on");
	});

	test("mode non transmis ou inconnu → unknown ; master_mode absent → unavailable", () => {
		expect(read("master_nav", withState((s) => (s.master_mode = {})))).toBe("unknown");
		expect(read("advanced_hud", withState((s) => (s.master_mode = {})))).toBe("unknown");
		expect(read("master_nav", withState((s) => (s.master_mode = { mode: "VEHICLE_MASTER_MODE_STEALTH" })))).toBe("unknown");
		expect(read("master_nav", withState((s) => delete s.master_mode))).toBe("unavailable");
	});
});

describe("puissance et portes", () => {
	test("puissance absente → indisponible ; champ absent → off", () => {
		expect(read("power_engines", withState((s) => delete s.power))).toBe("unavailable");
		expect(read("power_weapons", withState((s) => (s.power = { engines: true })))).toBe("off");
	});

	test("portes", () => {
		const doors = (open: string | undefined, lock: string | undefined) =>
			withState((s) => (s.doors = { ...(open && { open_state: open }), ...(lock && { lock_state: lock }) }));
		expect(read("doors_closed", doors("DOOR_OPEN_STATE_CLOSED", undefined))).toBe("on");
		expect(read("doors_closed", doors("DOOR_OPEN_STATE_OPENED", undefined))).toBe("off");
		expect(read("doors_locked", doors(undefined, "DOOR_LOCK_STATE_LOCKED"))).toBe("on");
		expect(read("doors_locked", doors(undefined, "DOOR_LOCK_STATE_UNLOCKED"))).toBe("off");
		expect(read("doors_locked", doors(undefined, undefined))).toBe("unknown"); // UNSPECIFIED non transmis
	});
});

describe("nouvelles fonctions IFCS (PTU 5.0.205.26720, 18/12/2026)", () => {
	const ids = ["speed_limiter", "gravity_comp", "stability", "wind_comp", "ifcs_core"] as const;
	const fields = ["ifcs_speed_limiter", "ifcs_gravity_compensation", "ifcs_stability", "ifcs_wind_compensation", "ifcs_core"];

	test("Availability : actif → on, activé seul → on (off pour IFCS principal), absent → indisponible", () => {
		ids.forEach((id, i) => {
			expect(read(id, withState((s) => (flight(s).settings[fields[i]] = { enabled: true, active: true })))).toBe("on");
			expect(read(id, withState((s) => (flight(s).settings[fields[i]] = { enabled: true })))).toBe(id === "ifcs_core" ? "off" : "on");
			expect(read(id, withState((s) => delete flight(s).settings[fields[i]]))).toBe("unavailable");
		});
	});

	test("IFCS principal coupé = alerte rouge ; allumé, rien", () => {
		expect(isDangerState("ifcs_core", "off")).toBe(true);
		expect(isDangerState("ifcs_core", "on")).toBe(false);
		expect(isDangerState("speed_limiter", "off")).toBe(false);
	});
});

describe("réglages des armes (section weapons)", () => {
	const weapons = (settings: Obj | undefined, list: unknown[] = [{ name: "KLWE_LaserRepeater_S1" }]): Obj => ({
		weapons: list,
		...(settings ? { settings } : {}),
	});
	const readW = (id: ShipFunctionId, w: Obj | undefined) => readShipState(id, titan.vehicle, titan.actor, w);

	test("cardan : verrouillé → on, champ absent (false) → off", () => {
		expect(readW("gimbals", weapons({ gimbals_locked: true }))).toBe("on");
		expect(readW("gimbals", weapons({}))).toBe("off");
		expect(readW("gimbals", weapons(undefined))).toBe("off");
	});

	test("tir décalé : lu dans settings.staggered_fire", () => {
		expect(readW("staggered_fire", weapons({ staggered_fire: true }))).toBe("on");
		expect(readW("staggered_fire", weapons({ gimbals_locked: true }))).toBe("off");
	});

	test("section absente → inconnu ; aucune arme → indisponible ; perso debout → inconnu", () => {
		expect(readW("gimbals", undefined)).toBe("unknown");
		expect(readW("gimbals", weapons({ gimbals_locked: true }, []))).toBe("unavailable");
		const standing = { state: { locomotion: "ACTOR_LOCOMOTION_STATE_ON_FOOT" } };
		expect(readShipState("gimbals", titan.vehicle, standing, weapons({ gimbals_locked: true }))).toBe("unknown");
	});
});
