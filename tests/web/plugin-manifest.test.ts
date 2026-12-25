import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { externalCommands, fingerprint, readPlugin, type ExecFinder } from "../../src/web/plugins/manifest.js";

let root: string;
beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "sc-plg-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const finder: ExecFinder = { node: () => "C:\\node\\node.exe", python: () => "C:\\Python\\python.exe" };
const CONTRACT = "1.12.0";

function plugin(folder: string, manifest: unknown, files: Record<string, string> = { "main.mjs": "console.log(1)" }): string {
	const dir = path.join(root, folder);
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, "plugin.json"), typeof manifest === "string" ? manifest : JSON.stringify(manifest));
	for (const [f, c] of Object.entries(files)) {
		fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
		fs.writeFileSync(path.join(dir, f), c);
	}
	return dir;
}
const ok = { name: "Overlay OBS", version: "1.0.0", run: { exec: "node", args: ["main.mjs", "--port", "9000"] }, access: "read" };

describe("manifeste plugin.json", () => {
	test("valide : node + script du dossier, commande exacte, droits vues", () => {
		const dir = plugin("overlay", { ...ok, author: "Moi", description: "Santé dans OBS", views: ["read", "create"], contract: "1.12.0" });
		const r = readPlugin(dir, { finder, contract: CONTRACT });
		expect(r).toEqual({
			ok: true,
			id: "overlay",
			manifest: { name: "Overlay OBS", version: "1.0.0", author: "Moi", description: "Santé dans OBS", access: "read", views: ["read", "create"], contract: "1.12.0" },
			command: { kind: "node", file: "C:\\node\\node.exe", script: path.join(fs.realpathSync(dir), "main.mjs"), args: ["--port", "9000"] },
		});
	});

	test("python : interpréteur trouvé dans le PATH ; absent → raison", () => {
		const dir = plugin("meteo", { ...ok, run: { exec: "python", args: ["meteo.py"] } }, { "meteo.py": "print(1)" });
		expect(readPlugin(dir, { finder, contract: CONTRACT })).toMatchObject({ ok: true, command: { kind: "python", file: "C:\\Python\\python.exe" } });
		expect(readPlugin(dir, { finder: { ...finder, python: () => undefined }, contract: CONTRACT })).toMatchObject({ ok: false, id: "meteo", reason: "python_missing" });
		expect(readPlugin(dir, { finder: { ...finder, node: () => undefined }, contract: CONTRACT }).ok).toBe(true);
	});

	test("exécutable du dossier (.exe)", () => {
		const dir = plugin("outil", { ...ok, run: { exec: "bin/outil.exe" } }, { "bin/outil.exe": "MZ" });
		expect(readPlugin(dir, { finder, contract: CONTRACT })).toMatchObject({ ok: true, command: { kind: "file", file: path.join(fs.realpathSync(dir), "bin", "outil.exe"), args: [] } });
	});

	test.each([
		["plugin.json illisible", "{pas du json", "manifest_unreadable"],
		["nom vide", { ...ok, name: " " }, "manifest_invalid"],
		["nom trop long", { ...ok, name: "x".repeat(41) }, "manifest_invalid"],
		["niveau inconnu", { ...ok, access: "admin" }, "manifest_invalid"],
		["droit de vue inconnu", { ...ok, views: ["delete"] }, "manifest_invalid"],
		["droit demandé inconnu", { ...ok, rights: ["admin"] }, "manifest_invalid"],
		["droits demandés pas une liste", { ...ok, rights: "read.status" }, "manifest_invalid"],
		["arguments pas des chaînes", { ...ok, run: { exec: "node", args: ["main.mjs", 3] } }, "manifest_invalid"],
		["ligne de commande dans exec", { ...ok, run: { exec: "node main.mjs & del C:\\x" } }, "exec_invalid"],
		["exec avec |", { ...ok, run: { exec: "a.exe|b.exe" } }, "exec_invalid"],
		["exec hors du dossier", { ...ok, run: { exec: "..\\..\\outil.exe" } }, "exec_outside"],
		["exec chemin absolu", { ...ok, run: { exec: "C:\\Windows\\System32\\cmd.exe" } }, "exec_outside"],
		["exec absent", { ...ok, run: { exec: "absent.exe" } }, "exec_missing"],
		["script .cmd (passerait par un shell)", { ...ok, run: { exec: "go.cmd" } }, "exec_type"],
		["node sans script", { ...ok, run: { exec: "node" } }, "script_missing"],
		["node avec une option avant le script", { ...ok, run: { exec: "node", args: ["--allow-addons", "main.mjs"] } }, "script_missing"],
		["script hors du dossier", { ...ok, run: { exec: "node", args: ["..\\autre\\main.mjs"] } }, "script_outside"],
		["contrat trop récent", { ...ok, contract: "9.0.0" }, "contract_too_new"],
	])("refus : %s", (_n, manifest, reason) => {
		const dir = plugin("p", manifest, { "main.mjs": "1", "go.cmd": "echo", "a.exe": "MZ" });
		fs.mkdirSync(path.join(root, "autre"), { recursive: true });
		fs.writeFileSync(path.join(root, "autre", "main.mjs"), "1");
		expect(readPlugin(dir, { finder, contract: CONTRACT })).toMatchObject({ ok: false, id: "p", reason });
	});

	test("nom de dossier refusé (espaces, points)", () => {
		expect(readPlugin(plugin("mon plugin", ok), { finder, contract: CONTRACT })).toMatchObject({ ok: false, reason: "folder_name" });
	});

	test("noms réservés de JavaScript (__proto__, constructor…) → nom de dossier refusé", () => {
		for (const name of ["__proto__", "constructor", "toString", "hasOwnProperty", "valueOf"])
			expect(readPlugin(plugin(name, ok), { finder, contract: CONTRACT })).toMatchObject({ ok: false, id: name, reason: "folder_name" });
	});

	test("script par un lien (jonction) vers l'extérieur → refusé", () => {
		const dir = plugin("p", { ...ok, run: { exec: "node", args: ["lien/main.mjs"] } });
		const outside = path.join(root, "dehors");
		fs.mkdirSync(outside);
		fs.writeFileSync(path.join(outside, "main.mjs"), "1");
		fs.symlinkSync(outside, path.join(dir, "lien"), "junction");
		expect(readPlugin(dir, { finder, contract: CONTRACT })).toMatchObject({ ok: false, id: "p", reason: "script_outside" });
	});
});

