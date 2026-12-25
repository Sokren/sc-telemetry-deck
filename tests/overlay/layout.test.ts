import { createRequire } from "node:module";
import { describe, expect, test } from "vitest";

const { EDGES, fit, firstPlace, firstWidth, nextOpacity, nextWidth, pageUrl, resize, sizeOf } = createRequire(import.meta.url)("../../overlay/layout.js");
const screen = { x: 0, y: 0, width: 3440, height: 1440 };

describe("overlay windows", () => {
	test("size: the page scaled to the chosen width; room for the buttons while placing", () => {
		const item = { width: 260, naturalWidth: 520 };
		expect(sizeOf(item, 650, false)).toEqual({ width: 260, height: 325 });
		expect(sizeOf(item, 0, false)).toEqual({ width: 260, height: 1 });
		expect(sizeOf(item, 60, true)).toEqual({ width: 260, height: 110 });
		expect(sizeOf({ width: 520, naturalWidth: 520 }, 60, true)).toEqual({ width: 520, height: 76 });
		expect(sizeOf({ width: 640, naturalWidth: 320, naturalHeight: 320 }, 0, false)).toEqual({ width: 640, height: 640 });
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

	test("buttons: width within limits, background in steps then back to 0", () => {
		expect(nextWidth(500, 1)).toBe(550);
		expect(nextWidth(165, -1)).toBe(160);
		expect(nextWidth(3800, 1)).toBe(3840);
		expect([0, 45, 50, 90, 100].map(nextOpacity)).toEqual([15, 60, 60, 100, 0]);
	});

	test("dragged by a side or a corner: same proportions, the opposite side stays", () => {
		const item = { width: 400, naturalWidth: 400 };
		const start = { x: 1000, y: 500, width: 400, height: 200 };
		const drag = (edge: string, dx: number, dy: number) => resize(item, 200, start, edge, dx, dy, screen);
		expect(drag("e", 100, 999)).toEqual({ x: 1000, y: 500, width: 500, height: 250 });
		expect(drag("w", -100, 0)).toEqual({ x: 900, y: 500, width: 500, height: 250 });
		expect(drag("s", 999, 50)).toEqual({ x: 1000, y: 500, width: 500, height: 250 });
		expect(drag("n", 0, -50)).toEqual({ x: 1000, y: 450, width: 500, height: 250 });
		expect(drag("se", 100, 50)).toEqual({ x: 1000, y: 500, width: 500, height: 250 });
		expect(drag("nw", -100, -50)).toEqual({ x: 900, y: 450, width: 500, height: 250 });
		expect(drag("ne", -100, 50)).toEqual({ x: 1000, y: 550, width: 300, height: 150 });
		// Narrowest size, and never past the screen.
		expect(drag("w", 9000, 0)).toMatchObject({ x: 1240, width: 160 });
		for (const edge of EDGES) {
			const b = drag(edge, edge.includes("w") ? -9000 : 9000, edge.includes("n") ? -9000 : 9000);
			expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= 3440 && b.y + b.height <= 1441).toBe(true);
			if (edge.includes("w")) expect(b.x + b.width).toBe(1400);
			else expect(b.x).toBe(1000);
		}
		// Height of the page not known yet.
		expect(resize(item, 0, start, "s", 0, 50, screen).width).toBe(500);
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
