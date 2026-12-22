import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { startTestServer, validateResponse, type TestServer } from "./harness.js";

let dir: string;
let srv: TestServer;
const opened: string[] = [];

beforeEach(async () => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "sc-plgapi-"));
	opened.length = 0;
	local = true;
	srv = await startTestServer({
		game: null,
		extra: { isLocal: () => local, plugins: { dir, finder: { node: () => process.execPath, python: () => undefined }, openFolder: (d) => opened.push(d) } },
	});
});
afterEach(async () => {
	await srv.close();
	fs.rmSync(dir, { recursive: true, force: true });
});

function write(id: string, script = "setInterval(() => {}, 1000);", manifest: Record<string, unknown> = {}): void {
	fs.mkdirSync(path.join(dir, id), { recursive: true });
	fs.writeFileSync(path.join(dir, id, "plugin.json"), JSON.stringify({ name: id, version: "1.0.0", run: { exec: "node", args: ["main.mjs"] }, access: "pilot", views: ["read"], ...manifest }));
	fs.writeFileSync(path.join(dir, id, "main.mjs"), script);
}
const waitFor = async (cond: () => Promise<boolean>, ms = 8000) => {
	const end = Date.now() + ms;
	while (!(await cond())) {
		if (Date.now() > end) throw new Error("délai dépassé");
		await new Promise((r) => setTimeout(r, 30));
	}
};
const views = { read: true, edit: false, create: false };

