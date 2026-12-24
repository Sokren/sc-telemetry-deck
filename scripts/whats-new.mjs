// SPDX-License-Identifier: MPL-2.0
// « What's new » of the web app: src/web/static/news-data.js, written from the release notes (docs/releases/vX.Y.Z.md)
// and the dates of the changelog. The notes are the only source: never edit news-data.js by hand.
// Run by the web build (rollup.web.config.mjs), or alone: npm run news:build.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const NEWS_FILE = path.join(root, "src/web/static/news-data.js");
/** Versions kept in the app; the older ones are in the changelog on GitHub. */
const KEPT = 5;

/** Titles of the notes shown in the app. */
const KINDS = {
	"New features": "new",
	Nouveautés: "new",
	"Before you update": "before",
	"Avant de mettre à jour": "before",
	Changes: "changes",
	Modifications: "changes",
	Fixes: "fixes",
	Corrections: "fixes",
	Security: "security",
	Sécurité: "security",
	"Deprecated and removed": "removed",
	"Obsolète et retiré": "removed",
};
/** Titles left out: for tool makers, or about the files of the release page. */
const LEFT_OUT = new Set(["API", "Downloads", "Téléchargements"]);

/**
 * One language of the notes: `{ summary, sections: [{ kind, blocks: [[type, text]] }] }`, type `h` (group title),
 * `li` (list item) or `p` (paragraph). The texts keep their bold, code and links. Throws on a line it cannot show.
 */
export function parseNotes(text, where) {
	const summary = text.match(/^\S*\s*\*\*(?:EN|FR) — [^*]+\*\* — (.+)$/m)?.[1]?.trim();
	if (!summary) throw new Error(`${where}: no summary on the first line`);
	const sections = [];
	let blocks = null;
	for (const raw of text.split(/\r?\n/)) {
		const title = raw.match(/^## (.+?)\s*$/)?.[1];
		if (title) {
			if (!KINDS[title] && !LEFT_OUT.has(title)) throw new Error(`${where}: unknown title « ${title} » (scripts/whats-new.mjs)`);
			blocks = KINDS[title] ? [] : null;
			if (blocks) sections.push({ kind: KINDS[title], blocks });
			continue;
		}
		const line = raw.trimEnd();
		if (!blocks || !line) continue;
		const group = line.match(/^\*\*([^*]+)\*\*$/)?.[1];
		if (group) blocks.push(["h", group]);
		else if (line.startsWith("- ")) blocks.push(["li", line.slice(2)]);
		else if (/^(\s|[|#!]|\d+\. )/.test(line)) throw new Error(`${where}: this line cannot be shown in the app: ${line}`);
		else blocks.push(["p", line.replace(/^> /, "")]);
	}
	return { summary, sections: sections.filter((s) => s.blocks.length) };
}

/** Numeric order of two `X.Y.Z` versions. */
const byVersion = (a, b) => a.split(".").reduce((d, n, i) => d || n - b.split(".")[i], 0);

/** Content of news-data.js, newest version first. */
export function newsSource() {
	const dir = path.join(root, "docs/releases");
	const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf-8");
	const versions = fs
		.readdirSync(dir)
		.map((f) => f.match(/^v(\d+\.\d+\.\d+)\.md$/)?.[1])
		.filter(Boolean)
		.sort(byVersion)
		.reverse()
		.slice(0, KEPT);
	const news = versions.map((version) => {
		const file = `v${version}.md`;
		const [en, fr, ...rest] = fs.readFileSync(path.join(dir, file), "utf-8").split(/^---\s*$/m);
		if (!fr || rest.length) throw new Error(`${file}: English, one « --- » line, then French`);
		const date = changelog.match(new RegExp(`^## \\[${version.replaceAll(".", "\\.")}\\] — (\\d{4}-\\d{2}-\\d{2})`, "m"))?.[1] ?? null;
		return { version, date, en: parseNotes(en, `${file} (EN)`), fr: parseNotes(fr, `${file} (FR)`) };
	});
	return `// SPDX-License-Identifier: MPL-2.0\n// Written by scripts/whats-new.mjs from docs/releases/: do not edit (npm run news:build).\nexport const NEWS = ${JSON.stringify(news, null, "\t")};\n`;
}

/** Writes news-data.js if the notes changed. */
export function writeNews() {
	const next = newsSource();
	const now = fs.existsSync(NEWS_FILE) ? fs.readFileSync(NEWS_FILE, "utf-8").replaceAll("\r\n", "\n") : "";
	if (now !== next) fs.writeFileSync(NEWS_FILE, next);
	return now !== next;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	console.log(writeNews() ? "news-data.js updated" : "news-data.js already up to date");
}
