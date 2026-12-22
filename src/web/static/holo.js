// SPDX-License-Identifier: MPL-2.0
// Hologram of the ship being flown, in the middle of the shield ring (shieldviz.js) and in a large view (holo-view.js).
// Which drawing: the game's class name, as sent in the ship model. The flame follows what the game sends: speed, boost,
// engines on or off, quantum travel. The game sends neither the thrust nor the top speed: a full flame is the highest
// speed seen for this ship and master mode while the page is open, and speeding up makes it a little longer.
// Ships with `moves` (holo-data.js) also lower their landing gear, turn their engines for VTOL and fold their wings. On every ship, the hull
// level colours the outline, then the whole ship when it is in danger.
// A ship with no drawing yet, or a browser without WebGL, keeps the app icon.

import { HULLS } from "./holo-data.js";
import { canDraw, draw, readColours, VIEWPOINTS } from "./holo-draw.js";
import { buildHull } from "./holo-mesh.js";

/** Pictures offered in ⚙ Options, the default first. */
export const SHIP_PICTURES = ["holo", "icon"];

/** Full flame before the ship has shown better, in m/s. */
const FLOOR = { ship: 200, ground: 25 };
/** Time between two pictures: 30 per second, 20 when only the flame flickers. */
const FRAME_MS = 1000 / 30;
const CALM_MS = 1000 / 20;

/** Out, or on its way out. */
const DOWN = ["on", "moving-on"];

const byId = new Map(HULLS.flatMap((h) => h.ids.map((id) => [id, h])));

/** `ANVL_Arrow` as the game wrote it, in lower case, from the ship model of `/api/v1/ship/status`. */
export const classId = (model) => (model ? [model.code, ...model.name.split(" ")].filter(Boolean).join("_").toLowerCase() : "");

/**
 * Drawing of a ship: its class name, else the same without its last words (a paint or mission variant), else a longer
 * known name that starts the same way. `null` when the ship is not drawn.
 */
export function findHull(id) {
	const words = id.split("_");
	for (let n = words.length; n >= 2; n--) {
		const hull = byId.get(words.slice(0, n).join("_"));
		if (hull) return hull;
	}
	if (words.length < 2) return null;
	for (const [known, hull] of byId) if (known.startsWith(`${id}_`)) return hull;
	return null;
}

/**
 * What the hologram needs, from the « state » event; `null` = show the app icon instead (outside a ship, not drawn).
 * @param {any} status `/api/v1/ship/status`
 * @param {{ id: string, state: string }[] | null | undefined} functions `/api/v1/ship/functions`
 */
export function hologramData(status, functions) {
	if (!status?.available || !status.model) return null;
	const id = classId(status.model);
	const hull = findHull(id);
	if (!hull) return null;
	const speed = Number(status.instruments?.find((i) => i.id === "speed")?.text);
	return {
		id,
		hull,
		name: [status.model.manufacturerShort, status.model.name].filter(Boolean).join(" "),
		speed: Number.isFinite(speed) ? speed : 0,
		mode: status.masterMode ?? "",
		boost: !!status.boostEngaged,
		jump: status.quantum?.state === "traveling",
		engines: functions?.find((f) => f.id === "power_engines")?.state !== "off",
		shields: status.shields ?? null,
		gear: DOWN.includes(functions?.find((f) => f.id === "gear")?.state),
		vtol: DOWN.includes(functions?.find((f) => f.id === "vtol")?.state),
		// Folded only when the game says so: many ships have nothing to fold, and send nothing.
		wings: !["off", "moving-off"].includes(functions?.find((f) => f.id === "transform")?.state),
		// Open only when the game says that the doors are no longer closed.
		door: ["off", "moving-off"].includes(functions?.find((f) => f.id === "doors_closed")?.state),
		hullLevel: status.instruments?.find((i) => i.id === "hull")?.level ?? "none",
	};
}

/**
 * Highest speed seen, per ship and master mode. A jump or a boost does not count, nor the speed kept just after them
 * (until the ship is back under its known top): they would make every later flame too short.
 */
export function speedMemory() {
	const seen = new Map();
	let coasting = "";
	return (d) => {
		const key = `${d.id}:${d.mode}`;
		const top = seen.get(key) ?? FLOOR[d.hull.kind];
		if (d.boost || d.jump) coasting = d.id;
		else if (coasting !== d.id || d.speed <= top) {
			coasting = "";
			if (d.speed > top) seen.set(key, d.speed);
		}
		return seen.get(key) ?? top;
	};
}

/**
 * Flame to reach: `len` length, `wide` width, `boost` and `q` (quantum) colours from 0 to 1.
 * @param {{ speed: number, boost: boolean, jump: boolean, engines: boolean }} d
 * @param {number} top speed of a full flame
 * @param {number} gain speed gained in the last moments, in m/s (negative when slowing down)
 */
export function flameOf(d, top, gain = 0) {
	if (d.jump) return { len: 2.1, wide: 1.1, boost: 0, q: 1 };
	if (!d.engines) return { len: 0, wide: 0.6, boost: 0, q: 0 };
	const part = Math.min(1, Math.max(0, d.speed / top));
	const push = Math.max(-0.25, Math.min(0.45, (gain / top) * 2));
	const boost = d.boost ? 1 : 0;
	// Hovering on turned engines takes thrust, even without moving.
	const least = d.vtol && d.hull?.moves?.vtol ? 0.6 : 0.12;
	return { len: Math.max(least, 0.18 + 0.95 * part + 0.6 * boost + push), wide: 0.75 + 0.25 * part + 0.2 * boost, boost, q: 0 };
}

