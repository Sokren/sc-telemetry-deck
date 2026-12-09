import type { IncomingMessage } from "node:http";
import { afterEach, describe, expect, test } from "vitest";
import { LanManager } from "../../src/web/lan.js";
import { startTestServer, validateResponse, type TestServer } from "./harness.js";

let servers: TestServer[] = [];
afterEach(async () => {
	await Promise.all(servers.map((s) => s.close()));
	servers = [];
});

/** Appli de test avec un faux réseau : deux cartes, route par défaut sur le Wi-Fi, écoute simulée. */
async function start(opts: { local?: boolean; failListen?: boolean; secure?: boolean } = {}) {
	const listened: string[][] = [];
	let s!: TestServer;
	s = await startTestServer({
		game: null,
		extra: {
			isLocal: (_req: IncomingMessage) => opts.local !== false,
			lanFactory: (settings, save) =>
				new LanManager({
					settings,
					save,
					listen: async (hosts) => (listened.push(hosts), !(opts.failListen && hosts.length > 1)),
					cards: () => [
						{ id: "Ethernet", name: "Ethernet", address: "192.168.1.20" },
						{ id: "Wi-Fi", name: "Wi-Fi", address: "10.0.0.5" },
					],
					route: async () => "10.0.0.5",
					...(opts.secure ? { secure: () => true } : {}),
				}),
		},
	});
	servers.push(s);
	return { s, listened };
}

