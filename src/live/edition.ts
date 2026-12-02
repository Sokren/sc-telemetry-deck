import type { StatefulEntry } from "../catalog/dropdown.js";
import { SHIP_DISPLAY_VALUES, type ShipDisplayValueId } from "../display/ship-values.js";
import type { ShipFunctionId } from "../ship/functions.js";

/**
 * LIVE 4.10.3 edition (branch `live-4.10`): the game only has `TelemetryStream`, no action API
 * (schema extracted from the LIVE StarCitizen.exe, 02/12/2026). The plugin only offers what LIVE sends.
 */

/** Ship functions whose state LIVE sends (recordings of 02/12/2026, or field present in the LIVE schema). */
export const LIVE_SHIP_FUNCTIONS: readonly { fn: ShipFunctionId; category: string }[] = [
	{ fn: "gear", category: "spaceship_movement" },
	{ fn: "vtol", category: "spaceship_movement" },
	{ fn: "decoupled", category: "spaceship_movement" },
	{ fn: "gsafe", category: "spaceship_movement" },
	{ fn: "cruise", category: "spaceship_movement" },
	{ fn: "proximity", category: "spaceship_movement" },
	{ fn: "esp", category: "spaceship_movement" },
	{ fn: "night_vision", category: "seat_general" },
	{ fn: "lights", category: "lights_controller" },
	{ fn: "power_main", category: "spaceship_power" },
	{ fn: "power_engines", category: "spaceship_power" },
	{ fn: "power_weapons", category: "spaceship_power" },
	{ fn: "power_shields", category: "spaceship_power" },
];

/** The same functions as read-only dropdown lines (no command). */
export const LIVE_SHIP_ENTRIES: readonly StatefulEntry[] = LIVE_SHIP_FUNCTIONS.map(({ fn, category }) => ({ id: `group:${fn}`, fn, category }));

/** Ship Display values LIVE does not send: shields, hull, weapon group (preset) and quantum travel. */
export const NOT_ON_LIVE: readonly ShipDisplayValueId[] = ["weapon_group", "shields", "hull", "quantum", "quantum_distance", "quantum_calibration"];

/** Ship Display values LIVE sends, in the usual order. */
export const LIVE_SHIP_VALUES: readonly ShipDisplayValueId[] = SHIP_DISPLAY_VALUES.filter((v) => !NOT_ON_LIVE.includes(v));
