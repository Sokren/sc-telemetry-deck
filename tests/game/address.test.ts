// SPDX-License-Identifier: MPL-2.0
import { describe, expect, test } from "vitest";
import { DEFAULT_GAME_ADDRESS, formatGameAddress, parseGameAddress } from "../../src/game/address.js";

describe("game address", () => {
	test("default is this PC, port 2942", () => {
		expect(DEFAULT_GAME_ADDRESS).toBe("127.0.0.1:2942");
		expect(parseGameAddress("")).toEqual({ host: "127.0.0.1", port: 2942, local: true });
		expect(parseGameAddress("   ")).toEqual({ host: "127.0.0.1", port: 2942, local: true });
	});

	test.each([
		["127.0.0.1", { host: "127.0.0.1", port: 2942, local: true }],
		[" 127.0.0.1:2950 ", { host: "127.0.0.1", port: 2950, local: true }],
		["127.5.6.7:1", { host: "127.5.6.7", port: 1, local: true }],
		["localhost:2942", { host: "localhost", port: 2942, local: true }],
		["LOCALHOST", { host: "localhost", port: 2942, local: true }],
		["[::1]:2942", { host: "::1", port: 2942, local: true }],
		["[::1]", { host: "::1", port: 2942, local: true }],
		["192.168.1.20:2942", { host: "192.168.1.20", port: 2942, local: false }],
		["10.0.0.5", { host: "10.0.0.5", port: 2942, local: false }],
		["172.16.0.1", { host: "172.16.0.1", port: 2942, local: false }],
		["172.31.255.255:65535", { host: "172.31.255.255", port: 65535, local: false }],
	])("accepts %s", (text, expected) => {
		expect(parseGameAddress(text)).toEqual(expected);
	});

	test.each([
		"172.32.0.1",
		"172.15.0.1",
		"8.8.8.8",
		"192.168.1.300",
		"192.168.1",
		"192.168.01.2",
		"pc-de-jeu",
		"pc-de-jeu:2942",
		"192.168.1.20:0",
		"192.168.1.20:65536",
		"192.168.1.20:abc",
		"192.168.1.20:",
		"192.168.1.20:29 42",
		"::1",
		"::1:2942",
		"[fd00::1]:2942",
		"http://192.168.1.20",
		"192.168.1.20/24",
	])("refuses %s", (text) => {
		expect(parseGameAddress(text)).toBeNull();
	});

	test("formats IPv6 with brackets", () => {
		expect(formatGameAddress(parseGameAddress("[::1]:2950")!)).toBe("[::1]:2950");
		expect(formatGameAddress(parseGameAddress("192.168.1.20")!)).toBe("192.168.1.20:2942");
	});
});
