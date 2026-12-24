// SPDX-License-Identifier: MPL-2.0
import type { ShipFunctionId } from "./functions.js";

/**
 * État lu d'une fonction : `unavailable` = le vaisseau n'a pas la fonction ;
 * `unknown` = pas de données fiables (jeu fermé, pas dans un vaisseau, valeur inattendue).
 */
export type ShipState = "on" | "off" | "moving-on" | "moving-off" | "unavailable" | "unknown";

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | undefined => (x && typeof x === "object" && !Array.isArray(x) ? (x as Obj) : undefined);
const bool = (x: unknown): ShipState => (x === true ? "on" : "off");

const DEPLOYMENT: Record<string, ShipState> = {
	VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED: "on",
	VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTED: "off",
	VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYING: "moving-on",
	VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTING: "moving-off",
};

/** Champ `optional` d'enum de déploiement : absent → le vaisseau n'a pas la fonction. */
function deployment(x: unknown): ShipState {
	if (x === undefined) return "unavailable";
	return (typeof x === "string" && DEPLOYMENT[x]) || "unknown";
}

/** `Availability{enabled, active}` : sous-message absent ou `enabled` faux → indisponible. */
function availability(x: unknown): ShipState {
	const a = obj(x);
	if (!a || a.enabled !== true) return "unavailable";
	return bool(a.active);
}

/**
 * Decoupled = not coupled. In game, a decoupled ship did not read as `enabled` (seen 2026-12-24), so this alone does not
 * mean that the ship lacks the function: only settings where nothing can be toggled do.
 */
function decoupled(settings: Obj): ShipState {
	if (obj(settings.ifcs_coupled)?.active === true) return "off";
	return Object.values(settings).some((s) => obj(s)?.enabled === true) ? "on" : "unavailable";
}

/** Valeur d'enum attendue → on / off, absente ou autre → unknown. */
function enumPair(x: unknown, on: string, off: string): ShipState {
	if (x === on) return "on";
	if (x === off) return "off";
	return "unknown";
}

const NAV = "VEHICLE_MASTER_MODE_NAVIGATION";
const SCM = "VEHICLE_MASTER_MODE_SCM";
const STEALTH = "VEHICLE_MASTER_MODE_STEALTH";

/** Third master mode, neither NAV nor SCM: `readShipState` says `unknown`, the web app and its API name it. */
export function isStealthMode(vehicle: Obj | undefined, actor: Obj | undefined): boolean {
	if (actor && obj(actor.state)?.locomotion !== "ACTOR_LOCOMOTION_STATE_SEATED") return false;
	return obj(obj(vehicle?.state)?.master_mode)?.mode === STEALTH;
}

/**
 * Lit l'état d'une fonction. `vehicle` : section `vehicle` du flux (état sous `.state`), `undefined`
 * si absente ou périmée. `actor` : section `actor` ; si elle est fraîche et que le perso n'est pas
 * assis, l'état est inconnu (vaisseau quitté). `weapons` : section `weapons` (cardan, tir décalé), `undefined` si
 * absente ou périmée.
 */
export function readShipState(id: ShipFunctionId, vehicle: Obj | undefined, actor: Obj | undefined, weapons?: Obj): ShipState {
	if (actor && obj(actor.state)?.locomotion !== "ACTOR_LOCOMOTION_STATE_SEATED") return "unknown";
	const state = obj(vehicle?.state);
	if (!state) return "unknown";

	const flight = obj(state.flight);
	const flightState = obj(flight?.state) ?? {};
	const settings = obj(flight?.settings) ?? {};
	const masterMode = obj(state.master_mode);
	const power = obj(state.power);
	const doors = obj(state.doors);

	switch (id) {
		case "gear":
			return deployment(flightState.gear);
		case "vtol":
			return deployment(flightState.vtol);
		case "transform":
			return deployment(flightState.transformation);
		case "lights":
			return bool(state.lights_enabled);
		case "decoupled":
			return decoupled(settings);
		case "gsafe":
			return availability(settings.ifcs_g_safe);
		case "cruise":
			// Activée : {enabled, active} ; coupée : rien du tout (pas « indisponible »).
			if (!obj(flight?.settings)) return "unavailable";
			return obj(settings.ifcs_cruise_mode)?.active === true ? "on" : "off";
		case "proximity":
			return availability(settings.ifcs_proximity_assist);
		case "esp":
			return availability(settings.ifcs_esp);
		case "speed_limiter":
			return availability(settings.ifcs_speed_limiter);
		case "gravity_comp":
			return availability(settings.ifcs_gravity_compensation);
		case "stability":
			return availability(settings.ifcs_stability);
		case "wind_comp":
			return availability(settings.ifcs_wind_compensation);
		case "ifcs_core":
			return availability(settings.ifcs_core);
		case "night_vision":
			return flight ? bool(settings.flight_light_amplification) : "unavailable";
		case "master_nav":
			return masterMode ? enumPair(masterMode.mode, NAV, SCM) : "unavailable";
		case "advanced_hud": {
			if (!flight) return "unavailable";
			const mode = masterMode?.mode;
			if (mode === NAV) return bool(settings.advanced_hud_enabled_nav);
			if (mode === SCM) return bool(settings.advanced_hud_enabled_scm);
			return "unknown";
		}
		case "power_engines":
			return power ? bool(power.engines) : "unavailable";
		case "power_weapons":
			return power ? bool(power.weapons) : "unavailable";
		case "power_shields":
			return power ? bool(power.shield_generators) : "unavailable";
		case "power_main":
			return power ? bool(power.powerplants) : "unavailable";
		case "gimbals":
		case "staggered_fire": {
			// proto3 : `false` n'est pas envoyé. Section absente → inconnu ; aucune arme → indisponible.
			if (!weapons) return "unknown";
			if (!Array.isArray(weapons.weapons) || weapons.weapons.length === 0) return "unavailable";
			const ws = obj(weapons.settings) ?? {};
			return bool(id === "gimbals" ? ws.gimbals_locked : ws.staggered_fire);
		}
		case "doors_closed":
			return doors ? enumPair(doors.open_state, "DOOR_OPEN_STATE_CLOSED", "DOOR_OPEN_STATE_OPENED") : "unavailable";
		case "doors_locked":
			return doors ? enumPair(doors.lock_state, "DOOR_LOCK_STATE_LOCKED", "DOOR_LOCK_STATE_UNLOCKED") : "unavailable";
	}
}
