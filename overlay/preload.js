// SPDX-License-Identifier: MPL-2.0
// Added to the page of an overlay: tells how tall it is, and draws the frame and its buttons while placing.
"use strict";
const { ipcRenderer } = require("electron");

let placing;
let frame;
let bar;
let title;
let background;
let captured;

function button(name, text) {
	const b = document.createElement("button");
	b.type = "button";
	b.dataset.name = name;
	b.textContent = text;
	b.addEventListener("click", () => ipcRenderer.send("button", name));
	return b;
}

function build() {
	const root = document.documentElement;
	const height = () => root.dataset.overlayHeight !== undefined && ipcRenderer.send("height", Number(root.dataset.overlayHeight));
	new MutationObserver(height).observe(root, { attributes: true, attributeFilter: ["data-overlay-height"] });
	height();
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
		.bar{position:absolute;left:0;right:0;bottom:6px;display:flex;flex-wrap:wrap;justify-content:center;gap:4px;font:600 13px system-ui,sans-serif}
		.title{flex-basis:100%;text-align:center;color:#fff;text-shadow:0 0 4px #000,0 0 4px #000;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
		button{app-region:no-drag;-webkit-app-region:no-drag;min-width:30px;height:30px;padding:0 7px;border:0;border-radius:7px;background:#12161c;color:#fff;font:inherit;cursor:pointer}
		button:hover{background:#2a323d}
		button[data-name=done]{background:#e2b84a;color:#12161c}
		button[data-off]{text-decoration:line-through;color:#8b95a3}
		button[hidden]{display:none}`;
	frame = document.createElement("div");
	frame.className = "frame";
	bar = document.createElement("div");
	bar.className = "bar";
	title = document.createElement("div");
	title.className = "title";
	background = button("background", "◐");
	captured = button("captured", "OBS");
	bar.append(title, button("smaller", "−"), button("bigger", "+"), background, captured, button("remove", "✕"), button("done", "OK"));
	frame.append(bar);
	shadow.append(style, frame);
	document.body.append(host);
	show();
}

function show() {
	if (!frame) return;
	frame.hidden = !placing;
	if (!placing) return;
	// The page is zoomed to its chosen size; the buttons keep theirs.
	bar.style.zoom = String(1 / placing.zoom);
	title.textContent = placing.name;
	background.hidden = placing.opacity === undefined;
	background.textContent = `◐ ${placing.opacity} %`;
	captured.toggleAttribute("data-off", !placing.captured);
	for (const b of bar.querySelectorAll("button")) b.title = placing.words[b.dataset.name];
}

ipcRenderer.on("placing", (_e, value) => {
	placing = value;
	show();
});
window.addEventListener("DOMContentLoaded", build);