describe("empreinte des fichiers", () => {
	test("stable, change quand un fichier change ou s'ajoute ; dossier data ignoré", () => {
		const dir = plugin("p", ok, { "main.mjs": "a", "lib/x.mjs": "b" });
		const a = fingerprint(dir);
		if (!("hash" in a)) throw new Error(a.error);
		expect(a.files).toBe(3);
		expect(fingerprint(dir)).toEqual(a);
		fs.mkdirSync(path.join(dir, "data"));
		fs.writeFileSync(path.join(dir, "data", "state.json"), "{}");
		expect(fingerprint(dir)).toEqual(a);
		fs.writeFileSync(path.join(dir, "lib/x.mjs"), "c");
		const b = fingerprint(dir);
		expect(b).not.toEqual(a);
		fs.writeFileSync(path.join(dir, "new.txt"), "");
		expect(fingerprint(dir)).not.toEqual(b);
	});

	test("lien dans le dossier → refusé", () => {
		const dir = plugin("p", ok);
		const outside = path.join(root, "dehors");
		fs.mkdirSync(outside);
		fs.symlinkSync(outside, path.join(dir, "lien"), "junction");
		expect(fingerprint(dir)).toMatchObject({ error: "symlink" });
	});
});

describe("interpréteurs dans le PATH", () => {
	test("trouvé (.exe), alias du Microsoft Store ignorés, absent → undefined", async () => {
		const { findInPath } = await import("../../src/web/plugins/find.js");
		const bin = path.join(root, "bin");
		const store = path.join(root, "WindowsApps");
		fs.mkdirSync(bin);
		fs.mkdirSync(store);
		const ext = process.platform === "win32" ? ".exe" : "";
		fs.writeFileSync(path.join(store, `python${ext}`), "");
		fs.writeFileSync(path.join(bin, `python${ext}`), "");
		fs.writeFileSync(path.join(bin, "node.cmd"), "");
		const env = { PATH: [store, bin].join(path.delimiter) };
		expect(findInPath("python", env)).toBe(path.join(bin, `python${ext}`));
		if (process.platform === "win32") expect(findInPath("node", env)).toBeUndefined();
		expect(findInPath("absent", env)).toBeUndefined();
	});
});

