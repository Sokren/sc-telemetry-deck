// SPDX-License-Identifier: MPL-2.0
import { describe, expect, test } from "vitest";
import { I18N } from "../../src/web/static/i18n.js";
// @ts-expect-error page JS module, no types
import { SCHEMA_KEYS, buildText, folderText, readOnlyRows, usedText } from "../../src/web/static/schema-scan.js";

const t = (k: string) => I18N.fr[k];
const meta = { channel: "PTU", changelist: 13359551, version: "5.0.203.55743", scannedAt: "2026-12-07T20:14:00.000Z", added: [] };

describe("Options: game schema section", () => {
	test.each(["fr", "en"] as const)("every text exists (%s)", (lang) => {
		for (const k of SCHEMA_KEYS) expect(I18N[lang][k], k).toBeTruthy();
	});

	test("build text", () => {
		expect(buildText({ channel: "PTU", changelist: 13273298, version: "5.0.202.35026" }, t)).toBe("PTU 5.0.202.35026 (build 13273298)");
		expect(buildText({ channel: "LIVE", changelist: 13220821, version: "4.10.201.48085" }, t)).toBe("LIVE 4.10.201.48085 (build 13220821)");
		expect(buildText({ channel: "PTU", changelist: 13273298 }, t)).toBe("PTU (build 13273298)");
		expect(buildText({ channel: "?", changelist: 0 }, t)).toBe("?");
	});

	test("schema in use: built-in, scanned or the file next to the exe", () => {
		expect(usedText({ source: "builtin", builtin: { channel: "PTU", changelist: 13273298, version: "5.0.202.35026" } }, t)).toBe("Intégré · PTU 5.0.202.35026 (build 13273298)");
		expect(usedText({ source: "scanned", active: meta, builtin: { channel: "PTU", changelist: 13273298 } }, t)).toBe("Scanné · PTU 5.0.203.55743 (build 13359551)");
		expect(usedText({ source: "override", builtin: { channel: "PTU", changelist: 13273298 } }, t)).toBe(I18N.fr.schemaOverride);
	});

	test("folder line: found with size and date, or not found", () => {
		expect(folderText({ path: "X", found: false }, t, "fr")).toEqual({ cls: "bad", text: I18N.fr.schemaFolderMissing });
		const found = folderText({ path: "X", found: true, size: 190_840_832, modified: "2026-12-04T21:06:00.000Z" }, t, "fr");
		expect(found.cls).toBe("ok");
		expect(found.text).toMatch(/^StarCitizen\.exe trouvé · 182 Mo · modifié le \d\d\/12\/2026$/);
	});

	test("read-only rows away from the PC: in use, scanned on, built-in", () => {
		const builtin = { channel: "PTU", changelist: 13273298, version: "5.0.202.35026" };
		expect(readOnlyRows({ source: "builtin", builtin }, t, "fr")).toEqual([["Utilisé", "Intégré · PTU 5.0.202.35026 (build 13273298)"]]);
		const rows = readOnlyRows({ source: "scanned", builtin, active: { channel: "PTU", changelist: 13359551, version: "5.0.203.55743", scannedAt: "2026-12-07T20:14:00.000Z" } }, t, "fr");
		expect(rows.map((r: string[]) => r[0])).toEqual(["Utilisé", "Scanné le", "Intégré"]);
		expect(rows[0][1]).toBe("Scanné · PTU 5.0.203.55743 (build 13359551)");
	});
});
