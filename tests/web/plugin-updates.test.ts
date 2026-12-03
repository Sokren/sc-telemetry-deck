import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { AccessStore, type PluginGrant } from "../../src/web/access.js";
import type { WebSettings } from "../../src/web/config.js";
import { parseSavedPlugins, PluginManager } from "../../src/web/plugins/manager.js";
import { readPlugin } from "../../src/web/plugins/manifest.js";
import { PluginUpdates, releasesApi } from "../../src/web/plugins/updates.js";
import { fetchLatestRelease, type LatestRelease } from "../../src/web/update-check.js";
import { startTestServer, validateResponse, type TestServer } from "./harness.js";

let root: string;
beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "sc-upd-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const finder = { node: () => process.execPath, python: () => undefined };
function write(id: string, manifest: Record<string, unknown> = {}, script = "setInterval(() => {}, 1000);"): string {
	const dir = path.join(root, id);
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify({ name: id, version: "1.0.0", run: { exec: "node", args: ["main.mjs"] }, access: "read", ...manifest }));
	fs.writeFileSync(path.join(dir, "main.mjs"), script);
	return dir;
}

describe("plugin.json: updates.github", () => {
	test("a public repository owner/name is kept", () => {
		const r = readPlugin(write("a", { updates: { github: "example-dev/hud-overlay" } }), { finder, contract: "1.17.0" });
		expect(r).toMatchObject({ ok: true, manifest: { updates: { github: "example-dev/hud-overlay" } } });
	});

	test("anything else makes the manifest invalid", () => {
		for (const updates of [
			"Sokren/x",
			{ github: "https://github.com/Sokren/x" },
			{ github: "Sokren" },
			{ github: "Sokren/x/y" },
			{ github: "../x" },
			{ github: "Sokren/.." },
			{ github: "Sok ren/x" },
			{ github: "Sokren/x", other: 1 },
			{},
		]) {
			expect(readPlugin(write("b", { updates }), { finder, contract: "1.17.0" }), JSON.stringify(updates)).toMatchObject({ ok: false, reason: "manifest_invalid" });
		}
	});
});

const rel = (tag: string, repo = "example-dev/hud-overlay", extra: Record<string, unknown> = {}) => ({
	tag_name: tag,
	html_url: `https://github.com/${repo}/releases/tag/${tag}`,
	published_at: "2026-11-30T10:00:00Z",
	draft: false,
	prerelease: false,
	...extra,
});

describe("a plugin's GitHub releases", () => {
	test("its own repository's address", () => {
		expect(releasesApi("example-dev/hud-overlay")).toBe("https://api.github.com/repos/example-dev/hud-overlay/releases?per_page=30");
	});

	test("a release page outside its repository is never offered", async () => {
		const urls: string[] = [];
		const answer = (body: unknown) =>
			(async (u: string) => {
				urls.push(u);
				return new Response(JSON.stringify(body));
			}) as unknown as typeof fetch;
		const api = releasesApi("example-dev/hud-overlay");
		const prefix = "https://github.com/example-dev/hud-overlay/releases/";
		expect((await fetchLatestRelease(answer([rel("v0.2.0")]), api, prefix)).version).toBe("0.2.0");
		expect(urls.at(-1)).toBe(api);
		// Owner written in another case by GitHub: same repository.
		expect((await fetchLatestRelease(answer([rel("v0.2.0", "Example-Dev/HUD-Overlay")]), api, prefix)).version).toBe("0.2.0");
		await expect(fetchLatestRelease(answer([rel("v0.2.0", "evil/hud-overlay")]), api, prefix)).rejects.toThrow();
		await expect(fetchLatestRelease(answer([{ ...rel("v0.2.0"), html_url: "https://evil.example/example-dev/hud-overlay/releases/" }]), api, prefix)).rejects.toThrow();
	});
});

