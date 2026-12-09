// SPDX-License-Identifier: MPL-2.0
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CA_DAYS, caValidTo, certificateFits, ensureTls, loadCustomTls, SERVER_DAYS, serverTlsOptions } from "../../src/web/tls.js";

const dirs: string[] = [];
function tmp(): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sctd-tls-"));
	dirs.push(dir);
	return dir;
}
afterEach(() => {
	for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

const HOSTS = { ips: ["192.168.1.10"], names: ["localhost"] };

describe("ensureTls", () => {
	it("makes an authority and a server certificate it signs, for every address", async () => {
		const dir = tmp();
		const tls = await ensureTls(dir, HOSTS);
		expect(tls.regenerated).toBe(true);
		const cert = new crypto.X509Certificate(tls.cert);
		const ca = new crypto.X509Certificate(tls.ca!);
		expect(ca.ca).toBe(true);
		expect(cert.ca).toBe(false);
		expect(cert.checkIssued(ca)).toBe(true);
		expect(cert.verify(ca.publicKey)).toBe(true);
		expect(cert.checkIP("192.168.1.10")).toBe("192.168.1.10");
		expect(cert.checkHost("localhost")).toBe("localhost");
		expect(cert.keyUsage).toContain("1.3.6.1.5.5.7.3.1"); // serverAuth, required by iOS
		expect(cert.checkPrivateKey(crypto.createPrivateKey(tls.key))).toBe(true);
	});

	it("makes a server certificate valid one year, ending with its authority", async () => {
		const tls = await ensureTls(tmp(), HOSTS);
		const cert = new crypto.X509Certificate(tls.cert);
		const days = (new Date(cert.validTo).getTime() - Date.now()) / 86_400_000;
		expect(SERVER_DAYS).toBe(365);
		expect(days).toBeGreaterThan(SERVER_DAYS - 1);
		expect(days).toBeLessThanOrEqual(SERVER_DAYS);
		expect(new Date(cert.validTo).getTime()).toBeLessThanOrEqual(new Date(new crypto.X509Certificate(tls.ca!).validTo).getTime());
	});

	it("keeps the same certificate while it fits", async () => {
		const dir = tmp();
		const first = await ensureTls(dir, HOSTS);
		const second = await ensureTls(dir, HOSTS);
		expect(second.regenerated).toBe(false);
		expect(second.cert).toBe(first.cert);
	});

	it("makes a new server certificate when the address changes, with the same authority", async () => {
		const dir = tmp();
		const first = await ensureTls(dir, HOSTS);
		const moved = await ensureTls(dir, { ...HOSTS, ips: ["192.168.1.42"] });
		expect(moved.regenerated).toBe(true);
		expect(moved.ca).toBe(first.ca);
		expect(new crypto.X509Certificate(moved.cert).checkIP("192.168.1.42")).toBe("192.168.1.42");
	});

	it("renews the server certificate 10 days before it ends", async () => {
		const dir = tmp();
		const tls = await ensureTls(dir, HOSTS);
		const end = new Date(new crypto.X509Certificate(tls.cert).validTo).getTime();
		const soon = new Date(end - 9 * 86_400_000);
		expect(certificateFits(tls.cert, tls.ca!, HOSTS, new Date(end - 11 * 86_400_000))).toBe(true);
		expect(certificateFits(tls.cert, tls.ca!, HOSTS, soon)).toBe(false);
		expect((await ensureTls(dir, HOSTS, soon)).regenerated).toBe(true);
	});
});

describe("loadCustomTls", () => {
	it("accepts the player's certificate and reports the addresses it does not cover", async () => {
		const made = await ensureTls(tmp(), HOSTS);
		const dir = tmp();
		fs.writeFileSync(path.join(dir, "c.pem"), made.cert);
		fs.writeFileSync(path.join(dir, "k.pem"), made.key);
		const r = loadCustomTls(path.join(dir, "c.pem"), path.join(dir, "k.pem"), { ips: ["192.168.1.10", "10.0.0.5"], names: ["localhost"] });
		expect("problem" in r).toBe(false);
		if (!("problem" in r)) {
			expect(r.custom).toBe(true);
			expect(r.ca).toBeUndefined();
			expect(r.missing).toEqual(["10.0.0.5"]);
		}
	});

	it("refuses a key that does not match", async () => {
		const a = await ensureTls(tmp(), HOSTS);
		const b = await ensureTls(tmp(), HOSTS);
		const dir = tmp();
		fs.writeFileSync(path.join(dir, "c.pem"), a.cert);
		fs.writeFileSync(path.join(dir, "k.pem"), b.key);
		expect(loadCustomTls(path.join(dir, "c.pem"), path.join(dir, "k.pem"), HOSTS)).toEqual({ problem: "key_mismatch" });
	});

	it("refuses a missing file", () => {
		expect(loadCustomTls("nope.pem", "nope.key", HOSTS)).toEqual({ problem: "unreadable" });
	});
});

/** Real TLS handshake against a server with this material; resolves with the negotiated details or the error code. */
async function handshake(material: { cert: string; key: string; ca?: string }, servername: string, clientCurve?: string) {
	const https = await import("node:https");
	const tlsMod = await import("node:tls");
	const server = https.createServer({ cert: material.cert, key: material.key, ...serverTlsOptions() }, (_q, r) => r.end("ok"));
	await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
	const port = (server.address() as { port: number }).port;
	try {
		return await new Promise<{ ok: true; protocol: string | null; group?: string } | { ok: false; code: string }>((resolve) => {
			const socket = tlsMod.connect({ host: "127.0.0.1", port, servername, ca: material.ca, ...(clientCurve ? { ecdhCurve: clientCurve } : {}) }, () => {
				const info = socket.getEphemeralKeyInfo() as { name?: string };
				resolve({ ok: true, protocol: socket.getProtocol(), group: info?.name });
				socket.end();
			});
			socket.on("error", (e: NodeJS.ErrnoException) => resolve({ ok: false, code: e.message }));
		});
	} finally {
		server.close();
	}
}

describe("TLS of the local network", () => {
	it("the authority carries critical name constraints", async () => {
		const tls = await ensureTls(tmp(), HOSTS);
		const x509 = await import("@peculiar/x509");
		const ext = new x509.X509Certificate(tls.ca!).getExtension("2.5.29.30");
		expect(ext?.critical).toBe(true);
	});

	it("speaks TLS 1.3 with the hybrid post-quantum key exchange", async () => {
		const tls = await ensureTls(tmp(), { ips: ["127.0.0.1"], names: ["localhost"] });
		// A device offering it (recent Chrome, Safari) gets it: the default client of Node 26 does.
		expect(await handshake(tls, "localhost")).toMatchObject({ ok: true, protocol: "TLSv1.3", group: "X25519MLKEM768" });
	});

	it("still accepts a device without ML-KEM (classic X25519)", async () => {
		const tls = await ensureTls(tmp(), { ips: ["127.0.0.1"], names: ["localhost"] });
		expect(await handshake(tls, "localhost", "X25519")).toMatchObject({ ok: true, protocol: "TLSv1.3" });
	});

	it("refuses TLS 1.2", async () => {
		const tls = await ensureTls(tmp(), { ips: ["127.0.0.1"], names: ["localhost"] });
		const https = await import("node:https");
		const tlsMod = await import("node:tls");
		const server = https.createServer({ cert: tls.cert, key: tls.key, ...serverTlsOptions() }, (_q, r) => r.end());
		await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
		const port = (server.address() as { port: number }).port;
		const r = await new Promise<boolean>((resolve) => {
			const s = tlsMod.connect({ host: "127.0.0.1", port, servername: "localhost", ca: tls.ca, maxVersion: "TLSv1.2" }, () => resolve(true));
			s.on("error", () => resolve(false));
		});
		server.close();
		expect(r).toBe(false);
	});

	it("a certificate for a public site signed by the authority is refused (name constraints)", async () => {
		const dir = tmp();
		await ensureTls(dir, HOSTS);
		const forged = await ensureTls(dir, { ips: [], names: ["example.com"] });
		expect(await handshake(forged, "example.com")).toMatchObject({ ok: false, code: expect.stringContaining("permitted subtree violation") });
	});

	it("a certificate for a public address signed by the authority is refused (name constraints)", async () => {
		const dir = tmp();
		await ensureTls(dir, HOSTS);
		const forged = await ensureTls(dir, { ips: ["8.8.8.8"], names: ["localhost"] });
		expect(await handshake(forged, "localhost")).toMatchObject({ ok: false, code: expect.stringContaining("permitted subtree violation") });
	});
});

describe("authority lifetime", () => {
	const DAY = 86_400_000;

	it("the authority is valid one year", async () => {
		const tls = await ensureTls(tmp(), HOSTS);
		const ca = new crypto.X509Certificate(tls.ca!);
		const days = (new Date(ca.validTo).getTime() - Date.now()) / DAY;
		expect(days).toBeGreaterThan(CA_DAYS - 1);
		expect(days).toBeLessThanOrEqual(CA_DAYS);
		expect(caValidTo(tls.ca!)).toBe(new Date(ca.validTo).toISOString());
	});

	it("keeps the authority until 30 days before its end, then makes a new one", async () => {
		const dir = tmp();
		const first = await ensureTls(dir, HOSTS);
		expect((await ensureTls(dir, HOSTS, new Date(Date.now() + 330 * DAY))).ca).toBe(first.ca);
		const renewed = await ensureTls(dir, HOSTS, new Date(Date.now() + 340 * DAY));
		expect(renewed.ca).not.toBe(first.ca);
		expect(renewed.regenerated).toBe(true);
	});

	it("a server certificate never outlives its authority", async () => {
		const dir = tmp();
		const first = await ensureTls(dir, HOSTS);
		const late = new Date(Date.now() + 320 * DAY);
		const tls = await ensureTls(dir, { ...HOSTS, ips: ["192.168.1.77"] }, late);
		expect(tls.ca).toBe(first.ca);
		const caEnd = new Date(new crypto.X509Certificate(tls.ca!).validTo).getTime();
		expect(new Date(new crypto.X509Certificate(tls.cert).validTo).getTime()).toBeLessThanOrEqual(caEnd);
	});
});
