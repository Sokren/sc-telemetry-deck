// SPDX-License-Identifier: MPL-2.0
// Added to the page of an overlay: tells how tall it is, and draws the frame and its buttons while placing.
"use strict";
const { ipcRenderer } = require("electron");

let placing;
let frame;
let options;
let fixed;
let toggle;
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

/** Icon of the options, drawn: a sign of the font would look different from one PC to another. */
function sliders() {
	const NS = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(NS, "svg");
	svg.setAttribute("viewBox", "0 0 16 16");
	const path = document.createElementNS(NS, "path");
	path.setAttribute("d", "M1 4h7M12 4h3M1 12h3M8 12h7M8 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0M4 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0");
	svg.append(path);
	return svg;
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
		.frame{position:fixed;inset:0;box-sizing:border-box;border:2px dashed #e2b84a;/* Not quite see-through: Windows gives the mouse of a see-through point to the window behind. */background:rgba(18,22,28,.02);app-region:drag;-webkit-app-region:drag;cursor:move;user-select:none;pointer-events:auto}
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
		/* Always there, at the same place: the options come out beside it, or below when there is no room. */
		.fixed,.options{position:absolute;top:5px;display:flex;gap:4px;font:600 13px system-ui,sans-serif;color:#fff}
		.fixed{right:20px;z-index:4}
		.options{left:20px;right:20px;z-index:3;flex-wrap:wrap;align-items:center;justify-content:flex-end;padding-right:74px;pointer-events:none;transition:opacity .16s,transform .16s,visibility .16s}
		.options[data-below]{padding-right:0}
		.options:not([data-open]){opacity:0;visibility:hidden;transform:translateX(14px)}
		.title{flex:1 1 0;min-width:0;height:26px;line-height:26px;padding:0 8px;box-sizing:border-box;border-radius:7px;background:#232b36;box-shadow:0 0 0 2px #232b36;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
		.options[data-below] .title{flex:0 0 calc(100% - 74px);margin-right:74px}
		button{pointer-events:auto;app-region:no-drag;-webkit-app-region:no-drag;display:grid;place-items:center;min-width:28px;height:26px;padding:0 7px;border:0;border-radius:7px;background:#232b36;color:#fff;font:inherit;cursor:pointer}
		button:hover{background:#3a4553}
		/* One panel: the card does not show between the buttons. */
		.options button{box-shadow:0 0 0 2px #232b36}
		/* Closed, their place is for dragging the overlay again. */
		.options:not([data-open]) button{app-region:drag;-webkit-app-region:drag;pointer-events:none}
		button[data-name=options][aria-expanded=true]{background:#5a6778}
		button[data-name=done]{min-width:34px;background:#e2b84a;color:#12161c}
		button[data-off]{text-decoration:line-through;color:#8b95a3}
		button[hidden]{display:none}
		svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round}`;
	frame = document.createElement("div");
	frame.className = "frame";
	options = document.createElement("div");
	options.className = "options";
	title = document.createElement("div");
	title.className = "title";
	background = button("background", "◐");
	captured = button("captured", "OBS");
	options.append(title, button("reset", "↺"), background, captured, button("remove", "✕"));
	fixed = document.createElement("div");
	fixed.className = "fixed";
	toggle = button("options", "");
	toggle.append(sliders());
	fixed.append(toggle, button("done", "OK"));
	frame.append(...["n", "s", "e", "w", "ne", "nw", "se", "sw"].map(handle), options, fixed);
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

/** Not enough width for the options beside the two fixed buttons. */
function below() {
	if (placing) options.toggleAttribute("data-below", innerWidth * placing.zoom < placing.beside);
}

function show() {
	if (!frame) return;
	frame.hidden = !placing;
	const { pageHeight } = placing ?? {};
	if (placing && pageHeight !== tall) setTall(pageHeight);
	if (!placing) return;
	// The page is zoomed to its chosen size; the buttons keep theirs.
	for (const part of [options, fixed]) part.style.zoom = String(1 / placing.zoom);
	options.toggleAttribute("data-open", placing.open);
	toggle.setAttribute("aria-expanded", String(placing.open));
	below();
	frame.style.setProperty("--k", String(1 / placing.zoom));
	title.textContent = placing.name;
	background.hidden = placing.opacity === undefined;
	background.textContent = `◐ ${placing.opacity} %`;
	captured.toggleAttribute("data-off", !placing.captured);
	for (const b of frame.querySelectorAll("button")) b.title = placing.words[b.dataset.name];
}

ipcRenderer.on("placing", (_e, value) => {
	placing = value;
	show();
});
window.addEventListener("DOMContentLoaded", build);
window.addEventListener("resize", () => below());