describe("plugin d'exemple livré", () => {
	test("examples/plugins/bonjour-telemetrie est valide", () => {
		const dir = path.resolve("examples/plugins/bonjour-telemetrie");
		expect(readPlugin(dir, { finder, contract: CONTRACT })).toMatchObject({ ok: true, id: "bonjour-telemetrie", manifest: { access: "read" } });
	});
});

describe("corrections de la relecture : code hors empreinte", () => {
	test("script ou exe dans data/ (où le plugin écrit) → refusé", () => {
		const a = plugin("a", { ...ok, run: { exec: "node", args: ["data/x.mjs"] } }, { "data/x.mjs": "1" });
		expect(readPlugin(a, { finder, contract: CONTRACT })).toMatchObject({ ok: false, id: "a", reason: "path_invalid" });
		const b = plugin("b", { ...ok, run: { exec: "data/x.exe" } }, { "data/x.exe": "MZ" });
		expect(readPlugin(b, { finder, contract: CONTRACT })).toMatchObject({ ok: false, id: "b", reason: "path_invalid" });
	});

	test("flux NTFS (main.mjs:cache) → refusé", () => {
		const dir = plugin("p", { ...ok, run: { exec: "node", args: ["main.mjs:cache"] } });
		expect(readPlugin(dir, { finder, contract: CONTRACT })).toMatchObject({ ok: false, id: "p", reason: "path_invalid" });
		const e = plugin("q", { ...ok, run: { exec: "a.exe:cache" } }, { "a.exe": "MZ" });
		expect(readPlugin(e, { finder, contract: CONTRACT })).toMatchObject({ ok: false, id: "q", reason: "path_invalid" });
	});

	test("PATH : entrées relatives ignorées", async () => {
		const { findInPath } = await import("../../src/web/plugins/find.js");
		const ext = process.platform === "win32" ? ".exe" : "";
		const prev = process.cwd();
		process.chdir(root);
		try {
			fs.writeFileSync(path.join(root, `python${ext}`), "");
			expect(findInPath("python", { PATH: ["", "."].join(path.delimiter) })).toBeUndefined();
		} finally {
			process.chdir(prev);
		}
	});
});

describe("manifeste : droits demandés (étape 2)", () => {
	test("liste de droits connus, dédoublonnée", () => {
		const dir = plugin("r", { ...ok, access: "pilot", rights: ["read.status", "actions.spaceship_power", "read.status"] }, { "main.mjs": "1" });
		expect(readPlugin(dir, { finder, contract: CONTRACT })).toMatchObject({ ok: true, manifest: { rights: ["read.status", "actions.spaceship_power"] } });
	});
});

