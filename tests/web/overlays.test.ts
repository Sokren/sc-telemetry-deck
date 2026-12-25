import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { I18N } from "../../src/web/static/i18n.js";
import { DRAWN, LOOK_KEYS, overlaySources, OverlayStore, PROGRAM_TIMEOUT_MS } from "../../src/web/overlays.js";
import type { TabView, ViewTab } from "../../src/web/view.js";
import { VIEW_TEMPLATES } from "../../src/web/view-templates.js";
import { OVERLAY_EXE, overlayProgram } from "../../src/web/overlay-program.js";
// @ts-expect-error page JS module, no types
import { emptyReason, partsCss, overlayCss, overlayFrom, overlayHasData, overlayTab, startedWith } from "../../src/web/static/overlay.js";
// @ts-expect-error page JS module, no types
import { LOOK_KEYS as PAGE_KEYS, obsUrl, programStep } from "../../src/web/static/overlays.js";

const views = [{ id: "main", name: "Ma vue", sections: [{ id: "s1", title: "Survie", width: "half" as const, items: [{ id: "h", kind: "vital" as const, ref: "health", size: 1 as const }] }] }];
const droid = { id: "droid", name: "Droid", port: 8815, path: "/stream.html", width: 320, height: 320 };

describe("overlay page", () => {
	test("every overlay the app offers is known to the page (plugins have their own)", () => {
		for (const s of overlaySources("en", views, []).filter((x) => x.kind !== "plugin")) expect(overlayFrom(`?overlay=${encodeURIComponent(s.id)}&t=k`), s.id).toEqual({ id: s.id, key: "k" });
	});

	test("anything else is the normal page", () => {
		for (const q of ["", "?overlay=", "?overlay=debug:x", '?overlay=instrument:x"]{}', "?view=main"]) expect(overlayFrom(q)).toBeNull();
	});

	test("tab and rule of each kind", () => {
		expect([overlayTab("view:main"), overlayTab("instrument:ship"), overlayTab("character:vitals"), overlayTab("view:main:s1")]).toEqual(["view:main", "instrument", "character", "view:main"]);
		expect(overlayCss("instrument:ship")).toContain('.vsec:not([data-id="ship"])');
		expect(overlayCss("character:vitals")).toContain('deck:vitals');
		expect(overlayCss("view:main:s1", { view: "main", section: "s1" })).toContain('.vsec:not([data-id="s1"])');
		// A tab drawn as a view: a section of it.
		expect(overlayCss("ship:state", { view: "tab-ship", section: "state" })).toContain('#myview .vsec:not([data-id="state"])');
		expect(overlayCss("view:main")).toBe("");
	});

	test("why nothing is shown", () => {
		const state = { character: { available: true }, shipStatus: { available: false } };
		expect([emptyReason("character:vitals", false, state), emptyReason("ship:ship", true, state), emptyReason("character:vitals", true, state)]).toEqual(["game", "card", ""]);
	});

	test("every part of a card has its rule, and none is left unnamed", () => {
		for (const s of overlaySources("en", views, []))
			for (const p of s.parts ?? []) {
				expect(partsCss(s.id, [p.id], s.shown), `${s.id} ${p.id}`).toContain("display:none");
				if (!p.kind && !p.label) for (const lang of ["fr", "en"]) expect((I18N as Record<string, Record<string, string>>)[lang][`ovPart_${p.id}`], p.id).toBeTruthy();
			}
		expect(partsCss("character:vitals", [])).toBe("");
	});

	test("nothing shown without the game, a ship, a jump or a mission", () => {
		const full = { shipStatus: { available: true, quantum: {} }, character: { available: true, mission: {} }, game: { perf: {} } };
		const foot = { shipStatus: { available: false }, character: { available: true, mission: null }, game: { perf: null } };
		for (const { id } of overlaySources("en", views, [])) {
			expect(overlayHasData(id, true, full), id).toBe(true);
			expect(overlayHasData(id, false, full), id).toBe(false);
			expect(overlayHasData(id, true, null), id).toBe(false);
			// Game menu, loading: shown with dashes.
			expect(overlayHasData(id, true, { shipStatus: { available: false }, character: { available: false }, game: { perf: null } }), id).toBe(true);
		}
		expect(["instrument:ship", "instrument:mission", "instrument:perf", "character:vitals", "view:main"].map((id) => overlayHasData(id, true, foot))).toEqual([false, false, false, true, true]);
	});
});

