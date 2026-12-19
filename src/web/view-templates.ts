// SPDX-License-Identifier: MPL-2.0
import type { Lang } from "../catalog/labels.js";
import type { ItemDisplay, ItemKind, ItemSize, ViewInput, ViewItem, ViewSection } from "./view.js";

/**
 * Modèles de vues proposés au « + » d'une nouvelle vue. Un modèle n'est qu'un point de départ : la vue créée est une
 * vue « Ma vue » normale, modifiable comme les autres. Textes en français et en anglais selon la langue de la page.
 */
export type TemplateId = "xeneon_pilot" | "instrument_panel" | "character_sheet" | "quick_commands" | "mining";
export type ViewTemplate = {
	id: TemplateId;
	/** Taille d'écran conseillée (px). */
	size: { width: number; height: number };
	build(lang: Lang): ViewInput;
};
export type TemplateSummary = {
	id: TemplateId;
	name: string;
	description: string;
	size: { width: number; height: number };
	view: ViewInput;
};

type Text = Record<Lang, string>;

const item = (id: string, kind: ItemKind, ref: string | undefined, size: ItemSize, style?: ItemDisplay["style"], col?: number): ViewItem => ({
	id,
	kind,
	...(ref !== undefined ? { ref } : {}),
	size,
	...(col !== undefined ? { col } : {}),
	...(style ? { display: { style } } : {}),
});
const section = (id: string, title: string, width: ViewSection["width"], items: ViewItem[], tall = false): ViewSection => ({
	id,
	title,
	width,
	...(tall ? { tall: true as const } : {}),
	items,
});

const XENEON_TEXT = {
	name: { fr: "Xeneon Edge – pilote", en: "Xeneon Edge – pilot" },
	description: {
		fr: "Poste de pilotage pour écran tactile large (Corsair Xeneon Edge) : vol, énergie, quantique, atterrissage et personnage.",
		en: "Pilot station for a wide touch screen (Corsair Xeneon Edge): flight, power, quantum, landing and character.",
	},
	ship: { fr: "Vaisseau", en: "Ship" },
	flight: { fr: "Vol · IFCS", en: "Flight · IFCS" },
	energy: { fr: "Quantique · Énergie", en: "Quantum · Power" },
	aux: { fr: "Atterrissage · Aux", en: "Landing · Aux" },
	character: { fr: "Personnage", en: "Character" },
} satisfies Record<string, Text>;

