import fs from "node:fs";
import { describe, expect, test } from "vitest";
import { I18N } from "../../src/web/static/i18n.js";

const app = fs.readFileSync(new URL("../../src/web/static/app.js", import.meta.url), "utf-8");
const css = fs.readFileSync(new URL("../../src/web/static/style.css", import.meta.url), "utf-8");

describe("message jeton manquant / refusé", () => {
	test.each(["fr", "en"] as const)("PC (%s) : Entrée d'abord, puis le fichier, l'adresse réelle et l'avertissement", (lang) => {
		for (const key of ["needToken", "badToken"]) {
			const text: string = I18N[lang][key];
			const lines = text.split("\n");
			expect(lines, key).toHaveLength(3);
			expect(text, key).toContain("%APPDATA%\\SC Telemetry Deck\\settings.json");
			expect(text, key).toContain('"token"');
			expect(text, key).toContain("{origin}/?t=");
			expect(text, key).toContain("Win+R");
			expect(lines[2], key).toMatch(lang === "fr" ? /Ne la montre pas \(stream, capture\)/ : /Don't show it \(stream, screenshot\)/);
		}
		expect(I18N[lang].needToken).toMatch(lang === "fr" ? /^Appuie sur Entrée/ : /^Press Enter/);
	});

	test.each(["fr", "en"] as const)("tablette / téléphone (%s) : seulement le QR code", (lang) => {
		const text: string = I18N[lang].needTokenMobile;
		expect(text).toMatch(/QR/);
		expect(text).not.toMatch(/settings\.json|Entrée|Enter|token|jeton/);
	});

	test.each(["fr", "en"] as const)("tablette / téléphone (%s) : QR code ou lien copié, dans les deux messages", (lang) => {
		const copy = I18N[lang].lanCopy;
		expect(I18N[lang].needTokenMobile).toContain(lang === "fr" ? `« ${copy} »` : `"${copy}"`);
		expect(I18N[lang].mobileLinkInvalid).toMatch(/QR/);
		expect(I18N[lang].mobileLinkInvalid).toMatch(lang === "fr" ? /recopie le lien/ : /copy the link again/);
	});

	test("hors du PC, chaque message de jeton est remplacé par sa version tablette, partout dans la page", () => {
		expect(app).toMatch(/badToken: "mobileLinkInvalid"/);
		expect(app).toMatch(/needToken: "needTokenMobile"/);
		expect(app).not.toMatch(/ON_PC \? "(badToken|needToken)"/);
		// ON_PC doit exister avant la première traduction.
		expect(app.indexOf("const ON_PC")).toBeLessThan(app.indexOf("const t = "));
	});

	test("la page remplace {origin} et garde les retours à la ligne", () => {
		expect(app).toContain('replaceAll("{origin}", location.origin)');
		expect(css).toMatch(/#message \{[^}]*white-space: pre-line/);
	});
});
