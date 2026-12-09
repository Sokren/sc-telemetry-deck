// SPDX-License-Identifier: MPL-2.0
import http from "node:http";
import https from "node:https";
import net from "node:net";

/**
 * HTTP and HTTPS on the same port (local network): the first byte of each connection says which one it is (0x16
 * starts a TLS handshake). The player chooses which are open; at least one. HTTP closed: a plain request gets a
 * redirect to the same address in HTTPS instead of a cut connection. HTTPS closed: a TLS handshake is cut.
 */

export type DualModes = { http: boolean; tls?: { cert: string; key: string; options?: https.ServerOptions } };

const TLS_HANDSHAKE = 0x16;
/** A connection that sends nothing is closed after this. */
const SNIFF_TIMEOUT_MS = 10_000;

export class DualServer {
	readonly #outer: net.Server;
	readonly #http: http.Server;
	readonly #https: https.Server | undefined;
	readonly #pending = new Set<net.Socket>();

	constructor(handler: http.RequestListener, modes: DualModes) {
		// HTTP closed: only a redirect to HTTPS (the address the device used, never a page or the API).
		this.#http = http.createServer(
			modes.http
				? handler
				: (req, res) => {
						const host = req.headers.host ?? `${req.socket.localAddress}:${req.socket.localPort}`;
						res.writeHead(308, { location: `https://${host}${req.url ?? "/"}`, "cache-control": "no-store" });
						res.end();
					},
		);
		this.#https = modes.tls ? https.createServer({ ...modes.tls.options, cert: modes.tls.cert, key: modes.tls.key }, handler) : undefined;
		this.#outer = net.createServer((socket) => {
			// Until its first byte, the connection belongs to neither server: tracked here, and not kept forever.
			this.#pending.add(socket);
			socket.setTimeout(SNIFF_TIMEOUT_MS, () => socket.destroy());
			socket.once("close", () => this.#pending.delete(socket));
			socket.once("error", () => socket.destroy());
			socket.once("data", (first) => {
				this.#pending.delete(socket);
				socket.setTimeout(0);
				socket.pause();
				socket.unshift(first);
				const target = first[0] === TLS_HANDSHAKE ? this.#https : this.#http;
				if (!target) {
					socket.destroy();
					return;
				}
				target.emit("connection", socket);
				process.nextTick(() => socket.resume());
			});
		});
	}

	get encrypted(): boolean {
		return this.#https !== undefined;
	}

	once(event: "error", listener: (e: Error) => void): this {
		this.#outer.once(event, listener);
		return this;
	}

	off(event: "error", listener: (e: Error) => void): this {
		this.#outer.off(event, listener);
		return this;
	}

	listen(port: number, host: string, done: () => void): this {
		this.#outer.listen(port, host, done);
		return this;
	}

	address(): net.AddressInfo | string | null {
		return this.#outer.address();
	}

	/** New certificate for the next connections (open ones keep theirs). */
	setSecureContext(options: https.ServerOptions): void {
		this.#https?.setSecureContext(options);
	}

	close(done?: () => void): void {
		this.#http.close();
		this.#https?.close();
		this.#outer.close(() => done?.());
	}

	closeIdleConnections(): void {
		this.#http.closeIdleConnections();
		this.#https?.closeIdleConnections();
	}

	closeAllConnections(): void {
		for (const socket of this.#pending) socket.destroy();
		this.#pending.clear();
		this.#http.closeAllConnections();
		this.#https?.closeAllConnections();
	}
}
