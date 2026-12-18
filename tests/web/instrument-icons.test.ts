// SPDX-License-Identifier: MPL-2.0
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { BASE_ICONS } from "../../src/ship/icons.js";

const css = readFileSync(new URL("../../src/web/static/style.css", import.meta.url), "utf8");

describe("Instrument panel icons", () => {
	test("the landing gear tile uses the Stream Deck key's glyph", () => {
		const rule = /\.vitem\[data-ref="gear"\] \{[^}]*--ico: url\("([^"]+)"\)/.exec(css);
		expect(rule).not.toBeNull();
		expect(decodeURIComponent(rule![1])).toContain(`d='${BASE_ICONS.gear}'`);
	});
});
