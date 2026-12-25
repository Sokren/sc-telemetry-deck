import { createRequire } from "node:module";
import { describe, expect, test } from "vitest";

const { EDGES, fit, firstPlace, firstWidth, nextOpacity, pageUrl, resize, sizeOf, zoomOf } = createRequire(import.meta.url)("../../overlay/layout.js");
const screen = { x: 0, y: 0, width: 3440, height: 1440 };

describe("overlay windows", () => {
	const page = (height: number, minWidth = 0, minHeight = 0) => ({ height, minWidth, minHeight });

	test("size: the page scaled to the chosen width; room for the buttons while placing", () => {
		const item = { width: 260, naturalWidth: 520 };
		expect(sizeOf(item, page(650), false)).toEqual({ width: 260, height: 325 });
		expect(sizeOf(item, page(0), false)).toEqual({ width: 260, height: 1 });
		expect(sizeOf(item, page(60), true)).toEqual({ width: 260, height: 36 });
		expect(sizeOf({ width: 520, naturalWidth: 520 }, page(60), true)).toEqual({ width: 520, height: 60 });
		expect(sizeOf({ width: 640, naturalWidth: 320, naturalHeight: 320 }, page(0), false)).toEqual({ width: 640, height: 640 });
	});

	test("size: a page laid out narrower or lower keeps its zoom, and never cuts its content", () => {
		const item = { width: 400, pageWidth: 200, naturalWidth: 360 };
		expect(zoomOf(item)).toBe(2);
		expect(sizeOf(item, page(100, 180), false)).toEqual({ width: 400, height: 200 });
		expect(sizeOf(item, page(100, 230), false)).toEqual({ width: 460, height: 200 });
		expect(sizeOf({ ...item, pageHeight: 80 }, page(100, 180, 60), false)).toEqual({ width: 400, height: 160 });
		expect(sizeOf({ ...item, pageHeight: 80 }, page(100, 180, 90), false)).toEqual({ width: 400, height: 180 });
	});

	test("always whole on a screen, also a second one on the left", () => {
		expect(fit({ x: 3400, y: 1400, width: 300, height: 200 }, screen)).toEqual({ x: 3140, y: 1240, width: 300, height: 200 });
		expect(fit({ x: -2000, y: 10, width: 300, height: 200 }, { x: -1920, y: 0, width: 1920, height: 1080 })).toMatchObject({ x: -1920, y: 10 });
		expect(fit({ x: 50, y: 50, width: 300, height: 5000 }, screen)).toMatchObject({ y: 0 });
	});

	test("first places differ and stay on the screen", () => {
		const places = Array.from({ length: 8 }, (_, i) => firstPlace(i, screen));
		expect(new Set(places.map((p) => `${p.x},${p.y}`)).size).toBe(8);
		expect(places.every((p) => p.x >= 0 && p.y >= 0 && p.y < 1080)).toBe(true);
	});

	test("options open: more room when the overlay is narrow", () => {
		const low = (width: number, open: boolean) => sizeOf({ width, naturalWidth: width }, page(20), true, open).height;
		expect([600, 260, 180].map((w) => low(w, false))).toEqual([36, 36, 36]);
		expect([600, 260, 180].map((w) => low(w, true))).toEqual([36, 66, 96]);
	});

	test("background in steps then back to 0", () => {
		expect([0, 45, 50, 90, 100].map(nextOpacity)).toEqual([15, 60, 60, 100, 0]);
	});

	describe("dragged with the mouse, the opposite side stays", () => {
		const item = { width: 800, naturalWidth: 400 };
		const start = { x: 1000, y: 500, width: 800, height: 400 };
		const drag = (edge: string, dx: number, dy: number, more = {}) => resize({ ...item, ...more }, page(200, 180, 120), start, edge, dx, dy, screen);

		test("a side: only its own direction, down to what the content needs; the text keeps its size", () => {
			expect(drag("e", -100, 999)).toEqual({ patch: { width: 700, pageWidth: 350 }, bounds: { x: 1000, y: 500, width: 700, height: 400 } });
			expect(drag("w", 100, 0)).toEqual({ patch: { width: 700, pageWidth: 350 }, bounds: { x: 1100, y: 500, width: 700, height: 400 } });
			expect(drag("s", 999, -50)).toEqual({ patch: { pageHeight: 175 }, bounds: { x: 1000, y: 500, width: 800, height: 350 } });
			expect(drag("n", 0, -50)).toEqual({ patch: { pageHeight: 225 }, bounds: { x: 1000, y: 450, width: 800, height: 450 } });
			expect(drag("w", 9000, 0)).toMatchObject({ patch: { pageWidth: 180 }, bounds: { x: 1440, width: 360 } });
			expect(drag("s", 0, -9000)).toMatchObject({ patch: { pageHeight: 120 }, bounds: { y: 500, height: 240 } });
		});

		test("a corner: everything bigger or smaller", () => {
			expect(drag("se", 200, 100)).toEqual({ patch: { width: 1000 }, bounds: { x: 1000, y: 500, width: 1000, height: 500 } });
			expect(drag("nw", -200, -100)).toEqual({ patch: { width: 1000 }, bounds: { x: 800, y: 400, width: 1000, height: 500 } });
			expect(drag("ne", -200, 100)).toEqual({ patch: { width: 600 }, bounds: { x: 1000, y: 600, width: 600, height: 300 } });
			// The room already closed stays closed.
			expect(drag("se", 200, 100, { pageWidth: 400 }).patch).toEqual({ width: 1000 });
		});

		test("a plugin's page keeps its shape by any side", () => {
			const plugin = { kind: "plugin", width: 400, naturalWidth: 200, naturalHeight: 200 };
			expect(resize(plugin, page(0), { x: 0, y: 0, width: 400, height: 400 }, "e", 100, 0, screen)).toEqual({ patch: { width: 500 }, bounds: { x: 0, y: 0, width: 500, height: 500 } });
		});

		test("never past the screen", () => {
			for (const edge of EDGES) {
				const { bounds: b } = drag(edge, edge.includes("w") ? -9000 : 9000, edge.includes("n") ? -9000 : 9000);
				expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= 3440 && b.y + b.height <= 1441).toBe(true);
				if (edge.includes("w")) expect(b.x + b.width).toBe(1800);
				else expect(b.x).toBe(1000);
			}
		});
	});

	test("original size within the limits", () => {
		expect(firstWidth({ naturalWidth: 420 })).toBe(420);
		expect(firstWidth({ naturalWidth: 90 })).toBe(160);
	});

	test("only pages of this PC", () => {
		const base = "http://127.0.0.1:8743";
		expect(pageUrl({ url: "/?overlay=view%3Amain&t=k" }, base)).toBe("http://127.0.0.1:8743/?overlay=view%3Amain&t=k");
		expect(pageUrl({ url: "http://127.0.0.1:8815/stream.html" }, base)).toBe("http://127.0.0.1:8815/stream.html");
		for (const url of ["https://example.org/", "//example.org/x", "file:///c:/x"]) expect(pageUrl({ url }, base)).toBeUndefined();
	});
});
