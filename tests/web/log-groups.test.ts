import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { attentionOf, groupCalls } from "../../src/web/static/log-groups.js";

const call = (at: string, path: string, status = 200, more = {}) => ({ at, method: "GET", path, status, ...more });

describe("groupCalls", () => {
	test("empty log", () => expect(groupCalls([])).toEqual([]));

	test("identical calls take one line, even with others in between, most recent first", () => {
		const a1 = call("1", "/a");
		const b = call("2", "/b");
		const a2 = call("3", "/a");
		const c = call("4", "/c");
		expect(groupCalls([a1, b, a2, c])).toEqual([
			{ last: c, first: "4", count: 1 },
			{ last: a2, first: "1", count: 2 },
			{ last: b, first: "2", count: 1 },
		]);
	});

	test("another status, method, way in or a sensitive call stays apart", () => {
		const log = [call("1", "/a"), call("2", "/a", 404), call("3", "/a", 200, { method: "POST" }), call("4", "/a", 200, { via: "http" }), call("5", "/a", 200, { via: "https" }), call("6", "/a", 200, { sensitive: true })];
		expect(groupCalls(log)).toHaveLength(6);
	});

	test("the log it is given is left as is", () => {
		const log = [call("1", "/a"), call("2", "/a")];
		groupCalls(log);
		expect(log.map((e) => e.at)).toEqual(["1", "2"]);
	});
});

describe("attentionOf", () => {
	const of = (status: number, path = "/api/v1/vitals") => attentionOf({ path, status });

	test("normal answers stay quiet, a 404 without game data included", () => {
		for (const s of [200, 201, 204, 404, 409, 422]) expect(of(s)).toBeNull();
	});

	test("refusals and errors are red, each with its reason", () => {
		expect(of(400)).toEqual({ level: "bad", key: "accessWhyInvalid" });
		expect(of(401)).toEqual({ level: "bad", key: "accessWhyRefused" });
		expect(of(403)).toEqual({ level: "bad", key: "accessWhyRefused" });
		expect(of(503)).toEqual({ level: "bad", key: "accessWhyError" });
	});

	test("a plugin that cannot be reached is orange", () => {
		expect(of(404, "/api/v1/plugins/{id}/call/{command}")).toEqual({ level: "warn", key: "accessWhyPlugin" });
		expect(of(404, "/api/v1/plugins/{id}")).toBeNull();
	});
});
