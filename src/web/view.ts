// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
import type { Lang } from "../catalog/labels.js";
import { DISPLAY_VALUES } from "../display/values.js";
import { morseLight, type MorseLight } from "../morse/lights.js";
import { SHIP_FUNCTION_IDS } from "../ship/functions.js";
import { INSTRUMENTS } from "./panels.js";
import { isRawPath } from "./raw-values.js";

/** « Ma vue » : vues nommées (un onglet chacune), faites de sections contenant des cases, enregistrées dans `view.json`. */
export const ITEM_KINDS = [
	"vital",
	"instrument",
	"annunciators",
	"ship_info",
	"character_info",
	"ship_function",
	"action",
	"ship_card",
	"morse",
	"morse_free",
	// Build 13273298 : encarts saut quantique, qui / où, mission, performances ; infos du jeu.
	"quantum_card",
	"who_card",
	"mission_card",
	"perf_card",
	"game_info",
	// RPG sheet: effects computed from existing values, wanted level.
	"effects_card",
	// Button that opens the emotes menu, and the favorite emotes of the device (Character and Quick Commands tabs).
	"emotes",
	"emote_favorites",
	// Raw field: any schema path, even one the app does not use yet (Options › Game › scan).
	"raw",
] as const;
/** Encarts sans `ref` ni nom modifiable, jamais plus petits que 1×. */
export const CARD_KINDS: readonly ItemKind[] = ["ship_card", "quantum_card", "who_card", "mission_card", "perf_card", "effects_card", "emote_favorites"];
export type ItemKind = (typeof ITEM_KINDS)[number];

/**
 * Réglages d'une case morse : `morse` = message enregistré (`text`), `morse_free` = message tapé sur le moment (pas de
 * `text` enregistré). Mêmes bornes que la touche Morse Code. Light `auto`: the ship lights when seated in a ship, the
 * flashlight otherwise (chosen by the page when the message is sent).
 */
export type MorseItemSettings = { text?: string; light: MorseLight | "auto"; unitMs: number; repeat: number };

/** Styles d'affichage d'une case de valeur (`card` = carte, le défaut, jamais enregistré). */
export const ITEM_STYLES = ["card", "ring", "arc", "bar", "vbar", "segments", "vsegments", "number", "line", "tape", "heading_arc", "shield_ring", "shield_segments", "switch", "slide", "hold", "key", "dial", "meter", "pulse", "thermo", "icon_line", "hud_key", "hud_button"] as const;
export type ItemStyle = (typeof ITEM_STYLES)[number];
/** Habillages d'une vue (`standard` = le défaut, jamais enregistré). */
export const VIEW_LOOKS = ["standard", "hud", "cockpit", "instrument", "rpg", "deck"] as const;
/** Habillage enregistré (le défaut `standard` ne l'est jamais). */
export type SavedLook = Exclude<(typeof VIEW_LOOKS)[number], "standard">;
export type ViewLook = (typeof VIEW_LOOKS)[number];
/** Types de case qui acceptent un style. */
export const STYLED_KINDS: readonly ItemKind[] = ["vital", "instrument", "character_info", "ship_info", "game_info", "ship_function", "action", "morse", "emotes"];
const GAUGE_STYLES = ["ring", "arc", "bar", "vbar", "segments", "vsegments", "number", "line"] as const;
/** Drawings of the Character, Quick Commands and RPG sheet tabs, on their own in any view (static/deck.js). */
const DECK_GAUGE_STYLES = ["dial", "meter", "icon_line"] as const;
/** Values with a percentage: the round dial and the notched bar need one. */
const DECK_GAUGES = ["health", "oxygen", "hunger", "thirst", "shields", "shield_front", "shield_back", "shield_left", "shield_right", "hull", "hydrogen", "quantum", "boost"];

/**
 * Styles permis (hors carte, le défaut) pour un type de case : jauges sur les valeurs, chiffre seulement sur les infos
 * (du texte), règle sur le cap, interrupteur sur une fonction vaisseau, glisser / maintenir sur une action ; aucun
 * sur le voyant boost.
 */
