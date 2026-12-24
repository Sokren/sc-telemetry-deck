// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { pickSchema, SchemaStore, type SchemaMeta } from "../../src/web/schema-store.js";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "sctd-store-"));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

const builtinDesc = "schema/sc_extrait.desc";
const builtinInfo = "schema/schema-info.json";
const builtinBytes = fs.readFileSync(builtinDesc);
const meta = (o: Partial<SchemaMeta> = {}): SchemaMeta => ({
	channel: "PTU",
	changelist: 99000000,
	version: "5.0.203.55743",
	scannedAt: "2026-12-08T07:00:00.000Z",
	exeSize: 190_000_000,
	exeMtime: "2026-12-04T21:06:00.000Z",
	added: [],
	...o,
});

let dir: string;
let store: SchemaStore;
const logs: string[] = [];
const o = (extra: { overrideDesc?: string } = {}) => ({ builtinDesc, builtinInfo, store, log: (m: string) => logs.push(m), ...extra });
beforeEach(() => {
	dir = fs.mkdtempSync(path.join(root, "s-"));
	store = new SchemaStore(dir);
	logs.length = 0;
});

describe("pickSchema", () => {
	it("built-in when nothing was scanned", () => {
		expect(pickSchema(o())).toMatchObject({ source: "builtin", path: builtinDesc, builtin: JSON.parse(fs.readFileSync("schema/schema-info.json", "utf-8")) });
		expect(pickSchema(o()).notice).toBeUndefined();
	});
	it("a scanned schema wins over the built-in one", () => {
		store.save(builtinBytes, meta());
		expect(pickSchema(o())).toMatchObject({ source: "scanned", path: path.join(dir, "current.desc"), meta: { changelist: 99000000 } });
	});
	it("a scanned schema older than the app is ignored", () => {
		store.save(builtinBytes, meta({ changelist: 13000000 }));
		expect(pickSchema(o())).toMatchObject({ source: "builtin", notice: "older_than_app" });
	});
	it("a damaged current file falls back to previous, then to the built-in one", () => {
		store.save(builtinBytes, meta({ changelist: 98000000 }));
		store.save(builtinBytes, meta({ changelist: 99000000 }));
		fs.writeFileSync(path.join(dir, "current.desc"), "garbage");
		expect(pickSchema(o())).toMatchObject({ source: "scanned", meta: { changelist: 98000000 }, notice: "fallback" });
		fs.rmSync(path.join(dir, "previous.desc"));
		expect(pickSchema(o())).toMatchObject({ source: "builtin", notice: "fallback" });
		expect(logs.length).toBeGreaterThan(0);
	});
	it("a schema without the game service is rejected", () => {
		store.save(new Uint8Array([10, 3, 97, 98, 99]), meta());
		expect(pickSchema(o())).toMatchObject({ source: "builtin", notice: "fallback" });
	});
	it("the file next to the exe wins over everything", () => {
		store.save(builtinBytes, meta());
		expect(pickSchema(o({ overrideDesc: builtinDesc }))).toMatchObject({ source: "override", path: builtinDesc, notice: "override" });
	});
});

describe("SchemaStore", () => {
	it("save keeps the former current as previous", () => {
		store.save(builtinBytes, meta({ changelist: 1 }));
		store.save(builtinBytes, meta({ changelist: 2 }));
		expect(store.current()?.meta.changelist).toBe(2);
		expect(store.previous()?.meta.changelist).toBe(1);
	});
	it("revert to previous swaps the two", () => {
		store.save(builtinBytes, meta({ changelist: 1 }));
		store.save(builtinBytes, meta({ changelist: 2 }));
		store.revertPrevious();
		expect(store.current()?.meta.changelist).toBe(1);
		expect(store.previous()?.meta.changelist).toBe(2);
	});
	it("revert to built-in keeps the scanned one as previous", () => {
		store.save(builtinBytes, meta({ changelist: 2 }));
		store.revertBuiltin();
		expect(store.current()).toBeNull();
		expect(store.previous()?.meta.changelist).toBe(2);
	});
	it("after « back to the built-in schema » the next start uses the built-in one, not the previous", () => {
		store.save(builtinBytes, meta({ changelist: 99000000 }));
		store.revertBuiltin();
		expect(pickSchema(o())).toMatchObject({ source: "builtin" });
		expect(pickSchema(o()).notice).toBeUndefined();
		// Back to previous again: the scanned schema comes back.
		store.revertPrevious();
		expect(pickSchema(o())).toMatchObject({ source: "scanned", meta: { changelist: 99000000 } });
		expect(store.previous()).toBeNull();
	});
	it("nothing stored: no current, no previous", () => {
		expect(store.current()).toBeNull();
		expect(store.previous()).toBeNull();
		expect(fs.existsSync(dir)).toBe(true);
	});
});
