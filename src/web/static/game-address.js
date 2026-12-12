// SPDX-License-Identifier: MPL-2.0
// ⚙ Options → « Game address »: where the app finds the game (this PC by default, or another PC of the private
// network with the game option « Local Services Access: External »), and its port. PC only (the API answers 403
// elsewhere). Nothing is saved while typing: « Apply » (or Enter) sends the address.

import { createRedrawGuard } from "./redraw-guard.js";
import { modeOptions } from "./passphrase.js";

/** Texts used by this section (tests: every one exists in French and English). */
export const ADDR_KEYS = [
	"optAddr",
	"addrHelp",
	"addrHost",
	"addrPort",
	"addrApply",
	"addrReset",
	"addrOnPc",
	"addrConnected",
	"addrWaiting",
	"addrWarn",
	"addrFixed",
	"addrErrBad",
	"addrLaunched",
	"addrNeed",
	"addrOnly",
];

/** What the section shows for a state from `GET /api/v1/game/address`, with the game connected or not. */
export function addressView(state, connected, t) {
	const line = connected
		? { cls: "ok", text: state.local ? `${t("addrConnected")} · ${t("addrOnPc")}` : t("addrConnected") }
		: { cls: "warn", text: t("addrWaiting") };
	return { warn: state.local ? null : t("addrWarn"), resetDisabled: state.default || state.fixed, readOnly: state.fixed, line };
}

/**
 * « Version started on the other PC »: same setting as the passphrase « Channel », shown under the address while
 * the game is on another PC. `pass` is `GET /api/v1/game/passphrase` (null when unknown).
 */
export function launchedView(state, pass, t) {
	if (!state || state.local || !pass) return { show: false };
	const options = modeOptions(pass.other?.on === true, true, t);
	const name = options.find(([v]) => v === pass.mode)?.[1] ?? pass.mode;
	const line = pass.mode === "auto" ? { cls: "warn", text: t("addrNeed") } : { cls: "ok", text: t("addrOnly").replace("{channel}", name) };
	return { show: true, value: pass.mode, options, line };
}

/** Text of a refusal from `PUT /api/v1/game/address`. */
export function errorOf(code, t) {
	return code === "fixed_by_env" ? t("addrFixed") : t("addrErrBad");
}

/** `host:port` → the two fields (`[::1]:port` gives `::1`). */
export function splitAddress(address) {
	const m = /^\[([^\]]+)\]:(\d+)$/.exec(address) ?? /^([^:]+):(\d+)$/.exec(address);
	return m ? { host: m[1], port: m[2] } : { host: address, port: "" };
}

/** The two fields → the text sent to the API (empty = default). */
export function joinAddress(host, port) {
	const h = host.trim();
	const p = port.trim();
	if (!h && !p) return "";
	const hostText = h.includes(":") ? `[${h}]` : h;
	return p ? `${hostText}:${p}` : hostText;
}