describe("/api/v1/lan", () => {
	test("GET : désactivé par défaut, conforme au contrat", async () => {
		const { s } = await start();
		const r = await s.call("GET", "/api/v1/lan");
		expect(r.status).toBe(200);
		validateResponse("/api/v1/lan", "GET", 200, r.body);
		expect(r.body).toMatchObject({ enabled: false, all: false, dangerous: "confirm", devices: { pc: false, others: 0 } });
		// The test tablet paired by the harness: listed without its token or its hash.
		expect(r.body.paired).toEqual([{ id: s.deviceId, name: "Test tablet", added: expect.any(String), isNew: true, connected: false }]);
		expect(JSON.stringify(r.body)).not.toContain(s.mobileToken);
	});

	test("PUT : activation, adresse sans jeton, choix du réseau, toutes les interfaces", async () => {
		const { s, listened } = await start();
		const on = await s.call("PUT", "/api/v1/lan", { body: { enabled: true } });
		expect(on.status).toBe(200);
		validateResponse("/api/v1/lan", "PUT", 200, on.body);
		// The address carries no token: a device joins by a one-time invitation.
		expect(on.body).toMatchObject({ enabled: true, all: false, url: "http://10.0.0.5:8743/", network: "Wi-Fi" });
		expect(JSON.stringify(on.body)).not.toContain(s.token);
		expect(JSON.stringify(on.body)).not.toContain(s.mobileToken);
		expect(on.body.networks).toEqual([
			{ id: "Ethernet", name: "Ethernet" },
			{ id: "Wi-Fi", name: "Wi-Fi" },
		]);
		expect(listened.at(-1)).toEqual(["127.0.0.1", "10.0.0.5"]);
		expect((await s.call("PUT", "/api/v1/lan", { body: { network: "Ethernet" } })).body.url).toContain("192.168.1.20");
		await s.call("PUT", "/api/v1/lan", { body: { all: true } });
		expect(listened.at(-1)).toEqual(["127.0.0.1", "0.0.0.0"]);
		expect(s.deps.settings).toMatchObject({ lan: true, lanAll: true, lanNetwork: "Ethernet" });
	});

	test("PUT invalide : 400", async () => {
		const { s } = await start();
		for (const body of [{ enabled: "oui" }, { all: 1 }, { network: "" }, { network: "x".repeat(300) }, { dangerous: "maybe" }, [], "x"]) {
			const r = await s.call("PUT", "/api/v1/lan", { body });
			expect(r.status).toBe(400);
			validateResponse("/api/v1/lan", "PUT", 400, r.body);
			expect(r.body).toEqual({ error: "invalid_lan" });
		}
	});

	test("port pris : 500 listen_failed, réglage remis à désactivé", async () => {
		const { s } = await start({ failListen: true });
		const r = await s.call("PUT", "/api/v1/lan", { body: { enabled: true } });
		expect(r.status).toBe(500);
		validateResponse("/api/v1/lan", "PUT", 500, r.body);
		expect(r.body).toEqual({ error: "listen_failed" });
		expect((await s.call("GET", "/api/v1/lan")).body).toMatchObject({ enabled: false, error: "listen_failed" });
	});

	test("réservé au PC : une tablette (jeton mobile, ou admin hors PC) reçoit 403 pc_only sur toutes les routes réseau", async () => {
		const { s } = await start({ local: false });
		for (const [method, p] of [
			["GET", "/api/v1/lan"],
			["PUT", "/api/v1/lan"],
			["POST", "/api/v1/lan/invite"],
			["DELETE", "/api/v1/lan/invite"],
			["GET", "/api/v1/lan/qr"],
			["DELETE", "/api/v1/lan/devices/abc"],
			["DELETE", "/api/v1/lan/devices"],
			["PUT", "/api/v1/lan/devices/abc/name"],
		] as const) {
			for (const auth of [true, "mobile"] as const) {
				const r = await s.call(method, p, { auth, ...(method === "PUT" ? { body: { enabled: true } } : {}) });
				expect(r.status, `${method} ${p}`).toBe(403);
				expect(r.body).toEqual({ error: "forbidden", reason: "pc_only" });
			}
		}
		validateResponse("/api/v1/lan", "GET", 403, { error: "forbidden", reason: "pc_only" });
		expect(s.deps.settings.lan).toBe(false);
	});

	test("appareils connectés : le PC compte, aucune adresse renvoyée", async () => {
		const { s } = await start();
		const ctrl = new AbortController();
		const res = await fetch(`${s.url}/api/v1/events?t=${s.token}`, { signal: ctrl.signal });
		await res.body!.getReader().read();
		const r = await s.call("GET", "/api/v1/lan");
		ctrl.abort();
		expect(r.body.devices).toEqual({ pc: true, others: 0 });
		expect(JSON.stringify(r.body)).not.toContain("127.0.0.1");
	});

	test("invitation: a device pairs once with its code (no token needed), gets its own token, and is listed « new »", async () => {
		const { s } = await start();
		expect((await s.call("POST", "/api/v1/lan/invite")).body).toEqual({ error: "lan_disabled" });
		await s.call("PUT", "/api/v1/lan", { body: { enabled: true } });
		const inv = await s.call("POST", "/api/v1/lan/invite");
		expect(inv.status).toBe(200);
		validateResponse("/api/v1/lan/invite", "POST", 200, inv.body);
		const url: string = inv.body.invite.url;
		expect(url).toMatch(/^http:\/\/10\.0\.0\.5:8743\/\?pair=[A-Za-z0-9_-]{32}$/);
		expect(Date.parse(inv.body.invite.expiresAt) - Date.now()).toBeGreaterThan(100_000);
		const code = new URL(url).searchParams.get("pair");
		const pair = await s.call("POST", "/api/v1/lan/pair", { auth: false, body: { code, name: "iPad du salon" } });
		expect(pair.status).toBe(200);
		validateResponse("/api/v1/lan/pair", "POST", 200, pair.body);
		expect(pair.body.token).toMatch(/^sct_dev_/);
		expect(pair.body.device.name).toBe("iPad du salon");
		// Used: the PC window sees it, the code no longer works.
		const after = await s.call("GET", "/api/v1/lan");
		expect(after.body.invite).toEqual({ usedBy: pair.body.device.id });
		expect(after.body.paired[0]).toMatchObject({ id: pair.body.device.id, name: "iPad du salon", isNew: true });
		const again = await s.call("POST", "/api/v1/lan/pair", { auth: false, body: { code, name: "Intrus" } });
		expect(again.status).toBe(410);
		validateResponse("/api/v1/lan/pair", "POST", 410, again.body);
		expect(again.body).toEqual({ error: "invite_invalid" });
		// The new device reads the page like the old mobile token did, still without the administration.
		const status = await fetch(`${s.url}/api/v1/status`, { headers: { authorization: `Bearer ${pair.body.token}` } });
		expect(status.status).toBe(200);
	});

	test("invitation: cancelled, or network access turned off → the code no longer works; QR code only while one waits", async () => {
		const { s } = await start();
		await s.call("PUT", "/api/v1/lan", { body: { enabled: true } });
		const noInvite = await s.call("GET", "/api/v1/lan/qr");
		expect([noInvite.status, noInvite.body]).toEqual([409, { error: "no_invite" }]);
		const code = (await s.call("POST", "/api/v1/lan/invite")).body.invite.url.split("pair=")[1];
		expect((await s.call("DELETE", "/api/v1/lan/invite")).body.invite).toBeUndefined();
		expect((await s.call("POST", "/api/v1/lan/pair", { auth: false, body: { code } })).status).toBe(410);
		const second = (await s.call("POST", "/api/v1/lan/invite")).body.invite.url.split("pair=")[1];
		await s.call("PUT", "/api/v1/lan", { body: { enabled: false } });
		expect((await s.call("POST", "/api/v1/lan/pair", { auth: false, body: { code: second } })).status).toBe(410);
		expect((await s.call("POST", "/api/v1/lan/pair", { auth: false, body: "x" })).status).toBe(410);
	});

	test("remove a device: its token refused at once, its streams closed; the PC and the other devices stay", async () => {
		const { s } = await start();
		const open = async (t: string) => {
			const res = await fetch(`${s.url}/api/v1/events?t=${t}`);
			const reader = res.body!.getReader();
			await reader.read();
			return reader;
		};
		await s.call("PUT", "/api/v1/lan", { body: { enabled: true } });
		const code = (await s.call("POST", "/api/v1/lan/invite")).body.invite.url.split("pair=")[1];
		const other = (await s.call("POST", "/api/v1/lan/pair", { auth: false, body: { code, name: "Pixel" } })).body;
		const tablet = await open(s.mobileToken);
		const pc = await open(s.token);
		const listed = (await s.call("GET", "/api/v1/lan")).body;
		validateResponse("/api/v1/lan", "GET", 200, listed);
		const tabletRow = listed.paired.find((d: { id: string }) => d.id === s.deviceId);
		// The test server is plain HTTP: the connected device shows « http »; the other one, not connected, no scheme.
		expect(tabletRow).toMatchObject({ connected: true, scheme: "http" });
		expect(listed.paired.find((d: { id: string }) => d.id === other.device.id).scheme).toBeUndefined();
		const r = await s.call("DELETE", `/api/v1/lan/devices/${s.deviceId}`);
		expect(r.status).toBe(200);
		validateResponse("/api/v1/lan/devices/{id}", "DELETE", 200, r.body);
		expect(r.body.paired.map((d: { id: string }) => d.id)).toEqual([other.device.id]);
		let ended = false;
		for (let i = 0; i < 20 && !ended; i++) ended = (await tablet.read()).done;
		expect(ended).toBe(true);
		const next = await Promise.race([pc.read(), new Promise<"open">((res) => setTimeout(() => res("open"), 300))]);
		expect(next === "open" || next.done === false).toBe(true);
		await pc.cancel();
		const status = (t: string) => fetch(`${s.url}/api/v1/status`, { headers: { authorization: `Bearer ${t}` } }).then((x) => x.status);
		expect(await status(s.mobileToken)).toBe(401);
		expect(await status(other.token)).toBe(200);
		expect(await status(s.token)).toBe(200);
		expect((await s.call("DELETE", `/api/v1/lan/devices/${s.deviceId}`)).status).toBe(404);
		// Remove all.
		const all = await s.call("DELETE", "/api/v1/lan/devices");
		expect(all.body.paired).toEqual([]);
		expect(await status(other.token)).toBe(401);
		expect(s.deps.settings.devices).toBeUndefined();
	});

	test("the PC renames a device (« Android » is not very clear); unknown device 404, empty name 400", async () => {
		const { s } = await start();
		const r = await s.call("PUT", `/api/v1/lan/devices/${s.deviceId}/name`, { body: { name: "  Tablette Samsung " } });
		expect(r.status).toBe(200);
		validateResponse("/api/v1/lan/devices/{id}/name", "PUT", 200, r.body);
		expect(r.body.paired[0]).toMatchObject({ id: s.deviceId, name: "Tablette Samsung" });
		expect((await s.call("PUT", `/api/v1/lan/devices/${s.deviceId}/name`, { body: { name: " " } })).status).toBe(400);
		expect((await s.call("PUT", "/api/v1/lan/devices/nope/name", { body: { name: "X" } })).status).toBe(404);
		// The device itself still renames itself through /self.
		expect((await s.call("PUT", "/api/v1/lan/devices/self", { auth: "mobile", body: { name: "Moi" } })).status).toBe(200);
	});

	test("a device renames itself; the admin token is not a device", async () => {
		const { s } = await start();
		const r = await s.call("PUT", "/api/v1/lan/devices/self", { auth: "mobile", body: { name: " Tablette cockpit " } });
		expect(r.status).toBe(200);
		validateResponse("/api/v1/lan/devices/self", "PUT", 200, r.body);
		expect(r.body).toEqual({ id: s.deviceId, name: "Tablette cockpit" });
		expect((await s.call("PUT", "/api/v1/lan/devices/self", { auth: "mobile", body: { name: "" } })).status).toBe(400);
		const admin = await s.call("PUT", "/api/v1/lan/devices/self", { body: { name: "PC" } });
		expect([admin.status, admin.body]).toEqual([404, { error: "not_a_device" }]);
	});

	test("QR code : SVG du lien (avec la vue), 409 si désactivé", async () => {
		const { s } = await start();
		const off = await s.call("GET", "/api/v1/lan/qr");
		expect(off.status).toBe(409);
		validateResponse("/api/v1/lan/qr", "GET", 409, off.body);
		expect(off.body).toEqual({ error: "lan_disabled" });
		await s.call("PUT", "/api/v1/lan", { body: { enabled: true } });
		await s.call("POST", "/api/v1/lan/invite");
		const res = await fetch(`${s.url}/api/v1/lan/qr?view=vabc123`, { headers: { authorization: `Bearer ${s.token}` } });
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toContain("image/svg+xml");
		expect(res.headers.get("cache-control")).toBe("no-store");
		const svg = await res.text();
		expect(svg.startsWith("<svg")).toBe(true);
		const plain = await (await fetch(`${s.url}/api/v1/lan/qr`, { headers: { authorization: `Bearer ${s.token}` } })).text();
		const bad = await (await fetch(`${s.url}/api/v1/lan/qr?view=${encodeURIComponent("a b")}`, { headers: { authorization: `Bearer ${s.token}` } })).text();
		expect(svg).not.toBe(plain);
		expect(bad).toBe(plain);
		// Onglet intégré « Instrument de bord » : valeur réservée, gardée dans le lien.
		const instrument = await (await fetch(`${s.url}/api/v1/lan/qr?view=instrument`, { headers: { authorization: `Bearer ${s.token}` } })).text();
		expect(instrument).not.toBe(plain);
		expect(instrument).not.toBe(svg);
	});

	test("QR code sans réseau local : 404 no_network", async () => {
		const s = await startTestServer({
			game: null,
			extra: {
				isLocal: () => true,
				lanFactory: (settings, save) => new LanManager({ settings, save, listen: async () => true, cards: () => [], route: async () => undefined }),
			},
		});
		servers.push(s);
		await s.call("PUT", "/api/v1/lan", { body: { enabled: true } });
		const r = await s.call("GET", "/api/v1/lan/qr");
		expect(r.status).toBe(404);
		validateResponse("/api/v1/lan/qr", "GET", 404, r.body);
		expect(r.body).toEqual({ error: "no_network" });
	});

	test("HTTPS / HTTP: never both closed; a plain HTTP QR code only on request and while HTTP is open", async () => {
		const { s } = await start({ secure: true });
		const on = await s.call("PUT", "/api/v1/lan", { body: { enabled: true } });
		validateResponse("/api/v1/lan", "PUT", 200, on.body);
		expect(on.body).toMatchObject({ https: true, http: false, url: "https://10.0.0.5:8743/" });
		const none = await s.call("PUT", "/api/v1/lan", { body: { https: false } });
		expect([none.status, none.body]).toEqual([400, { error: "scheme_required" }]);
		validateResponse("/api/v1/lan", "PUT", 400, none.body);

		const invite = await s.call("POST", "/api/v1/lan/invite");
		expect(invite.body.invite.url.startsWith("https://10.0.0.5:8743/?pair=")).toBe(true);
		const closed = await s.call("GET", "/api/v1/lan/qr?scheme=http");
		expect([closed.status, closed.body]).toEqual([409, { error: "http_closed" }]);
		validateResponse("/api/v1/lan/qr", "GET", 409, closed.body);

		const both = await s.call("PUT", "/api/v1/lan", { body: { http: true } });
		validateResponse("/api/v1/lan", "PUT", 200, both.body);
		expect(both.body).toMatchObject({ https: true, http: true });
		const qr = (q: string) => fetch(`${s.url}/api/v1/lan/qr${q}`, { headers: { authorization: `Bearer ${s.token}` } });
		const secureQr = await qr("");
		const plainQr = await qr("?scheme=http");
		expect([secureQr.status, plainQr.status]).toEqual([200, 200]);
		expect(await plainQr.text()).not.toBe(await secureQr.text());
		// The invitation itself is unchanged: the same one-time code serves either link.
		expect((await s.call("GET", "/api/v1/lan")).body.invite.url).toBe(invite.body.invite.url);
	});
});