describe("overlays of a tab: the same content as the tab", () => {
	const template = (tab: ViewTab) => VIEW_TEMPLATES.find((t) => t.tab === tab)!.build("en");
	const of = (tab: ViewTab, tabs: TabView[] = []) => overlaySources("en", [], [], tabs).filter((s) => s.tab === tab);

	test("Ship tab: its sections and their items, shown as in the tab", () => {
		const ship = of("ship");
		expect(ship.map((s) => [s.id, s.name])).toEqual(template("ship").sections.map((s) => [`ship:${s.id}`, s.title]));
		expect(ship[0].shown).toEqual({ view: "tab-ship", section: "ship" });
		expect(ship[0].parts?.map((p) => p.id)).toEqual(["title", ...template("ship").sections[0].items.map((i) => i.id)]);
	});

	test("cards drawn by the page: each one is a section of the template of its tab, except those with only buttons", () => {
		for (const tab of ["character", "rpg"] as const) {
			const sections = template(tab).sections.map((s) => s.id);
			for (const id of Object.keys(DRAWN[tab]!)) expect(sections, `${tab}:${id}`).toContain(id);
			expect(of(tab).map((s) => s.id)).toEqual(sections.filter((id) => DRAWN[tab]![id]).map((id) => `${tab}:${id}`));
		}
		expect(of("instrument").map((s) => s.id)).not.toContain("instrument:commands");
	});

	test("tab changed by the player: its sections, and the overlay keeps its place", () => {
		const { sections, ...rest } = template("character");
		const vitals = sections.find((s) => s.id === "vitals")!;
		const changed: TabView = { id: "tab-character", tab: "character", ...rest, sections: [{ ...vitals, title: "Me", items: vitals.items.slice(0, 1) }, sections.find((s) => s.id === "actions")!] };
		const before = of("character").find((s) => s.id === "character:vitals")!;
		const after = of("character", [changed]);
		expect(after.map((s) => [s.id, s.name, s.width, s.shown])).toEqual([["character:vitals", "Me", 520, { view: "tab-character", section: "vitals" }]]);
		const store = new OverlayStore();
		store.update(before, { on: true, x: 5, y: 6, hide: ["title", "thirst"] });
		expect(store.place(after[0])).toMatchObject({ on: true, x: 5, y: 6, hide: ["title"] });
		// Sent back as it is: accepted.
		expect(store.update(after[0], { hide: store.place(after[0]).hide })).toBe(true);
	});

	test("page started again when the language or the drawing of its tab changes, not for its other settings", () => {
		const page = { look: { "sctd-lang": "fr" }, opacity: 45, hide: [], placing: false };
		expect(startedWith({ ...page, opacity: 100, hide: ["title"] })).toBe(startedWith(page));
		expect(startedWith({ ...page, look: { "sctd-lang": "en" } })).not.toBe(startedWith(page));
		expect(startedWith({ ...page, shown: { view: "tab-character", section: "vitals" } })).not.toBe(startedWith(page));
	});
});

describe("overlay window", () => {
	test("same display options on both sides", () => expect(PAGE_KEYS).toEqual([...LOOK_KEYS]));
	test("OBS address: complete, a plugin's page as it is", () => {
		expect(obsUrl({ url: "/?overlay=view%3Amain&t=k" }, "http://127.0.0.1:8743")).toBe("http://127.0.0.1:8743/?overlay=view%3Amain&t=k");
		expect(obsUrl(overlaySources("en", [], [droid]).at(-1), "http://127.0.0.1:8743")).toBe("http://127.0.0.1:8815/stream.html");
	});
	test("next step: get the program, start it, place", () => {
		expect([{ installed: false, running: false }, { installed: true, running: false }, { installed: false, running: true }].map((program) => programStep({ program }))).toEqual(["missing", "start", "place"]);
	});
});

describe("OverlayStore", () => {
	const [ship] = overlaySources("en", [], []);
	test("read back after a restart; damaged entries and files are ignored", () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sc-ovl-"));
		const file = path.join(dir, "overlays.json");
		const a = new OverlayStore(file);
		expect(a.update(ship, { on: true, x: 1, y: 2 })).toBe(true);
		expect(a.setLook({ "sctd-lang": "fr", other: "x", "sctd-theme": 3 })).toBe(true);
		const b = new OverlayStore(file);
		expect(b.place(ship)).toEqual({ on: true, x: 1, y: 2, width: 520, opacity: 45, captured: true, hide: [] });
		expect(b.look).toEqual({ "sctd-lang": "fr" });
		fs.writeFileSync(file, JSON.stringify({ places: { "instrument:ship": { on: true, width: -1, opacity: 45 } } }));
		expect(new OverlayStore(file).place(ship).on).toBe(false);
		fs.writeFileSync(file, "{");
		expect(new OverlayStore(file).place(ship).on).toBe(false);
		fs.rmSync(dir, { recursive: true, force: true });
	});

	test("the program counts as running for a few seconds after each sign of life", () => {
		let now = 1000;
		const s = new OverlayStore(undefined, () => now);
		expect(s.running).toBe(false);
		s.seen();
		now += PROGRAM_TIMEOUT_MS - 1;
		expect(s.running).toBe(true);
		now += 1;
		expect(s.running).toBe(false);
	});
});

describe("overlay program", () => {
	test("started only when its folder is there, without the variable that turns Electron into Node.js", () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sc-ovl-"));
		const calls: { file: string; env: NodeJS.ProcessEnv }[] = [];
		const run = ((file: string, _args: string[], o: { env: NodeJS.ProcessEnv }) => (calls.push({ file, env: o.env }), { on() {}, unref() {} })) as never;
		expect(overlayProgram(undefined).installed()).toBe(false);
		const p = overlayProgram(dir, undefined, run);
		expect([p.installed(), p.start(), calls.length]).toEqual([false, false, 0]);
		fs.writeFileSync(path.join(dir, OVERLAY_EXE), "");
		process.env.ELECTRON_RUN_AS_NODE = "1";
		expect(p.start()).toBe(true);
		delete process.env.ELECTRON_RUN_AS_NODE;
		expect(calls[0].file).toBe(path.join(dir, OVERLAY_EXE));
		expect(calls[0].env).not.toHaveProperty("ELECTRON_RUN_AS_NODE");
		// It closes with this process.
		expect(calls[0].env.SCTD_APP_PID).toBe(String(process.pid));
		fs.rmSync(dir, { recursive: true, force: true });
	});
});

test("a two-thirds section has its own overlay width", () => {
	const wide = [{ ...views[0], sections: [{ ...views[0].sections[0], width: "two_thirds" as const }] }];
	expect(overlaySources("en", wide, []).find((s) => s.id === "view:main:s1")?.width).toBe(700);
});
