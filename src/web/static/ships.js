// SPDX-License-Identifier: MPL-2.0
// « Ships » page (ships.html): every hologram of the app, to look at without the game. Nothing here comes from the
// game: the landing gear, the VTOL, the wings, the door, the flame, the shields and the hull follow the buttons.

import { between, canDraw, draw, mul, readColours, turn, VIEWPOINTS } from "./holo-draw.js";
import { CONCEPTS, NAMES_CHECKED, SHIP_NAMES } from "./holo-names.js";
import { createHologram, findHull, flameOf, meshOf } from "./holo.js";
import { I18N } from "./i18n.js";
import { shieldLayout } from "./shieldviz.js";
import { applyTheme, readTheme, THEMES } from "./themes.js";

const $ = (id) => document.getElementById(id);

/** Same choice as the app (app.js): the language kept on this device, else the browser's. */
function language() {
	let kept = null;
	try {
		kept = localStorage.getItem("sctd-lang");
	} catch {
		/* storage unavailable */
	}
	return kept === "fr" || kept === "en" ? kept : (navigator.language || "").toLowerCase().startsWith("fr") ? "fr" : "en";
}
const lang = language();
const t = (key) => I18N[lang][key];

/** From below, turned: where the landing gear shows best. */
const VIEWS = { ...VIEWPOINTS, low: turn([-1.75, 0, 0], [0, 0, 2.45]) };
const VIEW_IDS = ["top", "three", "low", "side", "front", "back", "bottom"];
const MOVES = ["gear", "vtol", "wings", "door"];
/** Engines: what they do, and where the speed slider goes. */
const FLAMES = { off: { engines: false, at: 0 }, stop: { at: 0 }, cruise: { at: 60 }, boost: { boost: true, at: 100 }, quantum: { jump: true, at: 100 } };
/** Speed of a full flame, in m/s: the slider is in % of it, since each ship has its own top speed. */
const TOP = 200;
const faces = (...percents) => shieldLayout(["front", "right", "back", "left"].map((id, i) => ({ id, percent: percents[i], level: percents[i] > 50 ? "ok" : percents[i] > 20 ? "warn" : "bad" })), 0, "ok", false);
const SHIELDS = { full: faces(90, 79, 74, 85), hit: faces(88, 42, 18, 70), down: faces(0, 0, 0, 0), none: null };
const HULL_LEVELS = ["ok", "warn", "bad"];

const SHIPS = Object.entries(SHIP_NAMES).flatMap(([maker, names]) => Object.entries(names).map(([id, name]) => ({ id, name, maker, hull: findHull(id) })));

/** Does the drawing of this ship have this movement? */
function canMove(hull, move) {
	const m = hull.moves;
	if (move === "gear") return !!m?.gear?.length;
	if (move === "vtol") return !!m?.vtol;
	return !!m?.wings?.some((w) => (w.by ?? "wings") === move);
}

/** Zoom of the large view when it opens: the ship sits inside its shields. */
const ZOOM = 0.6;
/** Closer than this, the ship covers its shields: they are left out. */
const RING_ZOOM = 0.75;

const on = { gear: false, vtol: false, wings: true, door: false };
let listView = "top";
let flame = "cruise";
let speed = FLAMES.cruise.at;
let shield = "full";
let hullLevel = "ok";
let spin = false;
/** Ship open in large, or `null`. */
let ship = null;
let view = VIEWS.three;
/** Ready-made view the ship is turning to, or `null` once turned by hand. */
let goal = null;
let chosen = "three";
let zoom = ZOOM;

const still = matchMedia("(prefers-reduced-motion: reduce)");
/** What the hologram reads (`hologramData`), from the buttons instead of the game. */
const dataOf = (s) => ({ id: s.id, hull: s.hull, name: s.name, mode: "", boost: false, jump: false, engines: true, shields: null, hullLevel, ...on, ...FLAMES[flame], speed: (speed / 100) * TOP });