export function stylesAllowed(kind: ItemKind, ref?: unknown): readonly Exclude<ItemStyle, "card">[] {
	const deck = DECK_GAUGES.includes(ref as string) ? DECK_GAUGE_STYLES : (["icon_line"] as const);
	switch (kind) {
		case "vital":
			return [...GAUGE_STYLES, "key", ...deck, ...(ref === "heart_rate" ? (["pulse"] as const) : ref === "body_temperature" ? (["thermo"] as const) : [])];
		case "instrument":
			// Shields: the faces drawn around the ship (ring or notches).
			if (ref === "shields") return [...GAUGE_STYLES, "shield_ring", "shield_segments", ...deck];
			return ref === "heading" ? [...GAUGE_STYLES, "tape", "heading_arc", ...deck] : [...GAUGE_STYLES, ...deck];
		case "character_info":
		case "game_info":
			return ["number", "line", "icon_line"];
		case "ship_info":
			return ref === "boost" ? [] : ["number", "line", "icon_line"];
		case "ship_function":
			return ["switch", "key", "hud_key"];
		case "action":
			return ["slide", "hold", "key", "hud_key", "hud_button"];
		case "morse":
			return ["key", "hud_key", "hud_button"];
		case "emotes":
			return ["hud_key", "hud_button"];
		default:
			return [];
	}
}
/** Échelle du solde : `full` tous les chiffres, `k` en milliers, `m` en millions ; absent = compact automatique. */
export const MONEY_LENGTHS = ["full", "k", "m"] as const;
/** Réglages d'affichage d'une case : style (jauges, chiffre) et échelle du solde. */
/** Look of a ship function drawn as a Stream Deck key (`text` = the default, never saved). */
export const KEY_LOOKS = ["led", "fill"] as const;
/** What a ship function button sends: `on` / `off` only (absent = toggle). */
export const PRESS_MODES = ["on", "off"] as const;
/** The action that `mode: "charged"` applies to: the press is held to charge the ping (`hold_ms`). */
export const CHARGED_ACTION = "v_invoke_ping";
export type ItemDisplay = {
	style?: Exclude<ItemStyle, "card">;
	length?: (typeof MONEY_LENGTHS)[number];
	keyLook?: (typeof KEY_LOOKS)[number];
	mode?: (typeof PRESS_MODES)[number] | "charged";
};

/**
 * Largeur d'une case, comptée en cases 1× : un emplacement = 0.25. Une section pleine largeur fait 16 emplacements
 * (size 4), une demi-section ou un tiers 8 (size 2) ; une case plus large que sa section en prend toute la largeur.
 */
export const ITEM_SIZES = [0.25, 0.5, 1, 1.5, 2, 3, 4] as const;
export type ItemSize = (typeof ITEM_SIZES)[number];
export const MAX_LABEL = 24;
/** Cases sans nom affiché modifiable (message morse, encart « Mon vaisseau »). */
const NO_LABEL: readonly ItemKind[] = ["morse", "morse_free", ...CARD_KINDS];
/** Cases jamais plus petites que 1× (illisibles en S). */
const MIN_SIZE_1: readonly ItemKind[] = ["annunciators", ...CARD_KINDS];

export type ViewItem = {
	id: string;
	kind: ItemKind;
	ref?: string;
	size: ItemSize;
	/**
	 * Colonne de départ (1 à 16, comptée en emplacements) : la case commence là, en laissant vides les emplacements
	 * d'avant sur sa ligne. Absente = juste après la case précédente.
	 */
	col?: number;
	settings?: MorseItemSettings;
	label?: string;
	display?: ItemDisplay;
	/** Accent colour of this item only (`#rrggbb`); absent = the colour of its section or view. */
	color?: string;
	/** Only for `raw` (its `label` is required). */
	raw?: RawItemSettings;
};
/** Raw field: `text` shows the value; `gauge` a bar from `min` (0) to `max` (`field` = the `max` of a Gauge message). */
export type RawItemSettings = { unit?: string; display: "text" | "gauge"; min?: number; max?: number | "field" };
const MAX_RAW_UNIT = 8;

