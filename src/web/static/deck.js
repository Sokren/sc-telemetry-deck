// SPDX-License-Identifier: MPL-2.0
// Character, Quick Commands and RPG sheet tabs, and the Emotes menu (HUD look, colours of the app's theme).
// The page draws the live state here (`setState`), the game's actions list (`setActions`) and opens a tab (`mount`).
// Commands go through the app (`send`, `press`): same rules as the rest of the page (rights, confirmation, journal).
// Every text from the game (player name, places, mission, action labels) is escaped before it goes into the markup.
import { iconSvg } from "./deck-icons.js";
import { litState } from "./instrument-lights.js";
import { airWarning, playerStatus, statusIcon } from "./playerstatus.js";
import { HOLD_ACTIONS } from "./hold.js";
import { createEcgMonitor, pulseLevel, readNumber, tempMarker, tempZone } from "./vitalsign.js";

/** Game emotes (`emote_<id>`) in four groups, with their icon; an emote missing here goes to « Others ». */
export const EMOTE_GROUPS = [
	["exchanges", "messages-square", [["wave", "hand"], ["greet", "handshake"], ["salute", "badge-check"], ["agree", "thumbs-up"], ["disagree", "thumbs-down"], ["come", "hand-helping"], ["point", "pointer"], ["wait", "hourglass"], ["launch", "rocket"]]],
	["feelings", "smile", [["cheer", "party-popper"], ["clap", "sparkles"], ["laugh", "laugh"], ["cry", "cloud-rain"], ["angry", "angry"], ["gasp", "circle-alert"], ["bored", "meh"], ["flirt", "heart"], ["failure", "circle-x"]]],
	["gestures", "person-standing", [["attention", "person-standing"], ["atease", "shield"], ["bow", "chevrons-down"], ["sit", "armchair"], ["sleep", "moon-star"], ["dance", "music-2"], ["flex", "biceps-flexed"], ["whistle", "audio-lines"]]],
	["taunts", "swords", [["gloat", "trophy"], ["taunt", "smile-plus"], ["chicken", "bird"], ["rude", "hand-metal"], ["threaten", "hand-fist"], ["blah", "message-circle-more"], ["burp", "wind"], ["smell", "cloud-fog"]]],
];
const EMOTE_ICON = new Map(EMOTE_GROUPS.flatMap(([, , list]) => list.map(([id, icon]) => [`emote_${id}`, icon])));

/** Character actions, in button order, with their icon. */
const PLAYER_ACTIONS = [
	["v_starmap", "map"],
	["mobiglas", "watch"],
	["toggle_flashlight", "flashlight"],
	["toggleEquipHelmet", "hard-hat"],
	["visor_wipe", "rectangle-goggles"],
	["pc_pit_inventory", "backpack"],
];
const HELMET = "toggleEquipHelmet";
/** Ship functions of the Piloting group (`/api/v1/ship/functions`), with their icon. */
const PILOT_FUNCTIONS = [
	["gear", "plane-landing"],
	["lights", "lightbulb"],
	["vtol", "arrow-down-up"],
	["decoupled", "unlink"],
	["gsafe", "shield-check"],
	["night_vision", "scan-eye"],
	["speed_limiter", "gauge"],
	["stability", "scan-line"],
];
/** Actions of the Navigation group, with their icon and text key. */
const NAV_ACTIONS = [
	["v_atc_request", "radio-tower", "deckAtc"],
	["v_toggle_docking_request", "waypoints", "deckDock"],
	["v_invoke_ping", "radar", "deckPing"],
	["v_toggle_qdrive_engagement", "orbit", "deckQuantum"],
];
/**
 * Charged ping. The game takes a duration (`hold_ms`), not a press then a release. So each button has its own duration,
 * set in the options: a press starts the game's charge at once, and the ping leaves when it ends. By press (an option),
 * one button is held instead: the time it is held is the duration, and the game's charge starts when the player lets go.
 */
const PING = "v_invoke_ping";
const CHARGED = "ping:charged";
/** Longest hold the game accepts (MAX_HOLD_MS on the server). */
export const CHARGE_MAX_MS = 10_000;
export const CHARGE_MIN_MS = 500;
/** Shorter than this is a tap: a normal ping. */
export const CHARGE_TAP_MS = 250;
/** `hold_ms` to send for a button held `ms`; 0 = a normal press. */
export const chargeFor = (ms) => (ms < CHARGE_TAP_MS ? 0 : Math.min(CHARGE_MAX_MS, Math.round(ms)));
export const CHARGE_KEY = "sctd-ping-charge";
const CHARGE_TIMES = [1000, 3000, 5000];
/** Duration typed in seconds, in ms, kept within what the game accepts; `fallback` when it is not a number. */
export function chargeTime(seconds, fallback) {
	const text = String(seconds).trim().replace(",", ".");
	const ms = Math.round(Number(text) * 10) * 100;
	return text === "" || !Number.isFinite(ms) ? fallback : Math.min(CHARGE_MAX_MS, Math.max(CHARGE_MIN_MS, ms));
}
/** Choices kept on this device: a duration per button, by press or not, and the button a view's single key stands for. */
export function readCharge(raw) {
	let kept = null;
	try {
		kept = JSON.parse(raw);
	} catch {
		/* not ours: defaults */
	}
	const times = Array.isArray(kept?.times) ? kept.times : [];
	return {
		times: CHARGE_TIMES.map((ms, i) => (typeof times[i] === "number" ? chargeTime(times[i] / 1000, ms) : ms)),
		press: kept?.press === true,
		pick: [0, 1, 2].includes(kept?.pick) ? kept.pick : 1,
	};
}
const READY = "v_flightready";
/** Ship functions added to the Power group, so it lines up with Navigation (2 × 2). */
const POWER_FUNCTIONS = [
	["power_shields", "shield"],
	["power_weapons", "swords"],
];
const POWER = "power_main";
/** Morse SOS key (not a game action: it goes through the app's Morse player). */
const SOS = "morse:sos";
export const HOLD_MS = 1500;
/** Keys used by holding them: power cut and charged ping. */
const HELD_KEYS = '[data-hold], [data-charge="press"]';
/** Actions that need a ship: greyed out on foot. */
const SHIP_ACTIONS = new Set([...NAV_ACTIONS.map(([n]) => n), READY, ...HOLD_ACTIONS, "v_self_destruct", "v_atc_loading_area_request"]);
const ACTION_ICON = new Map([...PLAYER_ACTIONS, ...NAV_ACTIONS, ["v_atc_loading_area_request", "radio-tower"], [READY, "rocket"], ["v_eject", "rocket"], ["v_self_destruct", "triangle-alert"]].map(([n, g]) => [n, g]));
const ACTION_TEXT = new Map(NAV_ACTIONS.map(([n, , key]) => [n, key]));
const FUNCTION_ICON = new Map([...PILOT_FUNCTIONS, ...POWER_FUNCTIONS, [POWER, "power"], ["power_engines", "rocket"], ["power_coolers", "wind"], ["master_nav", "compass"], ["esp", "crosshair"], ["proximity", "radar"], ["doors_closed", "dock"], ["doors_locked", "lock-keyhole"], ["transform", "scan"], ["cruise", "navigation"], ["gravity_comp", "weight"], ["wind_comp", "wind"], ["ifcs_core", "joystick"], ["advanced_hud", "rectangle-goggles"], ["gimbals", "unlink"], ["staggered_fire", "audio-lines"]]);
/** Values drawn in a view: icon and, when it differs from the game's label, the text key of the tabs. */
const VALUE_PARTS = {
	health: ["heart-pulse", "deckHealth"],
	oxygen: ["wind", "deckOxygen"],
	hunger: ["utensils", "deckFood"],
	thirst: ["droplet", "deckWater"],
	heart_rate: ["activity", "deckPulse"],
	body_temperature: ["thermometer", "deckBody"],
	external_temperature: ["thermometer", "deckOutside"],
	pressure: ["gauge", "deckPressure"],
	gravity: ["weight", "deckGravity"],
	radiation: ["radiation", "deckRadiation"],
	intoxication: ["pill", "deckIntoxication"],
	breathable: ["wind", "deckAirLine"],
	balance: ["wallet", "deckBalance"],
	location: ["map-pin", "deckPlace"],
	jurisdiction: ["gavel", "deckJurisdiction"],
	armistice: ["shield", "deckArmistice"],
	crime_stat: ["gavel"],
	shields: ["shield"],
	shield_front: ["shield"],
	shield_back: ["shield"],
	shield_left: ["shield"],
	shield_right: ["shield"],
	hull: ["shield-check"],
	hydrogen: ["droplet"],
	quantum: ["orbit"],
	boost: ["zap"],
	heading: ["compass"],
	speed: ["gauge"],
	mission: ["crosshair"],
	mission_objective: ["navigation"],
	mission_progress: ["circle-check"],
	name: ["plane"],
	player_name: ["user-round"],
	role: ["armchair"],
	seat: ["armchair"],
	position: ["person-standing"],
	master_mode: ["compass"],
	landed: ["plane-landing"],
	vertical_speed: ["arrow-down-up"],
	radar_altitude: ["radar"],
	g_force: ["weight"],
	weapons_ready: ["swords"],
	weapon_group: ["crosshair"],
	gimbals: ["unlink"],
	decoys: ["sparkles"],
	noise: ["radio"],
	qt_state: ["orbit"],
	qt_distance: ["waypoints"],
	qt_calibration: ["scan-line"],
	qt_destination: ["map-pin"],
	qt_eta: ["timer"],
};
/** Icon of a section title in the « Character HUD » look: the sections of the default tabs (src/web/view-templates.ts). */
const SECTION_ICONS = { vitals: "activity", env: "scan", actions: "zap", favorites: "star", piloting: "joystick", navigation: "compass", personal: "user-round", power: "zap", identity: "fingerprint", mission: "crosshair", effects: "sparkles", resources: "activity", physio: "sliders-horizontal", ship: "plane", state: "gauge", flight: "navigation", weapons: "swords", jump: "orbit", functions: "sliders-horizontal" };
export const sectionIcon = (id) => (SECTION_ICONS[id] ? iconSvg(SECTION_ICONS[id]) : "");
/** Item styles drawn here (`ITEM_STYLES` in src/web/view.ts). */
export const DECK_STYLES = ["dial", "meter", "pulse", "thermo", "icon_line", "hud_key", "hud_button"];