// List: a card is a still picture, drawn when it comes on screen and again when a button changes.
const seen = new Set();
const watcher = new IntersectionObserver(
	(entries) => {
		for (const { target, isIntersecting } of entries) {
			if (isIntersecting) {
				seen.add(target);
				paint(target);
			} else seen.delete(target);
		}
	},
	{ rootMargin: "100px" },
);
const shipOf = new WeakMap();
/** Where each movement of the list is, from 0 to 1, on its way to its button. */
const pose = { gear: 0, vtol: 0, wings: 1, door: 0 };
const ease = (x) => x * x * (3 - 2 * x);
function paint(canvas) {
	const s = shipOf.get(canvas);
	const shape = Object.fromEntries(MOVES.map((m) => [m, canMove(s.hull, m) ? (m === "wings" ? pose[m] : ease(pose[m])) : +(m === "wings")]));
	const worn = { worn: +(hullLevel !== "ok"), danger: +(hullLevel === "bad") };
	draw(canvas, { view: VIEWS[listView], zoom: 0.6, lift: listView === "top" ? 0.04 : 0, lite: true, still: true, t: 0, ring: SHIELDS[shield], f: flameOf(dataOf(s), TOP), ...shape, ...worn, ship: meshOf(s.hull) });
}
let painting = 0;
let before = 0;
/** Draws the list again, and keeps on while a landing gear or a wing is moving. */
function repaint() {
	if (!painting) painting = requestAnimationFrame(frame);
}
function frame(now) {
	painting = 0;
	const dt = before ? Math.min(0.1, (now - before) / 1000) : 0;
	let moving = false;
	for (const m of MOVES) {
		const most = still.matches ? 1 : dt / (m === "wings" ? 4 : 1.6);
		pose[m] += Math.max(-most, Math.min(most, +on[m] - pose[m]));
		if (pose[m] !== +on[m]) moving = true;
	}
	// Behind the large view, the list goes straight to its place.
	if (ship) for (const m of MOVES) pose[m] = +on[m];
	seen.forEach(paint);
	before = moving && !ship ? now : 0;
	if (before) repaint();
}

const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function matching(query) {
	const words = plain(query).split(/\s+/).filter(Boolean);
	return SHIPS.filter((s) => words.every((w) => plain(`${s.maker} ${s.name}`).includes(w)));
}
/** The ships drawn exactly like this one, itself left out. */
const twins = (s) => SHIPS.filter((other) => other.hull === s.hull && other !== s);
/** The first ship of each drawing. */
const oneEach = (ships) => ships.filter((s, i) => ships.findIndex((other) => other.hull === s.hull) === i);
const SAME_KEY = "sctd-ships-hide-same";
let hideSame = false;
try {
	hideSame = localStorage.getItem(SAME_KEY) === "1";
} catch {
	/* storage unavailable */
}
let shown = SHIPS;
function list() {
	watcher.disconnect();
	seen.clear();
	// Search first: a hidden variant is still found by its own name.
	const found = matching($("ships-search").value);
	shown = hideSame ? oneEach(found) : found;
	$("ships-same").setAttribute("aria-pressed", String(hideSame));
	const makers = shown.reduce((m, s) => m.set(s.maker, [...(m.get(s.maker) ?? []), s]), new Map());
	$("ships-list").replaceChildren(
		...[...makers].map(([maker, ships]) => {
			const section = document.createElement("section");
			section.className = "ships-maker";
			const h = document.createElement("h2");
			h.textContent = maker;
			const grid = document.createElement("div");
			grid.className = "ships-grid";
			grid.append(
				...ships.map((s) => {
					const card = document.createElement("button");
					card.type = "button";
					card.className = "ship-card";
					const canvas = document.createElement("canvas");
					shipOf.set(canvas, s);
					watcher.observe(canvas);
					card.append(canvas, s.name);
					if (CONCEPTS.has(s.id)) {
						const tag = document.createElement("small");
						tag.textContent = t("shipsConcept");
						card.append(tag);
					}
					const hidden = hideSame ? twins(s) : [];
					if (hidden.length) {
						const more = document.createElement("small");
						more.textContent = `+${hidden.length}`;
						more.title = `${t("shipsSame")} ${hidden.map((other) => other.name).join(", ")}`;
						card.append(more);
					}
					card.addEventListener("click", () => open(s));
					return card;
				}),
			);
			section.append(h, grid);
			return section;
		}),
	);
	$("ships-count").textContent = shown.length ? t("shipsCount").replace("{0}", String(shown.length)) : t("shipsNone");
}

// Large view: live, it turns and zooms.
const holo = createHologram((_d, dt) => {
	if (goal) {
		const g = between(view, goal);
		const k = still.matches ? 1 : 1 - Math.exp(-dt * 8);
		if (Math.hypot(...g) < 0.004) {
			view = goal;
			goal = null;
		} else view = mul(turn(g.map((x) => x * k)), view);
	} else if (spin && !fingers.size) view = mul(view, turn([0, 0, dt * 0.6]));
	return { view, zoom, ring: zoom < RING_ZOOM ? SHIELDS[shield] : null, busy: !!goal || spin || fingers.size > 0 };
});
const stage = holo.canvas;
stage.classList.add("holo-large");
stage.tabIndex = 0;
stage.setAttribute("role", "img");
$("ship-stage").prepend(stage);

