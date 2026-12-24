// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
import { describe, expect, test } from "vitest";
import { I18N } from "../../src/web/static/i18n.js";

const root = new URL("../../", import.meta.url);
const read = (file: string) => fs.readFileSync(new URL(file, root), "utf-8");
const page = read("src/web/static/docs.js");

describe("Docs page", () => {
	test("opens from the ☰ menu, no longer from the bar or the Options", () => {
		const html = read("src/web/static/index.html");
		const menu = html.slice(html.indexOf('id="menu"'), html.indexOf("</nav>"));
		for (const part of ['href="docs.html"', 'id="fullscreen"', 'id="fullscreen-tab"', 'id="menu-version"']) expect(menu, part).toContain(part);
		expect(html).not.toMatch(/href="(ships\.html|api-comparison|\/api\/docs)/);
	});

	test.each(["fr", "en"] as const)("every link has its texts and its file (%s)", (lang) => {
		const keys = [...page.matchAll(/\{ key: "(\w+)", href/g)].map((m) => m[1]);
		expect(keys).toEqual(["ships", "compare", "swagger", "reference", "cig", "guide", "plugins"]);
		for (const key of keys) for (const id of [`docs_${key}`, `docsHint_${key}`]) expect(I18N[lang][id], id).toBeTruthy();
		for (const file of [`src/web/static/api-comparison.${lang}.html`, "src/web/static/ships.html", `docs/api/web-app-api${lang === "fr" ? ".fr" : ""}.md`, `examples/plugins/GUIDE.${lang}.md`]) expect(fs.existsSync(new URL(file, root)), file).toBe(true);
	});

	test("the pages it opens lead back to it", () => {
		for (const file of ["ships.html", "api-comparison.fr.html", "api-comparison.en.html"]) expect(read(`src/web/static/${file}`), file).toContain('href="docs.html"');
	});
});