/**
 * How an item of a view is drawn by this file, or `null` when the view draws it itself: its own style when it is one of
 * these, otherwise (no style chosen) the drawing of the tabs, in the `deck` look.
 */
export function deckStyleOf(item, look) {
	// Charged ping: held to charge, in every look.
	if (item.display?.mode === "charged") return "hud_key";
	const style = item.display?.style;
	if (DECK_STYLES.includes(style)) return style;
	if (style) return null;
	if (item.kind === "emotes") return "hud_key";
	if (item.kind === "emote_favorites") return "favorites";
	if (look !== "deck") return null;
	switch (item.kind) {
		case "vital":
			return { health: "dial", oxygen: "dial", hunger: "meter", thirst: "meter", heart_rate: "pulse", body_temperature: "thermo", balance: "wallet", breathable: "air" }[item.ref] ?? "icon_line";
		case "instrument":
			return "meter";
		case "character_info":
			return item.ref === "crime_stat" ? "stars" : "icon_line";
		case "ship_info":
			return item.ref === "boost" ? null : "icon_line";
		case "game_info":
			return "icon_line";
		case "ship_function":
		case "action":
		case "morse":
			return "hud_key";
		case "who_card":
			return item.size >= 3 ? "context" : "profile";
		case "mission_card":
			return item.size >= 3 ? "mission" : "quest";
		case "effects_card":
			return "effects";
		default:
			return null;
	}
}

export const FAV_KEY = "sctd-emote-favorites";
export const FAV_MAX = 12;

/** Favorite emotes saved on this device: known names only, no repeats, at most FAV_MAX. */
export function readFavorites(raw) {
	try {
		const list = JSON.parse(raw ?? "[]");
		if (!Array.isArray(list)) return [];
		return [...new Set(list.filter((x) => typeof x === "string" && /^emote_[a-z0-9_]+$/.test(x)))].slice(0, FAV_MAX);
	} catch {
		return [];
	}
}

/** Adds or removes an emote; `null` when the list is already full. */
export function toggleFavorite(list, name) {
	if (list.includes(name)) return list.filter((x) => x !== name);
	if (list.length >= FAV_MAX) return null;
	return [...list, name];
}

