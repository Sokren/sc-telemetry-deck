// SPDX-License-Identifier: MPL-2.0
// Overlays: one card or one whole view of the page, without background, over the game (separate overlay program) or in
// OBS. Here: what can be shown, where the player put it (`overlays.json`, next to the settings), and the short-lived
// state shared with the overlay program (placing, hidden, last sign of life).
import fs from "node:fs";
import type { Lang } from "../catalog/labels.js";
import type { ViewSection } from "./view.js";
import { templateById } from "./view-templates.js";

export type OverlayKind = "card" | "view" | "plugin";
/** Something inside a card that can be left out. `kind`, `ref`, `label`: those of the view item, which the page names. */
export type OverlayPart = { id: string; kind?: string; ref?: string; label?: string };
/**
 * Something that can be shown. `tab`, `from`: tab of the page it comes from (id and name). `width`: natural width of its
 * page (CSS px) with all its parts, scaled to the width the player chose.
 */
export type OverlaySource = { id: string; kind: OverlayKind; name: string; tab: string; from: string; width: number; height?: number; url?: string; parts?: OverlayPart[] };
/**
 * Saved by the player: shown or not, place on the screen, width on screen (px), background (0 to 100 %), seen in screen
 * captures too (OBS, Discord, screenshots) or on the player's screen only, parts left out.
 */
export type OverlayPlace = { on: boolean; x?: number; y?: number; width: number; opacity: number; captured: boolean; hide: string[] };

/** Page of a plugin made to be shown as an overlay (manifest `overlay`), served by the plugin on this PC. */
export type PluginOverlay = { id: string; name: string; port: number; path: string; width: number; height: number };

export const DEFAULT_OPACITY = 45;
export const MIN_WIDTH = 120;
export const MAX_WIDTH = 3840;
const MAX_POSITION = 100_000;
const CARD_WIDTH = 520;
const VIEW_WIDTH = 900;
/** The program polls every second: silent for longer than this, it is no longer running. */
export const PROGRAM_TIMEOUT_MS = 4000;

/** Display options of the PC's page an overlay follows (its own browser profile is empty). */
export const LOOK_KEYS = ["sctd-lang", "sctd-theme", "sctd-numbers", "sctd-heading-look", "sctd-instrument-lights", "sctd-ship-picture", "sctd-shield-sides", "sctd-danger-alert"] as const;
export type OverlayLook = Partial<Record<(typeof LOOK_KEYS)[number], string>>;
const MAX_LOOK = 200;
/** Ids of view items and sections (they end up in a CSS selector of the overlay page). */
const PART_ID = /^[A-Za-z0-9_-]{1,32}$/;
const MAX_HIDDEN = 100;

/** Cards of the Instrument panel tab (its « Commands » card has only buttons: useless where the mouse goes through). */
const INSTRUMENT_CARDS = ["ship", "quantum", "functions", "character", "mission", "perf"];
/** Natural width of a section of a view, by its width in the view. */
const SECTION_WIDTH = { full: 900, two_thirds: 700, half: CARD_WIDTH, third: 360 } as const;
/** Title of a card: a part like the others. */
export const TITLE_PART = "title";
const part = (id: string): OverlayPart => ({ id });
const TEXT = {
	character: { fr: "Personnage", en: "Character" },
	rpg: { fr: "Fiche RPG", en: "RPG sheet" },
	ship: { fr: "Vaisseau", en: "Ship" },
	instrument: { fr: "Instrument de bord", en: "Instrument panel" },
	plugins: { fr: "Plugins", en: "Plugins" },
	lights: { fr: "Voyants", en: "Warning lights" },
	bio: { fr: "Signes vitaux", en: "Vital signs" },
	env: { fr: "Environnement", en: "Environment" },
	mission: { fr: "Mission suivie", en: "Tracked mission" },
	identity: { fr: "Identité", en: "Identity" },
	effects: { fr: "Effets", en: "Effects" },
	resources: { fr: "Ressources", en: "Resources" },
	card: { fr: "Fiche du vaisseau", en: "Ship card" },
	instruments: { fr: "Instruments", en: "Instruments" },
	functions: { fr: "Fonctions", en: "Functions" },
	whole: { fr: "Vue entière", en: "Whole view" },
} satisfies Record<string, Record<Lang, string>>;
/** Cards of the tabs that are not made of view items, and their parts (selectors: static/overlay.js). */
const CARDS: [tab: "character" | "rpg" | "ship", card: keyof typeof TEXT, parts: string[]][] = [
	["character", "bio", ["health", "oxygen", "pulse", "body", "food", "water"]],
	["character", "env", ["air", "outside", "pressure", "gravity", "radiation", "intoxication"]],
	["character", "mission", []],
	["rpg", "identity", ["profile", "wallet", "details"]],
	["rpg", "effects", []],
	["rpg", "mission", []],
	["rpg", "resources", ["health", "oxygen", "food", "water"]],
	["ship", "card", []],
	["ship", "instruments", []],
	["ship", "lights", []],
	["ship", "functions", []],
];

