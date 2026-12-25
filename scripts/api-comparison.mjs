// SPDX-License-Identifier: MPL-2.0
// Pages « Our API next to CIG's » of the web app: src/web/static/api-comparison.{fr,en}.html, written from
// docs/api/api-comparison(.fr).md and schema/actions.json. Never edit the HTML files by hand.
// Run by the web build (rollup.web.config.mjs), or alone: npm run api-comparison:build.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (file) => fs.readFileSync(path.join(root, file), "utf-8");
export const LANGS = ["fr", "en"];
export const pageFile = (lang) => path.join(root, `src/web/static/api-comparison.${lang}.html`);
export const sourceFile = (lang) => `docs/api/api-comparison${lang === "fr" ? ".fr" : ""}.md`;

/**
 * Order of the pages: id, CIG section, subsections. The Markdown titles come in the same order in both languages; the
 * list of the actions (a subsection of the source) becomes a page made from schema/actions.json.
 */
const PAGES = [
	{ id: "home", group: 0, cig: [], subs: [] },
	{ id: "example", group: 0, cig: [], subs: [] },
	{ id: "rules", group: 0, cig: [], subs: [] },
	{ id: "character", group: 1, cig: ["actor"], subs: ["vitals", "situation", "mission"] },
	{ id: "ship", group: 1, cig: ["vehicle.state"], subs: ["identity", "instruments", "shields", "quantum", "lights"] },
	{ id: "functions", group: 1, cig: ["vehicle.state"], subs: [] },
	{ id: "weapons", group: 1, cig: ["weapons"], subs: [] },
	{ id: "game", group: 1, cig: ["game"], subs: [] },
	{ id: "events", group: 1, cig: ["events"], subs: [] },
	{ id: "rest", group: 1, cig: ["header", "turret", "force_feedback"], subs: [] },
	{ id: "actions", group: 2, cig: ["TriggerGameAction"], subs: ["refusals", "ignored", "list"] },
	{ id: "added", group: 3, cig: [], subs: [] },
	{ id: "new", group: 3, cig: [], subs: ["answers", "routes"] },
	{ id: "sources", group: 3, cig: [], subs: [] },
];