function look(id) {
	goal = VIEWS[id];
	chosen = id;
	spin = false;
	marks();
}
/** Turned by hand, in radians: `x` around the screen's horizontal, `y` around its vertical. */
function by(x, y) {
	goal = null;
	view = mul(turn([x, y, 0]), view);
	if (chosen) {
		chosen = null;
		marks();
	}
	holo.wake();
}
function zoomBy(k) {
	zoom = Math.max(0.4, Math.min(2.4, zoom * k));
	holo.wake();
}
function open(s) {
	ship = s;
	$("ship-name").textContent = `${s.maker} ${s.name}${CONCEPTS.has(s.id) ? ` (${t("shipsConcept")})` : ""}`;
	stage.setAttribute("aria-label", `${t("holoLabel")} ${s.name}`);
	const same = twins(s);
	$("ship-same").hidden = !same.length;
	$("ship-same").textContent = `${t("shipsSame")} ${same.map((other) => other.name).join(", ")}`;
	if (!$("ship").open) {
		zoom = ZOOM;
		view = VIEWS[listView];
		chosen = listView;
		goal = null;
		$("ship").showModal();
		stage.focus();
	}
	marks();
}
function step(d) {
	const i = shown.indexOf(ship);
	open(shown[(i + d + shown.length) % shown.length]);
}

/** Changes one movement. The gear never shows from above: the view moves to where it does. */
function toggle(move) {
	on[move] = !on[move];
	const hidden = (id) => id === "top" || id === "three";
	if (on[move] && move !== "wings") {
		const better = move === "gear" ? "low" : "side";
		if (ship) {
			if (hidden(chosen)) look(better);
		} else if (hidden(listView)) listView = better;
	}
	marks();
	repaint();
}

/** A row of buttons with its name in front. */
const group = (box, name) => {
	const label = document.createElement("span");
	label.textContent = t(`shipsGroup_${name}`);
	$(box).className = "ships-group";
	$(box).setAttribute("role", "group");
	$(box).setAttribute("aria-label", label.textContent);
	$(box).append(label);
};
for (const page of ["ships", "ship"]) for (const name of ["moves", "views", "flames", "shields", "hulls"]) group(`${page}-${name}`, name);
group("ships-colours", "colours");
const row = (box, ids, click) =>
	ids.map((id) => {
		const b = document.createElement("button");
		b.type = "button";
		b.className = "holo-btn";
		b.dataset.id = id;
		b.addEventListener("click", () => click(id));
		$(box).append(b);
		return b;
	});
const moveButtons = [...row("ships-moves", MOVES, toggle), ...row("ship-moves", MOVES, toggle)];
const listViews = row("ships-views", VIEW_IDS, (id) => {
	listView = id;
	marks();
	repaint();
});
const shipViews = row("ship-views", VIEW_IDS, look);
for (const [sign, label, k] of [["−", "shipsZoomOut", 1 / 1.2], ["+", "shipsZoomIn", 1.2]]) {
	const [b] = row("ship-views", [label], () => zoomBy(k));
	b.textContent = sign;
	b.setAttribute("aria-label", t(label));
}
const [spinner] = row("ship-views", ["spin"], () => {
	spin = !spin;
	goal = null;
	if (spin) {
		// From right above or below, the ship would only turn like a hand of a clock.
		if (chosen === "top" || chosen === "bottom") view = VIEWS.three;
		chosen = null;
	}
	marks();
});
spinner.textContent = t("holoSpin");
/** The same choice in the bar of the list and in the large view. */
const both = (name, ids, click) =>
	["ships", "ship"].flatMap((page) =>
		row(`${page}-${name}`, ids, (id) => {
			click(id);
			marks();
			repaint();
		}),
	);
const flameButtons = both("flames", Object.keys(FLAMES), (id) => {
	flame = id;
	speed = FLAMES[id].at;
});
const shieldButtons = both("shields", Object.keys(SHIELDS), (id) => (shield = id));
const hullButtons = both("hulls", HULL_LEVELS, (id) => (hullLevel = id));
// Colours: to try them on the ships, on this page only. The choice of the app is not changed.
let colours = readTheme();
const colourButtons = row("ships-colours", THEMES.map((c) => c.id), (id) => {
	colours = { id, accent: "" };
	applyTheme(colours);
	readColours();
	marks();
	repaint();
});
for (const b of [...listViews, ...shipViews]) b.textContent = t(`holo_${b.dataset.id}`);
for (const b of flameButtons) b.textContent = t(`shipsFlame_${b.dataset.id}`);
for (const b of shieldButtons) b.textContent = t(`shipsShield_${b.dataset.id}`);
for (const b of hullButtons) b.textContent = t(`shipsHull_${b.dataset.id}`);
for (const b of colourButtons) b.textContent = t(`theme_${b.dataset.id}`);
$("ship-speed-label").textContent = t("shipsSpeed");
$("ship-speed").addEventListener("input", (e) => {
	speed = Number(e.target.value);
	if (flame !== "cruise" && flame !== "boost") flame = "cruise";
	marks();
	repaint();
});