/** Poste de pilotage 2560×720. */
function xeneonPilot(lang: Lang): ViewInput {
	const t = (k: keyof typeof XENEON_TEXT) => XENEON_TEXT[k][lang];
	return {
		name: t("name"),
		look: "cockpit",
		// Comme la maquette : barre Vaisseau en haut ; Vol et Quantique · Énergie en sections hautes ; Aux et
		// Personnage empilés dans la 3e colonne. Une ligne pleine = 4×, une ligne de tiers = 2×.
		sections: [
			section("ship", t("ship"), "full", [
				item("ship_name", "ship_info", "name", 0.5),
				item("decoys", "instrument", "decoys", 0.5, "line"),
				item("noise", "instrument", "noise", 0.5, "line"),
				item("heading", "instrument", "heading", 1, "tape"),
				item("boost_light", "ship_info", "boost", 0.5),
				item("annunciators", "annunciators", undefined, 1),
			]),
			section("flight", t("flight"), "third", [
				item("flight_ready", "action", "v_flightready", 2),
				// SCM / NAV centré (colonnes 3 à 6 sur 8) ; la suite repart en colonne 1.
				item("master_nav", "ship_function", "master_nav", 1, "switch", 3),
				item("decoupled", "ship_function", "decoupled", 0.5, undefined, 1),
				item("gsafe", "ship_function", "gsafe", 0.5),
				item("proximity", "ship_function", "proximity", 0.5),
				item("esp", "ship_function", "esp", 0.5),
				item("speed", "instrument", "speed", 0.5, "number"),
				item("radar_altitude", "instrument", "radar_altitude", 0.5, "number"),
				item("vertical_speed", "instrument", "vertical_speed", 0.5, "number"),
				item("g_force", "instrument", "g_force", 0.5, "number"),
			], true),
			section("energy", t("energy"), "third", [
				item("power_main", "ship_function", "power_main", 0.5),
				item("power_weapons", "ship_function", "power_weapons", 0.5),
				item("power_engines", "ship_function", "power_engines", 0.5),
				item("power_shields", "ship_function", "power_shields", 0.5),
				item("shields", "instrument", "shields", 2, "bar"),
				item("hull", "instrument", "hull", 2, "bar"),
				item("hydrogen", "instrument", "hydrogen", 2, "bar"),
				item("quantum", "instrument", "quantum", 2, "bar"),
				item("boost", "instrument", "boost", 2, "bar"),
				item("quantum_drive", "action", "v_toggle_qdrive_engagement", 2),
			], true),
			section("aux", t("aux"), "third", [
				item("gear", "ship_function", "gear", 0.5),
				item("vtol", "ship_function", "vtol", 0.5),
				item("atc", "action", "v_atc_request", 0.5),
				item("docking", "action", "v_toggle_docking_request", 0.5),
				item("lights", "ship_function", "lights", 0.5),
				item("night_vision", "ship_function", "night_vision", 0.5),
				item("ping", "action", "v_invoke_ping", 1),
				item("self_destruct", "action", "v_self_destruct", 1, "slide"),
				// Un vide (colonnes 5 et 6) entre l'autodestruction et l'éjection.
				item("eject", "action", "v_eject", 0.5, "hold", 7),
			]),
			section("character", t("character"), "third", [
				item("health", "vital", "health", 1, "bar"),
				item("oxygen", "vital", "oxygen", 1, "bar"),
				item("hunger", "vital", "hunger", 1, "bar"),
				item("thirst", "vital", "thirst", 1, "bar"),
				item("body_temperature", "vital", "body_temperature", 0.5, "number"),
				item("external_temperature", "vital", "external_temperature", 0.5, "number"),
				item("heart_rate", "vital", "heart_rate", 0.5, "number"),
				item("breathable", "vital", "breathable", 0.5),
			]),
		],
	};
}

const INSTRUMENT_TEXT = {
	name: { fr: "Instrument de bord", en: "Instrument panel" },
	description: {
		fr: "Vue intégrée « Instrument de bord » pour tablette : vaisseau, saut quantique, fonctions, personnage, mission et performances.",
		en: "Built-in « Instrument panel » view for a tablet: ship, quantum travel, functions, character, mission and performance.",
	},
	quantum: { fr: "Navigation", en: "Navigation" },
	starmap: { fr: "Ouvrir carte stellaire", en: "Open the star map" },
	ship: { fr: "Vaisseau", en: "Ship" },
	functions: { fr: "Fonctions", en: "Functions" },
	commands: { fr: "Commandes", en: "Commands" },
	atc: { fr: "ATC", en: "ATC" },
	atcCargo: { fr: "ATC cargo", en: "ATC cargo" },
	character: { fr: "Personnage", en: "Character" },
	mission: { fr: "Mission suivie", en: "Tracked mission" },
	perf: { fr: "Performances", en: "Performance" },
} satisfies Record<string, Text>;

/**
 * Vue de l'onglet fixe « Instrument de bord » (tablette 1280×800), habillage `instrument`. Une demi-section = 8
 * emplacements (taille 2), une pleine = 16 (taille 4).
 */