const meshes = new Map();
/** Mesh of a drawing, built once. */
export function meshOf(hull) {
	if (!meshes.has(hull)) meshes.set(hull, buildHull(hull.parts, hull.round, hull.volume, hull.moves));
	return meshes.get(hull);
}

/** Changes with the theme or the accent: every hologram is drawn again in the new colours. */
let palette = 0;
function watchTheme() {
	if (palette) return;
	palette = 1;
	readColours();
	new MutationObserver(() => {
		readColours();
		palette++;
		for (const wake of awake) wake();
	}).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });
}
/** Holograms on the page. One taken off is forgotten at its next picture. */
const awake = new Set();
const topSpeed = speedMemory();

/** The only canvas drawn while the large view covers the page, or `null`. */
let front = null;
export function showOnly(canvas) {
	front = canvas;
	for (const wake of awake) wake();
}

/** Scrolled out of the screen: nothing is drawn until it comes back. */
const outside = new WeakSet();
const wakeOf = new WeakMap();
let watcher;
function watchScreen(canvas, wake) {
	wakeOf.set(canvas, wake);
	watcher ??= new IntersectionObserver((seen) => {
		for (const { target, isIntersecting } of seen) {
			if (isIntersecting) {
				outside.delete(target);
				wakeOf.get(target)?.();
			} else outside.add(target);
		}
	});
	watcher.observe(canvas);
}

/**
 * A live hologram: a canvas that draws itself while there is something moving, and only while it is on screen.
 * `picture()` gives what the place needs at each frame: `view`, `zoom`, `lift`, `ring`, `lite`, and `busy` (keep drawing).
 * @param {(d: ReturnType<typeof hologramData>, dt: number) => object} [picture]
 */
export function createHologram(picture = () => ({})) {
	const canvas = document.createElement("canvas");
	canvas.className = "holo";
	canvas.hidden = true;
	const still = matchMedia("(prefers-reduced-motion: reduce)");
	const flame = { len: 0, wide: 0.6, boost: 0, q: 0 };
	let data = null;
	const pose = { gear: 0, vtol: 0, wings: 1, door: 0, worn: 0, danger: 0 };
	let fresh = true;
	let slow = 0;
	let roll = 0;
	let last = 0;
	let pending = false;
	let pace = FRAME_MS;
	let drawn = "";

	function frame(now) {
		pending = false;
		if (!canvas.isConnected) awake.delete(wake);
		if (!data || !canvas.isConnected || outside.has(canvas) || (front && front !== canvas)) {
			last = 0;
			return;
		}
		if (last && now - last < pace - 4) return wake();
		if (!canvas.clientWidth) {
			last = 0;
			return;
		}
		const dt = last ? Math.min(0.1, (now - last) / 1000) : 1;
		last = now;
		const top = topSpeed(data);
		slow += (data.speed - slow) * Math.min(1, dt / 0.6);
		const goal = data.hull.kind === "ground" ? { len: 0, wide: 0.6, boost: 0, q: 0 } : flameOf(data, top, data.speed - slow);
		const step = still.matches ? 1 : 1 - Math.exp(-dt * 7);
		let moving = false;
		for (const k of Object.keys(flame)) {
			flame[k] += (goal[k] - flame[k]) * step;
			if (Math.abs(goal[k] - flame[k]) > 0.004) moving = true;
			else flame[k] = goal[k];
		}
		const to = { gear: +data.gear, vtol: +data.vtol, wings: data.hull.moves?.wings ? +data.wings : 1, door: data.hull.moves?.wings ? +data.door : 0, worn: +(data.hullLevel === "warn" || data.hullLevel === "bad"), danger: +(data.hullLevel === "bad") };
		for (const k of Object.keys(pose)) {
			const most = still.matches || fresh ? 1 : dt / (k === "wings" ? 4 : k === "gear" || k === "vtol" || k === "door" ? 1.6 : 0.6);
			pose[k] += Math.max(-most, Math.min(most, to[k] - pose[k]));
			if (pose[k] !== to[k]) moving = true;
		}
		fresh = false;
		const ease = (x) => x * x * (3 - 2 * x);
		const shape = { gear: ease(pose.gear), vtol: ease(pose.vtol), wings: pose.wings, door: ease(pose.door), worn: pose.worn, danger: pose.danger };
		const wheels = data.hull.kind === "ground" && data.speed > 0.5 && !still.matches;
		if (wheels) roll = (roll + dt * Math.min(1, data.speed / top) * 7) % (2 * Math.PI);
		const { busy, ...place } = picture(data, dt);
		const alive = !still.matches && (flame.len > 0.02 || wheels);
		const key = alive ? "" : JSON.stringify([data.id, shape, flame, place, roll, palette, canvas.clientWidth, canvas.clientHeight, devicePixelRatio]);
		if (alive || key !== drawn) {
			drawn = key;
			draw(canvas, { view: VIEWPOINTS.top, zoom: 0.6, ...place, ...shape, ship: meshOf(data.hull), f: flame, t: still.matches ? 0 : now / 1000, roll, still: still.matches });
		}
		pace = moving || busy || wheels || data.jump ? FRAME_MS : CALM_MS;
		if (alive || moving || busy) wake();
	}
	function wake() {
		if (pending) return;
		pending = true;
		requestAnimationFrame(frame);
	}
	watchScreen(canvas, wake);

	return {
		canvas,
		wake,
		/** `d` from `hologramData`, or `null`. Returns true when the hologram is shown (false: show the app icon). */
		set(d) {
			const shown = !!d && canDraw();
			canvas.hidden = !shown;
			if (!shown) {
				data = null;
				return false;
			}
			watchTheme();
			awake.add(wake);
			if (data?.id !== d.id) {
				slow = d.speed;
				fresh = true;
			}
			data = d;
			wake();
			return true;
		},
	};
}
