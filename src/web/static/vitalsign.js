// SPDX-License-Identifier: MPL-2.0
// Pulse and body temperature of the Character tab, medical monitor style. The pulse draws an ECG trace that sweeps
// from left to right at the game's heart rate (one beat every 60 / bpm seconds), erasing ahead of its bright point.
// The temperature only takes a colour and a small scale. Colours come from classes and theme variables (deck.css):
// the trace takes the canvas's CSS `color`. Stops on « reduce motion » (still trace), when the page is hidden, when
// the box is folded or when the game sends no pulse; 30 frames per second without glow on touch screens.

/** Pulse level: `ok` below 100 bpm, `warn` from 100 to 139, `bad` from 140. */
export function pulseLevel(bpm) {
	return bpm >= 140 ? "bad" : bpm >= 100 ? "warn" : "ok";
}

/** Body temperature zone (°C): `hypo` below 35, `cold` below 36, `ok` below 38, `fever` below 39.5, else `hyper`. */
export function tempZone(c) {
	return c < 35 ? "hypo" : c < 36 ? "cold" : c < 38 ? "ok" : c < 39.5 ? "fever" : "hyper";
}

/** Scale of the temperature, in °C. */
export const TEMP_SCALE = { min: 32, max: 42 };

/** Place of the temperature on its scale, in % (0 to 100). */
export function tempMarker(c) {
	const p = ((c - TEMP_SCALE.min) / (TEMP_SCALE.max - TEMP_SCALE.min)) * 100;
	return Math.round(Math.min(100, Math.max(0, p)) * 10) / 10;
}

/** Number of a value's text (« 37,0 », « 72 »), or `null`. */
export function readNumber(text) {
	if (typeof text !== "string") return null;
	const n = Number.parseFloat(text.replace(",", ".").replace(/[^\d.+-]/g, ""));
	return Number.isFinite(n) ? n : null;
}

const bump = (x, at, width) => Math.exp(-((x - at) * (x - at)) / (2 * width * width));

/**
 * Height of the ECG trace `t` seconds after a beat, for beats `rr` seconds apart (about -0.25 to 1, R peak at 1).
 * The QRS keeps its width; P and T come closer when the pulse is fast.
 */
export function ecgWave(t, rr) {
	const k = Math.min(1, Math.sqrt(rr / 0.9));
	const q = 0.17 * k;
	return 0.12 * bump(t, 0.08 * k, 0.022 * k) - 0.1 * bump(t, q, 0.007) + bump(t, q + 0.02, 0.009) - 0.24 * bump(t, q + 0.04, 0.009) + 0.28 * bump(t, 0.4 * k, 0.045 * k);
}

/** Sweep speed, in CSS pixels per second. */
const SPEED = 70;
/** Erased gap ahead of the point, in CSS pixels. */
const GAP = 12;

/**
 * Draws every `canvas.dt-ecg` inside `root`. The heart rate is read from the closest `data-bpm`. Call `wake()` after
 * each redraw of the page: the loop stops by itself when nothing is left to draw.
 * @param {Element} root
 */
