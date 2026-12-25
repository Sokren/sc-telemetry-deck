// SPDX-License-Identifier: MPL-2.0
// Onglets « Ma vue » : vues nommées faites de sections et de cases composées par l'utilisateur, enregistrées
// dans l'appli (une route par vue : /api/v1/views/{id}) et rendues à partir de l'événement « state ». Édition au cadenas : glisser-déposer souris + tactile (événements
// pointer), menu « Ajouter », largeur, taille, renommage. Aucune bibliothèque.

import { tokenRefused } from "./connection-guard.js";
import { deckStyleOf, morph, sectionIcon } from "./deck.js";
import { I18N } from "./i18n.js";
import { renderGauge, stylesFor } from "./gauges.js";
import { shieldsOff } from "./shieldviz.js";
import { headingFollower, headingOf, headingPill } from "./headingviz.js";
import { litState, litWords } from "./instrument-lights.js";
import { moneyText } from "./numbers.js";
import { openExport, openImport, openNewView } from "./share.js";
import { shipCard } from "./shipcard.js";
import { effectsCard } from "./effects.js";
import { gameInfoText, missionCard, perfCard, quantumCard, whoCard } from "./situation.js";
import { applyColors, normalView, setColor } from "./viewcolors.js";
import { THEMES } from "./themes.js";

const MAX_SECTIONS = 20;
const MAX_ITEMS = 40;
const MAX_TITLE = 40;
const MAX_NAME = 32;
const MAX_VIEWS = 10;
const SAVE_DELAY = 400;
const DRAG_THRESHOLD = 6;
const UNLOCK_KEY = "sctd-view-unlocked";
const EMOTES = "player_emotes";
/** Valeurs affichées en jauge (barre), pour le type indiqué dans le menu « Ajouter ». */
/** Réglages d'une nouvelle case morse (mêmes défauts que la touche Morse Code). */
const MORSE_DEFAULT = { light: "flashlight", unitMs: 400, repeat: 1 };
const MAX_MORSE_TEXT = 60;
/** Texte tel qu'envoyé (comme l'appli) : majuscules, sans accents, A–Z / 0–9 / espaces. */
const morseText = (s) =>
	String(s ?? "")
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toUpperCase()
		.replace(/[^A-Z0-9 ]/g, "")
		.replace(/ +/g, " ")
		.trim();
/** Types de case qui acceptent un style (comme l'appli). */
const STYLED_KINDS = ["vital", "instrument", "character_info", "ship_info", "game_info", "ship_function", "action", "emotes"];
/** Types de case de valeur (jauges, chiffre, règle). */
const VALUE_KINDS = ["vital", "instrument", "character_info", "ship_info", "game_info"];
/** Cases d'information en texte (pas de jauge). */
const INFO_KINDS = ["character_info", "ship_info", "game_info"];
/** Encarts (comme l'appli) : sans nom modifiable, jamais plus petits que 1×, 2× à l'ajout. */
const CARD_KINDS = ["ship_card", "quantum_card", "who_card", "mission_card", "perf_card", "effects_card", "emote_favorites"];
/** Encarts du build 13273298 et leur dessin. */
const CARDS = { quantum_card: quantumCard, who_card: whoCard, mission_card: missionCard, perf_card: perfCard, effects_card: effectsCard };
/** Nom libre : `base`, sinon « base 2 », « base 3 »… (coupé pour tenir en 32 caractères). */
export function uniqueName(base, names) {
	const taken = new Set(names);
	if (!taken.has(base)) return base;
	for (let n = 2; ; n++) {
		const suffix = ` ${n}`;
		const name = [...base].slice(0, MAX_NAME - suffix.length).join("").trimEnd() + suffix;
		if (!taken.has(name)) return name;
	}
}
/**
 * Name of a copy: « Ship (copy) », then « Ship (copy 2) »…; a copy of a copy keeps one mention only.
 * @param {string} word « copie », « copy »
 */
export function copyName(name, word, names) {
	const taken = new Set(names);
	const base = [...name.replace(/ \((?:copie|copy)(?: \d+)?\)$/, "")];
	for (let n = 1; ; n++) {
		const suffix = ` (${word}${n > 1 ? ` ${n}` : ""})`;
		const copy = base.slice(0, MAX_NAME - suffix.length).join("").trimEnd() + suffix;
		if (!taken.has(copy)) return copy;
	}
}
/** Actions toujours en rouge (autodestruction, éjection), quel que soit leur style. */
const RED_ACTIONS = new Set(["v_self_destruct", "v_eject", "v_jettison_volatile_cargo"]);
/** Section haute ou non, clés dans l'ordre de l'appli (id, title, width, tall, items) : copies comparables. */
export function setTall(section, on) {
	const { id, title, width, color, items } = section;
	for (const k of Object.keys(section)) delete section[k];
	Object.assign(section, { id, title, width, ...(on ? { tall: true } : {}), ...(color ? { color } : {}), items });
}
/** Glisser : part de la course à atteindre pour envoyer (relâché avant → rien). */
export const SLIDE_DONE = 0.98;
/** Avancement du curseur (0–1) pour un déplacement `dx` sur une course `max` (px). */
export const slideProgress = (dx, max) => (max > 0 ? Math.min(1, Math.max(0, dx / max)) : 0);
/**
 * Geste d'envoi d'une action : le style choisi (glisser / maintenir), sinon maintenir pour les actions qui l'exigent
 * (éjection), sinon un appui.
 */
export function confirmModeFor(ref, style, holdActions) {
	if (style === "slide" || style === "hold") return style;
	return holdActions?.has(ref) ? "hold" : "press";
}
/** Cases sans nom affiché modifiable (comme l'appli) ; cases jamais plus petites que 1×. */
const NO_LABEL = ["morse", "morse_free", ...CARD_KINDS];
const MIN_SIZE_1 = ["annunciators", ...CARD_KINDS];
const MAX_LABEL = 24;
/**
 * Largeur d'une case en emplacements (`size` compté en cases 1× : un emplacement = 0.25). Une section pleine largeur
 * ou deux tiers en a 16, une demi-section ou un tiers 8 ; le bouton fait le tour des largeurs possibles dans la section.
 */
export const sizeSlots = (size) => Math.round(size * 4);
/** Emplacements d'une ligne : 16 en pleine largeur, 8 en demi ou tiers (le bouton affiche toujours des entiers). */
export const sectionSlots = (width) => (width === "full" || width === "two_thirds" ? 16 : 8);
/**
 * Colonne (1 à `slots`) sous l'abscisse `x` d'une grille `{ left, width, gap }` de `slots` colonnes égales.
 * Hors de la grille : première ou dernière colonne.
 */
export function slotAt(x, grid, slots) {
	const step = (grid.width + grid.gap) / slots;
	return Math.min(slots, Math.max(1, Math.floor((x - grid.left) / step) + 1));
}
/** Colonne de départ ramenée à gauche pour que la case (`span` emplacements) tienne dans la ligne ; absente = rien. */
export function fitCol(col, span, slots) {
	if (col === undefined) return undefined;
	return Math.max(1, Math.min(col, slots - Math.min(span, slots) + 1));
}
/**
 * Taille voisine (`dir` = 1 plus grand, -1 plus petit) parmi celles possibles dans la section, ou `undefined` à la
 * borne. Une case plus large que sa section (après un changement de largeur) redescend dans la section.
 */
export function sizeStep(item, section, dir) {
	// Demi et tiers : 8 emplacements (plus étroits dans un tiers).
	const all = sectionSlots(section.width) === 16 ? [0.25, 0.5, 1, 1.5, 2, 3, 4] : [0.25, 0.5, 1, 1.5, 2];
	const list = MIN_SIZE_1.includes(item.kind) ? all.filter((s) => s >= 1) : all;
	return dir > 0 ? list.find((s) => s > item.size) : list.findLast((s) => s < item.size);
}
const sizeClass = (size) => `w${sizeSlots(size)}`;
/** Largeurs de section, de la plus étroite à la plus large. */
const WIDTHS = ["third", "half", "two_thirds", "full"];
/** Largeur voisine (`dir` = 1 plus large, -1 plus étroite), ou `undefined` à la borne. */
export const widthStep = (w, dir) => WIDTHS[WIDTHS.indexOf(w) + dir];
/** Case avec ses clés dans l'ordre enregistré par l'appli (comparaison des copies sans re-rendu inutile). */
const ordered = ({ id, kind, ref, size, col, settings, label, display, color, raw }) => ({
	id,
	kind,
	...(ref !== undefined ? { ref } : {}),
	size,
	...(col !== undefined ? { col } : {}),
	...(settings ? { settings } : {}),
	...(label ? { label } : {}),
	...(display ? { display: orderedDisplay(display) } : {}),
	...(color ? { color } : {}),
	...(raw ? { raw } : {}),
});
/** Réglages d'affichage dans l'ordre de l'appli (`style`, `length`), sans clé vide. */
/** Display settings in the app's order (style, length, keyLook, mode); key look only with the « key » style. */
export function orderedDisplay({ style, length, keyLook, mode }) {
	const d = { ...(style ? { style } : {}), ...(length ? { length } : {}), ...(keyLook && style === "key" ? { keyLook } : {}), ...(mode ? { mode } : {}) };
	return Object.keys(d).length ? d : undefined;
}
/** Address of the key image of an item drawn in the « key » style (same drawing as the Stream Deck key). */
export function keyImagePath(item, lang) {
	// Morse message: its text is the reference.
	const q = new URLSearchParams({ kind: item.kind, ref: item.ref ?? item.settings?.text ?? "" });
	if (item.display?.keyLook) q.set("keyLook", item.display.keyLook);
	if (item.display?.mode) q.set("mode", item.display.mode);
	q.set("lang", lang);
	return `/api/v1/keys/image?${q}`;
}
// ---------- Raw field items (advanced: a schema path read as is, with the player's name, unit and gauge) ----------
const frText = (k) => I18N.fr[k] ?? k;
/** Most raw paths asked at once (same bound as `GET /api/v1/raw`). */
const MAX_RAW_PATHS = 40;
const NUMBER_TYPES = new Set(["double", "float", "int32", "int64", "uint32", "uint64", "sint32", "sint64", "fixed32", "fixed64", "sfixed32", "sfixed64"]);

/** A `Gauge` message of the game (`current` / `max`). */
const isGaugeValue = (v) => v !== null && typeof v === "object" && typeof v.current === "number";

/**
 * Text of a raw value: number in the page's language, enum by its name, yes / no, a `Gauge` message by its current
 * value; « — » when not there (section or parent missing), a message when the schema no longer has the field.
 */
export function rawText(v, item, t = frText, lang = "fr") {
	if (v?.state === "unknown") return t("rawUnknown");
	if (v?.state !== "ok") return "—";
	const x = isGaugeValue(v.value) ? v.value.current : v.value;
	let text;
	if (typeof x === "number") text = x.toLocaleString(lang, { maximumFractionDigits: 2 });
	else if (typeof x === "boolean") text = x ? t("yes") : t("no");
	else if (typeof x === "string") text = x;
	else text = "{…}";
	const unit = item.raw?.unit;
	return unit ? `${text} ${unit}` : text;
}

/** Gauge fill 0..1 (bounded), or null: text item, value not there, no maximum, empty range. */
export function rawGauge(v, item) {
	const r = item.raw;
	if (r?.display !== "gauge" || v?.state !== "ok") return null;
	const gauge = isGaugeValue(v.value);
	const x = gauge ? v.value.current : v.value;
	if (typeof x !== "number") return null;
	const min = r.min ?? 0;
	const max = r.max === "field" ? (gauge && typeof v.value.max === "number" ? v.value.max : null) : (r.max ?? 100);
	if (max === null || !(max > min)) return null;
	return Math.min(1, Math.max(0, (x - min) / (max - min)));
}

/** How a schema field can be shown, or null (lists, maps and other messages are not offered). */
export function rawKind(field) {
	if (field.repeated || field.map) return null;
	if (field.kind === "message") {
		const names = new Set((field.fields ?? []).map((f) => f.name));
		return names.has("current") && names.has("max") ? "gauge" : null;
	}
	if (field.kind === "enum" || field.type === "bool" || field.type === "string") return "text";
	return NUMBER_TYPES.has(field.type) ? "number" : null;
}

/** Fields that can go in a raw item (schema tree of `GET /api/v1/debug`), the new ones of the last scan first. */
export function rawFieldList(tree, newPaths = []) {
	const fresh = new Set(newPaths);
	const out = [];
	const walk = (fields, prefix) => {
		for (const f of fields ?? []) {
			const path = prefix ? `${prefix}.${f.name}` : f.name;
			const kind = rawKind(f);
			if (kind) out.push({ path, kind, type: f.type, isNew: fresh.has(path) });
			else if (f.kind === "message" && !f.repeated && !f.map) walk(f.fields, path);
		}
	};
	walk(tree, "");
	return out.sort((a, b) => Number(b.isNew) - Number(a.isNew) || a.path.localeCompare(b.path));
}

/** Paths the raw items of a view read, once each (at most what the app answers in one call). */
export function rawViewPaths(view) {
	const paths = new Set();
	for (const s of view?.sections ?? []) for (const i of s.items) if (i.kind === "raw" && i.ref) paths.add(i.ref);
	return [...paths].slice(0, MAX_RAW_PATHS);
}