function instrumentPanel(lang: Lang): ViewInput {
	const t = (k: keyof typeof INSTRUMENT_TEXT) => INSTRUMENT_TEXT[k][lang];
	return {
		name: t("name"),
		look: "instrument",
		sections: [
			// Fixed tab: the shield ring on the left, speed / altitude and four gauges on the right (style.css).
			section("ship", t("ship"), "half", [
				item("shields", "instrument", "shields", 1, "shield_ring"),
				item("speed", "instrument", "speed", 0.5, "number"),
				item("radar_altitude", "instrument", "radar_altitude", 0.5, "number"),
				item("hull", "instrument", "hull", 1, "segments"),
				item("hydrogen", "instrument", "hydrogen", 1, "segments"),
				item("quantum", "instrument", "quantum", 1, "segments"),
				item("boost", "instrument", "boost", 1, "segments"),
				item("master_nav", "ship_function", "master_nav", 0.5, "switch"),
			]),
			// The API cannot choose a destination: the star map opens in the game, where it is chosen.
			section("quantum", t("quantum"), "half", [item("quantum_card", "quantum_card", undefined, 2), { ...item("starmap", "action", "v_starmap", 1), label: t("starmap") }]),
			section("functions", t("functions"), "full", [
				item("gear", "ship_function", "gear", 0.5),
				item("lights", "ship_function", "lights", 0.5),
				item("vtol", "ship_function", "vtol", 0.5),
				item("decoupled", "ship_function", "decoupled", 0.5),
				item("power_engines", "ship_function", "power_engines", 0.5),
				item("power_main", "ship_function", "power_main", 0.5),
				item("doors_closed", "ship_function", "doors_closed", 0.5),
				item("doors_locked", "ship_function", "doors_locked", 0.5),
				item("night_vision", "ship_function", "night_vision", 0.5),
			]),
			// One-shot game commands (no state), Eject included; ship functions with a state stay above.
			section("commands", t("commands"), "full", [
				{ ...item("atc", "action", "v_atc_request", 0.5), label: t("atc") },
				{ ...item("atc_cargo", "action", "v_atc_loading_area_request", 0.5), label: t("atcCargo") },
				item("flight_ready", "action", "v_flightready", 0.5),
				item("eject", "action", "v_eject", 1, "hold"),
			]),
			section("character", t("character"), "half", [
				item("health", "vital", "health", 1, "segments"),
				item("oxygen", "vital", "oxygen", 1, "segments"),
				item("hunger", "vital", "hunger", 1, "segments"),
				item("thirst", "vital", "thirst", 1, "segments"),
				// Fixed tab: in the section title, on the right (style.css). The place is in the quantum card.
				item("crime_stat", "character_info", "crime_stat", 0.5),
			]),
			section("mission", t("mission"), "half", [item("mission_card", "mission_card", undefined, 2)]),
			section("perf", t("perf"), "full", [
				item("fps", "game_info", "fps", 0.5, "line"),
				item("ping", "game_info", "ping", 0.5, "line"),
				item("gpu", "game_info", "gpu", 1, "line"),
				item("vram", "game_info", "vram", 1, "line"),
				item("shard", "game_info", "shard", 1, "line"),
			]),
		],
	};
}

const SHEET_TEXT = {
	name: { fr: "Fiche RPG", en: "RPG sheet" },
	description: {
		fr: "Fiche de personnage façon jeu de rôle pour tablette : ressources, caractéristiques, effets, recherché, quête et environnement. Le vaisseau n'y est pas (la vue automatique passe au cockpit) ; l'encart « Mon vaisseau » s'ajoute au besoin.",
		en: "Role-playing character sheet for a tablet: resources, stats, effects, wanted level, quest and environment. No ship (the automatic view switches to the cockpit); the « My ship » card can be added if needed.",
	},
	hero: { fr: "Personnage", en: "Character" },
	resources: { fr: "Ressources", en: "Resources" },
	stats: { fr: "Caractéristiques", en: "Stats" },
	effects: { fr: "Effets", en: "Effects" },
	quest: { fr: "Quête en cours", en: "Current quest" },
	environment: { fr: "Environnement", en: "Environment" },
} satisfies Record<string, Text>;

