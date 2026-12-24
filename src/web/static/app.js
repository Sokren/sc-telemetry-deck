// SPDX-License-Identifier: MPL-2.0
// Page de SC Telemetry Deck : grille de tuiles, onglets Personnage et Vaisseau, état en direct
// (Server-Sent Events), appuis. Utilise uniquement l'API publique v1 (la même que n'importe quel autre logiciel).
import { I18N } from "./i18n.js";
import { createAutoSwitch, MODES, parseAutoSettings, SITUATIONS, situationOf } from "./autoswitch.js";
import { statusIcon } from "./playerstatus.js";
import { perfSection, quantumCard } from "./situation.js";
import { createLan } from "./lan.js";
import { createAccess } from "./access.js";
import { createPlugins } from "./plugins.js";
import { createLogs } from "./logs.js";
import { createPassphrase } from "./passphrase.js";
import { createGameAddress } from "./game-address.js";
import { createSchemaScan } from "./schema-scan.js";
import { optionIcon } from "./options-icons.js";
import { OPT_TABS, OPT_TAB_KEY, matchesSearch, needsAttention, sectionsOf, startTab, tabOfSection, visibleTabs } from "./options-tabs.js";
import { holdToPress, HOLD_ACTIONS } from "./hold.js";
import { createSetup } from "./setup.js";
import { createNews, NEWS_KEY } from "./news.js";
import { createDebug, failureText } from "./debug.js";
import { applyTheme, readTheme, saveTheme, themeAccent, THEMES } from "./themes.js";
import { shipCard } from "./shipcard.js";
import { ringHologram, setShieldSides, SHIELD_SIDES, shieldDrawing, shieldIcon, shieldsOff, withHologram } from "./shieldviz.js";
import { hologramData, SHIP_PICTURES } from "./holo.js";
import { createHologramView } from "./holo-view.js";
import { HEADING_LOOKS } from "./headingviz.js";
import { FOLDED_KEY, FOLD_PLACES, LIGHTS_PLACES, foldSummary, litState, readFolded, toggleFolded, withWarningLights } from "./instrument-lights.js";
import { createView } from "./view.js";
import { num, setNumberFormat, withVitalDecimals } from "./numbers.js";
import { pauseWhenHidden, tokenRefused, watchSlowRequests } from "./connection-guard.js";
import { partsFor } from "./tab-parts.js";
import { createDeck, morph, CHARGE_MAX_MS, CHARGE_MIN_MS, chargeTime } from "./deck.js";
import { tabForGrid } from "./grid-migration.js";
import { createTopMenu } from "./top-menu.js";
import { emptyReason, overlayCss, overlayFrom, overlayTab, readOverlay, startOverlay } from "./overlay.js";
import { createOverlays, LOOK_KEYS } from "./overlays.js";
import { SETTINGS_TAB, autoReload, barTab, hostMessage, iconHref, iconOk, iconStale, isLocalPage, openTicket, pageContent, pluginTabId, pluginTabs, renewTarget, settingsPages, settingsTarget, ticketNeedsRenewal } from "./plugin-tabs.js";

const TOKEN_KEY = "sctd-token";
const LANG_KEY = "sctd-lang";
/** Plugin last opened in the shared « Plugin settings » tab, on this device. */
const SETTINGS_KEY = "sctd-plugin-settings";
/** Format des nombres sur cet appareil : `auto` (selon la langue), `fr` (1 234,5) ou `en` (1,234.5). */
const NUMBERS_KEY = "sctd-numbers";
const TAB_KEY = "sctd-tab";
/** This device already ran the app before this page load (its token alone does not count: a first link brings it). */
const usedBefore = (() => {
	try {
		return Object.keys(localStorage).some((k) => k.startsWith("sctd-") && k !== TOKEN_KEY);
	} catch {
		return false;
	}
})();

// One card or one view alone, without background (over the game, OBS): display options come from the PC's page, and
// nothing is read from nor written on this device.
const overlay = overlayFrom(location.search);
/** Options of the PC's page (`sctd-…` keys); retried until the app answers (OBS may start first). */
let overlayLook = {};
if (overlay) {
	document.documentElement.classList.add("overlay", "overlay-empty");
	const style = document.createElement("style");
	style.textContent = overlayCss(overlay.id);
	document.head.append(style);
	for (;;) {
		const page = await readOverlay(overlay);
		if (page && page !== "gone") {
			overlayLook = page.look;
			break;
		}
		await new Promise((r) => setTimeout(r, 2000));
	}
}

/** Page run as an overlay (static/overlay.js), once connected. */
let overlayPage = null;
/** « Over the game » window (static/overlays.js), made with the other windows below. */
let overlaysPanel = null;

function storageGet(k) {
	if (overlay) return overlayLook[k] ?? null;
	try {
		return localStorage.getItem(k);
	} catch {
		return null;
	}
}
function storageSet(k, v) {
	if (overlay) return;
	if (LOOK_KEYS.includes(k)) queueMicrotask(() => overlaysPanel?.sendLook());
	try {
		localStorage.setItem(k, v);
	} catch {
		/* stockage indisponible : réglage gardé pour cette visite seulement */
	}
}

// Jeton : `?t=` (adresse donnée par l'appli), gardé puis retiré de l'adresse.
// Vue : `?view=<id>` ouvre cette vue, puis l'appareil garde son propre choix (paramètre retiré aussi).
// Invitation : `?pair=<code>` (QR code « Ajouter un appareil » du PC) : cet appareil s'appaire une fois et reçoit son
// propre jeton ; le code ne sert plus ensuite.
const params = new URLSearchParams(location.search);
let token = params.get("t") || storageGet(TOKEN_KEY);
if (params.get("t") && !overlay) storageSet(TOKEN_KEY, params.get("t"));
const viewParam = params.get("view");
const pairCode = params.get("pair");
if (!overlay && (params.has("t") || params.has("view") || params.has("pair"))) {
	params.delete("t");
	params.delete("view");
	params.delete("pair");
	history.replaceState(null, "", location.pathname + (params.toString() ? `?${params}` : ""));
}

/** Name proposed for this device in the PC list (renamed afterwards from the welcome line). */
function deviceGuess() {
	const ua = navigator.userAgent;
	if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iPad";
	if (/iPhone/.test(ua)) return "iPhone";
	if (/Android/.test(ua)) return /Mobile/.test(ua) ? "Android" : "Tablette Android";
	if (/Windows/.test(ua)) return "PC Windows";
	return "";
}

/** Pairing result: the device (name) when it just paired, `"invalid"` when the code no longer works. */
let pairing = null;
if (pairCode) {
	try {
		const r = await fetch("/api/v1/lan/pair", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ code: pairCode, name: deviceGuess() }),
		});
		if (r.ok) {
			const b = await r.json();
			token = b.token;
			storageSet(TOKEN_KEY, token);
			pairing = b.device;
		} else pairing = "invalid";
	} catch {
		pairing = "invalid";
	}
}

let lang = storageGet(LANG_KEY) || (navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en");
if (!(lang in I18N)) lang = "en";
setNumberFormat(lang, storageGet(NUMBERS_KEY));
// Page ouverte ailleurs que sur le PC (tablette, téléphone) : les messages de jeton parlent du QR code et du lien
// copié, jamais de la fenêtre noire ni de settings.json — partout dans la page (vues, import…), via `t`.
const ON_PC = ["127.0.0.1", "localhost", "[::1]", "::1"].includes(location.hostname);
const DEVICE_KEYS = ON_PC ? {} : { badToken: "mobileLinkInvalid", needToken: "needTokenMobile" };
// {origin} : adresse réelle de la page (bon port), pour les messages de jeton.
const t = (key) => {
	const text = I18N[lang][DEVICE_KEYS[key] ?? key];
	return typeof text === "string" ? text.replaceAll("{origin}", location.origin) : text;
};

const $ = (id) => document.getElementById(id);

// ---------- Foldable cards (every tab but Debug and plugin pages), kept on this device ----------
/**
 * Folded cards: the section ids of the Instrument panel tab, `view:<view>:<section>` in a player's view, `ship:<part>`
 * on the Ship tab and `deck:<box>` on the Character, Quick Commands and RPG sheet tabs. Each title that folds carries
 * its key in `data-fold`, inside the box (`data-fold-box`) that gets the `folded` class.
 */
let foldedCards = readFolded(storageGet(FOLDED_KEY));
const foldable = {
	isFolded: (id) => foldedCards.includes(id),
	toggle(id) {
		foldedCards = toggleFolded(foldedCards, id);
		storageSet(FOLDED_KEY, JSON.stringify(foldedCards));
		renderFoldAll();
		return foldedCards.includes(id);
	},
	/** Cards fold only while the page has the `can-fold` class (under 1000 px, or everywhere if ⚙ Options says so). */
	active: () => document.body.classList.contains("can-fold"),
	summary: (section, state, wide) => foldSummary(section, state, t, wide),
};

// Character, Quick Commands and RPG sheet tabs (HUD look, colours of the chosen theme): commands go through the same
// routes as the rest of the page; the answer is shown by the deck itself.
const deck = createDeck({
	t: (key) => t(key),
	fold: foldable,
	send: (name, el, held = false, holdMs = 0) =>
		deckCommand(
			(confirmed) =>
				fetch(`/api/v1/actions/${encodeURIComponent(name)}/trigger`, {
					method: "POST",
					headers: { authorization: `Bearer ${token}`, "x-sctd-origin": "character", ...(confirmed || holdMs ? { "content-type": "application/json" } : {}) },
					...(confirmed || holdMs ? { body: JSON.stringify({ ...(confirmed ? { confirm: true } : {}), ...(holdMs ? { hold_ms: holdMs } : {}) }) } : {}),
				}),
			el,
			held,
		),
	press: (id, el, mode = "toggle", held = false) =>
		deckCommand(
			(confirmed) =>
				fetch(`/api/v1/ship/functions/${id}/press?lang=${lang}`, {
					method: "POST",
					headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "x-sctd-origin": "character" },
					body: JSON.stringify({ mode, ...(confirmed ? { confirm: true } : {}) }),
				}),
			el,
			held,
		),
	// Morse: a body starts a message, null stops the one playing (nothing to stop is not a failure).
	morse: async (body, el) => {
		const r = await fetch("/api/v1/morse", {
			method: body ? "POST" : "DELETE",
			headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
			...(body ? { body: JSON.stringify(body) } : {}),
		});
		if (await tokenRefused(r)) {
			showRefused();
			return { ok: false, reason: t("deckRefused") };
		}
		if (r.ok || (!body && r.status === 404)) return { ok: true };
		if (r.status === 409) return { ok: false, reason: t("deckSosBusy") };
		if (r.status === 403) return { ok: false, reason: t("deckRefused") };
		return { ok: false, reason: t("deckFailed") };
	},
});
let source;
let lastState;

function setStatus(kind, text) {
	$("status").className = `status ${kind}`;
	$("status-text").textContent = text;
}

// Jeton refusé : texte du PC ou de la tablette selon l'appareil (voir DEVICE_KEYS).
const refusedText = () => t("badToken");
/**
 * Token refused (unknown, or the admin token off the PC): says what to do. On a tablet or phone, ⚙ Options is hidden
 * too: nothing in it works without a token, the device must scan an invitation QR code again.
 */
function showRefused(text = refusedText()) {
	showMessage(text);
	if (!ON_PC) $("options-open").hidden = true;
}

/** Just paired: its name in the PC list, with « Rename » (once, until closed). */
function showPaired(device) {
	const box = $("message");
	const text = document.createElement("span");
	const draw = () => (text.textContent = `${t("pairDone").replace("{0}", device.name)} `);
	draw();
	const rename = document.createElement("button");
	rename.type = "button";
	rename.textContent = t("pairRename");
	rename.addEventListener("click", async () => {
		const name = prompt(t("pairRenameAsk"), device.name)?.trim();
		if (!name) return;
		const r = await fetch("/api/v1/lan/devices/self", {
			method: "PUT",
			headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
			body: JSON.stringify({ name }),
		}).catch(() => null);
		if (r?.ok) device = await r.json();
		draw();
	});
	const ok = document.createElement("button");
	ok.type = "button";
	ok.textContent = "OK";
	ok.addEventListener("click", () => showMessage(""));
	box.replaceChildren(text, rename, " ", ok);
	box.classList.add("ok");
	box.hidden = false;
}

function showMessage(text) {
	$("message").classList.remove("ok");
	$("message").textContent = text;
	$("message").hidden = !text;
}

// Too many tabs of the page in this browser (6 connections at most per site): a request that hangs says so.
watchSlowRequests({
	win: window,
	slowMs: 6000,
	onSlow: () => {
		$("slow").textContent = t("slowRequests");
		$("slow").hidden = false;
	},
	onRecovered: () => ($("slow").hidden = true),
});

