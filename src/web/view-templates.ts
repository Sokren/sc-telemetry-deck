// SPDX-License-Identifier: MPL-2.0
import type { Lang } from "../catalog/labels.js";
import type { ShipFunctionId } from "../ship/functions.js";
import type { ItemDisplay, ItemKind, ItemSize, ViewInput, ViewItem, ViewSection, ViewTab } from "./view.js";

/**
 * Modèles de vues proposés au « + » d'une nouvelle vue. Un modèle n'est qu'un point de départ : la vue créée est une
 * vue « Ma vue » normale, modifiable comme les autres. Textes en français et en anglais selon la langue de la page.
 */
export type TemplateId = "xeneon_pilot" | "instrument_panel" | "character_tab" | "quick_tab" | "rpg_tab" | "ship_tab";
export type ViewTemplate = {
	id: TemplateId;
	/** Default tab this template draws again as sections and items (starting point of a changed tab). */
	tab?: ViewTab;
	/** Taille d'écran conseillée (px). */
	size: { width: number; height: number };
	build(lang: Lang): ViewInput;
};
export type TemplateSummary = {
	id: TemplateId;
	name: string;
	description: string;
	tab?: ViewTab;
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
	// Short names: they fit a ½ key in every look.
	atc: { fr: "Appel ATC", en: "Call ATC" },
	docking: { fr: "Appontage", en: "Docking" },
	body: { fr: "Temp. corps", en: "Body temp." },
	outside: { fr: "Temp. ext.", en: "Outside temp." },
	air: { fr: "Air respirable", en: "Breathable air" },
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
				// Two rows (style.css): the shields, boost, heading and lights take both; noise goes under decoys (column 3).
				item("shield_ring", "instrument", "shields", 0.5, "shield_ring"),
				item("decoys", "instrument", "decoys", 0.5, "line"),
				item("boost_light", "ship_info", "boost", 0.5),
				// In the middle of the screen: 6 columns out of 16 on each side.
				item("heading", "instrument", "heading", 1, "tape"),
				item("annunciators", "annunciators", undefined, 1.5),
				item("noise", "instrument", "noise", 0.5, "line", 3),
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
				{ ...item("atc", "action", "v_atc_request", 0.5), label: t("atc") },
				{ ...item("docking", "action", "v_toggle_docking_request", 0.5), label: t("docking") },
				item("lights", "ship_function", "lights", 0.5),
				item("night_vision", "ship_function", "night_vision", 0.5),
				item("ping", "action", "v_invoke_ping", 1),
				item("self_destruct", "action", "v_self_destruct", 1, "slide"),
				// Un vide (colonnes 5 et 6) entre l'autodestruction et l'éjection.
				item("eject", "action", "v_eject", 0.5, undefined, 7),
			]),
			section("character", t("character"), "third", [
				item("health", "vital", "health", 1, "bar"),
				item("oxygen", "vital", "oxygen", 1, "bar"),
				item("hunger", "vital", "hunger", 1, "bar"),
				item("thirst", "vital", "thirst", 1, "bar"),
				{ ...item("body_temperature", "vital", "body_temperature", 0.5, "number"), label: t("body") },
				{ ...item("external_temperature", "vital", "external_temperature", 0.5, "number"), label: t("outside") },
				item("heart_rate", "vital", "heart_rate", 0.5, "number"),
				{ ...item("breathable", "vital", "breathable", 0.5), label: t("air") },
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

/** Texts of the default tabs, as the page writes them (static/i18n.js). */
const TAB_TEXT = {
	characterName: { fr: "Personnage", en: "Character" },
	characterDescription: {
		fr: "L'onglet Personnage : santé et oxygène en cadrans, pouls, température, faim, soif, environnement, mission, actions et émotes favorites.",
		en: "The Character tab: health and oxygen dials, pulse, temperature, food, water, environment, mission, actions and favorite emotes.",
	},
	quickName: { fr: "Quick Commands", en: "Quick Commands" },
	quickDescription: {
		fr: "L'onglet Quick Commands : touches de pilotage, de navigation, du personnage et d'alimentation.",
		en: "The Quick Commands tab: piloting, navigation, personal and power keys.",
	},
	rpgName: { fr: "Fiche RPG", en: "RPG sheet" },
	rpgDescription: {
		fr: "L'onglet Fiche RPG : identité, effets actifs, mission, ressources, physiologie et environnement.",
		en: "The RPG sheet tab: identity, active effects, mission, resources, physiology and environment.",
	},
	shipName: { fr: "Vaisseau", en: "Ship" },
	shipDescription: {
		fr: "L'onglet Vaisseau : boucliers, jauges en cadrans, voyants, vol, armement, saut quantique et toutes les fonctions du vaisseau en touches.",
		en: "The Ship tab: shields, dials, warning lights, flight, weapons, quantum jump and every ship function as keys.",
	},
	status: { fr: "Statut", en: "Status" },
	vitals: { fr: "Signes vitaux", en: "Vital signs" },
	environment: { fr: "Environnement", en: "Environment" },
	mission: { fr: "Mission suivie", en: "Tracked mission" },
	actions: { fr: "Actions", en: "Actions" },
	favorites: { fr: "Émotes favorites", en: "Favorite emotes" },
	piloting: { fr: "Pilotage", en: "Piloting" },
	navigation: { fr: "Navigation", en: "Navigation" },
	personal: { fr: "Personnel", en: "Personal" },
	power: { fr: "Alimentation", en: "Power" },
	identity: { fr: "Identité", en: "Identity" },
	effects: { fr: "Effets actifs", en: "Active effects" },
	resources: { fr: "Ressources", en: "Resources" },
	physiology: { fr: "Physiologie et environnement", en: "Physiology and environment" },
	ship: { fr: "Vaisseau", en: "Ship" },
	state: { fr: "État", en: "Status" },
	flight: { fr: "Vol", en: "Flight" },
	weapons: { fr: "Armement", en: "Weapons" },
	controls: { fr: "Commandes", en: "Controls" },
	aids: { fr: "Aides au pilotage", en: "Flight aids" },
	powerWeapons: { fr: "Énergie, armes et navigation", en: "Power, weapons and navigation" },
	cargoArea: { fr: "Zone de fret", en: "Cargo area" },
} satisfies Record<string, Text>;
const tabText = (lang: Lang) => (k: keyof typeof TAB_TEXT) => TAB_TEXT[k][lang];

/** The « SOS » key of the tabs: ship lights when seated, flashlight otherwise. */
const sos = (size: ItemSize, style?: ItemDisplay["style"]): ViewItem => ({
	id: "sos",
	kind: "morse",
	size,
	settings: { text: "SOS", light: "auto", unitMs: 400, repeat: 1 },
	...(style ? { display: { style } } : {}),
});
/** Personal actions of the tabs, in button order. */
const PERSONAL: [string, string][] = [
	["starmap", "v_starmap"],
	["mobiglas", "mobiglas"],
	["flashlight", "toggle_flashlight"],
	["helmet", "toggleEquipHelmet"],
	["visor", "visor_wipe"],
	["inventory", "pc_pit_inventory"],
];
const personal = (size: ItemSize, style?: ItemDisplay["style"]): ViewItem[] => [
	...PERSONAL.map(([id, ref]) => item(id, "action", ref, size, style)),
	sos(size, style),
	item("emotes", "emotes", undefined, size, style),
];

function characterTab(lang: Lang): ViewInput {
	const t = tabText(lang);
	return {
		name: t("characterName"),
		look: "deck",
		sections: [
			section("status", t("status"), "full", [item("who", "who_card", undefined, 4)]),
			section("vitals", t("vitals"), "two_thirds", [
				// The dials take two rows: pulse and body temperature stand between them, one above the other.
				item("health", "vital", "health", 1.5),
				item("heart_rate", "vital", "heart_rate", 1),
				item("oxygen", "vital", "oxygen", 1.5),
				item("body_temperature", "vital", "body_temperature", 1, undefined, 7),
				item("hunger", "vital", "hunger", 2, undefined, 1),
				item("thirst", "vital", "thirst", 2),
			]),
			section("env", t("environment"), "third", [
				item("breathable", "vital", "breathable", 2),
				item("external_temperature", "vital", "external_temperature", 2),
				item("pressure", "vital", "pressure", 2),
				item("gravity", "vital", "gravity", 2),
				item("radiation", "vital", "radiation", 2),
				item("intoxication", "vital", "intoxication", 2),
			]),
			section("mission", t("mission"), "full", [item("mission_card", "mission_card", undefined, 4)]),
			section("actions", t("actions"), "full", personal(0.5, "hud_button")),
			section("favorites", t("favorites"), "full", [item("emote_favorites", "emote_favorites", undefined, 4)]),
		],
	};
}

function quickTab(lang: Lang): ViewInput {
	const t = tabText(lang);
	const functions = (ids: string[]) => ids.map((id) => item(id, "ship_function", id, 1));
	return {
		name: t("quickName"),
		look: "deck",
		sections: [
			section("status", t("status"), "full", [item("who", "who_card", undefined, 4)]),
			section("piloting", t("piloting"), "two_thirds", functions(["gear", "lights", "vtol", "decoupled", "gsafe", "night_vision", "speed_limiter", "stability"])),
			section("navigation", t("navigation"), "third", [
				item("atc", "action", "v_atc_request", 1),
				item("docking", "action", "v_toggle_docking_request", 1),
				item("ping", "action", "v_invoke_ping", 1),
				item("quantum_drive", "action", "v_toggle_qdrive_engagement", 1),
				{ ...item("charged_ping", "action", "v_invoke_ping", 2), display: { mode: "charged" } },
			]),
			section("personal", t("personal"), "two_thirds", personal(1)),
			section("power", t("power"), "third", [item("flight_ready", "action", "v_flightready", 1), ...functions(["power_main", "power_shields", "power_weapons"])]),
			section("favorites", t("favorites"), "full", [item("emote_favorites", "emote_favorites", undefined, 4)]),
		],
	};
}

function rpgTab(lang: Lang): ViewInput {
	const t = tabText(lang);
	return {
		name: t("rpgName"),
		look: "deck",
		sections: [
			section("identity", t("identity"), "half", [
				item("who", "who_card", undefined, 2),
				item("balance", "vital", "balance", 2),
				item("location", "character_info", "location", 2),
				item("jurisdiction", "character_info", "jurisdiction", 2),
				item("armistice", "character_info", "armistice", 2),
				item("crime_stat", "character_info", "crime_stat", 2),
			]),
			section("resources", t("resources"), "half", [
				item("health", "vital", "health", 2, "meter"),
				item("oxygen", "vital", "oxygen", 2, "meter"),
				item("hunger", "vital", "hunger", 2, "meter"),
				item("thirst", "vital", "thirst", 2, "meter"),
			]),
			section("effects", t("effects"), "half", [item("effects", "effects_card", undefined, 2)]),
			section("mission", t("mission"), "half", [item("mission_card", "mission_card", undefined, 2)]),
			section("physio", t("physiology"), "full", [
				item("heart_rate", "vital", "heart_rate", 2, "icon_line"),
				item("body_temperature", "vital", "body_temperature", 2, "icon_line"),
				item("external_temperature", "vital", "external_temperature", 2),
				item("pressure", "vital", "pressure", 2),
				item("gravity", "vital", "gravity", 2),
				item("radiation", "vital", "radiation", 2),
				item("intoxication", "vital", "intoxication", 2),
				item("breathable", "vital", "breathable", 2, "icon_line"),
			]),
		],
	};
}

function shipTab(lang: Lang): ViewInput {
	const t = tabText(lang);
	const keys = (ids: ShipFunctionId[], size: ItemSize = 0.5) => ids.map((id) => item(`fn_${id}`, "ship_function", id, size));
	const orders = (ids: string[]) => ids.map((ref) => item(ref, "action", ref, 0.5));
	const lines = (kind: "instrument" | "ship_info", refs: string[]) => refs.map((ref) => item(ref, kind, ref, 2, "icon_line"));
	return {
		name: t("shipName"),
		look: "deck",
		sections: [
			section("ship", t("ship"), "third", [
				item("shields", "instrument", "shields", 2, "shield_ring"),
				...lines("ship_info", ["master_mode", "landed"]),
				item("location", "character_info", "location", 2),
			], true),
			section("state", t("state"), "two_thirds", [
				...["hull", "boost", "hydrogen", "quantum"].map((id) => item(id, "instrument", id, 1, "dial")),
				item("annunciators", "annunciators", undefined, 4),
			]),
			section("flight", t("flight"), "third", lines("instrument", ["speed", "vertical_speed", "radar_altitude", "heading", "g_force"])),
			section("weapons", t("weapons"), "third", lines("instrument", ["weapons_ready", "weapon_group", "gimbals", "decoys", "noise"])),
			section("jump", t("navigation"), "third", lines("ship_info", ["qt_state", "qt_destination", "qt_distance", "qt_eta", "qt_calibration"])),
			section("functions", t("controls"), "two_thirds", [
				item("flight_ready", "action", "v_flightready", 1),
				...keys(["gear", "lights", "vtol", "transform", "master_nav", "doors_closed", "doors_locked"], 1),
			]),
			section("piloting", t("aids"), "half", keys(["decoupled", "gsafe", "cruise", "speed_limiter", "stability", "gravity_comp", "wind_comp", "ifcs_core", "proximity", "esp", "night_vision", "advanced_hud"])),
			section("power", t("powerWeapons"), "half", [
				...keys(["power_main", "power_engines", "power_shields", "power_weapons", "gimbals", "staggered_fire"]),
				...orders(["v_atc_request", "v_toggle_docking_request", "v_invoke_ping", "v_toggle_qdrive_engagement"]),
				{ ...item("v_atc_loading_area_request", "action", "v_atc_loading_area_request", 0.5), label: t("cargoArea") },
				...orders(["v_eject"]),
			]),
		],
	};
}

export const VIEW_TEMPLATES: readonly ViewTemplate[] = [
	{ id: "character_tab", tab: "character", size: { width: 1280, height: 800 }, build: characterTab },
	{ id: "quick_tab", tab: "quick", size: { width: 1280, height: 800 }, build: quickTab },
	{ id: "rpg_tab", tab: "rpg", size: { width: 1280, height: 800 }, build: rpgTab },
	{ id: "ship_tab", tab: "ship", size: { width: 1280, height: 800 }, build: shipTab },
	{ id: "instrument_panel", tab: "instrument", size: { width: 1280, height: 800 }, build: instrumentPanel },
	{ id: "xeneon_pilot", size: { width: 2560, height: 720 }, build: xeneonPilot },
];

const DESCRIPTIONS: Record<TemplateId, { name: Text; description: Text }> = {
	xeneon_pilot: { name: XENEON_TEXT.name, description: XENEON_TEXT.description },
	instrument_panel: { name: INSTRUMENT_TEXT.name, description: INSTRUMENT_TEXT.description },
	character_tab: { name: TAB_TEXT.characterName, description: TAB_TEXT.characterDescription },
	quick_tab: { name: TAB_TEXT.quickName, description: TAB_TEXT.quickDescription },
	rpg_tab: { name: TAB_TEXT.rpgName, description: TAB_TEXT.rpgDescription },
	ship_tab: { name: TAB_TEXT.shipName, description: TAB_TEXT.shipDescription },
};

export function templateById(id: unknown): ViewTemplate | undefined {
	return VIEW_TEMPLATES.find((t) => t.id === id);
}

/** Ce que l'API renvoie pour un modèle : nom, description, taille conseillée et contenu de la vue créée. */
export function templateSummary(t: ViewTemplate, lang: Lang): TemplateSummary {
	const d = DESCRIPTIONS[t.id];
	return { id: t.id, name: d.name[lang], description: d.description[lang], ...(t.tab ? { tab: t.tab } : {}), size: t.size, view: t.build(lang) };
}