/** Character sheet (tablet 1280×800), `rpg` look: used on foot, so no ship section. */
function characterSheet(lang: Lang): ViewInput {
	const t = (k: keyof typeof SHEET_TEXT) => SHEET_TEXT[k][lang];
	return {
		name: t("name"),
		look: "rpg",
		sections: [
			section("hero", t("hero"), "full", [item("who", "who_card", undefined, 3), item("balance", "vital", "balance", 1, "number")]),
			section("resources", t("resources"), "full", [
				item("health", "vital", "health", 2, "bar"),
				item("oxygen", "vital", "oxygen", 2, "bar"),
				item("hunger", "vital", "hunger", 2, "bar"),
				item("thirst", "vital", "thirst", 2, "bar"),
			]),
			section("stats", t("stats"), "half", [
				item("body_temperature", "vital", "body_temperature", 2, "line"),
				item("heart_rate", "vital", "heart_rate", 2, "line"),
				item("intoxication", "vital", "intoxication", 2, "line"),
				item("radiation", "vital", "radiation", 2, "line"),
			]),
			section("effects", t("effects"), "half", [item("effects", "effects_card", undefined, 2)]),
			section("quest", t("quest"), "half", [item("mission", "mission_card", undefined, 2)]),
			section("environment", t("environment"), "half", [
				item("external_temperature", "vital", "external_temperature", 2, "line"),
				item("gravity", "vital", "gravity", 2, "line"),
				item("pressure", "vital", "pressure", 2, "line"),
				item("breathable", "vital", "breathable", 2, "line"),
			]),
		],
	};
}

const QUICK_TEXT = {
	name: { fr: "Commandes rapides", en: "Quick commands" },
	description: {
		fr: "Les boutons de l'ancien onglet Grille et d'autres commandes courantes : prêt au vol, train, phares, VTOL, mode, énergie, quantique, contrôle aérien, appontage, vision nocturne ; constantes, torche, visière, mobiGlas, salut et SOS en morse.",
		en: "The buttons of the former Grid tab and other common commands: flight ready, gear, lights, VTOL, mode, power, quantum, ATC, docking, night vision; vitals, flashlight, visor, mobiGlas, wave and SOS in Morse.",
	},
	ship: { fr: "Vaisseau", en: "Ship" },
	character: { fr: "Personnage", en: "Character" },
} satisfies Record<string, Text>;

/** The former Grid tab as a view (any screen): Stream Deck keys, 8 per row, with more common commands. */
function quickCommands(lang: Lang): ViewInput {
	const t = (k: keyof typeof QUICK_TEXT) => QUICK_TEXT[k][lang];
	return {
		name: t("name"),
		sections: [
			section("ship", t("ship"), "full", [
				item("flight_ready", "action", "v_flightready", 0.5, "key"),
				item("gear", "ship_function", "gear", 0.5, "key"),
				item("lights", "ship_function", "lights", 0.5, "key"),
				item("vtol", "ship_function", "vtol", 0.5, "key"),
				item("decoupled", "ship_function", "decoupled", 0.5, "key"),
				item("master_nav", "ship_function", "master_nav", 0.5, "key"),
				item("power_engines", "ship_function", "power_engines", 0.5, "key"),
				item("power_main", "ship_function", "power_main", 0.5, "key"),
				item("quantum_drive", "action", "v_toggle_qdrive_engagement", 0.5, "key"),
				item("atc", "action", "v_atc_request", 0.5, "key"),
				item("docking", "action", "v_toggle_docking_request", 0.5, "key"),
				item("night_vision", "ship_function", "night_vision", 0.5, "key"),
			]),
			section("character", t("character"), "full", [
				item("oxygen", "vital", "oxygen", 0.5, "key"),
				item("health", "vital", "health", 0.5, "key"),
				item("hunger", "vital", "hunger", 0.5, "key"),
				item("thirst", "vital", "thirst", 0.5, "key"),
				item("body_temperature", "vital", "body_temperature", 0.5, "key"),
				item("flashlight", "action", "toggle_flashlight", 0.5, "key"),
				item("visor_wipe", "action", "visor_wipe", 0.5, "key"),
				item("mobiglas", "action", "mobiglas", 0.5, "key"),
				item("wave", "action", "emote_wave", 0.5, "key"),
				{ id: "sos", kind: "morse", size: 0.5, settings: { text: "SOS", light: "flashlight", unitMs: 400, repeat: 1 }, display: { style: "key" } },
			]),
		],
	};
}