function applyTexts() {
	document.documentElement.lang = lang;
	$("title").textContent = t("title");
	renderLangOption();
	$("docs-open").querySelector("span").textContent = t("docsMenu");
	$("menu-open").title = t("topMenu");
	$("menu-open").setAttribute("aria-label", t("topMenu"));
	$("tab-character").textContent = t("tabCharacter");
	$("tab-quick").textContent = t("tabQuick");
	$("tab-rpg").textContent = t("tabRpg");
	$("tab-ship").textContent = t("tabShip");
	$("tab-instrument").textContent = t("tabInstrument");
	$("tab-debug").textContent = `🐞 ${t("tabDebug")}`;
	$("view-add").title = t("addView");
	$("view-add").setAttribute("aria-label", t("addView"));
	$("tab-select").setAttribute("aria-label", t("tabs"));
	renderTabs();
	$("h-instruments").textContent = t("instruments");
	$("h-lights").textContent = t("warningLights");
	$("h-functions").textContent = t("functions");
	renderFoldAll();
	$("about-open").textContent = t("optOpen");
	$("news-open").textContent = t("optOpen");
	news.applyTexts();
	$("about-close").textContent = t("close");
	renderAbout();
	$("setup-open").textContent = t("setupOpen");
	renderOptions();
	setup?.applyTexts();
	debugTab?.applyTexts();
	deck?.redraw();
	myView?.applyTexts();
	instrumentView?.applyTexts();
	loadInstrument();
	lanPanel?.applyTexts();
	accessPanel?.applyTexts();
	pluginsPanel?.applyTexts();
	logsPanel?.applyTexts();
	passPanel?.applyTexts();
	addrPanel?.applyTexts();
	schemaPanel?.applyTexts();
	overlaysPanel?.applyTexts();
	renderAutoButton();
	if ($("auto").open) renderAuto();
}

// ---------- À propos ----------
const REPO = "https://github.com/Sokren/sc-telemetry-deck";
let lastStatus = {};

function renderAbout() {
	const s = lastStatus;
	$("about-title").textContent = t("aboutTitle");
	$("about-intro").textContent = t("aboutIntro");
	const actions = { available: t("actionsAvailable"), unsupported: t("actionsNone") }[s.actions] ?? t("actionsUnknown");
	const facts = [
		[t("aboutVersion"), s.version ? `v${s.version}` : "—"],
		[t("aboutSchema"), s.schema || "—"],
		[t("aboutActions"), actions],
		[t("aboutDev"), "Sokren"],
		[t("aboutLicenceName"), "MPL-2.0"],
	];
	$("about-facts").replaceChildren(
		...facts.flatMap(([k, v]) => {
			const dt = document.createElement("dt");
			const dd = document.createElement("dd");
			dt.textContent = k;
			dd.textContent = v;
			return [dt, dd];
		}),
	);
	// Short texts under their title: what the app does with the game and the Internet, then the notices.
	$("about-notes").replaceChildren(
		...[
			["aboutGood", ["aboutLocal", "aboutInternet", "aboutBeta", "aboutShips"]],
			["aboutCredits", ["aboutAi", "aboutLogo", "aboutLicence"]],
			["aboutNotices", ["aboutUnofficial", "aboutFankit"]],
		].flatMap(([title, keys]) => {
			const h = document.createElement("h3");
			h.textContent = t(title);
			const ul = document.createElement("ul");
			ul.append(
				...keys.map((k) => {
					const li = document.createElement("li");
					li.textContent = t(k);
					return li;
				}),
			);
			return [h, ul];
		}),
	);
	/** Button to another window of the app; opened from Options, that window goes back there too. */
	const windowButton = (label, dialog, open) => {
		const b = document.createElement("button");
		b.type = "button";
		b.textContent = label;
		b.addEventListener("click", () => {
			const { fromOptions, optTab } = $("about").dataset;
			$("about").close();
			if (fromOptions) {
				if (optTab) dialog.dataset.optTab = optTab;
				markFromOptions(dialog);
			}
			open();
		});
		return b;
	};
	$("about-links").replaceChildren(
		windowButton(t("newsOpen"), $("news"), () => news.open(lastStatus.version)),
		windowButton(t("setupOpen"), $("setup"), () => setup.open()),
		...[
			[t("aboutIssues"), `${REPO}/issues`],
			[t("aboutGithub"), REPO],
			[t("aboutOfficial"), "https://robertsspaceindustries.com"],
		].map(([label, href]) => {
			const a = document.createElement("a");
			a.href = href;
			a.target = "_blank";
			a.rel = "noopener";
			a.textContent = `${label} ↗`;
			return a;
		}),
	);
}

// ---------- What's new (static/news.js) ----------
const news = createNews({
	dialog: $("news"),
	t: (k) => t(k),
	lang: () => lang,
	changelog: () => `${REPO}/blob/main/${lang === "fr" ? "CHANGELOG.fr.md" : "CHANGELOG.md"}`,
	seen: { get: () => storageGet(NEWS_KEY), set: (v) => storageSet(NEWS_KEY, v) },
});
$("news-open").addEventListener("click", () => news.open(lastStatus.version));
/** By itself on the PC only, and not on a page opened for one view (a screen of its own). Once per page. */
let newsToCheck = ON_PC && !overlay && !params.get("view");

// ---------- Tuto « Activer la télémétrie » ----------
const setup = createSetup({
	dialog: $("setup"),
	t: (k) => t(k),
	readme: () => (lang === "fr" ? `${REPO}/blob/main/README.fr.md#star-citizen-50-live-options-du-jeu` : `${REPO}#star-citizen-50-live-game-options`),
});
$("setup-open").addEventListener("click", () => setup.open());

// ---------- Options (thème, alertes, langue, vue auto, tablette, aide) ----------
let theme = readTheme(overlay ? { getItem: storageGet } : undefined);
applyTheme(theme);

// Alerte rouge des états dangereux (portes ouvertes…), par appareil ; activée par défaut.
const DANGER_KEY = "sctd-danger-alert";
let dangerAlert = storageGet(DANGER_KEY) !== "0";
$("opt-danger").addEventListener("change", (e) => {
	dangerAlert = e.target.checked;
	storageSet(DANGER_KEY, dangerAlert ? "1" : "0");
	document.documentElement.classList.toggle("no-danger-alert", !dangerAlert);
});
document.documentElement.classList.toggle("no-danger-alert", !dangerAlert);

// Heading on the Instrument panel tab (per device): compass around the shields (default), arc over them, pill in the
// title of the Ship card, or none.
const HEADING_KEY = "sctd-heading-look";
let headingLook = HEADING_LOOKS.includes(storageGet(HEADING_KEY)) ? storageGet(HEADING_KEY) : "compass";
function renderHeadingOption() {
	$("opt-h-heading").textContent = t("optHeading");
	$("opt-heading-hint").textContent = t("optHeadingHint");
	$("opt-heading").replaceChildren(
		...HEADING_LOOKS.map((id) => {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "opt-theme";
			b.setAttribute("role", "radio");
			b.setAttribute("aria-checked", String(headingLook === id));
			b.append(optionIcon(`heading_${id}`) ?? "", t(`heading_${id}`));
			b.addEventListener("click", () => {
				if (id === headingLook) return;
				headingLook = id;
				storageSet(HEADING_KEY, id);
				renderHeadingOption();
				// Built again with the new look.
				instrumentView.applyTexts();
			});
			return b;
		}),
	);
}

// Warning lights on the Instrument panel tab (per device): a strip at the top of the tab (default), inside the Ship
// card under the gauges, or none. Added to the instrument_panel template here, on this device only.
const LIGHTS_KEY = "sctd-instrument-lights";
let lightsPlace = LIGHTS_PLACES.includes(storageGet(LIGHTS_KEY)) ? storageGet(LIGHTS_KEY) : "top";
// Their own overlay needs them in a card of their own.
if (overlay?.id === "instrument:lights") lightsPlace = "top";
/** instrument_panel template as the app sent it (without the warning lights); `null` until loaded. */
let instrumentTemplate = null;
/** ship_tab template, `null` until loaded. */
let shipTemplate = null;
function renderLightsOption() {
	$("opt-h-lights").textContent = t("optLights");
	$("opt-lights-hint").textContent = t("optLightsHint");
	$("opt-lights").replaceChildren(
		...LIGHTS_PLACES.map((id) => {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "opt-theme";
			b.setAttribute("role", "radio");
			b.setAttribute("aria-checked", String(lightsPlace === id));
			b.append(optionIcon(`lights_${id}`) ?? "", t(`lights_${id}`));
			b.addEventListener("click", () => {
				if (id === lightsPlace) return;
				lightsPlace = id;
				storageSet(LIGHTS_KEY, id);
				renderLightsOption();
				showInstrument();
			});
			return b;
		}),
	);
}

// Ship in the middle of the shields (per device): its hologram (default) or the app icon.
const PICTURE_KEY = "sctd-ship-picture";
let shipPicture = SHIP_PICTURES.includes(storageGet(PICTURE_KEY)) ? storageGet(PICTURE_KEY) : SHIP_PICTURES[0];
function renderPictureOption() {
	$("opt-h-ship").textContent = t("optShip");
	$("opt-ship-hint").textContent = t("optShipHint");
	$("opt-ship").replaceChildren(
		...SHIP_PICTURES.map((id) => {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "opt-theme";
			b.setAttribute("role", "radio");
			b.setAttribute("aria-checked", String(shipPicture === id));
			b.textContent = t(`ship_${id}`);
			b.addEventListener("click", () => {
				if (id === shipPicture) return;
				shipPicture = id;
				storageSet(PICTURE_KEY, id);
				renderPictureOption();
				if (lastState) renderState(lastState);
			});
			return b;
		}),
	);
}
// Shields of a ship with one or two faces (per device): as the game sends them (default), or always four sides.
const SIDES_KEY = "sctd-shield-sides";
let shieldSides = SHIELD_SIDES.includes(storageGet(SIDES_KEY)) ? storageGet(SIDES_KEY) : SHIELD_SIDES[0];
setShieldSides(shieldSides);
function renderSidesOption() {
	$("opt-h-sides").textContent = t("optSides");
	$("opt-sides-hint").textContent = t("optSidesHint");
	$("opt-sides").replaceChildren(
		...SHIELD_SIDES.map((id) => {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "opt-theme";
			b.setAttribute("role", "radio");
			b.setAttribute("aria-checked", String(shieldSides === id));
			b.append(optionIcon(`sides_${id}`) ?? "", t(`sides_${id}`));
			b.addEventListener("click", () => {
				if (id === shieldSides) return;
				shieldSides = id;
				storageSet(SIDES_KEY, id);
				setShieldSides(id);
				renderSidesOption();
				if (lastState) renderState(lastState);
			});
			return b;
		}),
	);
}
// Charged ping (per device): charge time of each button in seconds, or a single button to hold.
function renderPingOption() {
	const { times, press } = deck.charge();
	$("opt-h-ping").textContent = t("optPing");
	$("opt-ping-press-label").textContent = t("optPingPress");
	$("opt-ping-press").checked = press;
	$("opt-ping-hint").textContent = t("optPingHint");
	$("opt-ping").replaceChildren(
		...times.map((ms, i) => {
			const label = document.createElement("label");
			label.className = "opt-time";
			const input = document.createElement("input");
			Object.assign(input, { type: "number", min: CHARGE_MIN_MS / 1000, max: CHARGE_MAX_MS / 1000, step: 0.5, value: ms / 1000, disabled: press });
			input.addEventListener("change", () => {
				const now = [...deck.charge().times];
				now[i] = chargeTime(input.value, now[i]);
				input.value = now[i] / 1000;
				deck.setCharge({ times: now });
			});
			label.append(t("optPingButton").replace("{0}", i + 1), input, t("optPingUnit"));
			return label;
		}),
	);
}
$("opt-ping-press").addEventListener("change", (e) => {
	deck.setCharge({ press: e.target.checked });
	renderPingOption();
});
/** Hologram of the ship being flown, `null` when the app icon is shown instead. */
const hologramOf = (status, functions) => (shipPicture === "holo" ? hologramData(status, functions) : null);
const hologramView = createHologramView({ dialog: $("holo"), t: (k) => t(k) });
/** One hologram for the Shields card of the Ship tab, which is built again on every frame. */
const shipTabHologram = ringHologram();

// Where cards fold (per device): on a phone or a tablet only (default), or on a PC too. The `can-fold` class on the
// page turns folding on (view.js, deck.js, style.css, deck.css).
const FOLD_KEY = "sctd-instrument-fold";
let foldPlace = FOLD_PLACES.includes(storageGet(FOLD_KEY)) ? storageGet(FOLD_KEY) : "touch";
const narrowScreen = matchMedia("(max-width: 999px)");
function applyFold() {
	document.body.classList.toggle("can-fold", !overlay && (foldPlace === "all" || narrowScreen.matches));
}
narrowScreen.addEventListener("change", () => {
	applyFold();
	renderFoldAll();
});
applyFold();
function renderFoldOption() {
	$("opt-h-fold").textContent = t("optFold");
	$("opt-fold-hint").textContent = t("optFoldHint");
	$("opt-fold").replaceChildren(
		...FOLD_PLACES.map((id) => {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "opt-theme";
			b.setAttribute("role", "radio");
			b.setAttribute("aria-checked", String(foldPlace === id));
			b.textContent = t(`fold_${id}`);
			b.addEventListener("click", () => {
				if (id === foldPlace) return;
				foldPlace = id;
				storageSet(FOLD_KEY, id);
				renderFoldOption();
				applyFold();
				renderFoldAll();
			});
			return b;
		}),
	);
}

