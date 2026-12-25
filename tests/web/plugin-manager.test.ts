import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { AccessStore, type PluginGrant } from "../../src/web/access.js";
import type { WebSettings } from "../../src/web/config.js";
import { killTree, parseSavedPlugins, pickPagePort, PluginManager } from "../../src/web/plugins/manager.js";

let root: string;
let settings: WebSettings;
let access: AccessStore;
let mgr: PluginManager;
let saves = 0;
const closed: string[] = [];

const grant = (over: Partial<PluginGrant> = {}): PluginGrant => ({ level: "read", views: { read: false, edit: false, create: false }, ...over });

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "sc-mgr-"));
	settings = { port: 8743, lan: false, token: "PRINCIPAL-".padEnd(40, "x") };
	access = new AccessStore(settings, () => {});
	saves = 0;
	closed.length = 0;
	mgr = new PluginManager({
		dir: root,
		settings,
		save: () => saves++,
		access,
		apiUrl: () => "http://127.0.0.1:8743",
		contract: "1.12.0",
		finder: { node: () => process.execPath, python: () => undefined },
		closeStreams: (id) => closed.push(id),
		restartDelayMs: 20,
	});
});
afterEach(async () => {
	await mgr.close();
	fs.rmSync(root, { recursive: true, force: true });
});

/** Plugin Node écrit dans le dossier de test. */
function write(id: string, script: string, manifest: Record<string, unknown> = {}): void {
	const dir = path.join(root, id);
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify({ name: id, version: "1.0.0", run: { exec: "node", args: ["main.mjs"] }, access: "pilot", ...manifest }));
	fs.writeFileSync(path.join(dir, "main.mjs"), script);
}
const waitFor = async (cond: () => boolean, ms = 8000) => {
	const end = Date.now() + ms;
	while (!cond()) {
		if (Date.now() > end) throw new Error("délai dépassé");
		await new Promise((r) => setTimeout(r, 20));
	}
};
const info = (id: string) => mgr.list().find((p) => p.id === id)!;
const enable = (id: string, g: PluginGrant = grant()) => {
	const r = mgr.enable(id, { hash: info(id).hash!, grant: g });
	if (typeof r === "string") throw new Error(r);
	return r;
};
const KEEP_ALIVE = "setInterval(() => {}, 1000);";