function parseRawSettings(x: unknown): RawItemSettings | undefined {
	const o = obj(x);
	if (!o || (o.display !== "text" && o.display !== "gauge")) return undefined;
	if (o.unit !== undefined && (typeof o.unit !== "string" || [...o.unit.trim()].length > MAX_RAW_UNIT)) return undefined;
	if (o.min !== undefined && !Number.isFinite(o.min)) return undefined;
	if (o.max !== undefined && o.max !== "field" && !Number.isFinite(o.max)) return undefined;
	const unit = typeof o.unit === "string" ? o.unit.trim() : "";
	return {
		...(unit ? { unit } : {}),
		display: o.display,
		...(o.min !== undefined ? { min: o.min as number } : {}),
		...(o.max !== undefined ? { max: o.max as number | "field" } : {}),
	};
}
/** Largeur d'une section : pleine, deux tiers, demie ou tiers d'écran. */
export const SECTION_WIDTHS = ["full", "two_thirds", "half", "third"] as const;
export type SectionWidth = (typeof SECTION_WIDTHS)[number];
/** `tall` (seulement s'il est vrai) : section haute, sur deux lignes de la grille (grand écran). */
export type ViewSection = { id: string; title: string; width: SectionWidth; tall?: true; color?: string; items: ViewItem[] };
export type Layout = { sections: ViewSection[] };
/** Ready-made palettes of the page (static/themes.js). */
export const VIEW_THEMES = ["current", "green", "amber", "blue", "cyan", "light"] as const;
/**
 * Colours of a view: a palette, then the player's own (`#rrggbb`) over it. An absent key follows the page's theme. The
 * alert colours (green, orange, red) cannot be set.
 */
export type ViewColors = { theme?: (typeof VIEW_THEMES)[number]; accent?: string; bg?: string; card?: string; text?: string };
export type ViewInput = { name: string; sections: ViewSection[]; look?: SavedLook; colors?: ViewColors };
/** `plugin` : dossier du plugin qui a créé la vue (il peut la modifier ou la supprimer) ; absent = vue du joueur. */
export type NamedView = { id: string; plugin?: string } & ViewInput;
/** Default tabs the player can change in place. */
export const VIEW_TABS = ["character", "quick", "rpg", "ship", "instrument"] as const;
export type ViewTab = (typeof VIEW_TABS)[number];
/** A default tab as changed by the player; deleting it brings the original back. */
export type TabView = { id: string; tab: ViewTab } & ViewInput;

export const MAX_VIEWS = 10;
export const MAX_SECTIONS = 20;
export const MAX_ITEMS = 40;
export const MAX_TITLE = 40;
export const MAX_NAME = 32;
export const MAIN_ID = "main";
export const MAX_MORSE_TEXT = 60;

const ID = /^[A-Za-z0-9_-]{1,32}$/;
/** Name of a game action; a few have capitals (`toggleEquipHelmet`). */
const ACTION = /^[A-Za-z0-9_]{1,64}$/;

/** Valeurs permises de `ref` pour les types fermés (`annunciators` n'en a pas, `action` est vérifié à part). */
const REFS: Partial<Record<ItemKind, readonly string[]>> = {
	vital: DISPLAY_VALUES,
	instrument: INSTRUMENTS,
	ship_info: ["name", "master_mode", "landed", "boost", "qt_state", "qt_destination", "qt_eta", "qt_distance", "qt_calibration"],
	character_info: ["position", "role", "seat", "player_name", "mode", "location", "jurisdiction", "armistice", "crime_stat", "mission", "mission_objective", "mission_progress"],
	game_info: ["state", "fps", "frame_time", "gpu", "vram", "ping", "packet_loss", "server_fps", "shard"],
	ship_function: SHIP_FUNCTION_IDS,
};

const TITLES: Record<Lang, [string, string, string]> = {
	fr: ["Survie", "Vol", "Commandes du vaisseau"],
	en: ["Survival", "Flight", "Ship controls"],
};
const DEFAULT_NAME: Record<Lang, string> = { fr: "Ma vue", en: "My view" };
const EMPTY_NAME: Record<Lang, string> = { fr: "Vue", en: "View" };

