import { describe, expect, test } from "vitest";
import { AUDIT_EVENTS } from "../../src/web/journal.js";
import { I18N } from "../../src/web/static/i18n.js";
// @ts-expect-error module JS de la page, sans types
import { sentenceOf, tagOf } from "../../src/web/static/logs.js";

const names = { tokens: { tk_1: "VoiceAttack" }, plugins: { overlay: "Overlay" } };
const DATA: Record<string, Record<string, unknown>> = {
	app_start: { version: "0.4.0" },
	token_created: { token: "tk_1", level: "pilot", lan: false },
	token_renewed: { token: "tk_1" },
	token_revoked: { token: "tk_1" },
	token_level_changed: { token: "tk_1", from: "read", to: "pilot" },
	token_paused: { token: "tk_1" },
	plugin_enabled: { level: "read" },
	plugin_rights_changed: { level: "pilot" },
	plugin_rights_requested: { rights: "actions.spaceship_power" },
	plugin_rights_refused: { rights: "actions.spaceship_power", never: false },
	plugin_crashed: { code: 3 },
	dangerous_action: { action: "v_eject", status: 200 },
	access_denied: { route: "/api/v1/status" },
	logs_exported: { files: 3 },
};
const sourceFor = (event: string) => (event.startsWith("plugin_") ? "plugin:overlay" : event === "dangerous_action" || event === "access_denied" ? "api:ext:tk_1" : "api:admin");

describe("fenêtre Journaux : phrases de l'aperçu", () => {
	test.each(["fr", "en"] as const)("une phrase complète pour chaque événement de l'historique (%s)", (lang) => {
		const t = (k: string) => I18N[lang][k];
		for (const event of AUDIT_EVENTS) {
			const line = { ts: "2026-11-27T21:42:00.000Z", source: sourceFor(event), event, reason: event === "access_denied" ? "level" : undefined, data: DATA[event] };
			const text: string = sentenceOf(line, t, names);
			expect(text, event).toBeTruthy();
			expect(text, event).not.toMatch(/\{[a-z]+\}|undefined/);
		}
	});

	test("noms lisibles au lieu des identifiants ; répétitions ; raison traduite", () => {
		const t = (k: string) => I18N.fr[k];
		expect(sentenceOf({ ts: "", source: "api:admin", event: "token_created", data: { token: "tk_1", level: "pilot" } }, t, names)).toBe("Jeton « VoiceAttack » créé, niveau Pilotage");
		expect(sentenceOf({ ts: "", source: "plugin:overlay", event: "plugin_crashed", data: { code: 3 } }, t, names)).toBe("Plugin « Overlay » arrêté en erreur (code 3)");
		expect(sentenceOf({ ts: "", source: "api:ext:tk_1", event: "access_denied", reason: "lan", data: { route: "/api/v1/status", repeat: 411 } }, t, names)).toBe(
			"« VoiceAttack » refusé : réseau local non autorisé (/api/v1/status) — répété 411 fois",
		);
		expect(sentenceOf({ ts: "", source: "api:ext:tk_gone", event: "token_revoked", data: { token: "tk_gone" } }, t, names)).toBe("Jeton tk_gone révoqué");
	});

	test("diagnostic: an older \"FR / EN\" line still shows the half in the page language", () => {
		const line = { ts: "", level: "warn", source: "game", event: "old_event", msg: "Plus de données du jeu / No more game data" };
		expect(sentenceOf(line, (k: string) => I18N.fr[k], names)).toBe("Plus de données du jeu");
		expect(sentenceOf(line, (k: string) => I18N.en[k], names)).toBe("No more game data");
	});

	test("étiquettes : sensible, refus, erreur, jeu, plugin, admin", () => {
		expect(tagOf({ source: "api:admin", event: "dangerous_action" })).toBe("sensitive");
		expect(tagOf({ source: "app", event: "access_denied" })).toBe("denied");
		expect(tagOf({ source: "app", event: "internal", level: "error" })).toBe("error");
		expect(tagOf({ source: "game", event: "game_data", level: "info" })).toBe("game");
		expect(tagOf({ source: "plugin:x", event: "plugin_started" })).toBe("plugin");
		expect(tagOf({ source: "api:admin", event: "token_created" })).toBe("admin");
	});
});

describe("logs: custom token (review)", () => {
	test("\"custom\" in a level change line: readable sentence, no error", () => {
		const t = (k: string) => (I18N.fr as Record<string, string>)[k];
		const s = sentenceOf({ ts: "2026-11-28T10:00:00.000Z", source: "api:admin", event: "token_level_changed", data: { token: "tk_1", from: "pilot", to: "custom" } }, t, { tokens: {}, plugins: {} });
		expect(s).toContain("Pilotage");
		expect(s).toContain("Personnalisé");
	});
});

describe("logs: diagnostic lines written in English, shown in the page language", () => {
	const DIAG: [string, Record<string, unknown>][] = [
		["game_data", {}],
		["game_data_lost", {}],
		["internal", { method: "GET", route: "/api/v1/status" }],
		["journal_bad_line", {}],
		["journal_overflow", { dropped: 42 }],
		["port_in_use", { port: 8765, code: "EADDRINUSE" }],
		["listen_failed", { port: 8765 }],
	];
	test.each(["fr", "en"] as const)("every diagnostic event has its own sentence (%s)", (lang) => {
		const t = (k: string) => (I18N[lang] as Record<string, string>)[k];
		for (const [event, data] of DIAG) {
			const text: string = sentenceOf({ ts: "", level: "warn", source: "app", event, msg: "English only", data }, t, names);
			expect(text, event).not.toBe("English only");
			expect(text, event).not.toMatch(/\{[a-z]+\}|undefined/);
		}
	});

	test("French page: French sentence even though the file is in English", () => {
		const fr = (k: string) => (I18N.fr as Record<string, string>)[k];
		expect(sentenceOf({ ts: "", level: "warn", source: "game", event: "game_data_lost", msg: "No more game data" }, fr, names)).toBe("Plus de données du jeu");
		expect(sentenceOf({ ts: "", level: "warn", source: "app", event: "journal_overflow", msg: "Log saturated: lines lost", data: { dropped: 42 } }, fr, names)).toContain("42");
	});

	test("unknown diagnostic event: its English message as is", () => {
		const fr = (k: string) => (I18N.fr as Record<string, string>)[k];
		expect(sentenceOf({ ts: "", level: "info", source: "app", event: "something_new", msg: "Something new happened" }, fr, names)).toBe("Something new happened");
	});
});
