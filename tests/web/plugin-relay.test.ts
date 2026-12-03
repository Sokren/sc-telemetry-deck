import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createPluginRelay, PageTickets } from "../../src/web/plugin-relay.js";

/** Fake plugin page: records what it receives, answers with `reply`. */
type Seen = { url?: string; method?: string; headers?: http.IncomingHttpHeaders; body?: string };
let plugin: http.Server;
let pluginPort: number;
let seen: Seen;
let reply: (req: http.IncomingMessage, res: http.ServerResponse) => void;
let app: http.Server;
let appUrl: string;
let now: number;
let tickets: PageTickets;
let target: (id: string, o: { lan: boolean }) => number | undefined;
/** The request comes from this PC (otherwise from the network: the relay to tablets must be accepted). */
let local: boolean;
/** Commands that reached the app's command check (`_sct/cmd`), and its answer. */
let commandsSeen: { id: string; body: unknown }[];
let commandAnswer: { status: number; json: unknown };
/** Token fingerprints still valid (a « New token » removes the old one). */
let alive: Set<string>;

beforeEach(async () => {
	seen = {};
	reply = (_req, res) => {
		res.writeHead(200, {
			"content-type": "text/plain",
			"set-cookie": "s=1",
			"content-security-policy": "frame-ancestors http://127.0.0.1:8743",
			"cache-control": "public, max-age=3600",
			"x-secret-header": "1",
		});
		res.end("hello");
	};
	plugin = http.createServer((req, res) => {
		let body = "";
		req.on("data", (c) => (body += c));
		req.on("end", () => {
			seen = { url: req.url, method: req.method, headers: req.headers, body };
			reply(req, res);
		});
	});
	await new Promise<void>((r) => plugin.listen(0, "127.0.0.1", r));
	pluginPort = (plugin.address() as AddressInfo).port;
	now = 1_000_000;
	alive = new Set(["tok-a", "tok-b"]);
	tickets = new PageTickets({ now: () => now, alive: (k) => alive.has(k) });
	target = (id) => (id === "board" ? pluginPort : undefined);
	local = true;
	commandsSeen = [];
	commandAnswer = { status: 200, json: { result: "pong" } };
	const relay = createPluginRelay({
		target: (id, o) => target(id, o),
		tickets,
		timeoutMs: 300,
		isLocal: () => local,
		command: async (id, body) => (commandsSeen.push({ id, body }), commandAnswer),
	});
	app = http.createServer((req, res) => {
		if (!relay(req, res)) {
			res.writeHead(404);
			res.end("not relay");
		}
	});
	await new Promise<void>((r) => app.listen(0, "127.0.0.1", r));
	appUrl = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
afterEach(async () => {
	await new Promise((r) => app.close(r));
	plugin.closeAllConnections?.();
	await new Promise((r) => plugin.close(r));
});

describe("page tickets", () => {
	test("issued per plugin and per token, random, one hour; checked for that plugin only", () => {
		const a = tickets.issue("board", "tok-a");
		const b = tickets.issue("board", "tok-a");
		expect(a.ticket).toMatch(/^[0-9a-f]{32}$/);
		expect(a.ticket).not.toBe(b.ticket);
		expect(a.expiresAt).toBe(new Date(now + 60 * 60_000).toISOString());
		expect(tickets.valid("board", a.ticket)).toBe(true);
		expect(tickets.valid("radio", a.ticket)).toBe(false);
		expect(tickets.valid("board", "0".repeat(32))).toBe(false);
	});

	test("one hour at most, even when used all the time (a copied address stops working)", () => {
		const { ticket } = tickets.issue("board", "tok-a");
		for (let i = 0; i < 5; i++) {
			now += 11 * 60_000;
			expect(tickets.valid("board", ticket)).toBe(true);
		}
		now += 5 * 60_000 + 1; // 60 min + 1 ms after issue
		expect(tickets.valid("board", ticket)).toBe(false);
	});

	test("bound to the token that asked for it: a « New token » ends its tickets, not the others'", () => {
		const a = tickets.issue("board", "tok-a").ticket;
		const b = tickets.issue("board", "tok-b").ticket;
		alive.delete("tok-a");
		expect(tickets.valid("board", a)).toBe(false);
		expect(tickets.valid("board", b)).toBe(true);
		alive.add("tok-a"); // never comes back to life
		expect(tickets.valid("board", a)).toBe(false);
	});

	test("limit counted per token: a token asking too many drops its own oldest, never another token's", () => {
		const other = tickets.issue("board", "tok-b").ticket;
		const first = tickets.issue("board", "tok-a").ticket;
		for (let i = 0; i < 20; i++) tickets.issue("board", "tok-a");
		expect(tickets.valid("board", first)).toBe(false);
		expect(tickets.valid("board", other)).toBe(true);
	});
});

describe("page commands POST /plugin-pages/{id}/{ticket}/_sct/cmd", () => {
	const cmdUrl = (t: string) => `${appUrl}/plugin-pages/board/${t}/_sct/cmd`;
	const post = (t: string, body: string, headers: Record<string, string> = {}) =>
		fetch(cmdUrl(t), { method: "POST", headers: { "content-type": "application/json", origin: "null", ...headers }, body });

	test("JSON from the isolated frame: checked by the app, answer readable by the frame only (Origin: null)", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		const r = await post(ticket, '{"command":"ping","args":{}}', { "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" });
		expect(r.status).toBe(200);
		expect(await r.json()).toEqual({ result: "pong" });
		expect(commandsSeen).toEqual([{ id: "board", body: { command: "ping", args: {} } }]);
		expect(r.headers.get("access-control-allow-origin")).toBe("null");
		expect(r.headers.get("cache-control")).toBe("no-store");
		// Never through the plugin's port.
		expect(seen.url).toBeUndefined();
		// Another origin (a site): the app answers but grants nothing, so the site cannot read it.
		const site = await post(ticket, '{"command":"ping"}', { origin: "https://evil.example" });
		expect(site.headers.get("access-control-allow-origin")).toBeNull();
	});

	test("the app's refusal (unknown command…) comes back as is", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		commandAnswer = { status: 400, json: { error: "unknown_command" } };
		const r = await post(ticket, '{"command":"nope"}');
		expect(r.status).toBe(400);
		expect(await r.json()).toEqual({ error: "unknown_command" });
	});

	test("preflight granted on this route only: POST, content-type, origin null — even with a bad ticket (the POST checks it, readably)", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		const r = await fetch(cmdUrl(ticket), { method: "OPTIONS", headers: { origin: "null", "access-control-request-method": "POST", "access-control-request-headers": "content-type" } });
		expect(r.status).toBe(204);
		expect(r.headers.get("access-control-allow-origin")).toBe("null");
		expect(r.headers.get("access-control-allow-methods")).toBe("POST");
		expect(r.headers.get("access-control-allow-headers")).toBe("content-type");
		// After a restart of the app every ticket is gone: the page must still read why its POST fails (not « Failed to fetch »).
		const bad = await fetch(cmdUrl("0".repeat(32)), { method: "OPTIONS", headers: { origin: "null", "access-control-request-method": "POST" } });
		expect(bad.status).toBe(204);
		expect(bad.headers.get("access-control-allow-origin")).toBe("null");
		const refused = await fetch(cmdUrl("0".repeat(32)), { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: "{}" });
		expect(refused.status).toBe(403);
		expect(refused.headers.get("access-control-allow-origin")).toBe("null");
		expect(await refused.json()).toEqual({ error: "ticket_invalid" });
		// Another site's origin never gets the CORS permission.
		const evil = await fetch(cmdUrl(ticket), { method: "OPTIONS", headers: { origin: "https://evil.example", "access-control-request-method": "POST" } });
		expect(evil.headers.get("access-control-allow-origin")).toBeNull();
	});

	test("valid ticket but the page is not available (plugin stopped, page withdrawn): 503 page_unavailable, readable", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		target = () => undefined;
		const r = await fetch(cmdUrl(ticket), { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: '{"command":"ping"}' });
		expect(r.status).toBe(503);
		expect(r.headers.get("access-control-allow-origin")).toBe("null");
		expect(await r.json()).toEqual({ error: "page_unavailable" });
		expect(commandsSeen).toEqual([]);
	});

	test("no valid ticket: 403 (unknown, expired, other plugin's, token ended); relay off: 503; nothing reaches the plugin", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		const other = tickets.issue("radio", "tok-a").ticket;
		for (const t of ["0".repeat(32), other]) expect((await post(t, '{"command":"ping"}')).status).toBe(403);
		target = () => undefined;
		expect((await post(ticket, '{"command":"ping"}')).status).toBe(503);
		target = (id) => (id === "board" ? pluginPort : undefined);
		alive.delete("tok-a");
		expect((await post(ticket, '{"command":"ping"}')).status).toBe(403);
		expect(commandsSeen).toEqual([]);
	});

	test.each([
		["not JSON (form)", { "content-type": "application/x-www-form-urlencoded" }, "command=ping", 415],
		["a navigation (form post)", { "sec-fetch-mode": "navigate" }, '{"command":"ping"}', 403],
		["not a fetch (dest: document)", { "sec-fetch-dest": "document" }, '{"command":"ping"}', 403],
		["a cookie", { cookie: "c=1" }, '{"command":"ping"}', 400],
		["broken JSON", {}, "{", 400],
		["body over 4 KB", {}, JSON.stringify({ command: "ping", args: { s: "x".repeat(4100) } }), 413],
	])("refused before the app's check: %s", async (_name, headers, body, status) => {
		const { ticket } = tickets.issue("board", "tok-a");
		// node:http, not fetch: fetch would set its own Sec-Fetch-Mode.
		const got = await new Promise<number>((resolve, reject) => {
			const r = http.request(cmdUrl(ticket), { method: "POST", headers: { "content-type": "application/json", origin: "null", ...(headers as Record<string, string>) } }, (res) => {
				res.resume();
				resolve(res.statusCode ?? 0);
			});
			r.on("error", reject);
			r.end(body);
		});
		expect(got).toBe(status);
		expect(commandsSeen).toEqual([]);
	});
});

