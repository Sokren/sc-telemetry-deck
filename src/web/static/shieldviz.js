// SPDX-License-Identifier: MPL-2.0
// Shield faces drawn around the app icon, HUD style. « shield_ring »: a thin ring split into faces, each filled from its
// centre; « shield_segments »: the same ring in small notches. One face = a bubble all around the ship; two = front and
// back; four = front, back, left, right. Built once per set of faces, then updated in place (the weakest face keeps
// blinking). Colours from `level-*` classes and theme variables (style.css): no colour here.

import { compassRing, headingArc, headingFollower, headingOf, headingPill } from "./headingviz.js";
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

/** SVG path of an arc of radius `r` from `a0` to `a1` degrees (clockwise); a full turn draws a circle. */
export function arcPath(r, a0, a1) {
	if (a1 - a0 >= 359.9) return `M ${C} ${C - r} a ${r} ${r} 0 1 1 0 ${2 * r} a ${r} ${r} 0 1 1 0 ${-2 * r}`;
	const [x0, y0] = point(r, a0).map(round);
	const [x1, y1] = point(r, a1).map(round);
	return `M ${x0} ${y0} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

/**
 * Where each face sits on the ring: one face (or none) = the whole turn, two = halves, more = quarters, with a gap
 * between faces. `faces` as in `/api/v1/ship/status` (`shields.faces`).
 * @param {{id: string, percent: number, level: string}[]} faces
 * @param {number} percent overall level, used for the bubble when the game sends no face
 * @param {string} level
 */
export function shieldLayout(faces, percent, level) {
	if (faces.length <= 1) {
		const f = faces[0] ?? { id: "bubble", percent, level };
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
 * `set(shields, texts)` with `shields` as in `/api/v1/ship/status` (or `null`: no shields) and `texts.down`.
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
	const down = svgEl("text", { x: C, y: C + 24, class: "sv-down", "text-anchor": "middle", "dominant-baseline": "middle" });
	svg.append(ticks, faces, recharge, ship(style === "shield_segments" ? 38 : 42), down);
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
		set(shields, texts = {}) {
			const layout = shields ? shieldLayout(shields.faces ?? [], shields.percent ?? 0, shields.level ?? "none") : shieldLayout([], 0, "none");
			const next = `${layout.map((f) => f.id).join(",")}`;
			if (next !== key) {
				key = next;
				build(layout);
			}
			const isDown = !!shields?.down;
			svg.classList.toggle("sv-none", !shields);
			svg.classList.toggle("sv-is-down", isDown);
			svg.classList.toggle("sv-recharging", !!shields?.recharging && !isDown);
			layout.forEach((f, i) => {
				const part = parts[i];
				const level = shields ? f.level : "none";
				// The weakest face blinks, only when it is low and there is something to compare it with.
				const weak = layout.length > 1 && f.id === shields?.weakest && level !== "ok" && !isDown;
				if (part.fill) {
					const h = fillHalf(f);
					part.fill.setAttribute("d", h > 0.5 ? arcPath(R, f.centre - h, f.centre + h) : "");
					part.fill.setAttribute("class", `sv-fill level-${level}${weak ? " sv-weak" : ""}`);
				} else {
					const { from, lit } = notches(f);
					part.nodes.forEach((n, j) => n.setAttribute("class", `sv-notch${j >= from && j < from + lit ? ` on level-${level}` : ""}${weak ? " sv-weak" : ""}`));
				}
				if (part.num) {
					part.num.textContent = isDown || !shields ? "" : num(String(Math.round(f.percent)));
					part.num.setAttribute("class", `sv-num level-${level}`);
				}
			});
			down.textContent = isDown ? (texts.down ?? "") : "";
		},
	};
}

/**
 * A view item in a shield style: the drawing alone (no total, no name: the ring says it); from 2× wide with more than
 * one face, one bar per face beside it. Same shape as `renderGauge` (gauges.js).
 * `data` = the Shields instrument plus `shields` (status block) and `downText`; on the Instrument panel tab also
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
	draw.append(drawing.node);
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
		const level = sh?.down ? "bad" : (d.level ?? "none");
		root.className = `gauge g-${style} ${wide ? "gs2" : size <= 0.5 ? "gss" : "gs1"} level-${level}`;
		drawing.set(sh, { down: d.downText });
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
		// Read aloud: name, total (or « Down »), and the faces.
		const total = sh?.down && d.downText ? d.downText : d.unit === "%" && d.text !== "—" ? `${num(d.text)} %` : num(d.text ?? "—");
		const detail = sh?.faces?.length > 1 ? ` (${sh.faces.map((f) => `${f.label} ${Math.round(f.percent)} %`).join(", ")})` : "";
		root.setAttribute("aria-label", `${d.label ?? ""} ${total}${detail}`.trim());
	};
	update(data);
	return { el: root, update };
}
