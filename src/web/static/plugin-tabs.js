// SPDX-License-Identifier: MPL-2.0
// 🧩 tabs: the web page of a plugin the player accepted to show in the app, in an isolated frame, always through the
// app's relay (PC, tablet, phone: same path, same errors).

/**
 * One tab per accepted plugin page; the name is written by the app (never by the plugin).
 * @param {{ id: string, name: string }[]} pages
 */
export function pluginTabs(pages) {
	return pages.map((p) => ({ tab: `plugin:${p.id}`, label: `🧩 ${p.name}` }));
}

/** Plugin id of a `plugin:<id>` tab, otherwise null. */
export const pluginTabId = (tab) => (tab.startsWith("plugin:") ? tab.slice(7) : null);

/** The app page is open on this PC (127.0.0.1 would mean the tablet itself on another device). */
export const isLocalPage = (hostname) => hostname === "127.0.0.1" || hostname === "localhost";

/**
 * What the tab shows: the page through the app (`relay`; on a tablet or phone only when the player accepted the
 * relay), « PC only », the plugin state when it is not running, or « reload the app page » when the first page was
 * accepted after this page loaded (its frame rule only allows the app's own address when a page existed then).
 * @param {{ state: string, port: number, relay?: boolean }} page
 * @param {{ local: boolean, relayAllowed?: boolean }} o `relayAllowed`: plugin pages allowed when this page loaded
 */
export function pageContent(page, { local, relayAllowed = false }) {
	if (!local && !page.relay) return { kind: "pc_only" };
	if (page.state !== "running") return { kind: "state", state: page.state };
	return relayAllowed ? { kind: "relay" } : { kind: "reload" };
}

/** A relayed page's ticket ends after one hour (never extended): ask a new one when less than 5 minutes are left. */
export function ticketNeedsRenewal(expiresAt, now) {
	const end = Date.parse(expiresAt);
	return !Number.isFinite(end) || end - now < 5 * 60_000;
}

/** App colors sent to plugin pages (CSS variable `--<key>`). */
const HOST_COLORS = ["bg", "panel", "card", "line", "text", "muted", "accent", "ok", "warn", "bad"];

/** A CSS color as lowercase `#rrggbb` (from `#rgb`, `#rrggbb` or opaque `rgb(…)`), otherwise `undefined`. */
function hexColor(value) {
	const v = String(value ?? "").trim().toLowerCase();
	if (/^#[0-9a-f]{6}$/.test(v)) return v;
	if (/^#[0-9a-f]{3}$/.test(v)) return `#${[...v.slice(1)].map((c) => c + c).join("")}`;
	const m = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(v);
	if (!m) return undefined;
	const parts = m.slice(1).map(Number);
	return parts.every((n) => n <= 255) ? `#${parts.map((n) => n.toString(16).padStart(2, "0")).join("")}` : undefined;
}

/**
 * Message sent to each plugin page frame (`postMessage`, on load and when the theme or language changes): the app's
 * language and theme, nothing else (no token, no state). `style`: computed style of the app's root element.
 * @param {"fr" | "en"} lang
 * @param {{ getPropertyValue(name: string): string }} style
 */
export function hostMessage(lang, style) {
	const colors = {};
	for (const key of HOST_COLORS) {
		const hex = hexColor(style.getPropertyValue(`--${key}`));
		if (hex) colors[key] = hex;
	}
	const scheme = style.getPropertyValue("color-scheme").trim() === "light" ? "light" : "dark";
	return { type: "sct.host", lang, theme: { scheme, colors } };
}

/** A page may ask for a new frame and ticket at most this often (`sct.renew`). */
export const RENEW_MS = 10_000;

/**
 * Plugin whose page asked for a renewal (`postMessage({ type: "sct.renew" })`, e.g. after 403 `ticket_invalid` once
 * the app restarted), or `null`: only from the window of one of the app's plugin frames, once every 10 s per plugin.
 * @param {Map<string, { contentWindow: unknown }>} frames
 * @param {Map<string, number>} last time of each plugin's last renewal (updated)
 * @param {{ source: unknown, data: unknown }} event
 * @param {number} now
 */
export function renewTarget(frames, last, event, now) {
	if (!event.data || typeof event.data !== "object" || event.data.type !== "sct.renew") return null;
	for (const [id, frame] of frames) {
		if (!event.source || frame.contentWindow !== event.source) continue;
		if (now - (last.get(id) ?? -Infinity) < RENEW_MS) return null;
		last.set(id, now);
		return id;
	}
	return null;
}