const RAW_KIND_KEYS = { gauge: "rawKindGauge", number: "rawKindNumber", text: "rawKindText" };
/** 📡 Ghost signal option of this device (⚙ Options › System › Advanced): raw field items in « Add ». */
const GHOST_KEY = "sctd-ghost";
const KEY_KINDS = ["ship_function", "vital", "action", "morse"];
const GAUGES = ["health", "oxygen", "hunger", "thirst", "body_temperature", "shields", "shield_front", "shield_back", "shield_left", "shield_right", "hull", "decoys", "noise", "weapons_ready", "hydrogen", "quantum"];

const el = (tag, cls, text) => {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text !== undefined) e.textContent = text;
	return e;
};
const button = (cls, text, title) => {
	const b = el("button", cls, text);
	b.type = "button";
	if (title) {
		b.title = title;
		b.setAttribute("aria-label", title);
	}
	return b;
};

/**
 * @param {object} ctx
 * @param {(key: string) => string} ctx.t
 * @param {() => string} ctx.token
 * @param {() => string} ctx.lang langue de la page (nom par défaut figé à la première écriture)
 * @param {(views: {id: string, name: string}[]) => void} ctx.onViewsChanged liste à jour (onglets)
 * @param {() => void} ctx.onMissing la vue affichée n'existe plus (supprimée ailleurs)
 * @param {(item: object) => HTMLElement} ctx.card carte (constante, instrument) commune aux onglets
 * @param {(id: string, el: HTMLElement, mode?: "on" | "off") => void} ctx.pressFunction
 * @param {(name: string, el: HTMLElement, held?: boolean) => void} ctx.triggerAction
 * @param {(body: object, el: HTMLElement) => void} ctx.morse envoie un message morse (ou arrête celui en cours)
 * @param {(text: string) => void} ctx.showMessage
 * @param {() => void} ctx.showRefused the page's token is refused (401, or 403 pc_only): asks to scan the QR code again
 * @param {{ get(k: string): string | null, set(k: string, v: string): void }} ctx.storage
 * @param {(id: string) => void} ctx.openView ouvre l'onglet d'une vue (après un import)
 * @param {object} [ctx.deck] static/deck.js, which draws the parts of the Character, Quick Commands and RPG sheet tabs
 * @param {(tab: string) => Promise<object | null>} [ctx.tabView] a default tab written as a view (start of an edit)
 * @param {() => object | null} [ctx.instrumentView] the Instrument panel tab as a view, once loaded
 * @param {(tab: string) => object | null} [ctx.tabDrawnAsView] a default tab that is always a view: its original (`null`: another
 *   tab, or not loaded yet)
 * @param {(tab: string | null) => void} [ctx.onTabEdit] a default tab is open for editing (`null`: closed unchanged)
 */