/** Disposition de la vue du premier lancement, titres dans la langue de la page. */
export function defaultLayout(lang: Lang): Layout {
	const [survival, flight, controls] = TITLES[lang];
	return {
		sections: [
			{
				id: "survival",
				title: survival,
				width: "half",
				items: [
					{ id: "oxygen", kind: "vital", ref: "oxygen", size: 1 },
					{ id: "health", kind: "vital", ref: "health", size: 1 },
					{ id: "hunger", kind: "vital", ref: "hunger", size: 1 },
					{ id: "body_temperature", kind: "vital", ref: "body_temperature", size: 1 },
				],
			},
			{
				id: "flight",
				title: flight,
				width: "half",
				items: [
					{ id: "speed", kind: "instrument", ref: "speed", size: 2 },
					{ id: "hydrogen", kind: "instrument", ref: "hydrogen", size: 1 },
					{ id: "quantum", kind: "instrument", ref: "quantum", size: 1 },
				],
			},
			{
				id: "controls",
				title: controls,
				width: "full",
				items: [
					{ id: "gear", kind: "ship_function", ref: "gear", size: 1 },
					{ id: "lights", kind: "ship_function", ref: "lights", size: 1 },
					{ id: "annunciators", kind: "annunciators", size: 2 },
				],
			},
		],
	};
}

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | undefined => (x && typeof x === "object" && !Array.isArray(x) ? (x as Obj) : undefined);

const intIn = (x: unknown, min: number, max: number): number | undefined =>
	typeof x === "number" && Number.isInteger(x) && x >= min && x <= max ? x : undefined;

/** Réglages morse ; `withText` : message enregistré obligatoire (1 à 60 caractères, sans espaces autour). */
function parseMorseSettings(x: unknown, withText: boolean): MorseItemSettings | undefined {
	const o = obj(x);
	if (!o) return undefined;
	if (o.light !== "flashlight" && o.light !== "ship_lights" && o.light !== "auto") return undefined;
	const unitMs = intIn(o.unitMs, 100, 2000);
	const repeat = intIn(o.repeat, 1, 10);
	if (unitMs === undefined || repeat === undefined) return undefined;
	const settings: MorseItemSettings = { light: o.light === "auto" ? "auto" : morseLight(o.light), unitMs, repeat };
	if (!withText) return settings;
	const text = typeof o.text === "string" ? o.text.trim() : "";
	if (!text || text.length > MAX_MORSE_TEXT) return undefined;
	return { text, ...settings };
}

/** Style d'une case : connu, autre que la carte, sur un type qui l'accepte ; sinon rien (la case reste valide). */
function parseDisplay(kind: ItemKind, ref: unknown, x: unknown): ItemDisplay | undefined {
	const o = obj(x);
	if (!o) return undefined;
	const display: ItemDisplay = {};
	const style = o.style;
	if ((stylesAllowed(kind, ref) as readonly unknown[]).includes(style)) display.style = style as ItemDisplay["style"];
	if (kind === "vital" && ref === "balance" && (MONEY_LENGTHS as readonly unknown[]).includes(o.length)) display.length = o.length as ItemDisplay["length"];
	if (kind === "ship_function") {
		if (display.style === "key" && (KEY_LOOKS as readonly unknown[]).includes(o.keyLook)) display.keyLook = o.keyLook as ItemDisplay["keyLook"];
		if ((PRESS_MODES as readonly unknown[]).includes(o.mode)) display.mode = o.mode as ItemDisplay["mode"];
	}
	if (kind === "action" && ref === CHARGED_ACTION && o.mode === "charged") display.mode = "charged";
	return Object.keys(display).length ? display : undefined;
}

/** `look` normalisé : habillages connus gardés (le défaut et les valeurs inconnues sont omis). */
export const lookOf = (x: unknown): { look?: SavedLook } =>
	x !== "standard" && (VIEW_LOOKS as readonly unknown[]).includes(x) ? { look: x as SavedLook } : {};

