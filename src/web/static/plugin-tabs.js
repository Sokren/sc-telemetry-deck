// SPDX-License-Identifier: MPL-2.0
// 🧩 tabs: the web page of a plugin the player accepted to show in the app, in an isolated frame, always through the
// app's relay (PC, tablet, phone: same path, same errors).

/** Shared tab of the pages that only set a plugin up. Opening it opens one of them (`plugin:<id>`). */
export const SETTINGS_TAB = "plugin-settings";

/** Pages listed in the shared settings tab. */
export const settingsPages = (pages) => pages.filter((p) => p.tab === "settings");

/**
 * Tabs of the bar: one per accepted plugin page, then a single one for all the settings pages (none: no such tab).
 * The names are written by the app (never by the plugin).
 * @param {{ id: string, name: string, tab?: string }[]} pages
 * @param {string} settingsName name of the shared tab
 */
export function pluginTabs(pages, settingsName) {
	const own = pages.filter((p) => p.tab !== "settings").map((p) => ({ tab: `plugin:${p.id}`, label: `🧩 ${p.name}`, name: p.name }));
	return settingsPages(pages).length ? [...own, { tab: SETTINGS_TAB, label: `🧩 ${settingsName}`, name: settingsName }] : own;
}

/** Tab of the bar that holds the open one: the shared tab for a settings page, otherwise itself. */
export const barTab = (tab, pages) => (settingsPages(pages).some((p) => `plugin:${p.id}` === tab) ? SETTINGS_TAB : tab);

/** Page the shared tab opens: the last one used when it is still there, otherwise the first; `null` without any. */
export function settingsTarget(pages, last) {
	const list = settingsPages(pages);
	const page = list.find((p) => p.id === last) ?? list[0];
	return page ? `plugin:${page.id}` : null;
}

/**
 * Address of a plugin page's icon, through the relay (`base` = `/plugin-pages/<id>/<ticket>/`): the first
 * `<link rel="icon">` of its page when it stays under the relay address, otherwise its `favicon.ico`.
 * @param {string} html its page
 * @param {string} base
 */
export function iconHref(html, base) {
	const fallback = `${base}favicon.ico`;
	for (const tag of String(html).match(/<link\b[^>]*>/gi) ?? []) {
		const attr = (name) => {
			const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
			return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
		};
		if (!(attr("rel") ?? "").toLowerCase().split(/\s+/).includes("icon")) continue;
		const href = attr("href");
		if (!href) continue;
		// Another site, data:, javascript:… : never; a path from its root stays under the relay.
		if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) return fallback;
		const url = new URL(href.startsWith("/") ? href.slice(1) : href, `http://relay${base}`);
		return url.pathname.startsWith(base) ? url.pathname : fallback;
	}
	return fallback;
}

/**
 * The icon looked up for a plugin page (`{ port, url }`, url null when it had none) no longer holds: the plugin
 * stopped or its page moved to another port (a restart, maybe a new version that brings an icon). Looked up again.
 */
export const iconStale = (held, page) => !!held && (held.port !== page.port || page.state !== "running");

/** A plugin icon is shown only when it is a small image. */
export const iconOk = (type, size) => /^image\/(png|x-icon|vnd\.microsoft\.icon|svg\+xml|gif|webp|jpeg)$/.test(type) && size > 0 && size <= 100_000;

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

/** The app page reloads itself at most this often for a plugin page (otherwise the player gets the button). */
export const RELOAD_MS = 30_000;

/**
 * « Reload the app page » is done without asking: only while the plugin's tab is open with no window over it, and not
 * twice in a row (a reload that changed nothing must not loop).
 * @param {{ windowOpen: boolean, last: number, now: number }} o `last`: time of the previous automatic reload (0: none)
 */
export const autoReload = ({ windowOpen, last, now }) => !windowOpen && !(now - last < RELOAD_MS);

/** A relayed page's ticket ends after one hour (never extended): ask a new one when less than 5 minutes are left. */
export function ticketNeedsRenewal(expiresAt, now) {
	const end = Date.parse(expiresAt);
	return !Number.isFinite(end) || end - now < 5 * 60_000;
}

/**
 * Ticket that opens the page now, checked just before its frame is made: the held one may have ended without the app
 * page knowing (app restarted, many app pages opened since). A frame on a refused address would show the browser's
 * « content blocked » page until the player reloads it. Refused (404): one new ticket, tried once. `null`: the page
 * cannot be opened for now (plugin or app not answering).
 * @param {{ ticket: () => Promise<string | null>, forget: () => void, open: (ticket: string) => Promise<number> }} o
 *   `open`: HTTP status of the page with this ticket
 */
export async function openTicket({ ticket, forget, open }) {
	for (let tries = 0; tries < 2; tries++) {
		const held = await ticket();
		if (!held) return null;
		const status = await open(held);
		if (status === 200) return held;
		forget();
		if (status !== 404) return null;
	}
	return null;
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
