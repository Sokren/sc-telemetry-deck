// SPDX-License-Identifier: MPL-2.0
// Sizes and places of the overlays, without Electron (tested in tests/overlay/).
"use strict";

const MIN_WIDTH = 160;
const MAX_WIDTH = 3840;
/** Room for the two buttons always shown while placing. */
const MIN_PLACING_HEIGHT = 36;
/** With its options open, by width of the overlay: beside these buttons, on a row of their own, or on two. */
const OPTIONS_BESIDE = 285;
const OPTIONS_BELOW = 210;
const optionsHeight = (width) => (width >= OPTIONS_BESIDE ? MIN_PLACING_HEIGHT : width >= OPTIONS_BELOW ? 66 : 96);
/** Lowest page (page px). */
const MIN_PAGE_HEIGHT = 20;
const OPACITY_STEP = 15;

/** Width its page is laid out in (page px). `page.minWidth`: what its content needs now, 0 while unknown. */
const pageWidthOf = (item, page) => (item.pageWidth ? Math.max(item.pageWidth, page.minWidth) : item.naturalWidth);

/** Page zoom that fills the chosen width (rounded: the same size must give the same zoom). */
const zoomOf = (item) => Math.round((item.width / (item.pageWidth ?? item.naturalWidth)) * 1e4) / 1e4;

/** Height of its page (page px), 0 while unknown. */
const pageHeightOf = (item, page) => item.naturalHeight ?? (item.pageHeight ? Math.max(item.pageHeight, page.minHeight) : page.height);

/** Size of the window (screen px). `page`: `{ height, minWidth, minHeight }`, what its page says (page px). `open`: its options are open. */
function sizeOf(item, page, placing, open = false) {
	const width = item.pageWidth ? pageWidthOf(item, page) * zoomOf(item) : item.width;
	const height = Math.ceil(pageHeightOf(item, page) * zoomOf(item));
	const room = open ? optionsHeight(width) : MIN_PLACING_HEIGHT;
	return { width: Math.round(width), height: Math.max(height, placing ? room : 1) };
}

/** Sides and corners that can be dragged. */
const EDGES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

/**
 * Overlay dragged by a side or a corner; the opposite side stays where it is. A side closes or opens the empty room of
 * the page, whose text keeps its size; a corner makes everything bigger or smaller, and so does any side of a plugin's
 * page, which is made for one shape. Gives the window and what changes in the item.
 * `start`: window when it was taken, `dx`, `dy`: way of the mouse since then, `area`: its screen, `open`: its options are open.
 */
function resize(item, page, start, edge, dx, dy, area, open = false) {
	const zoom = zoomOf(item);
	const { width: w } = start;
	const h = pageHeightOf(item, page) * zoom || start.height;
	const [north, west] = [edge.includes("n"), edge.includes("w")];
	const wide = west ? -dx : edge.includes("e") ? dx : 0;
	const high = north ? -dy : edge.includes("s") ? dy : 0;
	// Up to the edges of the screen, so that the opposite side does not have to move.
	const roomX = Math.max(w, west ? start.x + w - area.x : area.x + area.width - start.x);
	const roomY = Math.max(h, north ? start.y + start.height - area.y : area.y + area.height - start.y);
	const patch = {};
	if (edge.length === 2 || item.kind === "plugin") {
		// A corner follows the mouse along the diagonal.
		const scale = 1 + (edge.length === 2 ? (wide * w + high * h) / (w * w + h * h) : wide / w + high / h);
		patch.width = clampWidth(w * Math.min(scale, roomX / w, roomY / h));
	} else if (wide || edge === "e" || edge === "w") {
		patch.width = clampWidth(Math.min(roomX, Math.max(w + wide, page.minWidth * zoom)));
		patch.pageWidth = patch.width / zoom;
	} else patch.pageHeight = Math.max(page.minHeight, MIN_PAGE_HEIGHT, Math.min(roomY, h + high) / zoom);
	const size = sizeOf({ ...item, ...patch }, page, true, open);
	return { patch, bounds: fit({ x: west ? start.x + w - size.width : start.x, y: north ? start.y + start.height - size.height : start.y, ...size }, area) };
}

/** Whole window inside a screen (`area`), even when the screen it was on is gone; too big: its top left corner shows. */
function fit({ x, y, width, height }, area) {
	const inside = (v, from, length, size) => Math.round(Math.max(from, Math.min(v, from + length - size)));
	return { x: inside(x, area.x, area.width, width), y: inside(y, area.y, area.height, height), width, height };
}

/** Where an overlay never placed appears: top left, each one a little lower and further right. */
const firstPlace = (index, area) => ({ x: area.x + 40 + (index % 8) * 60, y: area.y + 60 + (index % 8) * 70 });

const clampWidth = (width) => Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width)));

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

module.exports = { EDGES, OPTIONS_BESIDE, firstPlace, firstWidth, fit, nextOpacity, pageUrl, resize, sizeOf, zoomOf };