/** `#rrggbb` in lower case, or nothing. */
const hexColor = (x: unknown): string | undefined => (typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x) ? x.toLowerCase() : undefined);
const colorOf = (x: unknown): { color?: string } => {
	const color = hexColor(x);
	return color ? { color } : {};
};

/** `colors` normalised: known palette and valid colours kept, anything else left out (no key when nothing is left). */
export function colorsOf(x: unknown): { colors?: ViewColors } {
	const o = obj(x);
	if (!o) return {};
	const colors: ViewColors = {};
	if ((VIEW_THEMES as readonly unknown[]).includes(o.theme)) colors.theme = o.theme as ViewColors["theme"];
	for (const key of ["accent", "bg", "card", "text"] as const) {
		const color = hexColor(o[key]);
		if (color) colors[key] = color;
	}
	return Object.keys(colors).length ? { colors } : {};
}

/** Nom affiché : 1 à 24 caractères (un emoji compte pour un), espaces autour retirés ; sinon rien. */
function parseLabel(kind: ItemKind, x: unknown): { label?: string } {
	if (NO_LABEL.includes(kind) || typeof x !== "string") return {};
	const label = [...x.trim()].slice(0, MAX_LABEL).join("").trim();
	return label ? { label } : {};
}

/** Clés optionnelles d'une case, dans l'ordre enregistré (après `size` / `settings`). */
function extras(kind: ItemKind, o: Obj): { label?: string; display?: ItemDisplay; color?: string } {
	const display = parseDisplay(kind, o.ref, o.display);
	return { ...parseLabel(kind, o.label), ...(display ? { display } : {}), ...colorOf(o.color) };
}

/** Colonne de départ gardée si c'est un entier de 1 à 16 (ligne pleine), sinon ignorée. */
const colOf = (x: unknown): { col?: number } => (Number.isInteger(x) && (x as number) >= 1 && (x as number) <= 16 ? { col: x as number } : {});

function parseItem(x: unknown): ViewItem | undefined {
	const o = obj(x);
	if (!o || typeof o.id !== "string" || !ID.test(o.id)) return undefined;
	if (!(ITEM_KINDS as readonly unknown[]).includes(o.kind)) return undefined;
	if (!(ITEM_SIZES as readonly unknown[]).includes(o.size)) return undefined;
	const kind = o.kind as ItemKind;
	const size = ((o.size as number) < 1 && MIN_SIZE_1.includes(kind) ? 1 : o.size) as ItemSize;
	const col = colOf(o.col);
	// Cases sans `ref` : voyants, encart « Mon vaisseau ».
	if (kind === "annunciators" || kind === "emotes" || CARD_KINDS.includes(kind)) return { id: o.id, kind, size, ...col, ...extras(kind, o) };
	if (kind === "morse" || kind === "morse_free") {
		const settings = parseMorseSettings(o.settings, kind === "morse");
		return settings ? { id: o.id, kind, size, ...col, settings, ...extras(kind, o) } : undefined;
	}
	if (typeof o.ref !== "string") return undefined;
	if (kind === "raw") {
		const raw = parseRawSettings(o.raw);
		const { label } = parseLabel(kind, o.label);
		return isRawPath(o.ref) && raw && label ? { id: o.id, kind, ref: o.ref, size, ...col, label, ...colorOf(o.color), raw } : undefined;
	}
	if (kind === "action") {
		if (!ACTION.test(o.ref)) return undefined;
	} else if (!REFS[kind]?.includes(o.ref)) return undefined;
	return { id: o.id, kind, ref: o.ref, size, ...col, ...extras(kind, o) };
}

function parseSection(x: unknown): ViewSection | undefined {
	const o = obj(x);
	if (!o || typeof o.id !== "string" || !ID.test(o.id)) return undefined;
	if (!(SECTION_WIDTHS as readonly unknown[]).includes(o.width)) return undefined;
	if (!Array.isArray(o.items) || o.items.length > MAX_ITEMS) return undefined;
	const items = o.items.map(parseItem);
	if (items.some((i) => !i)) return undefined;
	const title = (typeof o.title === "string" ? o.title.trim() : "").slice(0, MAX_TITLE).trim() || "Section";
	return { id: o.id, title, width: o.width as SectionWidth, ...(o.tall === true ? { tall: true as const } : {}), ...colorOf(o.color), items: items as ViewItem[] };
}

