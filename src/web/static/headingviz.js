// SPDX-License-Identifier: MPL-2.0
// Heading on the Instrument panel tab, three looks the player picks in ⚙ Options: « compass », a graduated ring turning
// around the shield ring under a fixed marker; « arc », a slice of the same scale curved over the ring, like the
// game's HUD; « title », a small pill in the title bar of the Ship card. The heading received (≈ 20 times a second) is
// followed smoothly frame by frame. Colours from theme variables (style.css): no colour here.

export const HEADING_LOOKS = ["compass", "arc", "title", "none"];
const SVG = "http://www.w3.org/2000/svg";
/** Sixteen points of the compass, with the letter for west (« W », « O » in French). */
const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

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
const round = (n) => Math.round(n * 100) / 100;
/** Point at `deg` degrees clockwise from the top, on a circle of radius `r` around (`cx`, `cy`). */
const at = (cx, cy, r, deg) => {
	const a = ((deg - 90) * Math.PI) / 180;
	return [round(cx + r * Math.cos(a)), round(cy + r * Math.sin(a))];
};

/** Heading in [0, 360) from the instrument text (« 24 », « — »), or `null` when unknown. */
export function headingOf(text) {
	if (text === undefined || text === null || text === "—") return null;
	const h = Number(String(text).replace(",", "."));
	return Number.isFinite(h) ? ((h % 360) + 360) % 360 : null;
}

/** Next heading for a smooth turn: `raw` moved by whole turns to stay closest to `prev` (359 → 1 goes through 360). */
export function unwrapHeading(prev, raw) {
	if (prev === null || prev === undefined || !Number.isFinite(prev)) return raw;
	const delta = ((((raw - prev) % 360) + 540) % 360) - 180;
	return prev + delta;
}

/** Point of the compass for a heading: « NNE » for 24°, with `west` for the W of the language. */
export function compassPoint(h, west = "W") {
	return POINTS[Math.round((((h % 360) + 360) % 360) / 22.5) % 16].replaceAll("W", west);
}

/** « 024° » */
export const degText = (h) => `${String(Math.round(h) % 360).padStart(3, "0")}°`;

/** Time for the shown heading to close about two thirds of its gap to the target, in seconds. */
const TAU = 0.09;
/** The heading goes on turning at its last rate for at most this long after a value (the game sends one every ≈ 60 ms): a stop barely overshoots. */
const AHEAD = 0.08;

/**
 * One frame of the smooth turn: the shown heading moves towards `target` by the same share of the gap per second
 * whatever the frame rate (exponential damping), and snaps when it is close.
 */
export function followStep(shown, target, dt, tau = TAU) {
	const gap = target - shown;
	if (Math.abs(gap) < 0.02) return target;
	return shown + gap * (1 - Math.exp(-Math.max(0, dt) / tau));
}

/**
 * Follows the heading smoothly, like the shield animations: one requestAnimationFrame loop while it moves, no CSS
 * transition. `set(h)` with each heading received (or `null`); `draw(shown)` on each frame with the smoothed heading
 * in [0, 360). Between two values the heading goes on at the rate the last ones gave (for a short while), so a steady
 * turn moves on every frame instead of in steps; the short way round always (359 → 1 goes through 360). The first
 * heading is drawn at once.
 */
export function headingFollower(draw) {
	let target = null;
	let shown = null;
	let rate = 0;
	let at = 0;
	let last = 0;
	let raf = 0;
	const now = () => (globalThis.performance?.now?.() ?? Date.now()) / 1000;
	const norm = (h) => ((h % 360) + 360) % 360;
	const step = () => {
		raf = 0;
		if (shown === null || target === null) return;
		const t = now();
		const dt = Math.min(0.1, t - last);
		last = t;
		const aim = target + rate * Math.min(AHEAD, t - at);
		shown = followStep(shown, aim, dt);
		draw(norm(shown));
		// Still moving, or still turning on its own: next frame.
		if (shown !== aim || (rate !== 0 && t - at < AHEAD)) raf = requestAnimationFrame(step);
	};
	return {
		set(h) {
			if (h === null) {
				target = shown = null;
				rate = 0;
				draw(null);
				return;
			}
			const t = now();
			const next = unwrapHeading(target ?? shown, h);
			if (target !== null && t > at) {
				// Rate from the last two values, smoothed; a jump (teleport, respawn) is not a turn.
				const r = (next - target) / Math.max(0.03, t - at);
				rate = Math.abs(r) > 180 ? 0 : rate * 0.5 + r * 0.5;
				if (Math.abs(rate) < 0.5) rate = 0;
			}
			target = next;
			at = t;
			if (shown === null || typeof requestAnimationFrame !== "function") {
				shown = target;
				rate = 0;
				draw(norm(shown));
				return;
			}
			// Keep both close to [0, 360): the same picture a whole turn away.
			const turn = Math.floor(shown / 360) * 360;
			shown -= turn;
			target -= turn;
			if (!raf) {
				last = t;
				raf = requestAnimationFrame(step);
			}
		},
	};
}

