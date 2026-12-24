// SPDX-License-Identifier: MPL-2.0
// « Ships » page (ships.html): every hologram of the app, to look at without the game. Nothing here comes from the
// game: the landing gear, the VTOL, the wings, the door and the flame follow the buttons of the page.

import { between, canDraw, draw, mul, readColours, turn, VIEWPOINTS } from "./holo-draw.js";
import { CONCEPTS, NAMES_CHECKED, SHIP_NAMES } from "./holo-names.js";
import { createHologram, findHull, flameOf, meshOf } from "./holo.js";
import { I18N } from "./i18n.js";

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
const FLAMES = { off: { engines: false }, cruise: { speed: 130 }, boost: { speed: 200, boost: true }, quantum: { jump: true } };

const SHIPS = Object.entries(SHIP_NAMES).flatMap(([maker, names]) => Object.entries(names).map(([id, name]) => ({ id, name, maker, hull: findHull(id) })));

/** Does the drawing of this ship have this movement? */
function canMove(hull, move) {
	const m = hull.moves;
	if (move === "gear") return !!m?.gear?.length;
	if (move === "vtol") return !!m?.vtol;
	return !!m?.wings?.some((w) => (w.by ?? "wings") === move);
}

/** Zoom of the large view when it opens: the longest ships still fit from every side. */
const ZOOM = 0.8;

const on = { gear: false, vtol: false, wings: true, door: false };
let listView = "top";
let flame = "cruise";
/** Ship open in large, or `null`. */
let ship = null;
let view = VIEWS.three;
/** Ready-made view the ship is turning to, or `null` once turned by hand. */
let goal = null;
let chosen = "three";
let zoom = ZOOM;

const still = matchMedia("(prefers-reduced-motion: reduce)");
/** What the hologram reads (`hologramData`), from the buttons instead of the game. */
const dataOf = (s) => ({ id: s.id, hull: s.hull, name: s.name, mode: "", speed: 0, boost: false, jump: false, engines: true, shields: null, hullLevel: "none", ...on, ...FLAMES[flame] });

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
function paint(canvas) {
	const s = shipOf.get(canvas);
	const pose = Object.fromEntries(MOVES.map((m) => [m, canMove(s.hull, m) ? +on[m] : +(m === "wings")]));
	draw(canvas, { view: VIEWS[listView], zoom: 0.6, lift: listView === "top" ? 0.04 : 0, lite: true, still: true, t: 0, f: flameOf({ ...dataOf(s), ...FLAMES.cruise }, 200), ...pose, ship: meshOf(s.hull) });
}
const repaint = () => seen.forEach(paint);

const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function matching(query) {
	const words = plain(query).split(/\s+/).filter(Boolean);
	return SHIPS.filter((s) => words.every((w) => plain(`${s.maker} ${s.name}`).includes(w)));
}
let shown = SHIPS;
function list() {
	watcher.disconnect();
	seen.clear();
	shown = matching($("ships-search").value);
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
	}
	return { view, zoom, busy: !!goal || fingers.size > 0 };
});
const stage = holo.canvas;
stage.classList.add("holo-large");
stage.tabIndex = 0;
stage.setAttribute("role", "img");
$("ship-stage").append(stage);

function look(id) {
	goal = VIEWS[id];
	chosen = id;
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
const flameButtons = row("ship-flames", Object.keys(FLAMES), (id) => {
	flame = id;
	marks();
});
for (const b of [...listViews, ...shipViews]) b.textContent = t(`holo_${b.dataset.id}`);
for (const b of flameButtons) b.textContent = t(`shipsFlame_${b.dataset.id}`);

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
	for (const b of flameButtons) b.setAttribute("aria-pressed", String(b.dataset.id === flame));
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
	fingers.clear();
	marks();
});
$("ships-search").addEventListener("input", list);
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
$("ship-prev").setAttribute("aria-label", t("shipsPrevious"));
$("ship-next").setAttribute("aria-label", t("shipsNext"));
$("ship-hint").textContent = t("shipsHint");
$("ship-close").textContent = t("close");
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