describe("lanceur de plugins", () => {
	test("trouvé mais jamais lancé seul ; invalide avec sa raison", async () => {
		write("a", KEEP_ALIVE);
		write("b", KEEP_ALIVE, { run: { exec: "..\\x.exe" } });
		await mgr.startEnabled();
		expect(info("a")).toMatchObject({ state: "new", manifest: { name: "a" }, protection: "node" });
		expect(info("b")).toMatchObject({ state: "invalid", reason: "exec_outside" });
		expect(mgr.list().every((p) => p.pid === undefined)).toBe(true);
	});

	test("activer : lancé, jeton de plugin au niveau accordé, environnement minimal sans jeton principal", async () => {
		process.env.SCTD_TEST_SECRET = "ne-doit-pas-passer";
		write("env", `for (const [k, v] of Object.entries(process.env)) console.log("ENV " + k + "=" + v); console.log("END"); ${KEEP_ALIVE}`);
		mgr.scan();
		enable("env", grant({ level: "read" }));
		await waitFor(() => mgr.output("env").some((l) => l.text === "END"));
		delete process.env.SCTD_TEST_SECRET;
		const env = Object.fromEntries(
			mgr
				.output("env")
				.filter((l) => l.text.startsWith("ENV "))
				.map((l) => [l.text.slice(4, l.text.indexOf("=")), l.text.slice(l.text.indexOf("=") + 1)]),
		) as Record<string, string>;
		expect(env.SC_TELEMETRY_URL).toBe("http://127.0.0.1:8743");
		expect(env.SC_TELEMETRY_TOKEN).toMatch(/^sct_plg_/);
		expect(access.find(env.SC_TELEMETRY_TOKEN)).toMatchObject({ level: "read", plugin: { id: "env" } });
		expect(JSON.stringify(env)).not.toContain(settings.token);
		expect(env.SCTD_TEST_SECRET).toBeUndefined();
		const allowed = new Set(["SC_TELEMETRY_URL", "SC_TELEMETRY_TOKEN", "SC_TELEMETRY_PLUGIN_DIR", "SC_TELEMETRY_DATA_DIR", "SC_TELEMETRY_LANG", "PATH", "SYSTEMROOT", "TEMP", "TMP", "PATHEXT", "COMSPEC", "WINDIR",
			// Ajoutées d'office par libuv sous Windows à tout processus lancé (pas des secrets).
			"HOMEDRIVE", "HOMEPATH", "LOGONSERVER", "SYSTEMDRIVE", "USERDOMAIN", "USERNAME", "USERPROFILE"]);
		expect(Object.keys(env).filter((k) => !allowed.has(k.toUpperCase()))).toEqual([]);
		expect(info("env")).toMatchObject({ state: "running", grant: { level: "read" } });
		expect(settings.plugins?.env).toMatchObject({ enabled: true, hash: info("env").hash });
		expect(saves).toBeGreaterThan(0);
	});

	test("Node protégé : lit son dossier, écrit dans data, ne lit pas settings.json", async () => {
		const secretFile = path.join(root, "settings.json");
		fs.writeFileSync(secretFile, "{}");
		write(
			"perm",
			`import fs from "node:fs";
const tryIt = (f) => { try { f(); return "ok"; } catch (e) { return e.code ?? "err"; } };
console.log("OWN " + tryIt(() => fs.readFileSync(new URL("./plugin.json", import.meta.url))));
console.log("DATA " + tryIt(() => fs.writeFileSync(process.env.SC_TELEMETRY_DATA_DIR + "/x.txt", "1")));
console.log("SETTINGS " + tryIt(() => fs.readFileSync(${JSON.stringify(secretFile)})));
${KEEP_ALIVE}`,
		);
		mgr.scan();
		enable("perm");
		await waitFor(() => mgr.output("perm").some((l) => l.text.startsWith("SETTINGS")));
		const out = mgr.output("perm").map((l) => l.text);
		expect(out).toContain("OWN ok");
		expect(out).toContain("DATA ok");
		expect(out).toContain("SETTINGS ERR_ACCESS_DENIED");
	});

	test("arrêter : processus tué, jeton révoqué, flux fermés ; relancer ; désactiver", async () => {
		write("s", `console.log("TOKEN " + process.env.SC_TELEMETRY_TOKEN); ${KEEP_ALIVE}`);
		mgr.scan();
		enable("s");
		await waitFor(() => mgr.output("s").some((l) => l.text.startsWith("TOKEN ")));
		const token = mgr.output("s").find((l) => l.text.startsWith("TOKEN "))!.text.slice(6);
		const pid = info("s").pid!;
		await mgr.stop("s");
		expect(info("s").state).toBe("stopped");
		expect(access.find(token)).toBeUndefined();
		expect(closed).toContain("plugin:s");
		expect(() => process.kill(pid, 0)).toThrow();
		await mgr.start("s");
		await waitFor(() => info("s").state === "running");
		await mgr.disable("s");
		expect(info("s").state).toBe("disabled");
		expect(settings.plugins?.s?.enabled).toBe(false);
	});

	test("3 plantages en une minute → en échec, plus relancé", async () => {
		write("crash", `console.error("boum"); process.exit(1);`);
		mgr.scan();
		enable("crash");
		await waitFor(() => info("crash").state === "failed");
		expect(info("crash").crashes).toBe(3);
		expect(mgr.output("crash").filter((l) => l.stream === "err" && l.text === "boum")).toHaveLength(3);
		expect(info("crash").pid).toBeUndefined();
	});

	test("fichier modifié après activation → « modifié », pas lancé ; réactivé avec la nouvelle empreinte", async () => {
		write("m", KEEP_ALIVE);
		mgr.scan();
		enable("m");
		await mgr.close();
		fs.writeFileSync(path.join(root, "m", "main.mjs"), `${KEEP_ALIVE} // changé`);
		await mgr.startEnabled();
		expect(info("m")).toMatchObject({ state: "changed" });
		expect(info("m").pid).toBeUndefined();
		expect(mgr.enable("m", { hash: "0".repeat(64), grant: grant() })).toBe("hash_mismatch");
		enable("m");
		await waitFor(() => info("m").state === "running");
	});

	test("au démarrage : plugins activés relancés ; fermeture : tout s'arrête", async () => {
		write("x", KEEP_ALIVE);
		mgr.scan();
		enable("x");
		await mgr.close();
		expect(info("x").state).toBe("stopped");
		await mgr.startEnabled();
		await waitFor(() => info("x").state === "running");
		const pid = info("x").pid!;
		await mgr.close();
		expect(() => process.kill(pid, 0)).toThrow();
	});

	test("niveau accordé jamais au-dessus du niveau demandé ; droits de vues limités à ceux demandés", () => {
		write("lvl", KEEP_ALIVE, { access: "read", views: ["read"] });
		mgr.scan();
		const h = info("lvl").hash!;
		expect(mgr.enable("lvl", { hash: h, grant: grant({ level: "pilot" }) })).toBe("invalid");
		expect(mgr.enable("lvl", { hash: h, grant: grant({ views: { read: true, edit: "all", create: false } }) })).toBe("invalid");
	});

	test("réglages : entrées invalides ignorées", () => {
		const ok = { enabled: true, hash: "a".repeat(64), grant: { level: "pilot", views: { read: true, edit: ["main"], create: false } } };
		expect(parseSavedPlugins({ ok, "bad id": ok, x: { ...ok, hash: "z" }, y: { ...ok, grant: { level: "god", views: ok.grant.views } } })).toEqual({ ok });
		expect(parseSavedPlugins(undefined)).toEqual({});
	});

	test("réglages : __proto__ et noms réservés ignorés, sans changer l'objet lu", () => {
		const ok = { enabled: true, hash: "a".repeat(64), grant: { level: "pilot", views: { read: true, edit: false, create: false } } };
		const raw = JSON.parse(`{"__proto__": ${JSON.stringify(ok)}, "constructor": ${JSON.stringify(ok)}, "ok": ${JSON.stringify(ok)}}`);
		const out = parseSavedPlugins(raw);
		expect(Object.keys(out)).toEqual(["ok"]);
		expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
		expect((out as Record<string, unknown>).hash).toBeUndefined();
	});

	test("dossiers constructor et hash jamais activés : refusé / nouveau, pas « modifié »", () => {
		write("ok", KEEP_ALIVE);
		write("constructor", KEEP_ALIVE);
		write("hash", KEEP_ALIVE);
		mgr.scan();
		settings.plugins = Object.assign(Object.create({ hash: { enabled: true, hash: "b".repeat(64), grant: grant() } }), {
			ok: { enabled: false, hash: info("ok").hash!, grant: grant() },
		});
		mgr.scan();
		expect(info("constructor")).toMatchObject({ state: "invalid", reason: "folder_name" });
		expect(info("hash")).toMatchObject({ state: "new" });
	});
});