/** Sections validées (ids de sections et de cases uniques dans la vue), ou `undefined`. */
function parseSections(x: unknown): ViewSection[] | undefined {
	if (!Array.isArray(x) || x.length > MAX_SECTIONS) return undefined;
	const parsed = x.map(parseSection);
	if (parsed.some((s) => !s)) return undefined;
	const sections = parsed as ViewSection[];
	const sectionIds = sections.map((s) => s.id);
	const itemIds = sections.flatMap((s) => s.items.map((i) => i.id));
	if (new Set(sectionIds).size !== sectionIds.length || new Set(itemIds).size !== itemIds.length) return undefined;
	return sections;
}

/** Corps de création / modification d'une vue, normalisé (nom ≤ 32, vide → « Vue » / « View »), ou `undefined`. Sans `sections` : vue vide. */
export function parseViewInput(x: unknown, lang: Lang): ViewInput | undefined {
	const o = obj(x);
	if (!o || (o.name !== undefined && typeof o.name !== "string")) return undefined;
	const sections = o.sections === undefined ? [] : parseSections(o.sections);
	if (!sections) return undefined;
	return { name: normalizeViewName(o.name, lang), sections, ...lookOf(o.look), ...colorsOf(o.colors) };
}

/** Nom de vue normalisé : ≤ 32 caractères sans espaces autour ; vide ou absent → « Vue » / « View ». */
export function normalizeViewName(x: unknown, lang: Lang): string {
	return (typeof x === "string" ? x : "").trim().slice(0, MAX_NAME).trim() || EMPTY_NAME[lang];
}

export type SkipReason =
	| "unknown_kind"
	| "unknown_ref"
	| "invalid_item"
	| "duplicate_id"
	| "too_many_items"
	| "too_many_sections"
	| "invalid_section";
/** Case ou section retirée à la lecture tolérante ; `section` = titre de la section quand il est lisible. */
export type Skipped = { section?: string; kind?: string; ref?: string; reason: SkipReason };

/** Pourquoi `parseItem` refuse une case (appelé seulement quand elle est refusée). */
function itemProblem(o: Obj | undefined): SkipReason {
	if (!o) return "invalid_item";
	if (!(ITEM_KINDS as readonly unknown[]).includes(o.kind)) return "unknown_kind";
	const kind = o.kind as ItemKind;
	if (typeof o.ref === "string" && (kind === "action" ? !ACTION.test(o.ref) : !!REFS[kind] && !REFS[kind]!.includes(o.ref))) return "unknown_ref";
	return "invalid_item";
}

/**
 * Sections lues avec tolérance : une case ou une section invalide (type ou constante inconnus de cette version,
 * constante retirée après une mise à jour) est retirée et rapportée, le reste est gardé.
 */
export function readSections(x: unknown): { sections: ViewSection[]; skipped: Skipped[] } {
	const sections: ViewSection[] = [];
	const skipped: Skipped[] = [];
	if (!Array.isArray(x)) return { sections, skipped };
	const sectionIds = new Set<string>();
	const itemIds = new Set<string>();
	for (const raw of x) {
		const o = obj(raw);
		const title = typeof o?.title === "string" && o.title.trim() ? o.title.trim().slice(0, MAX_TITLE).trim() : undefined;
		const where = title ? { section: title } : {};
		if (sections.length >= MAX_SECTIONS) {
			skipped.push({ ...where, reason: "too_many_sections" });
			continue;
		}
		const section = o && parseSection({ ...o, items: [] });
		if (!section) {
			skipped.push({ ...where, reason: "invalid_section" });
			continue;
		}
		if (sectionIds.has(section.id)) {
			skipped.push({ ...where, reason: "duplicate_id" });
			continue;
		}
		sectionIds.add(section.id);
		for (const rawItem of Array.isArray(o!.items) ? o!.items : []) {
			const io = obj(rawItem);
			const what = {
				...where,
				...(typeof io?.kind === "string" ? { kind: io.kind } : {}),
				...(typeof io?.ref === "string" ? { ref: io.ref } : {}),
			};
			const item = parseItem(rawItem);
			if (!item) skipped.push({ ...what, reason: itemProblem(io) });
			else if (itemIds.has(item.id)) skipped.push({ ...what, reason: "duplicate_id" });
			else if (section.items.length >= MAX_ITEMS) skipped.push({ ...what, reason: "too_many_items" });
			else {
				itemIds.add(item.id);
				section.items.push(item);
			}
		}
		sections.push(section);
	}
	return { sections, skipped };
}