describe("API des plugins (jeton principal, PC)", () => {
	test("liste, rescanner, activer, journal, arrêter, relancer, désactiver", async () => {
		write("overlay", `const r = await fetch(process.env.SC_TELEMETRY_URL + "/api/v1/lan", { headers: { authorization: "Bearer " + process.env.SC_TELEMETRY_TOKEN } }); console.log("LAN " + r.status); setInterval(() => {}, 1000);`);
		const list = await srv.call("GET", "/api/v1/plugins");
		expect(list.status).toBe(200);
		validateResponse("/api/v1/plugins", "GET", 200, list.body);
		expect(list.body.plugins).toEqual([]);
		const scanned = await srv.call("POST", "/api/v1/plugins/scan");
		validateResponse("/api/v1/plugins/scan", "POST", 200, scanned.body);
		const p = scanned.body.plugins[0];
		expect(p).toMatchObject({ id: "overlay", state: "new", command: "node main.mjs", protection: "node", manifest: { name: "overlay", access: "pilot" } });

		const bad = await srv.call("POST", "/api/v1/plugins/overlay/enable", { body: { hash: "0".repeat(64), level: "read", views } });
		expect(bad).toMatchObject({ status: 409, body: { error: "hash_mismatch" } });
		expect((await srv.call("POST", "/api/v1/plugins/overlay/enable", { body: { hash: p.hash, level: "pilot_full", views } })).body).toEqual({ error: "invalid_plugin_grant" });
		const on = await srv.call("POST", "/api/v1/plugins/overlay/enable", { body: { hash: p.hash, level: "read", views } });
		expect(on.status).toBe(200);
		validateResponse("/api/v1/plugins/{id}/enable", "POST", 200, on.body);
		expect(on.body).toMatchObject({ state: "running", grant: { level: "read", views } });

		// Le plugin appelle l'API avec son jeton : refus « level » visible dans son journal et sa sortie.
		await waitFor(async () => (await srv.call("GET", "/api/v1/plugins/overlay/log")).body.output.some((l: { text: string }) => l.text === "LAN 403"));
		const log = await srv.call("GET", "/api/v1/plugins/overlay/log");
		validateResponse("/api/v1/plugins/{id}/log", "GET", 200, log.body);
		expect(log.body.calls.entries).toEqual([expect.objectContaining({ path: "/api/v1/lan", status: 403 })]);
		expect(log.body.calls.refused).toBe(1);

		const off = await srv.call("POST", "/api/v1/plugins/overlay/stop");
		validateResponse("/api/v1/plugins/{id}/stop", "POST", 200, off.body);
		expect(off.body.state).toBe("stopped");
		expect((await srv.call("POST", "/api/v1/plugins/overlay/restart")).body.state).toBe("running");
		expect((await srv.call("POST", "/api/v1/plugins/overlay/disable")).body.state).toBe("disabled");
		const notEnabled = await srv.call("POST", "/api/v1/plugins/overlay/start");
		expect(notEnabled).toMatchObject({ status: 409, body: { error: "not_enabled" } });
		validateResponse("/api/v1/plugins/{id}/start", "POST", 409, notEnabled.body);
		expect((await srv.call("POST", "/api/v1/plugins/nope/start")).status).toBe(404);
		expect((await srv.call("GET", "/api/v1/plugins/nope/log")).status).toBe(404);
	});

	test("ouvrir le dossier ; sans empreinte → 409 hash_mismatch ; droits mal formés → 400", async () => {
		write("a");
		await srv.call("POST", "/api/v1/plugins/scan");
		expect((await srv.call("POST", "/api/v1/plugins/open-folder")).status).toBe(204);
		expect(opened).toEqual([dir]);
		expect((await srv.call("POST", "/api/v1/plugins/a/enable", { body: { level: "read" } })).status).toBe(409);
		expect((await srv.call("POST", "/api/v1/plugins/a/enable", { body: "x" })).status).toBe(409);
		const p = (await srv.call("GET", "/api/v1/plugins")).body.plugins[0];
		expect((await srv.call("POST", "/api/v1/plugins/a/enable", { body: { hash: p.hash, level: "read", views: { read: "yes" } } })).body).toEqual({ error: "invalid_plugin_grant" });
	});

	test("hors PC → pc_only ; jeton de plugin ou externe → refusé", async () => {
		const ext = srv.access.create({ name: "x", level: "pilot_full", lan: false });
		if (typeof ext === "string") throw new Error(ext);
		const r = await fetch(`${srv.url}/api/v1/plugins`, { headers: { authorization: `Bearer ${ext.secret}` } });
		expect(r.status).toBe(403);
		await srv.close();
		srv = await startTestServer({ game: null, extra: { isLocal: () => false, plugins: { dir, finder: { node: () => process.execPath, python: () => undefined } } } });
		expect((await srv.call("GET", "/api/v1/plugins")).body).toEqual({ error: "forbidden", reason: "pc_only" });
		expect((await srv.call("GET", "/api/v1/plugins", { auth: "mobile" })).body).toEqual({ error: "forbidden", reason: "pc_only" });
	});
});

describe("API des plugins : droits choisis un par un", () => {
	test("enable transmet rights : enregistrés tels quels, et décrits par le contrat", async () => {
		write("choix", undefined, { rights: ["read.status", "actions.lights_controller", "actions.spaceship_power"] });
		const p = (await srv.call("POST", "/api/v1/plugins/scan")).body.plugins[0];
		const rights = { "read.status": true, "actions.lights_controller": true, "actions.spaceship_power": false };
		const on = await srv.call("POST", "/api/v1/plugins/choix/enable", { body: { hash: p.hash, level: "pilot", views, rights } });
		expect(on.status).toBe(200);
		const listed = (await srv.call("GET", "/api/v1/plugins")).body.plugins.find((x: { id: string }) => x.id === "choix");
		expect(listed.grant.rights).toEqual(rights);
		const { OPENAPI } = await import("./harness.js");
		const schema = OPENAPI.paths["/api/v1/plugins/{id}/enable"].post.requestBody.content["application/json"].schema;
		expect(schema.properties).toHaveProperty("rights");
		await srv.call("POST", "/api/v1/plugins/choix/disable");
	});
});

/** Requests seen as coming from this PC (false: from a tablet on the network). */
let local = true;