describe("arrêt de l'arbre de processus", () => {
	test("le petit-enfant meurt aussi", async () => {
		const pidFile = path.join(root, "pid.txt");
		const code = `const c = require("node:child_process").spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"], { stdio: "ignore" }); require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(c.pid)); setInterval(()=>{},1000);`;
		const parent = spawn(process.execPath, ["-e", code], { stdio: "ignore" });
		await waitFor(() => fs.existsSync(pidFile) && fs.readFileSync(pidFile, "utf-8").length > 0);
		const grandchild = Number(fs.readFileSync(pidFile, "utf-8"));
		await killTree(parent.pid!);
		await waitFor(() => {
			try {
				process.kill(grandchild, 0);
				return false;
			} catch {
				return true;
			}
		});
	});
});

describe("corrections de la relecture : lanceur", () => {
	test("relance après plantage : fichiers relus, plugin modifié pas relancé", async () => {
		const m2 = new PluginManager({ dir: root, settings, save: () => {}, access, apiUrl: () => "x", contract: "1.12.0", finder: { node: () => process.execPath, python: () => undefined }, restartDelayMs: 400 });
		write("r", `console.log("v1"); process.exit(1);`);
		m2.scan();
		const r = m2.enable("r", { hash: m2.list()[0].hash, grant: grant() });
		if (typeof r === "string") throw new Error(r);
		await waitFor(() => m2.output("r").some((l) => l.text.startsWith("Sorti en erreur")));
		fs.writeFileSync(path.join(root, "r", "main.mjs"), `console.log("v2"); setInterval(() => {}, 1000);`);
		await new Promise((res) => setTimeout(res, 800));
		expect(m2.output("r").some((l) => l.text === "v2")).toBe(false);
		expect(m2.get("r")?.state).toBe("changed");
		await m2.close();
	});

	test("plugin en marche devenu invalide → arrêté au rescan", async () => {
		write("inv", KEEP_ALIVE);
		mgr.scan();
		enable("inv");
		await waitFor(() => info("inv").state === "running");
		const pid = info("inv").pid!;
		fs.writeFileSync(path.join(root, "inv", "plugin.json"), "{cassé");
		mgr.scan();
		await waitFor(() => info("inv").pid === undefined);
		expect(info("inv").state).toBe("invalid");
		expect(() => process.kill(pid, 0)).toThrow();
	});

	test("droits baissés pendant qu'il tourne : appliqués tout de suite au jeton en cours", async () => {
		write("g", `console.log("TOKEN " + process.env.SC_TELEMETRY_TOKEN); ${KEEP_ALIVE}`, { access: "pilot_full" });
		mgr.scan();
		enable("g", grant({ level: "pilot_full" }));
		await waitFor(() => mgr.output("g").some((l) => l.text.startsWith("TOKEN ")));
		const token = mgr.output("g").find((l) => l.text.startsWith("TOKEN "))!.text.slice(6);
		enable("g", grant({ level: "read" }));
		expect(access.find(token)?.level).toBe("read");
	});

	test("fermeture brutale de l'appli : killAllSync tue les plugins", async () => {
		write("k", KEEP_ALIVE);
		mgr.scan();
		enable("k");
		await waitFor(() => info("k").state === "running");
		const pid = info("k").pid!;
		mgr.killAllSync();
		await waitFor(() => {
			try {
				process.kill(pid, 0);
				return false;
			} catch {
				return true;
			}
		});
	});
});

