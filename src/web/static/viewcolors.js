// SPDX-License-Identifier: MPL-2.0
// Colours of a player's view (`colors` of a view, `color` of a section or an item): a ready-made palette (style.css,
// `.view-theme[data-theme="…"]`), then the player's own colours over it. The green, orange and red of the alerts are not
// touched.

const mix = (a, share, b) => `color-mix(in srgb, ${a} ${share}%, ${b})`;

/** CSS variables of the player's own colours; what is not chosen keeps following the palette. */
export function viewVars({ accent, bg, card, text } = {}) {
	const vars = {};
	if (accent) Object.assign(vars, { "--accent": accent, "--deck-accent": accent });
	if (bg) Object.assign(vars, { "--bg": bg, "--field": bg });
	if (card) {
		// Shades of the card's colour, towards the text: raised keys, lines, borders.
		const ink = text ?? "var(--text)";
		Object.assign(vars, {
			"--panel": card,
			"--card": mix(card, 94, ink),
			"--inset": mix(card, 97, ink),
			"--raised": mix(card, 90, ink),
			"--hover": mix(card, 85, ink),
			"--active": mix(card, 80, ink),
			"--line": mix(card, 84, ink),
			"--raised-line": mix(card, 76, ink),
			"--line-strong": mix(card, 68, ink),
		});
	}
	if (text) Object.assign(vars, { "--text": text, "--muted": mix(text, 66, card ?? "var(--panel)") });
	return vars;
}

const NAMES = ["--accent", "--deck-accent", "--bg", "--field", "--panel", "--card", "--inset", "--raised", "--hover", "--active", "--line", "--raised-line", "--line-strong", "--text", "--muted"];

/** Puts the colours of a view on its box. */
export function applyColors(root, colors) {
	root.classList.toggle("view-theme", !!colors?.theme);
	if (colors?.theme) root.dataset.theme = colors.theme;
	else delete root.dataset.theme;
	const vars = viewVars(colors);
	for (const name of NAMES) {
		if (vars[name]) root.style.setProperty(name, vars[name]);
		else root.style.removeProperty(name);
	}
}

/** Colour of one section or one item: its accent, and the class that lets gauges take it (style.css, deck.css). */
export function setColor(node, color) {
	node.classList.toggle("tinted", !!color);
	for (const name of ["--accent", "--deck-accent"]) {
		if (color) node.style.setProperty(name, color);
		else node.style.removeProperty(name);
	}
}

/** Keys of a view in the order the app saves them (`look`, then `colors`): copies stay comparable. */
export function normalView(view) {
	const { look, colors } = view;
	delete view.look;
	delete view.colors;
	if (look) view.look = look;
	if (!colors) return view;
	view.colors = {};
	for (const key of ["theme", "accent", "bg", "card", "text"]) if (colors[key]) view.colors[key] = colors[key];
	return view;
}
