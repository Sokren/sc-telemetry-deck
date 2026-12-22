// SPDX-License-Identifier: MPL-2.0
// Large view of the hologram, opened from the shield ring: drag to turn the ship, six ready-made views, slow rotation.
// The ship, its flame and its shields stay live while it is open. The game does not send how the ship is tilted: the
// view is the player's choice, not the ship's attitude.

import { between, mul, turn, VIEWPOINTS } from "./holo-draw.js";
import { createHologram, showOnly } from "./holo.js";
import { shieldLayout } from "./shieldviz.js";

/** Ready-made views, in the order of the buttons. */
export const HOLO_VIEWS = ["top", "three", "side", "front", "back", "bottom"];

const button = (cls) => {
	const b = document.createElement("button");
	b.type = "button";
	b.className = cls;
	return b;
};

/**
 * @param {{ dialog: HTMLDialogElement, t: (key: string) => string }} o
 */
export function createHologramView({ dialog, t }) {
	let view = VIEWPOINTS.three;
	/** Ready-made view the ship is turning to, or `null` once the player turns it. */
	let goal = null;
	let chosen = "three";
	let spin = false;
	let drag = null;
	let current = null;

	const title = document.createElement("h2");
	title.id = "holo-title";
	const views = document.createElement("div");
	views.className = "holo-views";
	const buttons = HOLO_VIEWS.map((id) => {
		const b = button("holo-btn");
		b.addEventListener("click", () => look(id));
		views.append(b);
		return b;
	});
	const spinner = button("holo-btn");
	spinner.addEventListener("click", () => {
		spin = !spin;
		goal = null;
		if (spin) chosen = null;
		marks();
		holo.wake();
	});
	views.append(spinner);
	const hint = document.createElement("p");
	hint.className = "hint";
	const form = document.createElement("form");
	form.method = "dialog";
	const close = document.createElement("button");
	close.type = "submit";
	form.append(close);

	const holo = createHologram((d, dt) => {
		if (goal) {
			const [x, y, z] = between(view, goal);
			const k = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 1 - Math.exp(-dt * 8);
			if (Math.hypot(x, y, z) < 0.004) {
				view = goal;
				goal = null;
			} else view = mul(turn([x * k, y * k, z * k]), view);
		} else if (spin && !drag) view = mul(view, turn([0, 0, dt * 0.5]));
		const sh = d.shields;
		return { view, ring: sh ? shieldLayout(sh.faces ?? [], sh.percent ?? 0, sh.level ?? "none") : null, busy: !!goal || spin || !!drag };
	});
	const stage = holo.canvas;
	stage.classList.add("holo-large");
	stage.tabIndex = 0;
	stage.setAttribute("role", "img");
	dialog.append(title, stage, views, hint, form);

	function marks() {
		buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(HOLO_VIEWS[i] === chosen)));
		spinner.setAttribute("aria-pressed", String(spin));
	}
	function look(id) {
		goal = VIEWPOINTS[id];
		chosen = id;
		spin = false;
		marks();
		holo.wake();
	}
	/** Turned by hand, in radians: `x` around the screen's horizontal, `y` around its vertical. */
	function by(x, y) {
		goal = null;
		chosen = null;
		view = mul(turn([x, y, 0]), view);
		marks();
		holo.wake();
	}
	stage.addEventListener("pointerdown", (e) => {
		if (drag) return;
		drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
		stage.setPointerCapture(e.pointerId);
	});
	stage.addEventListener("pointermove", (e) => {
		if (drag?.id !== e.pointerId) return;
		const dx = e.clientX - drag.x;
		const dy = e.clientY - drag.y;
		if (!dx && !dy) return;
		by(dy * 0.009, dx * 0.009);
		drag.x = e.clientX;
		drag.y = e.clientY;
	});
	for (const ev of ["pointerup", "pointercancel"])
		stage.addEventListener(ev, (e) => {
			if (drag?.id === e.pointerId) drag = null;
		});
	dialog.tabIndex = -1;
	dialog.addEventListener("keydown", (e) => {
		const step = { ArrowLeft: [0, -0.15], ArrowRight: [0, 0.15], ArrowUp: [-0.15, 0], ArrowDown: [0.15, 0] }[e.key];
		if (!step) return;
		e.preventDefault();
		by(...step);
	});
	// A click beside the window closes it.
	dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());
	// The ring behind stops while the window is open, and starts again after it.
	dialog.addEventListener("close", () => {
		drag = null;
		showOnly(null);
	});

	function texts() {
		title.textContent = current?.name ?? "";
		stage.setAttribute("aria-label", `${t("holoLabel")} ${current?.name ?? ""}`.trim());
		buttons.forEach((b, i) => (b.textContent = t(`holo_${HOLO_VIEWS[i]}`)));
		spinner.textContent = t("holoSpin");
		hint.textContent = t("holoHint");
		close.textContent = t("close");
	}
	return {
		/** Latest data (`hologramData`); the view closes when there is no ship to show any more. */
		update(d) {
			const renamed = d?.name !== current?.name;
			current = d;
			if (!dialog.open) return;
			if (!holo.set(d)) return dialog.close();
			if (renamed) texts();
		},
		open() {
			if (!current || dialog.open) return;
			texts();
			marks();
			dialog.showModal();
			showOnly(stage);
			holo.set(current);
			// The window itself: no frame around the ship nor around a button nobody chose, and the arrows work at once.
			dialog.focus();
		},
	};
}
