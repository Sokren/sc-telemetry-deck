// SPDX-License-Identifier: MPL-2.0
// ⚙ Options → « Game passphrase » (5.0 PTU, game option « Game Telemetry Passphrase »): one per channel, channel
// mode, connection state. On the PC only (the API answers 403 elsewhere). A saved passphrase is never read back:
// the API only says whether it is set; the field shows what the player types, then is emptied once saved.
// Nothing is saved while typing: the « Save » button (or Enter) sends the typed fields. The fields are text inputs
// masked by CSS, so browsers do not offer to store them as a website password.

import { createRedrawGuard } from "./redraw-guard.js";

const CHANNELS = ["live", "ptu", "other"];
const CHANNEL_KEY = { live: "channelLive", ptu: "channelPtu", other: "channelOther" };

/** Texts used by this section (tests: every one exists in French and English). */
export const PASS_KEYS = [
	"optPass",
	"passEmpty",
	"passSaved",
	"passShow",
	"passPaste",
	"passClear",
	"passSave",
	"passOtherOn",
	"passChannel",
	"passAuto",
	"passOk",
	"passOkNone",
	"passRefused",
	"passRefusedOne",
	"passUnreachable",
	"passUnknown",
	"passErrRefused",
	"passErrForced",
	"passErrBad",
	"passErrPaste",
	"passErrUnreachable",
	"passHelp",
	"passChoose",
	"passChooseOpt",
	"passRemoteWarn",
	"passHelpRemote",
	"channelLive",
	"channelPtu",
	"channelOther",
];

// Chrome, Edge, Safari and recent Firefox mask a text field with this; elsewhere fall back to type=password.
const MASK_BY_CSS = typeof CSS !== "undefined" && CSS.supports("-webkit-text-security", "disc");

const channelName = (c, t) => (CHANNEL_KEY[c] ? t(CHANNEL_KEY[c]) : "");

/** Colour (`ok`, `warn`, `bad`, `unknown`) and text of the state pill. `remote`: the game is on another PC. */
export function statusView(status, mode, t, remote = false) {
	// Another PC in Automatic: nothing is sent until the player picks the channel started.
	if (remote && mode === "auto") return { cls: "warn", text: t("passChoose") };
	switch (status?.state) {
		case "ok":
			return status.channel && status.channel !== "none"
				? { cls: "ok", text: t("passOk").replace("{channel}", channelName(status.channel, t)) }
				: { cls: "ok", text: t("passOkNone") };
		case "unreachable":
			return { cls: "warn", text: t("passUnreachable") };
		case "refused":
			return mode !== "auto" && CHANNEL_KEY[status.channel]
				? { cls: "bad", text: t("passRefusedOne").replace("{channel}", channelName(status.channel, t)) }
				: { cls: "bad", text: t("passRefused") };
		default:
			return { cls: "unknown", text: t("passUnknown") };
	}
}

/**
 * Box under the state: red when the game refuses the passphrase; amber when it does not answer (not running, Game
 * Telemetry off, or no passphrase created in the game yet: the game then answers UNAVAILABLE).
 */
export function errorText(status, mode, t, remote = false) {
	if (status?.state === "unreachable") return t("passErrUnreachable");
	if (status?.state !== "refused" || (remote && mode === "auto")) return "";
	return mode !== "auto" && CHANNEL_KEY[status.channel] ? t("passErrForced").replace("{channel}", channelName(status.channel, t)) : t("passErrRefused");
}

/** Channel list: on another PC « Automatic » becomes « — Choose — » (it sends nothing there). */
export function modeOptions(otherOn, remote, t) {
	return [["auto", t(remote ? "passChooseOpt" : "passAuto")], ["live", t("channelLive")], ["ptu", t("channelPtu")], ...(otherOn ? [["other", t("channelOther")]] : [])];
}

/** PUT body for the « Save » button: only the typed fields, trimmed; null when nothing is typed. */
export function changesOf(values) {
	const change = {};
	for (const c of CHANNELS) {
		const v = (values[c] ?? "").trim();
		if (v) change[c] = v;
	}
	return Object.keys(change).length ? change : null;
}

/** Field placeholder: a saved passphrase is only marked, never shown. */
export const placeholderOf = (set, t) => (set ? t("passSaved") : t("passEmpty"));

