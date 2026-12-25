// SPDX-License-Identifier: MPL-2.0
// Shield faces drawn around the app icon, HUD style. « shield_ring »: a thin ring split into faces, each filled from its
// centre; « shield_segments »: the same ring in small notches. One face = a bubble all around the ship; two = front and
// back; four = front, back, left, right. Built once per set of faces, then updated in place (the weakest face keeps
// blinking). Shields down: a red crossed-out shield under the ship; switched off (NAV mode, generators off): a grey
// shield and a grey ring. Colours from `level-*` classes and theme variables (style.css): no colour here.

import { compassRing, headingArc, headingFollower, headingOf, headingPill } from "./headingviz.js";
import { createHologram } from "./holo.js";
import { num } from "./numbers.js";

export const SHIELD_STYLES = ["shield_ring", "shield_segments"];
const SVG = "http://www.w3.org/2000/svg";
/** Centre of each face, in degrees clockwise from the nose. */
const CENTRE = { front: 0, right: 90, back: 180, left: 270 };
const C = 60;
const R = 38;
/** One notch of « shield_segments », in degrees. */
const NOTCH = 9;
/** The icon's ship fills the top 68 % of `logo.svg` (48.037 wide), above its pulse line. */
const LOGO = { w: 48.037, h: 32.7 };
/** Heading compass around the ring: clear of the side numbers (up to r 66), labels outside, room for them. */
const COMPASS = { r: 69, labelR: 82, pad: 28 };

const svgEl = (tag, attrs = {}) => {
	const e = document.createElementNS(SVG, tag);
	for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
	return e;
};
const el = (tag, cls, text) => {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text !== undefined) e.textContent = text;
	return e;
};
const point = (r, deg) => {
	const a = ((deg - 90) * Math.PI) / 180;
	return [C + r * Math.cos(a), C + r * Math.sin(a)];
};
const round = (n) => Math.round(n * 100) / 100;

/** Outline of the shield icon (24 × 24). */
const SHIELD_PATH =
	"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z";

/**
 * Shields switched off rather than down: every face at 0 while the ship is in NAV mode or its shield generators are
 * off. `status` = `/api/v1/ship/status`, `functions` = `/api/v1/ship` (ship functions).
 * @param {{ shields?: { down?: boolean } | null, masterMode?: string | null } | null | undefined} status
 * @param {{ id: string, state: string }[] | null | undefined} functions
 */
export function shieldsOff(status, functions) {
	if (!status?.shields?.down) return false;
	return status.masterMode === "nav" || functions?.find((f) => f.id === "power_shields")?.state === "off";
}

/**
 * Shield icon: « down » = red, crossed out; « off » = grey. An `<svg>` that fits in HTML or inside another drawing
 * (`attrs`: x, y, width, height).
 * @param {"down" | "off"} kind
 * @param {Record<string, string | number>} [attrs]
 */
export function shieldIcon(kind, attrs = {}) {
	const icon = svgEl("svg", { viewBox: "0 0 24 24", class: `sv-ico sv-ico-${kind}`, "aria-hidden": "true", ...attrs });
	icon.append(svgEl("path", { d: SHIELD_PATH }));
	if (kind === "down") icon.append(svgEl("line", { x1: 3, y1: 3, x2: 21, y2: 21 }));
	return icon;
}

