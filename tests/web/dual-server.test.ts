// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { DualServer, type DualModes } from "../../src/web/dual-server.js";
import { ensureTls, serverTlsOptions, type TlsMaterial } from "../../src/web/tls.js";

let material: TlsMaterial;
const dirs: string[] = [];
const servers: DualServer[] = [];

beforeAll(async () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sctd-dual-"));
	dirs.push(dir);
	material = await ensureTls(dir, { ips: ["127.0.0.1"], names: ["localhost"] });
});
afterEach(() => {
	for (const s of servers.splice(0)) {
		s.closeAllConnections();
		s.close();
	}
});

/** Answers with what the app's handler sees: remote address and whether the connection is encrypted. */
async function start(modes: (m: TlsMaterial) => DualModes): Promise<number> {
	const server = new DualServer((req, res) => {
		res.end(JSON.stringify({ remote: req.socket.remoteAddress, encrypted: (req.socket as { encrypted?: boolean }).encrypted === true, url: req.url }));
	}, modes(material));
	servers.push(server);
	await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
	return (server.address() as { port: number }).port;
}

function get(url: string): Promise<{ status: number; body: string; location?: string } | { error: string }> {
	const mod = url.startsWith("https") ? https : http;
	return new Promise((resolve) => {
		const req = mod.get(url, { ca: material.ca, servername: "localhost", agent: false }, (res) => {
			let body = "";
			res.on("data", (d) => (body += d));
			res.on("end", () => resolve({ status: res.statusCode ?? 0, body, ...(res.headers.location ? { location: res.headers.location } : {}) }));
		});
		req.on("error", (e: NodeJS.ErrnoException) => resolve({ error: e.code ?? e.message }));
	});
}

const tlsOn = (m: TlsMaterial) => ({ cert: m.cert, key: m.key, options: serverTlsOptions() });

describe("DualServer", () => {
	it("both open: HTTP and HTTPS on the same port, the app sees the device's address", async () => {
		const port = await start((m) => ({ http: true, tls: tlsOn(m) }));
		const plain = await get(`http://127.0.0.1:${port}/a`);
		const secure = await get(`https://127.0.0.1:${port}/b`);
		expect(plain).toMatchObject({ status: 200 });
		expect(secure).toMatchObject({ status: 200 });
		expect(JSON.parse((plain as { body: string }).body)).toEqual({ remote: "127.0.0.1", encrypted: false, url: "/a" });
		expect(JSON.parse((secure as { body: string }).body)).toEqual({ remote: "127.0.0.1", encrypted: true, url: "/b" });
	});

	it("HTTPS only: a plain request is sent to the same address in HTTPS", async () => {
		const port = await start((m) => ({ http: false, tls: tlsOn(m) }));
		expect(await get(`http://127.0.0.1:${port}/x?y=1`)).toEqual({ status: 308, body: "", location: `https://127.0.0.1:${port}/x?y=1` });
		expect(await get(`https://127.0.0.1:${port}/`)).toMatchObject({ status: 200 });
	});

	it("HTTP only: a TLS handshake is cut", async () => {
		const port = await start(() => ({ http: true }));
		expect(await get(`http://127.0.0.1:${port}/`)).toMatchObject({ status: 200 });
		expect(await get(`https://127.0.0.1:${port}/`)).toHaveProperty("error");
	});

	it("keeps the post-quantum TLS 1.3 settings", async () => {
		const port = await start((m) => ({ http: true, tls: tlsOn(m) }));
		const info = await new Promise<string>((resolve) => {
			const s = tls.connect({ host: "127.0.0.1", port, servername: "localhost", ca: material.ca }, () => {
				resolve(`${s.getProtocol()} ${(s.getEphemeralKeyInfo() as { name?: string }).name}`);
				s.end();
			});
			s.on("error", (e) => resolve(String(e)));
		});
		expect(info).toBe("TLSv1.3 X25519MLKEM768");
	});
});
