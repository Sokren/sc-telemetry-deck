// SPDX-License-Identifier: MIT
// Tests du kit contre un faux serveur d'appli / Kit tests against a fake app server.
// Lancer / Run: node --test examples/plugins/kit/test/
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { versionAtLeast } from "../sct-plugin-kit.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = path.join(here, "fixtures");
const CALL_SUM = "0123456789abcdef0123456789abcdef";
const CALL_BAD = "fedcba9876543210fedcba9876543210";
const TOKEN = "sct_plg_test";

/** Faux serveur : contrat, droits, flux d'événements, réponses et pages. / Fake app: contract, rights, events, replies, pages. */
function startFakeApp({ contract = "1.18.0", eventsStatus = 200, calls = true } = {}) {
	const app = { replies: [], pages: [], openapiHits: 0 };
	const server = http.createServer((req, res) => {
		const auth = req.headers.authorization === `Bearer ${TOKEN}`;
		const body = [];
		req.on("data", (c) => body.push(c));
		req.on("end", () => {
			const json = (status, obj) => {
				res.writeHead(status, { "content-type": "application/json" });
				res.end(JSON.stringify(obj));
			};
			if (req.url === "/api/v1/openapi.json") {
				app.openapiHits++;
				return json(200, { info: { version: contract }, paths: { "/api/v1/events": { get: {} } } });
			}
			if (req.url === "/api/v1/access/me") {
				return auth ? json(200, { kind: "plugin", can: { "read.status": true }, rev: "r1" }) : json(401, { error: "unauthorized" });
			}
			if (req.url === "/api/v1/plugins/self/reply") {
				app.replies.push(JSON.parse(Buffer.concat(body).toString() || "{}"));
				return json(200, { ok: true });
			}
			if (req.url === "/api/v1/plugins/self/page") {
				app.pages.push(JSON.parse(Buffer.concat(body).toString() || "{}"));
				return json(200, { ok: true });
			}
			if (req.url.startsWith("/api/v1/events")) {
				if (!auth || eventsStatus !== 200) return json(eventsStatus === 200 ? 401 : eventsStatus, { error: "refused" });
				res.writeHead(200, { "content-type": "text/event-stream" });
				res.write("event: access\ndata: {\"rev\":\"r1\"}\n\n");
				if (calls) {
					res.write(`event: plugin.call\ndata: ${JSON.stringify({ id: CALL_SUM, command: "sum", args: { a: 1, b: 2 }, from: { kind: "external", name: "VoiceAttack" } })}\n\n`);
					res.write(`event: plugin.call\ndata: ${JSON.stringify({ id: CALL_BAD, command: "nope", args: {}, from: { kind: "app", name: "app" } })}\n\n`);
				}
				req.on("close", () => res.end());
				return;
			}
			json(404, { error: "not_found" });
		});
	});
	return new Promise((resolve) => {
		server.listen(0, "127.0.0.1", () => {
			app.url = `http://127.0.0.1:${server.address().port}`;
			app.close = () => new Promise((done) => { server.closeAllConnections(); server.close(done); });
			resolve(app);
		});
	});
}

/** Lance un plugin de test comme le fait l'appli. / Starts a test plugin the way the app does. */
function runPlugin(script, env) {
	const child = spawn(process.execPath, [path.join(fixtures, script)], {
		env: { ...process.env, SC_TELEMETRY_TOKEN: TOKEN, SC_TELEMETRY_PLUGIN_DIR: fixtures, ...env },
		stdio: ["ignore", "pipe", "pipe"],
	});
	const out = { stdout: "", stderr: "" };
	child.stdout.on("data", (d) => (out.stdout += d));
	child.stderr.on("data", (d) => (out.stderr += d));
	const exited = new Promise((resolve) => child.on("exit", (code) => resolve(code)));
	return { child, out, exited };
}

async function until(check, ms = 5000) {
	const end = Date.now() + ms;
	while (Date.now() < end) {
		if (check()) return;
		await new Promise((r) => setTimeout(r, 50));
	}
	throw new Error("timeout");
}

