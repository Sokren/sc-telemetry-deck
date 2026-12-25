// SPDX-License-Identifier: MPL-2.0
// Sizes and places of the overlays, without Electron (tested in tests/overlay/).
"use strict";

const MIN_WIDTH = 160;
const MAX_WIDTH = 3840;
/** Room for the buttons shown while placing: one row, or two when the overlay is narrow. */
const MIN_PLACING_HEIGHT = 76;
const NARROW = 310;
const MIN_NARROW_HEIGHT = 110;
const STEP = 1.1;
const OPACITY_STEP = 15;

/** Page zoom that fills the chosen width. */
const zoomOf = (item) => item.width / item.naturalWidth;

/** Size of the window (screen px). `pageHeight`: height its page says it needs (page px), 0 while unknown. */
function sizeOf(item, pageHeight, placing) {
	const natural = item.naturalHeight ?? pageHeight;
	const height = Math.ceil(natural * zoomOf(item));
	const room = item.width < NARROW ? MIN_NARROW_HEIGHT : MIN_PLACING_HEIGHT;
	return { width: Math.round(item.width), height: Math.max(height, placing ? room : 1) };
}

/** Sides and corners that can be dragged. */
const EDGES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

/**
 * Overlay dragged by a side or a corner: its content keeps its proportions and the opposite side stays where it is.
 * `start`: window when it was taken, `dx`, `dy`: way of the mouse since then, `area`: its screen.
 */
function resize(item, pageHeight, start, edge, dx, dy, area) {
	const natural = item.naturalHeight ?? pageHeight;
	const { width: w } = start;
	const h = natural ? (w * natural) / item.naturalWidth : start.height;
	const [north, west] = [edge.includes("n"), edge.includes("w")];
	const wide = west ? -dx : edge.includes("e") ? dx : 0;
	const high = north ? -dy : edge.includes("s") ? dy : 0;
	// A corner follows the mouse along the diagonal.
	let scale = 1 + (edge.length === 2 ? (wide * w + high * h) / (w * w + h * h) : wide / w + high / h);
	// Up to the edges of the screen, so that the opposite side does not have to move.
	const room = Math.min((west ? start.x + w - area.x : area.x + area.width - start.x) / w, (north ? start.y + start.height - area.y : area.y + area.height - start.y) / h);
	scale = Math.min(scale, Math.max(1, room));
	const width = clampWidth(w * scale);
	const size = sizeOf({ ...item, width }, pageHeight, true);
	return fit({ x: west ? start.x + w - size.width : start.x, y: north ? start.y + start.height - size.height : start.y, ...size }, area);
}

/** Whole window inside a screen (`area`), even when the screen it was on is gone; too big: its top left corner shows. */
function fit({ x, y, width, height }, area) {
	const inside = (v, from, length, size) => Math.round(Math.max(from, Math.min(v, from + length - size)));
	return { x: inside(x, area.x, area.width, width), y: inside(y, area.y, area.height, height), width, height };
}

/** Where an overlay never placed appears: top left, each one a little lower and further right. */
const firstPlace = (index, area) => ({ x: area.x + 40 + (index % 8) * 60, y: area.y + 60 + (index % 8) * 70 });

const clampWidth = (width) => Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width)));

/** Width after one press on − or +. */
const nextWidth = (width, step) => clampWidth(step > 0 ? width * STEP : width / STEP);

/** Width at first, before any change of size. */
const firstWidth = (item) => clampWidth(item.naturalWidth);

/** Background after one press: 0, 15, 30 … 90, 100, then back to 0. */
const nextOpacity = (opacity) => {
	if (opacity >= 100) return 0;
	return Math.min(100, Math.floor(opacity / OPACITY_STEP) * OPACITY_STEP + OPACITY_STEP);
};

/** Address of the page: the app's own, or a plugin's page on this PC; anything else is refused. */
function pageUrl(item, base) {
	const url = new URL(item.url, base);
	return url.protocol === "http:" && url.hostname === "127.0.0.1" ? url.href : undefined;
}

module.exports = { EDGES, firstPlace, firstWidth, fit, nextOpacity, nextWidth, pageUrl, resize, sizeOf, zoomOf };
