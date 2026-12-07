// SPDX-License-Identifier: MPL-2.0
// Windows redrawn by a timer (Plugins, Accès, Tablette / téléphone) rebuild their whole content: a selection inside
// would vanish and the browser would extend it to the whole page. The guard says when to wait: mouse button held
// down in the window (a drag may be starting) or text in the window still selected (time to copy it).

/** True when `sel` is a non-empty selection that lies inside `root`. */
export function selectionInside(root, sel) {
	if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
	const at = sel.getRangeAt(0).commonAncestorContainer;
	return !!at && root.contains(at);
}

/**
 * Tracks the pointer and the selection for one window.
 * `busy()`: true while a redraw would break what the player is selecting.
 */
export function createRedrawGuard(root, { doc = document, getSelection = () => doc.getSelection?.() ?? null } = {}) {
	let pressed = false;
	root.addEventListener("pointerdown", () => (pressed = true));
	const release = () => (pressed = false);
	doc.addEventListener("pointerup", release);
	doc.addEventListener("pointercancel", release);
	return {
		busy: () => pressed || selectionInside(root, getSelection()),
	};
}