test("versionAtLeast compares x.y.z", () => {
	assert.equal(versionAtLeast("1.18.0", "1.17.0"), true);
	assert.equal(versionAtLeast("1.17.0", "1.17.0"), true);
	assert.equal(versionAtLeast("1.16.9", "1.17.0"), false);
	assert.equal(versionAtLeast("2.0.0", "1.99.0"), true);
	assert.equal(versionAtLeast("1.10.0", "1.9.0"), true);
});

test("answers commands from the events stream, unknown ones with an error", async () => {
	const app = await startFakeApp();
	const { child } = runPlugin("plugin-ok.mjs", { SC_TELEMETRY_URL: app.url });
	try {
		await until(() => app.replies.length >= 2);
		// Les deux appels partent en parallèle : on retrouve chaque réponse par son id.
		// Both calls run in parallel: find each reply by its id.
		const byId = Object.fromEntries(app.replies.map((r) => [r.id, r]));
		assert.deepEqual(byId[CALL_SUM], { id: CALL_SUM, result: 3 });
		assert.deepEqual(byId[CALL_BAD], { id: CALL_BAD, error: "unknown_command: nope" });
	} finally {
		child.kill();
		await app.close();
	}
});

test("stops cleanly (code 0) when the app's contract is too old", async () => {
	const app = await startFakeApp({ contract: "1.10.0" });
	const { out, exited } = runPlugin("plugin-ok.mjs", { SC_TELEMETRY_URL: app.url });
	try {
		assert.equal(await exited, 0);
		assert.match(out.stderr, /update the app/);
		assert.equal(app.replies.length, 0);
	} finally {
		await app.close();
	}
});

test("stops cleanly (code 0) when the events stream refuses the token", async () => {
	const app = await startFakeApp({ eventsStatus: 403 });
	const { out, exited } = runPlugin("plugin-ok.mjs", { SC_TELEMETRY_URL: app.url });
	try {
		assert.equal(await exited, 0);
		assert.match(out.stderr, /Token refused/);
	} finally {
		await app.close();
	}
});

test("refuses to start without the environment of the app (code 0)", async () => {
	const { out, exited } = runPlugin("plugin-ok.mjs", { SC_TELEMETRY_URL: "", SC_TELEMETRY_TOKEN: "" });
	assert.equal(await exited, 0);
	assert.match(out.stderr, /SC_TELEMETRY_URL/);
});

test("serves its page from its folder only, and announces the port", async () => {
	const app = await startFakeApp({ calls: false });
	const probe = http.createServer();
	await new Promise((r) => probe.listen(0, "127.0.0.1", r));
	const port = probe.address().port;
	await new Promise((r) => probe.close(r));
	const { child, exited } = runPlugin("plugin-page.mjs", { SC_TELEMETRY_URL: app.url, SC_TELEMETRY_PAGE_PORT: String(port) });
	try {
		await until(() => app.pages.length === 1);
		assert.deepEqual(app.pages[0], { port });

		const page = await fetch(`http://127.0.0.1:${port}/`);
		assert.equal(page.status, 200);
		assert.match(await page.text(), /Page de test/);
		assert.equal(page.headers.get("content-security-policy").includes("default-src 'self'"), true);
		assert.equal(page.headers.get("cross-origin-resource-policy"), "same-origin");

		// Sortir du dossier de la page doit échouer (chemin brut, sans normalisation du client).
		const escaped = await new Promise((resolve, reject) => {
			http.get({ host: "127.0.0.1", port, path: "/%2e%2e/plugin-page.mjs" }, (res) => {
				res.resume();
				resolve(res.statusCode);
			}).on("error", reject);
		});
		assert.equal(escaped, 404);

		const post = await fetch(`http://127.0.0.1:${port}/`, { method: "POST" });
		assert.equal(post.status, 405);
	} finally {
		child.kill();
		await exited;
		await app.close();
	}
});
