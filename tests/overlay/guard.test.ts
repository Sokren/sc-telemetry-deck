import { EventEmitter } from "node:events";
import { describe, expect, test } from "vitest";
// @ts-expect-error JS module of the overlay program, no types
import { allowed, guard } from "../../overlay/guard.js";

const PAGE = "http://127.0.0.1:8815/overlay.html";

describe("what the page of an overlay may do", () => {
	test("reads its own address only", () => {
		for (const ok of [PAGE, "http://127.0.0.1:8815/state.json?x=1", "ws://127.0.0.1:8815/live", "data:image/png;base64,AA", "blob:http://127.0.0.1:8815/1-2"]) expect(allowed(ok, PAGE)).toBe(true);
		for (const no of ["https://example.com/x.js", "http://127.0.0.1:8743/api/v1/state", "http://localhost:8815/", "file:///C:/Windows/win.ini", "blob:https://example.com/1", "nope"]) expect(allowed(no, PAGE)).toBe(false);
	});

	test("no permission, download, other page nor typed key", () => {
		let ask: (c: unknown, p: string, a: (v: boolean) => void) => void = () => {};
		let check = () => true;
		let request: (d: { url: string }, a: (v: unknown) => void) => void = () => {};
		let open = () => ({ action: "allow" });
		const session = Object.assign(new EventEmitter(), {
			setPermissionRequestHandler: (f: typeof ask) => (ask = f),
			setPermissionCheckHandler: (f: typeof check) => (check = f),
			webRequest: { onBeforeRequest: (f: typeof request) => (request = f) },
		});
		const contents = Object.assign(new EventEmitter(), { session, getURL: () => PAGE, setWindowOpenHandler: (f: typeof open) => (open = f) });
		guard(contents, PAGE);
		const said: unknown[] = [];
		ask(null, "media", (v) => said.push(v));
		request({ url: "https://example.com/" }, (v) => said.push(v));
		request({ url: PAGE }, (v) => said.push(v));
		expect(said).toEqual([false, { cancel: true }, { cancel: false }]);
		expect(check()).toBe(false);
		expect(open()).toEqual({ action: "deny" });
		let stopped = 0;
		const event = { preventDefault: () => stopped++ };
		session.emit("will-download", event);
		contents.emit("will-navigate", { ...event, url: "http://127.0.0.1:8815/other.html" });
		contents.emit("before-input-event", event);
		expect(stopped).toBe(3);
		// Its own page again: that is how a new language or theme gets there.
		contents.emit("will-navigate", { ...event, url: PAGE });
		expect(stopped).toBe(3);
	});
});