export function createView(ctx) {
	const { t } = ctx;
	// `ctx.fixed` : vue intégrée (onglet Instrument de bord) — une seule vue fournie par `setFixedView`, toujours
	// verrouillée : pas de cadenas, pas d'édition, pas d'enregistrement.
	const fixed = ctx.fixed === true;
	const root = ctx.root ?? document.getElementById("myview");
	const lockBtn = fixed ? null : document.getElementById("view-lock");
	/** Default tab shown (`character`…), or none: the padlock opens it for editing too. */
	let tab = null;
	/** Default tabs changed by the player (last list received). */
	let tabs = [];
	/** A default tab open for editing with nothing changed yet: never saved, closed with the padlock. */
	let draft = false;
	/** « Colours » panel open under the view's name. */
	let colorsOpen = false;
	/** Toutes les vues (dernière liste reçue, avec la vue affichée telle qu'éditée ici). */
	let views = null;
	let currentId = null;
	/** Vue affichée (copie éditée localement). */
	let view = null;
	let state = null;
	let actionGroups = [];
	let unlocked = !fixed && ctx.storage.get(UNLOCK_KEY) === "1";
	let visible = false;
	let saveTimer;
	let drag = null;
	/** Cases affichées : id → mise à jour à partir de `state`. */
	let updaters = new Map();

	// ---------- Libellés ----------
	const fmt = (key, ...args) => args.reduce((s, a, i) => s.replace(`{${i}}`, a), t(key));
	const INFO = {
		character_info: {
			position: "infoPosition",
			role: "infoRole",
			seat: "infoSeat",
			player_name: "infoPlayerName",
			mode: "infoMode",
			location: "infoLocation",
			jurisdiction: "infoJurisdiction",
			armistice: "armistice",
			crime_stat: "crimeStat",
			mission: "missionTitle",
			mission_objective: "infoMissionObjective",
			mission_progress: "infoMissionProgress",
		},
		ship_info: {
			name: "infoShipName",
			master_mode: "infoMasterMode",
			landed: "infoLanded",
			boost: "infoBoost",
			qt_state: "qtTitle",
			qt_destination: "infoQtDestination",
			qt_eta: "qtEta",
			qt_distance: "qtDistance",
			qt_calibration: "qtCalibration",
		},
		game_info: {
			state: "infoGameState",
			fps: "perfFps",
			frame_time: "infoFrameTime",
			gpu: "infoGpu",
			vram: "perfVram",
			ping: "perfPing",
			packet_loss: "infoPacketLoss",
			server_fps: "infoServerFps",
			shard: "perfShard",
		},
	};
	const CARD_TITLES = { ship_card: "shipCard", quantum_card: "navTitle", who_card: "whoCard", mission_card: "missionTitle", perf_card: "perfTitle", effects_card: "fxTitle", emote_favorites: "deckFavorites" };
	function actionLabel(name) {
		for (const g of actionGroups) for (const a of g.actions) if (a.name === name) return a.label;
		return name;
	}
	/** Nom affiché : celui choisi par le joueur (⚙), sinon celui du jeu. */
	const shownLabel = (item) => item.label ?? labelOf(item);
	function labelOf(item) {
		switch (item.kind) {
			case "vital":
				return state?.vitals.find((v) => v.id === item.ref)?.label ?? item.ref;
			case "instrument":
				return state?.shipStatus.instruments.find((i) => i.id === item.ref)?.label ?? item.ref;
			case "ship_function":
				return state?.ship.find((f) => f.id === item.ref)?.label ?? item.ref;
			case "annunciators":
				return t("warningLights");
			case "ship_card":
			case "quantum_card":
			case "who_card":
			case "mission_card":
			case "perf_card":
			case "effects_card":
			case "emote_favorites":
				return t(CARD_TITLES[item.kind]);
			case "emotes":
				return t("deckEmotes");
			case "action":
				return item.display?.mode === "charged" ? t("deckPingCharged") : actionLabel(item.ref);
			case "morse":
				return morseText(item.settings?.text) || t("morseMessage");
			case "morse_free":
				return t("morseFree");
			case "raw":
				return item.ref?.split(".").pop() ?? t("rawTag");
			default:
				return t(INFO[item.kind][item.ref]);
		}
	}

	const lightLabel = (light) => (light === "auto" ? t("morseLightAuto") : light === "ship_lights" ? t("morseLightShip") : t("morseLightFlashlight"));
	const freeKey = (id) => `sctd-morse-free-${id}`;
	/** `auto`: the ship lights when seated in a ship, the flashlight otherwise. */
	const morseLightNow = (s) => (s.light === "auto" ? (state?.shipStatus?.available ? "ship_lights" : "flashlight") : s.light);
	/** Réglages envoyés à l'appli (sans le texte enregistré). */
	const morseBody = (s, text) => ({ text, light: morseLightNow(s), unitMs: s.unitMs, repeat: s.repeat });

	/** Lettre en cours d'envoi, son code (signe allumé en surbrillance) et le tour si répété ; caché hors envoi. */
	const morseNow = () => el("div", "vmorse-now");
	const showMorseNow = (box, p) => {
		box.hidden = !p;
		if (!p) return;
		const letter = el("b", "vmorse-letter", p.wordGap ? "␣" : p.letter);
		const code = el("span", "vmorse-code");
		if (!p.wordGap)
			[...p.code].forEach((c, i) => code.append(el("span", i === p.sign ? "lit" : "", c === "." ? "·" : "−")));
		box.replaceChildren(letter, code);
		if (p.rounds > 1) box.append(el("span", "vmorse-round", `${p.round}/${p.rounds}`));
	};

	// ---------- Rendu des cases ----------
	function infoText(item) {
		if (!state) return "—";
		if (item.kind === "game_info") return gameInfoText(state, item.ref, t);
		if (item.kind === "character_info") {
			const c = state.character;
			if (!c.available) return "—";
			const m = c.mission;
			switch (item.ref) {
				case "position":
					return c.locomotionLabel;
				case "role":
					return c.crewRoleLabel;
				case "seat":
					return c.seat ?? "—";
				case "player_name":
					return c.playerName ?? "—";
				case "mode":
					return c.modeLabel;
				case "location":
					// Les deux niveaux les plus précis (« Hurston › Lorville ») : le chemin complet ne tient pas.
					return c.location.slice(-2).join(" › ") || "—";
				case "jurisdiction":
					return c.jurisdiction ?? "—";
				case "armistice":
					return c.armistice === null ? "—" : c.armistice ? t("yes") : t("no");
				case "crime_stat":
					return c.crimeStat === null ? "—" : String(c.crimeStat);
				case "mission":
					return m?.title ?? "—";
				case "mission_objective":
					return m?.objective ?? "—";
				case "mission_progress":
					return m?.total ? `${m.done} / ${m.total}` : "—";
			}
			return "—";
		}
		const s = state.shipStatus;
		if (!s.available) return "—";
		const q = s.quantum;
		switch (item.ref) {
			case "name":
				return s.name ?? "—";
			case "master_mode":
				return s.masterModeLabel;
			case "landed":
				return s.landed === null ? "—" : s.landed ? t("landed") : t("flying");
			case "qt_state":
				return q?.label ?? "—";
			case "qt_destination":
				return q?.destination ?? "—";
			case "qt_eta":
				return q?.etaText ?? "—";
			case "qt_distance":
				return q?.distanceText ?? "—";
			case "qt_calibration":
				return q ? `${Math.floor(q.calibration + 1e-6)} %` : "—";
		}
		return "—";
	}

	/** Couleur d'une info : CrimeStat en rouge au-dessus de 0, zone d'armistice en vert. */
	function infoLevel(item) {
		const c = state?.character;
		if (item.kind !== "character_info" || !c?.available) return "none";
		if (item.ref === "crime_stat") return c.crimeStat > 0 ? "bad" : "none";
		if (item.ref === "armistice") return c.armistice ? "ok" : "none";
		return "none";
	}

	/**
	 * Heading drawn with another item on the Instrument panel tab or in the Character HUD look, when the look chosen in ⚙ Options is one of the looks given:
	 * the look, the heading (instrument text) and the letter for west.
	 */
	function headingData(...looks) {
		// The Xeneon Edge view already has its heading tape: its ring stays as large as in the other looks.
		const drawn = (view?.look === "deck" && !isXeneon()) || (view?.look === "instrument" && (fixed || view.tab || view.sections.some(isLaid)));
		const look = drawn ? ctx.headingLook?.() : undefined;
		if (!looks.includes(look)) return {};
		const h = state?.shipStatus?.instruments.find((x) => x.id === "heading");
		return { headingLook: look, heading: h?.text ?? "—", west: t("compassWest") };
	}

	/** Donnée affichée par une case de valeur (constante, instrument, info perso / vaisseau). */
	function itemData(item) {
		if (INFO_KINDS.includes(item.kind)) return { label: shownLabel(item), text: infoText(item), unit: "", level: infoLevel(item) };
		const list = item.kind === "vital" ? state?.vitals : state?.shipStatus.instruments;
		const found = list?.find((x) => x.id === item.ref);
		if (!found) return { label: shownLabel(item), text: "—", unit: "", level: "none" };
		// Solde : échelle choisie (tous les chiffres, milliers, millions), sinon le texte compact de l'appli. Mis en forme
		// dans la langue de la page, comme les textes de l'appli : le format des nombres choisi s'applique ensuite.
		const text = (found.amount !== undefined && moneyText(found.amount, item.display?.length, ctx.lang())) || found.text;
		// Shields: the faces too, for the shield styles (ring, notches).
		const shields = item.kind === "instrument" && item.ref === "shields" ? { shields: state.shipStatus.shields ?? null, shieldsOff: shieldsOff(state.shipStatus, state.ship), downText: t("shieldsDown"), offText: t("shieldsOff"), hologram: ctx.hologram?.(state) ?? null, openHologram: ctx.openHologram, hologramText: t("holoOpen"), ...headingData("compass", "arc") } : {};
		const capText = typeof found.cap === "number" ? { capText: fmt("deckCap", `${Math.floor(found.cap)} %`) } : {};
		return { ...found, text, label: item.label ?? found.label, ...capText, ...shields, ...(item.ref === "heading" ? { west: t("compassWest") } : {}) };
	}

	/** Case de valeur dans son style (jauge construite une fois puis mise à jour sur place), sinon carte. */
	function valueContent(item, box) {
		let gauge = null;
		const update = () => {
			const data = itemData(item);
			const style = item.display?.style;
			if (style && !gauge) {
				gauge = renderGauge(style, data, item.size);
				if (gauge) box.replaceChildren(gauge.el);
			}
			if (gauge) return gauge.update(data);
			box.replaceChildren(ctx.card(data));
		};
		return { box, update };
	}

	/** Aperçu d'un style de bouton dans le menu ⚙ (carte, interrupteur, glisser, maintenir). */
	function controlPreview(style, item) {
		const label = shownLabel(item);
		if (style === "switch") {
			const words = litWords(state?.ship.find((x) => x.id === item.ref));
			const sw = el("div", "vswitch");
			sw.dataset.state = "off";
			sw.append(el("span", "vsw-knob"), el("span", "vsw-off", words?.off ?? "OFF"), el("span", "vsw-on", words?.on ?? "ON"));
			return sw;
		}
		if (style === "slide") {
			const s = el("div", "vslide");
			s.append(el("span", "vslide-knob", "›››"), el("span", "vslide-text", label));
			return s;
		}
		if (style === "hold") return el("div", "card function vhold-prev", `⏱ ${label}`);
		if (style === "key") return el("div", "card function vkey-prev", `▣ ${label}`);
		if (item.kind === "morse") return el("div", "card function", `📡 ${label}`);
		return el("div", "card function", label);
	}

	/** Interrupteur : côté « off » | côté « on », curseur sur l'état lu ; un appui envoie l'autre état. */
	function switchContent(item, box) {
		const sw = button("vswitch");
		const knob = el("span", "vsw-knob");
		const off = el("span", "vsw-off");
		const on = el("span", "vsw-on");
		const label = el("span", "vsw-label");
		sw.append(knob, off, on, label, el("span", "flash"));
		sw.addEventListener("click", () => {
			if (!unlocked && sw.dataset.readonly !== "1") ctx.pressFunction(item.ref, sw, item.display?.mode);
		});
		box.append(sw);
		const update = () => {
			const f = state?.ship.find((x) => x.id === item.ref);
			const st = litState(f);
			const words = litWords(f);
			// Pendant un mouvement (train qui sort…), le curseur va déjà vers l'état visé.
			const side = st === "on" || st === "moving-on" ? "on" : st === "off" || st === "moving-off" ? "off" : "unknown";
			sw.dataset.state = side;
			sw.dataset.readonly = f?.readOnly ? "1" : "";
			sw.classList.toggle("danger", !!f?.danger);
			sw.classList.toggle("moving", st === "moving-on" || st === "moving-off");
			off.textContent = words?.off ?? "—";
			on.textContent = words?.on ?? "—";
			label.textContent = item.label ?? f?.label ?? labelOf(item);
			sw.title = f?.readOnly ? t("readOnlyFunction") : "";
		};
		return { box, update };
	}

	/** Glisser pour envoyer : le curseur doit aller au bout ; relâché avant, il revient sans rien envoyer. */
	function slideContent(item, box) {
		const s = el("div", `vslide${RED_ACTIONS.has(item.ref) ? " red" : ""}`);
		s.setAttribute("role", "button");
		s.tabIndex = 0;
		const knob = el("span", "vslide-knob", "›››");
		const text = el("span", "vslide-text");
		s.append(knob, text, el("span", "flash"));
		box.append(s);
		let x0 = null;
		const course = () => s.clientWidth - knob.offsetWidth - 6;
		const reset = () => {
			x0 = null;
			s.classList.remove("sliding");
			knob.style.removeProperty("transform");
		};
		knob.addEventListener("pointerdown", (e) => {
			if (unlocked || e.button !== 0) return;
			e.preventDefault();
			e.stopPropagation();
			x0 = e.clientX;
			s.classList.add("sliding");
			knob.setPointerCapture?.(e.pointerId);
		});
		knob.addEventListener("pointermove", (e) => {
			if (x0 === null) return;
			// Échelle de la page (vue mise à l'échelle) : distance mesurée en px de la case.
			const scale = s.getBoundingClientRect().width / (s.offsetWidth || 1) || 1;
			const max = course();
			const p = slideProgress((e.clientX - x0) / scale, max);
			knob.style.transform = `translateX(${p * max}px)`;
			if (p >= SLIDE_DONE) {
				reset();
				ctx.triggerAction(item.ref, s);
			}
		});
		for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) knob.addEventListener(type, reset);
		const update = () => {
			text.textContent = fmt("slideToSend", shownLabel(item));
		};
		return { box, update };
	}

	/** Raw field: the player's name, the value read by path (polled each second), « raw » tag and dashed border. */
	function rawContent(item, box) {
		const update = () => {
			const v = rawValues.get(item.ref);
			const g = rawGauge(v, item);
			const c = ctx.card({ label: shownLabel(item), text: rawText(v, item, t, ctx.lang()), level: v?.state === "unknown" ? "warn" : "none", ...(g !== null ? { percent: g * 100 } : {}) });
			c.classList.add("vraw");
			c.append(el("span", "vraw-tag", t("rawTag")));
			box.replaceChildren(c);
		};
		return { box, update };
	}

	/** Last raw values read (path → value), for the raw items of the view shown. */
	let rawValues = new Map();
	let rawBusy = false;
	/** Asks the app for the raw paths of the view shown: only while it is visible and has raw items. */
	async function pollRaw() {
		const paths = rawViewPaths(view);
		if (!visible || !paths.length || rawBusy || document.hidden) return;
		rawBusy = true;
		try {
			const r = await api(`/api/v1/raw?${paths.map((p) => `path=${encodeURIComponent(p)}`).join("&")}`);
			if (!r.ok) return;
			rawValues = new Map(Object.entries((await r.json()).values ?? {}));
			for (const s of view?.sections ?? []) for (const i of s.items) if (i.kind === "raw") updaters.get(i.id)?.();
		} catch {
			/* app stopped: the next round asks again */
		} finally {
			rawBusy = false;
		}
	}
	if (!fixed) setInterval(pollRaw, 1000);

	/** Voyant boost : gris au repos, allumé quand on boost (`instruments.boost.engaged`). */
	function boostContent(item, box) {
		const card = el("div", "card vboost");
		box.append(card);
		const update = () => {
			const s = state?.shipStatus;
			card.textContent = item.label ?? t("boostLight");
			card.dataset.state = !s?.available ? "unknown" : s.boostEngaged ? "on" : "off";
		};
		return { box, update };
	}

	/** What the key image shows: redrawn (asked to the app) only when it changes. */
	function keySignature(item) {
		if (item.kind === "ship_function") {
			const f = state?.ship.find((x) => x.id === item.ref);
			return `${f?.state}|${!!f?.danger}`;
		}
		if (item.kind === "vital") {
			const v = state?.vitals.find((x) => x.id === item.ref);
			return `${v?.text}|${v?.level}`;
		}
		if (item.kind === "morse") {
			const m = state?.morse;
			return m?.playing ? `${m.text}|${m.progress?.letter}|${m.progress?.sign}|${m.progress?.wordGap}` : "idle";
		}
		return "";
	}

	/** « Key » style: the Stream Deck key drawing (from the app), pressed like the other buttons. */
	function keyContent(item, box) {
		const b = button("vkey");
		const img = el("img");
		img.alt = "";
		b.append(img, el("span", "flash"));
		if (item.kind === "ship_function")
			b.addEventListener("click", () => {
				if (!unlocked && b.dataset.readonly !== "1") ctx.pressFunction(item.ref, b, item.display?.mode);
			});
		else if (item.kind === "action" && confirmModeFor(item.ref, undefined, ctx.holdActions) === "hold") {
			b.classList.add("hold-action");
			b.title = item.ref === "v_eject" ? t("holdToEject") : t("holdToSend");
			ctx.holdToPress(b, () => ctx.triggerAction(item.ref, b, true), () => !unlocked);
		} else if (item.kind === "action")
			b.addEventListener("click", () => {
				if (!unlocked) ctx.triggerAction(item.ref, b);
			});
		else if (item.kind === "morse")
			b.addEventListener("click", () => {
				if (!unlocked) ctx.morse(morseBody(item.settings, item.settings.text), b);
			});
		else b.classList.add("vkey-value");
		box.append(b);
		let want = null;
		let shown = null;
		let busy = false;
		const refresh = async () => {
			if (busy) return;
			busy = true;
			while (want !== shown) {
				const asked = want;
				try {
					const r = await api(keyImagePath(item, ctx.lang()));
					if (r.ok) img.src = (await r.json()).image;
				} catch {
					/* app stopped: the next update asks again */
				}
				shown = asked;
			}
			busy = false;
		};
		const update = () => {
			const f = item.kind === "ship_function" ? state?.ship.find((x) => x.id === item.ref) : undefined;
			b.dataset.readonly = f?.readOnly ? "1" : "";
			b.setAttribute("aria-label", shownLabel(item));
			want = `${ctx.lang()}|${JSON.stringify(item.display ?? {})}|${keySignature(item)}`;
			refresh();
		};
		return { box, update };
	}

	/** What static/deck.js needs to draw an item: the player's own name (or none), the game's, and the value. */
	const deckData = (item) => ({ ...(VALUE_KINDS.includes(item.kind) ? itemData(item) : { text: "" }), label: item.label, name: labelOf(item) });
	/** Items drawn by static/deck.js in the view shown: drawn again when a command of theirs changes. */
	let deckUpdaters = new Set();
	const deckWake = ctx.deck?.attach(root, {
		redraw: () => {
			for (const update of deckUpdaters) update();
		},
		warn: ctx.showMessage,
		morseItem: (id) => view?.sections.flatMap((s) => s.items).find((i) => i.id === id),
		enabled: () => !unlocked,
	});
	/** Part of the Character, Quick Commands or RPG sheet tab, kept in place between updates (pressed key, focus, trace). */
	function deckContent(item, box, style) {
		box.classList.add("dt-look", `dt-s-${style}`);
		box.append(el("div", "dt-item"));
		const update = () => {
			const next = el("div", "dt-item");
			next.innerHTML = ctx.deck.item(item, style, deckData(item));
			morph(box.firstElementChild, next);
			if (style === "pulse") deckWake();
		};
		deckUpdaters.add(update);
		return { box, update };
	}

	/**
	 * Section of the Instrument panel tab that kept its items, sizes and columns: it gets that tab's own layout
	 * (`tab-laid` in style.css). Moved or resized, it follows the sizes chosen by the player.
	 */
	function isLaid(section) {
		if (fixed) return true;
		if (unlocked || view?.look !== "instrument") return false;
		const shape = (s) => JSON.stringify([s.id, s.items.map((i) => [i.id, i.kind, i.ref, i.size, i.col, i.display?.style])]);
		const mine = shape(section);
		return (ctx.instrumentView?.() ?? []).some((v) => v.sections.some((s) => shape(s) === mine));
	}

	/** Contenu d'une case et sa fonction de mise à jour. */
	function itemContent(item) {
		const box = el("div", "vcontent");
		const deckStyle = ctx.deck ? deckStyleOf(item, view?.look) : null;
		if (deckStyle) return deckContent(item, box, deckStyle);
		if (item.display?.style === "key" && KEY_KINDS.includes(item.kind)) return keyContent(item, box);
		switch (item.kind) {
			case "raw":
				return rawContent(item, box);
			case "ship_info":
				if (item.ref === "boost") return boostContent(item, box);
				return valueContent(item, box);
			case "vital":
			case "instrument":
			case "character_info":
			case "game_info":
				return valueContent(item, box);
			case "ship_card": {
				const update = () => box.replaceChildren(shipCard(state, item.size >= 2 ? 2 : 1, t));
				return { box, update };
			}
			case "quantum_card":
			case "who_card":
			case "mission_card":
			case "perf_card":
			case "effects_card": {
				const update = () => box.replaceChildren(CARDS[item.kind](state, t));
				return { box, update };
			}
			case "annunciators": {
				const card = el("div", "card");
				const lights = el("div", "lights");
				const title = el("div", "label");
				card.append(title, lights);
				box.append(card);
				const update = () => {
					title.textContent = shownLabel(item);
					const list = state?.shipStatus.annunciators ?? [];
					lights.replaceChildren(
						...list.map((a) => {
							const s = el("span", `light light-${a.state}${a.flashing ? " flashing" : ""}`, a.label);
							return s;
						}),
					);
				};
				return { box, update };
			}
			case "ship_function": {
				if (item.display?.style === "switch") return switchContent(item, box);
				const b = button("card function");
				b.append(el("div", "label"), el("div", "value"), el("span", "flash"));
				// Only turns on / only turns off: « ON » / « OFF » badge, like the key drawing.
				if (item.display?.mode) b.append(el("span", `vonly vonly-${item.display.mode}`, item.display.mode === "on" ? "ON" : "OFF"));
				b.addEventListener("click", () => {
					if (!unlocked && b.dataset.readonly !== "1") ctx.pressFunction(item.ref, b, item.display?.mode);
				});
				box.append(b);
				const update = () => {
					const f = state?.ship.find((x) => x.id === item.ref);
					b.dataset.readonly = f?.readOnly ? "1" : "";
					b.classList.toggle("danger", !!f?.danger);
					b.title = f?.readOnly ? t("readOnlyFunction") : "";
					b.querySelector(".label").textContent = item.label ?? f?.label ?? labelOf(item);
					b.querySelector(".value").textContent = f?.word ?? "—";
					b.dataset.state = litState(f);
				};
				return { box, update };
			}
			case "action": {
				const mode = confirmModeFor(item.ref, item.display?.style, ctx.holdActions);
				if (mode === "slide") return slideContent(item, box);
				const b = button(`card function emote${RED_ACTIONS.has(item.ref) ? " red" : ""}`);
				const hold = mode === "hold";
				b.append(el("div", "label"), ...(hold ? [el("div", "vhold-hint", t("holdHint"))] : []), el("span", "flash"));
				b.addEventListener("click", () => {
					if (!unlocked && !hold) ctx.triggerAction(item.ref, b);
				});
				// Éjection : rester appuyé (anneau rouge) ; en édition, la case se déplace normalement.
				if (hold) {
					b.classList.add("hold-action");
					b.title = item.ref === "v_eject" ? t("holdToEject") : t("holdToSend");
					ctx.holdToPress(b, () => ctx.triggerAction(item.ref, b, true), () => !unlocked);
				}
				box.append(b);
				const update = () => (b.querySelector(".label").textContent = shownLabel(item));
				return { box, update };
			}
			case "morse": {
				const b = button("card function morse");
				const now = morseNow();
				b.append(el("div", "label"), el("div", "value"), now, el("span", "flash"));
				b.addEventListener("click", () => {
					if (!unlocked) ctx.morse(morseBody(item.settings, item.settings.text), b);
				});
				box.append(b);
				const update = () => {
					const s = item.settings;
					const text = morseText(s.text);
					b.querySelector(".label").textContent = `📡 ${text || "—"}`;
					b.querySelector(".value").textContent = lightLabel(s.light);
					const m = state?.morse;
					const mine = !!m?.playing && m.text === text && (s.light === "auto" || m.light === s.light);
					b.dataset.state = mine ? "on" : "idle";
					// Pendant l'envoi, la lettre et son code remplacent le nom de la lumière.
					showMorseNow(now, mine ? m.progress : null);
					b.querySelector(".value").hidden = mine && !!m.progress;
				};
				return { box, update };
			}
			case "morse_free": {
				const card = el("div", "card morse-free");
				const input = el("input", "vmorse-input");
				input.maxLength = MAX_MORSE_TEXT;
				input.placeholder = t("morseFreePlaceholder");
				input.setAttribute("aria-label", t("morseFree"));
				input.value = ctx.storage.get(freeKey(item.id)) ?? "";
				// En édition, la case sert de poignée de déplacement.
				input.disabled = unlocked;
				input.addEventListener("input", () => ctx.storage.set(freeKey(item.id), input.value));
				const send = button("vmorse-send", "▶", t("morseSend"));
				send.append(el("span", "flash"));
				const go = () => {
					if (!unlocked) ctx.morse(morseBody(item.settings, input.value), send);
				};
				send.addEventListener("click", go);
				input.addEventListener("keydown", (e) => e.key === "Enter" && go());
				const light = button("vmorse-light", "", t("morseLightSwitch"));
				light.addEventListener("click", () => {
					item.settings.light = morseLightNow(item.settings) === "ship_lights" ? "flashlight" : "ship_lights";
					update();
					scheduleSave();
				});
				const row = el("div", "vmorse-row");
				row.append(input, send);
				const now = morseNow();
				card.append(el("div", "label", `📡 ${t("morseFree")}`), now, row, light);
				box.append(card);
				const update = () => {
					light.textContent = `${lightLabel(item.settings.light)} ⇄`;
					const playing = !!state?.morse?.playing;
					send.firstChild.textContent = playing ? "■" : "▶";
					card.classList.toggle("playing", playing);
					showMorseNow(now, playing ? state.morse.progress : null);
				};
				return { box, update };
			}
		}
		return { box, update: () => {} };
	}

	/** Réglages d'une case morse (texte pour un message enregistré, lumière, vitesse, répétitions). */
	function editMorse(item) {
		const s = item.settings;
		const dlg = el("dialog", "vmorse-dlg");
		dlg.append(el("h2", "", item.kind === "morse" ? t("morseMessage") : t("morseFree")));
		const field = (label, input) => {
			const row = el("label", "vmorse-field");
			row.append(el("span", "", label), input);
			return row;
		};
		const text = el("input");
		text.maxLength = MAX_MORSE_TEXT;
		text.value = s.text ?? "";
		const light = el("select");
		for (const v of ["auto", "flashlight", "ship_lights"]) {
			const o = el("option", "", lightLabel(v));
			o.value = v;
			o.selected = s.light === v;
			light.append(o);
		}
		const number = (value, min, max, step) => {
			const n = el("input");
			n.type = "number";
			Object.assign(n, { min, max, step, value });
			return n;
		};
		const unit = number(s.unitMs, 100, 2000, 50);
		const repeat = number(s.repeat, 1, 10, 1);
		if (item.kind === "morse") dlg.append(field(t("morseText"), text));
		dlg.append(field(t("morseLight"), light), field(t("morseDot"), unit), field(t("morseRepeat"), repeat), el("p", "hint", t("morseHelp")));
		const error = el("p", "lan-notice");
		error.hidden = true;
		const foot = el("div", "lan-foot");
		const cancel = button("", t("cancel"));
		cancel.addEventListener("click", () => dlg.close());
		const ok = button("primary", t("ok"));
		const clamp = (v, min, max, d) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d);
		ok.addEventListener("click", () => {
			if (item.kind === "morse" && !morseText(text.value)) {
				error.textContent = t("morseTextInvalid");
				error.hidden = false;
				return;
			}
			item.settings = {
				...(item.kind === "morse" ? { text: text.value.trim() } : {}),
				light: light.value,
				unitMs: clamp(unit.valueAsNumber, 100, 2000, MORSE_DEFAULT.unitMs),
				repeat: clamp(repeat.valueAsNumber, 1, 10, MORSE_DEFAULT.repeat),
			};
			dlg.close();
			changed();
		});
		foot.append(cancel, ok);
		dlg.append(error, foot);
		dlg.addEventListener("close", () => dlg.remove());
		document.body.append(dlg);
		dlg.showModal();
		(item.kind === "morse" ? text : light).focus();
	}

	// ---------- Raw field items (advanced) ----------
	/** 📡 Ghost signal option on this device (⚙ Options › System › Advanced). */
	const rawEnabled = () => !fixed && ctx.storage.get(GHOST_KEY) === "1";
	/** Fields offered (schema of `GET /api/v1/debug`, new ones from `GET /api/v1/schema`); null until loaded. */
	let rawSchema = null;
	async function loadRawFields() {
		rawSchema = { list: [], loading: true };
		let list = null;
		try {
			const [d, s] = await Promise.all([api("/api/v1/debug"), api("/api/v1/schema").catch(() => null)]);
			const tree = d.ok ? (await d.json()).schema : null;
			// Away from the PC the schema state is refused: no « new » mark, every field is still offered.
			const fresh = s?.ok ? ((await s.json()).newPaths ?? []) : [];
			if (Array.isArray(tree)) list = rawFieldList(tree, fresh);
		} catch {
			/* list stays null: « schema not available » */
		}
		rawSchema = { list };
		if (!menu.hidden && menuTab === "raw") renderMenu();
		document.dispatchEvent(new CustomEvent("sctd-raw-fields"));
	}

	/** Pick a field and set it up (name, unit, text or gauge): a new item in `section`, or `item` changed. */
	function editRaw(section, item, path) {
		if (!rawSchema || rawSchema.loading) loadRawFields();
		const r = item?.raw ?? {};
		let chosen = item?.ref ?? path ?? null;
		const dlg = el("dialog", "vmorse-dlg vraw-dlg");
		dlg.append(el("h2", "", t("rawTitle")));
		const search = el("input", "vraw-search");
		search.type = "search";
		search.placeholder = t("search");
		const list = el("select", "vraw-list");
		list.size = 8;
		list.setAttribute("aria-label", t("rawField"));
		const fieldText = el("code", "", chosen ?? "—");
		const valueText = el("span", "vraw-live", "—");
		const kv = el("div", "vraw-kv");
		kv.append(el("span", "", t("rawField")), fieldText, el("span", "", t("rawValue")), valueText);
		const row = (label, input) => {
			const l = el("label", "vmorse-field");
			l.append(el("span", "", label), input);
			return l;
		};
		const name = el("input");
		name.maxLength = MAX_LABEL;
		name.value = item?.label ?? "";
		const unit = el("input");
		unit.maxLength = 8;
		unit.value = r.unit ?? "";
		const radio = (value, text) => {
			const l = el("label", "vraw-radio");
			const i = el("input");
			i.type = "radio";
			i.name = "vraw-display";
			i.value = value;
			i.checked = (r.display ?? "text") === value;
			l.append(i, el("span", "", text));
			return { l, i };
		};
		const asText = radio("text", t("rawShowText"));
		const asGauge = radio("gauge", t("rawShowGauge"));
		const number = (value) => {
			const n = el("input", "vraw-num");
			n.type = "number";
			n.step = "any";
			if (value !== undefined) n.value = String(value);
			return n;
		};
		const min = number(r.min ?? 0);
		const max = number(typeof r.max === "number" ? r.max : 100);
		const fromField = el("input");
		fromField.type = "checkbox";
		const fieldMax = el("label", "vraw-radio");
		fieldMax.append(fromField, el("span", "", t("rawMaxField")));
		asGauge.l.append(min, el("span", "", t("rawTo")), max, fieldMax);
		const help = el("p", "hint", t("rawHelp"));
		const error = el("p", "lan-notice");
		error.hidden = true;

		const kindOf = (p) => rawSchema?.list?.find((f) => f.path === p)?.kind;
		const sync = () => {
			const gauge = kindOf(chosen) === "gauge";
			fieldMax.hidden = !gauge;
			if (!gauge) fromField.checked = false;
			max.disabled = fromField.checked;
			const off = !asGauge.i.checked;
			min.disabled = off;
			if (off) max.disabled = true;
			fromField.disabled = off;
		};
		const fill = () => {
			if (!rawSchema || rawSchema.loading) return list.replaceChildren(el("option", "", t("connecting")));
			if (!rawSchema.list) return list.replaceChildren(el("option", "", t("rawNoSchema")));
			const q = search.value.trim().toLowerCase();
			const shown = rawSchema.list.filter((f) => !q || f.path.includes(q)).slice(0, 300);
			list.replaceChildren(
				...shown.map((f) => {
					const o = el("option", "", `${f.path} · ${t(RAW_KIND_KEYS[f.kind])}${f.isNew ? ` · ${t("rawNew")}` : ""}`);
					o.value = f.path;
					o.selected = f.path === chosen;
					return o;
				}),
			);
		};
		const choose = (p) => {
			const before = chosen;
			chosen = p;
			fieldText.textContent = p ?? "—";
			if (p && (!name.value.trim() || name.value === before?.split(".").pop())) name.value = p.split(".").pop().slice(0, MAX_LABEL);
			// A game gauge: gauge filled by its own max, unless the player already chose otherwise.
			if (p && !item && kindOf(p) === "gauge") {
				asGauge.i.checked = true;
				fromField.checked = true;
			}
			valueText.textContent = "—";
			sync();
			live();
		};
		let liveTimer;
		const live = async () => {
			clearTimeout(liveTimer);
			if (!dlg.isConnected || !chosen) return;
			try {
				const resp = await api(`/api/v1/raw?path=${encodeURIComponent(chosen)}`);
				if (resp.ok) {
					const v = (await resp.json()).values?.[chosen];
					valueText.textContent = `${rawText(v, { raw: { unit: unit.value.trim() } }, t, ctx.lang())} (${t("rawLive")})`;
				}
			} catch {
				/* shown again next second */
			}
			liveTimer = setTimeout(live, 1000);
		};
		search.addEventListener("input", fill);
		list.addEventListener("change", () => choose(list.value));
		for (const i of [asText.i, asGauge.i, fromField]) i.addEventListener("change", sync);
		const onFields = () => {
			fill();
			sync();
		};
		document.addEventListener("sctd-raw-fields", onFields);

		const foot = el("div", "lan-foot");
		const cancel = button("", t("rawCancel"));
		cancel.addEventListener("click", () => dlg.close());
		const ok = button("primary", item ? t("rawSave") : t("rawAdd"));
		const fail = (key) => {
			error.textContent = t(key);
			error.hidden = false;
		};
		ok.addEventListener("click", () => {
			const label = [...name.value.trim()].slice(0, MAX_LABEL).join("").trim();
			if (!chosen) return fail("rawPick");
			if (!label) return name.focus();
			const raw = { display: asGauge.i.checked ? "gauge" : "text" };
			const u = unit.value.trim();
			if (u) raw.unit = u;
			if (raw.display === "gauge") {
				const lo = Number.isFinite(min.valueAsNumber) ? min.valueAsNumber : 0;
				raw.min = lo;
				if (fromField.checked) raw.max = "field";
				else {
					const hi = max.valueAsNumber;
					if (!Number.isFinite(hi) || !(hi > lo)) return fail("rawBadRange");
					raw.max = hi;
				}
			}
			if (item) {
				item.ref = chosen;
				item.label = label;
				item.raw = raw;
				const o = ordered(item);
				for (const k of Object.keys(item)) delete item[k];
				Object.assign(item, o);
			} else if (section.items.length < MAX_ITEMS) section.items.push({ id: newId(), kind: "raw", ref: chosen, size: 1, label, raw });
			dlg.close();
			changed();
			pollRaw();
		});
		foot.append(cancel, ok);
		dlg.append(search, list, kv, row(t("rawName"), name), row(t("rawUnit"), unit), asText.l, asGauge.l, help, error, foot);
		dlg.addEventListener("close", () => {
			clearTimeout(liveTimer);
			document.removeEventListener("sctd-raw-fields", onFields);
			dlg.remove();
		});
		document.body.append(dlg);
		fill();
		if (chosen) choose(chosen);
		else sync();
		dlg.showModal();
		(chosen ? name : search).focus();
	}

	function renderItem(section, item) {
		const wrap = el("div", `vitem ${sizeClass(item.size)}`);
		wrap.dataset.id = item.id;
		// Value shown (vital id…): lets a look color each bar (RPG sheet: health red, oxygen blue…).
		if (item.ref) wrap.dataset.ref = item.ref;
		wrap.dataset.kind = item.kind;
		setColor(wrap, item.color);
		// Colonne de départ : les emplacements d'avant restent vides (placement libre).
		const col = fitCol(item.col, sizeSlots(item.size), sectionSlots(section.width));
		if (col !== undefined) wrap.style.gridColumnStart = String(col);
		const { box, update } = itemContent(item);
		wrap.append(box);
		if (unlocked) {
			const ctl = el("div", "vctl");
			// Largeur : − / nombre d'emplacements pris / + (bouton grisé à la borne).
			const size = el("span", "vsize");
			const step = (dir, text, key) => {
				const to = sizeStep(item, section, dir);
				const b = button("", text, to === undefined ? t(key) : fmt(`${key}To`, sizeSlots(to)));
				b.disabled = to === undefined;
				b.addEventListener("click", () => {
					item.size = to;
					changed();
				});
				return b;
			};
			const count = el("span", "vsize-n", String(sizeSlots(item.size)));
			count.title = fmt("itemSize", sizeSlots(item.size), sectionSlots(section.width));
			size.append(step(-1, "−", "itemSmaller"), count, step(1, "+", "itemBigger"));
			const del = button("", "✕", t("removeItem"));
			del.addEventListener("click", () => {
				section.items = section.items.filter((i) => i !== item);
				changed();
			});
			if (item.kind === "morse" || item.kind === "morse_free") {
				const edit = button("", "✏️", t("morseEdit"));
				edit.addEventListener("click", () => editMorse(item));
				ctl.append(edit);
			}
			// Saved Morse message: no label (its text is its name), but a style (card or Stream Deck key).
			// Cards: only a colour.
			const style = button("vstyle", "⚙", t("itemSettings"));
			style.addEventListener("click", () => openStyleMenu(item, style));
			if (item.kind === "raw") {
				const edit = button("", "✏️", t("rawTitle"));
				edit.addEventListener("click", () => editRaw(section, item));
				ctl.append(edit);
			}
			ctl.append(style);
			ctl.append(size, del);
			wrap.append(ctl);
			wrap.addEventListener("pointerdown", (e) => startDrag(e, "item", wrap));
		}
		update();
		updaters.set(item.id, update);
		return wrap;
	}

	/**
	 * Locked view: a tap or a click on the section title folds the card or opens it again, while the page has the
	 * `can-fold` class (app.js: under 1000 px, or everywhere if ⚙ Options says so); otherwise it does nothing.
	 * The fixed tab keeps the section id as its key; a player's view puts its own id before it.
	 */
	function foldOnTitle(sec, head, section) {
		const id = fixed ? section.id : `view:${currentId}:${section.id}`;
		const { isFolded, toggle, summary } = ctx.foldable;
		const show = (folded) => {
			sec.classList.toggle("folded", folded);
			head.setAttribute("aria-expanded", String(!folded));
		};
		sec.dataset.foldBox = "";
		head.dataset.fold = id;
		head.classList.add("vfold");
		head.setAttribute("role", "button");
		head.tabIndex = 0;
		head.title = t("foldHint");
		show(isFolded(id));
		const flip = (e) => {
			if (!document.body.classList.contains("can-fold") || e.target.closest("button, a, input")) return;
			e.preventDefault();
			show(toggle(id));
		};
		head.addEventListener("click", flip);
		head.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && flip(e));
		if (!summary) return;
		// Summary beside the title, shown by style.css only while the card is folded (short form on a phone).
		const sum = el("span", "vsum");
		head.append(sum);
		const update = () => {
			const r = summary(section, state, !matchMedia("(max-width: 599px)").matches);
			sum.className = `vsum lvl-${r?.level ?? "none"}`;
			sum.replaceChildren();
			r?.parts.forEach((p, i) => {
				if (i) sum.append(" · ");
				if (p.before) sum.append(`${p.before} `);
				sum.append(el("b", "", p.value));
				if (p.after) sum.append(` ${p.after}`);
			});
		};
		update();
		updaters.set(`fold:${id}`, update);
	}

	function renderSection(section) {
		const sec = el("section", `vsec ${section.width}${section.tall ? " tall" : ""}`);
		sec.dataset.id = section.id;
		sec.classList.toggle("tab-laid", isLaid(section));
		// The name line of the tabs stands on the page, without a box nor a title.
		const only = !unlocked && view.look === "deck" && section.items.length === 1 ? deckStyleOf(section.items[0], "deck") : null;
		sec.classList.toggle("bare", only === "context");
		// The mission strip says what it is: its title shows only when sections can fold.
		sec.classList.toggle("untitled", only === "mission");
		setColor(sec, section.color);
		const head = el("div", "vhead");
		if (unlocked) {
			const input = el("input", "vtitle-input");
			input.value = section.title;
			input.maxLength = MAX_TITLE;
			input.setAttribute("aria-label", t("sectionTitle"));
			input.addEventListener("input", () => {
				section.title = input.value;
				scheduleSave();
			});
			input.addEventListener("keydown", (e) => e.key === "Enter" && input.blur());
			head.append(input);
			const ctl = el("div", "vsctl");
			// Largeur : − / pleine, demie ou tiers / + (bouton grisé à la borne), comme la taille des cases.
			const width = el("span", "vsize");
			const wstep = (dir, text, key) => {
				const to = widthStep(section.width, dir);
				const b = button("", text, to === undefined ? t(key) : fmt(`${key}To`, t(`width_${to}`)));
				b.disabled = to === undefined;
				b.addEventListener("click", () => {
					section.width = to;
					changed();
				});
				return b;
			};
			const wname = el("span", "vsize-n vsize-w", t(`width_${section.width}`));
			wname.title = t("sectionWidth");
			width.append(wstep(-1, "−", "sectionNarrower"), wname, wstep(1, "+", "sectionWider"));
			const tall = button(section.tall ? "on" : "", "↕", t("sectionTall"));
			tall.setAttribute("aria-pressed", String(!!section.tall));
			tall.addEventListener("click", () => {
				setTall(section, !section.tall);
				changed();
			});
			const paint = button(section.color ? "on vpaint" : "vpaint", "🎨", t("colorSection"));
			paint.addEventListener("click", () => {
				currentItem = null;
				menuSection = null;
				menu.replaceChildren(el("p", "vstitle", t("colorSection")), colorRow(section, (color) => {
					const { id, title, width, tall, items } = section;
					for (const k of Object.keys(section)) delete section[k];
					Object.assign(section, { id, title, width, ...(tall ? { tall } : {}), ...(color ? { color } : {}), items });
					setColor(sec, color);
					paint.classList.toggle("on", !!color);
					scheduleSave();
				}));
				showStyleMenu(paint);
			});
			const handle = button("vhandle", "⋮⋮", t("moveSection"));
			handle.addEventListener("pointerdown", (e) => startDrag(e, "section", sec));
			const del = button("", "✕", t("deleteSection"));
			del.addEventListener("click", () => {
				if (section.items.length && !confirm(fmt("confirmDeleteSection", section.title))) return;
				view.sections = view.sections.filter((s) => s !== section);
				changed();
			});
			ctl.append(width, tall, paint, handle, del);
			head.append(ctl);
		} else {
			const title = el("h2", "vtitle", section.title);
			const glyph = view.look === "deck" ? sectionIcon(section.id) : "";
			if (glyph) title.insertAdjacentHTML("afterbegin", glyph);
			head.append(title);
			// Section « ship » (modèles Instrument de bord) : marque et nom du vaisseau à côté du titre.
			if (section.id === "ship") {
				const ship = el("span", "vtitle-ship");
				title.append(ship);
				// Heading in the title bar, when chosen in ⚙ Options (Instrument panel tab).
				const hd = headingData("title");
				const pill = hd.headingLook ? headingPill("hd-title", t("headingShort")) : null;
				const follow = pill && headingFollower((h) => pill.set(h, hd.west));
				if (pill) head.append(pill.el);
				const update = () => {
					const m = state?.shipStatus?.model;
					ship.textContent = m ? ` — ${[m.manufacturerShort, m.name].filter(Boolean).join(" ")}` : "";
					follow?.set(headingOf(headingData("title").heading));
				};
				update();
				updaters.set(`section:${section.id}`, update);
			}
		}
		if (!unlocked && ctx.foldable) foldOnTitle(sec, head, section);
		const grid = el("div", "vgrid");
		grid.append(...section.items.map((i) => renderItem(section, i)));
		sec.append(head, grid);
		if (unlocked && section.items.length < MAX_ITEMS) {
			const add = button("vadd", fmt("addIn", section.title));
			add.addEventListener("click", () => openMenu(section, add));
			sec.append(add);
		} else if (!section.items.length) sec.append(el("p", "hint", t("emptySection")));
		return sec;
	}

	/**
	 * Vue créée par un plugin : son nom, et un avertissement quand il est arrêté (la vue reste, avec ses cases).
	 * Sur un autre appareil que le PC, l'état des plugins n'est pas connu : seulement le nom.
	 */
	function pluginBanner() {
		if (!view.plugin) return null;
		const info = ctx.pluginState?.(view.plugin);
		const name = info?.name ?? view.plugin;
		if (info && info.state !== "running") return el("p", "vplugin off", `⏸ ${fmt("viewPluginStopped", name)}`);
		return el("p", "vplugin", `🧩 ${fmt("viewPluginOwned", name)}`);
	}

	/** The Xeneon Edge view: its large ship section is a third of the width. */
	const isXeneon = () => Boolean(view?.sections.some((s) => s.id === "ship" && s.width === "third"));

	/** « Large screen » drawing of a view (style.css): from 1800 px, and as soon as its three columns fit for the Xeneon Edge view. */
	const largeScreen = matchMedia("(min-width: 1800px), (min-width: 1400px) and (max-height: 820px) and (min-aspect-ratio: 3)");
	const threeColumns = matchMedia("(min-width: 1000px)");
	const paintRoomy = () => root.classList.toggle("roomy", largeScreen.matches || (threeColumns.matches && isXeneon()));
	largeScreen.addEventListener("change", paintRoomy);
	threeColumns.addEventListener("change", paintRoomy);

	function render() {
		closeMenu();
		updaters = new Map();
		deckUpdaters = new Set();
		root.classList.toggle("editing", unlocked);
		// Cockpit : le HUD (cadres, chiffres) plus les boutons centrés et les jauges sur une ligne de la maquette.
		root.classList.toggle("hud", view?.look === "hud" || view?.look === "cockpit");
		root.classList.toggle("cockpit", view?.look === "cockpit");
		root.classList.toggle("instrument", view?.look === "instrument");
		root.classList.toggle("rpg", view?.look === "rpg");
		root.classList.toggle("deck", view?.look === "deck");
		paintRoomy();
		paintColors();
		if (!view) return root.replaceChildren(el("p", "hint", t("connecting")));
		const list = el("div", "vsections");
		list.append(...view.sections.map(renderSection));
		const parts = unlocked ? [renderViewHead(), list] : [list];
		const banner = pluginBanner();
		if (banner) parts.unshift(banner);
		if (unlocked && view.sections.length < MAX_SECTIONS) {
			const add = button("vnewsec", t("addSection"));
			add.addEventListener("click", () => {
				const section = { id: newId(), title: t("newSection"), width: "half", items: [] };
				view.sections.push(section);
				changed();
				const input = root.querySelector(`.vsec[data-id="${section.id}"] .vtitle-input`);
				input?.focus();
				input?.select();
			});
			parts.push(add);
		}
		if (!view.sections.length && !unlocked) parts.push(el("p", "hint", t("viewEmpty")));
		if (!fixed && !(draft && !unlocked)) parts.push(el("p", "hint vhint", !unlocked ? t("viewHintLocked") : view.tab ? `${t("viewHintTab")} ${t("viewHintEdit")}` : t("viewHintEdit")));
		root.replaceChildren(...parts);
	}

	/** Colours of the view on its box, and its background on the whole page while it is shown. */
	function paintColors() {
		if (fixed) return;
		applyColors(root, view?.colors);
		const own = visible && (view?.colors?.theme || view?.colors?.bg);
		if (own) document.body.style.background = getComputedStyle(root).getPropertyValue("--bg");
		else document.body.style.removeProperty("background");
	}

	/** Colour field and « original colour » for a section or an item; `set(color | undefined)` applies and saves it. */
	function colorRow(target, set, label = t("colorAccent"), start = undefined) {
		const row = el("div", "vcolor");
		const input = el("input");
		input.type = "color";
		const current = () => target.color ?? start ?? toHex(getComputedStyle(root).getPropertyValue("--accent"));
		input.value = current();
		const reset = button("vlook-opt", t("colorOriginal"));
		reset.disabled = !target.color;
		input.addEventListener("input", () => {
			set(input.value);
			reset.disabled = false;
		});
		reset.addEventListener("click", () => {
			set(undefined);
			reset.disabled = true;
			input.value = start ?? toHex(getComputedStyle(root).getPropertyValue("--accent"));
		});
		const name = el("label", "vcolor-name");
		name.append(input, el("span", "", label));
		row.append(name, reset);
		return row;
	}
	const toHex = (c) => (/^#[0-9a-f]{6}$/i.test(c.trim()) ? c.trim().toLowerCase() : "#e2b84a");

	/** « Colours » panel: a ready-made palette, then the player's own colours over it. */
	function renderColors() {
		const box = el("div", "vcolors");
		const set = (key, value) => {
			const colors = { ...view.colors };
			if (value) colors[key] = value;
			else delete colors[key];
			if (Object.keys(colors).length) view.colors = colors;
			else delete view.colors;
			normalView(view);
			paintColors();
			scheduleSave();
		};
		const themes = el("div", "vthemes");
		themes.setAttribute("role", "radiogroup");
		themes.setAttribute("aria-label", t("colorPalette"));
		for (const { id, accent } of [{ id: undefined }, ...THEMES]) {
			const b = button("vtheme", "");
			if (accent) {
				const dot = el("i");
				dot.style.background = accent;
				b.append(dot);
			}
			b.append(el("span", "", t(id ? `theme_${id}` : "colorPage")));
			b.setAttribute("role", "radio");
			b.setAttribute("aria-checked", String(view.colors?.theme === id));
			b.addEventListener("click", () => {
				set("theme", id);
				box.replaceWith(renderColors());
			});
			themes.append(b);
		}
		const own = el("div", "vowncolors");
		const now = getComputedStyle(root);
		for (const [key, variable, label] of [
			["accent", "--accent", "colorAccent"],
			["bg", "--bg", "colorBg"],
			["card", "--panel", "colorCard"],
			["text", "--text", "colorText"],
		]) {
			const input = el("input");
			input.type = "color";
			input.value = view.colors?.[key] ?? toHex(now.getPropertyValue(variable));
			input.addEventListener("input", () => {
				set(key, input.value);
				all.disabled = false;
			});
			const l = el("label", "vcolor-name");
			l.append(input, el("span", "", t(label)));
			own.append(l);
		}
		const all = button("vlook-opt", t("colorsOriginal"));
		all.disabled = !view.colors;
		all.addEventListener("click", () => {
			delete view.colors;
			paintColors();
			scheduleSave();
			box.replaceWith(renderColors());
		});
		own.append(all);
		box.append(el("span", "vlook-label", t("colorPalette")), themes, el("span", "vlook-label", t("colorOwn")), own, el("p", "hint", t("colorsHint")));
		return box;
	}

	/** Copy of the view shown, as a new view of the player. */
	async function duplicate() {
		if (views && views.length >= MAX_VIEWS) return ctx.showMessage(t("tooManyViews"));
		if (saveTimer) save();
		const { sections, look, colors } = view;
		const names = (views ?? []).map((v) => v.name);
		const name = copyName(view.name, t("copyWord"), names);
		const id = await self.addView({ body: { name, sections, ...(look ? { look } : {}), ...(colors ? { colors } : {}) } });
		if (id) ctx.openView(id);
	}

	/** Brings the original default tab back. */
	async function resetTab() {
		if (!view?.tab || !confirm(fmt("confirmResetTab", view.name))) return;
		clearTimeout(saveTimer);
		saveTimer = undefined;
		const mine = view.tab;
		try {
			// The first change may still be on its way: it would come back after the reset.
			await saving;
			const r = await api(`/api/v1/views/tabs/${mine}`, { method: "DELETE" });
			if (await tokenRefused(r)) return ctx.showRefused();
			if (r.status !== 204 && r.status !== 404) return ctx.showMessage(t("viewSaveFailed"));
		} catch {
			return ctx.showMessage(t("viewSaveFailed"));
		}
		tabs = tabs.filter((v) => v.tab !== mine);
		ctx.onViewsChanged(views ?? [], tabs);
		if (tab === mine) closeTab();
	}

	/** Opens the default tab shown for editing: the player's version, or the original as a draft. */
	async function editTab() {
		const wanted = tab;
		const base = await ctx.tabView?.(wanted);
		if (tab !== wanted || view) return;
		if (!base) return ctx.showMessage(t("templatesFailed"));
		view = { id: `tab-${wanted}`, tab: wanted, ...structuredClone(base) };
		currentId = view.id;
		draft = true;
		ctx.onTabEdit(wanted);
		setUnlocked(true);
	}

	/** Leaves the edited tab: nothing changed, or back to the original. */
	function closeTab() {
		draft = false;
		view = null;
		currentId = null;
		colorsOpen = false;
		setUnlocked(false);
		ctx.onTabEdit(null);
	}

	/** En édition : nom de la vue et suppression. */
	function renderViewHead() {
		const box = el("div", "vviewbox");
		const head = renderHeadRow();
		box.append(head);
		if (colorsOpen) box.append(renderColors());
		return box;
	}
	function renderHeadRow() {
		const head = el("div", "vviewhead");
		const input = el("input", "vname-input");
		input.value = view.name;
		input.maxLength = MAX_NAME;
		input.setAttribute("aria-label", t("viewName"));
		input.title = t("viewName");
		input.addEventListener("input", () => {
			view.name = input.value;
			publish();
			scheduleSave();
		});
		input.addEventListener("keydown", (e) => e.key === "Enter" && input.blur());
		// Nom effacé : l'appli enregistre « Vue » / « View » ; l'afficher tout de suite (onglet jamais vide).
		input.addEventListener("blur", () => {
			if (view.name.trim()) return;
			view.name = input.value = t("viewNameEmpty");
			publish();
			scheduleSave();
		});
		const paint = button("vshare", `🎨 ${t("colors")}`);
		paint.setAttribute("aria-expanded", String(colorsOpen));
		paint.addEventListener("click", () => {
			colorsOpen = !colorsOpen;
			root.querySelector(".vviewbox").replaceWith(renderViewHead());
		});
		const copy = button("vshare", `⧉ ${t("duplicateView")}`);
		copy.addEventListener("click", duplicate);
		// A default tab keeps its name and its place in the bar.
		head.append(view.tab ? el("b", "vtabname", view.name) : input, renderLookPicker(), paint, copy);
		if (view.tab) {
			const reset = button("vdelview", `↺ ${t("resetTab")}`);
			reset.disabled = draft;
			reset.addEventListener("click", resetTab);
			head.append(reset);
			return head;
		}
		if (unlocked) {
			const share = { t, fmt, api, showMessage: ctx.showMessage };
			const exp = button("vshare", t("exportView"));
			// Export lu sur le serveur : la dernière modification doit y être enregistrée d'abord.
			exp.addEventListener("click", async () => {
				if (saveTimer) await save();
				openExport(share, view, views ?? [view]);
			});
			const imp = button("vshare", t("importView"));
			imp.addEventListener("click", () => openImport(share, imported));
			head.append(exp, imp);
		}
		if (views) {
			const del = button("vdelview", t("deleteView"));
			del.addEventListener("click", deleteView);
			head.append(del);
		}
		return head;
	}

	/** Habillage de la vue : Standard / HUD vaisseau (`look` placé après `sections`, comme l'appli). */
	function renderLookPicker() {
		const box = el("div", "vlook");
		box.setAttribute("role", "radiogroup");
		box.setAttribute("aria-label", t("viewLook"));
		box.append(el("span", "vlook-label", t("viewLook")));
		for (const [look, key] of [
			["standard", "lookStandard"],
			["hud", "lookHud"],
			["cockpit", "lookCockpit"],
			["instrument", "lookInstrument"],
			["deck", "lookDeck"],
			// Former look: only offered on a view that already has it.
			...(view.look === "rpg" ? [["rpg", "lookRpg"]] : []),
		]) {
			const b = button("vlook-opt", t(key));
			b.setAttribute("role", "radio");
			b.setAttribute("aria-checked", String((view.look ?? "standard") === look));
			b.addEventListener("click", () => {
				if ((view.look ?? "standard") === look) return;
				if (look === "standard") delete view.look;
				else view.look = look;
				normalView(view);
				publish();
				changed();
			});
			box.append(b);
		}
		return box;
	}

	function renderLock() {
		if (!lockBtn) return;
		lockBtn.hidden = !visible && !(tab && ctx.tabView);
		lockBtn.textContent = unlocked ? t("viewDone") : "🔒";
		lockBtn.title = unlocked ? "" : t("viewUnlock");
		lockBtn.setAttribute("aria-label", unlocked ? t("viewDone") : t("viewUnlock"));
		lockBtn.classList.toggle("open", unlocked);
	}

	// ---------- Enregistrement ----------
	function newId() {
		const used = new Set(view.sections.flatMap((s) => [s.id, ...s.items.map((i) => i.id)]));
		let id;
		do id = Math.random().toString(36).slice(2, 10);
		while (used.has(id));
		return id;
	}

	function changed() {
		render();
		scheduleSave();
	}

	function scheduleSave() {
		if (fixed) return;
		clearTimeout(saveTimer);
		saveTimer = setTimeout(save, SAVE_DELAY);
		if (!draft) return;
		draft = false;
		const reset = root.querySelector(".vviewhead .vdelview");
		if (reset) reset.disabled = false;
	}

	const api = (path, init = {}) =>
		fetch(`${path}${path.includes("?") ? "&" : "?"}lang=${ctx.lang()}`, {
			...init,
			headers: { authorization: `Bearer ${ctx.token()}`, ...(init.body ? { "content-type": "application/json" } : {}) },
		});

	/** Enregistre la vue affichée (elle seule : les autres vues ne sont pas touchées). */
	let saving = null;
	function save() {
		return (saving = sendView());
	}
	async function sendView() {
		if (fixed) return;
		clearTimeout(saveTimer);
		saveTimer = undefined;
		if (!view) return;
		const id = view.id;
		const mine = view.tab;
		const path = mine ? `tabs/${mine}` : encodeURIComponent(id);
		try {
			const r = await api(`/api/v1/views/${path}`, { method: "PUT", body: JSON.stringify({ name: view.name, sections: view.sections, ...(view.look ? { look: view.look } : {}), ...(view.colors ? { colors: view.colors } : {}) }) });
			if (await tokenRefused(r)) return ctx.showRefused();
			if (r.status === 404) return id === currentId && ctx.onMissing();
			if (!r.ok) return ctx.showMessage(t("viewSaveFailed"));
			// Version normalisée par l'appli (nom ou titre vide, trop long) : reprise si rien n'a bougé depuis.
			const saved = await r.json();
			if (mine) {
				tabs = [...tabs.filter((v) => v.tab !== mine), saved];
				ctx.onViewsChanged(views ?? [], tabs);
			}
			if (id === currentId && !busy() && JSON.stringify(saved) !== JSON.stringify(view)) {
				view = saved;
				publish();
				render();
			}
		} catch {
			ctx.showMessage(t("viewSaveFailed"));
		}
	}

	/** Édition en cours ici : une vue reçue ne doit pas remplacer la vue affichée. */
	function busy() {
		// Message morse en cours de frappe : ne pas remplacer la case (texte et focus perdus).
		const typing = document.activeElement?.matches?.(".vmorse-input") || (unlocked && document.activeElement?.matches?.(".vtitle-input, .vname-input, .vslabel, input[type=color]"));
		return Boolean(drag || saveTimer || typing);
	}

	/** Liste des vues avec la vue affichée telle qu'éditée ici, pour les onglets. */
	function publish() {
		if (!views) return;
		views = views.map((v) => (view && v.id === view.id ? view : v));
		ctx.onViewsChanged(views, tabs);
	}

	async function deleteView() {
		if (!view || !confirm(fmt("confirmDeleteView", view.name))) return;
		clearTimeout(saveTimer);
		saveTimer = undefined;
		const id = view.id;
		try {
			const r = await api(`/api/v1/views/${encodeURIComponent(id)}`, { method: "DELETE" });
			if (await tokenRefused(r)) return ctx.showRefused();
			if (r.status !== 204 && r.status !== 404) return ctx.showMessage(t("viewSaveFailed"));
		} catch {
			return ctx.showMessage(t("viewSaveFailed"));
		}
		views = views.filter((v) => v.id !== id);
		ctx.onViewsChanged(views, tabs);
		if (id === currentId) ctx.onMissing();
	}

	/** Nom proposé : « Vue N » avec le plus petit N ≥ 2 libre. */
	function newViewName() {
		const names = new Set((views ?? []).map((v) => v.name));
		let n = 2;
		while (names.has(fmt("newViewName", n))) n++;
		return fmt("newViewName", n);
	}

	// ---------- Menu « Ajouter » ----------
	const menu = el("div", "vmenu");
	menu.hidden = true;
	document.body.append(menu);
	let menuTab = "character";
	let menuSection = null;
	/** Case dont le menu ⚙ est ouvert. */
	let menuItem = null;
	let currentItem = null;

	function menuEntries(tab) {
		const kindText = (k) => t(k);
		if (!state && tab !== "actions" && tab !== "emotes" && tab !== "morse" && tab !== "raw") return [];
		switch (tab) {
			case "character":
				return [
					...state.vitals.map((v) => ({ kind: "vital", ref: v.id, label: v.label, type: kindText(GAUGES.includes(v.id) ? "kindGauge" : "kindValue") })),
					{ kind: "who_card", label: t("whoCard"), type: kindText("kindCard") },
					{ kind: "mission_card", label: t("missionTitle"), type: kindText("kindCard") },
					{ kind: "effects_card", label: t("fxTitle"), type: kindText("kindCard") },
					...Object.keys(INFO.character_info).map((ref) => ({ kind: "character_info", ref, label: t(INFO.character_info[ref]), type: kindText("kindState") })),
				];
			case "game":
				return [
					{ kind: "perf_card", label: t("perfTitle"), type: kindText("kindCard") },
					...Object.keys(INFO.game_info).map((ref) => ({ kind: "game_info", ref, label: t(INFO.game_info[ref]), type: kindText("kindState") })),
				];
			case "ship":
				return [
					...state.shipStatus.instruments.map((i) => ({
						kind: "instrument",
						ref: i.id,
						label: i.label,
						type: kindText(GAUGES.includes(i.id) ? "kindGauge" : "kindValue"),
					})),
					{ kind: "ship_card", label: t("shipCard"), type: kindText("kindCard") },
					{ kind: "quantum_card", label: t("navTitle"), type: kindText("kindCard") },
					{ kind: "annunciators", label: t("warningLights"), type: kindText("kindLights") },
					...Object.keys(INFO.ship_info).map((ref) => ({ kind: "ship_info", ref, label: t(INFO.ship_info[ref]), type: kindText("kindState") })),
					...state.ship.map((f) => ({ kind: "ship_function", ref: f.id, label: f.label, type: kindText("kindButton") })),
				];
			case "actions":
				return actionGroups
					.filter((g) => g.category !== EMOTES)
					.flatMap((g) => g.actions.map((a) => ({ kind: "action", ref: a.name, label: a.label, type: g.label })));
			case "emotes":
				return [
					{ kind: "emotes", label: t("emotesMenu"), type: kindText("kindButton") },
					{ kind: "emote_favorites", label: t("deckFavorites"), type: kindText("kindCard") },
					...(actionGroups.find((g) => g.category === EMOTES)?.actions ?? []).map((a) => ({ kind: "action", ref: a.name, label: a.label, type: kindText("kindButton") })),
				];
			case "morse":
				return [
					{ kind: "morse", label: t("morseMessage"), type: kindText("kindButton") },
					{ kind: "morse_free", label: t("morseFree"), type: kindText("kindField") },
				];
			case "raw":
				// New fields of the last scan first, then any field of the schema.
				if (!rawSchema) loadRawFields();
				return [
					...(rawSchema?.list ?? []).filter((f) => f.isNew).map((f) => ({ kind: "raw", ref: f.path, label: f.path, type: `${t("rawNew")} · ${t(RAW_KIND_KEYS[f.kind])}` })),
					{ kind: "raw", label: t("rawAnyField"), type: "" },
				];
		}
		return [];
	}

	function renderMenu() {
		if (menuTab === "raw" && !rawEnabled()) menuTab = "character";
		const tabs = el("div", "vmtabs");
		for (const [id, key] of [
			["character", "tabCharacter"],
			["ship", "tabShip"],
			["game", "menuGame"],
			["actions", "menuActions"],
			["emotes", "emotes"],
			["morse", "menuMorse"],
			...(rawEnabled() ? [["raw", "menuRaw"]] : []),
		]) {
			const b = button(id === menuTab ? "on" : "", t(key));
			b.addEventListener("click", () => {
				menuTab = id;
				renderMenu();
			});
			tabs.append(b);
		}
		const search = el("input", "vmsearch");
		search.type = "search";
		search.placeholder = t("search");
		const list = el("div", "vmlist");
		const fill = () => {
			const q = search.value.trim().toLowerCase();
			const entries = menuEntries(menuTab).filter((e) => !q || e.label.toLowerCase().includes(q));
			if (!entries.length) return list.replaceChildren(el("p", "hint", q ? t("noResult") : t("menuEmpty")));
			list.replaceChildren(
				...entries.map((entry) => {
					const b = button("vmi");
					b.append(el("span", "", entry.label), el("small", "", entry.type));
					b.addEventListener("click", () => addItem(entry));
					return b;
				}),
			);
		};
		search.addEventListener("input", fill);
		fill();
		menu.replaceChildren(tabs, search, list);
		return search;
	}

	function openMenu(section, anchor) {
		menuSection = section;
		menu.hidden = false;
		const search = renderMenu();
		const r = anchor.getBoundingClientRect();
		const width = Math.min(420, window.innerWidth - 16);
		menu.style.width = `${width}px`;
		menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) + window.scrollX}px`;
		menu.style.top = `${r.bottom + 6 + window.scrollY}px`;
		if (window.matchMedia("(pointer: fine)").matches) search.focus();
	}

	function closeMenu() {
		menu.hidden = true;
		menu.classList.remove("vstylemenu");
		menuSection = null;
	}

	/** Menu ⚙ d'une case : styles permis, chacun avec un aperçu dessiné à partir de la donnée actuelle. */
	/** Choix fait dans le menu ⚙ : la vue est redessinée, le menu reste ouvert sur la case (choix coché visible). */
	function changedKeepMenu() {
		const item = menuItem;
		changed();
		const anchor = item && root.querySelector(`.vitem[data-id="${item.id}"] .vstyle`);
		if (anchor) openStyleMenu(item, anchor);
	}

	/** A drawn button as a plain box: the previews stand inside a button. */
	function asBox(b) {
		const box = el("div", `${b.className} dt-prevbtn`);
		box.append(...b.childNodes);
		return box;
	}
	function openStyleMenu(item, anchor) {
		menuSection = null;
		currentItem = item;
		/** Remet les clés de la case dans l'ordre de l'appli après une modification. */
		const reorder = () => {
			const o = ordered(item);
			for (const k of Object.keys(item)) delete item[k];
			Object.assign(item, o);
		};
		const name = el("input", "vslabel");
		name.maxLength = MAX_LABEL * 2;
		name.value = item.label ?? "";
		name.placeholder = labelOf(item);
		name.setAttribute("aria-label", t("itemLabel"));
		name.addEventListener("input", () => {
			const v = [...name.value.trim()].slice(0, MAX_LABEL).join("").trim();
			if (v) item.label = v;
			else delete item.label;
			reorder();
			updaters.get(item.id)?.();
			scheduleSave();
		});
		name.addEventListener("keydown", (e) => e.key === "Enter" && closeMenu());
		const paint = colorRow(item, (color) => {
			if (color) item.color = color;
			else delete item.color;
			reorder();
			const wrap = root.querySelector(`.vitem[data-id="${item.id}"]`);
			if (wrap) setColor(wrap, color);
			updaters.get(item.id)?.();
			scheduleSave();
		}, t("colorItem"));
		const nameRow = el("label", "vslabel-row");
		nameRow.append(el("span", "", t("itemLabel")), name);
		const morse = item.kind === "morse";
		if (!STYLED_KINDS.includes(item.kind) && !morse) {
			const named = !NO_LABEL.includes(item.kind) && item.kind !== "raw";
			menu.replaceChildren(el("p", "vstitle", item.kind === "raw" ? shownLabel(item) : labelOf(item)), ...(named ? [nameRow] : []), paint);
			return showStyleMenu(anchor, named ? name : undefined);
		}
		const data = VALUE_KINDS.includes(item.kind) ? itemData(item) : null;
		const info = INFO_KINDS.includes(item.kind);
		// D'après la constante (liste connue) plutôt que la frame : à pied, les instruments n'ont pas de pourcentage.
		const isGauge = info || !data ? false : GAUGES.includes(item.ref) || typeof data.percent === "number";
		const current = item.display?.style ?? (item.kind === "emotes" ? "hud_key" : "card");
		const list = el("div", "vslist");
		list.setAttribute("role", "radiogroup");
		list.setAttribute("aria-label", t("itemStyle"));
		for (const style of stylesFor(item.kind, isGauge, item.ref)) {
			const b = button("vsopt");
			b.setAttribute("role", "radio");
			b.setAttribute("aria-checked", String(style === current));
			const preview = el("div", "vsprev");
			// Default drawing of the « Character HUD » look, or one of its styles.
			const drawn = ctx.deck && deckStyleOf({ ...item, display: style === "card" ? undefined : { ...item.display, style } }, view.look);
			if (drawn) {
				preview.classList.add("dt-look");
				preview.innerHTML = `<div class="dt-item">${ctx.deck.item(item, drawn, deckData(item))}</div>`;
				for (const x of preview.querySelectorAll("button")) x.replaceWith(asBox(x));
			} else preview.append(style !== "key" && VALUE_KINDS.includes(item.kind) ? (renderGauge(style, data, 1)?.el ?? ctx.card(data)) : controlPreview(style, item));
			b.append(preview, el("span", "", t(drawn && style === "card" ? "styleDefault" : `style_${style}`)));
			b.addEventListener("click", () => {
				const display = orderedDisplay({ ...item.display, style: style === "card" ? undefined : style });
				if (display) item.display = display;
				else delete item.display;
				reorder();
				changedKeepMenu();
			});
			list.append(b);
		}
		const parts = [el("p", "vstitle", morse ? `📡 ${labelOf(item)}` : labelOf(item)), ...(morse ? [] : [nameRow])];
		// Solde : longueur affichée (compacte 12,3 k ou tous les chiffres).
		if (item.kind === "vital" && item.ref === "balance") {
			const row = el("div", "vlook");
			row.setAttribute("role", "radiogroup");
			row.setAttribute("aria-label", t("moneyLength"));
			row.append(el("span", "vlook-label", t("moneyLength")));
			for (const [len, key] of [
				[undefined, "moneyCompact"],
				["k", "moneyK"],
				["m", "moneyM"],
				["full", "moneyFull"],
			]) {
				const b = button("vlook-opt", t(key));
				b.setAttribute("role", "radio");
				b.setAttribute("aria-checked", String(item.display?.length === len));
				b.addEventListener("click", () => {
					const display = orderedDisplay({ ...item.display, length: len });
					if (display) item.display = display;
					else delete item.display;
					reorder();
					changedKeepMenu();
				});
				row.append(b);
			}
			parts.push(row);
		}
		/** Row of choices for one display setting (`undefined` = the default). */
		const choiceRow = (labelKey, field, choices) => {
			const row = el("div", "vlook");
			row.setAttribute("role", "radiogroup");
			row.setAttribute("aria-label", t(labelKey));
			row.append(el("span", "vlook-label", t(labelKey)));
			for (const [value, key] of choices) {
				const b = button("vlook-opt", t(key));
				b.setAttribute("role", "radio");
				b.setAttribute("aria-checked", String(item.display?.[field] === value));
				b.addEventListener("click", () => {
					const display = orderedDisplay({ ...item.display, [field]: value });
					if (display) item.display = display;
					else delete item.display;
					reorder();
					changedKeepMenu();
				});
				row.append(b);
			}
			return row;
		};
		// Ship function: what the button sends (toggle, only on, only off); drawn as a key: text, LED or fill.
		if (item.kind === "ship_function") {
			parts.push(choiceRow("pressMode", "mode", [[undefined, "pressToggle"], ["on", "pressOn"], ["off", "pressOff"]]));
			if (item.display?.style === "key") parts.push(choiceRow("keyLook", "keyLook", [[undefined, "keyLookText"], ["led", "keyLookLed"], ["fill", "keyLookFill"]]));
		}
		if (item.kind === "action" && item.ref === "v_invoke_ping") parts.push(choiceRow("pressMode", "mode", [[undefined, "pressPing"], ["charged", "pressCharged"]]));
		// Charged ping: one drawing only.
		const styles = item.display?.mode === "charged" ? [] : [el("p", "vstitle", t("itemStyle")), list];
		menu.replaceChildren(...parts, paint, ...styles);
		showStyleMenu(anchor, menu.querySelector('.vsopt[aria-checked="true"]') ?? undefined);
	}

	function showStyleMenu(anchor, focus) {
		menuItem = currentItem;
		menu.classList.add("vstylemenu");
		menu.hidden = false;
		const r = anchor.getBoundingClientRect();
		const width = Math.min(420, window.innerWidth - 16);
		menu.style.width = `${width}px`;
		menu.style.left = `${Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8)) + window.scrollX}px`;
		menu.style.top = `${r.bottom + 6 + window.scrollY}px`;
		if (window.matchMedia("(pointer: fine)").matches) focus?.focus();
	}

	function addItem(entry) {
		const section = menuSection;
		if (!section || section.items.length >= MAX_ITEMS) return closeMenu();
		if (entry.kind === "raw") {
			closeMenu();
			return editRaw(section, null, entry.ref);
		}
		// Même ordre de clés que la vue renvoyée par l'appli (comparaison des copies sans re-rendu inutile).
		const item = { id: newId(), kind: entry.kind, ...(entry.ref ? { ref: entry.ref } : {}), size: entry.kind === "annunciators" || CARD_KINDS.includes(entry.kind) ? 2 : 1 };
		if (entry.kind === "morse") item.settings = { text: "SOS", ...MORSE_DEFAULT };
		if (entry.kind === "morse_free") item.settings = { ...MORSE_DEFAULT };
		section.items.push(item);
		changed();
		// Message enregistré : réglages ouverts tout de suite.
		if (entry.kind === "morse") editMorse(item);
	}

	document.addEventListener("pointerdown", (e) => {
		if (!menu.hidden && !menu.contains(e.target) && !e.target.closest?.(".vadd, .vstyle, .vpaint")) closeMenu();
	});
	document.addEventListener("keydown", (e) => e.key === "Escape" && closeMenu());

	// ---------- Glisser-déposer (souris + tactile) ----------
	function startDrag(e, type, node) {
		if (!unlocked || e.button > 0) return;
		// Les boutons 1× / 2× / ✕ restent cliquables ; le reste de la case sert de poignée.
		if (type === "item" && e.target.closest(".vctl")) return;
		drag = { type, node, id: node.dataset.id, x: e.clientX, y: e.clientY, started: false, pointer: e.pointerId };
		if (type === "item") drag.item = view.sections.flatMap((s) => s.items).find((i) => i.id === drag.id);
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp);
		window.addEventListener("pointercancel", cancelDrag);
	}

	function begin() {
		const r = drag.node.getBoundingClientRect();
		drag.started = true;
		drag.dx = drag.x - r.left;
		drag.dy = drag.y - r.top;
		const ghost = drag.node.cloneNode(true);
		ghost.classList.add("vghost");
		ghost.style.width = `${r.width}px`;
		ghost.style.height = `${r.height}px`;
		document.body.append(ghost);
		drag.ghost = ghost;
		const ph = el("div", `vph ${drag.node.className.replace(/\b(vitem|vsec)\b/, "")}`);
		ph.style.minHeight = `${Math.min(r.height, 140)}px`;
		drag.node.after(ph);
		drag.node.style.display = "none";
		drag.ph = ph;
		closeMenu();
	}

	function onMove(e) {
		if (!drag || e.pointerId !== drag.pointer) return;
		if (!drag.started) {
			if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_THRESHOLD) return;
			begin();
		}
		e.preventDefault();
		drag.ghost.style.left = `${e.clientX - drag.dx}px`;
		drag.ghost.style.top = `${e.clientY - drag.dy}px`;
		const hit = document.elementFromPoint(e.clientX, e.clientY);
		if (!hit) return;
		if (drag.type === "item") {
			const grid = hit.closest(".vsec")?.querySelector(".vgrid");
			if (grid && root.contains(grid)) placeItem(grid, e.clientX - drag.dx, e.clientY);
		} else {
			const target = hit.closest(".vsec");
			if (target && target !== drag.node && root.contains(target)) {
				const r = target.getBoundingClientRect();
				const before = !target.classList.contains("full") && window.innerWidth >= 1000 ? e.clientX < r.left + r.width / 2 : e.clientY < r.top + r.height / 2;
				if (before) target.before(drag.ph);
				else target.after(drag.ph);
			}
		}
		// Défilement automatique près des bords (tablette, longues vues).
		const edge = 60;
		if (e.clientY < edge) window.scrollBy(0, -12);
		else if (e.clientY > window.innerHeight - edge) window.scrollBy(0, 12);
	}

	/**
	 * Place l'emplacement fantôme dans `grid` : colonne sous le bord gauche de la case glissée (`x`), et rang dans
	 * l'ordre de lecture d'après les cases déjà posées (au-dessus, ou sur la même ligne et plus à gauche = avant).
	 */
	function placeItem(grid, x, y) {
		const section = view.sections.find((s) => s.id === grid.closest(".vsec")?.dataset.id);
		if (!section) return;
		const slots = sectionSlots(section.width);
		const cs = getComputedStyle(grid);
		// Téléphone : grille plus étroite que la section (colonnes imposées) → pas de colonne libre.
		const cols = cs.gridTemplateColumns.split(" ").length;
		const r = grid.getBoundingClientRect();
		const gap = parseFloat(cs.columnGap) || 0;
		const span = Math.min(sizeSlots(drag.item.size), slots);
		drag.col = cols === slots ? fitCol(slotAt(x + 4, { left: r.left, width: r.width, gap }, slots), span, slots) : undefined;
		drag.ph.style.gridColumnStart = drag.col === undefined ? "" : String(drag.col);
		const others = [...grid.children].filter((c) => c.classList.contains("vitem") && c !== drag.node);
		const colX = drag.col === undefined ? x : r.left + ((drag.col - 1) * (r.width + gap)) / slots;
		const next = others.find((c) => {
			const b = c.getBoundingClientRect();
			return b.top > y || (b.bottom > y && b.left > colX);
		});
		if (next) {
			if (drag.ph.nextElementSibling !== next) next.before(drag.ph);
		} else if (grid.lastElementChild !== drag.ph) grid.append(drag.ph);
	}

	function onUp(e) {
		if (!drag || e.pointerId !== drag.pointer) return;
		const d = drag;
		stopListening();
		if (!d.started) return;
		if (d.type === "item") {
			const grid = d.ph.parentElement;
			const toSection = view.sections.find((s) => s.id === grid?.closest(".vsec")?.dataset.id);
			const fromSection = view.sections.find((s) => s.items.some((i) => i.id === d.id));
			if (toSection && fromSection && (toSection === fromSection || toSection.items.length < MAX_ITEMS)) {
				const item = fromSection.items.find((i) => i.id === d.id);
				fromSection.items = fromSection.items.filter((i) => i !== item);
				toSection.items.splice(countBefore(d.ph, "vitem", d.node), 0, item);
				// Colonne où elle a été lâchée (emplacements d'avant laissés vides) ; téléphone : à la suite.
				if (d.col === undefined || d.col === 1) delete item.col;
				else item.col = d.col;
				Object.assign(item, ordered(item));
			}
		} else {
			const before = countBefore(d.ph, "vsec", d.node);
			const section = view.sections.find((s) => s.id === d.id);
			view.sections = view.sections.filter((s) => s !== section);
			view.sections.splice(before, 0, section);
		}
		d.ghost.remove();
		changed();
	}

	/** Nombre d'éléments de la classe donnée avant l'emplacement (l'élément déplacé, caché, n'est pas compté). */
	function countBefore(ph, cls, moved) {
		const siblings = [...ph.parentElement.children];
		return siblings.slice(0, siblings.indexOf(ph)).filter((c) => c.classList.contains(cls) && c !== moved).length;
	}

	function cancelDrag() {
		const d = drag;
		stopListening();
		if (d?.started) {
			d.ghost.remove();
			render();
		}
	}

	function stopListening() {
		drag = null;
		window.removeEventListener("pointermove", onMove);
		window.removeEventListener("pointerup", onUp);
		window.removeEventListener("pointercancel", cancelDrag);
	}

	// ---------- Cadenas ----------
	lockBtn?.addEventListener("click", () => {
		if (tab && !view) return editTab();
		if (unlocked && saveTimer) save();
		if (draft && unlocked) return closeTab();
		setUnlocked(!unlocked);
	});

	function setUnlocked(v) {
		if (fixed) return;
		unlocked = v;
		ctx.storage.set(UNLOCK_KEY, unlocked ? "1" : "0");
		renderLock();
		render();
		ctx.onLockChange?.(unlocked);
	}

	/** Après un import : liste relue (sans attendre l'événement views), puis la première vue importée est ouverte. */
	async function imported(ids) {
		try {
			const r = await api("/api/v1/views");
			if (r.ok) {
				const list = await r.json();
				self.setViews(list.views, list.tabs);
			}
		} catch {
			/* l'événement views suivra */
		}
		if (ids[0]) ctx.openView(ids[0]);
	}

	// ---------- Entrées depuis app.js ----------
	/** A default tab as a new view: as the player changed it, or only its look and colours when `blank`. */
	function tabCopy({ tab: from, view: original, blank }, name) {
		const { sections, look, colors } = tabs.find((v) => v.tab === from) ?? original;
		return { name, sections: blank ? [] : sections, ...(look ? { look } : {}), ...(colors ? { colors } : {}) };
	}

	const self = {
		/** Vues reçues (connexion, ou création / modification / suppression depuis n'importe quel écran). */
		setViews(list, changedTabs = []) {
			const shown = currentId;
			const incoming = [...list, ...changedTabs].find((v) => v.id === shown);
			// Pendant un glisser, une saisie ou avant notre propre enregistrement, la vue affichée fait foi.
			const keep = view && incoming && busy();
			views = keep ? list.map((v) => (v.id === view.id ? view : v)) : list;
			tabs = keep ? changedTabs.map((v) => (v.id === view.id ? view : v)) : changedTabs;
			ctx.onViewsChanged(views, tabs);
			// Another view was opened from there.
			if (currentId === null || currentId !== shown) return;
			if (!incoming) {
				if (!view?.tab) return tab ? undefined : ctx.onMissing();
				// Tab open here but not saved yet, or reset on another screen.
				if (!draft && !busy() && !unlocked) closeTab();
				return;
			}
			if (keep || (view && JSON.stringify(incoming) === JSON.stringify(view))) return;
			view = structuredClone(incoming);
			draft = false;
			render();
		},
		/** The original of a tab always drawn as a view came in, or changed language. */
		tabOriginalLoaded() {
			if (!tab || currentId !== `tab-${tab}` || (view && (!draft || unlocked))) return;
			currentId = null;
			this.show(`tab-${tab}`, tab);
		},
		/**
		 * Affiche une vue (onglet choisi) ; `null` : aucune. Un enregistrement en attente de la vue précédente part d'abord.
		 * `defaultTab`: the default tab chosen, shown as the player changed it (`id`) or as it is (`null`).
		 */
		show(id, defaultTab = null) {
			const left = tab !== defaultTab;
			tab = defaultTab;
			if (id === currentId && !left) return renderLock();
			if (saveTimer) save();
			closeMenu();
			// A default tab opens and is left locked.
			if ((left || id === null) && unlocked) {
				unlocked = false;
				ctx.storage.set(UNLOCK_KEY, "0");
			}
			draft = false;
			colorsOpen = false;
			currentId = id;
			const found = [...(views ?? []), ...tabs].find((v) => v.id === id);
			view = found ? structuredClone(found) : null;
			const original = !found && defaultTab && id === `tab-${defaultTab}` ? ctx.tabDrawnAsView?.(defaultTab) : null;
			if (original) {
				view = { id, tab: defaultTab, ...structuredClone(original) };
				draft = true;
			}
			renderLock();
			if (id !== null && views && !view && !defaultTab) return ctx.onMissing();
			render();
		},
		/** « ＋ » : crée une vue vide et renvoie son id (ou `null`), à ouvrir déverrouillée. */
		/** Fenêtre « Nouvelle vue » : Vierge ou un modèle ; `onCreated(id)` après la création. */
		openNewView(onCreated) {
			if (views && views.length >= MAX_VIEWS) return ctx.showMessage(t("tooManyViews"));
			openNewView({ t, fmt, api, lang: ctx.lang }, async (template) => onCreated(await this.addView(template)));
		},
		/** Crée une vue : vide (« Vue N »), ou depuis un modèle `{ id, name }` (nom rendu unique). */
		async addView(template) {
			const fail = (key) => (ctx.showMessage(t(key)), null);
			if (views && views.length >= MAX_VIEWS) return fail("tooManyViews");
			const names = (views ?? []).map((v) => v.name);
			// A default tab: copied whole, or only its look and colours on an empty view.
			const body = template?.body ?? (template?.tab ? tabCopy(template, template.blank ? newViewName() : copyName(template.name, t("copyWord"), names)) : template ? { template: template.id, name: uniqueName(template.name, names) } : { name: newViewName() });
			try {
				const r = await api("/api/v1/views", { method: "POST", body: JSON.stringify(body) });
				if (await tokenRefused(r)) {
					ctx.showRefused();
					return null;
				}
				if (r.status === 409) return fail("tooManyViews");
				if (!r.ok) return fail("viewSaveFailed");
				const created = await r.json();
				if (!views?.some((v) => v.id === created.id)) views = [...(views ?? []), created];
				ctx.onViewsChanged(views, tabs);
				return created.id;
			} catch {
				return fail("viewSaveFailed");
			}
		},
		/** Une vue est affichée et déverrouillée (édition en cours). */
		isEditing() {
			return visible && unlocked;
		},
		/** Reverrouille (enregistrement en attente envoyé d'abord) : avant un changement de vue automatique. */
		lock() {
			if (!unlocked) return;
			if (saveTimer) save();
			if (draft) return closeTab();
			setUnlocked(false);
		},
		/** Déverrouille et place le curseur dans le nom (vue tout juste créée). */
		editName() {
			setUnlocked(true);
			const input = root.querySelector(".vname-input");
			input?.focus();
			input?.select();
		},
		/** Name of an item as it shows (also for one of another view). */
		/** `live`: latest state, which holds the names (this view gets none while another tab is shown). */
		itemLabel: (item, live) => {
			if (live) state = live;
			return shownLabel(item);
		},
		/** Vue intégrée (mode `fixed`) : affiche cette vue telle quelle. */
		setFixedView(v) {
			view = v ? structuredClone(v) : null;
			currentId = v ? "__fixed" : null;
			render();
		},
		setState(s) {
			const first = !state;
			state = s;
			if (first) return render();
			for (const update of updaters.values()) update();
		},
		setActions(groups) {
			actionGroups = groups;
			for (const update of updaters.values()) update();
		},
		setVisible(v) {
			visible = v;
			if (v) pollRaw();
			paintColors();
			renderLock();
			if (!v) closeMenu();
		},
		applyTexts() {
			renderLock();
			render();
		},
		/** Un plugin a démarré ou s'est arrêté : redessiner si la vue montrée est la sienne. */
		pluginsChanged() {
			if (view?.plugin) render();
		},
	};
	return self;
}
