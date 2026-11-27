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

	test("la page choisit le texte selon l'appareil, remplace {origin} et garde les retours à la ligne", () => {
		expect(app).toMatch(/ON_PC \? "needToken" : "needTokenMobile"/);
		expect(app).toContain('replaceAll("{origin}", location.origin)');
		expect(css).toMatch(/#message \{[^}]*white-space: pre-line/);
	});
});
