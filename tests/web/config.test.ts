import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { loadSettings, saveSettings } from "../../src/web/config.js";

const dirs: string[] = [];
const tmp = () => {
	const d = fs.mkdtempSync(path.join(os.tmpdir(), "sc-cfg-"));
	dirs.push(d);
	return d;
};
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

describe("réglages de l'appli web", () => {
	test("premier lancement : port 8743, réseau local coupé, jeton long, fichier créé", () => {
		const dir = path.join(tmp(), "SC Telemetry Deck");
		const s = loadSettings(dir);
		expect(s.port).toBe(8743);
		expect(s.lan).toBe(false);
		expect(s.token.length).toBeGreaterThanOrEqual(32);
		expect(JSON.parse(fs.readFileSync(path.join(dir, "settings.json"), "utf-8"))).toEqual(s);
	});

	test("relecture → même jeton ; deux installations → jetons différents", () => {
		const dir = tmp();
		expect(loadSettings(dir).token).toBe(loadSettings(dir).token);
		expect(loadSettings(tmp()).token).not.toBe(loadSettings(dir).token);
	});

	test("champ manquant complété, champs présents gardés", () => {
		const dir = tmp();
		fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ port: 9000, token: "x".repeat(40) }));
		expect(loadSettings(dir)).toMatchObject({ port: 9000, lan: false, token: "x".repeat(40) });
	});

	test("old shared mobile link, network access on: kept once as one device (« old link »), never saved in clear", () => {
		const dir = tmp();
		const old = "m".repeat(40);
		fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ token: "a".repeat(40), lan: true, mobileToken: old }));
		const s = loadSettings(dir);
		expect(s.devices).toHaveLength(1);
		expect(s.devices?.[0]).toMatchObject({ name: "", legacy: true });
		const saved = fs.readFileSync(path.join(dir, "settings.json"), "utf-8");
		expect(saved).not.toContain(old);
		expect(saved).not.toContain("mobileToken");
		// Read again: still one device, not a second copy.
		expect(loadSettings(dir).devices).toHaveLength(1);
	});

	test("old shared mobile link, network access off (or invalid link): it simply ends", () => {
		const dir = tmp();
		fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ token: "a".repeat(40), lan: false, mobileToken: "m".repeat(40) }));
		expect(loadSettings(dir).devices).toBeUndefined();
		fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ token: "a".repeat(40), lan: true, mobileToken: "a".repeat(40) }));
		expect(loadSettings(dir).devices).toBeUndefined();
	});

	test("dangerous actions from a device: « press » or « never » kept, anything else = confirmation (absent)", () => {
		const dir = tmp();
		for (const [v, want] of [["press", "press"], ["never", "never"], ["confirm", undefined], [3, undefined]] as const) {
			fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ token: "a".repeat(40), lanDangerous: v }));
			expect(loadSettings(dir).lanDangerous).toBe(want);
		}
	});

	test("valeurs invalides remplacées (port hors limites, jeton trop court)", () => {
		const dir = tmp();
		fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ port: 70000, lan: "oui", token: "court" }));
		const s = loadSettings(dir);
		expect(s.port).toBe(8743);
		expect(s.lan).toBe(false);
		expect(s.token.length).toBeGreaterThanOrEqual(32);
	});

	test("accès réseau : toutes les interfaces et carte choisie gardées ; saveSettings réécrit", () => {
		const dir = tmp();
		fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ port: 9000, lan: true, lanAll: true, lanNetwork: "Wi-Fi", token: "x".repeat(40) }));
		const s = loadSettings(dir);
		expect(s).toMatchObject({ port: 9000, lan: true, lanAll: true, lanNetwork: "Wi-Fi", token: "x".repeat(40) });
		s.lanAll = false;
		saveSettings(dir, s);
		expect(loadSettings(dir).lanAll).toBe(false);
		fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ lanAll: "oui", lanNetwork: 3 }));
		const bad = loadSettings(dir);
		expect(bad.lanAll).toBeUndefined();
		expect(bad.lanNetwork).toBeUndefined();
	});

	test("fichier corrompu → réglages neufs, ancien conservé en .bak", () => {
		const dir = tmp();
		fs.writeFileSync(path.join(dir, "settings.json"), "{pas du json");
		const s = loadSettings(dir);
		expect(s.port).toBe(8743);
		expect(fs.readFileSync(path.join(dir, "settings.json.bak"), "utf-8")).toBe("{pas du json");
	});
});

describe("réglages : jetons externes", () => {
	test("entrées invalides ignorées, valides gardées ; absent → pas de clé", () => {
		const dir = tmp();
		const ok = { id: "abc", name: "VA", level: "read", lan: false, hash: "b".repeat(64), last4: "wxyz", created: "2026-11-24T10:00:00.000Z" };
		fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ port: 8743, lan: false, token: "t".repeat(32), access: [ok, { id: "x", level: "god" }, 3] }));
		expect(loadSettings(dir).access).toEqual([ok]);
		const dir2 = tmp();
		fs.writeFileSync(path.join(dir2, "settings.json"), JSON.stringify({ port: 8743, lan: false, token: "t".repeat(32), access: "zzz" }));
		expect(loadSettings(dir2)).not.toHaveProperty("access");
	});

	test("game passphrase: kept when valid, dropped when invalid or empty", () => {
		const dir = tmp();
		fs.writeFileSync(
			path.join(dir, "settings.json"),
			JSON.stringify({ port: 8743, lan: false, token: "t".repeat(32), gamePassphrase: { live: "-bad", ptu: "P1", mode: "ptu", lastChannel: "ptu", otherOn: true } }),
		);
		expect(loadSettings(dir).gamePassphrase).toEqual({ ptu: "P1", otherOn: true, mode: "ptu", lastChannel: "ptu" });
		const dir2 = tmp();
		fs.writeFileSync(path.join(dir2, "settings.json"), JSON.stringify({ port: 8743, lan: false, token: "t".repeat(32), gamePassphrase: { mode: "auto" } }));
		expect(loadSettings(dir2)).not.toHaveProperty("gamePassphrase");
	});

	test("schema scan folders: kept when strings, dropped otherwise", () => {
		const dir = tmp();
		fs.writeFileSync(
			path.join(dir, "settings.json"),
			JSON.stringify({ port: 8743, lan: false, token: "t".repeat(32), schemaFolders: { live: "D:\SC\LIVE", ptu: 3, eptu: "x" } }),
		);
		expect(loadSettings(dir).schemaFolders).toEqual({ live: "D:\SC\LIVE" });
		const dir2 = tmp();
		fs.writeFileSync(path.join(dir2, "settings.json"), JSON.stringify({ port: 8743, lan: false, token: "t".repeat(32), schemaFolders: { ptu: "" } }));
		expect(loadSettings(dir2)).not.toHaveProperty("schemaFolders");
	});
});
