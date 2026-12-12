// SPDX-License-Identifier: MPL-2.0
// Where the app finds the game: this PC (default) or a private network address (game option
// « Local Services Access: External »). Never a public address or a computer name: the gRPC link is clear text.

export const DEFAULT_GAME_PORT = 2942;
export const DEFAULT_GAME_ADDRESS = `127.0.0.1:${DEFAULT_GAME_PORT}`;

export type GameAddress = { host: string; port: number; local: boolean };

const BYTE = /^(?:0|[1-9]\d{0,2})$/;

/** Dotted IPv4 written plainly (4 numbers 0…255, no leading zero), else null. */
function ipv4(text: string): number[] | null {
	const parts = text.split(".");
	if (parts.length !== 4 || !parts.every((p) => BYTE.test(p))) return null;
	const nums = parts.map(Number);
	return nums.every((n) => n <= 255) ? nums : null;
}

/** 10/8, 172.16/12 and 192.168/16. */
export function isPrivateV4(address: string): boolean {
	const [a, b] = address.split(".").map(Number);
	return a === 10 || (a === 192 && b === 168) || (a === 172 && b !== undefined && b >= 16 && b <= 31);
}

/** `host[:port]` or `[::1][:port]`; empty = default. Null when the host is not this PC or the private network. */
export function parseGameAddress(text: string): GameAddress | null {
	const s = text.trim();
	if (s === "") return { host: "127.0.0.1", port: DEFAULT_GAME_PORT, local: true };
	let host: string;
	let portText: string | undefined;
	const v6 = /^\[([^\]]+)\](?::(.*))?$/.exec(s);
	if (v6) {
		host = v6[1]!;
		portText = v6[2];
	} else {
		const i = s.lastIndexOf(":");
		host = i < 0 ? s : s.slice(0, i);
		portText = i < 0 ? undefined : s.slice(i + 1);
	}
	let port = DEFAULT_GAME_PORT;
	if (portText !== undefined) {
		if (!/^\d{1,5}$/.test(portText)) return null;
		port = Number(portText);
		if (port < 1 || port > 65535) return null;
	}
	if (v6) return host === "::1" ? { host, port, local: true } : null;
	const lower = host.toLowerCase();
	if (lower === "localhost") return { host: lower, port, local: true };
	const ip = ipv4(host);
	if (!ip) return null;
	if (ip[0] === 127) return { host, port, local: true };
	return isPrivateV4(host) ? { host, port, local: false } : null;
}

export function formatGameAddress(a: GameAddress): string {
	return a.host.includes(":") ? `[${a.host}]:${a.port}` : `${a.host}:${a.port}`;
}