describe("PluginUpdates", () => {
	const found: LatestRelease = { version: "0.2.0", url: "https://github.com/example-dev/hud-overlay/releases/tag/v0.2.0", publishedAt: "2026-11-30T10:00:00Z" };
	const tick = () => new Promise((r) => setTimeout(r, 0));

	test("update check off: nothing is read, nothing is shown", async () => {
		const asked: string[] = [];
		const u = new PluginUpdates({ auto: () => false, latest: async (repo) => (asked.push(repo), found) });
		expect(u.get("example-dev/hud-overlay")).toBeUndefined();
		await tick();
		expect(asked).toEqual([]);
	});

	test("read once in the background, then once a day; one read at a time per repository", async () => {
		let now = 0;
		const asked: string[] = [];
		let changes = 0;
		const u = new PluginUpdates({ auto: () => true, latest: async (repo) => (asked.push(repo), found), now: () => now, onChange: () => changes++ });
		expect(u.get("example-dev/hud-overlay")).toBeUndefined();
		expect(u.get("example-dev/hud-overlay")).toBeUndefined();
		await tick();
		expect(asked).toEqual(["example-dev/hud-overlay"]);
		expect(changes).toBe(1);
		expect(u.get("example-dev/hud-overlay")).toEqual(found);
		now += 23 * 3600_000;
		u.get("example-dev/hud-overlay");
		await tick();
		expect(asked).toHaveLength(1);
		now += 2 * 3600_000;
		expect(u.get("example-dev/hud-overlay")).toEqual(found);
		await tick();
		expect(asked).toHaveLength(2);
	});

	test("GitHub out of reach: the last answer stays, tried again an hour later", async () => {
		let now = 0;
		let fail = false;
		let calls = 0;
		const u = new PluginUpdates({
			auto: () => true,
			latest: async () => {
				calls++;
				if (fail) throw new Error("offline");
				return found;
			},
			now: () => now,
		});
		u.get("a/b");
		await tick();
		fail = true;
		now += 25 * 3600_000;
		u.get("a/b");
		await tick();
		expect(u.get("a/b")).toEqual(found);
		now += 30 * 60_000;
		u.get("a/b");
		await tick();
		expect(calls).toBe(2);
		now += 31 * 60_000;
		u.get("a/b");
		await tick();
		expect(calls).toBe(3);
	});
});

describe("plugin manager: update available, accepted version", () => {
	let settings: WebSettings;
	let mgr: PluginManager;
	let latest: LatestRelease | undefined;
	const grant: PluginGrant = { level: "read", views: { read: false, edit: false, create: false } };
	beforeEach(() => {
		settings = { port: 8743, lan: false, token: "PRINCIPAL-".padEnd(40, "x") };
		latest = { version: "1.1.0", url: "https://github.com/a/b/releases/tag/v1.1.0", publishedAt: "2026-11-30T10:00:00Z" };
		mgr = new PluginManager({
			dir: root,
			settings,
			save: () => {},
			access: new AccessStore(settings, () => {}),
			apiUrl: () => "http://127.0.0.1:8743",
			contract: "1.17.0",
			finder,
			updateOf: () => latest,
		});
	});
	afterEach(async () => mgr.close());
	const info = (id: string) => mgr.list().find((p) => p.id === id)!;
	const enable = (id: string) => {
		const r = mgr.enable(id, { hash: info(id).hash!, grant });
		if (typeof r === "string") throw new Error(r);
	};

	test("a newer release of an accepted plugin is shown; never for a plugin never accepted", async () => {
		write("a", { updates: { github: "a/b" } });
		mgr.scan();
		expect(info("a").update).toBeUndefined();
		enable("a");
		expect(info("a").update).toEqual({ version: "1.1.0", url: "https://github.com/a/b/releases/tag/v1.1.0", publishedAt: "2026-11-30T10:00:00Z" });
		latest = { ...latest!, version: "1.0.0" };
		expect(info("a").update).toBeUndefined();
		latest = undefined;
		expect(info("a").update).toBeUndefined();
	});

	test("without updates.github: never looked up", async () => {
		const seen: string[] = [];
		const m2 = new PluginManager({ dir: root, settings, save: () => {}, access: new AccessStore(settings, () => {}), apiUrl: () => "http://127.0.0.1:8743", contract: "1.17.0", finder, updateOf: (repo) => (seen.push(repo), latest) });
		write("a");
		m2.scan();
		const r = m2.enable("a", { hash: m2.list()[0].hash!, grant });
		expect(typeof r).not.toBe("string");
		expect(m2.list()[0].update).toBeUndefined();
		expect(seen).toEqual([]);
		await m2.close();
	});

	test("« ignore this version »: remembered for that number only, kept when its rights change", async () => {
		write("a", { updates: { github: "a/b" } });
		mgr.scan();
		enable("a");
		expect(mgr.skipUpdate("a", "1.0.5")).toBe("invalid");
		expect(mgr.skipUpdate("nope", "1.1.0")).toBe("unknown");
		const r = mgr.skipUpdate("a", "1.1.0");
		expect(typeof r).not.toBe("string");
		expect(info("a").update).toMatchObject({ version: "1.1.0", skipped: true });
		expect(settings.plugins?.a.skipUpdate).toBe("1.1.0");
		enable("a");
		expect(info("a").update?.skipped).toBe(true);
		latest = { ...latest!, version: "1.2.0" };
		expect(info("a").update?.skipped).toBeUndefined();
	});

	test("the version the player accepted is kept: a new version shows « before → now »", async () => {
		write("a");
		mgr.scan();
		enable("a");
		expect(settings.plugins?.a.version).toBe("1.0.0");
		write("a", { version: "1.1.0" });
		mgr.scan();
		// The running process is stopped (its files changed).
		for (let i = 0; i < 200 && info("a").state === "running"; i++) await new Promise((r) => setTimeout(r, 20));
		expect(info("a")).toMatchObject({ state: "changed", acceptedVersion: "1.0.0", manifest: { version: "1.1.0" } });
	});

	test("saved settings: version and skipped version read back, garbage dropped", () => {
		const base = { enabled: true, hash: "a".repeat(64), grant };
		const out = parseSavedPlugins({ a: { ...base, version: "1.0.0", skipUpdate: "1.1.0" }, b: { ...base, version: "x y", skipUpdate: 3 } });
		expect(out.a).toMatchObject({ version: "1.0.0", skipUpdate: "1.1.0" });
		expect(out.b.version).toBeUndefined();
		expect(out.b.skipUpdate).toBeUndefined();
	});
});

