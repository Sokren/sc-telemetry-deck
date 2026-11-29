import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { hostMessage, isLocalPage, pageContent, pluginTabId, pluginTabs, renewTarget, ticketNeedsRenewal } from "../../src/web/static/plugin-tabs.js";

const page = (over: Record<string, unknown> = {}) => ({ id: "board", name: "Board", state: "running", port: 18791, ...over });

describe("plugin tabs: one 🧩 tab per accepted plugin page", () => {
	test("tab name given by the app (🧩 + plugin name), in the plugins' order", () => {
		expect(pluginTabs([page(), page({ id: "radio", name: "Radio" })])).toEqual([
			{ tab: "plugin:board", label: "🧩 Board" },
			{ tab: "plugin:radio", label: "🧩 Radio" },
		]);
		expect(pluginTabId("plugin:board")).toBe("board");
		expect(pluginTabId("view:main")).toBeNull();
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