/** Panel of the shown tab, when its cards can fold (not Debug, not a plugin page). */
function foldPanel() {
	if (shownView !== null) return $("panel-myview");
	return TABS.includes(currentTab) && currentTab !== "debug" ? $(`panel-${currentTab}`) : null;
}
/** Titles of the cards of the shown tab that can fold. */
function foldHeads() {
	return [...(foldPanel()?.querySelectorAll("[data-fold]") ?? [])];
}
/** A card is folded when its key is saved, or the other way round for a part closed by default (`data-fold-open`). */
const headFolded = (head) => foldable.isFolded(head.dataset.fold) !== head.hasAttribute("data-fold-open");
/** Shows each card of `scope` folded or open, as saved (the summaries stay as they are). */
function paintFolds(scope) {
	for (const head of scope.querySelectorAll("[data-fold]")) {
		const folded = headFolded(head);
		const box = head.closest("[data-fold-box]");
		if (box?.tagName === "DETAILS") box.open = !folded;
		else box?.classList.toggle("folded", folded);
		if (head.tagName !== "SUMMARY") head.setAttribute("aria-expanded", String(!folded));
	}
}
/**
 * One button, while cards can fold and the shown tab has some: « Open all » as soon as one card is folded, otherwise
 * « Fold all ». On the right of the tab bar on a PC or a phone; in the ☰ menu on a tablet, where the tab bar is
 * full (style.css shows one or the other).
 */
function renderFoldAll() {
	const heads = foldHeads();
	const hidden = !foldable.active() || !heads.length;
	const open = heads.some(headFolded);
	const text = t(open ? "foldOpenAll" : "foldCloseAll");
	for (const b of [$("fold-all"), $("fold-all-top")]) {
		b.hidden = hidden;
		b.classList.toggle("fold-all-close", !open);
		b.title = text;
		b.setAttribute("aria-label", text);
	}
	$("fold-all").querySelector(".fold-all-text").textContent = text;
	$("fold-all-top").querySelector("span").textContent = text;
}
function foldAll() {
	const heads = foldHeads();
	const fold = !heads.some(headFolded);
	// Saved key: folded, or open for a part closed by default.
	const keep = new Set(heads.filter((h) => fold !== h.hasAttribute("data-fold-open")).map((h) => h.dataset.fold));
	const ids = new Set(heads.map((h) => h.dataset.fold));
	foldedCards = [...foldedCards.filter((id) => !ids.has(id)), ...keep];
	storageSet(FOLDED_KEY, JSON.stringify(foldedCards));
	const panel = foldPanel();
	if (panel) paintFolds(panel);
	if (DECK_TABS[currentTab]) deck.redraw();
	renderFoldAll();
}
$("fold-all").addEventListener("click", foldAll);
$("fold-all-top").addEventListener("click", foldAll);

// Résumé du perso en tête de l'onglet Vaisseau (par appareil) ; activé par défaut.
const RECAP_KEY = "sctd-pilot-recap";
let pilotRecap = storageGet(RECAP_KEY) !== "0";
function setPilotRecap(on) {
	pilotRecap = on;
	storageSet(RECAP_KEY, on ? "1" : "0");
	$("opt-recap").checked = on;
	if (lastState) renderPilotRecap(lastState.character);
}
$("opt-recap").addEventListener("change", (e) => setPilotRecap(e.target.checked));

// ---------- Nouvelle version de l'appli (lue sur GitHub par l'appli ; rien n'est téléchargé) ----------
let updateState = null;
let updateBusy = false;
async function loadUpdate(method = "GET", path = "/api/v1/update", body) {
	try {
		const r = await fetch(path, {
			method,
			headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
			...(body ? { body: JSON.stringify(body) } : {}),
		});
		if (r.ok) updateState = await r.json();
	} catch {
		/* appli arrêtée : on réessaiera */
	}
	renderUpdate();
}
function renderUpdate() {
	const u = updateState;
	const fresh = u?.status === "available";
	const badge = $("update-badge");
	badge.hidden = !fresh;
	if (fresh) {
		badge.href = u.url;
		badge.dataset.short = u.latest;
		badge.textContent = `⬆ ${t("updateBadge").replace("{v}", u.latest)}`;
		badge.title = t("updateBadgeTip").replace("{v}", u.latest);
	}
	$("opt-h-update").textContent = t("optUpdate");
	$("update-check").textContent = updateBusy ? t("updateChecking") : t("updateCheck");
	$("update-check").disabled = updateBusy;
	$("opt-update-auto-label").textContent = t("updateAuto");
	$("opt-update-auto").checked = u ? u.auto : true;
	const open = $("update-open");
	open.hidden = !fresh;
	open.textContent = `${t("updateOpen")} ↗`;
	if (fresh) open.href = u.url;
	const box = $("update-state");
	box.className = `update-state ${fresh ? "new" : u?.status === "up_to_date" ? "ok" : ""}`;
	const ago = u?.checkedAt ? t("updateCheckedAgo").replace("{t}", new Date(u.checkedAt).toLocaleString()) : "";
	// Toujours la version actuelle en premier, puis l'état (à jour, nouvelle version, erreur), puis une aide courte.
	let main;
	let sub = ago;
	if (!u || u.status === "unknown") main = t("updateUnknown");
	else if (u.status === "error") main = t("updateError");
	else if (fresh) {
		main = `⬆ ${t("updateAvailable").replace("{v}", u.latest)}`;
		sub = t("updateHow");
	} else main = `${t("updateUpToDate")} ✔`;
	const line = (tag, cls, text) => {
		const e = document.createElement(tag);
		e.className = cls;
		e.textContent = text;
		return e;
	};
	box.replaceChildren(
		line("span", "update-current", t("updateCurrent").replace("{v}", u?.current ?? "?")),
		line("span", "update-main", main),
		line("small", "", sub),
	);
}
$("update-check").addEventListener("click", async () => {
	updateBusy = true;
	renderUpdate();
	await loadUpdate("POST", "/api/v1/update/check");
	updateBusy = false;
	renderUpdate();
});
$("opt-update-auto").addEventListener("change", (e) => loadUpdate("PUT", "/api/v1/update", { auto: e.target.checked }));
// Vérifier maintenant et la vérification automatique sont des réglages de l'appli : sur le PC seulement (jeton admin).
// Une tablette garde l'état et le badge.
if (!ON_PC) {
	$("update-check").hidden = true;
	$("opt-update-auto").closest("label").hidden = true;
}
// L'appli vérifie elle-même (démarrage puis chaque jour) : la page relit l'état de temps en temps.
if (!overlay) {
	loadUpdate();
	setInterval(() => loadUpdate(), 30 * 60 * 1000);
}

// Mode debug (par appareil) : ajoute l'onglet 🐞 Debug, tout le flux brut du jeu.
const DEBUG_KEY = "sctd-debug";
let debugOn = storageGet(DEBUG_KEY) === "1";
const GHOST_KEY = "sctd-ghost";
// Rubrique Performances en tête de l'onglet Debug (tenue à jour par l'événement « state »).
const debugPerf = document.createElement("div");
debugPerf.className = "debug-perf";
debugPerf.hidden = true;
const debugTab = createDebug({
	panel: $("panel-debug"),
	top: debugPerf,
	t: (k) => t(k),
	request: (method, url) => fetch(url, { method, headers: { authorization: `Bearer ${token}` } }),
	onUnauthorized: () => showRefused(),
	lang: () => lang,
});
$("tab-debug").hidden = !debugOn;
// 📡 Ghost signal (per device): the 📡 tab of a view's « Add » menu, any game field in a raw item.
$("opt-ghost").addEventListener("change", (e) => storageSet(GHOST_KEY, e.target.checked ? "1" : "0"));
$("opt-debug").addEventListener("change", (e) => {
	debugOn = e.target.checked;
	storageSet(DEBUG_KEY, debugOn ? "1" : "0");
	$("tab-debug").hidden = !debugOn;
	if (!debugOn && currentTab === "debug") showTab(HOME);
	else renderTabs();
});

function setTheme(next) {
	theme = next;
	applyTheme(theme);
	saveTheme(theme);
	renderOptions();
	sendHostAll();
}