describe("lanceur de plugins : historique", () => {
	test("activé, droits changés, lancé, arrêté, sorti en erreur (code seulement), désactivé", async () => {
		const events: [string, string, Record<string, unknown> | undefined][] = [];
		await mgr.close();
		mgr = new PluginManager({
			dir: root,
			settings,
			save: () => saves++,
			access,
			apiUrl: () => "http://127.0.0.1:8743",
			contract: "1.12.0",
			finder: { node: () => process.execPath, python: () => undefined },
			restartDelayMs: 60_000,
			onEvent: (event, id, data) => events.push([event, id, data]),
		});
		write("p", KEEP_ALIVE);
		write("q", `console.error("texte secret de sortie"); process.exit(3);`);
		await mgr.startEnabled();
		enable("p");
		await waitFor(() => info("p").state === "running");
		enable("p", grant({ level: "pilot" }));
		await mgr.stop("p");
		await mgr.disable("p");
		enable("q");
		await waitFor(() => events.some(([e]) => e === "plugin_crashed"));
		expect(events).toEqual([
			["plugin_enabled", "p", { level: "read" }],
			["plugin_started", "p", undefined],
			["plugin_rights_changed", "p", { level: "pilot" }],
			["plugin_stopped", "p", undefined],
			["plugin_disabled", "p", undefined],
			["plugin_enabled", "q", { level: "read" }],
			["plugin_started", "q", undefined],
			["plugin_crashed", "q", { code: 3 }],
		]);
		expect(JSON.stringify(events)).not.toContain("secret");
	});
});

describe("lanceur de plugins : droits choisis un par un", () => {
	test("accord d'un sous-ensemble des droits demandés ; hors demande ou au-dessus du niveau refusé ; réaccord sans droits = inchangés", async () => {
		write("r", KEEP_ALIVE, { access: "pilot", rights: ["read.status", "actions.lights_controller", "actions.spaceship_power"] });
		await mgr.startEnabled();
		const hash = info("r").hash!;
		expect(mgr.enable("r", { hash, grant: { ...grant({ level: "pilot" }), rights: { "read.ship": true } } })).toBe("invalid");
		expect(mgr.enable("r", { hash, grant: { ...grant({ level: "read" }), rights: { "actions.lights_controller": true } } })).toBe("invalid");
		const ok = mgr.enable("r", { hash, grant: { ...grant({ level: "pilot" }), rights: { "read.status": true, "actions.lights_controller": true } } });
		expect(typeof ok).toBe("object");
		expect(settings.plugins!.r.grant.rights).toEqual({ "read.status": true, "actions.lights_controller": true });
		await waitFor(() => info("r").state === "running");
		// La fenêtre Plugins réaccorde sans connaître les droits : ils restent.
		mgr.enable("r", { hash, grant: grant({ level: "pilot" }) });
		expect(settings.plugins!.r.grant.rights).toEqual({ "read.status": true, "actions.lights_controller": true });
	});
});

describe("lanceur de plugins : relecture de l'étape 2", () => {
	test("droits changés pendant que le plugin tourne : ses flux d'événements sont fermés (ils se rouvrent avec les nouveaux droits)", async () => {
		write("s", KEEP_ALIVE);
		await mgr.startEnabled();
		enable("s");
		await waitFor(() => info("s").state === "running");
		closed.length = 0;
		enable("s", grant({ level: "read" }));
		expect(closed).toEqual(["plugin:s"]);
	});

	test("première activation d'un plugin qui demande des droits précis : seulement ceux-là (sous le niveau), pas tout le niveau", async () => {
		write("d", KEEP_ALIVE, { access: "pilot", rights: ["read.ship", "actions.lights_controller", "actions.protected"] });
		await mgr.startEnabled();
		enable("d", grant({ level: "pilot" }));
		expect(settings.plugins!.d.grant.rights).toEqual({ "read.ship": true, "actions.lights_controller": true });
	});
});

describe("lanceur de plugins : accord venu de la fenêtre Plugins", () => {
	test("l'accord produit par grantBody est accepté, plafond compris", async () => {
		// @ts-expect-error module JS de la page, sans types
		const { grantBody } = await import("../../src/web/static/plugins.js");
		const manifest = { access: "pilot", rights: ["read.status", "actions.lights_controller", "morse.send"] };
		write("g", KEEP_ALIVE, manifest);
		await mgr.startEnabled();
		const hash = info("g").hash!;
		for (const rights of [{ "read.status": true, "actions.lights_controller": true, "morse.send": true }, { "read.status": true }, {}]) {
			const body = grantBody(manifest, rights, "pilot");
			expect(typeof mgr.enable("g", { hash, grant: { ...grant({ level: body.level }), rights: body.rights } }), JSON.stringify(rights)).toBe("object");
			expect(settings.plugins!.g.grant.level).toBe(body.level);
		}
	});
});