/** State read every 2 s while ⚙ Options is open, every 5 s while it is closed (badge on the button). */
export const REFRESH_OPEN_MS = 2000;
export const REFRESH_CLOSED_MS = 5000;

export function createPassphrase(ctx) {
	const { t } = ctx;
	const section = document.getElementById("opt-pass");
	const options = document.getElementById("options");
	/** The timed refresh rewrites the texts: it waits while the player selects text here (to copy the error…). */
	const guard = section ? createRedrawGuard(section) : null;
	/** @type {{live: {set: boolean}, ptu: {set: boolean}, other: {set: boolean, on: boolean}, mode: string, status: {state: string, channel?: string}} | null} */
	let state = null;
	let notice = "";
	let timer;
	let loop = 0;

	const api = (init = {}) =>
		fetch("/api/v1/game/passphrase", {
			...init,
			headers: { authorization: `Bearer ${ctx.token()}`, ...(init.body ? { "content-type": "application/json" } : {}) },
		});

	async function load() {
		try {
			const r = await api();
			if (r.status !== 200) return false;
			state = await r.json();
			return true;
		} catch {
			return false;
		}
	}

	async function save(change) {
		// A read already on its way carries the state from before this change: ignore it, and read again later.
		loop++;
		clearTimeout(timer);
		timer = setTimeout(refresh, options?.open ? REFRESH_OPEN_MS : REFRESH_CLOSED_MS);
		try {
			const r = await api({ method: "PUT", body: JSON.stringify(change) });
			if (r.status === 200) {
				state = await r.json();
				ctx.onStatus?.(state.status);
				ctx.onState?.(state);
				notice = "";
				render();
				return true;
			}
			notice = t("passErrBad");
		} catch {
			/* app stopped: the next refresh says so */
		}
		render();
		return false;
	}

	const el = (tag, cls, text) => {
		const e = document.createElement(tag);
		if (cls) e.className = cls;
		if (text !== undefined) e.textContent = text;
		return e;
	};
	const button = (cls, text) => {
		const b = el("button", cls, text);
		b.type = "button";
		return b;
	};

	// Built once: fields keep what the player is typing while the state refreshes every 2 s.
	const rows = {};
	const body = el("div", "pass-body");
	const otherCheck = el("input");
	otherCheck.type = "checkbox";
	otherCheck.id = "opt-pass-other-on";
	const otherLabel = el("label", "opt-check");
	const otherText = el("span");
	otherLabel.append(otherCheck, " ", otherText);
	const modeRow = el("div", "pass-mode");
	const modeLabel = el("label");
	modeLabel.htmlFor = "opt-pass-mode";
	const modeSelect = el("select");
	modeSelect.id = "opt-pass-mode";
	const pill = el("span", "pass-state");
	modeRow.append(modeLabel, modeSelect, pill);
	const saveRow = el("div", "pass-save-row");
	const saveBtn = button("pass-save");
	saveBtn.disabled = true;
	saveRow.append(saveBtn);
	const error = el("div", "pass-error");
	const remoteWarn = el("div", "addr-warn");
	const help = el("p", "pass-help");

	for (const c of CHANNELS) {
		const row = el("div", "pass-row");
		const name = el("b");
		const input = el("input", "pass-secret");
		// Text masked by CSS, not type=password: no « save this password? » from the browser or a password manager.
		input.type = MASK_BY_CSS ? "text" : "password";
		input.id = `opt-pass-${c}`;
		input.name = `sctd-game-pass-${c}`;
		input.autocomplete = "off";
		input.spellcheck = false;
		input.maxLength = 256;
		for (const a of ["data-lpignore", "data-1p-ignore", "data-bwignore"]) input.setAttribute(a, "true");
		input.setAttribute("data-form-type", "other");
		const eye = button("pass-eye", "👁");
		const paste = button("pass-paste");
		const clear = button("pass-clear");
		row.append(name, input, eye, paste, clear);
		input.addEventListener("input", updateSave);
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter") saveTyped();
		});
		eye.addEventListener("click", () => setShown(input, !input.classList.contains("shown")));
		paste.addEventListener("click", async () => {
			try {
				const value = (await navigator.clipboard.readText()).trim();
				if (value) {
					input.value = value;
					updateSave();
				}
			} catch {
				notice = t("passErrPaste");
				render();
			}
		});
		clear.addEventListener("click", () => save({ [c]: null }));
		rows[c] = { row, name, input, eye, paste, clear };
	}
	function setShown(input, shown) {
		input.classList.toggle("shown", shown);
		if (!MASK_BY_CSS) input.type = shown ? "text" : "password";
	}
	function updateSave() {
		saveBtn.disabled = !changesOf(Object.fromEntries(CHANNELS.map((c) => [c, rows[c]?.input.value])));
	}
	async function saveTyped() {
		const change = changesOf(Object.fromEntries(CHANNELS.map((c) => [c, rows[c].input.value])));
		if (!change) return;
		saveBtn.disabled = true;
		if (await save(change)) {
			for (const c of Object.keys(change)) {
				rows[c].input.value = "";
				setShown(rows[c].input, false);
			}
		}
		updateSave();
	}
	saveBtn.addEventListener("click", saveTyped);
	otherCheck.addEventListener("change", () => save({ otherOn: otherCheck.checked }));
	modeSelect.addEventListener("change", () => save({ mode: modeSelect.value }));
	body.append(rows.live.row, rows.ptu.row, otherLabel, rows.other.row, saveRow, remoteWarn, modeRow, error, help);
	section?.append(body);

	function render() {
		if (!section || !state) return;
		otherText.textContent = t("passOtherOn");
		otherCheck.checked = state.other.on;
		for (const c of CHANNELS) {
			const r = rows[c];
			r.name.textContent = channelName(c, t);
			r.input.placeholder = placeholderOf(state[c].set, t);
			r.input.setAttribute("aria-label", `${t("optPass")} ${channelName(c, t)}`);
			r.eye.title = t("passShow");
			r.eye.setAttribute("aria-label", t("passShow"));
			r.paste.textContent = t("passPaste");
			r.clear.textContent = t("passClear");
			r.clear.hidden = !state[c].set;
		}
		rows.other.row.hidden = !state.other.on;
		saveBtn.textContent = t("passSave");
		modeLabel.textContent = t("passChannel");
		const remote = state.remote === true;
		const options = modeOptions(state.other.on, remote, t);
		if (modeSelect.options.length !== options.length || modeSelect.options[0]?.textContent !== options[0][1]) {
			modeSelect.replaceChildren(...options.map(([v, text]) => Object.assign(el("option", "", text), { value: v })));
		}
		modeSelect.value = state.mode;
		modeSelect.classList.toggle("need", remote && state.mode === "auto");
		const view = statusView(state.status, state.mode, t, remote);
		pill.className = `pass-state ${view.cls}`;
		pill.replaceChildren(el("i"), ` ${view.text}`);
		const err = notice || errorText(state.status, state.mode, t, remote);
		error.hidden = !err;
		error.textContent = err;
		error.classList.toggle("warn", !notice && state.status?.state === "unreachable");
		help.textContent = t(remote ? "passHelpRemote" : "passHelp");
		remoteWarn.hidden = !remote;
		remoteWarn.textContent = remote ? t("passRemoteWarn") : "";
	}

	async function refresh() {
		clearTimeout(timer);
		if (!section || section.hidden) return;
		// One loop only: a refresh started meanwhile (Options opened) takes over.
		const run = ++loop;
		const ok = await load();
		if (run !== loop) return;
		if (ok) {
			ctx.onStatus?.(state.status);
			ctx.onState?.(state);
			if (options?.open && !guard?.busy()) render();
		}
		timer = setTimeout(refresh, options?.open ? REFRESH_OPEN_MS : REFRESH_CLOSED_MS);
	}
	// Read every 2 s while ⚙ Options is open, every 5 s otherwise (the « ! » badge on ⚙ Options); PC only.
	if (options) new MutationObserver(() => options.open && refresh()).observe(options, { attributes: true, attributeFilter: ["open"] });

	return {
		/** Shown only on the PC with the app token; call again after a token change. */
		async check() {
			const ok = await load();
			if (section) section.hidden = !ok;
			if (ok) {
				ctx.onState?.(state);
				render();
				refresh();
			}
		},
		/** Read again now (the game address changed, or the channel was picked in the address section). */
		refresh,
		applyTexts() {
			const h = document.getElementById("opt-h-pass");
			if (h) h.textContent = t("optPass");
			render();
		},
	};
}