// Plein écran (tablette / téléphone Android, PC) : boutons cachés si le navigateur ne le permet pas (iPhone).
// Deux boutons : « tout » (en-tête et onglets compris) et « cet onglet » (classe tab-only sur <html> : en-tête et
// onglets cachés, un bouton Quitter flottant). Quitter le plein écran du navigateur (Échap) retire aussi tab-only.
const fsDoc = document;
const fsEnabled = fsDoc.fullscreenEnabled === true || fsDoc.webkitFullscreenEnabled === true;
const fsIcon = (d) =>
	`<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const FS_ENTER_ICON = fsIcon("M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5");
const FS_EXIT_ICON = fsIcon("M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5");
// Un cadre et le contenu au milieu : seulement l'onglet.
const FS_TAB_ICON = fsIcon("M3 5h18v14H3zM7 9h10v6H7z");
const fsElement = () => fsDoc.fullscreenElement ?? fsDoc.webkitFullscreenElement ?? null;
const fsRoot = document.documentElement;
function setButton(b, icon, title, pressed) {
	const text = document.createElement("span");
	text.textContent = title;
	b.innerHTML = icon;
	b.append(text);
	b.setAttribute("aria-pressed", String(pressed));
}
function renderFullscreen() {
	const on = fsElement() !== null;
	if (!on) fsRoot.classList.remove("tab-only");
	const tabOnly = fsRoot.classList.contains("tab-only");
	// Coins vers l'extérieur = entrer ; coins vers l'intérieur = sortir.
	const all = $("fullscreen");
	all.hidden = !fsEnabled;
	setButton(all, on ? FS_EXIT_ICON : FS_ENTER_ICON, t(on ? "fullscreenOff" : "fullscreenOn"), on);
	const tab = $("fullscreen-tab");
	tab.hidden = !fsEnabled;
	setButton(tab, FS_TAB_ICON, t("fullscreenTab"), tabOnly);
	tab.title = t("fullscreenTab");
	const exit = $("fullscreen-exit");
	exit.hidden = !tabOnly;
	exit.innerHTML = `${FS_EXIT_ICON}<span>${t("fullscreenExit")}</span>`;
	exit.title = t("fullscreenOff");
}
function enterFullscreen() {
	const p = fsElement() ? undefined : (fsRoot.requestFullscreen ?? fsRoot.webkitRequestFullscreen)?.call(fsRoot);
	return Promise.resolve(p);
}
function exitFullscreen() {
	fsRoot.classList.remove("tab-only");
	const p = fsElement() ? (fsDoc.exitFullscreen ?? fsDoc.webkitExitFullscreen)?.call(fsDoc) : undefined;
	// Refus du navigateur : rien à faire, le bouton reste dans son état.
	Promise.resolve(p).catch(() => {}).finally(renderFullscreen);
}
$("fullscreen").addEventListener("click", () => {
	if (fsElement()) return exitFullscreen();
	enterFullscreen().catch(() => {});
});
$("fullscreen-tab").addEventListener("click", () => {
	if (fsRoot.classList.contains("tab-only")) return exitFullscreen();
	// Déjà en plein écran « tout » : on passe à l'onglet seul sans quitter le plein écran.
	enterFullscreen()
		.then(() => {
			fsRoot.classList.add("tab-only");
			renderFullscreen();
		})
		.catch(() => {});
});
$("fullscreen-exit").addEventListener("click", exitFullscreen);
createTopMenu({ button: $("menu-open"), menu: $("menu"), news: $("menu-news"), pills: [$("plugins-pill"), $("access-pill")] });
for (const ev of ["fullscreenchange", "webkitfullscreenchange"]) document.addEventListener(ev, renderFullscreen);

function renderOptions() {
	renderFullscreen();
	const gear = document.createElement("span");
	gear.textContent = t("optionsTitle");
	$("options-open").replaceChildren("⚙ ", gear);
	if (gameAttention) $("options-open").append(attentionBadge());
	$("options-title").textContent = t("optionsTitle");
	$("opt-h-look").textContent = t("optLook");
	$("opt-h-lang").textContent = t("optLang");
	$("opt-h-numbers").textContent = t("optNumbers");
	renderNumbersOption();
	renderHeadingOption();
	renderLightsOption();
	renderPictureOption();
	renderSidesOption();
	renderPingOption();
	renderFoldOption();
	$("opt-h-danger").textContent = t("optDanger");
	$("opt-danger-label").textContent = t("optDangerLabel");
	$("opt-danger").checked = dangerAlert;
	$("opt-h-recap").textContent = t("optRecap");
	$("opt-recap-label").textContent = t("optRecapLabel");
	renderUpdate();
	$("opt-recap").checked = pilotRecap;
	$("opt-h-advanced").textContent = t("optAdvanced");
	$("opt-debug-label").textContent = t("optDebugLabel");
	$("opt-debug").checked = debugOn;
	$("opt-ghost-label").textContent = t("optGhostLabel");
	$("opt-ghost").checked = storageGet(GHOST_KEY) === "1";
	$("opt-h-auto").textContent = t("optAuto");
	$("opt-h-lan").textContent = t("optLan");
	$("opt-h-help").textContent = t("optSetup");
	$("opt-h-news").textContent = t("newsOpen");
	$("opt-h-about").textContent = t("about");
	for (const id of ["auto", "lan", "plugins", "access", "overlays", "logs", "help", "news", "about"]) $(`opt-${id}-hint`).textContent = t(`optHint_${id}`);
	$("opt-search").placeholder = t("optSearch");
	$("opt-search").setAttribute("aria-label", t("optSearch"));
	$("opt-setup").textContent = t("optSetupOpen");
	$("options-close").textContent = t("close");
	$("opt-themes").setAttribute("aria-label", t("optLook"));
	$("opt-themes").replaceChildren(
		...THEMES.map(({ id, accent }) => {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "opt-theme";
			b.setAttribute("role", "radio");
			b.setAttribute("aria-checked", String(theme.id === id));
			const dot = document.createElement("span");
			dot.className = "opt-dot";
			dot.style.background = accent;
			b.append(dot, t(`theme_${id}`));
			// Changer de thème remet l'accent de ce thème.
			b.addEventListener("click", () => setTheme({ id, accent: "" }));
			return b;
		}),
	);
	$("opt-accent-label").textContent = t("optAccent");
	$("opt-accent").value = theme.accent || themeAccent(theme.id);
	$("opt-accent-reset").textContent = t("optAccentReset");
	$("opt-accent-reset").hidden = !theme.accent;
	renderOptionTabs();
}

// ---------- ⚙ Options in tabs (static/options-tabs.js) ----------
// The sections stay as they are (other modules find them by id); they are moved once into one panel per tab.
let optionsTab = "display";
/** The game refuses the passphrase: « ! » on the ⚙ Options button and on the Game tab. */
let gameAttention = false;
const optPanels = new Map();
for (const tab of OPT_TABS) {
	const panel = document.createElement("div");
	panel.id = `opt-panel-${tab.id}`;
	panel.className = "opt-panel";
	panel.setAttribute("role", "tabpanel");
	panel.setAttribute("aria-labelledby", `opt-tab-${tab.id}`);
	panel.hidden = true;
	const head = document.createElement("p");
	head.className = "opt-panel-head";
	const name = document.createElement("span");
	name.className = "opt-panel-name";
	head.append(name);
	if (tab.device) {
		const tag = document.createElement("span");
		tag.className = "opt-device";
		head.append(tag);
	}
	panel.append(head);
	for (const group of tab.groups) {
		const box = document.createElement("div");
		box.className = "opt-group";
		if (group.key) {
			const title = document.createElement("p");
			title.className = "opt-group-name";
			title.dataset.key = group.key;
			box.append(title);
		}
		for (const id of group.sections) {
			const section = $(id);
			if (section) box.append(section);
		}
		panel.append(box);
	}
	$("opt-panels").append(panel);
	optPanels.set(tab.id, panel);
}
/** Shown on this device: present and not `hidden` (Tablet / phone hides its button instead). A search changes nothing here. */
const sectionShown = (id) => {
	const s = $(id);
	return !!s && !s.hidden && !s.querySelector("#lan-open[hidden]");
};

function attentionBadge() {
	const b = document.createElement("span");
	b.className = "opt-badge";
	b.textContent = "!";
	b.title = t("optNeedsAttention");
	b.setAttribute("aria-label", t("optNeedsAttention"));
	return b;
}

/** Tab buttons, built once (rebuilding them would lose the keyboard focus); renderOptionTabs only updates them. */
const optTabButtons = new Map();
for (const tab of OPT_TABS) {
	const b = document.createElement("button");
	b.type = "button";
	b.className = "opt-tab";
	b.id = `opt-tab-${tab.id}`;
	b.dataset.tab = tab.id;
	b.setAttribute("role", "tab");
	b.setAttribute("aria-controls", `opt-panel-${tab.id}`);
	const icon = document.createElement("span");
	icon.className = "opt-tab-icon";
	icon.setAttribute("aria-hidden", "true");
	icon.textContent = tab.icon;
	const name = document.createElement("span");
	name.className = "opt-tab-name";
	b.append(icon, name);
	b.addEventListener("click", () => selectOptionTab(tab.id));
	$("opt-tablist").append(b);
	optTabButtons.set(tab.id, b);
}
/** Tabs shown at the last render: the observer below only redraws when this changes. */
let shownTabs = "";

function renderOptionTabs() {
	const visible = visibleTabs(sectionShown);
	const query = $("opt-search").value.trim();
	const searching = query !== "";
	shownTabs = visible.join();
	if (!visible.includes(optionsTab)) optionsTab = visible[0] ?? "display";
	for (const tab of OPT_TABS) {
		const b = optTabButtons.get(tab.id);
		const on = tab.id === optionsTab;
		// While searching, the results come from every tab: none is marked as open.
		b.setAttribute("aria-selected", String(on && !searching));
		b.tabIndex = on ? 0 : -1;
		b.hidden = !visible.includes(tab.id);
		b.title = t(tab.key);
		b.querySelector(".opt-tab-name").textContent = t(tab.key);
		const badge = b.querySelector(".opt-badge");
		const want = tab.id === "game" && gameAttention;
		if (want && !badge) b.append(attentionBadge());
		else if (!want && badge) badge.remove();
		else if (badge) badge.title = t("optNeedsAttention");
	}
	let found = 0;
	for (const tab of OPT_TABS) {
		const panel = optPanels.get(tab.id);
		panel.querySelector(".opt-panel-name").textContent = t(tab.key);
		const tag = panel.querySelector(".opt-panel-head .opt-device");
		if (tag) tag.textContent = t("optThisDevice");
		for (const title of panel.querySelectorAll(".opt-group-name")) title.textContent = t(title.dataset.key);
		let inTab = 0;
		for (const id of sectionsOf(tab)) {
			const match = !searching || matchesSearch(query, `${$(id)?.textContent} ${t(`optFind_${id}`)}`);
			$(id)?.classList.toggle("opt-nomatch", !match);
			if (match && sectionShown(id)) inTab++;
		}
		for (const box of panel.querySelectorAll(".opt-group")) {
			box.classList.toggle("opt-nomatch", ![...box.querySelectorAll(".opt-section")].some((s) => sectionShown(s.id) && !s.classList.contains("opt-nomatch")));
		}
		found += inTab;
		const hide = searching ? !inTab : tab.id !== optionsTab;
		if (panel.hidden !== hide) panel.hidden = hide;
	}
	$("opt-search-none").hidden = !searching || found > 0;
	$("opt-search-none").textContent = t("optSearchNone").replace("{0}", query);
	$("opt-advanced-device").textContent = t("optThisDevice");
}

function selectOptionTab(id, focus = false) {
	optionsTab = id;
	storageSet(OPT_TAB_KEY, id);
	$("opt-search").value = "";
	renderOptionTabs();
	$("opt-panels").scrollTop = 0;
	if (focus) $(`opt-tab-${id}`)?.focus();
}

$("opt-tablist").addEventListener("keydown", (e) => {
	const shown = [...$("opt-tablist").querySelectorAll(".opt-tab:not([hidden])")].map((b) => b.dataset.tab);
	const i = shown.indexOf(optionsTab);
	if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
	const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
	let next;
	if (step) next = shown[(i + step + shown.length) % shown.length];
	else if (e.key === "Home") next = shown[0];
	else if (e.key === "End") next = shown[shown.length - 1];
	if (!next) return;
	e.preventDefault();
	selectOptionTab(next, true);
});

$("opt-search").addEventListener("input", () => {
	renderOptionTabs();
	$("opt-panels").scrollTop = 0;
});
// Esc empties the search first; a second one closes Options.
$("opt-search").addEventListener("keydown", (e) => {
	if (e.key !== "Escape" || !e.target.value) return;
	e.preventDefault();
	e.target.value = "";
	renderOptionTabs();
});

// A section hidden or shown later (plugins, access, logs answer after a delay): update the tabs.
new MutationObserver((records) => {
	if (!$("options").open) return;
	if (!records.some((r) => !r.target.classList?.contains("opt-panel"))) return;
	// Many `hidden` writes keep the same value (the passphrase block redraws every 2 s): redraw only on a real change.
	const visible = visibleTabs(sectionShown);
	if (visible.join() !== shownTabs || !visible.includes(optionsTab)) renderOptionTabs();
}).observe($("opt-panels"), { attributes: true, attributeFilter: ["hidden"], subtree: true });

/** Opens ⚙ Options on `tab`, else on the Game tab when it needs attention, else on the last tab used. */
function showOptions(tab) {
	const visible = visibleTabs(sectionShown);
	optionsTab = tab && visible.includes(tab) ? tab : startTab(storageGet(OPT_TAB_KEY), visible, gameAttention);
	$("opt-search").value = "";
	renderOptions();
	$("options").showModal();
	// Not the search field: on a phone it would open the keyboard.
	$(`opt-tab-${optionsTab}`)?.focus();
	$("opt-panels").scrollTop = 0;
}

/** Passphrase state read by static/passphrase.js (every 5 s, 2 s while Options is open). */
function setGameAttention(status) {
	const next = needsAttention(status);
	if (next === gameAttention) return;
	gameAttention = next;
	const open = $("options-open");
	open.querySelector(".opt-badge")?.remove();
	if (gameAttention) open.append(attentionBadge());
	renderOptionTabs();
}
$("opt-accent").addEventListener("input", (e) => setTheme({ id: theme.id, accent: e.target.value }));
$("opt-accent-reset").addEventListener("click", () => setTheme({ id: theme.id, accent: "" }));
$("opt-setup").addEventListener("click", () => setup.open());
$("options-open").addEventListener("click", () => showOptions());
// Boutons qui ouvrent une autre fenêtre (À propos, QR code, vue auto, tuto) : fermer d'abord les options (avant
// leur propre action). Cette fenêtre reçoit, à côté de « Fermer », un bouton « ← Options » qui y ramène ;
// « Fermer » et Échap ferment toujours tout.
$("options").addEventListener(
	"click",
	(e) => {
		const leave = e.target.closest?.("[data-leave]");
		if (!leave) return;
		const tab = tabOfSection(leave.closest(".opt-section")?.id);
		if (tab) $(leave.dataset.leave).dataset.optTab = tab;
		markFromOptions($(leave.dataset.leave));
		$("options").close();
	},
	true,
);

function markFromOptions(dialog) {
	dialog.dataset.fromOptions = "1";
	if (dialog.open) addBackButton(dialog);
}

function addBackButton(dialog) {
	const forms = dialog.querySelectorAll('form[method="dialog"]');
	const foot = forms[forms.length - 1];
	if (!foot || foot.querySelector(".opt-back")) return;
	const back = document.createElement("button");
	back.type = "button";
	back.className = "opt-back";
	back.textContent = dialog.backLabel?.() ?? t("backToOptions");
	back.addEventListener("click", () => {
		// A window showing a sub-screen (a plugin's rights) goes back to its own list first.
		if (dialog.goBack?.()) return;
		dialog.dataset.backToOptions = "1";
		dialog.close();
	});
	foot.prepend(back);
}

// Toute fenêtre d'⚙ Options (bouton « data-leave ») a son bouton « Retour aux Options », même ouverte d'ailleurs
// (pastille « 🧩 N plugins » du haut, onglet 🧩) : la liste vient de la page, une nouvelle fenêtre l'a donc sans rien
// ajouter ici.
for (const id of new Set([...document.querySelectorAll("#options [data-leave]")].map((b) => b.dataset.leave))) {
	const dialog = $(id);
	// Ouverture (parfois après un chargement, ex. QR code) et contenu refait (langue) : remettre le bouton.
	new MutationObserver(() => {
		if (!dialog.open) return;
		addBackButton(dialog);
		// Its label follows the screen shown (« ← Plugins » inside a plugin, else « ← Options »).
		const back = dialog.querySelector(".opt-back");
		const label = dialog.backLabel?.() ?? t("backToOptions");
		if (back && back.textContent !== label) back.textContent = label;
		const title = dialog.backTitle?.() ?? "";
		if (back && back.title !== title) back.title = title;
	}).observe(dialog, { attributes: true, attributeFilter: ["open"], childList: true, subtree: true });
	dialog.addEventListener("close", () => {
		const back = dialog.dataset.backToOptions;
		const tab = dialog.dataset.fromOptions ? dialog.dataset.optTab : undefined;
		delete dialog.dataset.fromOptions;
		delete dialog.dataset.backToOptions;
		delete dialog.dataset.optTab;
		dialog.querySelector(".opt-back")?.remove();
		if (!back) return;
		// Back to the tab the window was opened from; opened elsewhere (🧩 pill): the usual opening tab.
		showOptions(tab);
	});
}
$("about-open").addEventListener("click", () => {
	renderAbout();
	$("about").showModal();
});

// ---------- Onglets ----------
// Onglets fixes, puis un onglet par vue (« view:<id> ») ; « ＋ » crée une vue. Téléphone : liste déroulante.
const TABS = ["character", "quick", "rpg", "ship", "instrument", "debug"];
const TAB_TEXT = { character: "tabCharacter", quick: "tabQuick", rpg: "tabRpg", ship: "tabShip", instrument: "tabInstrument", debug: "tabDebug" };
/** Default tabs the player can change in place (`VIEW_TABS` in src/web/view.ts). */
const EDIT_TABS = ["character", "quick", "rpg", "ship", "instrument"];
/** Those changed by the player, shown as a view of theirs in place of the original. */
let changedTabs = new Set();
/** Default tab open for editing, nothing saved yet. */
let tabInEdit = null;
/** Id of the view shown (`null`: the original tab, Debug, a plugin page). */
let shownView = null;
/** Default tabs always drawn as a view, from their template. */
const VIEW_TABS = ["ship"];
/** View to show for a tab. The overlays of a card keep the original tabs, which hold these cards. */
function viewOf(name) {
	if (!overlay && EDIT_TABS.includes(name) && (VIEW_TABS.includes(name) || changedTabs.has(name) || tabInEdit === name)) return `tab-${name}`;
	return viewId(name);
}
/** Tabs drawn by static/deck.js, and the deck page each one shows. */
const DECK_TABS = { character: "actor", quick: "keys", rpg: "sheet" };
const MAX_VIEWS = 10;
const ADD = "__add";
/** Vues connues (nom et id), dans l'ordre des onglets ; `null` tant que l'appli ne les a pas envoyées. */
let viewTabs = null;
/**
 * Tab opened when the asked one does not exist (former Grid tab, Debug turned off…): the first view, checked against the
 * views once they are known (Character when there is none).
 */
const HOME = "view:main";
let currentTab = HOME;
/** Former Grid tab open on this device (read before the first tab choice overwrites it): « Quick commands » replaces it. */
let formerGrid = !viewParam && storageGet(TAB_KEY) === "grid";

const viewId = (tab) => (tab.startsWith("view:") ? tab.slice(5) : null);

function renderTabs() {
	const box = $("view-tabs");
	const list = viewTabs ?? [];
	// Boutons gardés tant que les vues sont les mêmes (le focus clavier reste sur l'onglet choisi).
	if ([...box.children].map((b) => b.dataset.id).join("\n") !== list.map((v) => v.id).join("\n")) {
		const focused = document.activeElement?.closest?.("#view-tabs button")?.dataset.id;
		box.replaceChildren(
			...list.map((v) => {
				const b = document.createElement("button");
				b.type = "button";
				b.id = `tab-view-${v.id}`;
				b.dataset.id = v.id;
				b.setAttribute("role", "tab");
				b.setAttribute("aria-controls", "panel-myview");
				b.addEventListener("click", () => userShowTab(`view:${v.id}`));
				return b;
			}),
		);
		if (focused) document.getElementById(`tab-view-${focused}`)?.focus();
	}
	list.forEach((v, i) => {
		const b = box.children[i];
		b.textContent = v.name || t("viewNameEmpty");
		b.setAttribute("aria-selected", String(currentTab === `view:${v.id}`));
	});
	const shown = viewId(currentTab);
	if (shown || shownView) $("panel-myview").setAttribute("aria-labelledby", shown ? `tab-view-${shown}` : `tab-${currentTab}`);
	for (const tab of EDIT_TABS) {
		const b = $(`tab-${tab}`);
		b.classList.toggle("tab-changed", changedTabs.has(tab));
		b.title = changedTabs.has(tab) ? t("tabChanged") : "";
	}
	$("view-add").hidden = !viewTabs || viewTabs.length >= MAX_VIEWS;
	renderPluginTabs();
	const select = $("tab-select");
	const options = tabChoices();
	if (viewTabs && viewTabs.length < MAX_VIEWS) options.push([ADD, `＋ ${t("addView")}`]);
	select.replaceChildren(
		...options.map(([value, text]) => {
			const o = document.createElement("option");
			o.value = value;
			o.textContent = changedTabs.has(value) ? `${text} •` : text;
			return o;
		}),
	);
	select.value = barTab(currentTab, pluginPages ?? []);
}

/** Every tab of the bar, as [target, label]: app tabs, the player's views, then plugin pages (`settings`: their shared one). */
function tabChoices({ debug = debugOn, settings = true } = {}) {
	return [
		...TABS.filter((tab) => tab !== "debug" || debug).map((tab) => [tab, t(TAB_TEXT[tab])]),
		...(viewTabs ?? []).map((v) => [`view:${v.id}`, v.name || t("viewNameEmpty")]),
		...pluginTabs(pluginPages ?? [], t("pluginTabSettings")).filter((p) => settings || p.tab !== SETTINGS_TAB).map((p) => [p.tab, p.label]),
	];
}
function showTab(name) {
	if (name === SETTINGS_TAB) name = settingsTarget(pluginPages ?? [], storageGet(SETTINGS_KEY)) ?? HOME;
	const id = viewId(name);
	const plugin = pluginTabId(name);
	if ((!TABS.includes(name) && id === null && plugin === null) || (name === "debug" && !debugOn)) name = viewTabs?.[0] ? `view:${viewTabs[0].id}` : HOME;
	// Plugin page no longer shown (consent removed, plugin gone): first view, once the list is known.
	// (a plugin of the shared settings tab: another one of that tab first).
	if (plugin !== null && pluginPages && !pluginPages.some((p) => p.id === plugin)) name = (storageGet(SETTINGS_KEY) === plugin && settingsTarget(pluginPages, null)) || (viewTabs?.[0] ? `view:${viewTabs[0].id}` : HOME);
	// Vue inconnue (supprimée, lien périmé) : première vue, dès que la liste est connue.
	if (id !== null && viewTabs && !viewTabs.some((v) => v.id === id)) name = viewTabs[0] ? `view:${viewTabs[0].id}` : "character";
	currentTab = name;
	if (barTab(name, pluginPages ?? []) === SETTINGS_TAB) storageSet(SETTINGS_KEY, pluginTabId(name));
	if (tabInEdit !== name) tabInEdit = null;
	shownView = viewOf(name);
	for (const tab of TABS) {
		$(`panel-${tab}`).hidden = tab !== name || shownView !== null;
		$(`tab-${tab}`).setAttribute("aria-selected", String(tab === name));
	}
	if (DECK_TABS[name] && shownView === null) deck.mount($(`panel-${name}`), DECK_TABS[name]);
	$("panel-myview").hidden = shownView === null;
	$("panel-plugin").hidden = pluginTabId(name) === null;
	storageSet(TAB_KEY, name);
	try {
		if (!overlay) sessionStorage.setItem(TAB_KEY, name);
	} catch {}
	renderTabs();
	myView?.show(shownView, !overlay && EDIT_TABS.includes(name) ? name : null);
	myView?.setVisible(shownView !== null);
	$("pilot-recap").hidden = true;
	debugTab.setVisible(name === "debug");
	renderPluginPage();
	// Hidden tabs are not redrawn on live updates: draw the opened one at once.
	if (lastState) renderState(lastState);
	renderFoldAll();
}
/** Onglet choisi à la main : le changement de vue automatique le respecte jusqu'au prochain changement de position. */
/** Tabs chosen by hand so far (an automatic opening never overrides a newer choice). */
let userMoves = 0;
function userShowTab(name) {
	userMoves++;
	autoSwitch?.userNavigated();
	showTab(name);
}
for (const tab of TABS) $(`tab-${tab}`).addEventListener("click", () => userShowTab(tab));

function addView() {
	myView.openNewView((id) => {
		if (!id) return renderTabs();
		userShowTab(`view:${id}`);
		myView.editName();
	});
}
$("view-add").addEventListener("click", addView);
$("tab-select").addEventListener("change", (e) => (e.target.value === ADD ? addView() : userShowTab(e.target.value)));

// ---------- 🧩 Plugin pages: a plugin's own web page in a tab (accepted by the player), through the app's relay ----------
const LOCAL_PAGE = isLocalPage(location.hostname);
/** Accepted plugin pages (`GET /api/v1/plugins/pages`); `null` until read. */
let pluginPages = null;
/** A plugin page was accepted when this page loaded (its frame rule then allows the app's own address). */
let relayAllowed = false;
/** Time of the last automatic reload for a plugin page (this browser tab only). */
const PLUGIN_RELOAD_KEY = "sctd-plugin-reload";
/** One frame per plugin, kept while switching tabs (its page is not reloaded each time). */
const pluginFrames = new Map();

/**
 * The app's language and theme to a plugin page frame (`sct.host`). Its origin is opaque (sandbox), hence `"*"`: the
 * message only holds colors and a language.
 */
function sendHost(frame) {
	frame.contentWindow?.postMessage(hostMessage(lang, getComputedStyle(document.documentElement)), "*");
}
/** To every plugin page frame on screen (theme or language changed). */
const sendHostAll = () => pluginFrames.forEach((f) => f.isConnected && sendHost(f));

/** New frame and ticket for this plugin page (↻ Reload, or asked by the page itself). */
function renewPluginPage(id) {
	pluginFrames.delete(id);
	pluginTickets.delete(id);
	loadPluginPages();
}
/** Last renewal asked by each plugin page (`sct.renew`, at most once every 10 s). */
const pluginRenewals = new Map();
// A page whose ticket ended (403 ticket_invalid, e.g. the app restarted) asks for a new one: only from one of our
// plugin frames, the same as its ↻ Reload button.
window.addEventListener("message", (e) => {
	const id = renewTarget(pluginFrames, pluginRenewals, e, Date.now());
	if (id) renewPluginPage(id);
});
/** Ticket of each relayed page, `{ ticket, expiresAt }` (one hour, renewed before its end). */
const pluginTickets = new Map();
async function relayTicket(id) {
	if (pluginTickets.has(id)) return pluginTickets.get(id).ticket;
	try {
		const r = await fetch(`/api/v1/plugins/${encodeURIComponent(id)}/page-ticket`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
		if (!r.ok) return null;
		const t = await r.json();
		pluginTickets.set(id, t);
		return t.ticket;
	} catch {
		return null;
	}
}

/** Plugin pages being opened: the tab is drawn again meanwhile (every 5 s, on a click). */
const pluginOpening = new Set();
const openPage = (id) =>
	openTicket({
		ticket: () => relayTicket(id),
		forget: () => pluginTickets.delete(id),
		open: (ticket) =>
			fetch(`/plugin-pages/${encodeURIComponent(id)}/${ticket}/`, { credentials: "omit" }).then(
				(r) => r.status,
				() => 0,
			),
	});

/**
 * Icon of each plugin page, `{ port, url }` (object URL of its favicon, through the relay; url null when it has
 * none), looked up while its page runs and can be shown here, again after it stops or changes port. The name next
 * to it stays the one the app writes.
 */
const pluginIcons = new Map();
async function loadPluginIcon(page) {
	const held = pluginIcons.get(page.id);
	if (iconStale(held, page)) {
		if (held.url) URL.revokeObjectURL(held.url);
		pluginIcons.delete(page.id);
	}
	if (pluginIcons.has(page.id) || pageContent(page, { local: LOCAL_PAGE, relayAllowed }).kind !== "relay") return;
	const entry = { port: page.port, url: null };
	pluginIcons.set(page.id, entry);
	const ticket = await openPage(page.id);
	if (!ticket) return pluginIcons.delete(page.id);
	const base = `/plugin-pages/${encodeURIComponent(page.id)}/${ticket}/`;
	try {
		const html = await fetch(base, { credentials: "omit" }).then((r) => (r.ok ? r.text() : ""));
		const r = await fetch(iconHref(html, base), { credentials: "omit" });
		const blob = r.ok ? await r.blob() : null;
		if (!blob || !iconOk(blob.type, blob.size) || pluginIcons.get(page.id) !== entry) return;
		entry.url = URL.createObjectURL(blob);
		renderTabs();
	} catch {
		/* no icon: 🧩 stays */
	}
}

async function loadPluginPages() {
	if (!token || overlay) return;
	try {
		const r = await fetch("/api/v1/plugins/pages", { headers: { authorization: `Bearer ${token}` } });
		if (!r.ok) return;
		const list = (await r.json()).pages;
		const first = pluginPages === null;
		pluginPages = list;
		if (first) relayAllowed = list.length > 0;
		for (const page of list) loadPluginIcon(page);
		if (pluginTabId(currentTab) !== null) return showTab(currentTab);
		renderTabs();
	} catch {
		/* app stopped: next round */
	}
}
function renderPluginTabs() {
	const box = $("plugin-tabs");
	const tabs = pluginTabs(pluginPages ?? [], t("pluginTabSettings"));
	const selected = barTab(currentTab, pluginPages ?? []);
	if ([...box.children].map((b) => b.dataset.tab).join("\n") !== tabs.map((p) => p.tab).join("\n")) {
		box.replaceChildren(
			...tabs.map((p) => {
				const b = document.createElement("button");
				b.type = "button";
				b.dataset.tab = p.tab;
				b.setAttribute("role", "tab");
				b.setAttribute("aria-controls", "panel-plugin");
				b.addEventListener("click", () => userShowTab(p.tab));
				return b;
			}),
		);
	}
	tabs.forEach((p, i) => {
		const b = box.children[i];
		const icon = pluginIcons.get(pluginTabId(p.tab))?.url;
		if (icon) {
			// Its page's own icon instead of 🧩; the name is still written by the app.
			if (b.querySelector("img")?.src !== icon || b.lastChild?.textContent !== ` ${p.name}`) {
				const img = document.createElement("img");
				img.className = "plugin-ico";
				img.src = icon;
				img.alt = "";
				b.replaceChildren(img, document.createTextNode(` ${p.name}`));
			}
		} else b.textContent = p.label;
		b.setAttribute("aria-selected", String(selected === p.tab));
	});
	renderSettingsList(selected === SETTINGS_TAB);
}

/** Left of the shared settings tab (above the page on a phone): the plugins set up there, the open one marked. */
function renderSettingsList(open) {
	const box = $("plugin-list");
	box.hidden = !open;
	$("panel-plugin").classList.toggle("with-list", open);
	if (!open) return;
	box.setAttribute("aria-label", t("pluginTabSettings"));
	const pages = settingsPages(pluginPages ?? []);
	// Buttons kept while the plugins are the same (the keyboard focus stays on the chosen one).
	if ([...box.children].map((b) => b.dataset.id).join("\n") !== pages.map((p) => p.id).join("\n")) {
		box.replaceChildren(
			...pages.map((p) => {
				const b = document.createElement("button");
				b.type = "button";
				b.dataset.id = p.id;
				b.addEventListener("click", () => userShowTab(`plugin:${p.id}`));
				return b;
			}),
		);
	}
	pages.forEach((p, i) => {
		const b = box.children[i];
		b.setAttribute("aria-current", String(pluginTabId(currentTab) === p.id));
		const url = pluginIcons.get(p.id)?.url;
		const state = t(`pluginTabState_${p.state}`) || p.state;
		const drawn = JSON.stringify([url, p.name, p.state, state]);
		if (b.dataset.drawn === drawn) return;
		b.dataset.drawn = drawn;
		const icon = document.createElement(url ? "img" : "span");
		icon.className = "plugin-list-ico";
		if (url) Object.assign(icon, { src: url, alt: "" });
		else icon.textContent = "🧩";
		const name = document.createElement("b");
		name.textContent = p.name;
		const line = document.createElement("small");
		line.append(pluginDot(p.state), document.createTextNode(` ${state}`));
		const text = document.createElement("span");
		text.append(name, line);
		b.replaceChildren(icon, text);
	});
}

function pluginDot(state) {
	const dot = document.createElement("span");
	dot.className = `plugin-dot ${state === "running" ? "ok" : state === "failed" ? "bad" : ""}`;
	return dot;
}

/** Content of the shown 🧩 tab: strip (state, address, reload) and the frame, or a sentence saying why not. */
function renderPluginPage() {
	const id = pluginTabId(currentTab);
	const strip = $("plugin-strip");
	const body = $("plugin-body");
	const page = id === null ? undefined : pluginPages?.find((p) => p.id === id);
	if (!page) {
		strip.replaceChildren();
		body.replaceChildren();
		return;
	}
	const c = pageContent(page, { local: LOCAL_PAGE, relayAllowed });
	const parts = [pluginDot(page.state), document.createTextNode(` ${t(`pluginTabState_${page.state}`) || page.state}`)];
	if (LOCAL_PAGE) {
		const addr = document.createElement("code");
		addr.textContent = `http://127.0.0.1:${page.port}`;
		parts.push(document.createTextNode(" · "), addr);
	} else if (c.kind === "relay") parts.push(document.createTextNode(` · ${t("pluginTabViaApp")}`));
	const spacer = document.createElement("span");
	spacer.className = "plugin-sp";
	parts.push(spacer);
	if (c.kind === "relay") {
		const reload = document.createElement("button");
		reload.type = "button";
		reload.textContent = `↻ ${t("pluginTabReload")}`;
		// A new ticket (the old one may have ended while the tablet slept).
		reload.addEventListener("click", () => renewPluginPage(page.id));
		parts.push(reload);
	}
	strip.replaceChildren(...parts);

	const message = (icon, title, text, action) => {
		const box = document.createElement("div");
		box.className = `plugin-state${page.state === "failed" ? " bad" : ""}`;
		const big = document.createElement("span");
		big.className = "plugin-big";
		big.textContent = icon;
		const b = document.createElement("b");
		b.textContent = title.replaceAll("{name}", page.name);
		const p = document.createElement("span");
		p.textContent = text;
		box.append(big, b, p);
		if (action) {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.textContent = action.label;
			btn.addEventListener("click", action.run);
			box.append(btn);
		}
		body.replaceChildren(box);
	};
	const openPlugins = { label: t("pluginTabOpenPlugins"), run: () => $("plugins-open").click() };
	if (c.kind === "pc_only") return message("🖥", t("pluginTabPcOnly"), t("pluginTabPcOnlyText"));
	if (c.kind === "relay") {
		if (page.answering === false) return message("⏳", t("pluginTabNoAnswer"), t("pluginTabNoAnswerText"));
		// Less than 5 minutes left on its ticket: a new frame with a new ticket (checked every 5 s with the pages list).
		const held = pluginTickets.get(page.id);
		if (held && ticketNeedsRenewal(held.expiresAt, Date.now())) {
			pluginTickets.delete(page.id);
			pluginFrames.delete(page.id);
		}
		const shown = pluginFrames.get(page.id);
		if (shown) {
			if (body.firstChild !== shown || body.childElementCount !== 1) body.replaceChildren(shown);
			return;
		}
		// Never the page of another plugin while this one opens.
		if (body.firstChild?.nodeName === "IFRAME") body.replaceChildren();
		if (pluginOpening.has(page.id)) return;
		pluginOpening.add(page.id);
		openPage(page.id).then((ticket) => {
			pluginOpening.delete(page.id);
			if (pluginTabId(currentTab) !== page.id) return;
			// Tried again with the next pages list (every 5 s).
			if (!ticket) return message("⏳", t("pluginTabNoAnswer"), t("pluginTabNoAnswerText"));
			const frame = document.createElement("iframe");
			frame.className = "plugin-frame";
			// Served from the app's own address: fully isolated (no allow-same-origin), so it cannot reach the app's storage.
			frame.setAttribute("sandbox", "allow-scripts allow-forms");
			frame.setAttribute("referrerpolicy", "no-referrer");
			frame.title = page.name;
			// Each load (moved in the page, new ticket): the page gets the app's language and theme again.
			frame.addEventListener("load", () => sendHost(frame));
			frame.src = `/plugin-pages/${encodeURIComponent(page.id)}/${ticket}/`;
			pluginFrames.set(page.id, frame);
			body.replaceChildren(frame);
		});
		return;
	}
	if (c.kind === "reload") {
		// First plugin page accepted since this page loaded: loaded again by itself, on the same tab.
		try {
			if (autoReload({ windowOpen: !!document.querySelector("dialog[open]"), last: Number(sessionStorage.getItem(PLUGIN_RELOAD_KEY)), now: Date.now() })) {
				sessionStorage.setItem(PLUGIN_RELOAD_KEY, String(Date.now()));
				return location.reload();
			}
		} catch {
			/* no storage: the button */
		}
		return message("↻", t("pluginTabReloadApp"), t("pluginTabReloadAppText"), { label: t("pluginTabReloadAppButton"), run: () => location.reload() });
	}
	if (c.kind === "state") {
		const icon = { failed: "⚠", changed: "🔒" }[c.state] ?? "⏸";
		const key = c.state === "failed" || c.state === "changed" ? c.state : "stopped";
		return message(icon, t(`pluginTabTitle_${key}`), t(`pluginTabText_${key}`), openPlugins);
	}
}

