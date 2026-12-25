// SPDX-License-Identifier: MPL-2.0
/** Fonctions vaisseau avec état, dans l'ordre de la liste du panneau. */
export const SHIP_FUNCTION_IDS = [
	"gear",
	"lights",
	"vtol",
	"transform",
	"decoupled",
	"gsafe",
	"cruise",
	"proximity",
	"esp",
	"speed_limiter",
	"gravity_comp",
	"stability",
	"wind_comp",
	"ifcs_core",
	"advanced_hud",
	"night_vision",
	"master_nav",
	"power_engines",
	"power_weapons",
	"power_shields",
	"power_main",
	"gimbals",
	"staggered_fire",
	"doors_closed",
	"doors_locked",
] as const;

export type ShipFunctionId = (typeof SHIP_FUNCTION_IDS)[number];

/**
 * Commandes du jeu d'une fonction. `onlyOn` : la touche agit toujours comme « On » (plus utilisé depuis que
 * portes, verrous et puissance générale marchent dans les deux sens, 22/11/2026). `toggleOnly`: `on` and `off` exist
 * but have no effect in the game, so a press sends `toggle` (state known) or nothing. `ignored`: the game answers OK to
 * every command and changes nothing, so the function is read only until CIG fixes it (then remove the flag).
 */
export type ShipFunction = { id: ShipFunctionId; on?: string; off?: string; toggle?: string; onlyOn: boolean; toggleOnly?: true; ignored?: true };

const fn = (id: ShipFunctionId, on: string | undefined, off: string | undefined, toggle: string | undefined): ShipFunction => ({
	id,
	on,
	off,
	toggle,
	onlyOn: false,
});

export const SHIP_FUNCTIONS: readonly ShipFunction[] = [
	fn("gear", "v_deploy_landing_system", "v_retract_landing_system", "v_toggle_landing_system"),
	fn("lights", "v_lights_on", "v_lights_off", "v_lights"),
	fn("vtol", "v_vtol_on", "v_vtol_off", "v_vtol_toggle"),
	fn("transform", "v_transform_deploy", "v_transform_retract", "v_transform_cycle"),
	// The game answers OK to its `_on` and `_off` but does nothing (5.0 LIVE, tried in game on 2026-12-24): toggle only.
	{ ...fn("decoupled", "v_ifcs_vector_decoupling_on", "v_ifcs_vector_decoupling_off", "v_ifcs_vector_decoupling_toggle"), toggleOnly: true },
	fn("gsafe", "v_ifcs_gsafe_on", "v_ifcs_gsafe_off", "v_ifcs_toggle_gforce_safety"),
	// Lecture seule : le jeu (5.0 PTU) n'a aucune action pour la croisière (Alt+C en jeu).
	fn("cruise", undefined, undefined, undefined),
	fn("proximity", "v_ifcs_proximity_assist_on", "v_ifcs_proximity_assist_off", "v_ifcs_proximity_assist_toggle"),
	// ESP and stability: tried in game on two ships (5.0 LIVE, 2026-12-24). Changed in game, ESP does show in the stream.
	{ ...fn("esp", undefined, undefined, "v_ifcs_toggle_esp"), ignored: true },
	fn("speed_limiter", "v_ifcs_speed_limiter_on", "v_ifcs_speed_limiter_off", "v_ifcs_speed_limiter_toggle"),
	fn("gravity_comp", "v_ifcs_gravity_compensation_on", "v_ifcs_gravity_compensation_off", "v_ifcs_gravity_compensation_toggle"),
	{ ...fn("stability", "v_ifcs_stability_on", "v_ifcs_stability_off", "v_ifcs_stability_toggle"), ignored: true },
	fn("wind_comp", "v_ifcs_wind_compensation_on", "v_ifcs_wind_compensation_off", "v_ifcs_wind_compensation_toggle"),
	fn("ifcs_core", "v_ifcs_core_on", "v_ifcs_core_off", "v_ifcs_core_toggle"),
	fn("advanced_hud", "v_flight_advanced_hud_on", "v_flight_advanced_hud_off", "v_flight_advanced_hud_toggle"),
	fn("night_vision", "v_light_amplification_on", "v_light_amplification_off", "v_light_amplification_toggle"),
	fn("master_nav", "v_master_mode_set_nav", "v_master_mode_set_scm", "v_master_mode_cycle"),
	fn("power_engines", "v_power_set_thrusters_on", "v_power_set_thrusters_off", "v_power_toggle_thrusters"),
	fn("power_weapons", "v_power_set_weapons_on", "v_power_set_weapons_off", "v_power_toggle_weapons"),
	fn("power_shields", "v_power_set_shields_on", "v_power_set_shields_off", "v_power_toggle_shields"),
	fn("power_main", "v_power_set_on", "v_power_set_off", "v_power_toggle"),
	fn("gimbals", "v_weapon_gimbals_state_set_locked", "v_weapon_gimbals_state_set_unlocked", "v_weapon_gimbals_state_toggle"),
	fn("staggered_fire", "v_weapon_staggered_fire_on", "v_weapon_staggered_fire_off", "v_weapon_staggered_fire_toggle"),
	fn("doors_closed", "v_close_all_doors", "v_open_all_doors", "v_toggle_all_doors"),
	fn("doors_locked", "v_lock_all_doors", "v_unlock_all_doors", "v_toggle_all_doorlocks"),
];

/**
 * État dangereux d'une fonction (alerte rouge, désactivable) : portes ouvertes, verrous ouverts, IFCS principal coupé.
 * Rien quand c'est fermé, verrouillé ou allumé.
 */
export function isDangerState(id: ShipFunctionId, state: string): boolean {
	return (id === "doors_closed" || id === "doors_locked" || id === "ifcs_core") && (state === "off" || state === "moving-off");
}

/** Function without a game command, or whose commands the game ignores: the state is read, a press sends nothing. */
export const isReadOnly = (f: ShipFunction): boolean => f.ignored === true || (!f.on && !f.off && !f.toggle);

/** Fonction par identifiant ; identifiant inconnu → train d'atterrissage. */
export function shipFunction(id: unknown): ShipFunction {
	return SHIP_FUNCTIONS.find((f) => f.id === id) ?? SHIP_FUNCTIONS[0];
}
