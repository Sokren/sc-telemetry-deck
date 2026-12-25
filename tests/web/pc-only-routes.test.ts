import type { IncomingMessage } from "node:http";
import { describe, expect, test } from "vitest";
import type { Route } from "../../src/web/http.js";
import { accessRoutes } from "../../src/web/routes/access.js";
import { gameAuthRoutes } from "../../src/web/routes/game-auth.js";
import { lanRoutes } from "../../src/web/routes/lan.js";
import { logsRoutes } from "../../src/web/routes/logs.js";
import { overlayRoutes } from "../../src/web/routes/overlays.js";
import { pluginRoutes } from "../../src/web/routes/plugins.js";

// The PC-only routes check the caller's address themselves too (defence in depth, behind the HTTP layer).
// Their refusal must use the one 403 shape of the contract: { error: "forbidden", reason: "pc_only" }.
const offPc = () => false;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const anyDeps = (extra: Record<string, unknown>): any => new Proxy(extra, { get: (o, k) => (k in o ? o[k as string] : () => undefined) });

const factories: [string, () => Route[]][] = [
	["access", () => accessRoutes(anyDeps({ isLocal: offPc }))],
	["game-auth", () => gameAuthRoutes(anyDeps({ isLocal: offPc }))],
	["lan", () => lanRoutes(anyDeps({ isLocal: offPc }))],
	["logs", () => logsRoutes(anyDeps({ isLocal: offPc }))],
	["overlays", () => overlayRoutes(anyDeps({ isLocal: offPc }))],
	["plugins", () => pluginRoutes(anyDeps({ isLocal: offPc }))],
];

describe("PC-only routes refused off the PC", () => {
	for (const [name, make] of factories) {
		test(`${name}: every refusal is forbidden / pc_only`, async () => {
			let refusals = 0;
			for (const route of make()) {
				const reply = await route.handle({
					params: { id: "x", name: "x" },
					query: new URLSearchParams(),
					body: undefined,
					lang: "en",
					req: { headers: {}, socket: {} } as unknown as IncomingMessage,
					res: undefined as never,
					caller: { kind: "main" },
					mark: () => {},
				});
				if ("stream" in reply || reply.status !== 403) continue;
				refusals++;
				expect(reply.json, `${route.method} ${route.path}`).toEqual({ error: "forbidden", reason: "pc_only" });
			}
			expect(refusals).toBeGreaterThan(0);
		});
	}
});