describe("plugin page in an app tab: the player's consent", () => {
	test("off by default; on with page: true; kept when absent; off with page: false", async () => {
		write("p", KEEP_ALIVE, { page: { port: 8791 } });
		await mgr.startEnabled();
		enable("p");
		expect(info("p").pageShown).toBe(false);
		expect(mgr.pages()).toEqual([]);
		let r = mgr.enable("p", { hash: info("p").hash!, grant: grant(), page: true });
		expect(typeof r).not.toBe("string");
		expect(info("p").pageShown).toBe(true);
		expect(settings.plugins?.p.page).toBe(8791);
		expect(mgr.pages()).toEqual([]); // not announced by the plugin yet
		expect(mgr.announcePage("p", 8791)).toBe("ok");
		expect(mgr.pages()).toEqual([{ id: "p", name: "p", state: "running", port: 8791, relay: false, tab: "own" }]);
		r = mgr.enable("p", { hash: info("p").hash!, grant: grant() });
		expect(info("p").pageShown).toBe(true);
		mgr.enable("p", { hash: info("p").hash!, grant: grant(), page: false });
		expect(info("p").pageShown).toBe(false);
		expect(settings.plugins?.p.page).toBeUndefined();
	});

	test("page: true for a plugin without a page: invalid", async () => {
		write("q", KEEP_ALIVE);
		await mgr.startEnabled();
		expect(mgr.enable("q", { hash: info("q").hash!, grant: grant(), page: true })).toBe("invalid");
	});

	test("the plugin changes its port: consent no longer applies (and its files changed: to confirm again)", async () => {
		write("p", KEEP_ALIVE, { page: { port: 8791 } });
		await mgr.startEnabled();
		mgr.enable("p", { hash: info("p").hash!, grant: grant(), page: true });
		await mgr.stop("p");
		write("p", KEEP_ALIVE, { page: { port: 8795 } });
		mgr.scan();
		expect(info("p")).toMatchObject({ state: "changed", pageShown: false });
		expect(mgr.pages()).toEqual([]);
	});

	test("saved page port read back from settings.json; a bad one is dropped", () => {
		const saved = parseSavedPlugins({
			a: { enabled: true, hash: "a".repeat(64), grant: grant(), page: 8791 },
			b: { enabled: true, hash: "b".repeat(64), grant: grant(), page: "x" },
		});
		expect(saved.a.page).toBe(8791);
		expect(saved.b).toBeDefined();
		expect(saved.b.page).toBeUndefined();
	});
});

describe("plugin over the game: the player's consent (overlay)", () => {
	test("off by default; only for a plugin with an overlay; kept when absent; taken back", async () => {
		const overlay = { port: 8815, path: "/overlay.html", width: 320, height: 384 };
		write("p", KEEP_ALIVE, { overlay });
		write("q", KEEP_ALIVE);
		await mgr.startEnabled();
		const go = (id: string, extra: Record<string, unknown>) => mgr.enable(id, { hash: info(id).hash!, grant: grant(), ...extra });
		go("p", {});
		expect(info("p")).toMatchObject({ state: "running", overlayShown: false });
		expect(mgr.overlays()).toEqual([]);
		go("p", { overlay: true });
		expect(info("p").overlayShown).toBe(true);
		expect(mgr.overlays()).toMatchObject([{ id: "p", ...overlay }]);
		expect(parseSavedPlugins(settings.plugins).p.overlay).toBe(true);
		go("p", {});
		expect(info("p").overlayShown).toBe(true);
		go("p", { overlay: false });
		expect(mgr.overlays()).toEqual([]);
		expect(settings.plugins?.p.overlay).toBeUndefined();
		expect(go("p", { overlay: 1 })).toBe("invalid");
		expect(go("q", { overlay: true })).toBe("invalid");
	});
});

