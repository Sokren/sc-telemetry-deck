import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { RELOAD_MS, autoReload, SETTINGS_TAB, barTab, hostMessage, iconHref, iconOk, iconStale, isLocalPage, openTicket, pageContent, pluginTabId, pluginTabs, renewTarget, settingsPages, settingsTarget, ticketNeedsRenewal } from "../../src/web/static/plugin-tabs.js";

const page = (over: Record<string, unknown> = {}) => ({ id: "board", name: "Board", state: "running", port: 18791, ...over });

describe("plugin tabs: one 🧩 tab per accepted plugin page", () => {
	test("tab name given by the app (🧩 + plugin name), in the plugins' order", () => {
		expect(pluginTabs([page(), page({ id: "radio", name: "Radio" })])).toEqual([
			{ tab: "plugin:board", label: "🧩 Board", name: "Board" },
			{ tab: "plugin:radio", label: "🧩 Radio", name: "Radio" },
		]);
		expect(pluginTabId("plugin:board")).toBe("board");
		expect(pluginTabId("view:main")).toBeNull();
	});

	test("settings pages share one tab, last; none: no such tab", () => {
		const pages = [page({ id: "room", name: "Room", tab: "settings" }), page({ tab: "own" }), page({ id: "droid", name: "Droid", tab: "settings" })];
		expect(pluginTabs(pages, "Plugin settings").map((p: { tab: string; label: string }) => [p.tab, p.label])).toEqual([
			["plugin:board", "🧩 Board"],
			[SETTINGS_TAB, "🧩 Plugin settings"],
		]);
		expect(settingsPages(pages).map((p: { id: string }) => p.id)).toEqual(["room", "droid"]);
		expect(pluginTabs([page({ tab: "own" })], "Plugin settings")).toHaveLength(1);
		expect(pluginTabId(SETTINGS_TAB)).toBeNull();
		// The bar marks the shared tab for a settings page, the tab itself otherwise.
		expect(barTab("plugin:droid", pages)).toBe(SETTINGS_TAB);
		expect(barTab("plugin:board", pages)).toBe("plugin:board");
		expect(barTab("ship", pages)).toBe("ship");
		// Opened: the last one used, or the first one when it is gone.
		expect(settingsTarget(pages, "droid")).toBe("plugin:droid");
		expect(settingsTarget(pages, "gone")).toBe("plugin:room");
		expect(settingsTarget([page()], "droid")).toBeNull();
	});

	test("the page on this PC only: 127.0.0.1 or localhost", () => {
		expect(isLocalPage("127.0.0.1")).toBe(true);
		expect(isLocalPage("localhost")).toBe(true);
		expect(isLocalPage("192.168.1.20")).toBe(false);
	});
});

describe("plugin tab content", () => {
	const relayAllowed = true;
	test("running, on the PC: the page through the app's relay too (same path, same errors), never a direct frame", () => {
		expect(pageContent(page(), { local: true, relayAllowed })).toEqual({ kind: "relay" });
	});

	test("on a tablet or phone without the relay accepted: « PC only »", () => {
		expect(pageContent(page(), { local: false, relayAllowed })).toEqual({ kind: "pc_only" });
	});

	test("on a tablet or phone with the relay accepted: the page through the app; its state when not running", () => {
		expect(pageContent(page({ relay: true }), { local: false, relayAllowed })).toEqual({ kind: "relay" });
		expect(pageContent(page({ relay: true, state: "stopped" }), { local: false, relayAllowed })).toEqual({ kind: "state", state: "stopped" });
	});

	test("not running: its state instead of the frame", () => {
		expect(pageContent(page({ state: "stopped" }), { local: true, relayAllowed })).toEqual({ kind: "state", state: "stopped" });
		expect(pageContent(page({ state: "failed" }), { local: true, relayAllowed })).toEqual({ kind: "state", state: "failed" });
		expect(pageContent(page({ state: "changed" }), { local: true, relayAllowed })).toEqual({ kind: "state", state: "changed" });
	});

	test("first page accepted after the app page loaded (its frame rule had none): reload the app page", () => {
		expect(pageContent(page(), { local: true, relayAllowed: false })).toEqual({ kind: "reload" });
		expect(pageContent(page({ relay: true }), { local: false, relayAllowed: false })).toEqual({ kind: "reload" });
	});
});