const MINING_TEXT = {
	name: { fr: "Minage", en: "Mining" },
	description: {
		fr: "Vaisseau de minage (Prospector, MOLE…) : type de laser, consommables, module, scan, larguer la cargaison volatile ; limiteur de vitesse, train, phares, mode.",
		en: "Mining ship (Prospector, MOLE…): laser type, consumables, module, scan, jettison volatile cargo; speed limiter, gear, lights, mode.",
	},
	mining: { fr: "Minage", en: "Mining" },
	flight: { fr: "Vol", en: "Flight" },
} satisfies Record<string, Text>;

/** Mining ship keys (any screen), 8 per row. The game sends no laser or rock data: buttons only. */
function mining(lang: Lang): ViewInput {
	const t = (k: keyof typeof MINING_TEXT) => MINING_TEXT[k][lang];
	return {
		name: t("name"),
		sections: [
			section("mining", t("mining"), "full", [
				item("laser_type", "action", "v_toggle_mining_laser_type", 0.5, "key"),
				item("consumable1", "action", "v_mining_use_consumable1", 0.5, "key"),
				item("consumable2", "action", "v_mining_use_consumable2", 0.5, "key"),
				item("consumable3", "action", "v_mining_use_consumable3", 0.5, "key"),
				item("permanent_module", "action", "v_mining_use_permanent_modifier", 0.5, "key"),
				item("scan", "action", "v_scanning_trigger_scan", 0.5, "key"),
				item("jettison", "action", "v_jettison_volatile_cargo", 0.5, "key"),
			]),
			section("flight", t("flight"), "full", [
				item("speed_limiter", "ship_function", "speed_limiter", 0.5, "key"),
				item("speed_limiter_up", "action", "v_ifcs_speed_limiter_up", 0.5, "key"),
				item("speed_limiter_down", "action", "v_ifcs_speed_limiter_down", 0.5, "key"),
				item("gear", "ship_function", "gear", 0.5, "key"),
				item("lights", "ship_function", "lights", 0.5, "key"),
				item("master_nav", "ship_function", "master_nav", 0.5, "key"),
				item("night_vision", "ship_function", "night_vision", 0.5, "key"),
			]),
		],
	};
}

export const VIEW_TEMPLATES: readonly ViewTemplate[] = [
	{ id: "xeneon_pilot", size: { width: 2560, height: 720 }, build: xeneonPilot },
	{ id: "instrument_panel", size: { width: 1280, height: 800 }, build: instrumentPanel },
	{ id: "character_sheet", size: { width: 1280, height: 800 }, build: characterSheet },
	{ id: "quick_commands", size: { width: 1280, height: 800 }, build: quickCommands },
	{ id: "mining", size: { width: 1280, height: 800 }, build: mining },
];

const DESCRIPTIONS: Record<TemplateId, { name: Text; description: Text }> = {
	xeneon_pilot: { name: XENEON_TEXT.name, description: XENEON_TEXT.description },
	instrument_panel: { name: INSTRUMENT_TEXT.name, description: INSTRUMENT_TEXT.description },
	character_sheet: { name: SHEET_TEXT.name, description: SHEET_TEXT.description },
	quick_commands: { name: QUICK_TEXT.name, description: QUICK_TEXT.description },
	mining: { name: MINING_TEXT.name, description: MINING_TEXT.description },
};

export function templateById(id: unknown): ViewTemplate | undefined {
	return VIEW_TEMPLATES.find((t) => t.id === id);
}

/** Ce que l'API renvoie pour un modèle : nom, description, taille conseillée et contenu de la vue créée. */
export function templateSummary(t: ViewTemplate, lang: Lang): TemplateSummary {
	const d = DESCRIPTIONS[t.id];
	return { id: t.id, name: d.name[lang], description: d.description[lang], size: t.size, view: t.build(lang) };
}