describe("plugin page relayed to tablets and phones: the player's consent (pageLan)", () => {
	test("off by default; only with the page consent; kept when absent; cleared with the page", async () => {
		write("p", KEEP_ALIVE, { page: { port: 8791 } });
		await mgr.startEnabled();
		const go = (extra: Record<string, unknown>) => mgr.enable("p", { hash: info("p").hash!, grant: grant(), ...extra });
		expect(go({ pageLan: true })).toBe("invalid"); // no page consent
		go({ page: true });
		mgr.announcePage("p", 8791);
		expect(info("p").pageRelay).toBe(false);
		expect(mgr.pages()[0].relay).toBe(false);
		go({ pageLan: true });
		expect(info("p").pageRelay).toBe(true);
		expect(mgr.pages()[0].relay).toBe(true);
		expect(settings.plugins?.p.pageLan).toBe(8791);
		go({});
		expect(info("p").pageRelay).toBe(true);
		go({ page: false });
		expect(info("p").pageRelay).toBe(false);
		expect(settings.plugins?.p.pageLan).toBeUndefined();
		expect(go({ pageLan: "yes" })).toBe("invalid");
	});

	test("where it shows: the manifest's place, or the player's, forgotten when it is the same or without the page", async () => {
		write("p", KEEP_ALIVE, { page: { port: 8791, tab: "settings" } });
		await mgr.startEnabled();
		const go = (extra: Record<string, unknown>) => mgr.enable("p", { hash: info("p").hash!, grant: grant(), ...extra });
		go({ page: true });
		mgr.announcePage("p", 8791);
		expect(info("p").pageTab).toBe("settings");
		expect(mgr.pages()[0].tab).toBe("settings");
		go({ pageTab: "own" });
		expect(mgr.pages()[0].tab).toBe("own");
		go({}); // absent: kept
		expect(settings.plugins?.p.pageTab).toBe("own");
		expect(parseSavedPlugins(JSON.parse(JSON.stringify(settings.plugins))).p.pageTab).toBe("own");
		go({ pageTab: "settings" });
		expect(settings.plugins?.p.pageTab).toBeUndefined();
		go({ pageTab: "own" });
		go({ page: false });
		expect(settings.plugins?.p.pageTab).toBeUndefined();
		expect(go({ pageTab: "left" })).toBe("invalid");
	});

	test("where it shows: refused for a plugin without a page", async () => {
		write("p", KEEP_ALIVE, {});
		await mgr.startEnabled();
		expect(mgr.enable("p", { hash: info("p").hash!, grant: grant(), pageTab: "settings" })).toBe("invalid");
	});

	test("relay port read back from settings.json; dropped without the page port", () => {
		const saved = parseSavedPlugins({
			a: { enabled: true, hash: "a".repeat(64), grant: grant(), page: 8791, pageLan: 8791 },
			b: { enabled: true, hash: "b".repeat(64), grant: grant(), pageLan: 8791 },
		});
		expect(saved.a.pageLan).toBe(8791);
		expect(saved.b.pageLan).toBeUndefined();
	});

	test("relayTarget: on this PC once the page is accepted and announced; from the network, the relay accepted too", async () => {
		const pc = { lan: false };
		const lan = { lan: true };
		write("p", KEEP_ALIVE, { page: { port: 8791 }, commands: { ping: {} } });
		await mgr.startEnabled();
		mgr.enable("p", { hash: info("p").hash!, grant: grant(), page: true });
		expect(mgr.relayTarget("p", pc)).toBeUndefined(); // not announced
		mgr.announcePage("p", 8791);
		expect(mgr.relayTarget("p", pc)).toBe(8791);
		expect(mgr.relayTarget("p", lan)).toBeUndefined();
		mgr.enable("p", { hash: info("p").hash!, grant: grant(), pageLan: true });
		expect(mgr.relayTarget("p", lan)).toBe(8791);
		expect(mgr.commandsOf("p")).toEqual({ ping: { args: {} } });
		await mgr.stop("p");
		expect(mgr.relayTarget("p", pc)).toBeUndefined();
		expect(mgr.relayTarget("nope", pc)).toBeUndefined();
		expect(mgr.commandsOf("nope")).toBeUndefined();
	});
});

describe("plugin page announced by the running process (self/page)", () => {
	test("only the port its manifest declares, only while running; cleared when the process exits", async () => {
		write("p", KEEP_ALIVE, { page: { port: 8791 } });
		write("q", KEEP_ALIVE);
		await mgr.startEnabled();
		expect(mgr.announcePage("p", 8791)).toBe("not_running");
		enable("p");
		enable("q");
		expect(mgr.announcePage("p", 8792)).toBe("wrong_port");
		expect(mgr.announcePage("q", 8791)).toBe("no_page");
		expect(mgr.announcePage("nope", 8791)).toBe("unknown");
		expect(mgr.announcePage("p", 8791)).toBe("ok");
		expect(info("p").pageAnnounced).toBe(true);
		await mgr.stop("p");
		expect(info("p").pageAnnounced).toBe(false);
		await mgr.start("p");
		await waitFor(() => info("p").state === "running");
		// A new process must announce again (a squatter on the port gets nothing).
		expect(info("p").pageAnnounced).toBe(false);
	});

	test("accepted plugin that never announced: no tab, no relay", async () => {
		write("p", KEEP_ALIVE, { page: { port: 8791 } });
		await mgr.startEnabled();
		mgr.enable("p", { hash: info("p").hash!, grant: grant(), page: true });
		mgr.enable("p", { hash: info("p").hash!, grant: grant(), pageLan: true });
		expect(mgr.pages()).toEqual([]);
		expect(mgr.relayTarget("p", { lan: false })).toBeUndefined();
	});
});