const looseSections = (x: unknown): ViewSection[] => readSections(x).sections;

/**
 * Contenu d'un `view.json` : version 2 (liste de vues) ou version 1 (une seule vue sans nom → ses sections).
 * `lossy` : quelque chose a été retiré (l'ancien fichier est alors gardé en `.bak`). `undefined` : illisible.
 */
function parseFile(x: unknown): ({ views: NamedView[]; tabs: TabView[] } | { legacy: ViewSection[] }) & { lossy: boolean } | undefined {
	const o = obj(x);
	if (o?.version === 1 && Array.isArray(o.sections)) {
		const legacy = looseSections(o.sections);
		return { legacy, lossy: JSON.stringify(legacy) !== JSON.stringify(o.sections) };
	}
	if (o?.version !== 2 || !Array.isArray(o.views)) return undefined;
	const views: NamedView[] = [];
	for (const v of o.views) {
		const vo = obj(v);
		if (!vo || typeof vo.id !== "string" || !ID.test(vo.id) || typeof vo.name !== "string" || views.length >= MAX_VIEWS) continue;
		if (views.some((w) => w.id === vo.id)) continue;
		const name = vo.name.trim().slice(0, MAX_NAME).trim() || EMPTY_NAME.fr;
		const plugin = typeof vo.plugin === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(vo.plugin) ? { plugin: vo.plugin } : {};
		views.push({ id: vo.id, ...plugin, name, sections: looseSections(vo.sections), ...lookOf(vo.look), ...colorsOf(vo.colors) });
	}
	// An empty list is a choice (every view deleted); a list with nothing readable in it is a broken file.
	if (!views.length && o.views.length) return undefined;
	const tabs = readTabs(o.tabs);
	return { views, tabs, lossy: JSON.stringify(views) !== JSON.stringify(o.views) || (o.tabs !== undefined && JSON.stringify(tabs) !== JSON.stringify(o.tabs)) };
}

const tabId = (tab: ViewTab) => `tab-${tab}`;

/** Changed default tabs of a file: one per tab, in the order of the tab bar. */
function readTabs(x: unknown): TabView[] {
	const list = Array.isArray(x) ? x.map(obj) : [];
	return VIEW_TABS.flatMap((tab) => {
		const o = list.find((t) => t?.tab === tab);
		if (!o || !Array.isArray(o.sections)) return [];
		return [{ id: tabId(tab), tab, name: normalizeViewName(o.name, "en"), sections: looseSections(o.sections), ...lookOf(o.look), ...colorsOf(o.colors) }];
	});
}

/**
 * Vues enregistrées dans un fichier (ou en mémoire sans fichier). Tant que rien n'est écrit en version 2,
 * la vue `main` porte le nom par défaut dans la langue de la page ; la première écriture le fige.
 * Fichier illisible → `.bak` + vue par défaut.
 */
export class ViewStore {
	#views: NamedView[] | undefined;
	#legacy: ViewSection[] | undefined;
	#tabs: TabView[] = [];
	readonly #listeners = new Set<() => void>();

	constructor(private readonly file?: string) {
		if (!file || !fs.existsSync(file)) return;
		const text = fs.readFileSync(file, "utf-8");
		let parsed: unknown;
		try {
			parsed = JSON.parse(text);
		} catch {
			parsed = undefined;
		}
		const content = parseFile(parsed);
		if (!content || content.lossy) fs.writeFileSync(`${file}.bak`, text);
		if (!content) return;
		if ("views" in content) {
			this.#views = content.views;
			this.#tabs = content.tabs;
		} else this.#legacy = content.legacy;
	}

