// SPDX-License-Identifier: MPL-2.0
// Sizes and places of the overlays, without Electron (tested in tests/overlay/).
"use strict";

const MIN_WIDTH = 160;
const MAX_WIDTH = 3840;
/** Room for the buttons shown while placing. */
const MIN_PLACING_HEIGHT = 76;
const STEP = 1.1;
const OPACITY_STEP = 15;

/** Page zoom that fills the chosen width. */
const zoomOf = (item) => item.width / item.naturalWidth;

/** Size of the window (screen px). `pageHeight`: height its page says it needs (page px), 0 while unknown. */
function sizeOf(item, pageHeight, placing) {
	const natural = item.naturalHeight ?? pageHeight;
	const height = Math.ceil(natural * zoomOf(item));
	return { width: Math.round(item.width), height: Math.max(height, placing ? MIN_PLACING_HEIGHT : 1) };
}

/** Whole window inside a screen (`area`), even when the screen it was on is gone; too big: its top left corner shows. */
function fit({ x, y, width, height }, area) {
	const inside = (v, from, length, size) => Math.round(Math.max(from, Math.min(v, from + length - size)));
	return { x: inside(x, area.x, area.width, width), y: inside(y, area.y, area.height, height), width, height };
}

/** Where an overlay never placed appears: top left, each one a little lower and further right. */
const firstPlace = (index, area) => ({ x: area.x + 40 + (index % 8) * 60, y: area.y + 60 + (index % 8) * 70 });

/** Width after one press on − or +. */
const nextWidth = (width, step) => Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, step > 0 ? width * STEP : width / STEP)));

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

module.exports = { MIN_PLACING_HEIGHT, firstPlace, fit, nextOpacity, nextWidth, pageUrl, sizeOf, zoomOf };