const TEXTS = {
	fr: {
		groups: ["Démarrer", "Données", "Actions", "De notre côté"],
		home: "Vue d’ensemble",
		lead: "Retrouve chaque donnée de la Telemetry API de CIG dans la nôtre, et l’inverse. Le menu suit l’ordre de la trame de CIG. Pour aller vite, cherche un nom CIG ou le nôtre.",
		brief: "Les deux API en bref",
		bridge: "Le pont le plus direct",
		atCig: "Chez CIG\u00a0:",
		raw: "brut",
		listLead: "Liste du jeu @GAME, avec le nom affiché dans l’appli. La marque @HOLD signale les @N actions qui se maintiennent.",
		hold: "maintien",
		onPage: "Sur cette page",
		pages: "Pages",
		around: "Pages voisines",
		previous: "Précédent",
		next: "Suivant",
		menu: "Menu",
		find: "Rechercher",
		search: "Recherche",
		field: "Nom d’un champ ou d’une action",
		close: "Fermer",
		copy: "Copier",
		back: "← Docs",
		other: "English",
		ours: /^(nous$|nous renvoyons|api de sc telemetry deck)|chez nous|^champ de `\/character/i,
		flow: ["Le jeu envoie sa trame à l’appli, qui la sert aux écrans et aux plugins", "Le jeu", "API de CIG", "gRPC, port 2942", "Lit, traduit, met en forme", "Notre API", "HTTP et JSON, port 8743", "Écrans et plugins", "PC, téléphone, tablette"],
		cover: ["valeurs de CIG sur 179 ont un champ prêt à afficher chez nous", "se lisent seulement en brut, sous leur nom CIG"],
	},
	en: {
		groups: ["Start", "Data", "Actions", "Our side"],
		home: "Overview",
		lead: "Find each value of CIG's Telemetry API in ours, and the other way round. The menu follows the order of CIG's frame. To go fast, search for a CIG name or ours.",
		brief: "The two APIs in short",
		bridge: "The most direct bridge",
		atCig: "In CIG's API:",
		raw: "raw",
		listLead: "List of game version @GAME, with the name shown in the app. The mark @HOLD shows the @N actions that can be held.",
		hold: "hold",
		onPage: "On this page",
		pages: "Pages",
		around: "Nearby pages",
		previous: "Previous",
		next: "Next",
		menu: "Menu",
		find: "Search",
		search: "Search",
		field: "Name of a field or an action",
		close: "Close",
		copy: "Copy",
		back: "← Docs",
		other: "Français",
		ours: /^(ours$|we return|sc telemetry deck's api|our )|^field of `\/character/i,
		flow: ["The game sends its frame to the app, which serves it to screens and plugins", "The game", "CIG's API", "gRPC, port 2942", "Reads, translates, formats", "Our API", "HTTP and JSON, port 8743", "Screens and plugins", "PC, phone, tablet"],
		cover: ["CIG values out of 179 have a field ready to display on our side", "can only be read raw, under their CIG name"],
	},
};
/** Values of CIG's frame found in our formatted routes, out of 179 (counted from the tables, see « Sources »). */
const COVERED = 128;
const TOTAL = 179;

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const code = (s) => `<code>${esc(s).replace(/([_./])(?=\w)/g, "$1<wbr>")}</code>`;
/** Inline Markdown of the source: code, bold, links. */
const inline = (text) =>
	text
		.split(/(`[^`]+`)/)
		.map((p, i) =>
			i % 2
				? code(p.slice(1, -1))
				: esc(p.replaceAll("\\*", "*"))
						.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
						.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>'),
		)
		.join("");
const cells = (line) => line.trim().slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim());

/** One page file of a language, from its Markdown source. Throws when the source no longer has the expected parts. */
export function renderPage(lang, source, actions, names, game) {
	const t = TEXTS[lang];
	let row = 0;

	const table = (lines) => {
		const head = cells(lines[0]);
		const kinds = head.map((h) => (t.ours.test(h) || /^`(state|flashing)`/.test(h) ? "us" : /CIG/.test(h) ? "cig" : ""));
		const cell = (text, kind) => {
			const html = inline(text);
			return kind === "us" && new RegExp(`^${t.raw}\\b`).test(html) ? `<span class="raw">${t.raw}</span>${html.slice(t.raw.length)}` : html;
		};
		const body = lines.slice(2).map((l) => `<tr id="r${++row}">${cells(l).map((c, i) => `<td class="${kinds[i]}">${cell(c, kinds[i])}</td>`).join("")}</tr>`);
		return `<div class="scroll"><table class="stack"><thead><tr>${head.map((h, i) => `<th class="${kinds[i]}">${inline(h)}</th>`).join("")}</tr></thead><tbody>\n${body.join("\n")}\n</tbody></table></div>`;
	};

	const blocks = (text) => {
		const lines = text.trim().split("\n");
		const out = [];
		/** Lines from `i` while `keep` says so. */
		const run = (i, keep) => {
			let j = i;
			while (j < lines.length && keep(lines[j])) j++;
			return lines.slice(i, j);
		};
		for (let i = 0; i < lines.length; ) {
			const line = lines[i];
			if (line.startsWith("```")) {
				const inside = run(i + 1, (l) => !l.startsWith("```"));
				out.push(`<div class="code"><button type="button" class="copy">${t.copy}</button><pre><code>${esc(inside.join("\n"))}</code></pre></div>`);
				i += inside.length + 2;
			} else if (line.startsWith("|")) {
				const rows = run(i, (l) => l.startsWith("|"));
				out.push(table(rows));
				i += rows.length;
			} else if (line.startsWith("- ")) {
				const items = run(i, (l) => l.startsWith("- "));
				out.push(`<ul>${items.map((l) => `<li>${inline(l.slice(2))}</li>`).join("")}</ul>`);
				i += items.length;
			} else {
				if (line.trim()) out.push(`<p>${inline(line)}</p>`);
				i++;
			}
		}
		return out.join("\n");
	};

	/** « Title (`path`) » → title and CIG paths. */
	const heading = (text) => ({ title: text.replace(/ \(.*/, ""), paths: [...(text.match(/\((.*)\)/)?.[1] ?? "").matchAll(/`([^`]+)`/g)].map((m) => m[1]) });
	const pathLine = (paths) => (paths.length ? `<p class="path">${t.atCig} ${paths.map(code).join(" ")}</p>` : "");

	const sections = source
		.replace(/\r\n/g, "\n")
		.split(/^## /m)
		.slice(1)
		.map((part) => {
			const [text, ...subs] = part.split(/^### /m);
			const cut = (s) => [s.slice(0, s.indexOf("\n")), s.slice(s.indexOf("\n") + 1)];
			const [title, lead] = cut(text);
			return { ...heading(title), lead, subs: subs.map((s) => ({ ...heading(cut(s)[0]), text: cut(s)[1] })) };
		});
	if (sections.length !== PAGES.length) throw new Error(`${sourceFile(lang)}: ${sections.length} sections, ${PAGES.length} expected (scripts/api-comparison.mjs)`);

	const flow = () => {
		const [label, gameText, cig, cigText, app, us, usText, screens, screensText] = t.flow;
		const box = (cls, b, s) => `<div class="${cls}"><b>${b}</b><span>${s}</span></div>`;
		return `<div class="flow" role="img" aria-label="${label}">${box("n", "Star Citizen", gameText)}${box("w cig", cig, cigText)}${box("n", "SC Telemetry Deck", app)}${box("w us", us, usText)}${box("n", screens, screensText)}</div>
<div class="cover"><p><strong>${COVERED}</strong> ${t.cover[0]}</p><div class="bar"><i style="width:${((COVERED / TOTAL) * 100).toFixed(1)}%"></i></div><p><strong>${TOTAL - COVERED}</strong> ${t.cover[1]}</p></div>`;
	};

	const home = (section) => {
		const rest = section.lead.slice(section.lead.indexOf("|"));
		const end = rest.indexOf("\n\n");
		return `<p class="lead">${t.lead}</p>\n${flow()}\n<h2 id="home-brief">${t.brief}</h2>\n${blocks(rest.slice(0, end))}\n<h2 id="home-bridge">${t.bridge}</h2>\n${blocks(rest.slice(end))}`;
	};

	const actionList = () => {
		const hold = `<span class="hold">${t.hold}</span>`;
		const lead = esc(t.listLead).replace("@GAME", game).replace("@HOLD", hold).replace("@N", String(actions.filter((a) => a.holdable).length));
		const lists = [...new Set(actions.map((a) => a.category))].map((category) => {
			const list = actions.filter((a) => a.category === category);
			const items = list.map((a) => `<li id="a-${a.action_name.toLowerCase().replaceAll("_", "-")}"><code>${a.action_name}</code><span>${esc(names[a.action_name] ?? "")}</span>${a.holdable ? hold : ""}</li>`);
			return `<details class="cat" open><summary><code>${category}</code> <span>${list.length}</span></summary><ul class="acts">\n${items.join("\n")}\n</ul></details>`;
		});
		return `<p>${lead}</p>\n${lists.join("\n")}`;
	};

	/** Pages in reading order; the list of the actions leaves its section to be a page of its own. */
	const pages = PAGES.flatMap((page, i) => {
		const section = sections[i];
		if (section.subs.length !== page.subs.length) throw new Error(`${sourceFile(lang)}, « ${section.title} »: ${section.subs.length} parts, ${page.subs.length} expected (scripts/api-comparison.mjs)`);
		const subs = section.subs.map((s, k) => ({ ...s, id: `${page.id}-${page.subs[k]}` })).filter((s) => s.id !== "actions-list");
		const body = [page.id === "home" ? home(section) : blocks(section.lead), ...subs.map((s) => `<h2 id="${s.id}">${inline(s.title)}</h2>${pathLine(s.paths)}\n${blocks(s.text)}`)].join("\n");
		const made = [{ ...page, menu: page.id === "home" ? t.home : section.title, title: page.id === "home" ? source.match(/^# (.+)$/m)[1] : section.title, subs, body }];
		const list = section.subs[page.subs.indexOf("list")];
		if (list) made.push({ id: "action-list", group: page.group, cig: ["ListTriggerableActions"], menu: list.title, title: list.title, subs: [], body: actionList() });
		return made;
	});

	const menu = t.groups
		.map((group, g) => {
			const items = pages
				.filter((p) => p.group === g)
				.map((p) => `<li><a href="#${p.id}">${p.menu}</a>${p.subs.length ? `<ul>${p.subs.map((s) => `<li><a href="#${s.id}">${s.title}</a></li>`).join("")}</ul>` : ""}</li>`);
			return `<h2>${group}</h2><ul>${items.join("")}</ul>`;
		})
		.join("\n");
	const articles = pages.map((p, i) => {
		const toc = p.id === "home" ? [{ id: "home-brief", title: t.brief }, { id: "home-bridge", title: t.bridge }] : p.subs;
		const aside = toc.length ? `<aside><p>${t.onPage}</p><a href="#${p.id}">${p.title}</a>${toc.map((s) => `<a href="#${s.id}">${s.title}</a>`).join("")}</aside>` : "";
		const [before, after] = [pages[i - 1], pages[i + 1]];
		const nearby = `<nav class="pn" aria-label="${t.around}">${before ? `<a href="#${before.id}"><span>${t.previous}</span>${before.menu}</a>` : "<i></i>"}${after ? `<a class="nx" href="#${after.id}"><span>${t.next}</span>${after.menu}</a>` : ""}</nav>`;
		return `<article data-p="${p.id}"${i ? " hidden" : ""}><div class="doc"><p class="crumb">${t.groups[p.group]}</p><h1 id="${p.id}">${p.title}</h1>${pathLine(p.cig)}\n${p.body}\n${nearby}</div>${aside}</article>`;
	});

	const otherLang = lang === "fr" ? "en" : "fr";
	return `<!doctype html>
<html lang="${lang}">
<head>
<!-- SPDX-License-Identifier: MPL-2.0 -->
<!-- Made by scripts/api-comparison.mjs from ${sourceFile(lang)}: do not edit. -->
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${pages[0].title}</title>
<link rel="icon" href="favicon.svg" type="image/svg+xml" />
<link rel="stylesheet" href="api-comparison.css" />
</head>
<body>
<header><button id="menu" type="button" aria-expanded="false" aria-controls="side">${t.menu}</button><a href="#home">SC Telemetry Deck</a><button id="find" type="button"><span>${t.find}</span><kbd>Ctrl K</kbd></button></header>
<div class="wrap"><nav id="side" aria-label="${t.pages}"><p class="tools"><a href="docs.html">${t.back}</a><a id="lang" href="api-comparison.${otherLang}.html" lang="${otherLang}">${t.other}</a></p>
${menu}</nav><main>
${articles.join("\n")}
</main></div>
<dialog id="dlg" aria-label="${t.search}"><div class="sb"><input id="q" type="search" autocomplete="off" placeholder="heart_rate, v_eject…" aria-label="${t.field}" /><button id="x" type="button">${t.close}</button></div><div id="res"></div></dialog>
<script type="module" src="api-comparison.js"></script>
</body>
</html>
`;
}

/** Content of the page of a language, from the files of the repository. */
export function pageSource(lang) {
	const info = JSON.parse(read("schema/schema-info.json"));
	const labels = JSON.parse(read(`src/catalog/labels.${lang}.json`)).actions;
	return renderPage(lang, read(sourceFile(lang)), JSON.parse(read("schema/actions.json")).actions, labels, `${info.version} ${info.channel}`);
}

export function writePages() {
	for (const lang of LANGS) fs.writeFileSync(pageFile(lang), pageSource(lang));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) writePages();