// ---------- Retour ✔ / ⚠ sur un bouton ----------
function flashOn(el, kind) {
	const f = el.querySelector(".flash");
	f.textContent = kind === "ok" ? "✔" : "⚠";
	f.className = `flash ${kind}`;
	setTimeout(() => (f.className = "flash"), 600);
}

// ---------- Cartes (constantes, instruments) ----------
function card(item) {
	const el = document.createElement("div");
	el.className = `card level-${item.level ?? "none"}`;
	const text = num(item.text);
	const value = text === "—" || !item.unit ? text : `${text} ${item.unit}`;
	el.innerHTML = '<div class="label"></div><div class="value"></div>';
	el.querySelector(".label").textContent = item.label;
	el.querySelector(".value").textContent = value;
	if (typeof item.percent === "number") {
		const bar = document.createElement("div");
		bar.className = "bar";
		bar.innerHTML = "<i></i>";
		bar.firstChild.style.width = `${Math.round(item.percent)}%`;
		// The game lowered the max (an injury): the part out of reach is hatched, and the label says the max.
		if (typeof item.cap === "number" && item.cap < 100) {
			const blocked = document.createElement("b");
			blocked.className = "gblock";
			blocked.style.width = `${100 - item.cap}%`;
			bar.append(blocked);
			el.querySelector(".label").textContent = `${item.label} · ${t("deckCap").replace("{0}", `${Math.floor(item.cap)} %`)}`;
		}
		el.append(bar);
	}
	return el;
}

