// SPDX-License-Identifier: MPL-2.0
// What the page of an overlay may do. A plugin draws its own page: it only shows things and plays sounds.
"use strict";

/** Only its own address on this PC (and what it makes itself): nothing from the Internet, nor from another program. */
function allowed(target, page) {
	try {
		const t = new URL(target);
		if (t.protocol === "data:") return true;
		if (t.protocol === "blob:") return new URL(t.pathname).origin === new URL(page).origin;
		return (t.protocol === "http:" || t.protocol === "ws:") && t.host === new URL(page).host;
	} catch {
		return false;
	}
}

/** Before the page loads. Electron says yes to the microphone, the camera, the location… when nobody answers. */
function guard(contents, page) {
	const { session } = contents;
	session.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
	session.setPermissionCheckHandler(() => false);
	session.webRequest.onBeforeRequest((d, answer) => answer({ cancel: !allowed(d.url, page) }));
	session.on("will-download", (e) => e.preventDefault());
	contents.setWindowOpenHandler(() => ({ action: "deny" }));
	// Loading itself again is fine (the app's page does it when the language or the theme changes): Electron asks for that too.
	contents.on("will-navigate", (e) => e.url !== contents.getURL() && e.preventDefault());
	// While placing, the windows are in front of the game: what is typed then is not for the page.
	contents.on("before-input-event", (e) => e.preventDefault());
}

module.exports = { allowed, guard };
