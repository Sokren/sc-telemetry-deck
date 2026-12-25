// SPDX-License-Identifier: MPL-2.0
// Added to the page of an overlay: tells how tall it is, and draws the frame and its buttons while placing.
"use strict";
const { ipcRenderer } = require("electron");

let placing;
let frame;
let bar;
let options;
let title;
let background;
let captured;
let tall;

function button(name, text) {
	const b = document.createElement("button");
	b.type = "button";
	b.dataset.name = name;
	b.textContent = text;
	b.addEventListener("click", () => ipcRenderer.send("button", name));
	return b;
}

/** Side or corner that changes the size. The mouse is followed by the program: the page is zoomed and moves meanwhile. */
function handle(edge) {
	const h = document.createElement("i");
	h.dataset.edge = edge;
	let held = false;
	let asked = false;
	const end = () => {
		if (!held) return;
		held = false;
		ipcRenderer.send("resize", "end");
	};
	h.addEventListener("pointerdown", (e) => {
		if (e.button !== 0) return;
		e.preventDefault();
		h.setPointerCapture(e.pointerId);
		held = true;
		ipcRenderer.send("resize", "start", edge);
	});
	h.addEventListener("pointermove", () => {
		if (!held || asked) return;
		asked = true;
		requestAnimationFrame(() => {
			asked = false;
			if (held) ipcRenderer.send("resize", "move");
		});
	});
	for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) h.addEventListener(type, end);
	return h;
}

function build() {
	const root = document.documentElement;
	const height = () => root.dataset.overlayHeight !== undefined && ipcRenderer.send("height", Number(root.dataset.overlayHeight));
	new MutationObserver(height).observe(root, { attributes: true, attributeFilter: ["data-overlay-height"] });
	height();
	const min = () => root.dataset.overlayMin !== undefined && ipcRenderer.send("min", ...root.dataset.overlayMin.split(" ").map(Number));
	new MutationObserver(min).observe(root, { attributes: true, attributeFilter: ["data-overlay-min"] });
	min();
	const why = () => root.dataset.overlayWhy !== undefined && ipcRenderer.send("why", root.dataset.overlayWhy);
	new MutationObserver(why).observe(root, { attributes: true, attributeFilter: ["data-overlay-why"] });
	why();

	// A closed shadow root: the page's own style rules do not reach the frame, nor the other way round.
	const host = document.createElement("div");
	host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none";
	const shadow = host.attachShadow({ mode: "closed" });
	const style = document.createElement("style");
	style.textContent = `
		.frame{position:fixed;inset:0;box-sizing:border-box;border:2px dashed #e2b84a;background:rgba(18,22,28,.35);app-region:drag;-webkit-app-region:drag;cursor:move;user-select:none;pointer-events:auto}
		.frame[hidden]{display:none}
		i{--t:calc(9px*var(--k,1));app-region:no-drag;-webkit-app-region:no-drag;position:absolute;z-index:1}
		i[data-edge=n],i[data-edge=s]{left:-2px;right:-2px;height:var(--t);cursor:ns-resize}
		i[data-edge=e],i[data-edge=w]{top:-2px;bottom:-2px;width:var(--t);cursor:ew-resize}
		/* Over the border of the frame too. */
		i[data-edge*=n]{top:-2px}i[data-edge*=s]{bottom:-2px}i[data-edge*=e]{right:-2px}i[data-edge*=w]{left:-2px}
		:is(i[data-edge=ne],i[data-edge=nw],i[data-edge=se],i[data-edge=sw]){z-index:2;width:calc(18px*var(--k,1));height:calc(18px*var(--k,1))}
		i[data-edge=nw],i[data-edge=se]{cursor:nwse-resize}i[data-edge=ne],i[data-edge=sw]{cursor:nesw-resize}
		i::after{content:"";position:absolute;width:var(--t);height:var(--t);background:#e2b84a}
		i[data-edge=n]::after,i[data-edge=s]::after{left:calc(50% - var(--t)/2)}
		i[data-edge=e]::after,i[data-edge=w]::after{top:calc(50% - var(--t)/2)}
		i[data-edge*=s]::after{bottom:0}
		:is(i[data-edge=e],i[data-edge=ne],i[data-edge=se])::after{right:0}
		i:hover::after{background:#fff}
		.bar{pointer-events:none;position:absolute;left:0;right:0;bottom:10px;display:flex;flex-wrap:wrap;justify-content:center;gap:4px;font:600 13px system-ui,sans-serif}
		.title{flex-basis:100%;text-align:center;color:#fff;text-shadow:0 0 4px #000,0 0 4px #000;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
		button{pointer-events:auto;position:relative;z-index:3;app-region:no-drag;-webkit-app-region:no-drag;min-width:30px;height:30px;padding:0 7px;border:0;border-radius:7px;background:#12161c;color:#fff;font:inherit;cursor:pointer}
		button:hover{background:#2a323d}
		button[data-name=done]{background:#e2b84a;color:#12161c}
		button[data-off]{text-decoration:line-through;color:#8b95a3}
		button[hidden],.bar[hidden]{display:none}
		/* Nearly see-through, not quite: Windows gives the mouse of a see-through point to the window behind. */
		.frame[data-bare]{background:rgba(18,22,28,.02)}
		button[data-name=options]{position:absolute;top:0;right:0;margin:4px 18px 0 0;min-width:24px;height:22px;padding:0 5px;font:600 12px system-ui,sans-serif;opacity:.65}
		button[data-name=options]:hover{opacity:1}`;
	frame = document.createElement("div");
	frame.className = "frame";
	bar = document.createElement("div");
	bar.className = "bar";
	title = document.createElement("div");
	title.className = "title";
	background = button("background", "◐");
	captured = button("captured", "OBS");
	options = button("options", "☰");
	bar.append(title, button("reset", "↺"), background, captured, button("remove", "✕"), button("bare", "▾"), button("done", "OK"));
	frame.append(...["n", "s", "e", "w", "ne", "nw", "se", "sw"].map(handle), bar, options);
	shadow.append(style, frame);
	document.body.append(host);
	show();
}

/** Height of the page while it is dragged: at once, before the app knows it (same as static/overlay.js). */
function setTall(px) {
	const root = document.documentElement;
	tall = px;
	root.classList.toggle("overlay-tall", !!px);
	if (px) root.style.setProperty("--overlay-tall", `${px}px`);
	else root.style.removeProperty("--overlay-tall");
}

function show() {
	if (!frame) return;
	frame.hidden = !placing;
	const { pageHeight } = placing ?? {};
	if (placing && pageHeight !== tall) setTall(pageHeight);
	if (!placing) return;
	// The page is zoomed to its chosen size; the buttons keep theirs.
	for (const part of [bar, options]) part.style.zoom = String(1 / placing.zoom);
	bar.hidden = placing.bare;
	options.hidden = !placing.bare;
	frame.toggleAttribute("data-bare", placing.bare);
	frame.style.setProperty("--k", String(1 / placing.zoom));
	title.textContent = placing.name;
	background.hidden = placing.opacity === undefined;
	background.textContent = `◐ ${placing.opacity} %`;
	captured.toggleAttribute("data-off", !placing.captured);
	for (const b of [...bar.querySelectorAll("button"), options]) b.title = placing.words[b.dataset.name];
}

ipcRenderer.on("placing", (_e, value) => {
	placing = value;
	show();
});
window.addEventListener("DOMContentLoaded", build);