describe("plugin page shown in the app (« page »)", () => {
	test("page: { port } kept; absent = no page", () => {
		const r = readPlugin(plugin("p1", { ...ok, page: { port: 8791 } }), { finder, contract: CONTRACT, appPort: 8743 });
		expect(r.ok && r.manifest.page).toEqual({ port: 8791 });
		const none = readPlugin(plugin("p2", ok), { finder, contract: CONTRACT, appPort: 8743 });
		expect(none.ok && none.manifest.page).toBeUndefined();
	});

	test("overlay: port, path and size of a page of this PC; anything else refused", () => {
		const good = { port: 8815, path: "/stream.html", width: 320, height: 320 };
		const read = (folder: string, overlay: unknown) => readPlugin(plugin(folder, { ...ok, overlay }), { finder, contract: CONTRACT, appPort: 8743 });
		const r = read("o0", good);
		expect(r.ok && r.manifest.overlay).toEqual(good);
		for (const [i, bad] of [true, { ...good, port: 80 }, { ...good, port: 8743 }, { ...good, path: "stream.html" }, { ...good, path: "//example.org/x" }, { ...good, path: "/a?b" }, { ...good, width: 10 }, { ...good, height: undefined }, { ...good, url: "x" }].entries())
			expect(read(`o${i + 1}`, bad), JSON.stringify(bad)).toMatchObject({ ok: false, reason: "manifest_invalid" });
	});

	test("page.tab: « settings » kept, with or without a port; anything else refused", () => {
		const read = (id: string, page: unknown) => readPlugin(plugin(id, { ...ok, page }), { finder, contract: CONTRACT, appPort: 8743 });
		const a = read("t1", { tab: "settings" });
		expect(a.ok && a.manifest.page).toEqual({ tab: "settings" });
		const b = read("t2", { port: 8791, tab: "settings" });
		expect(b.ok && b.manifest.page).toEqual({ port: 8791, tab: "settings" });
		expect(read("t3", { tab: "own" })).toMatchObject({ ok: false, detail: 'page.tab: "own" must be "settings", or left out (a tab of its own)' });
	});

	test("page: {} = port chosen by the app at each launch", () => {
		const r = readPlugin(plugin("p3", { ...ok, page: {} }), { finder, contract: CONTRACT, appPort: 8743 });
		expect(r.ok && r.manifest.page).toEqual({});
	});

	test.each([[{ port: 0 }], [{ port: 80 }], [{ port: 70000 }], [{ port: "8791" }], [{ port: "auto" }], [{ port: null }], [{ port: 8791.5 }], [8791], [true], [{ port: 8743 }]])(
		"page %j: manifest_invalid (bad port, or the app's own port)",
		(page) => {
			const r = readPlugin(plugin("bad", { ...ok, page }), { finder, contract: CONTRACT, appPort: 8743 });
			expect(r).toMatchObject({ ok: false, reason: "manifest_invalid" });
		},
	);
});

describe("page commands declared in plugin.json (« commands »)", () => {
	test("commands kept with their argument types; absent = none; « ? » = optional", () => {
		const commands = { "lights.set": { args: { on: "boolean", level: "integer?", name: "string", gain: "number" } }, ping: {} };
		const r = readPlugin(plugin("c1", { ...ok, page: { port: 8791 }, commands }), { finder, contract: CONTRACT, appPort: 8743 });
		expect(r.ok && r.manifest.commands).toEqual({ "lights.set": { args: { on: "boolean", level: "integer?", name: "string", gain: "number" } }, ping: { args: {} } });
		const none = readPlugin(plugin("c2", ok), { finder, contract: CONTRACT, appPort: 8743 });
		expect(none.ok && none.manifest.commands).toBeUndefined();
	});

	const many = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`c${i}`, {}]));
	const args = (n: number) => ({ c: { args: Object.fromEntries(Array.from({ length: n }, (_, i) => [`a${i}`, "string"])) } });
	test.each([
		["not an object", []],
		["bad name (capital)", { Ping: {} }],
		["bad name (too long)", { [`a${"b".repeat(40)}`]: {} }],
		["bad name (reserved)", { __proto__x: {}, constructor: {} }],
		["args not an object", { ping: { args: ["a"] } }],
		["unknown type", { ping: { args: { a: "object" } } }],
		["bad argument name", { ping: { args: { "a b": "string" } } }],
		["other key", { ping: { run: "x" } }],
		["more than 50 commands", many(51)],
		["more than 10 arguments", args(11)],
	])("commands: %s → manifest_invalid", (_name, commands) => {
		const r = readPlugin(plugin("bad", { ...ok, page: { port: 8791 }, commands }), { finder, contract: CONTRACT, appPort: 8743 });
		expect(r).toMatchObject({ ok: false, reason: "manifest_invalid" });
	});

	test("commands without a page: manifest_invalid (only a page sends them)", () => {
		const r = readPlugin(plugin("np", { ...ok, commands: { ping: {} } }), { finder, contract: CONTRACT, appPort: 8743 });
		expect(r).toMatchObject({ ok: false, reason: "manifest_invalid" });
	});
});

