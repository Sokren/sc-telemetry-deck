// SPDX-License-Identifier: MPL-2.0
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { flattenSchema } from "../../src/game/schema-fields.js";
import { loadSchema } from "../../src/game/schema.js";
import { readRawValue } from "../../src/web/raw-values.js";
import { startTestServer, validateResponse, type TestServer } from "./harness.js";

const fields = flattenSchema(loadSchema("schema/sc_extrait.desc"));
const T = 1_000_000;
const sec = (name: string, value: Record<string, unknown>, at = T - 100) => ({ name, value, at });

describe("readRawValue", () => {
	test("a present value", () => {
		expect(readRawValue([sec("actor", { vitals: { health: { current: 72, max: 100 } } })], fields, "actor.vitals.health", T)).toEqual({
			state: "ok",
			value: { current: 72, max: 100 },
		});
	});

	test("a message gets the defaults of its plain fields: a gauge at 0 still has its current value", () => {
		expect(readRawValue([sec("actor", { vitals: { health: { max: 100 } } })], fields, "actor.vitals.health", T)).toEqual({
			state: "ok",
			value: { current: 0, max: 100 },
		});
	});

	test("proto3 default when the section is there but the field is not sent", () => {
		expect(readRawValue([sec("vehicle", { state: {} })], fields, "vehicle.state.lights_enabled", T)).toEqual({ state: "ok", value: false });
	});

	test("missing when the section is absent or stale", () => {
		expect(readRawValue([], fields, "vehicle.state.lights_enabled", T).state).toBe("missing");
		expect(readRawValue([sec("vehicle", { state: {} }, T - 3000)], fields, "vehicle.state.lights_enabled", T).state).toBe("missing");
	});

	test("missing when a parent message is not sent", () => {
		expect(readRawValue([sec("vehicle", {})], fields, "vehicle.state.lights_enabled", T).state).toBe("missing");
	});

	test("missing for an optional field not sent", () => {
		expect(readRawValue([sec("vehicle", { state: { flight: { state: {} } } })], fields, "vehicle.state.flight.state.gear", T).state).toBe("missing");
	});

	test("unknown for a path not in the schema or a repeated field", () => {
		expect(readRawValue([sec("actor", {})], fields, "actor.vitals.stamina", T).state).toBe("unknown");
		expect(readRawValue([sec("vehicle", {})], fields, "vehicle.state.shields.faces", T).state).toBe("unknown");
	});
});

describe("GET /api/v1/raw", () => {
	let s: TestServer;
	let charOnly = "";
	beforeAll(async () => {
		s = await startTestServer({ game: null });
		const c = await s.call("POST", "/api/v1/access/tokens", { body: { name: "Raw", level: "read", lan: false } });
		s.access.list().find((t) => t.id === c.body.token.id)!.rights = { "read.telemetry": true, "read.character": true };
		charOnly = c.body.secret;
	});
	afterAll(() => s.close());

	test("returns one value per path", async () => {
		const r = await s.call("GET", "/api/v1/raw?path=actor.vitals.health&path=actor.vitals.stamina");
		expect(r.status).toBe(200);
		validateResponse("/api/v1/raw", "GET", 200, r.body);
		expect(r.body).toEqual({ values: { "actor.vitals.health": { state: "missing" }, "actor.vitals.stamina": { state: "unknown" } } });
	});

	test("rejects bad paths and too many paths", async () => {
		for (const q of ["", "path=a..b", "path=../x", "path=Actor.x", Array.from({ length: 41 }, (_, i) => `path=a.b${i}`).join("&")]) {
			const r = await s.call("GET", `/api/v1/raw?${q}`);
			expect(r.status, q.slice(0, 30)).toBe(400);
			expect(r.body).toEqual({ error: "bad_path" });
		}
	});

	test("a view with a raw item is saved and matches the contract", async () => {
		const item = { id: "r1", kind: "raw", ref: "actor.vitals.health", size: 1, label: "Santé", raw: { unit: "%", display: "gauge", max: "field" } };
		const c = await s.call("POST", "/api/v1/views", { body: { name: "Brut", sections: [{ id: "s", title: "S", width: "full", items: [item] }] } });
		expect(c.status).toBe(201);
		validateResponse("/api/v1/views", "POST", 201, c.body);
		expect(JSON.stringify(c.body)).toContain('"kind":"raw"');
	});

	test("a section needs its own read right, as for /telemetry/{section}", async () => {
		const headers = { authorization: `Bearer ${charOnly}` };
		expect((await fetch(`${s.url}/api/v1/raw?path=actor.vitals.health`, { headers })).status).toBe(200);
		const ship = await fetch(`${s.url}/api/v1/raw?path=actor.vitals.health&path=vehicle.state.lights_enabled`, { headers });
		expect(ship.status).toBe(403);
		expect(await ship.json()).toEqual({ error: "forbidden", reason: "level" });
	});
});
