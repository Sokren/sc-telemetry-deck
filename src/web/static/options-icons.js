// SPDX-License-Identifier: MPL-2.0
// Small drawings on the ⚙ Options choices that are easier to see than to read (shield sides, heading, warning lights).

const RING = '<circle cx="16" cy="13" r="5.5" />';
const CARD = '<rect x="4" y="3" width="24" height="18" rx="2" opacity=".45" />';
const LIGHTS = (y, from, to) => `<path d="M${from} ${y}H${to}" stroke-width="3" stroke-dasharray="2.5 2" />`;
const SHIP = '<path d="M16 8.5l3 7-3-1.5-3 1.5z" fill="currentColor" stroke="none" />';

const DRAWINGS = {
	sides_faces: `<path d="M9.6 5.6a9 9 0 0 1 12.8 0M9.6 18.4a9 9 0 0 0 12.8 0" />${SHIP}`,
	sides_four: `<path d="M12 4.1a9 9 0 0 1 8 0M12 19.9a9 9 0 0 0 8 0M7.9 8a9 9 0 0 0 0 8M24.1 8a9 9 0 0 1 0 8" />${SHIP}`,
	heading_compass: `${RING}<circle cx="16" cy="13" r="9.5" stroke-dasharray="1.5 2.2" /><path d="M16 1l2 3h-4z" fill="currentColor" stroke="none" />`,
	heading_arc: `${RING}<path d="M6 7.5a14 14 0 0 1 20 0" stroke-dasharray="1.5 2.2" /><path d="M16 .5l2 3h-4z" fill="currentColor" stroke="none" />`,
	heading_title: `${CARD}<path d="M4 8h24" opacity=".45" /><path d="M20 5.5h5" stroke-width="2.5" />`,
	heading_none: `${RING}`,
	lights_top: `<path d="M4 9h24v12H4z" opacity=".45" />${LIGHTS(4, 4, 28)}`,
	lights_ship: `${CARD}<path d="M8 8h16M8 11.5h16" opacity=".45" />${LIGHTS(16.5, 8, 24)}`,
	lights_none: `${CARD}`,
};

/** Drawing of a choice (`heading_arc`…), `null` when it has none. The markup above is constant: nothing from outside. */
export function optionIcon(key) {
	const drawing = DRAWINGS[key];
	if (!drawing) return null;
	const box = document.createElement("span");
	box.className = "opt-pic";
	box.setAttribute("aria-hidden", "true");
	box.innerHTML = `<svg viewBox="0 0 32 24" width="32" height="24" fill="none" stroke="currentColor" stroke-width="1.8">${drawing}</svg>`;
	return box;
}