describe("plugin page port chosen by the app (page: {})", () => {
	const PRINT_PORT = `console.log("PORT " + process.env.SC_TELEMETRY_PAGE_PORT); ${KEEP_ALIVE}`;
	const portOf = (id: string) => Number(mgr.output(id).find((l) => l.text.startsWith("PORT "))?.text.slice(5));
	/** Manager whose port picker hands out 30001, 30002… and records the ports it must avoid. */
	const withPicker = () => {
		const busy: number[][] = [];
		let next = 30000;
		mgr = new PluginManager({
			dir: root,
			settings,
			save: () => saves++,
			access,
			apiUrl: () => "http://127.0.0.1:8743",
			contract: "1.16.0",
			finder: { node: () => process.execPath, python: () => undefined },
			restartDelayMs: 20,
			pickPagePort: (avoid) => {
				busy.push([...avoid].sort());
				return ++next;
			},
		});
		return busy;
	};

	test("a new port for each launch, given in SC_TELEMETRY_PAGE_PORT; only that one can be announced", async () => {
		withPicker();
		write("p", PRINT_PORT, { page: {} });
		await mgr.startEnabled();
		mgr.enable("p", { hash: info("p").hash!, grant: grant(), page: true });
		await waitFor(() => portOf("p") > 0);
		expect(portOf("p")).toBe(30001);
		expect(mgr.announcePage("p", 30002)).toBe("wrong_port");
		expect(mgr.announcePage("p", 30001)).toBe("ok");
		expect(mgr.pages()).toEqual([{ id: "p", name: "p", state: "running", port: 30001, relay: false, tab: "own" }]);
		expect(mgr.relayTarget("p", { lan: false })).toBe(30001);
		await mgr.restart("p");
		await waitFor(() => mgr.output("p").filter((l) => l.text.startsWith("PORT ")).length === 2);
		expect(mgr.output("p").filter((l) => l.text.startsWith("PORT ")).at(-1)?.text).toBe("PORT 30002");
		expect(mgr.announcePage("p", 30001)).toBe("wrong_port");
		expect(mgr.announcePage("p", 30002)).toBe("ok");
		expect(mgr.relayTarget("p", { lan: false })).toBe(30002);
	});

	test("the consent is for « its page », not a number: saved as auto, relay too", async () => {
		withPicker();
		write("p", KEEP_ALIVE, { page: {} });
		await mgr.startEnabled();
		mgr.enable("p", { hash: info("p").hash!, grant: grant(), page: true });
		mgr.enable("p", { hash: info("p").hash!, grant: grant(), pageLan: true });
		expect(settings.plugins?.p).toMatchObject({ page: "auto", pageLan: "auto" });
		expect(info("p")).toMatchObject({ pageShown: true, pageRelay: true });
		const saved = parseSavedPlugins({ a: { enabled: true, hash: "a".repeat(64), grant: grant(), page: "auto", pageLan: "auto" } });
		expect(saved.a).toMatchObject({ page: "auto", pageLan: "auto" });
	});

	test("a fixed port moving to page: {} needs the consent again", async () => {
		withPicker();
		write("p", KEEP_ALIVE, { page: { port: 8791 } });
		await mgr.startEnabled();
		mgr.enable("p", { hash: info("p").hash!, grant: grant(), page: true });
		write("p", KEEP_ALIVE, { page: {} });
		mgr.scan();
		mgr.enable("p", { hash: info("p").hash!, grant: grant() });
		expect(info("p").pageShown).toBe(false);
	});

	test("the picker avoids the app's port, fixed page ports and ports of running plugins", async () => {
		const busy = withPicker();
		write("a", KEEP_ALIVE, { page: {} });
		write("b", KEEP_ALIVE, { page: {} });
		write("f", KEEP_ALIVE, { page: { port: 8791 } });
		await mgr.startEnabled();
		enable("a");
		enable("b");
		expect(busy[0]).toEqual([8743, 8791]);
		expect(busy[1]).toEqual([30001, 8743, 8791]);
	});

	test("a fixed port is given in SC_TELEMETRY_PAGE_PORT too", async () => {
		withPicker();
		write("f", PRINT_PORT, { page: { port: 8791 } });
		await mgr.startEnabled();
		enable("f");
		await waitFor(() => portOf("f") > 0);
		expect(portOf("f")).toBe(8791);
	});

	test("default picker: a port in 20000-39999, never one to avoid", () => {
		const avoid = new Set(Array.from({ length: 19990 }, (_, i) => 20000 + i));
		for (let i = 0; i < 50; i++) {
			const p = pickPagePort(avoid);
			expect(p).toBeGreaterThanOrEqual(39990);
			expect(p).toBeLessThanOrEqual(39999);
		}
	});

	test("two plugins declaring the same fixed port: each one names the other", async () => {
		write("a", KEEP_ALIVE, { page: { port: 8791 } });
		write("b", KEEP_ALIVE, { page: { port: 8791 } });
		write("c", KEEP_ALIVE, { page: { port: 8792 } });
		await mgr.startEnabled();
		expect(info("a").pagePortTakenBy).toEqual(["b"]);
		expect(info("b").pagePortTakenBy).toEqual(["a"]);
		expect(info("c").pagePortTakenBy).toBeUndefined();
	});
});