/** Free port on 127.0.0.1 (for a plugin page). */
async function freePort(): Promise<number> {
	const s = net.createServer();
	await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
	const port = (s.address() as net.AddressInfo).port;
	await new Promise((r) => s.close(r));
	return port;
}
/** Plugin with a page: listens on its port, then (unless `announce` is false) announces it with its token. */
const pageScript = (announce = true, commands = false) => `import http from "node:http";
const port = Number(process.argv[2]);
const auth = { authorization: "Bearer " + process.env.SC_TELEMETRY_TOKEN };
${
	commands
		? `// Page commands: read on its own event stream, answered with self/reply.
const ev = await fetch(process.env.SC_TELEMETRY_URL + "/api/v1/events", { headers: auth });
(async () => {
	let buf = "";
	for await (const chunk of ev.body) {
		buf += Buffer.from(chunk).toString();
		let i;
		while ((i = buf.indexOf("\\n\\n")) >= 0) {
			const block = buf.slice(0, i);
			buf = buf.slice(i + 2);
			if (!block.startsWith("event: page.command")) continue;
			const msg = JSON.parse(block.split("\\n").find((l) => l.startsWith("data: ")).slice(6));
			const answer = msg.command === "fail" ? { id: msg.id, error: "nope" } : { id: msg.id, result: { got: msg.command, args: msg.args } };
			await fetch(process.env.SC_TELEMETRY_URL + "/api/v1/plugins/self/reply", { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify(answer) });
		}
	}
})();`
		: ""
}
http.createServer((q, s) => { s.writeHead(200, { "content-type": "text/plain" }); s.end("from plugin " + q.url); }).listen(port, "127.0.0.1", async () => {
	${announce ? `const r = await fetch(process.env.SC_TELEMETRY_URL + "/api/v1/plugins/self/page", { method: "POST", headers: { authorization: "Bearer " + process.env.SC_TELEMETRY_TOKEN, "content-type": "application/json" }, body: JSON.stringify({ port }) });
	console.log("ANNOUNCED " + r.status);` : `console.log("LISTENING");`}
});
setInterval(() => {}, 1000);`;
/** Writes, accepts (page, and relay if asked) and waits for the page plugin; returns its port. */
async function pagePlugin(id: string, o: { announce?: boolean; relay?: boolean; commands?: Record<string, unknown> } = {}): Promise<number> {
	const port = await freePort();
	write(id, pageScript(o.announce !== false, !!o.commands), {
		page: { port },
		...(o.commands ? { commands: o.commands } : {}),
		run: { exec: "node", args: ["main.mjs", String(port)] },
	});
	const p = (await srv.call("POST", "/api/v1/plugins/scan")).body.plugins.find((x: { id: string }) => x.id === id);
	await srv.call("POST", `/api/v1/plugins/${id}/enable`, { body: { hash: p.hash, level: "read", views, page: true, ...(o.relay ? { pageLan: true } : {}) } });
	const done = o.announce === false ? "LISTENING" : "ANNOUNCED 200";
	await waitFor(async () => (await srv.call("GET", `/api/v1/plugins/${id}/log`)).body.output.some((l: { text: string }) => l.text === done));
	return port;
}

