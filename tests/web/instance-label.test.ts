import { afterEach, describe, expect, test } from "vitest";
import { instanceLabel } from "../../src/web/server-core.js";
import { startTestServer, validateResponse, type TestServer } from "./harness.js";

let s: TestServer | undefined;
afterEach(async () => {
	await s?.close();
	s = undefined;
});

describe("instance label (SCTD_LABEL): tells a test copy of the app from the usual one", () => {
	test("read from SCTD_LABEL: trimmed, 20 characters at most, no control characters; empty = none", () => {
		expect(instanceLabel({ SCTD_LABEL: "  TEST  " })).toBe("TEST");
		expect(instanceLabel({ SCTD_LABEL: "x".repeat(30) })).toBe("x".repeat(20));
		expect(instanceLabel({ SCTD_LABEL: "a\nb\u0007c" })).toBe("abc");
		expect(instanceLabel({ SCTD_LABEL: "   " })).toBeUndefined();
		expect(instanceLabel({})).toBeUndefined();
	});

	test("sent in /api/v1/status when set, absent otherwise", async () => {
		s = await startTestServer({ extra: { label: "TEST" } });
		const r = await s.call("GET", "/api/v1/status");
		validateResponse("/api/v1/status", "GET", 200, r.body);
		expect(r.body.label).toBe("TEST");
		await s.close();
		s = await startTestServer();
		expect((await s.call("GET", "/api/v1/status")).body.label).toBeUndefined();
	});
});