const obj = (x: unknown): Record<string, unknown> | undefined => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : undefined);
const inRange = (x: unknown, min: number, max: number): x is number => typeof x === "number" && Number.isFinite(x) && x >= min && x <= max;

/** Everything that can be shown, tab by tab in the order of the page: ready-made cards, the player's views and their sections, plugins. */
export function overlaySources(lang: Lang, views: { id: string; name: string; sections: ViewSection[] }[], plugins: PluginOverlay[]): OverlaySource[] {
	const cards = CARDS.map(([tab, card, parts]): OverlaySource => {
		const all = [...(card === "card" ? [] : [part(TITLE_PART)]), ...parts.map(part)];
		return { id: `${tab}:${card}`, kind: "card", name: TEXT[card][lang], tab, from: TEXT[tab][lang], width: CARD_WIDTH, ...(all.length > 1 ? { parts: all } : {}) };
	});
	const itemParts = (s: ViewSection): OverlayPart[] => [part(TITLE_PART), ...s.items.map((i) => ({ id: i.id, kind: i.kind, ...(i.ref ? { ref: i.ref } : {}), ...(i.label ? { label: i.label } : {}) }))];
	const instrument = (id: string, name: string, parts?: OverlayPart[]): OverlaySource => ({ id: `instrument:${id}`, kind: "card", name, tab: "instrument", from: TEXT.instrument[lang], width: CARD_WIDTH, ...(parts ? { parts } : {}) });
	const sections = (templateById("instrument_panel")?.build(lang).sections ?? [])
		.filter((s) => INSTRUMENT_CARDS.includes(s.id))
		// The star map button is never shown in an overlay.
		.map((s) => instrument(s.id, s.title, s.items.length > 2 ? itemParts(s) : undefined));
	return [
		...cards,
		...sections.slice(0, 1),
		instrument("lights", TEXT.lights[lang]),
		...sections.slice(1),
		...views.flatMap((v): OverlaySource[] => {
			const from = { kind: "view" as const, tab: `view:${v.id}`, from: v.name };
			return [
				{ id: `view:${v.id}`, ...from, name: TEXT.whole[lang], width: VIEW_WIDTH, ...(v.sections.length > 1 ? { parts: v.sections.map((s) => ({ id: s.id, label: s.title })) } : {}) },
				...v.sections.filter((s) => s.items.length).map((s) => ({ id: `view:${v.id}:${s.id}`, ...from, name: s.title, width: SECTION_WIDTH[s.width], parts: itemParts(s) })),
			];
		}),
		...plugins.map((p): OverlaySource => ({ id: `plugin:${p.id}`, kind: "plugin", name: p.name, tab: "plugins", from: TEXT.plugins[lang], width: p.width, height: p.height, url: `http://127.0.0.1:${p.port}${p.path}` })),
	];
}

/** Natural width of the page once some parts are left out: a single gauge does not keep the width of the whole card. */
export function naturalWidth(source: OverlaySource, hide: string[]): number {
	const parts = source.parts?.filter((p) => p.id !== TITLE_PART) ?? [];
	const left = parts.filter((p) => !hide.includes(p.id));
	if (!left.length || left.length === parts.length) return source.width;
	const has = (...ids: string[]) => ids.filter((id) => left.some((p) => p.id === id)).length;
	if (source.id === "character:bio") {
		const top = has("health", "oxygen") * 190 + (has("pulse", "body") ? 130 : 0);
		return Math.min(source.width, 40 + Math.max(top, has("food", "water") * 200));
	}
	const whole = source.kind === "view" && source.id === source.tab;
	const wide = left[0].kind?.endsWith("_card") || left[0].ref === "shields" || left[0].kind === "annunciators";
	return left.length === 1 && !whole && !wide ? Math.min(source.width, 300) : source.width;
}