describe("plugin page in an app tab", () => {
	test("accepted and announced: listed for the PC and the phone page; external tokens refused", async () => {
		const port = await pagePlugin("board");
		const info = (await srv.call("GET", "/api/v1/plugins")).body.plugins[0];
		validateResponse("/api/v1/plugins", "GET", 200, { dir: "x", plugins: [info] });
		expect(info).toMatchObject({ pageShown: true, pageRelay: false, pageAnnounced: true, manifest: { page: { port } } });
		for (const auth of [undefined, "mobile"] as const) {
			const r = await srv.call("GET", "/api/v1/plugins/pages", auth ? { auth } : {});
			expect(r.status).toBe(200);
			validateResponse("/api/v1/plugins/pages", "GET", 200, r.body);
			expect(r.body).toEqual({ pages: [{ id: "board", name: "board", state: "running", port, relay: false, tab: "own", answering: true }] });
		}
		const made = await srv.call("POST", "/api/v1/access/tokens", { body: { name: "Overlay", level: "pilot_full", lan: false } });
		const ext = await fetch(`${srv.url}/api/v1/plugins/pages`, { headers: { authorization: `Bearer ${made.body.secret}` } });
		expect(ext.status).toBe(403);
	});

	test("accepted but never announced by its process: no tab", async () => {
		await pagePlugin("quiet", { announce: false });
		expect((await srv.call("GET", "/api/v1/plugins/pages")).body).toEqual({ pages: [] });
		expect((await srv.call("GET", "/api/v1/plugins")).body.plugins[0]).toMatchObject({ pageShown: true, pageAnnounced: false });
	});

	test("self/page: only a plugin's own token, only its declared port, only once its port is bound", async () => {
		await pagePlugin("board");
		const mine = await srv.call("POST", "/api/v1/plugins/self/page", { body: { port: 1234 } });
		expect(mine.status).toBe(403);
		const token = srv.access.issuePlugin("board", "board", { level: "read", views: { read: false, edit: false, create: false } });
		const call = (port: unknown) =>
			fetch(`${srv.url}/api/v1/plugins/self/page`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ port }) });
		const wrong = await call(1234);
		expect(wrong.status).toBe(400);
		expect(await wrong.json()).toEqual({ error: "wrong_port" });
		// Stopped: its token is revoked with it.
		await srv.call("POST", "/api/v1/plugins/board/stop");
		expect((await call(Number((await srv.call("GET", "/api/v1/plugins")).body.plugins[0].manifest.page.port))).status).toBe(401);
	});

	test("self/page before the port is bound (nothing listens yet): refused, announce after bind()", async () => {
		const port = await freePort();
		write("early", "setInterval(() => {}, 1000);", { page: { port } });
		const p = (await srv.call("POST", "/api/v1/plugins/scan")).body.plugins.find((x: { id: string }) => x.id === "early");
		await srv.call("POST", "/api/v1/plugins/early/enable", { body: { hash: p.hash, level: "read", views, page: true } });
		const token = srv.access.issuePlugin("early", "early", { level: "read", views: { read: false, edit: false, create: false } });
		const r = await fetch(`${srv.url}/api/v1/plugins/self/page`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ port }) });
		expect(r.status).toBe(409);
		validateResponse("/api/v1/plugins/self/page", "POST", 409, await r.json().then((b) => (expect(b).toEqual({ error: "not_listening" }), b)));
	});
});

describe("page commands through the app (hub), end to end", () => {
	const commands = { "lights.set": { args: { on: "boolean" } }, fail: {} };
	const send = (ticket: string, body: unknown) =>
		fetch(`${srv.url}/plugin-pages/board/${ticket}/_sct/cmd`, { method: "POST", headers: { "content-type": "application/json", origin: "null" }, body: JSON.stringify(body) });

	test("a declared command reaches the plugin's stream and its reply comes back to the page", async () => {
		await pagePlugin("board", { commands });
		await waitFor(async () => (await send((await srv.call("POST", "/api/v1/plugins/board/page-ticket")).body.ticket, { command: "lights.set", args: { on: true } })).status === 200);
		const ticket = (await srv.call("POST", "/api/v1/plugins/board/page-ticket")).body.ticket;
		const ok = await send(ticket, { command: "lights.set", args: { on: true } });
		expect(ok.status).toBe(200);
		expect(await ok.json()).toEqual({ result: { got: "lights.set", args: { on: true } } });
		expect(ok.headers.get("access-control-allow-origin")).toBe("null");
		const failed = await send(ticket, { command: "fail" });
		expect(failed.status).toBe(422);
		expect(await failed.json()).toEqual({ error: "command_failed", reason: "nope" });
		// Refused by the app before the plugin sees it.
		expect(await (await send(ticket, { command: "self_destruct" })).json()).toEqual({ error: "unknown_command" });
		expect(await (await send(ticket, { command: "lights.set", args: { on: "yes" } })).json()).toEqual({ error: "bad_arguments" });
		expect((await send("0".repeat(32), { command: "fail" })).status).toBe(403);
	});

	test("self/reply: plugin tokens only; unknown id 404; bad reply 400", async () => {
		await pagePlugin("board", { commands });
		const token = srv.access.issuePlugin("board", "board", { level: "read", views: { read: false, edit: false, create: false } });
		const reply = (auth: string, body: unknown) =>
			fetch(`${srv.url}/api/v1/plugins/self/reply`, { method: "POST", headers: { authorization: `Bearer ${auth}`, "content-type": "application/json" }, body: JSON.stringify(body) });
		const unknown = await reply(token, { id: "a".repeat(32), result: 1 });
		expect(unknown.status).toBe(404);
		validateResponse("/api/v1/plugins/self/reply", "POST", 404, await unknown.json());
		const bad = await reply(token, { id: "x" });
		expect(bad.status).toBe(400);
		validateResponse("/api/v1/plugins/self/reply", "POST", 400, await bad.json());
		const made = await srv.call("POST", "/api/v1/access/tokens", { body: { name: "Overlay", level: "pilot_full", lan: false } });
		expect((await reply(made.body.secret, { id: "a".repeat(32), result: 1 })).status).toBe(403);
	});
});