describe("first plugin page accepted: the app page reloads itself", () => {
	const now = 1_000_000_000;
	test("its tab open, no window over it, no recent reload: yes", () => {
		expect(autoReload({ windowOpen: false, last: 0, now })).toBe(true);
		expect(autoReload({ windowOpen: false, last: now - RELOAD_MS, now })).toBe(true);
	});
	test("a window is open, or it was just reloaded: no (the button stays)", () => {
		expect(autoReload({ windowOpen: true, last: 0, now })).toBe(false);
		expect(autoReload({ windowOpen: false, last: now - 1000, now })).toBe(false);
	});
});

describe("relayed page: a new ticket before the hour runs out", () => {
	test("renewed when less than 5 minutes are left (the frame reloads with the new one)", () => {
		const at = Date.parse("2026-11-29T10:00:00Z");
		expect(ticketNeedsRenewal("2026-11-29T10:30:00Z", at)).toBe(false);
		expect(ticketNeedsRenewal("2026-11-29T10:05:01Z", at)).toBe(false);
		expect(ticketNeedsRenewal("2026-11-29T10:04:59Z", at)).toBe(true);
		expect(ticketNeedsRenewal("2026-11-29T09:59:00Z", at)).toBe(true);
		expect(ticketNeedsRenewal("not a date", at)).toBe(true);
	});
});

describe("plugin pages: the app's language and theme sent to the frame (sct.host)", () => {
	const vars: Record<string, string> = {
		"--bg": "#0A0D11",
		"--panel": " #151a20 ",
		"--card": "#abc",
		"--line": "rgb(42, 48, 56)",
		"--text": "#e6eaef",
		"--muted": "#9aa4b2",
		"--accent": "#e2b84a",
		"--ok": "var(--x)",
		"--warn": "rgba(239, 159, 39, 0.5)",
		"--bad": "",
	};
	const style = (scheme: string) => ({ getPropertyValue: (k: string) => (k === "color-scheme" ? scheme : (vars[k] ?? "")) });

	test("lang, light / dark scheme, and the colors as lowercase #rrggbb; any other value left out", () => {
		expect(hostMessage("fr", style("dark"))).toEqual({
			type: "sct.host",
			lang: "fr",
			theme: {
				scheme: "dark",
				colors: { bg: "#0a0d11", panel: "#151a20", card: "#aabbcc", line: "#2a3038", text: "#e6eaef", muted: "#9aa4b2", accent: "#e2b84a" },
			},
		});
		expect(hostMessage("en", style(" light ")).theme.scheme).toBe("light");
		expect(hostMessage("en", style("")).theme.scheme).toBe("dark");
	});
});

describe("plugin pages: renewal asked by the page (sct.renew)", () => {
	test("only from one of the app's plugin frames, at most once every 10 s per plugin", () => {
		const a = {};
		const b = {};
		const frames = new Map([
			["board", { contentWindow: a }],
			["radio", { contentWindow: b }],
		]);
		const last = new Map<string, number>();
		expect(renewTarget(frames, last, { source: a, data: { type: "sct.renew" } }, 100_000)).toBe("board");
		expect(renewTarget(frames, last, { source: a, data: { type: "sct.renew" } }, 105_000)).toBeNull();
		expect(renewTarget(frames, last, { source: b, data: { type: "sct.renew" } }, 105_000)).toBe("radio");
		expect(renewTarget(frames, last, { source: a, data: { type: "sct.renew" } }, 110_000)).toBe("board");
		// Another window, another message type, nothing.
		expect(renewTarget(frames, last, { source: {}, data: { type: "sct.renew" } }, 200_000)).toBeNull();
		expect(renewTarget(frames, last, { source: a, data: { type: "other" } }, 200_000)).toBeNull();
		expect(renewTarget(frames, last, { source: a, data: "sct.renew" }, 200_000)).toBeNull();
	});
});