const defaultPlace = (s: OverlaySource): OverlayPlace => ({ on: false, width: s.width, opacity: DEFAULT_OPACITY, captured: true, hide: [] });

function readPlace(raw: unknown): OverlayPlace | undefined {
	const o = obj(raw);
	if (!o || typeof o.on !== "boolean" || !inRange(o.width, MIN_WIDTH, MAX_WIDTH) || !inRange(o.opacity, 0, 100)) return undefined;
	const { captured = true, hide = [] } = o;
	if (typeof captured !== "boolean" || !Array.isArray(hide) || hide.length > MAX_HIDDEN || !hide.every((x) => typeof x === "string" && PART_ID.test(x))) return undefined;
	const at = inRange(o.x, -MAX_POSITION, MAX_POSITION) && inRange(o.y, -MAX_POSITION, MAX_POSITION) ? { x: o.x, y: o.y } : {};
	return { on: o.on, ...at, width: o.width, opacity: o.opacity, captured, hide: [...new Set(hide as string[])] };
}

function readLook(raw: unknown): OverlayLook {
	const o = obj(raw) ?? {};
	return Object.fromEntries(LOOK_KEYS.flatMap((k) => (typeof o[k] === "string" && (o[k] as string).length <= MAX_LOOK ? [[k, o[k]]] : []))) as OverlayLook;
}

export class OverlayStore {
	readonly #places = new Map<string, OverlayPlace>();
	#look: OverlayLook = {};
	/** The player is moving the overlays: they catch the mouse and stay shown without game data. Never saved. */
	placing = false;
	/** All hidden for now (shortcut or button). Never saved. */
	hidden = false;
	#seen = Number.NEGATIVE_INFINITY;

	/** `file`: absent → kept in memory only. An unreadable file or entry is ignored. */
	constructor(
		private readonly file?: string,
		private readonly now: () => number = Date.now,
	) {
		if (!file) return;
		let raw: Record<string, unknown> | undefined;
		try {
			raw = obj(JSON.parse(fs.readFileSync(file, "utf-8")));
		} catch {
			return;
		}
		for (const [id, value] of Object.entries(obj(raw?.places) ?? {})) {
			const place = readPlace(value);
			if (place) this.#places.set(id, place);
		}
		this.#look = readLook(raw?.look);
	}

	get look(): OverlayLook {
		return this.#look;
	}

	place(source: OverlaySource): OverlayPlace {
		return this.#places.get(source.id) ?? defaultPlace(source);
	}

	/** The overlay program gave a sign of life less than a few seconds ago. */
	get running(): boolean {
		return this.now() - this.#seen < PROGRAM_TIMEOUT_MS;
	}

	seen(): void {
		this.#seen = this.now();
	}

	/** Program closed by the player: nothing left to place nor to show again. */
	closed(): void {
		this.#seen = Number.NEGATIVE_INFINITY;
		this.placing = false;
		this.hidden = false;
	}

	/** Changes only what is given; `false`: invalid value, nothing changed. */
	update(source: OverlaySource, patch: unknown): boolean {
		const o = obj(patch);
		if (!o || Object.keys(o).some((k) => !["on", "x", "y", "width", "opacity", "captured", "hide"].includes(k)) || (o.x === undefined) !== (o.y === undefined)) return false;
		const before = this.place(source);
		const place = readPlace({ ...before, ...o });
		if (!place || (o.x !== undefined && place.x === undefined)) return false;
		if (o.hide !== undefined) {
			if (!place.hide.every((id) => source.parts?.some((p) => p.id === id))) return false;
			// What is left keeps its size on the screen.
			if (o.width === undefined) place.width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round((before.width * naturalWidth(source, place.hide)) / naturalWidth(source, before.hide))));
		}
		this.#places.set(source.id, place);
		this.#save();
		return true;
	}

	setLook(raw: unknown): boolean {
		if (!obj(raw)) return false;
		const look = readLook(raw);
		if (JSON.stringify(look) === JSON.stringify(this.#look)) return true;
		this.#look = look;
		this.#save();
		return true;
	}

	#save(): void {
		if (!this.file) return;
		// Written aside then renamed: never a half-written file.
		const tmp = `${this.file}.tmp`;
		fs.writeFileSync(tmp, `${JSON.stringify({ look: this.#look, places: Object.fromEntries(this.#places) }, null, "\t")}\n`);
		fs.renameSync(tmp, this.file);
	}
}