/** SVG path of an arc of radius `r` from `a0` to `a1` degrees (clockwise); a full turn draws a circle. */
export function arcPath(r, a0, a1) {
	if (a1 - a0 >= 359.9) return `M ${C} ${C - r} a ${r} ${r} 0 1 1 0 ${2 * r} a ${r} ${r} 0 1 1 0 ${-2 * r}`;
	const [x0, y0] = point(r, a0).map(round);
	const [x1, y1] = point(r, a1).map(round);
	return `M ${x0} ${y0} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

/** Ships with one or two faces (per device): always drawn as four sides (default), or as the game sends them. */
export const SHIELD_SIDES = ["four", "faces"];
let fourSides = true;
/** @param {string} choice one of `SHIELD_SIDES`; read by every drawing at its next update */
export function setShieldSides(choice) {
	fourSides = choice === "four";
}

/**
 * Where each face sits on the ring: one face (or none) = the whole turn, two = halves, more = quarters, with a gap
 * between faces. With `four`, a ship with one or two faces gets the same four quarters: one face lowers them together;
 * with two, front and back keep their own level and the sides, which the game does not send, show the overall one. `faces` as in `/api/v1/ship/status` (`shields.faces`).
 * @param {{id: string, percent: number, level: string}[]} faces
 * @param {number} percent overall level, used for the bubble when the game sends no face
 * @param {string} level
 */
export function shieldLayout(faces, percent, level, four = fourSides) {
	if (four && faces.length === 2) {
		const all = [...faces, ...["left", "right"].map((id) => ({ id, percent, level }))];
		return all.map((f) => ({ ...f, centre: CENTRE[f.id] ?? 0, half: 45, gap: 4 }));
	}
	if (faces.length <= 1) {
		const f = faces[0] ?? { id: "bubble", percent, level };
		if (four) return [0, 90, 180, 270].map((centre) => ({ ...f, centre, half: 45, gap: 4 }));
		return [{ ...f, centre: 0, half: 180, gap: 0 }];
	}
	const half = faces.length === 2 ? 90 : 45;
	return faces.map((f) => ({ ...f, centre: CENTRE[f.id] ?? 0, half, gap: 4 }));
}

/** Half-width (degrees) of the lit part of a face, filled from its centre. */
export function fillHalf(face) {
	const p = Math.min(100, Math.max(0, face.percent));
	return ((face.half - face.gap) * p) / 100;
}

/** Notches of a face for « shield_segments »: how many, and the lit ones in the middle. */
export function notches(face) {
	const span = 2 * (face.half - face.gap);
	const count = Math.max(1, Math.round(span / NOTCH));
	const lit = face.percent > 0 ? Math.max(1, Math.round((count * Math.min(100, face.percent)) / 100)) : 0;
	const from = Math.floor((count - lit) / 2);
	return { count, from, lit };
}

/** The ship of the app icon, without its pulse line, centred in the ring. */
function ship(size) {
	const h = (size * LOGO.h) / LOGO.w;
	const box = svgEl("svg", { x: C - size / 2, y: C - h / 2 + 2, width: size, height: h, viewBox: `0 0 ${LOGO.w} ${LOGO.h}`, class: "sv-ship" });
	box.append(svgEl("image", { href: "/logo.svg", width: LOGO.w, height: LOGO.w }));
	return box;
}

/**
 * The drawing alone (ring, faces, icon), for a view item or the Shields card of the Ship tab.
 * `set(shields, off)` with `shields` as in `/api/v1/ship/status` (or `null`: no shields) and `off` from `shieldsOff`.
 * `compass`: room around the ring for the heading compass (headingviz.js), added by the caller.
 * @param {"shield_ring" | "shield_segments"} style
 * @param {{compass?: boolean}} [opts]
 */
export function shieldDrawing(style, opts = {}) {
	const pad = opts.compass ? COMPASS.pad : 0;
	const svg = svgEl("svg", { viewBox: `${-pad} ${-pad} ${120 + 2 * pad} ${120 + 2 * pad}`, class: `sv sv-${style.slice(7)}`, "aria-hidden": "true" });
	const ticks = svgEl("g", { class: "sv-ticks" });
	for (let a = 0; a < 360; a += 15) {
		const [x0, y0] = point(R + 6, a).map(round);
		const [x1, y1] = point(R + (a % 90 ? 8 : 11), a).map(round);
		ticks.append(svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y1 }));
	}
	const faces = svgEl("g");
	const recharge = svgEl("path", { d: arcPath(R - 6, 0, 360), class: "sv-rch" });
	// Down or off: the icon under the ship, where it stays clear of the ring.
	const state = { down: shieldIcon("down", { x: C - 8, y: C + 18, width: 16, height: 16 }), off: shieldIcon("off", { x: C - 8, y: C + 18, width: 16, height: 16 }) };
	svg.append(ticks, faces, recharge, ship(style === "shield_segments" ? 38 : 42), state.down, state.off);
	// Animations keyed to the page clock, set once when the drawing is made: a drawing made again (the Ship tab
	// rebuilds its cards on every frame) starts at the same phase. Set again on every update, the delay would move the
	// running animation and make it jump. 4.8 s is a multiple of both cycles (sweep 1.6 s, blink 1.2 s).
	svg.style.setProperty("--sv-phase", `-${Math.round(globalThis.performance?.now?.() ?? 0) % 4800}ms`);

	let key = null;
	let parts = [];
	const build = (layout) => {
		faces.replaceChildren();
		parts = layout.map((f) => {
			const part = { id: f.id, nodes: [] };
			if (style === "shield_segments") {
				const { count } = notches(f);
				const a0 = f.centre - f.half + f.gap;
				const step = (2 * (f.half - f.gap)) / count;
				for (let i = 0; i < count; i++) {
					const n = svgEl("path", { d: arcPath(R, a0 + i * step + 1.2, a0 + (i + 1) * step - 1.2), class: "sv-notch" });
					part.nodes.push(n);
					faces.append(n);
				}
			} else {
				faces.append(svgEl("path", { d: arcPath(R, f.centre - f.half + f.gap, f.centre + f.half - f.gap), class: "sv-track" }));
				part.fill = svgEl("path", { class: "sv-fill" });
				faces.append(part.fill);
			}
			if (layout.length > 1) {
				const [x, y] = point(R + (f.centre % 180 ? 19 : 15), f.centre).map(round);
				part.num = svgEl("text", { x, y, class: "sv-num", "text-anchor": "middle", "dominant-baseline": "middle" });
				faces.append(part.num);
			}
			return part;
		});
	};

	return {
		node: svg,
		set(shields, off = false) {
			const layout = shields ? shieldLayout(shields.faces ?? [], shields.percent ?? 0, shields.level ?? "none") : shieldLayout([], 0, "none");
			const next = layout.map((f) => `${f.id}@${f.centre}`).join(",");
			if (next !== key) {
				key = next;
				build(layout);
			}
			const isOff = !!shields?.down && off;
			const isDown = !!shields?.down && !isOff;
			svg.classList.toggle("sv-none", !shields);
			svg.classList.toggle("sv-is-down", isDown);
			svg.classList.toggle("sv-is-off", isOff);
			state.down.style.display = isDown ? "" : "none";
			state.off.style.display = isOff ? "" : "none";
			svg.classList.toggle("sv-recharging", !!shields?.recharging && !isDown);
			layout.forEach((f, i) => {
				const part = parts[i];
				const level = shields ? f.level : "none";
				// The weakest face blinks, only when it is low and there is something to compare it with.
				const weak = shields?.faces?.length > 1 && f.id === shields?.weakest && level !== "ok" && !shields?.down;
				if (part.fill) {
					const h = fillHalf(f);
					part.fill.setAttribute("d", h > 0.5 ? arcPath(R, f.centre - h, f.centre + h) : "");
					part.fill.setAttribute("class", `sv-fill level-${level}${weak ? " sv-weak" : ""}`);
				} else {
					const { from, lit } = notches(f);
					part.nodes.forEach((n, j) => n.setAttribute("class", `sv-notch${j >= from && j < from + lit ? ` on level-${level}` : ""}${weak ? " sv-weak" : ""}`));
				}
				if (part.num) {
					part.num.textContent = shields?.down || !shields ? "" : num(String(Math.round(f.percent)));
					part.num.setAttribute("class", `sv-num level-${level}`);
				}
			});
		},
	};
}

/** Width of the hologram's picture, in SVG units: the ship stays inside the ring, a long flame runs over it. */
const HOLO = 88;

/**
 * The drawing with the hologram of the ship in place of the app icon. `set(data)` with `data` from `hologramData`
 * (holo.js), or `null`: the icon.
 * @param {{ node: SVGSVGElement }} drawing from `shieldDrawing`
 * @param {ReturnType<typeof createHologram>} holo
 * @param {{ compass?: boolean }} [opts] same as `shieldDrawing`
 */
export function withHologram(drawing, holo, opts = {}) {
	const stage = el("div", "sv-stage");
	stage.style.setProperty("--holo", `${round((HOLO / (120 + 2 * (opts.compass ? COMPASS.pad : 0))) * 100)}%`);
	stage.append(holo.canvas, drawing.node);
	return { el: stage, set: (data) => stage.classList.toggle("has-holo", holo.set(data)) };
}

/** Hologram for a shield ring, seen from above, nose up like the ring; smaller and higher over the « down » icon. */
export function ringHologram() {
	let low = 0;
	return createHologram((d, dt) => {
		const goal = d.shields?.down ? 1 : 0;
		low = Math.abs(goal - low) < 0.01 ? goal : low + (goal - low) * (1 - Math.exp(-dt * 8));
		return { lite: true, zoom: 0.62 - 0.2 * low, lift: 0.02 + 0.09 * low, busy: low !== goal };
	});
}

/**
 * A view item in a shield style: the drawing alone (no total, no name: the ring says it); from 2× wide with more than
 * one face, one bar per face beside it. Same shape as `renderGauge` (gauges.js).
 * `data` = the Shields instrument plus `shields` (status block), `shieldsOff` (see `shieldsOff`), `downText` and
 * `offText` (read aloud in place of the icons), `hologram` (`hologramData`, or `null`: the app icon) and `openHologram`
 * (a click on the hologram; `hologramText` names it); on the Instrument panel tab also
 * `headingLook` (« compass » or « arc »: the heading drawn with the ring), `heading` (instrument text) and `west`.
 * @param {"shield_ring" | "shield_segments"} style
 * @param {number} size width in 1× slots
 */
export function renderShield(style, data, size = 1) {
	const wide = size >= 2;
	const root = el("div");
	root.setAttribute("role", "img");
	const look = data.headingLook;
	const drawing = shieldDrawing(style, { compass: look === "compass" });
	const draw = el("div", "sv-draw");
	const holo = ringHologram();
	const stage = withHologram(drawing, holo, { compass: look === "compass" });
	draw.append(stage.el);
	if (data.openHologram) {
		holo.canvas.classList.add("holo-open");
		holo.canvas.title = data.hologramText ?? "";
		holo.canvas.addEventListener("click", () => data.openHologram());
	}
	// Heading: the compass turns around the ring under its value, or the arc sits over it.
	let heading = null;
	if (look === "compass") {
		const ring = compassRing({ ...COMPASS, west: data.west ?? "W" });
		drawing.node.prepend(ring.node);
		const pill = headingPill("hd-compass-val");
		draw.prepend(pill.el);
		draw.classList.add("hd-with-compass");
		heading = headingFollower((h) => {
			ring.set(h);
			pill.set(h, data.west ?? "W");
		});
	} else if (look === "arc") {
		const arc = headingArc(data.west ?? "W");
		draw.prepend(arc.el);
		heading = headingFollower((h) => arc.set(h));
	}
	const list = el("div", "sv-faces");
	// Name under the drawing: hidden, except where a look shows it (Instrument panel tab).
	const cap = el("div", "sv-cap");
	root.append(draw, cap);
	if (wide) root.append(list);

	const update = (d) => {
		const sh = d.shields ?? null;
		const off = !!d.shieldsOff;
		const level = sh?.down ? (off ? "none" : "bad") : (d.level ?? "none");
		root.className = `gauge g-${style} ${wide ? "gs2" : size <= 0.5 ? "gss" : "gs1"} level-${level}`;
		drawing.set(sh, off);
		stage.set(d.hologram ?? null);
		heading?.set(headingOf(d.heading));
		cap.textContent = d.label ?? "";
		// One face: the bubble says it all, no list.
		const faces = wide && sh?.faces?.length > 1 ? sh.faces : [];
		list.hidden = !faces.length;
		list.replaceChildren(
			...faces.map((f) => {
				const row = el("div", `sv-face level-${f.level}${f.id === sh.weakest ? " weakest" : ""}`);
				const bar = el("i");
				const fill = el("u");
				fill.style.width = `${Math.round(f.percent)}%`;
				bar.append(fill);
				row.append(el("span", "", f.label), bar, el("b", "", num(String(Math.round(f.percent)))));
				return row;
			}),
		);
		// Read aloud: name, total (or « Down » / « Off »), and the faces.
		const stateText = sh?.down ? (off ? d.offText : d.downText) : null;
		const total = stateText ? stateText : d.unit === "%" && d.text !== "—" ? `${num(d.text)} %` : num(d.text ?? "—");
		const detail = sh?.faces?.length > 1 ? ` (${sh.faces.map((f) => `${f.label} ${Math.round(f.percent)} %`).join(", ")})` : "";
		root.setAttribute("aria-label", `${d.label ?? ""} ${total}${detail}`.trim());
	};
	update(data);
	return { el: root, update };
}