function marks() {
	for (const b of moveButtons) {
		const move = b.dataset.id;
		const able = b.parentElement.id === "ships-moves" || !ship || canMove(ship.hull, move);
		b.disabled = !able;
		b.setAttribute("aria-pressed", String(able && on[move]));
		b.textContent = t(`shipsMove_${move}`);
		b.title = able ? "" : t("shipsNoMove");
	}
	for (const b of listViews) b.setAttribute("aria-pressed", String(b.dataset.id === listView));
	for (const b of shipViews) b.setAttribute("aria-pressed", String(b.dataset.id === chosen));
	for (const [buttons, id] of [
		[flameButtons, flame],
		[shieldButtons, shield],
		[hullButtons, hullLevel],
		[colourButtons, colours.id],
	])
		for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.id === id));
	spinner.setAttribute("aria-pressed", String(spin));
	$("ship-speed").value = String(speed);
	$("ship-speed-value").textContent = `${speed}${lang === "fr" ? "\u00a0" : ""}%`;
	if (ship) holo.set(dataOf(ship));
}

const fingers = new Map();
stage.addEventListener("pointerdown", (e) => {
	fingers.set(e.pointerId, [e.clientX, e.clientY]);
	stage.setPointerCapture(e.pointerId);
});
const gap = () => {
	const [a, b] = [...fingers.values()];
	return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
};
stage.addEventListener("pointermove", (e) => {
	const from = fingers.get(e.pointerId);
	if (!from) return;
	const before = fingers.size === 2 ? gap() : 0;
	fingers.set(e.pointerId, [e.clientX, e.clientY]);
	if (before) return zoomBy(gap() / before);
	if (fingers.size === 1) by((e.clientY - from[1]) * 0.009, (e.clientX - from[0]) * 0.009);
});
for (const ev of ["pointerup", "pointercancel"]) stage.addEventListener(ev, (e) => fingers.delete(e.pointerId));
stage.addEventListener(
	"wheel",
	(e) => {
		e.preventDefault();
		zoomBy(Math.exp(-e.deltaY * 0.0012));
	},
	{ passive: false },
);
stage.addEventListener("keydown", (e) => {
	const move = { ArrowLeft: [0, -0.15], ArrowRight: [0, 0.15], ArrowUp: [-0.15, 0], ArrowDown: [0.15, 0] }[e.key];
	if (!move) return;
	e.preventDefault();
	by(...move);
});
$("ship-prev").addEventListener("click", () => step(-1));
$("ship-next").addEventListener("click", () => step(1));
// A click beside the window closes it.
$("ship").addEventListener("click", (e) => e.target === $("ship") && $("ship").close());
$("ship").addEventListener("close", () => {
	ship = null;
	spin = false;
	fingers.clear();
	marks();
});
$("ships-search").addEventListener("input", list);
$("ships-same").addEventListener("click", () => {
	hideSame = !hideSame;
	try {
		localStorage.setItem(SAME_KEY, hideSame ? "1" : "0");
	} catch {
		/* storage unavailable */
	}
	list();
});
let resized;
addEventListener("resize", () => {
	clearTimeout(resized);
	resized = setTimeout(repaint, 150);
});

document.documentElement.lang = lang;
document.title = `${t("shipsTitle")} — SC Telemetry Deck`;
$("ships-title").textContent = t("shipsTitle");
$("ships-back").textContent = t("shipsBack");
$("ships-search").placeholder = t("shipsSearch");
$("ships-search").setAttribute("aria-label", t("shipsSearch"));
$("ships-same").textContent = t("shipsHideSame");
$("ship-prev").setAttribute("aria-label", t("shipsPrevious"));
$("ship-next").setAttribute("aria-label", t("shipsNext"));
$("ship-hint").textContent = t("shipsHint");
$("ship-close").setAttribute("aria-label", t("close"));
$("ship-close").title = t("close");
$("ships-drawn").textContent = `${t("shipsDrawn")} ${t("shipsChecked").replace("{0}", NAMES_CHECKED)}`;
$("ships-unofficial").textContent = t("aboutUnofficial");
$("ships-fankit").textContent = t("aboutFankit");
$("ships-licence").textContent = t("shipsLicence");
$("ships-source").textContent = t("shipsSource");
if (canDraw()) {
	readColours();
	marks();
	list();
} else $("ships-count").textContent = t("shipsNoWebgl");
