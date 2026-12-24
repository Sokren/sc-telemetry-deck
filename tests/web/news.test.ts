// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
import { describe, expect, test } from "vitest";
import { VERSION } from "../../src/web/server-core.js";
import { I18N } from "../../src/web/static/i18n.js";
// @ts-expect-error build script, no types
import { NEWS_FILE, newsSource, parseNotes } from "../../scripts/whats-new.mjs";
// @ts-expect-error page JS module, no types
import { inline, newer, newsAtStart } from "../../src/web/static/news.js";
// @ts-expect-error page JS module, no types
import { NEWS } from "../../src/web/static/news-data.js";

type Lang = { summary: string; sections: { kind: string; blocks: [string, string][] }[] };
const news = NEWS as { version: string; date: string | null; en: Lang; fr: Lang }[];

describe("what's new, content", () => {
	test("news-data.js is up to date with docs/releases (else: npm run news:build)", () => {
		expect(fs.readFileSync(NEWS_FILE, "utf-8").replaceAll("\r\n", "\n")).toBe(newsSource());
	});

	test("the version of the app has its notes, the same in both languages", () => {
		if (!VERSION.includes("-")) expect(news[0].version).toBe(VERSION);
		for (const n of news) expect(n.fr.sections.map((s) => [s.kind, s.blocks.map((b) => b[0])]), n.version).toEqual(n.en.sections.map((s) => [s.kind, s.blocks.map((b) => b[0])]));
	});

	test.each(["fr", "en"] as const)("every section has a title (%s)", (lang) => {
		for (const n of news) for (const s of n[lang].sections) expect(I18N[lang][`news_${s.kind}`], s.kind).toBeTruthy();
	});

	test("a title or a line the app cannot show stops the build", () => {
		const head = "**EN — SC Telemetry Deck 1.0.0** — Summary.\n\n";
		expect(parseNotes(`${head}## Fixes\n\n- One\n\n## API\n\n| a |`, "x")).toEqual({ summary: "Summary.", sections: [{ kind: "fixes", blocks: [["li", "One"]] }] });
		expect(() => parseNotes(`${head}## Surprise\n`, "x")).toThrow("Surprise");
		expect(() => parseNotes(`${head}## Fixes\n| a |`, "x")).toThrow("cannot be shown");
		expect(() => parseNotes("## Fixes\n", "x")).toThrow("summary");
	});
});

describe("what's new, at start", () => {
	const known = ["0.5.10", "0.5.9", "0.5.8"];
	const at = (o: object) => newsAtStart({ version: "0.5.10", seen: null, used: true, known, ...o });

	test("numeric order", () => {
		expect(newer("0.5.10", "0.5.9")).toBe(true);
		expect(newer("0.5.9", "0.5.9-dev")).toBe(false);
	});
	test("first install: noted, nothing shown", () => expect(at({ used: false })).toEqual({ show: [], remember: true }));
	test("update from a version without this window: the current one", () => expect(at({})).toEqual({ show: ["0.5.10"], remember: false }));
	test("already read", () => expect(at({ seen: "0.5.10" }).show).toEqual([]));
	test("every version missed", () => expect(at({ seen: "0.5.8" }).show).toEqual(["0.5.10", "0.5.9"]));
	test("back to an older version: nothing", () => expect(at({ seen: "0.5.10", version: "0.5.9" }).show).toEqual([]));
	test("version without notes: nothing shown nor noted", () => expect(at({ version: "0.6.0" })).toEqual({ show: [], remember: false }));
});

test("texts: bold, code, and https links only", () => {
	expect(inline("a **b** `c` [d](https://e.com)")).toEqual([
		{ type: "text", text: "a " },
		{ type: "bold", text: "b" },
		{ type: "text", text: " " },
		{ type: "code", text: "c" },
		{ type: "text", text: " " },
		{ type: "link", text: "d", href: "https://e.com" },
	]);
	expect(inline("[x](javascript:alert)")).toEqual([{ type: "text", text: "[x](javascript:alert)" }]);
});