describe("plugin tabs: the page's own icon (favicon) when it has one", () => {
	const base = "/plugin-pages/board/abc123/";

	test("<link rel=icon> of its page, kept under the relay address", () => {
		expect(iconHref('<head><link rel="icon" href="img/logo.svg"></head>', base)).toBe("/plugin-pages/board/abc123/img/logo.svg");
		expect(iconHref("<link href='/fav.png' rel='shortcut icon'>", base)).toBe("/plugin-pages/board/abc123/fav.png");
		expect(iconHref('<link rel="apple-touch-icon" href="t.png"><link rel="icon" href="i.png">', base)).toBe("/plugin-pages/board/abc123/i.png");
	});

	test("no link, or one leaving the relay (other site, data:, ..): favicon.ico of the page", () => {
		expect(iconHref("<html><title>x</title></html>", base)).toBe("/plugin-pages/board/abc123/favicon.ico");
		expect(iconHref('<link rel="icon" href="https://evil.example/x.png">', base)).toBe("/plugin-pages/board/abc123/favicon.ico");
		expect(iconHref('<link rel="icon" href="data:image/png;base64,AAAA">', base)).toBe("/plugin-pages/board/abc123/favicon.ico");
		expect(iconHref('<link rel="icon" href="../../other/x.png">', base)).toBe("/plugin-pages/board/abc123/favicon.ico");
	});

	test("only a small image is shown", () => {
		expect(iconOk("image/png", 2000)).toBe(true);
		expect(iconOk("image/svg+xml", 5000)).toBe(true);
		expect(iconOk("image/x-icon", 1000)).toBe(true);
		expect(iconOk("text/html", 500)).toBe(false);
		expect(iconOk("image/png", 300_000)).toBe(false);
		expect(iconOk("image/png", 0)).toBe(false);
	});
});

describe("plugin tabs: the icon is looked up again after a restart", () => {
	test("forgotten when the plugin stops or its page port changes (an update may bring an icon)", () => {
		const held = { port: 32785, url: null };
		expect(iconStale(held, page({ port: 32785 }))).toBe(false);
		expect(iconStale(held, page({ port: 32900 }))).toBe(true);
		expect(iconStale(held, page({ port: 32785, state: "stopped" }))).toBe(true);
		expect(iconStale(undefined, page())).toBe(false);
	});
});

describe("ticket checked before the frame is made", () => {
	const setup = (statuses: number[], tickets: (string | null)[] = ["old", "new", "newer"]) => {
		let held: string | null = null;
		const opened: string[] = [];
		const run = () =>
			openTicket({
				ticket: async () => (held ??= tickets.shift() ?? null),
				forget: () => {
					held = null;
				},
				open: async (ticket: string) => {
					opened.push(ticket);
					return statuses.shift() ?? 0;
				},
			});
		return { run, opened };
	};

	test("still good: used as it is", async () => {
		const { run, opened } = setup([200]);
		expect(await run()).toBe("old");
		expect(opened).toEqual(["old"]);
	});

	test("ended (the app restarted): a new one, without a click", async () => {
		const { run, opened } = setup([404, 200]);
		expect(await run()).toBe("new");
		expect(opened).toEqual(["old", "new"]);
	});

	test("still refused with a new ticket: stops there", async () => {
		const { run, opened } = setup([404, 404]);
		expect(await run()).toBeNull();
		expect(opened).toEqual(["old", "new"]);
	});

	test("the plugin does not answer: no frame, and a later try can work", async () => {
		const { run, opened } = setup([502, 200]);
		expect(await run()).toBeNull();
		expect(opened).toEqual(["old"]);
		expect(await run()).toBe("new");
	});

	test("no ticket: nothing opened", async () => {
		const { run, opened } = setup([], [null]);
		expect(await run()).toBeNull();
		expect(opened).toEqual([]);
	});
});
