// SPDX-License-Identifier: MPL-2.0
// A browser opens at most 6 connections to the same site, all tabs together, and each tab of the page keeps one open
// for its live stream. With many tabs, every other request waits forever. A hidden tab therefore frees its stream,
// and a request that hangs shows a message.

/**
 * Calls `onPause` once the page has stayed hidden for `delayMs`, and `onResume` when it becomes visible again after a
 * pause. A quick switch away and back changes nothing. Returns a function that stops watching.
 * @param {{doc: {visibilityState: string, addEventListener: Function, removeEventListener: Function}, delayMs: number, onPause: () => void, onResume: () => void}} o
 */
export function pauseWhenHidden({ doc, delayMs, onPause, onResume }) {
	let timer;
	let paused = false;
	const changed = () => {
		clearTimeout(timer);
		timer = undefined;
		if (doc.visibilityState === "hidden") {
			timer = setTimeout(() => {
				timer = undefined;
				paused = true;
				onPause();
			}, delayMs);
		} else if (paused) {
			paused = false;
			onResume();
		}
	};
	doc.addEventListener("visibilitychange", changed);
	return () => {
		clearTimeout(timer);
		doc.removeEventListener("visibilitychange", changed);
	};
}

/**
 * Wraps `win.fetch`: a request to the page's own site still unanswered after `slowMs` calls `onSlow` (once while some
 * are slow), and `onRecovered` once every slow request has answered or failed. Other sites are not watched.
 * @param {{win: {fetch: typeof fetch, location: {origin: string}}, slowMs: number, onSlow: () => void, onRecovered: () => void}} o
 */
export function watchSlowRequests({ win, slowMs, onSlow, onRecovered }) {
	const original = win.fetch.bind(win);
	let slow = 0;
	win.fetch = (input, init) => {
		const url = typeof input === "string" ? input : (input?.url ?? String(input));
		let own = false;
		try {
			own = new URL(url, win.location.origin).origin === win.location.origin;
		} catch {
			/* not a URL: left alone */
		}
		const p = original(input, init);
		if (!own) return p;
		let isSlow = false;
		const timer = setTimeout(() => {
			isSlow = true;
			if (++slow === 1) onSlow();
		}, slowMs);
		const done = () => {
			clearTimeout(timer);
			if (isSlow && --slow === 0) onRecovered();
		};
		p.then(done, done);
		return p;
	};
}

/**
 * Is the page's token refused? 401: unknown token (device removed on the PC); 403 pc_only: the admin token used off
 * the PC (old link of a tablet). The page then asks to scan the QR code again instead of flashing ⚠ on a button.
 * Reads a copy of the body: the caller can still read the answer.
 */
export async function tokenRefused(response) {
	if (response.status === 401) return true;
	if (response.status !== 403) return false;
	const body = await response
		.clone()
		.json()
		.catch(() => ({}));
	return body?.reason === "pc_only";
}