/**
 * Shields card: a red crossed-out shield when every face is at 0, a grey one when they are switched off (`off`, see
 * `shieldsOff`), « ▲ recharging » under the label, then the faces drawn around the ship.
 */
function shieldsCard(item, sh, off, hologram) {
	const el = card(sh.down ? { ...item, text: "", unit: "", level: off ? "none" : "bad" } : item);
	if (sh.down) {
		const word = t(off ? "shieldsOff" : "shieldsDown");
		const value = el.querySelector(".value");
		value.className = "value value-icon";
		value.title = word;
		value.setAttribute("aria-label", word);
		value.append(shieldIcon(off ? "off" : "down"));
	}
	if (sh.recharging) el.querySelector(".label").textContent = `${item.label} ▲ ${t("shieldsRecharging")}`;
	// The faces around the ship of the app icon: a bubble for one face, front / back for two, four quarters for four.
	const ring = document.createElement("div");
	ring.className = "shield-ring";
	const drawing = shieldDrawing("shield_ring");
	drawing.set(sh, off);
	const stage = withHologram(drawing, shipTabHologram);
	ring.append(stage.el);
	stage.set(hologram);
	el.append(ring);
	return el;
}

/**
 * Données du build 13273298 : état du jeu (barre du haut), qui / où / mode et mission (Personnage), saut quantique
 * (Vaisseau), performances (Debug). Chaque encart est caché tant que le jeu n'envoie pas ses données.
 */
function renderSituation(s, parts) {
	const g = s.game;
	const pill = $("game-state");
	pill.hidden = !g?.available;
	if (g?.available) {
		const channel = { live: "channelLive", ptu: "channelPtu", other: "channelOther" }[g.channel];
		pill.textContent = `🎮 ${g.label}${channel ? ` · ${t(channel)}` : ""}${g.menuOpen ? ` · 📋 ${t("menuOpen")}` : ""}`;
		pill.dataset.state = g.state;
		pill.title = channel ? `${t("gameStateTitle")} · ${t("channelTitle")}` : t("gameStateTitle");
	}
	// Navigation (where the player is, quantum travel): card next to « My ship », same style.
	if (parts.has("ship")) {
		const q = s.shipStatus.quantum;
		$("ship-qt").hidden = !q;
		if (q) $("ship-qt").replaceChildren(quantumCard(s, t));
	}
	if (parts.has("debug")) fillSection(debugPerf, perfSection(s, t));
}

/** Draws the live state, only for the shown tab (the header always); a tab is drawn again when it is opened. */
function renderState(s) {
	hologramView.update(hologramOf(s.shipStatus, s.ship));
	// A changed default tab is a view; the parts it takes from the deck read their state there.
	const parts = partsFor(shownView === null ? currentTab : `view:${shownView}`);
	deck.feed(s);
	if (parts.has("deck")) deck.setState(s);
	if (parts.has("ship")) {
		renderShip(s.shipStatus, s.ship);
		// Encart « Mon vaisseau » en tête de l'onglet Vaisseau (remplace la ligne de résumé).
		const inShip = s.shipStatus.available && !!s.shipStatus.model;
		$("ship-card").hidden = !inShip;
		$("ship-head").hidden = inShip;
		if (inShip) $("ship-card").replaceChildren(shipCard(s, 2, t));
	}
	renderPilotRecap(s.character);
	renderSituation(s, parts);
	if (parts.has("view")) myView?.setState(s);
	if (parts.has("instrument")) instrumentView.setState(s);
	renderFoldAll();
}

/** Rubrique (titre + cartes) cachée quand elle n'a rien à montrer. */
function fillSection(box, nodes) {
	box.hidden = nodes.length === 0;
	box.replaceChildren(...nodes);
}


// ---------- Émotes (liste lue dans le jeu, comme la liste déroulante du plugin) ----------
const EMOTES = "player_emotes";
let emotesLoaded = false;

