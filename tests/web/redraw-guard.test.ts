import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { createRedrawGuard, selectionInside } from "../../src/web/static/redraw-guard.js";

/** Minimal DOM stand-ins: a node knows its parent; `contains` walks up. */
type FakeNode = { parent?: FakeNode; contains?: (n: FakeNode) => boolean };
const node = (parent?: FakeNode): FakeNode => {
	const n: FakeNode = { parent };
	n.contains = (other) => {
		for (let p: FakeNode | undefined = other; p; p = p.parent) if (p === n) return true;
		return false;
	};
	return n;
};
const selection = (anchor: FakeNode | null, collapsed = false) => ({
	isCollapsed: collapsed,
	rangeCount: anchor ? 1 : 0,
	getRangeAt: () => ({ commonAncestorContainer: anchor }),
});

/** Event target recording listeners, to fire pointer events by hand. */
const target = () => {
	const on: Record<string, Array<() => void>> = {};
	return {
		addEventListener: (type: string, fn: () => void) => (on[type] ??= []).push(fn),
		fire: (type: string) => (on[type] ?? []).forEach((fn) => fn()),
	};
};

describe("selectionInside", () => {
	const dialog = node();
	const text = node(node(dialog));
	const outside = node();

	test("true for a non-empty selection inside the window", () => {
		expect(selectionInside(dialog, selection(text))).toBe(true);
	});
	test("false for a mere caret (collapsed selection)", () => {
		expect(selectionInside(dialog, selection(text, true))).toBe(false);
	});
	test("false for a selection elsewhere on the page", () => {
		expect(selectionInside(dialog, selection(outside))).toBe(false);
	});
	test("false with no selection at all", () => {
		expect(selectionInside(dialog, null)).toBe(false);
		expect(selectionInside(dialog, selection(null))).toBe(false);
	});
});

describe("createRedrawGuard", () => {
	const setup = (sel: () => unknown) => {
		const dialog = Object.assign(node(), target());
		const doc = target();
		const guard = createRedrawGuard(dialog, { doc, getSelection: sel });
		return { dialog, doc, guard };
	};

	test("free when nothing is pressed or selected", () => {
		const { guard } = setup(() => null);
		expect(guard.busy()).toBe(false);
	});

	test("busy while the mouse button is held down in the window (drag starting)", () => {
		const { dialog, doc, guard } = setup(() => null);
		dialog.fire("pointerdown");
		expect(guard.busy()).toBe(true);
		doc.fire("pointerup");
		expect(guard.busy()).toBe(false);
	});

	test("a cancelled pointer frees it too", () => {
		const { dialog, doc, guard } = setup(() => null);
		dialog.fire("pointerdown");
		doc.fire("pointercancel");
		expect(guard.busy()).toBe(false);
	});

	test("busy while text in the window stays selected (time to copy it)", () => {
		let sel: unknown = null;
		const { dialog, guard } = setup(() => sel);
		sel = selection(node(dialog));
		expect(guard.busy()).toBe(true);
		sel = selection(node(dialog), true);
		expect(guard.busy()).toBe(false);
	});
});
