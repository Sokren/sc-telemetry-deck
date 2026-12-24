// SPDX-License-Identifier: MPL-2.0
// « Docs » page (docs.html): the ships in 3D, the API and the guides, in one place. Opened from the top bar of the app.

import { canDraw, draw, readColours, VIEWPOINTS } from "./holo-draw.js";
import { findHull, meshOf } from "./holo.js";
import { I18N } from "./i18n.js";
import { applyTheme, readTheme } from "./themes.js";

const REPO = "https://github.com/Sokren/sc-telemetry-deck";

/** Same choice as the app (app.js): the language kept on this device, else the browser's. */
function language() {
	let kept = null;
	try {
		kept = localStorage.getItem("sctd-lang");
	} catch {
		/* storage unavailable */
	}
	return kept === "fr" || kept === "en" ? kept : (navigator.language || "").toLowerCase().startsWith("fr") ? "fr" : "en";
}
const lang = language();
const t = (key) => I18N[lang][key];
const file = (path) => `${REPO}/blob/main/${path}`;

/** Ships drawn on the card of the ships page. */
const PREVIEW = ["aegs_avenger_titan", "drak_cutlass_black", "aegs_gladius"];

/** Groups of the page. `key`: texts `docs_<key>` and `docsHint_<key>`. An https address leaves the app (↗). */
const GROUPS = [
	{ key: "docsShips", links: [{ key: "ships", href: "ships.html", ship: true }] },
	{
		key: "docsApi",
		links: [
			{ key: "compare", href: `api-comparison.${lang}.html` },
			{ key: "swagger", href: "/api/docs" },
			{ key: "reference", href: file(`docs/api/web-app-api${lang === "fr" ? ".fr" : ""}.md`) },
			{ key: "cig", href: "https://developers.robertsspaceindustries.com" },
		],
	},
	{
		key: "docsGuides",
		links: [
			{ key: "guide", href: lang === "fr" ? file("README.fr.md") : `${REPO}#readme` },
			{ key: "plugins", href: file(`examples/plugins/GUIDE.${lang}.md`) },
		],
	},
];

function element(tag, className, text) {
	const el = document.createElement(tag);
	if (className) el.className = className;
	if (text) el.textContent = text;
	return el;
}

function card({ key, href, ship }) {
	const a = element("a", "docs-card");
	a.href = href;
	const outside = href.startsWith("https:");
	if (outside) {
		a.target = "_blank";
		a.rel = "noopener";
	}
	const words = element("span", "docs-words");
	words.append(element("strong", "", t(`docs_${key}`) + (outside ? " ↗" : "")), element("span", "hint", t(`docsHint_${key}`)));
	a.append(words);
	if (ship) {
		const pictures = element("span", "docs-ships");
		pictures.setAttribute("aria-hidden", "true");
		pictures.append(...PREVIEW.map((id) => Object.assign(element("canvas"), { id })));
		a.classList.add("docs-wide");
		a.append(pictures);
	}
	return a;
}

applyTheme(readTheme());
document.documentElement.lang = lang;
document.title = `${t("docsTitle")} — SC Telemetry Deck`;
document.getElementById("docs-title").textContent = t("docsTitle");
document.getElementById("docs-back").textContent = t("docsBack");
document.getElementById("docs-list").replaceChildren(
	...GROUPS.map(({ key, links }) => {
		const section = element("section");
		const grid = element("div", "docs-grid");
		grid.append(...links.map(card));
		section.append(element("h2", "", t(key)), grid);
		return section;
	}),
);

function drawShips() {
	for (const id of PREVIEW) draw(document.getElementById(id), { view: VIEWPOINTS.three, zoom: 1.05, lift: 0, lite: true, still: true, t: 0, ring: null, ship: meshOf(findHull(id)) });
}
if (canDraw()) {
	readColours();
	drawShips();
	addEventListener("resize", drawShips);
} else document.querySelector(".docs-ships")?.remove();