async function loadEmotes() {
	try {
		const r = await fetch(`/api/v1/actions?lang=${lang}`, { headers: { authorization: `Bearer ${token}` } });
		if (!r.ok) throw new Error(String(r.status));
		const { groups, live } = await r.json();
		myView?.setActions(groups);
		instrumentView?.setActions(groups);
		const emotes = groups.find((g) => g.category === EMOTES)?.actions ?? [];
		deck.setActions(groups);
		// Liste de secours (jeu pas encore joignable) : relue dès que le jeu répond.
		emotesLoaded = live && emotes.length > 0;
	} catch {
		/* app unreachable: read again at the next connection */
	}
}

/**
 * Raison d'un ⚠ en info-bulle du bouton (retirée au prochain succès). `body` : réponse du jeu (`reason`, `message`)
 * ou refus de l'appli (`reason` lisible + `code`).
 */
function showFailure(el, body) {
	if (!("tip" in el.dataset)) el.dataset.tip = el.title;
	if (!body) return void (el.title = el.dataset.tip);
	const [head, detail] = body.code ? [body.reason, body.code] : failureText(body.reason, body.message, t);
	el.title = `⚠ ${head}\n${detail} — ${new Date().toLocaleTimeString()}`;
}

/**
 * Dangerous action from a paired device set to « confirmation » (428): the player confirms here, then the same request
 * goes again with `confirm: true`. A button held down 1.5 s (`held`, eject) is already the confirmation: sent again
 * without asking. Answer of the request finally sent (or of the first one, refused or not asked).
 */
async function withConfirm(send, el, held = false) {
	const r = await send(false);
	if (r.status !== 428) return r;
	if (held) return send(true);
	const label = (el?.textContent ?? "").trim();
	if (!confirm(t("dangerConfirm").replace("{0}", label))) return null;
	return send(true);
}

/**
 * Déclenche une action du jeu (émote ou autre) depuis une carte, avec retour ✔ / ⚠ ; `origin` : pour le journal ;
 * `held` : bouton resté appuyé (vaut confirmation).
 */
async function triggerEmote(name, el, origin = "character", held = false) {
	try {
		const r = await withConfirm(
			(confirmed) =>
				fetch(`/api/v1/actions/${encodeURIComponent(name)}/trigger`, {
					method: "POST",
					headers: { authorization: `Bearer ${token}`, "x-sctd-origin": origin, ...(confirmed ? { "content-type": "application/json" } : {}) },
					...(confirmed ? { body: JSON.stringify({ confirm: true }) } : {}),
				}),
			el,
			held,
		);
		if (!r) return; // cancelled by the player: nothing sent
		if (await tokenRefused(r)) return showRefused();
		const ok = r.status === 200;
		flashOn(el, ok ? "ok" : "alert");
		showFailure(el, ok ? null : await r.json().catch(() => ({ reason: String(r.status) })));
	} catch {
		flashOn(el, "alert");
		showFailure(el, { reason: "UNAVAILABLE" });
	}
}

/**
 * A command from the deck: `{ ok }`, `{ ok: false, reason }` (readable reason) or `null` when the player cancelled the
 * confirmation. `held`: the button was held down (worth a confirmation).
 */
async function deckCommand(send, el, held) {
	const r = await withConfirm(send, el, held);
	if (!r) return null;
	if (await tokenRefused(r)) {
		showRefused();
		return { ok: false, reason: t("deckRefused") };
	}
	if (r.status === 200) return { ok: true };
	const body = await r.json().catch(() => ({ reason: String(r.status) }));
	const [head] = body.code ? [body.reason] : failureText(body.reason, body.message, t);
	return { ok: false, reason: head };
}

// ---------- Morse (cases des vues) ----------
/** Envoie un message morse ; un appui pendant un envoi l'arrête (comme la touche Morse Code). */
async function sendMorse(body, el) {
	try {
		const playing = !!lastState?.morse?.playing;
		const r = await fetch("/api/v1/morse", {
			method: playing ? "DELETE" : "POST",
			headers: { authorization: `Bearer ${token}`, ...(playing ? {} : { "content-type": "application/json" }) },
			...(playing ? {} : { body: JSON.stringify(body) }),
		});
		if (await tokenRefused(r)) return showRefused();
		// Arrêt : message déjà terminé (404) = rien à arrêter, pas une erreur.
		flashOn(el, r.ok || (playing && r.status === 404) ? "ok" : "alert");
	} catch {
		flashOn(el, "alert");
	}
}

// ---------- Vaisseau ----------
// The Ship tab is a view (`VIEW_TABS`); the cards drawn below (#panel-ship) are those of its overlays.
async function pressFunction(id, el, origin = "ship", mode = "toggle") {
	try {
		const r = await withConfirm(
			(confirmed) =>
				fetch(`/api/v1/ship/functions/${id}/press?lang=${lang}`, {
					method: "POST",
					headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "x-sctd-origin": origin },
					body: JSON.stringify({ mode, ...(confirmed ? { confirm: true } : {}) }),
				}),
			el,
		);
		if (!r) return; // cancelled by the player: nothing sent
		if (await tokenRefused(r)) return showRefused();
		const ok = r.status === 200;
		flashOn(el, ok ? "ok" : "alert");
		showFailure(el, ok ? null : await r.json().catch(() => ({ reason: String(r.status) })));
	} catch {
		flashOn(el, "alert");
		showFailure(el, { reason: "UNAVAILABLE" });
	}
}

function renderShip(status, functions) {
	if (status.available) {
		const parts = [status.name, status.landed === null ? null : status.landed ? t("landed") : t("flying"), status.masterModeLabel];
		$("ship-head").textContent = parts.filter((x) => x && x !== "—").join(" · ");
	} else $("ship-head").textContent = t("notInShip");
	// The faces already sit under the Shields card: their own items are for views only.
	const cards = status.instruments.filter((i) => !i.id.startsWith("shield_"));
	$("ship-instruments").replaceChildren(...cards.map((i) => (i.id === "shields" && status.shields ? shieldsCard(i, status.shields, shieldsOff(status, functions), hologramOf(status, functions)) : card(i))));
	$("ship-lights").replaceChildren(
		...status.annunciators.map((a) => {
			const el = document.createElement("span");
			el.className = `light light-${a.state}${a.flashing ? " flashing" : ""}`;
			el.textContent = a.label;
			return el;
		}),
	);
	// Les cartes de fonction sont gardées d'un rendu à l'autre (clic et ✔ / ⚠ stables).
	const box = $("ship-functions");
	functions.forEach((f, i) => {
		let el = box.children[i];
		if (!el || el.dataset.id !== f.id) {
			el = document.createElement("button");
			el.type = "button";
			el.className = "card function";
			el.dataset.id = f.id;
			el.innerHTML = '<div class="label"></div><div class="value"></div><span class="flash"></span>';
			el.addEventListener("click", () => {
				if (el.dataset.readonly !== "1") pressFunction(f.id, el);
			});
			if (box.children[i]) box.children[i].replaceWith(el);
			else box.append(el);
		}
		el.querySelector(".label").textContent = f.label;
		el.querySelector(".value").textContent = f.word;
		el.dataset.state = litState(f);
		// Lecture seule (ex. croisière) : pas d'appui, une info-bulle explique pourquoi.
		el.dataset.readonly = f.readOnly ? "1" : "";
		el.classList.toggle("danger", !!f.danger);
		el.title = f.readOnly ? t("readOnlyFunction") : "";
	});
}

// ---------- Résumé du perso (onglet Vaisseau) ----------
function renderPilotRecap(c) {
	const box = $("pilot-recap");
	// Toujours affiché quand le perso est là (assis ou non), sauf si désactivé.
	box.hidden = !pilotRecap || !c.available || currentTab !== "ship" || !!overlay;
	if (box.hidden) return;
	if (!box.firstChild) {
		const bars = document.createElement("div");
		bars.className = "dt-look pr-bars";
		const hide = document.createElement("button");
		hide.type = "button";
		hide.className = "pr-hide";
		hide.textContent = "✕";
		hide.addEventListener("click", () => setPilotRecap(false));
		box.append(bars, hide);
	}
	const [bars, hide] = box.children;
	hide.title = t("recapHide");
	hide.setAttribute("aria-label", t("recapHide"));
	const next = bars.cloneNode(false);
	next.innerHTML = deck.summary();
	morph(bars, next);
}

// ---------- Temps réel ----------
function connect() {
	source?.close();
	setStatus("", t("connecting"));
	loadEmotes();
	source = new EventSource(`/api/v1/events?t=${encodeURIComponent(token)}&lang=${lang}`);
	source.addEventListener("status", (e) => {
		const s = JSON.parse(e.data);
		lastStatus = s;
		overlayPage?.setLive(s.telemetry === "live");
		if ($("about").open) renderAbout();
		if (newsToCheck && s.version) {
			newsToCheck = false;
			news.start(s.version, usedBefore);
		}
		// Version de l'appli (survol : version du jeu dont vient le schéma embarqué).
		$("version").textContent = s.label ?? "";
		$("menu-version").textContent = s.version ? `SC Telemetry Deck v${s.version}` : "";
		// Named copy of the app (SCTD_LABEL, a test copy…): its name in the tab too.
		document.title = s.label ? `SC Telemetry Deck — ${s.label}` : "SC Telemetry Deck";
		$("menu-version").title = s.schema ? `${t("gameSchema")} ${s.schema}` : "";
		setStatus(s.telemetry === "live" ? "live" : "", s.telemetry === "live" ? t("live") : t("noData"));
		addrPanel.render();
		// Pas de données : bouton vers le tuto d'activation.
		$("setup-open").hidden = s.telemetry === "live";
		if (s.telemetry === "live" && !emotesLoaded) loadEmotes();
		// Jeu sans commandes d'actions (ex. 4.10) : l'affichage marche, pas les boutons.
		$("notice").textContent = t("actionsUnsupported");
		$("notice").hidden = s.actions !== "unsupported";
	});
	source.addEventListener("state", (e) => {
		lastState = JSON.parse(e.data);
		// Health, hunger, thirst with one decimal on the page (the API keeps whole numbers).
		withVitalDecimals(lastState.vitals, lang);
		withVitalDecimals(lastState.character?.vitals, lang);
		renderState(lastState);
		overlayPage?.setState(lastState);
		if (instrumentLang !== lang) loadInstrument();
		// Onglet Debug : on y reste, la vue automatique ne s'applique pas. Mode du perso prioritaire s'il a sa vue.
		if (currentTab !== "debug" && !overlay) autoSwitch?.update(situationOf(lastState.character.locomotion, lastState.character.mode, autoSettings));
	});
	source.addEventListener("views", (e) => {
		const { views, tabs } = JSON.parse(e.data);
		myView?.setViews(views, tabs);
	});
	// Flux remplacé entre-temps (nouveau jeton, langue) : ses erreurs ne concernent plus la page.
	const mine = source;
	source.onerror = async () => {
		if (mine !== source) return;
		setStatus("off", t("offline"));
		overlayPage?.setLive(false);
		const used = token;
		try {
			const r = await fetch("/api/v1/status", { headers: { authorization: `Bearer ${used}` } });
			const refused = await tokenRefused(r);
			if (refused && mine === source && used === token) {
				// Nouveau jeton créé dans un autre onglet du PC : repris ici au lieu de « jeton refusé ».
				const stored = storageGet(TOKEN_KEY);
				if (stored && stored !== used) {
					token = stored;
					return connect();
				}
				source.close();
				showRefused();
			}
		} catch {
			/* l'appli est fermée : EventSource se reconnecte seul */
		}
	};
}

/** Langue : un bouton par langue (nom écrit dans sa propre langue), la langue actuelle cochée. */
function renderLangOption() {
	$("lang").replaceChildren(
		...[
			["fr", "Français"],
			["en", "English"],
		].map(([id, name]) => {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "opt-theme";
			b.lang = id;
			b.setAttribute("role", "radio");
			b.setAttribute("aria-checked", String(lang === id));
			b.textContent = name;
			b.addEventListener("click", () => setLang(id));
			return b;
		}),
	);
}

function setLang(next) {
	if (next === lang) return;
	lang = next;
	storageSet(LANG_KEY, lang);
	setNumberFormat(lang, storageGet(NUMBERS_KEY));
	applyTexts();
	$("ship-functions").replaceChildren();
	connect();
	sendHostAll();
}

// ---------- Format des nombres (par appareil, indépendant de la langue) ----------
function renderNumbersOption() {
	const current = storageGet(NUMBERS_KEY) || "auto";
	$("opt-numbers").replaceChildren(
		...[
			["auto", "numbersAuto"],
			["fr", "numbersFr"],
			["en", "numbersEn"],
		].map(([id, key]) => {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "opt-theme";
			b.setAttribute("role", "radio");
			b.setAttribute("aria-checked", String(current === id));
			b.textContent = t(key);
			b.addEventListener("click", () => {
				storageSet(NUMBERS_KEY, id);
				setNumberFormat(lang, id);
				renderNumbersOption();
				if (lastState) myView?.setState(lastState);
				if (lastState) instrumentView?.setState(lastState);
			});
			return b;
		}),
	);
}