export const esc = (v) =>
	String(v ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");

/** Remaining time of a mission, `mm:ss` or `h:mm:ss`; `null` without an end. */
export function countdown(endsAt, now) {
	if (!endsAt) return null;
	const s = Math.max(0, Math.round((endsAt - now) / 1000));
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const pad = (n) => String(n).padStart(2, "0");
	return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

/**
 * Brings `from` (on screen) to the content of `to` (freshly built): same nodes kept, so a held button, the keyboard
 * focus and a hover survive the live updates (about 4 per second). An element marked `data-live` is left untouched.
 */
export function morph(from, to) {
	for (const { name } of [...from.attributes]) if (!to.hasAttribute(name)) from.removeAttribute(name);
	for (const { name, value } of [...to.attributes]) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
	const a = [...from.childNodes];
	const b = [...to.childNodes];
	b.forEach((node, i) => {
		const old = a[i];
		if (!old) return from.append(node);
		if (old.nodeType !== node.nodeType || old.nodeName !== node.nodeName || (old.nodeType === 1 && old.dataset.key !== node.dataset.key)) return old.replaceWith(node);
		// A live part (the pulse trace) draws itself: kept as it is.
		if (old.nodeType === 1 && old.hasAttribute("data-live")) return;
		if (old.nodeType === 1) return morph(old, node);
		if (old.nodeValue !== node.nodeValue) old.nodeValue = node.nodeValue;
	});
	for (const old of a.slice(b.length)) old.remove();
}

/**
 * @param {{
 *   t: (key: string) => string,
 *   send: (name: string, el: Element, held?: boolean) => Promise<{ ok: boolean, reason?: string } | null>,
 *   press: (id: string, el: Element, mode?: string, held?: boolean) => Promise<{ ok: boolean, reason?: string } | null>,
 *   storage?: { getItem(k: string): string | null, setItem(k: string, v: string): void },
 *   now?: () => number,
 * }} ctx
 */
/**
 * Health cap to draw on a dial: the game's lowered max (an injury), in percent, or `null` when there is none (no value,
 * no cap, or a full max of 100). Never below the value.
 */
export function dialCap(value, cap) {
	if (value === null || typeof cap !== "number" || !Number.isFinite(cap) || cap >= 100) return null;
	return Math.max(value, Math.min(100, cap));
}

export function createDeck(ctx) {
	const { t } = ctx;
	const storage = ctx.storage ?? globalThis.localStorage;
	const now = ctx.now ?? (() => Date.now());
	const root = document.createElement("div");
	root.id = "sctd-deck";
	root.innerHTML = '<div class="dt-stage"><div class="dt-context"></div><div class="dt-center"></div><div class="dt-feedback" role="status" aria-live="polite" aria-atomic="true"></div></div>';
	const center = root.querySelector(".dt-center");
	const context = root.querySelector(".dt-context");
	const feedback = root.querySelector(".dt-feedback");
	const ecg = createEcgMonitor(root);
	/** Views that show parts of the deck (`attach`), drawn again with it. */
	const hosts = new Set();

	let view = "actor";
	let emotesOpen = false;
	let state = null;
	/** Actions offered by the game (`/api/v1/actions`), by name: label. */
	let actions = new Map();
	let emotes = [];
	let favs = readFavorites(safeGet(FAV_KEY));
	let detailsOpen = false;
	/**
	 * RPG sheet « Physiology and environment »: closed by default, so the app keeps its key while it is open
	 * (`data-fold-open`). Without the app's folding, kept for this page only.
	 */
	const physioOpen = () => (ctx.fold ? ctx.fold.isFolded("deck:sheet-physio") : detailsOpen);
	/** Command feedback by button key: `busy`, `ok`, `alert`. */
	const marks = new Map();
	let note = null;
	let noteTimer;
	let helmetAsk = 0;
	let held = null;
	/** Hold sent with the last charged ping, in ms (0: a tap). */
	let charge = 0;
	/** Button that sent it, among the durations. */
	let chargeButton = null;
	let chargeOpts = readCharge(safeGet(CHARGE_KEY));

	function safeGet(k) {
		try {
			return storage?.getItem(k) ?? null;
		} catch {
			return null;
		}
	}
	const saveFavs = () => safeSet(FAV_KEY, JSON.stringify(favs));
	function safeSet(k, value) {
		try {
			storage?.setItem(k, value);
		} catch {
			/* storage unavailable: kept for this page only */
		}
	}

	// ---------- Small parts ----------
	const icon = (name) => iconSvg(name);
	const caption = (glyph, title) => `<h2 class="dt-caption">${icon(glyph)}${esc(title)}<span aria-hidden="true" class="dt-dash"></span></h2>`;
	// Boxes that fold (a tap or a click on the title, while the page allows it): key `deck:<id>`, kept by the app.
	const folded = (id) => !!ctx.fold?.isFolded(`deck:${id}`);
	/** Attributes of a box that folds: its class when folded, and the mark the app looks for. */
	const foldBox = (id) => `${folded(id) ? " folded" : ""}" data-fold-box="`;
	/** Title of a box that folds: the caption, a summary shown only while folded (`sum`: markup), and a chevron. */
	const foldCaption = (id, glyph, title, sum = "") =>
		`<h2 class="dt-caption dt-foldhead" data-fold="deck:${id}" role="button" tabindex="0" aria-expanded="${!folded(id)}" title="${esc(t("foldHint"))}">${icon(glyph)}${esc(title)}<span aria-hidden="true" class="dt-dash"></span>${sum ? `<span class="dt-sum">${sum}</span>` : ""}<span aria-hidden="true" class="dt-chev"></span></h2>`;
	/** Summary part: a value in bold, with a word before it. */
	const sumPart = (before, value) => `${before ? `${esc(before)} ` : ""}<b>${esc(value)}</b>`;
	const inline = (glyph, text) => `<span class="dt-inline">${icon(glyph)}${esc(text)}</span>`;
	const line = (glyph, name, value) => `<div class="dt-line">${inline(glyph, name)}<span class="dt-code">${esc(value)}</span></div>`;
	const chip = (glyph, text, mood = "") => `<span class="dt-inline dt-state ${mood}">${icon(glyph)}${esc(text)}</span>`;
	const disabled = (off) => (off ? " disabled" : "");
	const markOf = (key) => {
		const m = marks.get(key);
		return m === "busy" ? " dt-busy" : m === "ok" ? " dt-accepted" : m === "alert" ? " dt-failed" : "";
	};

	const c = () => state?.character;
	const vital = (id) => c()?.vitals?.find((v) => v.id === id);
	const pct = (id) => {
		const v = vital(id);
		return v?.available && typeof v.percent === "number" ? v.percent : null;
	};
	/** The most a gauge can come back to while the game lowers its max, e.g. health after an injury (`null` otherwise). */
	const cap = (id) => dialCap(pct(id), vital(id)?.cap);
	const measure = (id) => {
		const v = vital(id);
		if (!v?.available || v.text === "—") return "—";
		return v.unit ? `${v.text} ${v.unit}` : v.text;
	};
	const fmtPct = (v) => (v === null ? "—" : `${String(Math.round(v * 10) / 10).replace(".", t("deckDecimal"))} %`);
	const has = (name) => actions.has(name);
	const label = (name, fallback) => actions.get(name) ?? fallback ?? name;
	const spawned = () => !!c()?.available;
	const inShip = () => !!state?.shipStatus?.available;
	const fn = (id) => state?.ship?.find((f) => f.id === id);
	const breathable = () => {
		const b = vital("breathable");
		return b?.available ? b.value !== false : null;
	};

	// ---------- Gauges ----------
	/**
	 * Round dial. `limit` (health): the game's lowered max; the segments from the value up to it are pale (health that
	 * can come back), the ones above it are hatched red (blocked by the injury), with an orange mark at the max.
	 */
	function dial(name, value, glyph, color, limit = null) {
		const r = 80;
		const cx = 100;
		const cy = 97;
		const start = -136;
		const range = 272;
		const at = (deg, radius) => {
			const rad = (deg * Math.PI) / 180;
			return [(cx + radius * Math.sin(rad)).toFixed(2), (cy - radius * Math.cos(rad)).toFixed(2)].join(" ");
		};
		const part = (from, to, inner, outer) =>
			`M${at(from, inner)} L${at(from, outer)} A${outer} ${outer} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to, outer)} L${at(to, inner)} A${inner} ${inner} 0 ${to - from > 180 ? 1 : 0} 0 ${at(from, inner)} Z`;
		let active = "";
		let base = "";
		let ticks = "";
		let spare = "";
		let blocked = "";
		/** Part of segment `i` (0–1) that a value fills: 60 segments over 100. */
		const fill = (v, i) => Math.max(0, Math.min(1, v * 0.6 - i));
		for (let i = 0; i < 60; i++) {
			const a = start + (range * i) / 60;
			const b = a + range / 60 - 0.8;
			base += part(a, b, r - 7, r + 1);
			const amount = fill(value ?? 0, i);
			if (amount > 0) active += part(a, a + amount * (b - a), r - 7, r + 1);
			if (limit === null) continue;
			const upTo = fill(limit, i);
			if (upTo > amount) spare += part(a + amount * (b - a), a + upTo * (b - a), r - 7, r + 1);
			if (upTo < 1) blocked += part(a + upTo * (b - a), b, r - 7, r + 1);
		}
		for (let i = 0; i <= 100; i++) {
			const a = start + (range * i) / 100;
			ticks += part(a - 0.3, a + 0.3, 85, i % 10 === 0 ? 94 : i % 5 === 0 ? 91 : 88);
		}
		const capMarks = () => {
			if (limit === null) return "";
			const at = start + (range * limit) / 100;
			return `<defs><pattern id="dt-cap-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="var(--rail)"></rect><rect width="2.4" height="5" fill="var(--red)"></rect></pattern></defs><path class="dt-cap-spare" d="${spare}" fill="var(--tint)" opacity=".32"></path><path class="dt-cap-blocked" d="${blocked}" fill="url(#dt-cap-hatch)"></path><path class="dt-cap-mark" d="${part(at - 1.1, at + 1.1, 70, 99)}" fill="var(--warn)"></path>`;
		};
		const low = value !== null && value < 25;
		const text = value === null ? "—" : String(Math.round(value * 10) / 10).replace(".", t("deckDecimal"));
		const [main, frac] = text.split(t("deckDecimal"));
		return `<div class="dt-dial" style="--tint:var(--${low ? "red" : color})" role="img" aria-label="${esc(`${name} ${fmtPct(value)}${limit === null ? "" : ` · ${t("deckCap").replace("{0}", fmtPct(limit))}`}`)}">
			<svg class="dt-face" aria-hidden="true" viewBox="0 0 200 179"><path d="${ticks}" fill="var(--sub)" opacity=".74"></path><path d="${base}" fill="var(--rail)"></path>${capMarks()}<path d="${active}" fill="var(--tint)"></path>${
				value === null ? "" : `<path d="${part(start + (range * value) / 100 - 1, start + (range * value) / 100 + 1, 84, 95)}" fill="var(--ink)"></path>`
			}</svg>
			<div class="dt-dialtext" aria-hidden="true"><div class="dt-glyph">${icon(low ? "triangle-alert" : glyph)}</div>
			<div class="dt-num"${low ? ' style="color:var(--red)"' : ""}>${esc(main)}${frac ? `<span class="dt-frac">${esc(t("deckDecimal") + frac)}</span>` : ""}${value === null ? "" : '<span class="dt-pct">%</span>'}</div>
			<div class="dt-diallabel">${esc(name)}</div>${limit === null ? "" : `<div class="dt-dialcap">${esc(t("deckCap").replace("{0}", fmtPct(limit)))}</div>`}</div></div>`;
	}
	const tint = (v, good) => (v === null ? "sub" : v < 25 ? "red" : v < 50 ? "warn" : good);
	const bar = (glyph, name, v, good = "cool", limit = null) =>
		`<div class="dt-resource" style="--tint:var(--${tint(v, good)})"><div class="dt-values">${inline(glyph, name)}<span class="dt-code">${esc(fmtPct(v))}${limit === null ? "" : ` · ${esc(t("deckCap").replace("{0}", fmtPct(limit)))}`}</span></div><span class="dt-meter" aria-hidden="true"><span style="width:${v ?? 0}%"></span>${limit === null ? "" : `<b style="width:${100 - limit}%"></b>`}</span></div>`;
	const vit = (glyph, name, id, v = vital(id)) => {
		const ok = v?.available && v.text !== "—";
		const n = ok ? readNumber(v.text) : null;
		let more = "";
		let after = "";
		// Pulse: ECG trace at the game's rhythm, coloured by level. Body: colour by zone and a scale from 32 to 42 °C.
		if (id === "heart_rate") {
			more = ` dt-pulse${n ? ` dt-lvl-${pulseLevel(n)}" data-bpm="${n}` : ""}`;
			after = '<canvas class="dt-ecg" data-key="ecg" data-live aria-hidden="true"></canvas>';
		} else if (id === "body_temperature") {
			more = ` dt-temp${n !== null ? ` dt-t-${tempZone(n)}` : ""}`;
			after = `<div class="dt-tscale" aria-hidden="true">${n !== null ? `<i class="dt-tmark" style="left:${tempMarker(n)}%"></i>` : ""}</div>`;
		}
		return `<div class="dt-vital${more}"><span>${icon(glyph)}${esc(name)}</span><div>${ok ? `<b>${esc(v.text)}</b><span class="dt-unit">${esc(v.unit)}</span>` : "—"}</div>${after}</div>`;
	};

	// ---------- Buttons ----------
	function actionButton(name, glyph, text) {
		if (name === HELMET) return helmetButton(false, text);
		const off = !has(name) || !spawned();
		return `<button type="button" class="cursor-interaction dt-action${markOf(name)}" data-key="${esc(name)}" data-cmd="${esc(name)}"${disabled(off)}>${icon(glyph)}${esc(text ?? label(name))}</button>`;
	}
	function helmetButton(quick, given) {
		const off = !has(HELMET) || !spawned();
		const asking = helmetAsk > now();
		const text = given ?? label(HELMET, t("deckHelmet"));
		const sub = asking ? t("deckConfirm") : off ? "—" : t("deckAction");
		const mark = markOf(HELMET) + (asking ? " dt-asking" : "");
		return quick
			? `<button type="button" class="cursor-interaction dt-key${mark}" data-key="${HELMET}" data-cmd="${HELMET}"${disabled(off)}><span class="dt-key-line">${icon("hard-hat")}${off ? icon("lock-keyhole") : icon("arrow-up-right")}</span><span class="dt-key-text"><span class="dt-klabel">${esc(text)}</span><span class="dt-kstate">${esc(sub)}</span></span></button>`
			: `<button type="button" class="cursor-interaction dt-action dt-helmet${mark}" data-key="${HELMET}" data-cmd="${HELMET}"${disabled(off)}>${icon("hard-hat")}<span class="dt-hlabel">${esc(text)}${asking ? `<span class="dt-helmet-state">${esc(sub)}</span>` : ""}</span></button>`;
	}
	function picker(quick, text = t("deckEmotes")) {
		const n = emotes.length;
		return quick
			? `<button type="button" class="cursor-interaction dt-more dt-key" data-key="pick" data-pick="open" aria-expanded="false"${disabled(!n)}><span class="dt-key-line">${icon("smile")}${icon("chevron-right")}</span><span class="dt-key-text"><span class="dt-klabel">${esc(text)}</span><span class="dt-kstate">${esc(t("deckGestures").replace("{0}", n))}</span></span></button>`
			: `<button type="button" class="cursor-interaction dt-more" data-key="pick" data-pick="open" aria-expanded="false"${disabled(!n)}>${icon("smile")}<span class="dt-actlabel">${esc(text)} <span class="dt-count">${n}</span></span></button>`;
	}
	/** Quick Commands key: action (`cmd`), ship function (`fn`) or held key (`hold`). */
	function key({ key, glyph, name, status, off, lit, kind = "cmd", id, hold = false, lock = false, mode, info = "" }) {
		const attr = kind === "fn" ? `data-fn="${esc(id)}"${mode ? ` data-mode="${mode}"` : ""} aria-pressed="${lit}"${info ? ` aria-disabled="true" title="${esc(info)}"` : ""}` : hold ? `data-hold="${esc(id)}"` : `data-cmd="${esc(id)}"`;
		const corner = off || lock ? icon("lock-keyhole") : kind === "fn" ? '<span class="dt-led"></span>' : icon(hold ? "timer" : "arrow-up-right");
		const holding = held?.key === key ? " dt-holding" : "";
		return `<button type="button" class="cursor-interaction dt-key${markOf(key)}${holding}" data-key="${esc(key)}" ${attr}${disabled(off)}>
			<span class="dt-key-line">${icon(glyph)}${corner}</span>
			<span class="dt-key-text"><span class="dt-klabel">${esc(name)}</span><span class="dt-kstate">${esc(status)}</span></span></button>`;
	}
	const actionKey = (name, glyph, idle = t("deckAction")) => {
		const off = !has(name) || !spawned();
		return key({ key: name, glyph, name: label(name), status: marks.get(name) === "ok" ? t("deckAccepted") : off ? t("deckUnavailable") : idle, off, id: name });
	};
	const emoteKey = (name) => actionKey(name, EMOTE_ICON.get(name) ?? "smile", t("deckEmote"));

	// ---------- Top line ----------
	function drawContext(inView = false) {
		const ch = c();
		const sheet = !inView && view === "sheet" && !emotesOpen;
		const title = sheet ? t("deckFile") : ch?.playerName || t("deckCharacter");
		const meta = sheet || !ch?.available ? "" : [ch.crewRoleLabel !== "—" ? ch.crewRoleLabel : ch.locomotionLabel, inShip() ? state.shipStatus.name : null].filter((x) => x && x !== "—").join(" · ");
		const place = sheet || !ch?.available ? "" : ch.place || ch.location?.at(-1) || "";
		// Player status (playerstatus.js), always shown; unbreathable air adds a warning next to it.
		const st = playerStatus(state);
		const extra = st.id === "pilot" && inShip() ? t(state.shipStatus.landed ? "deckLanded" : "deckFlying") : st.id === "on_foot" && ch.armistice ? t("deckArmistice") : "";
		const pill = `<span class="dt-inline dt-state dt-status st-${st.mood}">${statusIcon(st.icon)}${esc(extra ? `${t(st.key)} · ${extra}` : t(st.key))}</span>`;
		const air = airWarning(st.id, breathable());
		const noAir = esc(t("deckNoAir"));
		const warning = air ? `<span class="dt-inline dt-state dt-airwarn dt-${air === "mark" ? "notice dt-mark" : "alert"}" role="img" title="${noAir}" aria-label="${noAir}">${icon("triangle-alert")}<span class="dt-airword">${noAir}</span></span>` : "";
		const status = `<div class="dt-states">${warning}${pill}</div>`;
		return `<div class="dt-id"><strong class="dt-name">${esc(title)}</strong>${meta ? `<span class="dt-call">${esc(meta)}</span>` : ""}</div><div class="dt-where">${place ? icon("map-pin") + esc(place) : ""}</div>${status}`;
	}

	// ---------- Character ----------
	/** Summary of the folded Mission box: objectives done and time left. */
	function questSum() {
		const m = c()?.mission;
		if (!m) return sumPart("", t("deckNoMission"));
		const left = countdown(m.endsAt, now());
		return [m.total > 0 ? sumPart("", `${m.done}/${m.total}`) : "", left ? sumPart("", left) : ""].filter(Boolean).join(" · ");
	}
	/** The strip without its box, for a view. */
	const missionStrip = () => mission(true, true);
	function mission(compact, bare = false) {
		const m = c()?.mission;
		// Character tab: the strip has a title like the other boxes, shown only when boxes can fold (deck.css).
		const strip = (body) => bare ? `<div class="dt-contract">${body}</div>` : `<div class="dt-box dt-contract${foldBox("actor-mission")}">${foldCaption("actor-mission", "crosshair", t("deckMission"), questSum())}${body}</div>`;
		if (!m) {
			return compact
				? strip(`<div class="dt-mission-mark">${icon("crosshair")}</div><div class="dt-objective"><span class="dt-micro dt-mlabel">${esc(t("deckMission"))}</span><b>${esc(t("deckNoMission"))}</b></div>`)
				: `<strong>${esc(t("deckNoMission"))}</strong>`;
		}
		const left = countdown(m.endsAt, now());
		const steps = m.total > 0 ? `<div class="dt-stepbar" aria-hidden="true">${Array.from({ length: Math.min(m.total, 12) }, (_, i) => `<span${i < m.done ? ' class="done"' : ""}></span>`).join("")}</div>` : "";
		const clock = left ? `<div class="dt-code dt-inline dt-time">${icon("timer")}${esc(left)}</div>` : "";
		if (compact) {
			return strip(`<div class="dt-mission-mark">${icon("crosshair")}</div>
				<div class="dt-objective"><span class="dt-micro"><span class="dt-mlabel">${esc(t("deckMission"))} · </span>${esc(m.title)}</span><b>${esc(m.objective ?? m.giver ?? "—")}</b></div>
				${m.total > 0 ? `<div class="dt-steps">${steps}<span class="dt-code">${m.done} / ${m.total}</span></div>` : ""}${clock}`);
		}
		return `<strong>${esc(m.title)}</strong>${m.objective ? `<div class="dt-goal">${icon("navigation")}${esc(m.objective)}</div>` : ""}
			${m.total > 0 || clock ? `<div class="dt-progressrow"><span>${m.total > 0 ? esc(t("deckObjectives").replace("{0}", m.done).replace("{1}", m.total)) : ""}</span>${clock}</div>${steps}` : ""}
			${has("v_starmap") ? actionButton("v_starmap", "map") : ""}`;
	}
	function environment() {
		return (
			line("thermometer", t("deckOutside"), measure("external_temperature")) +
			line("gauge", t("deckPressure"), measure("pressure")) +
			line("weight", t("deckGravity"), measure("gravity")) +
			line("radiation", t("deckRadiation"), measure("radiation")) +
			line("pill", t("deckIntoxication"), measure("intoxication"))
		);
	}
	function airChip() {
		const b = breathable();
		return b === null ? chip("circle-off", t("deckAirUnknown"), "dt-air dt-neutral") : b ? chip("wind", t("deckAir"), "dt-air") : chip("triangle-alert", t("deckNoAir"), "dt-air dt-alert");
	}
	function favoritesBody() {
		const list = favs.filter((n) => has(n));
		return list.length
			? `<div class="dt-actions">${list.map((n) => actionButton(n, EMOTE_ICON.get(n) ?? "smile")).join("")}</div>`
			: `<div class="dt-favempty"><span>${esc(t("deckFavEmpty"))}</span></div>`;
	}
	function favoritesBox() {
		const list = favs.filter((n) => has(n));
		const label = list.length ? t("deckFavEdit") : t("deckFavPick");
		// Small icon button at the end of the caption line, so the favorites keep the whole row.
		const edit = `<button type="button" class="cursor-interaction dt-favedit" data-key="favedit" data-pick="open" title="${esc(label)}" aria-label="${esc(label)}"${disabled(!emotes.length)}>${icon("sliders-horizontal")}</button>`;
		const head = foldCaption("favorites", "star", t("deckFavorites")).replace('<span aria-hidden="true" class="dt-chev">', `${edit}<span aria-hidden="true" class="dt-chev">`);
		return `<div class="dt-box dt-favbox${foldBox("favorites")}">${head}${favoritesBody()}</div>`;
	}
	function actorPage() {
		const player = PLAYER_ACTIONS.filter(([n]) => has(n));
		return `<div class="dt-grid">
			<div class="dt-box dt-bio${foldBox("vitals")}">${foldCaption("vitals", "activity", t("deckVitals"), [sumPart(t("deckHealth"), fmtPct(pct("health"))), sumPart(t("deckOxygen"), fmtPct(pct("oxygen")))].join(" · "))}
				<div class="dt-instruments">${dial(t("deckHealth"), pct("health"), "heart-pulse", "ok", cap("health"))}
					<div class="dt-vitals">${vit("activity", t("deckPulse"), "heart_rate")}${vit("thermometer", t("deckBody"), "body_temperature")}</div>
					${dial(t("deckOxygen"), pct("oxygen"), "wind", "cool", cap("oxygen"))}</div>
				<div class="dt-resources">${bar("utensils", t("deckFood"), pct("hunger"), "cool", cap("hunger"))}${bar("droplet", t("deckWater"), pct("thirst"), "cool", cap("thirst"))}</div>
			</div>
			<div class="dt-box dt-env${foldBox("env")}">${foldCaption("env", "scan", t("deckEnvironment"), breathable() === null ? "" : sumPart("", t(breathable() ? "deckAir" : "deckNoAir")))}<div class="dt-rows">${airChip()}${environment()}</div></div>
		</div>
		${mission(true)}
		<div class="dt-box dt-actbox${foldBox("actions")}">${foldCaption("actions", "zap", t("deckActions"))}<div class="dt-actions">${player.map(([n, g]) => actionButton(n, g)).join("")}${sosKey(false)}${picker(false)}</div></div>
		${favoritesBox()}`;
	}

	// ---------- Quick Commands ----------
	function functionKey([id, glyph], name, mode) {
		const f = fn(id);
		const off = !f || !inShip() || f.state === "unavailable";
		const lit = litState(f) === "on";
		return key({ key: `fn:${id}`, glyph, name: name ?? f?.label ?? id, status: !off ? (f.word ?? "—") : t(inShip() ? "deckUnavailable" : "deckNotInShip"), off, lit, kind: "fn", id, mode, info: f?.readOnly ? t("readOnlyFunction") : "" });
	}
	function powerKey(name) {
		const f = fn(POWER);
		const off = !f || !inShip() || f.state === "unavailable";
		if (!off && f.state === "off") return key({ key: "power", glyph: "power", name: name ?? t("deckPowerOn"), status: t("deckPowerOff"), off, kind: "fn", id: POWER, lit: false });
		return key({ key: "power", glyph: "power", name: name ?? t("deckPowerCut"), status: off ? t("deckNotInShip") : held?.key === "power" ? t("deckHolding") : t("deckHold"), off, hold: true, id: POWER });
	}
	/** Letter being sent and its code, the sign being sent lit; nothing between messages. */
	function morseCode(p) {
		const signs = (code, lit) => [...code].map((c, i) => `<span class="${i === lit ? "lit" : ""}">${c === "." ? "·" : "−"}</span>`).join("");
		if (p) return `<span class="dt-morse"><b>${esc(p.wordGap ? "␣" : p.letter)}</b><span class="dt-morse-code">${signs(p.code ?? "", p.sign)}</span>${p.rounds > 1 ? `<span class="dt-code">${p.round}/${p.rounds}</span>` : ""}</span>`;
		return "";
	}
	/** SOS in Morse: ship lights when seated in a ship, flashlight otherwise. Pressing again stops it. */
	function sosKey(quick = true, view = null) {
		const m = state?.morse;
		// A view's own message: lit only while that one plays; its key carries the item, its light may be fixed.
		const cmd = view ? `morse:${view.id}` : SOS;
		const name = view ? view.name : t("deckSos");
		const fixed = view && view.light !== "auto" ? view.light : null;
		const playing = !!m?.playing && (!view || m.text === view.text);
		const off = !spawned();
		const light = (fixed ? fixed === "ship_lights" : inShip()) ? t("deckSosShip") : t("deckSosTorch");
		const status = playing ? t("deckSosPlaying") : off ? t("deckUnavailable") : marks.get(cmd) === "ok" ? t("deckAccepted") : light;
		const cls = `cursor-interaction ${quick ? "dt-key" : "dt-action"} dt-sos${playing ? " dt-sos-on" : ""}${markOf(cmd)}`;
		const code = morseCode(playing ? m.progress : null);
		if (!quick)
			return `<button type="button" class="${cls}" data-key="${esc(cmd)}" data-cmd="${esc(cmd)}"${disabled(off)}>${icon(playing ? "radio" : "lightbulb")}<span class="dt-hlabel">${esc(name)}${code}</span></button>`;
		return `<button type="button" class="${cls}" data-key="${esc(cmd)}" data-cmd="${esc(cmd)}"${disabled(off)}>
			<span class="dt-key-line">${icon(playing ? "radio" : "lightbulb")}${off ? icon("lock-keyhole") : icon("arrow-up-right")}</span>
			<span class="dt-key-text"><span class="dt-klabel">${esc(name)}</span>${code}<span class="dt-kstate">${esc(status)}</span></span></button>`;
	}
	const seconds = (ms) => `${(ms / 1000).toLocaleString(t("deckLocale"), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
	const shortTime = (ms) => `${(ms / 1000).toLocaleString(t("deckLocale"), { maximumFractionDigits: 1 })} s`;
	/** What a charged ping key shows: the bar fills up while the game charges, or by press while held, then empties. */
	function chargeLook(mine) {
		const busy = marks.get(CHARGED) === "busy";
		if (held?.key === CHARGED) return { cls: " dt-filling", vars: ` style="--charge:${CHARGE_MAX_MS}ms"` };
		if (!busy || !mine || !charge) return { cls: "", vars: "" };
		return chargeOpts.press ? { cls: " dt-charging", vars: ` style="--charge:${charge}ms;--level:${charge / CHARGE_MAX_MS}"` } : { cls: " dt-filling", vars: ` style="--charge:${charge}ms"` };
	}
	/** Under Navigation: a button per duration, or one wide key to hold. */
	function chargedPings(off, why) {
		if (chargeOpts.press) return chargedPingKey(off, why);
		const m = marks.get(CHARGED);
		return `<div class="dt-charges">${chargeOpts.times
			.map((ms, i) => {
				const mine = chargeButton === i;
				const { cls, vars } = chargeLook(mine);
				const status = off ? why : mine && m === "busy" ? t("deckChargingShort") : mine && m === "ok" ? t("deckAccepted") : t("deckPingCharge");
				return `<button type="button" class="cursor-interaction dt-key${mine ? markOf(CHARGED) : ""}${cls}"${vars} data-key="${CHARGED}:${i}" data-charge="${i}"${disabled(off || (m === "busy" && !mine))}>
			<span class="dt-key-line">${icon("radar")}${icon(off ? "lock-keyhole" : "timer")}</span>
			<span class="dt-key-text"><span class="dt-klabel">${esc(`Ping ${shortTime(ms)}`)}</span><span class="dt-kstate">${esc(status)}</span></span></button>`;
			})
			.join("")}</div>`;
	}
	/** One key: held by press, or in a view, with a button that goes through the durations. */
	function chargedPingKey(off, why, text = t("deckPingCharged"), wide = true) {
		const m = marks.get(CHARGED);
		const { press, times, pick } = chargeOpts;
		const { cls, vars } = chargeLook(true);
		const status = held?.key === CHARGED ? seconds(heldMs()) : off ? why : m === "busy" && charge ? `${t("deckCharging")} ${seconds(charge)}` : m === "ok" ? t("deckAccepted") : press ? t("deckPingHold").replace("{0}", CHARGE_MAX_MS / 1000) : t("deckPingPress");
		const time = shortTime(times[pick]);
		return `<div class="dt-chargebox${wide ? " dt-wide" : ""}"><button type="button" class="cursor-interaction dt-key${wide ? " dt-wide" : ""}${markOf(CHARGED)}${cls}"${vars} data-key="${CHARGED}" data-charge="${press ? "press" : pick}"${disabled(off)}>
			<span class="dt-key-line">${icon("radar")}</span>
			<span class="dt-key-text"><span class="dt-klabel">${esc(text)}</span><span class="dt-kstate">${esc(status)}</span></span></button>${
				press ? "" : `<button type="button" class="cursor-interaction dt-chargetime" data-key="ping:time" data-chargetime title="${esc(t("deckPingTime"))}" aria-label="${esc(`${t("deckPingTime")} ${time}`)}"${disabled(m === "busy")}>${icon("timer")}<span>${esc(time)}</span></button>`
			}</div>`;
	}
	function keyPage() {
		const ship = inShip();
		const navOff = (n) => !has(n) || !ship;
		const nav = NAV_ACTIONS.map(([n, g, k]) => key({ key: n, glyph: g, name: t(k), status: marks.get(n) === "ok" ? t("deckAccepted") : navOff(n) ? (ship ? t("deckUnavailable") : t("deckNotInShip")) : t("deckAction"), off: navOff(n), id: n }));
		const personal = PLAYER_ACTIONS.filter(([n]) => has(n)).map(([n, g]) => (n === HELMET ? helmetButton(true) : actionKey(n, g)));
		const favKeys = favs.filter((n) => has(n));
		const powerOn = fn(POWER)?.state;
		const power = !ship ? t("deckNoShip") : powerOn === "off" ? t("deckPowerOff") : powerOn === "on" ? t("deckPowered") : "—";
		const readyOff = !has(READY) || !ship;
		return `<div class="dt-grid dt-console">
			<div class="dt-box dt-keybox${foldBox("piloting")}">${foldCaption("piloting", "joystick", t("deckPiloting"))}<div class="dt-command">${PILOT_FUNCTIONS.map((f) => functionKey(f)).join("")}</div></div>
			<div class="dt-box dt-keybox${foldBox("navigation")}">${foldCaption("navigation", "compass", t("deckNavigation"))}<div class="dt-command half">${nav.join("")}${chargedPings(navOff(PING), t(ship ? "deckUnavailable" : "deckNotInShip"))}</div></div>
		</div>
		<div class="dt-grid dt-tools">
			<div class="dt-box dt-keybox dt-personal${foldBox("personal")}">${foldCaption("personal", "user-round", t("deckPersonal"))}<div class="dt-command">${personal.join("")}${sosKey()}${picker(true)}</div></div>
			<div class="dt-box dt-keybox${foldBox("power")}">${foldCaption("power", "zap", t("deckPower"))}<div class="dt-command half">${key({ key: READY, glyph: "rocket", name: label(READY, t("deckReady")), status: marks.get(READY) === "ok" ? t("deckAccepted") : readyOff ? t("deckNotInShip") : t("deckAction"), off: readyOff, id: READY })}${powerKey()}${POWER_FUNCTIONS.map((f) => functionKey(f)).join("")}</div></div>
		</div>
		${favKeys.length ? `<div class="dt-box dt-keybox dt-favkeys${foldBox("favkeys")}">${foldCaption("favkeys", "star", t("deckFavorites"))}<div class="dt-command">${favKeys.map(emoteKey).join("")}</div></div>` : ""}
		<div class="dt-inline dt-log">${inline("plane", ship ? (state.shipStatus.name ?? "—") : t("deckNoSeat"))}${inline(powerOn === "off" ? "circle-off" : "circle-check", power)}</div>`;
	}

	// ---------- RPG sheet ----------
	function stars(n) {
		const level = Math.max(0, Math.min(5, n ?? 0));
		return `<span class="dt-stars${level ? " dt-wanted" : ""}" aria-label="${esc(`CrimeStat ${level}/5`)}">${Array.from({ length: 5 }, (_, i) => `<span class="${i < level ? "on" : ""}">${icon("star")}</span>`).join("")}<span class="dt-code">${level}/5</span></span>`;
	}
	function effects() {
		const ch = c();
		if (!ch?.available) return chip("wifi-off", t("deckNoData"), "dt-effect dt-neutral");
		const list = [];
		const air = breathable();
		if (air === false) list.push(["triangle-alert", t("deckNoAir"), "alert"]);
		else if (air) list.push(["wind", t("deckAir"), "good"]);
		const o2 = pct("oxygen");
		if (o2 !== null && o2 < 25) list.push(["triangle-alert", t("deckLowOxygen"), "alert"]);
		if (ch.armistice) list.push(["shield-check", t("deckArmistice"), "passive"]);
		if ((ch.crimeStat ?? 0) > 0) list.push(["gavel", `CrimeStat ${ch.crimeStat}`, "alert"]);
		const health = pct("health");
		if (health !== null && health < 90) list.push(["heart-pulse", t("deckHurt"), "notice"]);
		const food = pct("hunger");
		if (food !== null && food < 50) list.push(["utensils", t("deckHungry"), "notice"]);
		const water = pct("thirst");
		if (water !== null && water < 50) list.push(["droplet", t("deckThirsty"), "notice"]);
		return list.map(([g, text, mood]) => `<span class="dt-effect dt-${mood}">${icon(g)}${esc(text)}</span>`).join("");
	}
	const roleLine = () => {
		const ch = c();
		return ch?.available ? [ch.crewRoleLabel !== "—" ? ch.crewRoleLabel : ch.locomotionLabel, inShip() ? state.shipStatus.name : null].filter((x) => x && x !== "—").join(" · ") : t("deckNotSpawned");
	};
	const profile = () => `<div class="dt-profile"><div class="dt-badge">${icon("scan-face")}</div><div class="dt-identity"><strong>${esc((c()?.available && c().playerName) || "—")}</strong><span>${esc(roleLine())}</span></div></div>`;
	const wallet = (name, amount) => `<div class="dt-wallet">${inline("wallet", name)}<b>${amount ? `${esc(amount.text)}<span class="dt-unit">${esc(amount.unit)}</span>` : "—"}</b></div>`;
	const starsLine = (name) => `<div class="dt-line">${inline("gavel", name)}${c()?.available && c().crimeStat !== null ? stars(c().crimeStat) : '<span class="dt-code">—</span>'}</div>`;
	function sheetPage() {
		const ch = c();
		const ok = !!ch?.available;
		const balance = vital("balance");
		const where = ok && ch.location?.length ? ch.location.join(" › ") : (ch?.place ?? "—");
		const armistice = !ok || ch.armistice === null ? "—" : ch.armistice ? t("deckInZone") : t("deckOutZone");
		return `<div class="dt-grid dt-sheet-grid">
			<div class="dt-stack">
				<div class="dt-box${foldBox("identity")}">${foldCaption("identity", "fingerprint", t("deckIdentity"), ok && ch.playerName ? sumPart("", ch.playerName) : "")}
					${profile()}
					${wallet(t("deckBalance"), balance?.available ? balance : null)}
					${line("map-pin", t("deckPlace"), where)}
					${ch?.jurisdiction ? line("gavel", t("deckJurisdiction"), ch.jurisdiction) : ""}
					${line("shield", t("deckArmistice"), armistice)}
					${starsLine("CrimeStat")}
				</div>
				<div class="dt-box${foldBox("effects")}">${foldCaption("effects", "sparkles", t("deckEffects"))}<div class="dt-effects">${effects()}</div></div>
			</div>
			<div class="dt-stack">
				<div class="dt-box dt-quest${foldBox("mission")}">${foldCaption("mission", "crosshair", t("deckMission"), questSum())}${mission(false)}</div>
				<div class="dt-box${foldBox("resources")}">${foldCaption("resources", "activity", t("deckResources"), sumPart(t("deckHealth"), fmtPct(pct("health"))))}<div class="dt-gaugelist">${bar("heart-pulse", t("deckHealth"), pct("health"), "ok", cap("health"))}${bar("wind", t("deckOxygen"), pct("oxygen"), "cool", cap("oxygen"))}${bar("utensils", t("deckFood"), pct("hunger"), "cool", cap("hunger"))}${bar("droplet", t("deckWater"), pct("thirst"), "cool", cap("thirst"))}</div></div>
			</div>
		</div>
		<details class="dt-box dt-physio"${physioOpen() ? " open" : ""} data-fold-box=""><summary class="cursor-interaction dt-caption" data-fold="deck:sheet-physio" data-fold-open="" title="${esc(t("foldHint"))}">${icon("sliders-horizontal")}${esc(t("deckPhysiology"))}<span aria-hidden="true" class="dt-dash"></span><span class="dt-sum">${sumPart(t("deckAirLine"), breathable() === null ? "—" : breathable() ? t("deckYes") : t("deckNo"))}</span><span aria-hidden="true" class="dt-chev"></span></summary>
			<div class="dt-subdetails">${line("heart-pulse", t("deckPulse"), measure("heart_rate"))}${line("thermometer", t("deckBodyTemp"), measure("body_temperature"))}${environment()}${line("wind", t("deckAirLine"), breathable() === null ? "—" : breathable() ? t("deckYes") : t("deckNo"))}</div>
		</details>`;
	}

	// ---------- Parts of the tabs in a view ----------
	/**
	 * Markup of one item of a view in style `style` (`deckStyleOf`). `d`: what the view reads for it (`label` the player's
	 * own name or none, `name` the game's label, `text`, `unit`, `percent`).
	 */
	function itemHtml(item, style, d) {
		const [glyph = "chevron-right", textKey] = VALUE_PARTS[item.ref] ?? [];
		const name = d.label ?? (textKey ? t(textKey) : d.name);
		const good = item.kind === "vital" && item.ref === "health" && !item.color ? "ok" : "cool";
		const value = typeof d.percent === "number" && d.text !== "—" ? d.percent : null;
		const words = d.text === "—" || !d.unit ? d.text : `${d.text} ${d.unit}`;
		switch (style) {
			case "dial":
				return dial(name, value, glyph, good, dialCap(value, d.cap));
			case "meter":
				// A value without a percentage (speed, heading…) stays a line.
				return value === null && d.text !== "—" ? line(glyph, name, words) : bar(glyph, name, value, good, dialCap(value, d.cap));
			case "pulse":
			case "thermo":
				return vit(glyph, name, item.ref);
			case "air":
				return airChip();
			case "wallet":
				return wallet(name, d.text === "—" ? null : d);
			case "stars":
				return starsLine(name);
			case "icon_line":
				if (item.ref === "breathable") return line(glyph, name, breathable() === null ? "—" : t(breathable() ? "deckYes" : "deckNo"));
				return line(glyph, name, words);
			case "context":
				return `<div class="dt-context">${drawContext(true)}</div>`;
			case "profile":
				return profile();
			case "mission":
				return missionStrip();
			case "quest":
				return `<div class="dt-quest">${mission(false)}</div>`;
			case "effects":
				return `<div class="dt-effects">${effects()}</div>`;
			case "favorites":
				return `<div class="dt-favline">${favoritesBody()}<button type="button" class="cursor-interaction dt-favedit" data-key="favedit" data-pick="open" title="${esc(t("deckFavEdit"))}" aria-label="${esc(t("deckFavEdit"))}"${disabled(!emotes.length)}>${icon("sliders-horizontal")}</button></div>`;
			case "hud_button":
			case "hud_key":
				return itemButton(item, style === "hud_key", d);
		}
		return "";
	}
	function itemButton(item, quick, d) {
		if (item.kind === "emotes") return picker(quick, d.label);
		if (item.kind === "morse") return sosKey(quick, { id: item.id, name: d.label ?? d.name, text: d.name, light: item.settings.light });
		const id = item.ref;
		if (item.kind === "ship_function") {
			const mode = item.display?.mode;
			return id === POWER && !mode ? powerKey(d.label) : functionKey([id, FUNCTION_ICON.get(id) ?? "sliders-horizontal"], d.label, mode);
		}
		const text = d.label ?? (ACTION_TEXT.has(id) ? t(ACTION_TEXT.get(id)) : label(id));
		const glyph = ACTION_ICON.get(id) ?? EMOTE_ICON.get(id) ?? "zap";
		if (id === HELMET) return helmetButton(quick, d.label);
		const noShip = SHIP_ACTIONS.has(id) && !inShip();
		const off = !has(id) || !spawned() || noShip;
		if (id === PING && item.display?.mode === "charged") return chargedPingKey(off, t(noShip ? "deckNotInShip" : "deckUnavailable"), d.label, item.size >= 2);
		const hold = HOLD_ACTIONS.has(id);
		if (!quick && !hold) return `<button type="button" class="cursor-interaction dt-action${markOf(id)}" data-key="${esc(id)}" data-cmd="${esc(id)}"${disabled(off)}>${icon(glyph)}${esc(text)}</button>`;
		const idle = hold ? (held?.key === id ? t("deckHolding") : t("deckHold")) : t(EMOTE_ICON.has(id) ? "deckEmote" : "deckAction");
		return key({ key: id, glyph, name: text, status: marks.get(id) === "ok" ? t("deckAccepted") : noShip ? t("deckNotInShip") : off ? t("deckUnavailable") : idle, off, id, hold });
	}

	// ---------- Emotes menu ----------
	function emotePage() {
		const back = `<button type="button" class="cursor-interaction dt-back" data-key="back" data-pick="close">${icon("arrow-left")}${esc(t("deckBack"))}</button>`;
		const known = new Set(emotes.map((e) => e.name));
		const groups = EMOTE_GROUPS.map(([id, glyph, list]) => [t(`deckGroup_${id}`), glyph, list.map(([n]) => `emote_${n}`).filter((n) => known.has(n))]);
		const placed = new Set(groups.flatMap(([, , list]) => list));
		const others = emotes.map((e) => e.name).filter((n) => !placed.has(n));
		if (others.length) groups.push([t("deckGroup_others"), "smile-plus", others]);
		const off = !spawned();
		const cells = groups
			.filter(([, , list]) => list.length)
			.map(
				([name, glyph, list]) => `<div class="dt-box dt-emotegroup">${caption(glyph, name)}<div class="dt-elist">${list
					.map((n) => {
						const fav = favs.includes(n);
						return `<div class="dt-erow" data-key="${esc(n)}"><button type="button" class="cursor-interaction dt-emotekey${markOf(n)}" data-cmd="${esc(n)}"${disabled(off)}>${icon(EMOTE_ICON.get(n) ?? "smile")}<span>${esc(label(n))}</span><span class="dt-checked">${icon("check")}</span></button><button type="button" class="cursor-interaction dt-fav" data-fav="${esc(n)}" aria-pressed="${fav}" aria-label="${esc(t(fav ? "deckFavRemove" : "deckFavAdd").replace("{0}", label(n)))}" title="${esc(t(fav ? "deckFavRemove" : "deckFavAdd").replace("{0}", label(n)))}">${icon("star")}</button></div>`;
					})
					.join("")}</div></div>`,
			)
			.join("");
		const count = favs.filter((n) => known.has(n)).length;
		return `<div class="dt-emtbar">${back}<strong class="dt-name">${esc(t("deckEmotes"))} <span class="dt-count">${emotes.length}</span></strong><span class="dt-favcount">${icon("star")}<span>${esc(t("deckFavCount").replace("{0}", count).replace("{1}", FAV_MAX))}</span></span><div class="dt-emtstatus" role="status" aria-live="polite" aria-atomic="true">${note ? noteHtml() : ""}</div></div>
			<div class="dt-emotegrid">${cells}</div>${emotes.length ? "" : `<p class="dt-favempty">${esc(t("deckEmotesEmpty"))}</p>`}<div class="dt-emotebottom">${back}</div>`;
	}

	// ---------- Drawing ----------
	const noteHtml = () => `${icon(note.mode === "warn" ? "triangle-alert" : note.mode === "ok" ? "check" : "radio")}${esc(note.text)}`;
	function draw() {
		drawTabs();
		for (const h of hosts) h.redraw();
		drawMenu();
	}
	function drawTabs() {
		// Nothing to draw while another tab is shown.
		if (!root.isConnected || root.closest("[hidden]")) return;
		const page = emotesOpen ? emotePage() : view === "keys" ? keyPage() : view === "sheet" ? sheetPage() : actorPage();
		const next = document.createElement("div");
		next.innerHTML = `<section class="dt-page" data-key="${emotesOpen ? "emotes" : view}" id="dt-${emotesOpen ? "emotes" : view}">${page}</section>`;
		const shell = document.createElement("div");
		shell.className = "dt-center";
		shell.append(...next.childNodes);
		morph(center, shell);
		const ctxNext = document.createElement("div");
		ctxNext.className = "dt-context";
		ctxNext.innerHTML = drawContext();
		ctxNext.hidden = emotesOpen;
		morph(context, ctxNext);
		const fb = document.createElement("div");
		fb.className = "dt-feedback";
		fb.setAttribute("role", "status");
		fb.setAttribute("aria-live", "polite");
		fb.setAttribute("aria-atomic", "true");
		if (note && !emotesOpen) {
			fb.dataset.status = note.mode;
			fb.innerHTML = noteHtml();
		}
		morph(feedback, fb);
		ecg.wake();
	}

	/** Emotes menu opened from a view: over the page, as a view has no room of its own for it. */
	let menu = null;
	function drawMenu() {
		if (!menu) return;
		const next = document.createElement("div");
		next.className = "dt-menupage";
		next.innerHTML = emotePage();
		morph(menu.firstElementChild, next);
	}
	function openMenu() {
		if (menu) return;
		menu = document.createElement("dialog");
		menu.className = "dt-look dt-menu";
		menu.setAttribute("aria-label", t("deckEmotes"));
		menu.append(document.createElement("div"));
		menu.addEventListener("close", () => {
			menu?.remove();
			menu = null;
			note = null;
		});
		listen(menu);
		(document.fullscreenElement ?? document.body).append(menu);
		drawMenu();
		menu.showModal();
	}

	function say(text, mode = "") {
		if (text && mode === "warn") for (const h of hosts) h.warn?.(text);
		clearTimeout(noteTimer);
		note = text ? { text, mode } : null;
		if (note && mode) noteTimer = setTimeout(() => say(""), 3500);
		draw();
	}
	function mark(k, kind, ms) {
		marks.set(k, kind);
		if (ms)
			setTimeout(() => {
				if (marks.get(k) === kind) marks.delete(k);
				draw();
			}, ms);
	}

	// ---------- Commands ----------
	/** The game may answer before the hold is over: the key stays busy for the whole charge. A refusal shows at once. */
	async function chargePing(el, ms) {
		const over = new Promise((done) => setTimeout(done, ms));
		const r = await ctx.send(PING, el, false, ms);
		if (r?.ok) await over;
		return r;
	}
	async function run(k, labelText, doSend, sending = t("deckSending")) {
		if (marks.get(k) === "busy") return;
		mark(k, "busy");
		say(`${labelText} · ${sending}`);
		let r = null;
		try {
			r = await doSend();
		} catch {
			r = { ok: false, reason: t("deckUnavailable") };
		}
		marks.delete(k);
		if (r === null) return say("");
		if (r.ok) {
			mark(k, "ok", 1100);
			say(`${labelText} · ${t("deckDone")}`, "ok");
		} else {
			mark(k, "alert", 1600);
			say(`${labelText} · ${r.reason ?? t("deckFailed")}`, "warn");
		}
	}
	function onCommand(el) {
		const name = el.dataset.cmd;
		if (name.startsWith("morse:") && name !== SOS) {
			const item = [...hosts].map((h) => h.morseItem?.(name.slice(6))).find(Boolean);
			if (!item) return;
			const { text, light, unitMs, repeat } = item.settings;
			const body = { text, light: light === "auto" ? (inShip() ? "ship_lights" : "flashlight") : light, unitMs, repeat };
			return run(name, el.querySelector(".dt-klabel, .dt-hlabel")?.textContent ?? text, () => ctx.morse(state?.morse?.playing ? null : body, el));
		}
		if (name === SOS) {
			const playing = !!state?.morse?.playing;
			return run(SOS, t("deckSos"), () => ctx.morse(playing ? null : { text: "SOS", light: inShip() ? "ship_lights" : "flashlight" }, el));
		}
		if (name === HELMET && breathable() === false && helmetAsk <= now()) {
			helmetAsk = now() + 4000;
			setTimeout(draw, 4100);
			return say(t("deckHelmetAsk"), "warn");
		}
		helmetAsk = 0;
		run(name, label(name), () => ctx.send(name, el));
	}
	function onFunction(el) {
		if (el.getAttribute("aria-disabled") === "true") return say(el.title); // display only
		const id = el.dataset.fn;
		const f = fn(id);
		const mode = el.dataset.mode ?? (id === POWER && f?.state === "off" ? "on" : "toggle");
		run(id === POWER ? "power" : `fn:${id}`, f?.label ?? id, () => ctx.press(id, el, mode, false));
	}
	function onFavorite(el) {
		const name = el.dataset.fav;
		const next = toggleFavorite(favs, name);
		if (next === null) return say(t("deckFavFull").replace("{0}", FAV_MAX), "warn");
		const added = next.length > favs.length;
		favs = next;
		saveFavs();
		say(`${label(name)} · ${t(added ? "deckFavAdded" : "deckFavRemoved")}`, "ok");
	}
	function openEmotes(open) {
		emotesOpen = open && view !== "sheet";
		note = null;
		draw();
		(emotesOpen ? root.querySelector(".dt-back") : root.querySelector('[data-pick="open"]'))?.focus({ preventScroll: true });
	}

	// Power off: hold 1.5 s (releasing or leaving the button cancels).
	// Charged ping: releasing sends it, leaving the button cancels.
	const heldMs = () => Math.min(CHARGE_MAX_MS, performance.now() - held.start);
	function stopHold(cancelled = true) {
		if (!held) return;
		clearTimeout(held.timer);
		clearInterval(held.tick);
		const text = t(held.key === CHARGED ? "deckPingCancelled" : "deckHoldCancelled");
		held = null;
		if (cancelled) say(text, "warn");
		else draw();
	}
	function startCharge(el, token) {
		if (marks.get(CHARGED) === "busy") return;
		held = {
			key: CHARGED,
			token,
			el,
			start: performance.now(),
			timer: setTimeout(sendCharge, CHARGE_MAX_MS),
			tick: setInterval(() => {
				const line = held.el.querySelector(".dt-kstate");
				if (line) line.textContent = seconds(heldMs());
			}, 100),
		};
		say(t("deckPingRelease"));
	}
	function sendCharge() {
		const { el } = held;
		const ms = chargeFor(heldMs());
		stopHold(false);
		sendPing(el, ms);
	}
	function sendPing(el, ms, button = null) {
		if (marks.get(CHARGED) === "busy") return;
		charge = ms;
		chargeButton = button;
		if (el.disabled) return say(t("deckPingCancelled"), "warn");
		run(CHARGED, t("deckPingCharged"), () => chargePing(el, charge), charge ? `${t("deckCharging")} ${seconds(charge)}` : undefined);
	}
	function setCharge(opts) {
		chargeOpts = { ...chargeOpts, ...opts };
		safeSet(CHARGE_KEY, JSON.stringify(chargeOpts));
		draw();
	}
	function onChargeTime() {
		setCharge({ pick: (chargeOpts.pick + 1) % chargeOpts.times.length });
		say(`${t("deckPingTime")} · ${shortTime(chargeOpts.times[chargeOpts.pick])}`, "ok");
	}
	/** Pointer or key released on the button. */
	const letGo = () => (held.key === CHARGED ? sendCharge() : stopHold());
	function startHold(el, token) {
		if (held || el.disabled) return;
		if (el.hasAttribute("data-charge")) return startCharge(el, token);
		held = {
			key: el.dataset.key,
			token,
			el,
			timer: setTimeout(() => {
				const target = held?.el;
				stopHold(false);
				if (target && target.dataset.hold !== POWER) run(target.dataset.key, target.querySelector(".dt-klabel")?.textContent ?? "", () => ctx.send(target.dataset.hold, target, true));
				else if (target) run("power", t("deckPowerCut"), () => ctx.press(POWER, target, "off", true));
			}, HOLD_MS),
		};
		say(t("deckRelease"));
	}

	// A tap or a click on a box title folds it or opens it again (buttons in the title keep their own job).
	const flipFold = (e) => {
		const head = e.target.closest?.("[data-fold]");
		if (!head || !root.contains(head) || !ctx.fold?.active() || e.target.closest("button") || head.hasAttribute("data-fold-open")) return false;
		e.preventDefault();
		ctx.fold.toggle(head.dataset.fold);
		draw();
		return true;
	};
	root.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && e.target.matches?.("[data-fold]") && flipFold(e));
	/** Commands of the buttons drawn here, in the tabs, a view or the Emotes menu over it (`enabled`: not while editing). */
	function listen(host, enabled = () => true) {
		host.addEventListener("click", (e) => {
			if (!enabled() || (host === root && flipFold(e))) return;
			const b = e.target.closest("button");
			if (!b || b.disabled || !host.contains(b)) return;
			if (b.dataset.pick) {
				if (host === root) return openEmotes(b.dataset.pick === "open");
				return b.dataset.pick === "open" ? openMenu() : menu?.close();
			}
			if (b.dataset.fav) return onFavorite(b);
			if (b.hasAttribute("data-chargetime")) return onChargeTime();
			if (b.dataset.charge) return sendPing(b, chargeOpts.times[b.dataset.charge], Number(b.dataset.charge));
			if (b.matches(HELD_KEYS)) return; // pointer and keys below
			if (b.dataset.fn) return onFunction(b);
			if (b.dataset.cmd) return onCommand(b);
		});
		host.addEventListener("pointerdown", (e) => {
			const b = e.target.closest(HELD_KEYS);
			if (!b || e.button !== 0 || b.disabled || !enabled()) return;
			e.preventDefault();
			b.setPointerCapture?.(e.pointerId);
			startHold(b, e.pointerId);
		});
		host.addEventListener("pointerup", (e) => held && held.token === e.pointerId && letGo());
		host.addEventListener("pointercancel", (e) => held && held.token === e.pointerId && stopHold());
		// A long press must not open the browser's menu.
		host.addEventListener("contextmenu", (e) => enabled() && e.target.closest?.(HELD_KEYS) && e.preventDefault());
		host.addEventListener("pointermove", (e) => {
			if (!held || held.token !== e.pointerId) return;
			const r = held.el.getBoundingClientRect();
			if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) stopHold();
		});
		host.addEventListener("keydown", (e) => {
			const b = e.target.closest?.(HELD_KEYS);
			if (b && enabled() && (e.key === " " || e.key === "Enter")) {
				e.preventDefault();
				if (!e.repeat) startHold(b, "key");
			}
			if (host === root && e.key === "Escape" && emotesOpen) openEmotes(false);
		});
		host.addEventListener("keyup", (e) => {
			if (held?.token === "key" && (e.key === " " || e.key === "Enter")) letGo();
		});
	}
	listen(root);
	// A key released in another window is never seen.
	window.addEventListener("blur", () => stopHold());
	root.addEventListener("toggle", (e) => {
		if (e.target.tagName !== "DETAILS") return;
		detailsOpen = e.target.open;
		if (ctx.fold && physioOpen() !== e.target.open) ctx.fold.toggle("deck:sheet-physio");
	}, true);

	return {
		root,
		/** Shows a tab (`actor`, `keys`, `sheet`) inside `panel`; the Emotes menu closes when the tab changes. */
		mount(panel, next) {
			if (next !== view) {
				emotesOpen = false;
				note = null;
				stopHold(false);
			}
			view = next;
			if (root.parentElement !== panel) panel.append(root);
			draw();
		},
		setState(s) {
			state = s;
			draw();
		},
		/** State for the parts shown in a view, which draws them itself (`item`). */
		feed(s) {
			state = s;
			drawMenu();
		},
		/** Summary of the character over the Ship tab: the bars of the RPG sheet, and the air when it cannot be breathed. */
		summary: () =>
			`${bar("heart-pulse", t("deckHealth"), pct("health"), "ok", cap("health"))}${bar("wind", t("deckOxygen"), pct("oxygen"), "cool", cap("oxygen"))}${bar("utensils", t("deckFood"), pct("hunger"), "cool", cap("hunger"))}${bar("droplet", t("deckWater"), pct("thirst"), "cool", cap("thirst"))}${breathable() === false ? `<span class="dt-inline dt-state dt-airwarn dt-alert">${icon("triangle-alert")}<span class="dt-airword">${esc(t("deckNoAir"))}</span></span>` : ""}`,
		/** Markup of one item of a view (`deckStyleOf` gives its style). */
		item: itemHtml,
		/**
		 * Makes the parts drawn in `host` work: `redraw` is called when a part changes without a new state (command sent,
		 * favorite), `warn` with a refusal to show, `morseItem(id)` gives a Morse item, `enabled` is false while editing.
		 * Returns the function that keeps the pulse traces moving, to call after drawing.
		 */
		attach(host, opts) {
			hosts.add(opts);
			listen(host, opts.enabled);
			const monitor = createEcgMonitor(host);
			return () => monitor.wake();
		},
		/** Actions of the game (`GET /api/v1/actions` groups). */
		setActions(groups) {
			actions = new Map(groups.flatMap((g) => g.actions.map((a) => [a.name, a.label])));
			emotes = groups.find((g) => g.category === "player_emotes")?.actions ?? [];
			draw();
		},
		/** Language changed: texts drawn again. */
		redraw: draw,
		/** Charged ping choices (`readCharge`), changed from the options. */
		charge: () => chargeOpts,
		setCharge,
		/** Favorite emotes (tests). */
		favorites: () => [...favs],
	};
}
