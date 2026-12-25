// SPDX-License-Identifier: MPL-2.0
// Overlay program of SC Telemetry Deck: one see-through window per overlay, that the mouse goes through. It shows pages
// of the app and never touches the game (neither its process, its memory nor its files): the game must run in
// « Borderless Window » mode. What to show and where comes from the app, once a second; it closes when the app stops.
"use strict";
const { app, BrowserWindow, Menu, Tray, globalShortcut, ipcMain, screen } = require("electron");
const { appendFileSync, mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { guard } = require("./guard.js");
const { KEYS, POLL_MS: KEYS_MS, shortcuts, windowsKeys } = require("./keys.js");
const { EDGES, OPTIONS_BESIDE, firstPlace, firstWidth, fit, nextOpacity, pageUrl, resize, sizeOf, zoomOf } = require("./layout.js");

const SETTINGS = join(process.env.APPDATA ?? app.getPath("home"), "SC Telemetry Deck");
const POLL_MS = 1000;
/** Failed answers in a row before everything is hidden: one late answer must not make the overlays blink. */
const MISSED = 2;
/** Tries to come in front of the game when placing starts, and time between them. */
const FRONT_TRIES = 10;
const FRONT_MS = 150;
/** App silent for this long: it was closed. Only when its process is not known (`appRuns`), which tells at once. */
const GONE_MS = 6000;
const RETRY_MS = 3000;
/** A plugin often opens its page just after its window: tried again sooner, and logged only if it still fails. */
const STARTING_MS = 400;
const STARTING_TRIES = 5;
const FR = {
	place: "Placer les overlays (Home)",
	hide: "Tout cacher (Inser)",
	captured: "Visible ou non dans OBS et les captures d'écran",
	quit: "Quitter",
	reset: "Taille d'origine",
	background: "Force du fond",
	remove: "Ne plus l'afficher",
	options: "Options de cet overlay",
	done: "Terminer le placement",
};
const EN = {
	place: "Place the overlays (Home)",
	hide: "Hide all (Insert)",
	captured: "Visible or not in OBS and screenshots",
	quit: "Quit",
	reset: "Original size",
	background: "Background strength",
	remove: "Stop showing it",
	options: "Options of this overlay",
	done: "Finish placing",
};

/** @type {{ overlays: any[], placing: boolean, hidden: boolean } | undefined} */
let state;
/** Shown overlays by id: `{ win, item, page, loaded, bounds, drag }` (`page`: height and smallest size its page says, `drag`: being resized with the mouse). */
const windows = new Map();
let tray;
let menuKey = "";
let words = EN;
let lastAnswer = Date.now();
/** Raised by each change sent: an answer asked for before it is out of date. */
let changes = 0;
/** New overlays are being given their first place. */
let arranging = false;
/** Placing was asked for from the game: it gives the mouse back only once another window is in front. */
let wantsMouse = false;
/** The overlays may be the window in front (while placing only). */
let active = false;
/** The app does not answer: nothing is shown, whatever a page still reports. */
let offline = false;
/** The overlay whose options are open while placing: one at a time, none at first, to see the cards as they are. */
let openId;
let missed = 0;

/** What was shown or hidden and why (`overlay/overlay.log` in the settings folder, started again each time; no game data). */
const LOG = join(SETTINGS, "overlay", "overlay.log");
const LOG_LINES = 2000;
let logged = 0;
function log(text) {
	if (logged++ >= LOG_LINES) return;
	try {
		appendFileSync(LOG, `${new Date().toISOString()} ${text}\n`);
	} catch {}
}

/** Port and token of the app, read each time: they may change when it restarts. */
function connection() {
	const s = JSON.parse(readFileSync(join(SETTINGS, "settings.json"), "utf8"));
	return { base: `http://127.0.0.1:${s.port}`, token: s.token };
}

async function call(method, path, body) {
	const { base, token } = connection();
	const r = await fetch(`${base}${path}?lang=${words === FR ? "fr" : "en"}`, {
		method,
		headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(3000),
	});
	if (!r.ok) throw new Error(`HTTP ${r.status}`);
	return r.json();
}

/** Sends a change; the windows follow the app's answer. */
async function change(path, body) {
	const mine = ++changes;
	try {
		const next = await call("PUT", path, body);
		if (mine === changes) apply(next);
	} catch (e) {
		console.error(`Change not saved: ${e.message}`);
	}
}
const changeItem = (id, body) => change(`/api/v1/overlays/${encodeURIComponent(id)}`, body);
const changeAll = (body) => change("/api/v1/overlays", body);

async function poll() {
	const asked = changes;
	try {
		let next = await call("POST", "/api/v1/overlays/program", { running: true });
		// Asked again at once: the names came in the language before.
		if (speak(next.lang)) next = await call("POST", "/api/v1/overlays/program", { running: true });
		lastAnswer = Date.now();
		missed = 0;
		if (!appRuns()) appPid = undefined;
		if (offline) log("app answers again");
		offline = false;
		if (asked === changes) apply(next);
	} catch (e) {
		// App closed or restarting: nothing left on the screen meanwhile.
		if (++missed >= MISSED && !offline) {
			offline = true;
			log(`hidden: app does not answer (${e.message})`);
			for (const w of windows.values()) w.win.hide();
		}
		if (!appRuns() || Date.now() - lastAnswer > GONE_MS) {
			log("closed: the app stopped");
			return leave();
		}
	}
	setTimeout(poll, POLL_MS);
}

/** Language of the app's page on the PC; Windows' own until the page has said it. */
function speak(lang) {
	const next = lang === "fr" ? FR : lang === "en" ? EN : words;
	if (next === words) return false;
	words = next;
	menuKey = "";
	return true;
}

/** Process of the app that started this program; forgotten once it ended while another app answers in its place. */
let appPid = Number(process.env.SCTD_APP_PID) || undefined;
function appRuns() {
	if (!appPid) return true;
	try {
		process.kill(appPid, 0);
		return true;
	} catch (e) {
		// Still there, but of another user.
		return e.code === "EPERM";
	}
}

function apply(next) {
	if (state?.hidden !== next.hidden || state?.placing !== next.placing) log(`hidden=${next.hidden} placing=${next.placing}`);
	state = next;
	const wanted = next.overlays.filter((o) => o.on);
	if (!next.placing) openId = undefined;
	for (const [id, w] of windows) if (!wanted.some((o) => o.id === id)) close(id, w);
	for (const item of wanted) {
		const w = windows.get(item.id) ?? open(item);
		if (!w) continue;
		// The size in the player's hand goes before the one the app knows.
		w.item = w.drag ? { ...item, ...placeOf(w) } : item;
		update(w);
	}
	followPlacing(next.placing && !next.hidden);
	menu();
	// Never placed yet: a first place, then the player moves it.
	const area = screen.getPrimaryDisplay().workArea;
	const fresh = wanted.filter((o) => o.x === undefined);
	if (fresh.length && !arranging) {
		arranging = true;
		void (async () => {
			for (const o of fresh) await changeItem(o.id, firstPlace(wanted.indexOf(o), area));
			await changeAll({ placing: true });
			arranging = false;
		})();
	}
}

/** While placing, the overlays can be the window in front, so that the game lets go of the mouse; never otherwise. */
function followPlacing(placing) {
	if (!placing) {
		wantsMouse = false;
		if (!active) return;
		active = false;
		for (const { win } of windows.values()) {
			if (win.isDestroyed()) continue;
			const front = win.isFocused();
			setActive(win, false);
			// Windows then puts the window behind, the game, back in front.
			if (front) win.blur();
		}
		return;
	}
	if (!wantsMouse) return;
	wantsMouse = false;
	active = true;
	for (const { win } of windows.values()) if (!win.isDestroyed()) setActive(win, true);
	takeFront(FRONT_TRIES);
}

const placeOf = ({ item: { x, y, width, pageWidth, pageHeight } }) => ({ x, y, width, ...(pageWidth && { pageWidth }), ...(pageHeight && { pageHeight }) });

/** A side or a corner of an overlay dragged with the mouse: the window follows, the app is told once at the end. */
function drag(w, phase, edge) {
	if (phase === "start") {
		if (!state?.placing || !EDGES.includes(edge)) return;
		const start = w.win.getBounds();
		w.drag = { edge, start, mouse: screen.getCursorScreenPoint(), area: screen.getDisplayMatching(start).bounds, before: w.item };
		return;
	}
	if (!w.drag) return;
	if (phase === "move") {
		const { edge, start, mouse, area, before } = w.drag;
		const now = screen.getCursorScreenPoint();
		const { patch, bounds } = resize(before, w.page, start, edge, now.x - mouse.x, now.y - mouse.y, area, openId === before.id);
		w.item = { ...before, ...patch, x: bounds.x, y: bounds.y };
		update(w);
		return;
	}
	const mine = w.drag;
	if (mine.sent) return;
	mine.sent = true;
	const done = () => w.drag === mine && (w.drag = undefined);
	if (w.item === mine.before) return done();
	void changeItem(w.item.id, placeOf(w)).then(done);
}

function setActive(win, on) {
	win.setFocusable(on);
	// setFocusable also changes this one.
	win.setSkipTaskbar(true);
}

/** Windows may refuse the first time, while the keys of the shortcut are still down. */
function takeFront(tries) {
	const shown = [...windows.values()].map((w) => w.win).filter((win) => !win.isDestroyed() && win.isVisible());
	if (!active || !shown.length) return;
	if (shown.some((win) => win.isFocused())) return log("mouse taken from the game");
	if (!tries) return log("mouse not taken: Windows refused");
	shown[0].focus();
	setTimeout(takeFront, FRONT_MS, tries - 1);
}

function close(id, w) {
	windows.delete(id);
	log(`${id}: closed`);
	if (!w.win.isDestroyed()) w.win.destroy();
}

function open(item) {
	const url = pageUrl(item, connection().base);
	if (!url) return undefined;
	const win = new BrowserWindow({
		width: 100,
		height: 100,
		show: false,
		frame: false,
		transparent: true,
		backgroundColor: "#00000000",
		hasShadow: false,
		resizable: false,
		maximizable: false,
		fullscreenable: false,
		// Never takes the keyboard from the game.
		focusable: false,
		skipTaskbar: true,
		alwaysOnTop: true,
		webPreferences: {
			preload: join(__dirname, "preload.js"),
			// Its own session, in memory only: the page zoom is shared by all the pages of one address otherwise.
			partition: `overlay-${item.id}`,
			contextIsolation: true,
			sandbox: true,
			nodeIntegration: false,
			backgroundThrottling: false,
			autoplayPolicy: "no-user-gesture-required",
		},
	});
	const w = { win, item, page: { height: 0, minWidth: 0, minHeight: 0 }, loaded: false, bounds: undefined, mouse: undefined, drag: undefined };
	windows.set(item.id, w);
	win.setIgnoreMouseEvents(true);
	guard(win.webContents, url);
	win.webContents.on("did-finish-load", () => {
		w.loaded = true;
		w.zoom = undefined;
		update(w);
	});
	let early = item.id.startsWith("plugin:") ? STARTING_TRIES : 0;
	win.webContents.on("did-fail-load", (_e, _code, text, _url, isMain) => {
		if (!isMain) return;
		w.loaded = false;
		const starting = early-- > 0;
		if (!starting) log(`${item.id}: page not loaded (${text})`);
		setTimeout(() => !win.isDestroyed() && void win.loadURL(url).catch(() => {}), starting ? STARTING_MS : RETRY_MS);
	});
	// Made again at the next answer of the app.
	win.webContents.on("render-process-gone", (_e, d) => {
		log(`${item.id}: page stopped (${d?.reason})`);
		if (windows.get(item.id) === w) close(item.id, w);
	});
	win.on("moved", () => {
		if (!state?.placing || w.drag || win.isDestroyed()) return;
		const b = win.getBounds();
		const at = fit(b, screen.getDisplayMatching(b).bounds);
		if (at.x !== w.bounds?.x || at.y !== w.bounds?.y || at.x !== b.x || at.y !== b.y) {
			w.bounds = undefined;
			void changeItem(w.item.id, { x: at.x, y: at.y });
		}
	});
	void win.loadURL(url).catch(() => {});
	return w;
}

/** Puts the window as the app says: size, place, mouse, shown or not. */
function update(w) {
	const { win, item } = w;
	if (win.isDestroyed()) return;
	const placing = state.placing && !state.hidden;
	const zoom = zoomOf(item);
	if (w.loaded && w.zoom !== zoom) {
		w.zoom = zoom;
		win.webContents.setZoomFactor(zoom);
	}
	if (item.x !== undefined) {
		const size = sizeOf(item, w.page, placing, openId === item.id);
		const area = screen.getDisplayMatching({ x: Math.round(item.x), y: Math.round(item.y), ...size }).bounds;
		const b = fit({ x: item.x, y: item.y, ...size }, area);
		// Only when the wanted place changed: a window being dragged is left alone.
		if (!w.bounds || Object.keys(b).some((k) => b[k] !== w.bounds[k])) {
			w.bounds = b;
			win.setBounds(b);
			log(`${item.id}: ${b.width}x${b.height} at ${b.x},${b.y}`);
		}
	}
	if (w.mouse !== placing) {
		w.mouse = placing;
		win.setIgnoreMouseEvents(!placing);
	}
	if (w.loaded) win.webContents.send("placing", placing ? { name: item.name, opacity: item.kind === "plugin" ? undefined : item.opacity, captured: item.captured, zoom, pageHeight: item.pageHeight, open: openId === item.id, beside: OPTIONS_BESIDE, words } : undefined);
	// Left out of screen captures (Windows 10 2004 or later) before it is ever shown.
	if (w.captured !== item.captured) {
		w.captured = item.captured;
		win.setContentProtection(!item.captured);
	}
	const show = !offline && !state.hidden && w.loaded && item.x !== undefined;
	if (show && !win.isVisible()) {
		log(`${item.id}: shown`);
		win.showInactive();
		win.setAlwaysOnTop(true, "screen-saver");
	} else if (!show && win.isVisible()) {
		log(`${item.id}: hidden`);
		win.hide();
	}
}

const togglePlacing = () => {
	if (!state) return;
	wantsMouse = !state.placing;
	void changeAll({ placing: !state.placing });
};
const toggleHidden = () => state && changeAll({ hidden: !state.hidden });

function menu() {
	const key = `${state?.placing}|${state?.hidden}`;
	if (key === menuKey) return;
	menuKey = key;
	tray.setContextMenu(
		Menu.buildFromTemplate([
			{ label: words.place, type: "checkbox", checked: !!state?.placing, click: togglePlacing },
			{ label: words.hide, type: "checkbox", checked: !!state?.hidden, click: toggleHidden },
			{ type: "separator" },
			{ label: words.quit, click: () => void quit() },
		]),
	);
}

/** Closed by the player: the app's window offers to start it again. */
async function quit() {
	await call("POST", "/api/v1/overlays/program", { running: false }).catch(() => {});
	leave();
}

/** Not `app.quit`: a page that does not close must not keep the program running. */
function leave() {
	tray?.destroy();
	app.exit();
}

/** Size said by a page (page px). */
const isSize = (v) => Number.isFinite(v) && v >= 0 && v <= 20_000;

function start() {
	words = app.getLocale().toLowerCase().startsWith("fr") ? FR : EN;
	const from = (e) => [...windows.values()].find((w) => !w.win.isDestroyed() && w.win.webContents === e.sender);
	ipcMain.on("height", (e, height) => {
		const w = from(e);
		if (!w || !isSize(height) || height === w.page.height) return;
		w.page.height = height;
		if (state) update(w);
	});
	ipcMain.on("min", (e, width, height) => {
		const w = from(e);
		if (!w || !isSize(width) || !isSize(height)) return;
		w.page.minWidth = width;
		w.page.minHeight = height;
		if (state) update(w);
	});
	ipcMain.on("why", (e, why) => {
		const w = from(e);
		if (w) log(`${w.item.id}: ${why ? `nothing to show (${String(why).slice(0, 20)})` : "has data"}`);
	});
	ipcMain.on("resize", (e, phase, edge) => {
		const w = from(e);
		if (w) drag(w, phase, edge);
	});
	ipcMain.on("button", (e, name) => {
		const w = from(e);
		if (!w || !state?.placing) return;
		const { id, opacity, captured } = w.item;
		if (name === "options") {
			openId = openId === id ? undefined : id;
			for (const other of windows.values()) update(other);
		} else if (name === "reset") void changeItem(id, { width: firstWidth(w.item), pageWidth: null, pageHeight: null });
		else if (name === "background") void changeItem(id, { opacity: nextOpacity(opacity) });
		else if (name === "captured") void changeItem(id, { captured: !captured });
		else if (name === "remove") void changeItem(id, { on: false });
		else if (name === "done") void changeAll({ placing: false });
	});

	try {
		mkdirSync(join(SETTINGS, "overlay"), { recursive: true });
		writeFileSync(LOG, "");
	} catch {}
	tray = new Tray(join(__dirname, "icon.png"));
	tray.setToolTip("SC Telemetry Overlay");
	tray.on("click", togglePlacing);
	menu();
	const isDown = windowsKeys();
	log(`start, keys ${isDown ? "looked at" : "from Windows only"}`);
	const keys = shortcuts({ place: togglePlacing, hide: toggleHidden }, isDown);
	// A global shortcut takes the key away from every other program (Home and Insert are of use when writing): only without the look at the keys.
	if (!isDown) for (const [name, key] of Object.entries(KEYS)) if (!globalShortcut.register(key.name, () => keys.press(name))) log(`shortcut ${key.name} already taken by another program`);
	setInterval(keys.look, KEYS_MS);
	// A game coming back to the front may cover the windows.
	setInterval(() => {
		for (const { win } of windows.values()) if (!win.isDestroyed() && win.isVisible()) win.setAlwaysOnTop(true, "screen-saver");
	}, 3000);
	void poll();
}

app.setPath("userData", join(SETTINGS, "overlay"));
if (!app.requestSingleInstanceLock()) app.quit();
else {
	app.on("will-quit", () => globalShortcut.unregisterAll());
	// Without any overlay to show, the program waits for the next one.
	app.on("window-all-closed", () => {});
	void app.whenReady().then(start);
}