// ---------- Ma vue ----------
/** Ce que le moteur de vues reçoit de la page (Ma vue et vue intégrée « Instrument de bord »). */
const viewCtx = {
	t,
	token: () => token,
	lang: () => lang,
	card,
	pressFunction: (id, el, mode) => pressFunction(id, el, "view", mode),
	triggerAction: (name, el, held) => triggerEmote(name, el, "view", held),
	holdToPress,
	holdActions: HOLD_ACTIONS,
	morse: sendMorse,
	showRefused: () => showRefused(),
	showMessage,
	storage: { get: storageGet, set: storageSet },
	hologram: (s) => hologramOf(s?.shipStatus, s?.ship),
	openHologram: () => hologramView.open(),
};
const myView = createView({
	...viewCtx,
	foldable,
	deck,
	headingLook: () => headingLook,
	tabView,
	tabDrawnAsView: (tab) => (tab === "ship" ? shipTemplate : null),
	instrumentView: () => (instrumentTemplate ? [instrumentTemplate, withWarningLights(instrumentTemplate, lightsPlace, t("warningLights"))] : []),
	onTabEdit(tab) {
		tabInEdit = tab;
		showTab(currentTab);
	},
	// Vue reverrouillée : un changement automatique en attente peut se faire.
	onLockChange: (unlocked) => !unlocked && autoSwitch?.retry(),
	token: () => token,
	lang: () => lang,
	onViewsChanged(list, tabs = []) {
		const first = !viewTabs;
		changedTabs = new Set(tabs.map((v) => v.tab));
		viewTabs = list.map((v) => ({ id: v.id, name: v.name }));
		if (first && formerGrid) {
			formerGrid = false;
			return showTab(tabForGrid(viewTabs));
		}
		// Première liste : l'onglet demandé (lien ou dernier choix) peut maintenant être vérifié.
		// A default tab changed or reset on another screen takes its new form.
		if ((first && viewId(currentTab) !== null) || viewOf(currentTab) !== shownView) return showTab(currentTab);
		renderTabs();
	},
	openView: (id) => userShowTab(`view:${id}`),
	// Vue créée par un plugin : son état (fenêtre Plugins, PC seulement).
	pluginState: (id) => pluginsPanel?.state(id),
	onMissing() {
		if (viewTabs?.[0]) showTab(`view:${viewTabs[0].id}`);
		else showTab("character");
	},
});

// ---------- Onglet « Instrument de bord » : vue intégrée (modèle instrument_panel), toujours verrouillée ----------
const instrumentView = createView({ ...viewCtx, headingLook: () => headingLook, root: $("instrument-view"), fixed: true, foldable, onViewsChanged() {}, openView() {}, onMissing() {} });
/** Default tab written as a view, in the page's language: what an edit starts from. */
async function tabView(tab) {
	try {
		const r = await fetch(`/api/v1/views/templates?lang=${lang}`, { headers: { authorization: `Bearer ${token}` } });
		const view = r.ok ? (await r.json()).templates.find((x) => x.tab === tab)?.view : undefined;
		if (!view) return null;
		return tab === "instrument" ? withWarningLights(view, lightsPlace, t("warningLights")) : view;
	} catch {
		return null;
	}
}
/** Langue du modèle affiché (relu au changement de langue) ; `null` tant qu'il n'est pas chargé. */
let instrumentLang = null;
let instrumentLoading = false;
async function loadInstrument() {
	if (instrumentLoading || instrumentLang === lang) return;
	instrumentLoading = true;
	const wanted = lang;
	try {
		const r = await fetch(`/api/v1/views/templates?lang=${wanted}`, { headers: { authorization: `Bearer ${token}` } });
		const templates = r.ok ? (await r.json()).templates : [];
		const tpl = templates.find((x) => x.id === "instrument_panel");
		if (tpl) {
			instrumentLang = wanted;
			shipTemplate = templates.find((x) => x.id === "ship_tab")?.view ?? null;
			myView.tabOriginalLoaded();
			instrumentTemplate = tpl.view;
			showInstrument();
		}
	} catch {
		/* appli injoignable : nouvel essai à la prochaine trame */
	} finally {
		instrumentLoading = false;
	}
	// Langue changée pendant la lecture : relire dans la nouvelle (sinon, nouvel essai à la prochaine trame).
	if (wanted !== lang) loadInstrument();
}
loadInstrument();

/** Shows the template with the warning lights where the player put them (⚙ Options). */
function showInstrument() {
	if (!instrumentTemplate) return;
	instrumentView.setFixedView(withWarningLights(instrumentTemplate, lightsPlace, t("warningLights")));
	if (lastState) instrumentView.setState(lastState);
	// A copy of this tab takes its layout, known from now on.
	if (shownView !== null && !myView.isEditing()) myView.applyTexts();
}

// ---------- Changement de vue automatique (réglage propre à cet appareil) ----------
const AUTO_KEY = "sctd-autoswitch";
let autoSettings = parseAutoSettings(storageGet(AUTO_KEY));
const autoSwitch = createAutoSwitch({
	getSettings: () => autoSettings,
	// Cible : onglet Personnage / Vaisseau, ou une vue (`view:<id>`) qui existe encore.
	// Target: any tab of the bar (not the debug one). Plugin pages not listed yet: shown once known (showTab checks).
	viewExists: (target) => tabChoices({ debug: false, settings: false }).some(([value]) => value === target) || (pluginTabId(target) !== null && !pluginPages),
	isEditing: () => !!myView?.isEditing(),
	// Une vue laissée déverrouillée sur un autre onglet est reverrouillée : pas d'ouverture en mode édition.
	apply: (target) => {
		myView.lock();
		showTab(target);
	},
	// Page ouverte par un lien vers une vue (QR code) : on garde cette vue au départ.
	skipInitial: !!viewParam,
});

function renderAutoButton() {
	const b = $("auto-open");
	b.textContent = autoSettings.enabled ? t("autoButtonOn") : t("autoButton");
	b.classList.toggle("on", autoSettings.enabled);
	b.title = t("autoTitle");
}

function saveAuto(next) {
	autoSettings = next;
	storageSet(AUTO_KEY, JSON.stringify(next));
	renderAutoButton();
	autoSwitch.settingsChanged();
}

function renderAuto() {
	const el = (tag, cls, text) => {
		const e = document.createElement(tag);
		if (cls) e.className = cls;
		if (text !== undefined) e.textContent = text;
		return e;
	};
	const box = el("div", `lan-dlg${autoSettings.enabled ? " on" : ""}`);
	const title = el("h2", "", t("autoTitle"));
	title.id = "auto-title";
	box.append(title, el("p", "lan-sub", t("autoSub")));
	const sw = el("label", "lan-sw");
	const input = el("input");
	input.type = "checkbox";
	input.setAttribute("role", "switch");
	input.checked = autoSettings.enabled;
	input.addEventListener("change", () => {
		saveAuto({ ...autoSettings, enabled: input.checked });
		renderAuto();
	});
	const text = el("div");
	text.append(el("b", "", t("autoEnable")), el("small", "", autoSettings.enabled ? t("autoOn") : t("autoOff")));
	sw.append(input, el("span", "lan-tog"), text);
	box.append(sw);
	const rows = el("div", "auto-rows");
	const labels = { on_foot: "posOnFoot", eva: "posEva", seated: "posPilot", mining: "modeMining", salvage: "modeSalvage" };
	// Same icons as the player status (playerstatus.js); mining and salvage have their own.
	const marks = { on_foot: ["on_foot", "foot"], eva: ["eva", "eva"], seated: ["pilot", "seated"], mining: ["mining", "seated"], salvage: ["salvage", "seated"] };
	for (const sit of SITUATIONS) {
		const row = el("label", "auto-row");
		const name = el("span", "auto-sit");
		const mark = el("span", `st-mark st-${marks[sit][1]}`);
		mark.innerHTML = statusIcon(marks[sit][0]);
		name.append(mark);
		name.append(t(labels[sit]));
		row.append(name);
		const select = el("select");
		// Mining and salvage: « Same as Pilot » leaves the seated choice in charge.
		const none = MODES.includes(sit) ? t("autoSameAsPilot") : t("autoNoChange");
		const targets = [["", none], ...tabChoices({ debug: false, settings: false })];
		for (const [value, label] of targets) {
			const o = el("option", "", label);
			o.value = value;
			select.append(o);
		}
		select.value = targets.some(([value]) => value === autoSettings[sit]) ? autoSettings[sit] : "";
		select.addEventListener("change", () => saveAuto({ ...autoSettings, [sit]: select.value }));
		row.append(select);
		rows.append(row);
	}
	box.append(rows, el("p", "lan-off-note", t("autoNote")));
	const foot = el("form", "lan-foot");
	foot.method = "dialog";
	const close = el("button", "", t("close"));
	close.type = "submit";
	foot.append(close);
	box.append(foot);
	$("auto").replaceChildren(box);
}

$("auto-open").addEventListener("click", () => {
	$("auto").showModal();
	renderAuto();
});

// ---------- Tablette / téléphone (PC seulement) ----------
const lanPanel = createLan({
	t,
	token: () => token,
	views: () => viewTabs ?? [],
	currentView: () => (currentTab === "instrument" ? "instrument" : viewId(currentTab)),
	lang: () => lang,
});

// ---------- Accès externes : jetons des autres logiciels (PC seulement) ----------
const accessPanel = createAccess({ t, token: () => token, lang: () => lang });

// ---------- Plugins : programmes lancés par l'appli, indicateur de la barre du haut (PC seulement) ----------
const pluginsPanel = createPlugins({
	t,
	token: () => token,
	lang: () => lang,
	onChange: () => {
		myView.pluginsChanged();
		loadPluginPages();
	},
});
// 🧩 tabs: plugin pages (consent, state) read at start, then every 5 s.
loadPluginPages();
setInterval(loadPluginPages, 5000);

// ---------- Journaux : historique et diagnostic sur disque, export pour le support (PC seulement) ----------
const logsPanel = createLogs({ t, token: () => token, lang: () => lang });

// ---------- Phrase de passe du jeu (⚙ Options, PC seulement) ----------
const passPanel = createPassphrase({ t, token: () => token, onStatus: setGameAttention, onState: (s) => addrPanel?.setPass(s) });

// ---------- Game address: this PC or another PC of the private network (⚙ Options › Game, PC only) ----------
const addrPanel = createGameAddress({ t, token: () => token, connected: () => lastStatus.telemetry === "live", passChanged: () => passPanel.refresh() });

// ---------- Game schema: scan the installed game after a patch (⚙ Options › Game, PC only) ----------
const schemaPanel = createSchemaScan({ t, token: () => token, lang: () => lang, appVersion: () => lastStatus.version ?? "?" });

// ---------- Overlays: cards and views over the game or in OBS (⚙ Options › Links, PC only) ----------
overlaysPanel = createOverlays({
	t,
	token: () => token,
	lang: () => lang,
	itemLabel: (item) => myView?.itemLabel(item) ?? item.ref ?? item.id,
	emptyReason: (id) => emptyReason(id, lastStatus.telemetry === "live", lastState),
	look: () => Object.fromEntries(LOOK_KEYS.flatMap((k) => (storageGet(k) === null ? [] : [[k, storageGet(k)]])).concat([["sctd-lang", lang]])),
});

applyTexts();
// First tab: `?view=` link, otherwise Character each time the app is opened. A mere reload of the page (F5, language)
// stays on the open tab: it is kept for this browser tab only. Former Grid tab: « Quick commands » once views are known.
let openTab = null;
try {
	openTab = sessionStorage.getItem(TAB_KEY);
} catch {}
if (overlay) showTab(overlayTab(overlay.id));
else showTab(viewParam === "instrument" ? "instrument" : viewParam ? `view:${viewParam}` : openTab || "character");
if (!token) {
	setStatus("off", "");
	showRefused(t(pairing === "invalid" ? "pairInvalid" : "needToken"));
} else {
	if (pairing === "invalid") showMessage(t("pairInvalid"));
	else if (pairing) showPaired(pairing);
	connect();
	// Hidden tab for 1 s: its live stream is closed (frees one of the browser's 6 connections), reopened on return.
	// Short on purpose: a new tab cannot even load its page while 6 streams are open, so nothing could tell the player.
	let streamPaused = false;
	// Never for the overlay program: Windows may take its windows for hidden while they are over the game.
	const inProgram = !!overlay && navigator.userAgent.includes("Electron/");
	if (!inProgram) pauseWhenHidden({
		doc: document,
		delayMs: 1000,
		onPause: () => {
			if (!source || source.readyState === EventSource.CLOSED) return;
			source.close();
			streamPaused = true;
		},
		onResume: () => {
			if (!streamPaused) return;
			streamPaused = false;
			connect();
		},
	});
	if (overlay) overlayPage = startOverlay(overlay, JSON.stringify(overlayLook));
	else checkPanels();
}
function checkPanels() {
	lanPanel.check();
	accessPanel.check();
	pluginsPanel.check();
	logsPanel.check();
	passPanel.check();
	addrPanel.check();
	schemaPanel.check();
	overlaysPanel.check();
}