describe("plugin page relayed to tablets: tickets and relay, end to end", () => {
	test("ticket: on the PC once the page is announced; from the network only when the relay is accepted; external tokens refused", async () => {
		await pagePlugin("board");
		expect((await srv.call("POST", "/api/v1/plugins/board/page-ticket")).status).toBe(200);
		local = false;
		expect((await srv.call("POST", "/api/v1/plugins/board/page-ticket", { auth: "mobile" })).status).toBe(404);
		local = true;
		const p = (await srv.call("GET", "/api/v1/plugins")).body.plugins[0];
		await srv.call("POST", "/api/v1/plugins/board/enable", { body: { hash: p.hash, level: "read", views, pageLan: true } });
		for (const auth of [undefined, "mobile"] as const) {
			const r = await srv.call("POST", "/api/v1/plugins/board/page-ticket", auth ? { auth } : {});
			expect(r.status).toBe(200);
			validateResponse("/api/v1/plugins/{id}/page-ticket", "POST", 200, r.body);
			expect(r.body.ticket).toMatch(/^[0-9a-f]{32}$/);
		}
		expect((await srv.call("POST", "/api/v1/plugins/nope/page-ticket")).status).toBe(404);
		local = false;
		expect((await srv.call("POST", "/api/v1/plugins/board/page-ticket", { auth: "mobile" })).status).toBe(200);
		local = true;
		const made = await srv.call("POST", "/api/v1/access/tokens", { body: { name: "Overlay", level: "pilot_full", lan: false } });
		const ext = await fetch(`${srv.url}/api/v1/plugins/board/page-ticket`, { method: "POST", headers: { authorization: `Bearer ${made.body.secret}` } });
		expect(ext.status).toBe(403);
	});

	test("the relayed page reaches the plugin; removing the phone ends its ticket, not the PC's", async () => {
		await pagePlugin("board", { relay: true });
		const phone = (await srv.call("POST", "/api/v1/plugins/board/page-ticket", { auth: "mobile" })).body.ticket;
		const pc = (await srv.call("POST", "/api/v1/plugins/board/page-ticket")).body.ticket;
		const page = (t: string) => fetch(`${srv.url}/plugin-pages/board/${t}/hello?x=1`);
		const ok = await page(phone);
		expect(ok.status).toBe(200);
		expect(await ok.text()).toBe("from plugin /hello?x=1");
		expect(ok.headers.get("access-control-allow-origin")).toBeNull();
		expect((await srv.call("DELETE", `/api/v1/lan/devices/${srv.deviceId}`)).status).toBe(200);
		expect((await page(phone)).status).toBe(404);
		expect((await page(pc)).status).toBe(200);
	});
});
