// SPDX-License-Identifier: MPL-2.0
import {
	SingletonAction,
	type KeyDownEvent,
	type TitleParametersDidChangeEvent,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";
import type { Lang } from "../catalog/labels.js";
import type { AuthStatus } from "../game/auth.js";
import { keyFace, type StatusClass } from "../game/auth-status.js";
import type { TelemetryHub } from "../telemetry/hub.js";
import { labelWithTitle, readUserTitle, type UserTitle } from "./user-title.js";

const BG = "#111418";
const FONT = "Segoe UI, Arial, sans-serif";
const LABEL = "#cccccc";
/** Same colours as the state line in the settings page (`ui/connection.js`). */
const COLORS: Record<StatusClass, string> = { ok: "#3ddc84", warn: "#ffb238", bad: "#ff6b6b", unknown: "#9a9a9a" };
const LABELS: Record<Lang, string> = { en: "Game", fr: "Jeu" };

const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Key image: coloured dot, channel in big letters, label below (`null` = Stream Deck draws the title). */
export function renderConnectionKey(face: { cls: StatusClass; text: string }, label: string | null): string {
	const color = COLORS[face.cls];
	const size = [...face.text].length > 5 ? 26 : 34;
	const parts = [
		`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">`,
		`<rect width="144" height="144" fill="${BG}"/>`,
	];
	if (face.cls === "bad") parts.push(`<rect x="4" y="4" width="136" height="136" rx="14" fill="none" stroke="${COLORS.bad}" stroke-width="6"/>`);
	parts.push(
		`<circle cx="72" cy="38" r="10" fill="${color}"/>`,
		`<text x="72" y="90" font-family="${FONT}" font-size="${size}" font-weight="bold" fill="${color}" text-anchor="middle">${escapeXml(face.text)}</text>`,
	);
	if (label !== null) {
		const small = [...label].length > 11 ? 16 : 20;
		parts.push(`<text x="72" y="124" font-family="${FONT}" font-size="${small}" fill="${LABEL}" text-anchor="middle">${escapeXml(label)}</text>`);
	}
	parts.push(`</svg>`);
	return `data:image/svg+xml;charset=utf8,${encodeURIComponent(parts.join(""))}`;
}

export type GameConnectionDeps = {
	status: () => AuthStatus;
	/** Called on each state change; returns the unsubscribe function. */
	onStatus: (listener: () => void) => () => void;
	reconnect: () => void;
	/** Subscribed while the key is shown: the game stream must be open for the state to be known. */
	hub: Pick<TelemetryHub, "subscribe">;
	lang: () => Lang;
};

type KeyImage = { setImage(image: string): Promise<void> };
type Entry = { action: KeyImage; title?: UserTitle; unsubscribe: () => void };

/**
 * « Game Connection » key: shows the game connection state (channel, refused, unreachable, waiting);
 * a press reconnects at once. Its settings page always shows the passphrase block.
 * The action registered with Stream Deck is `GameConnectionAction` (game-connection-action.ts).
 */
export class GameConnection extends SingletonAction {
	readonly #entries = new Map<string, Entry>();

	constructor(private readonly deps: GameConnectionDeps) {
		super();
	}

	override async onWillAppear(ev: WillAppearEvent): Promise<void> {
		const id = ev.action.id;
		this.#entries.get(id)?.unsubscribe();
		const entry: Entry = { action: ev.action as unknown as KeyImage, unsubscribe: () => {} };
		this.#entries.set(id, entry);
		const offStatus = this.deps.onStatus(() => void this.#render(id));
		const offStream = this.deps.hub.subscribe(() => {});
		entry.unsubscribe = () => (offStatus(), offStream());
		await this.#render(id);
	}

	override async onWillDisappear(ev: WillDisappearEvent): Promise<void> {
		this.#entries.get(ev.action.id)?.unsubscribe();
		this.#entries.delete(ev.action.id);
	}

	override async onKeyDown(_ev: KeyDownEvent): Promise<void> {
		this.deps.reconnect();
	}

	override async onTitleParametersDidChange(ev: TitleParametersDidChangeEvent): Promise<void> {
		const entry = this.#entries.get(ev.action.id);
		if (!entry) return;
		entry.title = readUserTitle(ev);
		await this.#render(ev.action.id);
	}

	async #render(id: string): Promise<void> {
		const entry = this.#entries.get(id);
		if (!entry) return;
		const lang = this.deps.lang();
		const label = labelWithTitle(entry.title, LABELS[lang]);
		await entry.action.setImage(renderConnectionKey(keyFace(this.deps.status(), lang), label));
	}
}
