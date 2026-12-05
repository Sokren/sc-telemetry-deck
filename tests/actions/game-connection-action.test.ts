// SPDX-License-Identifier: MPL-2.0
import type { KeyDownEvent, TitleParametersDidChangeEvent, WillAppearEvent, WillDisappearEvent } from "@elgato/streamdeck";
import { beforeEach, describe, expect, test } from "vitest";
import { GameConnection, renderConnectionKey } from "../../src/actions/game-connection.js";
import type { AuthStatus } from "../../src/game/auth.js";

const svgOf = (url: string) => decodeURIComponent(url.replace(/^data:image\/svg\+xml;charset=utf8,/, ""));
const textsOf = (url: string) => [...svgOf(url).matchAll(/>([^<]+)</g)].map((m) => m[1]);

class FakeAction {
	images: string[] = [];
	constructor(public id: string) {}
	async setImage(img: string) {
		this.images.push(img);
	}
}

let status: AuthStatus;
let listeners: Set<() => void>;
let reconnects: number;
let streams: number;
let action: FakeAction;
let key: GameConnection;

const appear = (a: FakeAction) => key.onWillAppear({ action: a, payload: { settings: {} } } as unknown as WillAppearEvent);
const setStatus = (s: AuthStatus) => {
	status = s;
	for (const l of [...listeners]) l();
};

beforeEach(() => {
	status = { state: "unknown" };
	listeners = new Set();
	reconnects = 0;
	streams = 0;
	action = new FakeAction("k1");
	key = new GameConnection({
		status: () => status,
		onStatus: (l) => (listeners.add(l), () => void listeners.delete(l)),
		reconnect: () => void reconnects++,
		hub: { subscribe: () => (streams++, () => void streams--) },
		lang: () => "en",
	});
});

describe("renderConnectionKey", () => {
	test("channel, dot and label, red border when refused", () => {
		const ok = svgOf(renderConnectionKey({ cls: "ok", text: "PTU" }, "Game"));
		expect(ok).toContain(">PTU<");
		expect(ok).toContain(">Game<");
		expect(ok).toContain("#3ddc84");
		expect(ok).not.toContain('stroke="#ff6b6b"');
		const bad = svgOf(renderConnectionKey({ cls: "bad", text: "PTU ✕" }, "Game"));
		expect(bad).toContain('stroke="#ff6b6b"');
		expect(svgOf(renderConnectionKey({ cls: "warn", text: "—" }, null))).not.toContain(">Game<");
	});
	test("escapes the user's title", () => {
		expect(svgOf(renderConnectionKey({ cls: "ok", text: "OK" }, "<A&B>"))).toContain("&lt;A&amp;B&gt;");
	});
});

describe("Game Connection key", () => {
	test("shows the state when it appears, then each change", async () => {
		await appear(action);
		expect(textsOf(action.images.at(-1)!)).toEqual(["…", "Game"]);
		setStatus({ state: "ok", channel: "ptu" });
		await Promise.resolve();
		expect(textsOf(action.images.at(-1)!)).toEqual(["PTU", "Game"]);
	});

	test("French label follows the Stream Deck language", async () => {
		key = new GameConnection({ status: () => status, onStatus: () => () => {}, reconnect: () => {}, hub: { subscribe: () => () => {} }, lang: () => "fr" });
		await appear(action);
		expect(textsOf(action.images.at(-1)!)).toEqual(["…", "Jeu"]);
	});

	test("a press reconnects at once", async () => {
		await appear(action);
		await key.onKeyDown({ action } as unknown as KeyDownEvent);
		expect(reconnects).toBe(1);
	});

	test("the title typed in Stream Deck replaces the label", async () => {
		await appear(action);
		await key.onTitleParametersDidChange({
			action,
			payload: { title: "Link", titleParameters: { showTitle: false } },
		} as unknown as TitleParametersDidChangeEvent);
		expect(textsOf(action.images.at(-1)!)).toEqual(["…", "Link"]);
	});

	test("keeps the game stream open while shown, so the state is known", async () => {
		await appear(action);
		expect(streams).toBe(1);
		await key.onWillDisappear({ action } as unknown as WillDisappearEvent);
		expect(streams).toBe(0);
	});

	test("stops listening when the key disappears", async () => {
		await appear(action);
		await key.onWillDisappear({ action } as unknown as WillDisappearEvent);
		expect(listeners.size).toBe(0);
	});
});