/**
 * Compass ring for the shield drawing (viewBox centred on 60, 60): ticks every 5° between `r` and `r + 5`, a number
 * every 30° (tens of degrees, quiet) and N / E / S / W in colour outside, upright. The labels near the top are left out:
 * the fixed marker and the value sit there. `set(h)` turns it; `null` = a plain ring, no labels.
 * @param {{r: number, labelR: number, west: string}} o
 */
export function compassRing({ r, labelR, west }) {
	const g = svgEl("g", { class: "hd-ring" });
	const base = svgEl("circle", { cx: 60, cy: 60, r, class: "hd-base" });
	const turn = svgEl("g", { class: "hd-turn" });
	for (let a = 0; a < 360; a += 5) {
		const [x0, y0] = at(60, 60, r, a);
		const [x1, y1] = at(60, 60, r + (a % 30 ? 2.5 : 5), a);
		turn.append(svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y1, class: a % 30 ? "" : "maj" }));
	}
	const labels = [];
	for (let a = 0; a < 360; a += 30) {
		const card = { 0: "N", 90: "E", 180: "S", 270: west }[a];
		const t = svgEl("text", { class: card ? "card" : "", "text-anchor": "middle", "dominant-baseline": "central" });
		t.textContent = card ?? String(a / 10);
		labels.push({ a, t });
	}
	const mark = svgEl("path", { class: "hd-mark", d: `M ${60 - 3.5} ${60 - r - 6.5} L ${60 + 3.5} ${60 - r - 6.5} L 60 ${60 - r - 1} Z` });
	g.append(base, turn, ...labels.map((l) => l.t), mark);
	return {
		node: g,
		set(h) {
			g.classList.toggle("hd-unknown", h === null);
			// Turned by a CSS transform (composited), the ticks are never drawn again.
			turn.style.transform = `rotate(${round(-(h ?? 0))}deg)`;
			for (const { a, t } of labels) {
				const rel = a - (h ?? 0);
				// Distance to the top, in degrees: the value pill covers about ±22°.
				const off = Math.abs(((((rel % 360) + 540) % 360) - 180));
				const hide = h === null || off < 22;
				t.style.display = hide ? "none" : "";
				if (hide) continue;
				const [x, y] = at(60, 60, labelR, rel);
				t.setAttribute("x", x);
				t.setAttribute("y", y);
			}
		},
	};
}

/** The heading value: « 024° NNE », or « — »; after a short name when given (« CAP » in the title bar). */
export function headingPill(cls, name) {
	const pill = el("div", `hd-pill ${cls}`);
	const v = el("b");
	const p = el("span");
	if (name) pill.append(el("i", "", name));
	pill.append(v, p);
	return {
		el: pill,
		set(h, west) {
			pill.classList.toggle("hd-unknown", h === null);
			v.textContent = h === null ? "—" : degText(h);
			p.textContent = h === null ? "" : compassPoint(h, west);
		},
	};
}

/**
 * Shapes of the heading arc. `round`: over the shield ring, and in a view item about as wide as it is high; `flat`: in a
 * wide and low item (top bar of a view). `r`, `span` (degrees each side) and `cy` give the circle, `turn` the degrees
 * of heading for one degree of arc, `clear` the room for the value, in degrees of arc.
 */
