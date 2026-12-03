import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { staticFiles } from "../../src/web/static-files.js";

let dir: string;
beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "sc-static-"));
	fs.writeFileSync(path.join(dir, "index.html"), "<!doctype html>");
	fs.writeFileSync(path.join(dir, "app.js"), "1");
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

/** Headers sent for one GET of `url`. */
function headersOf(serve: ReturnType<typeof staticFiles>, url: string): Record<string, string> {
	let headers: Record<string, string> = {};
	const res = { writeHead: (_s: number, h: Record<string, string>) => (headers = h), end: () => {} };
	serve({ method: "GET", url } as never, res as never);
	return headers;
}

describe("page: frames allowed only for the plugin pages the player accepted", () => {
	test("a page accepted: the app's own address only ('self', the relay path), never a plugin's port (PC too)", () => {
		const serve = staticFiles(dir, () => true);
		expect(headersOf(serve, "/")["content-security-policy"]).toBe("frame-src 'self'");
	});

	test("none accepted: no frame at all", () => {
		expect(headersOf(staticFiles(dir, () => false), "/index.html")["content-security-policy"]).toBe("frame-src 'none'");
		expect(headersOf(staticFiles(dir), "/index.html")["content-security-policy"]).toBe("frame-src 'none'");
	});

	test("scripts and styles: no policy header (only the page)", () => {
		expect(headersOf(staticFiles(dir, () => true), "/app.js")["content-security-policy"]).toBeUndefined();
	});
});