export function createEcgMonitor(root) {
	const win = globalThis.window;
	const raf = win?.requestAnimationFrame?.bind(win);
	const media = (q) => win?.matchMedia?.(q) ?? { matches: false, addEventListener() {} };
	const still = media("(prefers-reduced-motion: reduce)");
	const light = media("(pointer: coarse)");
	/** @type {WeakMap<HTMLCanvasElement, { ys: Float32Array, last: number, beat: number, key: string, lastDraw: number }>} */
	const states = new WeakMap();
	let running = false;

	const yOf = (h, v) => h * 0.7 - v * h * 0.62;

	/** Canvas ready to draw on (size kept to its box, in device pixels), or `null`. */
	function prepare(c) {
		const w = Math.round(c.clientWidth);
		const h = Math.round(c.clientHeight);
		if (!w || !h || !c.getContext) return null;
		const ctx = c.getContext("2d");
		if (!ctx) return null;
		const dpr = win?.devicePixelRatio || 1;
		if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
			c.width = Math.round(w * dpr);
			c.height = Math.round(h * dpr);
			states.delete(c);
		}
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		return { ctx, w, h };
	}
	const bpmOf = (c) => readNumber(c.closest("[data-bpm]")?.getAttribute("data-bpm") ?? "");
	const colorOf = (c) => win?.getComputedStyle?.(c).color || "#5dcaa5";

	/** One beat's shape, still (reduce motion). Redrawn only when the pulse, the colour or the size changes. */
	function drawStill(c) {
		const bpm = bpmOf(c);
		const box = prepare(c);
		if (!box) return;
		const color = colorOf(c);
		const key = `${bpm}|${color}|${box.w}x${box.h}`;
		const s = states.get(c);
		if (s?.key === key) return;
		states.set(c, { ys: new Float32Array(0), last: -1, beat: -1, key, lastDraw: 0 });
		const { ctx, w, h } = box;
		ctx.clearRect(0, 0, w, h);
		if (!bpm) return;
		const rr = 60 / bpm;
		ctx.strokeStyle = color;
		ctx.lineWidth = 1.6;
		ctx.lineJoin = "round";
		ctx.beginPath();
		for (let x = 0; x < w; x++) {
			const y = yOf(h, ecgWave((x / SPEED) % rr, rr));
			if (x) ctx.lineTo(x, y);
			else ctx.moveTo(x, y);
		}
		ctx.stroke();
	}

	/** Moving trace at `now` seconds. */
	function drawLive(c, now) {
		const bpm = bpmOf(c);
		const box = prepare(c);
		if (!box) return;
		const { ctx, w, h } = box;
		let s = states.get(c);
		if (!s || s.ys.length !== w) {
			s = { ys: new Float32Array(w), last: -1, beat: -1, key: "", lastDraw: 0 };
			states.set(c, s);
		}
		if (light.matches && now - s.lastDraw < 1 / 31) return;
		s.lastDraw = now;
		ctx.clearRect(0, 0, w, h);
		if (!bpm) {
			s.last = -1;
			return;
		}
		const rr = 60 / bpm;
		const n = w;
		const pos = Math.floor(now * SPEED);
		if (s.last < 0 || pos - s.last > n) s.last = pos - 1;
		for (let p = s.last + 1; p <= pos; p++) s.ys[p % n] = ecgWave((p / SPEED) % rr, rr);
		s.last = pos;
		const cur = pos % n;
		const beat = Math.floor(now / rr);
		if (beat !== s.beat) {
			s.beat = beat;
			c.closest(".dt-pulse")?.querySelector(".lucide, svg")?.animate?.([{ transform: "scale(1.35)" }, { transform: "scale(1)" }], { duration: 180, easing: "ease-out" });
		}
		const color = colorOf(c);
		ctx.strokeStyle = color;
		ctx.lineWidth = light.matches ? 1.4 : 1.6;
		ctx.lineJoin = "round";
		// Oldest to newest in short pieces, the older ones dimmer.
		const span = n - GAP;
		const SEG = 8;
		for (let i0 = 0; i0 < span; i0 += SEG) {
			ctx.globalAlpha = 0.3 + 0.7 * Math.pow(Math.min(1, (i0 + SEG) / span), 1.6);
			ctx.beginPath();
			let first = true;
			for (let i = i0; i <= Math.min(i0 + SEG, span - 1); i++) {
				const x = (cur + GAP + i + 1) % n;
				const y = yOf(h, s.ys[x]);
				if (first || x === 0) {
					ctx.moveTo(x, y);
					first = false;
				} else ctx.lineTo(x, y);
			}
			ctx.stroke();
		}
		ctx.globalAlpha = 1;
		if (!light.matches) {
			ctx.shadowColor = color;
			ctx.shadowBlur = 8;
		}
		ctx.fillStyle = "#fff";
		ctx.beginPath();
		ctx.arc(cur, yOf(h, s.ys[cur]), 2, 0, Math.PI * 2);
		ctx.fill();
		ctx.shadowBlur = 0;
	}

	const visible = () => [...root.querySelectorAll("canvas.dt-ecg")].filter((c) => c.offsetParent !== null && c.clientWidth > 0);

	function frame(ts) {
		const list = root.isConnected && !globalThis.document?.hidden ? visible() : [];
		if (!list.length || still.matches) {
			running = false;
			return;
		}
		for (const c of list) drawLive(c, ts / 1000);
		raf(frame);
	}

	function wake() {
		if (!root.isConnected) return;
		if (still.matches) {
			for (const c of visible()) drawStill(c);
			return;
		}
		if (running || !raf) return;
		running = true;
		raf(frame);
	}

	still.addEventListener?.("change", () => wake());
	globalThis.document?.addEventListener?.("visibilitychange", () => wake());
	return { wake };
}