describe("plugin unzipped with one extra folder level (plugins/MyPlugin-1.0.0/MyPlugin)", () => {
	const PRINT_DIR = `console.log("DIR " + process.env.SC_TELEMETRY_PLUGIN_DIR); ${KEEP_ALIVE}`;

	test("the only subfolder with a plugin.json is the plugin, named after that subfolder", async () => {
		write(path.join("MyPlugin-1.0.0", "MyPlugin"), PRINT_DIR);
		fs.writeFileSync(path.join(root, "MyPlugin-1.0.0", "README.txt"), "notes");
		await mgr.startEnabled();
		expect(mgr.list().map((p) => p.id)).toEqual(["MyPlugin"]);
		expect(info("MyPlugin")).toMatchObject({ state: "new", folder: path.join("MyPlugin-1.0.0", "MyPlugin") });
		enable("MyPlugin");
		await waitFor(() => mgr.output("MyPlugin").some((l) => l.text.startsWith("DIR ")));
		const dir = mgr.output("MyPlugin").find((l) => l.text.startsWith("DIR "))!.text.slice(4);
		expect(dir).toBe(fs.realpathSync(path.join(root, "MyPlugin-1.0.0", "MyPlugin")));
		expect(info("MyPlugin").state).toBe("running");
	});

	test("a plugin at the top level keeps its folder name and shows that folder", async () => {
		write("flat", KEEP_ALIVE);
		await mgr.startEnabled();
		expect(info("flat")).toMatchObject({ state: "new", folder: "flat" });
	});

	test("two copies of the same plugin: neither starts, both folders shown", async () => {
		write(path.join("MyPlugin-1.0.0", "MyPlugin"), KEEP_ALIVE);
		write("MyPlugin", KEEP_ALIVE);
		await mgr.startEnabled();
		expect(mgr.list().map((p) => p.id)).toEqual(["MyPlugin"]);
		expect(info("MyPlugin")).toMatchObject({ state: "invalid", reason: "duplicate" });
		expect(info("MyPlugin").folder).toBe(["MyPlugin", path.join("MyPlugin-1.0.0", "MyPlugin")].join(" · "));
		expect(mgr.enable("MyPlugin", { hash: "a".repeat(64), grant: grant() })).toBe("invalid");
	});

	test("a running plugin stops when a second copy appears", async () => {
		write("MyPlugin", KEEP_ALIVE);
		await mgr.startEnabled();
		enable("MyPlugin");
		await waitFor(() => info("MyPlugin").state === "running");
		write(path.join("MyPlugin-2.0.0", "MyPlugin"), KEEP_ALIVE);
		mgr.scan();
		await waitFor(() => info("MyPlugin").state === "invalid");
		expect(info("MyPlugin").reason).toBe("duplicate");
	});

	test("no single plugin inside (none, or two): not looked into further", async () => {
		fs.mkdirSync(path.join(root, "empty", "nothing"), { recursive: true });
		write(path.join("pack", "one"), KEEP_ALIVE);
		write(path.join("pack", "two"), KEEP_ALIVE);
		write(path.join("deep", "level1", "level2"), KEEP_ALIVE);
		await mgr.startEnabled();
		expect(info("empty")).toMatchObject({ state: "invalid", reason: "manifest_unreadable" });
		expect(info("pack")).toMatchObject({ state: "invalid", reason: "manifest_unreadable" });
		expect(info("deep")).toMatchObject({ state: "invalid", reason: "manifest_unreadable" });
	});
});

describe("query rights (calls) in a plugin's grant", () => {
	test("enable keeps grant.calls and records the accepted external commands", () => {
		write("caller", KEEP_ALIVE, { commands: { "mining.estimate": { args: {}, external: true } } });
		mgr.scan();
		const r = enable("caller", grant({ calls: ["other"] }));
		expect(r.grant?.calls).toEqual(["other"]);
		expect(info("caller").askedBefore?.external).toEqual(["mining.estimate"]);
	});
	test("enable refuses invalid calls", () => {
		write("bad", KEEP_ALIVE);
		mgr.scan();
		expect(mgr.enable("bad", { hash: info("bad").hash!, grant: { ...grant(), calls: ["../x"] } })).toBe("invalid");
	});
});

describe("plugin refusal in the app log / refusal in the app log", () => {
	test("a refused plugin is reported once per change, with reason and detail", async () => {
		const refused: [string, string, string][] = [];
		const m = new PluginManager({
			dir: root,
			settings,
			save: () => saves++,
			access,
			apiUrl: () => "http://127.0.0.1:8743",
			contract: "1.12.0",
			finder: { node: () => process.execPath, python: () => undefined },
			onRefused: (id, reason, detail) => refused.push([id, reason, detail]),
		});
		try {
			write("trop-long", "", { description: "x".repeat(212) });
			m.scan();
			m.scan();
			expect(refused).toEqual([["trop-long", "manifest_invalid", "description: 212 characters, maximum 200"]]);
			expect(m.list().find((p) => p.id === "trop-long")).toMatchObject({ state: "invalid", reason: "manifest_invalid", detail: "description: 212 characters, maximum 200" });
			// The plugin's own log says it too.
			expect(m.output("trop-long").map((l) => l.text)).toEqual(["Refused: manifest_invalid: description: 212 characters, maximum 200"]);
		} finally {
			await m.close();
		}
	});
});
