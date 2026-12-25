import { afterAll, beforeAll, describe, expect, test } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startTestServer, validateResponse, type TestServer } from "./harness.js";

let s: TestServer;
let started = 0;
let installed = true;
let local = true;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sc-ovl-"));
const file = path.join(dir, "overlays.json");
beforeAll(async () => {
	s = await startTestServer({ game: null, extra: { overlayFile: file, isLocal: () => local, overlayProgram: { installed: () => installed, start: () => (started++, true) } } });
});
afterAll(async () => {
	await s.close();
	fs.rmSync(dir, { recursive: true, force: true });
});
type Item = { id: string; tab: string; url: string; on: boolean; name: string; captured: boolean; hide: string[] };
const list = async (lang = "en") => (await s.call("GET", `/api/v1/overlays?lang=${lang}`)).body as { overlays: Item[]; placing: boolean; hidden: boolean; program: { installed: boolean; running: boolean } };
const keyOf = (i: Item) => new URL(i.url, "http://x").searchParams.get("t")!;

describe("/api/v1/overlays", () => {
	test("list: ready-made cards and the player's views, all off, in the asked language, as documented", async () => {
		const r = await s.call("GET", "/api/v1/overlays?lang=fr");
		expect(r.status).toBe(200);
		validateResponse("/api/v1/overlays", "GET", 200, r.body);
		const ids = r.body.overlays.map((o: Item) => o.id);
		expect(ids).toEqual(expect.arrayContaining(["instrument:ship", "instrument:lights", "character:vitals", "view:main"]));
		expect(ids).not.toContain("instrument:commands");
		expect(r.body.overlays.every((o: Item) => !o.on)).toBe(true);
		expect(r.body.overlays.find((o: Item) => o.id === "character:vitals").name).toBe("Signes vitaux");
		expect((await list()).overlays.find((o) => o.id === "character:vitals")!.name).toBe("Vital signs");
	});

	test("the address holds a read-only key, never the app token", async () => {
		const [item] = (await list()).overlays;
		expect(item.url).not.toContain(s.token);
		const key = keyOf(item);
		expect(key).toMatch(/^sct_ovl_/);
		expect(keyOf((await list()).overlays[1])).toBe(key);
		const as = (method: string, p: string, body?: unknown) => s.call(method, p, { auth: false, headers: { authorization: `Bearer ${key}` }, ...(body ? { body } : {}) });
		for (const p of ["/api/v1/status", "/api/v1/views", "/api/v1/views/templates", "/api/v1/actions"]) expect((await as("GET", p)).status, p).toBe(200);
		for (const [m, p, b] of [
			["GET", "/api/v1/overlays"],
			["GET", "/api/v1/access/tokens"],
			["GET", "/api/v1/lan"],
			["GET", "/api/v1/logs"],
			["GET", "/api/v1/plugins"],
			["PUT", "/api/v1/overlays/instrument:ship", { on: true }],
			["POST", "/api/v1/actions/v_eject/trigger", { confirm: true }],
			["POST", "/api/v1/ship/functions/lights/press", { mode: "on" }],
			["POST", "/api/v1/views", { name: "x", sections: [] }],
			["DELETE", "/api/v1/views/main"],
		] as [string, string, unknown?][]) {
			const r = await as(m, p, b);
			expect(r.status, `${m} ${p}`).toBe(403);
			expect(r.body).toEqual({ error: "forbidden", reason: "level" });
		}
		local = false;
		expect((await as("GET", "/api/v1/status")).body).toEqual({ error: "forbidden", reason: "lan" });
		local = true;
	});

	test("place one: only what is given changes, saved in the file; bad values change nothing", async () => {
		const p = "/api/v1/overlays/instrument:ship";
		const ship = (a: { body: { overlays: Item[] } }) => a.body.overlays.find((o) => o.id === "instrument:ship");
		const r = await s.call("PUT", p, { body: { on: true, x: 10, y: -20, width: 300 } });
		expect(r.status).toBe(200);
		validateResponse("/api/v1/overlays/{id}", "PUT", 200, r.body);
		expect(ship(r)).toMatchObject({ on: true, x: 10, y: -20, width: 300, opacity: 45 });
		expect(ship(await s.call("PUT", p, { body: { opacity: 0 } }))).toMatchObject({ on: true, x: 10, opacity: 0 });
		for (const body of [{ width: 5 }, { opacity: 101 }, { x: 1 }, { x: "1", y: 2 }, { on: "yes" }, { other: 1 }, { x: 1e9, y: 0 }]) expect((await s.call("PUT", p, { body })).status, JSON.stringify(body)).toBe(400);
		expect((await s.call("PUT", "/api/v1/overlays/view:nope", { body: { on: true } })).status).toBe(404);
		expect(JSON.parse(fs.readFileSync(file, "utf-8")).places["instrument:ship"]).toEqual({ on: true, x: 10, y: -20, width: 300, opacity: 0, captured: true, hide: [] });
	});

	test("placing and hiding exclude each other; the page reads its settings", async () => {
		expect((await s.call("PUT", "/api/v1/overlays", { body: { placing: true } })).body).toMatchObject({ placing: true, hidden: false });
		expect((await s.call("PUT", "/api/v1/overlays", { body: { hidden: true } })).body).toMatchObject({ placing: false, hidden: true });
		expect((await s.call("PUT", "/api/v1/overlays", { body: { placing: true } })).body).toMatchObject({ placing: true, hidden: false });
		await s.call("PUT", "/api/v1/overlays", { body: { look: { "sctd-lang": "fr", "sctd-token": "secret" } } });
		const page = await s.call("GET", "/api/v1/overlays/page?id=instrument:ship");
		validateResponse("/api/v1/overlays/page", "GET", 200, page.body);
		const all = await s.call("GET", "/api/v1/overlays");
		validateResponse("/api/v1/overlays", "GET", 200, all.body);
		expect(all.body.lang).toBe("fr");
		expect(page.body).toEqual({ look: { "sctd-lang": "fr" }, opacity: 0, hide: [], placing: true, naturalWidth: 520 });
		expect((await s.call("GET", "/api/v1/overlays/page?id=view:nope")).status).toBe(404);
		for (const body of [{}, { placing: 1 }, { look: [] }, { x: true }]) expect((await s.call("PUT", "/api/v1/overlays", { body })).status).toBe(400);
	});

	test("seen in screen captures or not, each one its own way; saved", async () => {
		const p = "/api/v1/overlays/character:vitals";
		const bio = async () => (await list()).overlays.find((o) => o.id === "character:vitals")!;
		expect((await bio()).captured).toBe(true);
		const r = await s.call("PUT", p, { body: { captured: false } });
		validateResponse("/api/v1/overlays/{id}", "PUT", 200, r.body);
		expect((await bio()).captured).toBe(false);
		expect((await list()).overlays.find((o) => o.id === "instrument:ship")!.captured).toBe(true);
		expect(JSON.parse(fs.readFileSync(file, "utf-8")).places["character:vitals"].captured).toBe(false);
		expect((await s.call("PUT", p, { body: { captured: "no" } })).status).toBe(400);
	});

	test("parts left out: the window shrinks with its card; unknown parts are refused", async () => {
		const p = "/api/v1/overlays/character:vitals";
		const bio = async () => (await list()).overlays.find((o) => o.id === "character:vitals")!;
		await s.call("PUT", p, { body: { width: 1040 } });
		const only = ["title", "oxygen", "heart_rate", "body_temperature", "hunger", "thirst"];
		const r = await s.call("PUT", p, { body: { hide: only } });
		validateResponse("/api/v1/overlays/{id}", "PUT", 200, r.body);
		expect(await bio()).toMatchObject({ hide: only, naturalWidth: 230, width: 460 });
		const page = await s.call("GET", "/api/v1/overlays/page?id=character:vitals");
		validateResponse("/api/v1/overlays/page", "GET", 200, page.body);
		expect(page.body.hide).toEqual(only);
		await s.call("PUT", p, { body: { hide: [] } });
		expect(await bio()).toMatchObject({ hide: [], naturalWidth: 520, width: 1040 });
		for (const hide of [["nope"], "health", [1], ['x"]{}']]) expect((await s.call("PUT", p, { body: { hide } })).status).toBe(400);
	});

	test("size its page is laid out in: chosen, kept, then back to its natural one", async () => {
		const p = "/api/v1/overlays/ship:weapons";
		const item = async () => (await list()).overlays.find((o) => o.id === "ship:weapons")!;
		const r = await s.call("PUT", p, { body: { width: 400, pageWidth: 200.5, pageHeight: 150 } });
		validateResponse("/api/v1/overlays/{id}", "PUT", 200, r.body);
		expect(await item()).toMatchObject({ naturalWidth: 360, width: 400, pageWidth: 200.5, pageHeight: 150 });
		const page = await s.call("GET", "/api/v1/overlays/page?id=ship:weapons");
		validateResponse("/api/v1/overlays/page", "GET", 200, page.body);
		expect(page.body).toMatchObject({ naturalWidth: 360, pageHeight: 150 });
		// Other rows: the height goes, the width stays.
		await s.call("PUT", p, { body: { hide: ["gimbals"] } });
		expect(await item()).toMatchObject({ width: 400, pageWidth: 200.5 });
		expect(await item()).not.toHaveProperty("pageHeight");
		await s.call("PUT", p, { body: { width: 360, pageWidth: null, pageHeight: null } });
		expect(await item()).not.toHaveProperty("pageWidth");
		for (const body of [{ pageWidth: 1 }, { pageHeight: "100" }, { pageWidth: 1e9 }]) expect((await s.call("PUT", p, { body })).status).toBe(400);
	});

	test("overlay of a tab drawn as a view: its page says which section, and follows the tab once changed and reset", async () => {
		const shown = async (id: string) => {
			const page = await s.call("GET", `/api/v1/overlays/page?id=${id}`);
			validateResponse("/api/v1/overlays/page", "GET", 200, page.body);
			return page.body.shown;
		};
		expect(await shown("ship:state")).toEqual({ view: "tab-ship", section: "state" });
		expect(await shown("character:env")).toBeUndefined();
		const sections = [{ id: "env", title: "Air", width: "half", items: [{ id: "o2", kind: "vital", ref: "oxygen", size: 1 }] }];
		expect((await s.call("PUT", "/api/v1/views/tabs/character", { body: { name: "Me", sections } })).status).toBe(200);
		expect(await shown("character:env")).toEqual({ view: "tab-character", section: "env" });
		expect((await list()).overlays.filter((o) => o.id.startsWith("character:")).map((o) => o.name)).toEqual(["Air"]);
		await s.call("DELETE", "/api/v1/views/tabs/character");
		expect(await shown("character:env")).toBeUndefined();
	});

	test("one turned on while all are hidden: shown again", async () => {
		await s.call("PUT", "/api/v1/overlays", { body: { hidden: true } });
		await s.call("PUT", "/api/v1/overlays/character:vitals", { body: { opacity: 40 } });
		expect((await s.call("GET", "/api/v1/overlays")).body.hidden).toBe(true);
		const r = await s.call("PUT", "/api/v1/overlays/character:vitals", { body: { on: true } });
		expect(r.body.hidden).toBe(false);
		await s.call("PUT", "/api/v1/overlays/character:vitals", { body: { on: false } });
	});

	test("each section of a view is an overlay of its own", async () => {
		const { overlays } = await list();
		const mine = overlays.filter((o) => o.tab === "view:main");
		expect(mine[0].id).toBe("view:main");
		expect(mine.length).toBeGreaterThan(2);
		expect(mine[1].id).toMatch(/^view:main:[A-Za-z0-9_-]+$/);
		expect((await s.call("PUT", `/api/v1/overlays/${encodeURIComponent(mine[1].id)}`, { body: { on: true } })).status).toBe(200);
		await s.call("PUT", `/api/v1/overlays/${encodeURIComponent(mine[1].id)}`, { body: { on: false } });
	});

	test("program: sign of life, closed, started", async () => {
		expect((await list()).program).toEqual({ installed: true, running: false });
		const r = await s.call("POST", "/api/v1/overlays/program", { body: { running: true } });
		validateResponse("/api/v1/overlays/program", "POST", 200, r.body);
		expect(r.body.program.running).toBe(true);
		expect((await s.call("POST", "/api/v1/overlays/program", { body: { running: false } })).body).toMatchObject({ placing: false, program: { running: false } });
		expect((await s.call("POST", "/api/v1/overlays/start")).status).toBe(202);
		expect(started).toBe(1);
		installed = false;
		expect((await s.call("POST", "/api/v1/overlays/start")).body).toEqual({ error: "not_installed" });
	});

	test("a tablet cannot list nor change them", async () => {
		for (const [m, p] of [["GET", "/api/v1/overlays"], ["PUT", "/api/v1/overlays"], ["POST", "/api/v1/overlays/start"]]) expect((await s.call(m, p, { auth: "mobile", ...(m === "GET" ? {} : { body: {} }) })).status).toBe(403);
	});
});
