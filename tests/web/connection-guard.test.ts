import { afterEach, describe, expect, test, vi } from "vitest";
// @ts-expect-error page JS module, no types
import { pauseWhenHidden, tokenRefused, watchSlowRequests } from "../../src/web/static/connection-guard.js";

afterEach(() => vi.useRealTimers());

/** Minimal document: visibility state plus the visibilitychange event. */
function fakeDoc() {
	const doc = Object.assign(new EventTarget(), { visibilityState: "visible" as "visible" | "hidden" });
	const set = (v: "visible" | "hidden") => {
		doc.visibilityState = v;
		doc.dispatchEvent(new Event("visibilitychange"));
	};
	return { doc, set };
}

describe("hidden tab frees its live connection", () => {
	test("hidden longer than the delay: paused; visible again: resumed", () => {
		vi.useFakeTimers();
		const { doc, set } = fakeDoc();
		const calls: string[] = [];
		pauseWhenHidden({ doc, delayMs: 10_000, onPause: () => calls.push("pause"), onResume: () => calls.push("resume") });
		set("hidden");
		vi.advanceTimersByTime(9_999);
		expect(calls).toEqual([]);
		vi.advanceTimersByTime(1);
		expect(calls).toEqual(["pause"]);
		set("visible");
		expect(calls).toEqual(["pause", "resume"]);
	});

	test("quick switch away and back: nothing closed, nothing reopened", () => {
		vi.useFakeTimers();
		const { doc, set } = fakeDoc();
		const calls: string[] = [];
		pauseWhenHidden({ doc, delayMs: 10_000, onPause: () => calls.push("pause"), onResume: () => calls.push("resume") });
		set("hidden");
		vi.advanceTimersByTime(3_000);
		set("visible");
		vi.advanceTimersByTime(60_000);
		expect(calls).toEqual([]);
	});

	test("stop: no more pause after it", () => {
		vi.useFakeTimers();
		const { doc, set } = fakeDoc();
		const calls: string[] = [];
		const stop = pauseWhenHidden({ doc, delayMs: 1_000, onPause: () => calls.push("pause"), onResume: () => calls.push("resume") });
		set("hidden");
		stop();
		vi.advanceTimersByTime(5_000);
		expect(calls).toEqual([]);
	});
});

describe("request that hangs: message, then gone when it answers", () => {
	function fakeWin() {
		const pending: (() => void)[] = [];
		const win = {
			location: { origin: "http://127.0.0.1:8743" },
			fetch: vi.fn((_url: string) => new Promise<Response>((resolve) => pending.push(() => resolve(new Response("{}"))))),
		};
		return { win, answerAll: () => pending.splice(0).forEach((f) => f()) };
	}

	test("API request slower than the limit: onSlow once; all answered: onRecovered", async () => {
		vi.useFakeTimers();
		const { win, answerAll } = fakeWin();
		const calls: string[] = [];
		watchSlowRequests({ win, slowMs: 6_000, onSlow: () => calls.push("slow"), onRecovered: () => calls.push("ok") });
		const a = win.fetch("/api/v1/status");
		const b = win.fetch("/api/v1/actions");
		vi.advanceTimersByTime(6_000);
		expect(calls).toEqual(["slow"]);
		answerAll();
		await Promise.all([a, b]);
		expect(calls).toEqual(["slow", "ok"]);
	});

	test("fast request: no message", async () => {
		vi.useFakeTimers();
		const { win, answerAll } = fakeWin();
		const calls: string[] = [];
		watchSlowRequests({ win, slowMs: 6_000, onSlow: () => calls.push("slow"), onRecovered: () => calls.push("ok") });
		const a = win.fetch("/api/v1/status");
		answerAll();
		await a;
		vi.advanceTimersByTime(10_000);
		expect(calls).toEqual([]);
	});

	test("other sites are not watched (update check on GitHub)", async () => {
		vi.useFakeTimers();
		const { win } = fakeWin();
		const calls: string[] = [];
		watchSlowRequests({ win, slowMs: 6_000, onSlow: () => calls.push("slow"), onRecovered: () => calls.push("ok") });
		win.fetch("https://api.github.com/repos/x/y/releases");
		vi.advanceTimersByTime(10_000);
		expect(calls).toEqual([]);
	});

	test("failed request also clears the message", async () => {
		vi.useFakeTimers();
		let fail!: (e: Error) => void;
		const win = { location: { origin: "http://127.0.0.1:8743" }, fetch: vi.fn((_url: string) => new Promise<Response>((_r, reject) => (fail = reject))) };
		const calls: string[] = [];
		watchSlowRequests({ win, slowMs: 6_000, onSlow: () => calls.push("slow"), onRecovered: () => calls.push("ok") });
		const a = win.fetch("/api/v1/status").catch(() => undefined);
		vi.advanceTimersByTime(6_000);
		fail(new Error("offline"));
		await a;
		expect(calls).toEqual(["slow", "ok"]);
	});
});

describe("tokenRefused", () => {
	const reply = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });

	test("401: the token is unknown (device removed on the PC)", async () => {
		expect(await tokenRefused(reply(401, { error: "unauthorized" }))).toBe(true);
	});

	test("403 pc_only: the admin token used off the PC (old link of a tablet)", async () => {
		expect(await tokenRefused(reply(403, { error: "forbidden", reason: "pc_only" }))).toBe(true);
	});

	test("another 403, a game failure or success: not a refused token, the body stays readable", async () => {
		const level = reply(403, { error: "forbidden", reason: "level" });
		expect(await tokenRefused(level)).toBe(false);
		expect(await level.json()).toEqual({ error: "forbidden", reason: "level" });
		expect(await tokenRefused(reply(403))).toBe(false);
		expect(await tokenRefused(reply(502, { reason: "FAILED" }))).toBe(false);
		expect(await tokenRefused(reply(200, {}))).toBe(false);
	});
});