	/** Vues dans l'ordre de création. */
	list(lang: Lang): NamedView[] {
		return this.#views ?? [this.#initial(lang)];
	}

	/** Default tabs the player changed, in the order of the tab bar. */
	tabs(): TabView[] {
		return this.#tabs;
	}

	/** Saves a default tab as changed by the player (created the first time). */
	setTab(tab: ViewTab, input: ViewInput, lang: Lang): TabView {
		this.#materialize(lang);
		const view: TabView = { id: tabId(tab), tab, ...input };
		this.#tabs = VIEW_TABS.flatMap((t) => (t === tab ? [view] : this.#tabs.filter((v) => v.tab === t)));
		this.#save();
		return view;
	}

	/** Back to the original tab. */
	resetTab(tab: ViewTab): boolean {
		if (!this.#tabs.some((v) => v.tab === tab)) return false;
		this.#tabs = this.#tabs.filter((v) => v.tab !== tab);
		this.#save();
		return true;
	}

	/** `plugin` : la vue appartient à ce plugin. */
	create(input: ViewInput, lang: Lang, plugin?: string): NamedView | "too_many" {
		const views = this.#materialize(lang);
		if (views.length >= MAX_VIEWS) return "too_many";
		const view: NamedView = { id: this.#newId(views), ...(plugin ? { plugin } : {}), ...input };
		views.push(view);
		this.#save();
		return view;
	}

	/** Plusieurs vues créées d'un coup (import) ; refus total s'il n'y a pas la place, avec le nombre de places libres. */
	createMany(inputs: ViewInput[], lang: Lang): NamedView[] | { free: number } {
		const free = MAX_VIEWS - this.list(lang).length;
		if (inputs.length > free) return { free: Math.max(0, free) };
		const views = this.#materialize(lang);
		const created = inputs.map((input) => {
			const view = { id: this.#newId(views), ...input };
			views.push(view);
			return view;
		});
		this.#save();
		return created;
	}

	update(id: string, input: ViewInput, lang: Lang): NamedView | "unknown" {
		if (!this.list(lang).some((v) => v.id === id)) return "unknown";
		const views = this.#materialize(lang);
		const i = views.findIndex((v) => v.id === id);
		// Le propriétaire reste celui d'origine, quel que soit celui qui modifie.
		const owner = views[i].plugin;
		const view: NamedView = { id, ...(owner ? { plugin: owner } : {}), ...input };
		views[i] = view;
		this.#save();
		return view;
	}

	remove(id: string, lang: Lang): true | "unknown" {
		if (!this.list(lang).some((v) => v.id === id)) return "unknown";
		const views = this.#materialize(lang);
		views.splice(views.findIndex((v) => v.id === id), 1);
		this.#save();
		return true;
	}

	onChange(fn: () => void): () => void {
		this.#listeners.add(fn);
		return () => this.#listeners.delete(fn);
	}

	#initial(lang: Lang): NamedView {
		return { id: MAIN_ID, name: DEFAULT_NAME[lang], sections: this.#legacy ?? defaultLayout(lang).sections };
	}

	/** Fige la liste (nom et titres par défaut dans la langue de cette requête) avant une écriture. */
	#materialize(lang: Lang): NamedView[] {
		this.#views ??= [this.#initial(lang)];
		this.#legacy = undefined;
		return this.#views;
	}

	#newId(views: NamedView[]): string {
		const taken = new Set(views.map((v) => v.id));
		for (;;) {
			const id = `v${Math.random().toString(36).slice(2, 8).padEnd(6, "0")}`;
			if (!taken.has(id)) return id;
		}
	}

	#save(): void {
		if (this.file) fs.writeFileSync(this.file, `${JSON.stringify({ version: 2, views: this.#views, ...(this.#tabs.length ? { tabs: this.#tabs } : {}) }, null, "\t")}\n`);
		for (const fn of this.#listeners) fn();
	}
}
