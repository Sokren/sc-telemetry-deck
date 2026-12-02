import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { startTestServer, validateResponse, type TestServer } from "./harness.js";

let dir: string;
let srv: TestServer;
let local = true;

beforeEach(async () => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "sc-rrapi-"));
	local = true;
	srv = await startTestServer({
		game: null,
		extra: { isLocal: () => local, plugins: { dir, finder: { node: () => process.execPath, python: () => undefined }, openFolder: () => {} } },
	});
});
afterEach(async () => {
	await srv.close();
	fs.rmSync(dir, { recursive: true, force: true });
});

const waitFor = async (cond: () => Promise<boolean>, ms = 8000) => {
	const end = Date.now() + ms;
	while (!(await cond())) {
		if (Date.now() > end) throw new Error("timeout");
		await new Promise((r) => setTimeout(r, 30));
	}
};
const views = { read: false, edit: false, create: false };

/**
 * Plugin that reads its own event stream (prints `access` (its rev) and `rights.answer`), then asks for `ask` when told to by a file
 * in its data folder (so the test decides when).
 */
const SCRIPT = `
const U = process.env.SC_TELEMETRY_URL, H = { authorization: "Bearer " + process.env.SC_TELEMETRY_TOKEN };
async function listen() {
	for (;;) {
		try {
			const r = await fetch(U + "/api/v1/events", { headers: H });
			const rd = r.body.getReader(); const dec = new TextDecoder(); let buf = "";
			for (;;) {
				const { value, done } = await rd.read(); if (done) break;
				buf += dec.decode(value, { stream: true }); let i;
				while ((i = buf.indexOf("\\n\\n")) >= 0) {
					const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
					const ev = (chunk.match(/^event: (.*)$/m) || [])[1]; const data = (chunk.match(/^data: (.*)$/m) || [])[1];
					if (ev === "rights.answer" || ev === "access") console.log("EV " + ev + " " + data);
				}
			}
		} catch {}
		await new Promise((r) => setTimeout(r, 100));
	}
}
listen();
const ask = async (body) => {
	const q = await fetch(U + "/api/v1/plugins/self/rights-request", { method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify(body) });
	console.log("ASK " + q.status + " " + await q.text());
};
setTimeout(() => ask({ rights: ["actions.spaceship_power"], reason: "To cut the weapons." }), 400);
setInterval(() => {}, 1000);
`;

async function start(id = "p") {
	fs.mkdirSync(path.join(dir, id), { recursive: true });
	fs.writeFileSync(
		path.join(dir, id, "plugin.json"),
		JSON.stringify({ name: id, version: "1.0.0", run: { exec: "node", args: ["main.mjs"] }, access: "pilot", rights: ["read.status", "read.events", "actions.spaceship_power", "actions.protected"] }),
	);
	fs.writeFileSync(path.join(dir, id, "main.mjs"), SCRIPT);
	const p = (await srv.call("POST", "/api/v1/plugins/scan")).body.plugins[0];
	const on = await srv.call("POST", `/api/v1/plugins/${id}/enable`, { body: { hash: p.hash, level: "read", views, rights: { "read.status": true, "read.events": true } } });
	expect(on.status).toBe(200);
	validateResponse("/api/v1/plugins/{id}/enable", "POST", 200, on.body);
	expect(on.body.askedBefore).toEqual({ access: "pilot", rights: ["read.status", "read.events", "actions.spaceship_power", "actions.protected"], external: [] });
}
const output = async (id = "p") => ((await srv.call("GET", `/api/v1/plugins/${id}/log`)).body.output as { text: string }[]).map((l) => l.text);

describe("plugin rights request over HTTP", () => {
	test("asked by the plugin, seen in the list, granted on the PC, heard on its stream, new rev", async () => {
		await start();
		await waitFor(async () => (await output()).some((l) => l.startsWith("ASK ")));
		expect(await output()).toContain('ASK 202 {"request":"pending"}');
		const list = await srv.call("GET", "/api/v1/plugins");
		validateResponse("/api/v1/plugins", "GET", 200, list.body);
		expect(list.body.plugins[0].request).toMatchObject({ rights: ["actions.spaceship_power"], reason: "To cut the weapons." });
		const revs = (await output()).filter((l) => l.startsWith("EV access")).length;

		const yes = await srv.call("POST", "/api/v1/plugins/p/rights-answer", { body: { grant: true } });
		expect(yes.status).toBe(200);
		validateResponse("/api/v1/plugins/{id}/rights-answer", "POST", 200, yes.body);
		expect(yes.body.grant).toMatchObject({ level: "pilot", rights: { "actions.spaceship_power": true } });
		expect(yes.body.request).toBeUndefined();
		await waitFor(async () => (await output()).some((l) => l.startsWith("EV rights.answer")));
		expect(await output()).toContain('EV rights.answer {"granted":["actions.spaceship_power"],"refused":[]}');
		// Its stream reopened with the new rights: a new rev.
		await waitFor(async () => (await output()).filter((l) => l.startsWith("EV access")).length > revs);

		expect((await srv.call("POST", "/api/v1/plugins/p/rights-answer", { body: { grant: true } })).body).toEqual({ error: "no_request" });
	});

	test("refused: told on its stream; the answer route is PC only and checks its body", async () => {
		await start();
		await waitFor(async () => (await output()).some((l) => l.startsWith("ASK ")));
		expect((await srv.call("POST", "/api/v1/plugins/p/rights-answer", { body: { grant: "yes" } })).body).toEqual({ error: "invalid_answer" });
		expect((await srv.call("POST", "/api/v1/plugins/nope/rights-answer", { body: { grant: true } })).status).toBe(404);
		local = false;
		expect((await srv.call("POST", "/api/v1/plugins/p/rights-answer", { body: { grant: true } })).body).toEqual({ error: "forbidden", reason: "pc_only" });
		local = true;
		const no = await srv.call("POST", "/api/v1/plugins/p/rights-answer", { body: { grant: false, never: true } });
		expect(no.status).toBe(200);
		await waitFor(async () => (await output()).some((l) => l.startsWith("EV rights.answer")));
		expect(await output()).toContain('EV rights.answer {"granted":[],"refused":["actions.spaceship_power"]}');
	});

	test("self/rights-request: only a plugin's own token; its refusals", async () => {
		const mine = await srv.call("POST", "/api/v1/plugins/self/rights-request", { body: { rights: ["read.status"] } });
		expect(mine).toMatchObject({ status: 403, body: { error: "forbidden", reason: "level" } });
		validateResponse("/api/v1/plugins/self/rights-request", "POST", 403, mine.body);
	});
});
