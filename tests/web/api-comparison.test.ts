// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
import { describe, expect, test } from "vitest";
import { SHIP_FUNCTIONS } from "../../src/ship/functions.js";
// @ts-expect-error build script, no types
import { pageFile, pageSource, sourceFile } from "../../scripts/api-comparison.mjs";

const read = (file: string) => fs.readFileSync(new URL(`../../${file}`, import.meta.url), "utf-8").replaceAll("\r\n", "\n");
const source = { fr: read(sourceFile("fr")), en: read(sourceFile("en")) };
const page = { fr: pageSource("fr") as string, en: pageSource("en") as string };
const LANGS = ["fr", "en"] as const;

describe("our API next to CIG's", () => {
	test.each(LANGS)("the page is up to date with docs/api (else: npm run api-comparison:build) (%s)", (lang) => {
		expect(fs.readFileSync(pageFile(lang), "utf-8").replaceAll("\r\n", "\n")).toBe(page[lang]);
	});

	test("same tables, same code names in both languages", () => {
		const shape = (text: string) => text.split("\n").filter((l) => l.startsWith("|")).map((l) => [l.split(/(?<!\\)\|/).length, ...(l.match(/`[^`]+`/g) ?? []).sort()]);
		expect(shape(source.en)).toEqual(shape(source.fr));
		const ids = (html: string) => [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
		expect(ids(page.en)).toEqual(ids(page.fr));
	});

	test.each(LANGS)("every link inside the page has its target, once (%s)", (lang) => {
		const ids = [...page[lang].matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
		expect(new Set(ids).size).toBe(ids.length);
		for (const [, target] of page[lang].matchAll(/href="#([^"]+)"/g)) expect(ids, target).toContain(target);
	});

	test.each(LANGS)("nothing is loaded from the Internet (%s)", (lang) => {
		for (const [, url] of page[lang].matchAll(/<(?:link|script|img)[^>]*(?:href|src)="([^"]+)"/g)) expect(url).not.toMatch(/^(https?:)?\/\//);
		expect(read("src/web/static/api-comparison.css")).not.toMatch(/https?:|@import/);
	});

	test("names the contract of the app, and every ship function", () => {
		const { version } = JSON.parse(read("src/web/openapi.json")).info;
		for (const lang of LANGS) {
			expect(source[lang]).toContain(`${lang === "fr" ? "Contrat" : "Contract"} ${version}`);
			for (const f of SHIP_FUNCTIONS) expect(source[lang], f.id).toContain(`\`${f.id}\``);
		}
	});
});