describe("plugin updates over HTTP", () => {
	let srv: TestServer;
	let local = true;
	const repos: string[] = [];
	beforeEach(async () => {
		local = true;
		repos.length = 0;
		srv = await startTestServer({
			game: null,
			extra: {
				isLocal: () => local,
				plugins: { dir: root, finder, openFolder: () => {} },
				pluginRelease: async (repo: string) => {
					repos.push(repo);
					return { version: "1.1.0", url: `https://github.com/${repo}/releases/tag/v1.1.0`, publishedAt: "2026-11-30T10:00:00Z" };
				},
			},
		});
	});
	afterEach(async () => srv.close());

	const views = { read: false, edit: false, create: false };
	const list = async () => {
		const r = await srv.call("GET", "/api/v1/plugins");
		validateResponse("/api/v1/plugins", "GET", 200, r.body);
		return r.body.plugins[0];
	};

	test("listed with its update and accepted version; « ignore this version » on the PC only", async () => {
		write("p", { updates: { github: "a/b" } });
		const p = (await srv.call("POST", "/api/v1/plugins/scan")).body.plugins[0];
		expect((await srv.call("POST", "/api/v1/plugins/p/enable", { body: { hash: p.hash, level: "read", views } })).status).toBe(200);
		for (let i = 0; i < 100 && !(await list()).update; i++) await new Promise((r) => setTimeout(r, 20));
		expect(await list()).toMatchObject({ acceptedVersion: "1.0.0", manifest: { updates: { github: "a/b" } }, update: { version: "1.1.0", url: "https://github.com/a/b/releases/tag/v1.1.0" } });
		expect(repos).toEqual(["a/b"]);

		local = false;
		expect((await srv.call("POST", "/api/v1/plugins/p/skip-update", { body: { version: "1.1.0" } })).body).toEqual({ error: "forbidden", reason: "pc_only" });
		local = true;
		const wrong = await srv.call("POST", "/api/v1/plugins/p/skip-update", { body: { version: "9.9.9" } });
		expect(wrong.status).toBe(400);
		validateResponse("/api/v1/plugins/{id}/skip-update", "POST", 400, wrong.body);
		expect((await srv.call("POST", "/api/v1/plugins/nope/skip-update", { body: { version: "1.1.0" } })).status).toBe(404);
		const ok = await srv.call("POST", "/api/v1/plugins/p/skip-update", { body: { version: "1.1.0" } });
		expect(ok.status).toBe(200);
		validateResponse("/api/v1/plugins/{id}/skip-update", "POST", 200, ok.body);
		expect(ok.body.update).toMatchObject({ version: "1.1.0", skipped: true });
	});

	test("update check off in the app: GitHub is never asked", async () => {
		srv.deps.settings.updateCheck = false;
		write("p", { updates: { github: "a/b" } });
		const p = (await srv.call("POST", "/api/v1/plugins/scan")).body.plugins[0];
		await srv.call("POST", "/api/v1/plugins/p/enable", { body: { hash: p.hash, level: "read", views } });
		await list();
		await new Promise((r) => setTimeout(r, 50));
		expect((await list()).update).toBeUndefined();
		expect(repos).toEqual([]);
	});
});