describe("relay /plugin-pages/{id}/{ticket}/…", () => {
	const url = (t: string, rest = "/") => `${appUrl}/plugin-pages/board/${t}${rest}`;

	test("forwards to 127.0.0.1:<port>: path and query (token removed), only safe headers both ways", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		const r = await fetch(url(ticket, "/data.json?x=1&t=SECRET"), { headers: { authorization: "Bearer SECRET", accept: "application/json", "x-other": "1", origin: "https://evil.example" } });
		expect(r.status).toBe(200);
		expect(await r.text()).toBe("hello");
		expect(seen.url).toBe("/data.json?x=1");
		expect(seen.headers?.authorization).toBeUndefined();
		expect(seen.headers?.cookie).toBeUndefined();
		expect(seen.headers?.["x-other"]).toBeUndefined();
		expect(seen.headers?.accept).toBe("application/json");
		expect(r.headers.get("set-cookie")).toBeNull();
		expect(r.headers.get("x-secret-header")).toBeNull();
		// The app's own address by name: with « sandbox » the page has no origin, so 'self' would match nothing.
		expect(r.headers.get("content-security-policy")).toBe(`sandbox allow-scripts allow-forms; frame-ancestors ${appUrl}`);
		// No CORS permission: a third-party site cannot read a relayed answer (not even with « null »).
		expect(r.headers.get("access-control-allow-origin")).toBeNull();
		expect(r.headers.get("x-content-type-options")).toBe("nosniff");
		expect(r.headers.get("cache-control")).toBe("no-store");
		expect(r.headers.get("vary")).toBe("*");
	});

	test("a POST anywhere but _sct/cmd: 405 with a hint to sct.send, never forwarded (the plugin's port only serves files)", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		const r = await fetch(url(ticket, "/save"), { method: "POST", headers: { "content-type": "application/json" }, body: '{"a":1}' });
		expect(r.status).toBe(405);
		const body = (await r.json()) as { error: string; hint: string };
		expect(body.error).toBe("method_not_allowed");
		expect(body.hint).toContain("sct.send");
		expect(body.hint).toContain("_sct/cmd");
		expect(seen.url).toBeUndefined();
	});

	test("_sct/ is the app's: never forwarded to the plugin", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		expect((await fetch(url(ticket, "/_sct/other"))).status).toBe(404);
		expect((await fetch(url(ticket, "/_sct/cmd"))).status).toBe(405);
		expect(seen.url).toBeUndefined();
	});

	test("from the network, only when the relay to tablets is accepted (target asked with lan)", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		const asked: boolean[] = [];
		target = (id, o) => (asked.push(o.lan), id === "board" && !o.lan ? pluginPort : undefined);
		expect((await fetch(url(ticket))).status).toBe(200);
		local = false;
		expect((await fetch(url(ticket))).status).toBe(404);
		expect(asked).toEqual([false, true]);
	});

	test("refused (404, nothing forwarded): unknown, expired or other plugin's ticket; relay not accepted or plugin stopped", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		const other = tickets.issue("radio", "tok-a").ticket;
		for (const u of [url("0".repeat(32)), url(other), `${appUrl}/plugin-pages/radio/${other}/`]) {
			expect((await fetch(u)).status, u).toBe(404);
		}
		target = () => undefined;
		expect((await fetch(url(ticket))).status).toBe(404);
		target = (id) => (id === "board" ? pluginPort : undefined);
		now += 61 * 60_000;
		const late = await fetch(url(ticket));
		expect(late.status).toBe(404);
		expect(late.headers.get("cache-control")).toBe("no-store");
		expect(late.headers.get("access-control-allow-origin")).toBeNull();
		expect(seen.url).toBeUndefined();
	});

	test("other methods: 405; no trailing slash: sent to the folder (relative links)", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		expect((await fetch(url(ticket, "/x"), { method: "PUT" })).status).toBe(405);
		const r = await fetch(url(ticket, ""), { redirect: "manual" });
		expect(r.status).toBe(301);
		expect(r.headers.get("location")).toBe(`/plugin-pages/board/${ticket}/`);
	});

	test("no preflight granted except on _sct/cmd: OPTIONS → 405 on every other relay address, valid ticket or not", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		for (const u of [url(ticket, "/x"), url("0".repeat(32), "/x"), `${appUrl}/plugin-pages/x`]) {
			const r = await fetch(u, { method: "OPTIONS", headers: { origin: "https://evil.example", "access-control-request-method": "POST" } });
			expect(r.status, u).toBe(405);
			expect(r.headers.get("access-control-allow-origin")).toBeNull();
			expect(r.headers.get("access-control-allow-methods")).toBeNull();
		}
		expect(seen.url).toBeUndefined();
	});

	test("a request that carries a cookie is refused, nothing forwarded", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		const r = await fetch(url(ticket, "/x"), { headers: { cookie: "c=1" } });
		expect(r.status).toBe(400);
		expect(await r.json()).toEqual({ error: "cookie_refused" });
		expect(seen.url).toBeUndefined();
	});

	test("a redirect from the plugin is never followed (502); a slow plugin: 504", async () => {
		const { ticket } = tickets.issue("board", "tok-a");
		reply = (_req, res) => {
			res.writeHead(302, { location: "http://example.com/" });
			res.end();
		};
		expect((await fetch(url(ticket), { redirect: "manual" })).status).toBe(502);
		reply = () => {};
		expect((await fetch(url(ticket))).status).toBe(504);
	});

	test("other addresses are not the relay's", async () => {
		const r0 = await fetch(`${appUrl}/plugin-pagesx`);
		expect(await r0.text()).toBe("not relay");
		const r = await fetch(`${appUrl}/index.html`);
		expect(await r.text()).toBe("not relay");
	});
});