const ARCS = {
	round: { box: "70 4 160 50", cx: 150, cy: 182, r: 170, span: 30, turn: 1, clear: 20, tick: [5, 9], label: 19, mark: 5, digits: 3, major: 15 },
	flat: { box: "0 0 520 76", cx: 260, cy: 812, r: 800, span: 18, turn: 3, clear: 4.6, tick: [7, 12], label: 25, mark: 7, digits: 2, major: 30 },
};

/**
 * Heading arc: a slice of a large circle, ticks every 5°, labels (N / E / S / W in colour, the others quiet), fixed marker
 * in the middle and the value under it (no label there: room for it).
 * @param {string} west
 * @param {"round" | "flat"} [shape]
 */
export function headingArc(west, shape = "round") {
	const { box, cx, cy, r, span, turn, clear, tick, label, mark, digits, major } = ARCS[shape];
	const root = el("div", `hd-arc hd-arc-${shape}`);
	const svg = svgEl("svg", { viewBox: box, "aria-hidden": "true" });
	const scale = svgEl("g");
	const [ax, ay] = at(cx, cy, r, -span);
	const [bx, by] = at(cx, cy, r, span);
	svg.append(
		svgEl("path", { d: `M ${ax} ${ay} A ${r} ${r} 0 0 1 ${bx} ${by}`, class: "hd-base" }),
		scale,
		svgEl("path", { d: `M ${cx - mark} ${cy - r - mark - 4} L ${cx + mark} ${cy - r - mark - 4} L ${cx} ${cy - r - 1} Z`, class: "hd-mark" }),
	);
	const pill = headingPill("hd-arc-val");
	root.append(svg, pill.el);
	return {
		el: root,
		set(h) {
			root.classList.toggle("hd-unknown", h === null);
			pill.set(h, west);
			scale.replaceChildren();
			if (h === null) return;
			const reach = span * turn;
			for (let a = Math.ceil((h - reach) / 5) * 5; a <= h + reach; a += 5) {
				const rel = (a - h) / turn;
				const n = ((a % 360) + 360) % 360;
				const maj = n % 15 === 0;
				const [x0, y0] = at(cx, cy, r, rel);
				const [x1, y1] = at(cx, cy, r - tick[maj ? 1 : 0], rel);
				scale.append(svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y1, class: maj ? "maj" : "" }));
				// Near the middle, the value says it.
				if (n % major || Math.abs(rel) < clear) continue;
				const card = { 0: "N", 90: "E", 180: "S", 270: west }[n];
				const [tx, ty] = at(cx, cy, r - label, rel);
				const t = svgEl("text", { x: tx, y: ty, class: card ? "card" : "", "text-anchor": "middle", "dominant-baseline": "central", transform: `rotate(${round(rel)} ${tx} ${ty})` });
				t.textContent = card ?? (digits === 2 ? String(n / 10).padStart(2, "0") : String(n).padStart(3, "0"));
				scale.append(t);
			}
		},
	};
}

/** An item wider than this many times its height takes the flat arc. */
const FLAT_FROM = 3.6;

/** The heading of a view, drawn as an arc (style « heading_arc »): the shape follows the room of the item. */
export function renderHeadingArc(data) {
	const root = el("div", "gauge g-heading_arc");
	root.setAttribute("role", "img");
	let west = data.west ?? "W";
	let shape = null;
	let arc = null;
	let shown = null;
	const build = (next) => {
		shape = next;
		arc = headingArc(west, shape);
		root.replaceChildren(arc.el);
		arc.set(shown);
	};
	const follow = headingFollower((h) => {
		shown = h;
		arc?.set(h);
	});
	const update = (d) => {
		if ((d.west ?? "W") !== west) {
			west = d.west ?? "W";
			build(shape);
		}
		const h = headingOf(d.text);
		follow.set(h);
		root.setAttribute("aria-label", `${d.label ?? ""} ${h === null ? "—" : degText(h)}`.trim());
	};
	build("round");
	update(data);
	if (typeof ResizeObserver !== "undefined") {
		new ResizeObserver(() => {
			const next = root.clientWidth > root.clientHeight * FLAT_FROM ? "flat" : "round";
			if (root.clientHeight && next !== shape) build(next);
		}).observe(root);
	}
	return { el: root, update };
}
