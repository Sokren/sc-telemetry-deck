import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
// @ts-expect-error page JS module, no types
import { placeBlock } from "../../src/web/static/situation.js";

/** Minimal element: class, text, children; enough for the place block. */
type Node = { className: string; textContent: string; children: Node[]; childElementCount: number; append: (...c: Node[]) => void };
function fakeElement(): Node {
	const n: Node = {
		className: "",
		textContent: "",
		children: [],
		get childElementCount() {
			return n.children.length;
		},
		append: (...c) => void n.children.push(...c),
	};
	return n;
}
beforeEach(() => vi.stubGlobal("document", { createElement: fakeElement }));
afterEach(() => vi.unstubAllGlobals());

const t = (k: string) => ({ placeSystem: "System", placeNear: "Near", placePlace: "Place", placeArmistice: "Armistice zone", jurisdiction: "Jurisdiction:" })[k] ?? k;
const rows = (b: Node) => b.children.filter((r) => r.className.startsWith("qt-lvl")).map((r) => [r.className, r.children[0].textContent, r.children[1].textContent]);

describe("Navigation: where the player is", () => {
	test("game order kept, system first, place last, levels between are « near » (the game gives no type)", () => {
		const b = placeBlock({ location: ["Nyx System", "Nyx", "People's Service Station Delta"], jurisdiction: "Ungoverned", armistice: false }, t);
		expect(rows(b)).toEqual([
			["qt-lvl lvl-system", "System", "Nyx System"],
			["qt-lvl lvl-near", "Near", "Nyx"],
			["qt-lvl lvl-place", "Place", "People's Service Station Delta"],
		]);
		const foot = b.children.at(-1)!;
		expect(foot.children.map((c: Node) => c.textContent)).toEqual(["Jurisdiction: Ungoverned"]);
	});

	test("the system alone (inside a station): the place is « — »; armistice adds the green badge; nothing known → no block", () => {
		const b = placeBlock({ location: ["Nyx System"], jurisdiction: null, armistice: true }, t);
		expect(rows(b)).toEqual([
			["qt-lvl lvl-system", "System", "Nyx System"],
			["qt-lvl lvl-place lvl-none", "Place", "—"],
		]);
		expect(b.children.at(-1)!.children.map((c: Node) => [c.className, c.textContent])).toEqual([["sc-pill ok", "Armistice zone"]]);
		expect(placeBlock({ location: [], jurisdiction: null }, t)).toBeNull();
		expect(placeBlock(undefined, t)).toBeNull();
	});
});