export function createGameAddress(ctx) {
	const { t } = ctx;
	const section = document.getElementById("opt-addr");
	/** Redraws wait while the player selects text here (to copy the warning…). */
	const guard = section ? createRedrawGuard(section) : null;
	/** @type {{address: string, host: string, port: number, local: boolean, default: boolean, fixed: boolean} | null} */
	let state = null;
	let notice = "";

	const api = (init = {}) =>
		fetch("/api/v1/game/address", {
			...init,
			headers: { authorization: `Bearer ${ctx.token()}`, ...(init.body ? { "content-type": "application/json" } : {}) },
		});

	const el = (tag, cls, text) => {
		const e = document.createElement(tag);
		if (cls) e.className = cls;
		if (text !== undefined) e.textContent = text;
		return e;
	};
	const button = (cls) => {
		const b = el("button", cls);
		b.type = "button";
		return b;
	};

	// Built once: the fields keep what the player is typing while the state redraws.
	const help = el("p", "addr-help");
	const row = el("div", "addr-row");
	const hostLabel = el("label");
	hostLabel.htmlFor = "opt-addr-host";
	const host = el("input", "addr-host");
	host.id = "opt-addr-host";
	const portLabel = el("label");
	portLabel.htmlFor = "opt-addr-port";
	const port = el("input", "addr-port");
	port.id = "opt-addr-port";
	port.inputMode = "numeric";
	port.maxLength = 5;
	for (const f of [host, port]) {
		f.autocomplete = "off";
		f.spellcheck = false;
		f.addEventListener("keydown", (e) => {
			if (e.key === "Enter") send(joinAddress(host.value, port.value));
		});
	}
	host.maxLength = 64;
	row.append(hostLabel, host, el("span", "addr-sep", ":"), portLabel, port);
	const buttons = el("div", "addr-buttons");
	const apply = button("addr-apply");
	const reset = button("addr-reset");
	buttons.append(apply, reset);
	const fixed = el("p", "addr-help");
	const error = el("div", "pass-error");
	const line = el("span", "pass-state");
	const warn = el("div", "addr-warn");
	// Version started on the other PC: the passphrase « Channel » setting, repeated here while the game is remote.
	const launched = el("div", "addr-launched");
	const launchedRow = el("div", "addr-row");
	const launchedLabel = el("label");
	launchedLabel.htmlFor = "opt-addr-launched";
	const launchedSelect = el("select");
	launchedSelect.id = "opt-addr-launched";
	const launchedLine = el("span", "pass-state");
	launchedRow.append(launchedLabel, launchedSelect);
	launched.append(launchedRow, launchedLine);
	/** @type {{mode: string, other: {on: boolean}} | null} last passphrase state seen by the passphrase section */
	let pass = null;
	launchedSelect.addEventListener("change", async () => {
		try {
			const r = await fetch("/api/v1/game/passphrase", {
				method: "PUT",
				headers: { authorization: `Bearer ${ctx.token()}`, "content-type": "application/json" },
				body: JSON.stringify({ mode: launchedSelect.value }),
			});
			if (r.status === 200) pass = await r.json();
		} catch {
			/* app stopped */
		}
		ctx.passChanged?.();
		render();
	});
	apply.addEventListener("click", () => send(joinAddress(host.value, port.value)));
	reset.addEventListener("click", () => send(""));
	section?.append(help, row, buttons, fixed, error, line, launched, warn);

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

	async function send(address) {
		try {
			const r = await api({ method: "PUT", body: JSON.stringify({ address }) });
			const body = await r.json().catch(() => ({}));
			if (r.status === 200) {
				state = body;
				notice = "";
				fill();
				ctx.passChanged?.();
			} else notice = errorOf(body.error, t);
		} catch {
			/* app stopped: nothing to show here */
		}
		render();
	}

	/** Fields from the saved state (after loading or applying, never while the player types). */
	function fill() {
		if (!state) return;
		const parts = splitAddress(state.address);
		host.value = parts.host;
		port.value = parts.port;
	}

	function render() {
		if (!section || !state || guard?.busy()) return;
		const view = addressView(state, ctx.connected(), t);
		help.textContent = t("addrHelp");
		hostLabel.textContent = t("addrHost");
		portLabel.textContent = t("addrPort");
		apply.textContent = t("addrApply");
		reset.textContent = t("addrReset");
		host.readOnly = view.readOnly;
		port.readOnly = view.readOnly;
		host.classList.toggle("bad", !!notice);
		buttons.hidden = view.readOnly;
		reset.disabled = view.resetDisabled;
		fixed.hidden = !view.readOnly;
		fixed.textContent = t("addrFixed");
		error.hidden = !notice;
		error.textContent = notice;
		line.className = `pass-state ${view.line.cls}`;
		line.replaceChildren(el("i"), ` ${view.line.text}`);
		warn.hidden = !view.warn;
		warn.textContent = view.warn ?? "";
		const lv = launchedView(state, pass, t);
		launched.hidden = !lv.show;
		if (lv.show) {
			launchedLabel.textContent = t("addrLaunched");
			if (launchedSelect.options.length !== lv.options.length || launchedSelect.options[0]?.textContent !== lv.options[0][1]) {
				launchedSelect.replaceChildren(...lv.options.map(([v, text]) => Object.assign(el("option", "", text), { value: v })));
			}
			launchedSelect.value = lv.value;
			launchedSelect.classList.toggle("need", lv.value === "auto");
			launchedLine.className = `pass-state ${lv.line.cls}`;
			launchedLine.replaceChildren(el("i"), ` ${lv.line.text}`);
		}
	}

	return {
		/** Shown only on the PC with the app token; call again after a token change. */
		async check() {
			const ok = await load();
			if (section) section.hidden = !ok;
			if (ok) {
				fill();
				render();
			}
		},
		applyTexts() {
			const h = document.getElementById("opt-h-addr");
			if (h) h.textContent = t("optAddr");
			render();
		},
		/** Game connected or not (status event): the state line follows. */
		render,
		/** Passphrase state read by the passphrase section (channel chosen, other channel on). */
		setPass(next) {
			pass = next;
			render();
		},
	};
}