describe("plugin.json: commands callable by other tools", () => {
	const readOf = (extra: object, folder = "ext") => readPlugin(plugin(folder, { ...ok, ...extra }), { finder, contract: CONTRACT, appPort: 8743 });
	const manifestOf = (extra: object) => {
		const r = readOf(extra);
		if (!r.ok) throw new Error(r.detail);
		return r.manifest;
	};

	test("external accepts only true; description up to 120 chars on one line", () => {
		expect(manifestOf({ commands: { "a.b": { args: {}, external: true, description: "Estimates a rock" } }, page: {} }).commands?.["a.b"]).toEqual({
			args: {},
			external: true,
			description: "Estimates a rock",
		});
		for (const bad of [{ external: false }, { external: "yes" }, { description: "x".repeat(121) }, { description: "a\nb" }, { description: 3 }, { description: "  " }])
			expect(readOf({ commands: { "a.b": { args: {}, ...bad } }, page: {} }), JSON.stringify(bad)).toMatchObject({ ok: false, reason: "manifest_invalid" });
	});

	test("a plugin without a page may declare external commands, not page-only ones", () => {
		expect(manifestOf({ commands: { "a.b": { args: {}, external: true } } }).commands).toEqual({ "a.b": { args: {}, external: true } });
		expect(readOf({ commands: { "a.b": { args: {}, external: true }, "c.d": { args: {} } } })).toMatchObject({ ok: false, reason: "manifest_invalid" });
	});

	test("a command name can never look like a route", () => {
		for (const name of ["../x", "a/b", "A.b", "", "a".repeat(41)])
			expect(readOf({ commands: { [name]: { args: {}, external: true } } }), name).toMatchObject({ ok: false, reason: "manifest_invalid" });
	});

	test("externalCommands keeps only the external ones", () => {
		expect(Object.keys(externalCommands({ a: { args: {} }, b: { args: {}, external: true } }))).toEqual(["b"]);
		expect(externalCommands(undefined)).toEqual({});
	});
});

describe("détail des refus / refusal details", () => {
	const detailOf = (folder: string, manifest: unknown) => {
		const r = readPlugin(plugin(folder, manifest), { finder, contract: CONTRACT, appPort: 8743 });
		if (r.ok) throw new Error("expected a refusal");
		return r.detail;
	};

	test("names the field, the value found and the limit", () => {
		expect(detailOf("d1", { ...ok, description: "x".repeat(201) })).toBe("description: 201 characters, maximum 200");
		expect(detailOf("d2", { ...ok, name: "x".repeat(41) })).toBe("name: 41 characters, maximum 40");
		expect(detailOf("d3", { ...ok, access: "admin" })).toBe('access: "admin" must be one of read, pilot, pilot_full');
		expect(detailOf("d4", { ...ok, version: undefined })).toBe("version: missing must be x.y.z (letters, digits, \".\", \"+\" or \"-\", 20 characters at most)");
		expect(detailOf("d5", { ...ok, page: { port: 80 } })).toBe("page.port: 80 must be a whole number from 1024 to 65535");
		expect(detailOf("d6", { ...ok, page: { port: 8743 } })).toBe("page.port: 8743 is the port the app itself uses: choose another one, or leave \"port\" out");
	});

	test("command description: 120 characters at most, one line", () => {
		const cmd = (description: string) => ({ ...ok, page: {}, commands: { "a.b": { args: {}, description } } });
		expect(detailOf("c1", cmd("x".repeat(121)))).toBe("commands.a.b.description: 121 characters, maximum 120");
		expect(detailOf("c2", cmd("a\nb"))).toBe("commands.a.b.description: must be one line (no line break)");
		expect(readPlugin(plugin("c3", cmd("x".repeat(120))), { finder, contract: CONTRACT, appPort: 8743 }).ok).toBe(true);
	});

	test("a limit of exactly the maximum is accepted", () => {
		expect(readPlugin(plugin("ok200", { ...ok, description: "x".repeat(200) }), { finder, contract: CONTRACT, appPort: 8743 }).ok).toBe(true);
	});

	test("a missing script and a shell in exec say what to fix", () => {
		expect(detailOf("e1", { ...ok, run: { exec: "node", args: ["absent.mjs"] } })).toBe('run.args[0]: "absent.mjs" not found in the plugin folder');
		expect(detailOf("e2", { ...ok, run: { exec: "calc&x.exe", args: [] } })).toMatch(/^run\.exec: contains "&": give the program only/);
	});

	test("the fingerprint says why the folder is refused", () => {
		const dir = plugin("fp", ok);
		const outside = path.join(root, "dehors");
		fs.mkdirSync(outside);
		fs.symlinkSync(outside, path.join(dir, "lien"), "junction");
		expect(fingerprint(dir)).toMatchObject({ error: "symlink", detail: expect.stringContaining("symbolic link") });
	});
});
