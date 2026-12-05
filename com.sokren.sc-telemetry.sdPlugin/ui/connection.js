// SPDX-License-Identifier: MPL-2.0
// « Game connection » block, shared by every key (plugin global settings): shows the state sent by the plugin
// (`gameAuthStatus`) and the « Other » field only when its box is ticked. The passphrases themselves are only
// written by the sdpi fields; the plugin never sends them back.
// Folding (`data-mode="fold"`, normal keys): the plugin says when the full block must be open (`open`: refusal,
// or the game never accepted yet). « Change » opens it by hand on this page only, « Hide » folds it again.
// `data-mode="open"` (Game Connection key): always open, no links.
(() => {
	const client = window.SDPIComponents?.streamDeckClient;
	const $ = (id) => document.getElementById(id);
	const block = $("game-auth");
	const state = $("game-auth-state");
	const otherRow = $("game-auth-other");
	const fields = $("game-auth-fields");
	const errorRow = $("game-auth-error-row");
	const errorText = $("game-auth-error");
	const changeRow = $("game-auth-change-row");
	const hideRow = $("game-auth-hide-row");
	const COLORS = { ok: "#3ddc84", warn: "#ffb238", bad: "#ff6b6b", unknown: "#9a9a9a" };
	const alwaysOpen = block?.dataset.mode !== "fold";

	/** `open` from the plugin (`null` until it answers); `manual` = opened with « Change ». */
	let pluginOpen = null;
	let manual = false;

	const layout = () => {
		const forced = pluginOpen === true;
		const open = alwaysOpen || forced || manual;
		if (fields) fields.hidden = !open;
		if (changeRow) changeRow.hidden = alwaysOpen || open;
		if (hideRow) hideRow.hidden = alwaysOpen || forced || !manual;
	};

	const show = (p) => {
		if (!state || !p || typeof p.text !== "string") return;
		state.textContent = p.text;
		state.style.color = COLORS[p.cls] ?? COLORS.unknown;
		if (errorText && errorRow) {
			errorText.textContent = typeof p.error === "string" ? p.error : "";
			errorRow.hidden = !errorText.textContent;
		}
		const next = p.open === true;
		// The plugin's decision changed (refusal, or accepted again): it wins over « Change » / « Hide ».
		if (next !== pluginOpen) manual = false;
		pluginOpen = next;
		layout();
	};
	const settingsOf = (ev) => ev?.payload?.settings ?? ev?.settings ?? ev ?? {};
	const toggleOther = (s) => {
		if (otherRow) otherRow.hidden = s?.passOtherOn !== true;
	};
	const reload = () => client?.getGlobalSettings?.().then((ev) => toggleOther(settingsOf(ev))).catch(() => {});
	const onActivate = (el, fn) => {
		el?.addEventListener("click", fn);
		el?.addEventListener("keydown", (e) => {
			if (e.key === "Enter" || e.key === " ") (e.preventDefault(), fn());
		});
	};

	onActivate($("game-auth-change"), () => ((manual = true), layout()));
	onActivate($("game-auth-hide"), () => ((manual = false), layout()));
	// Until the plugin answers: folded with « Change » on normal keys.
	layout();

	client?.sendToPropertyInspector?.subscribe?.((ev) => {
		const p = ev?.payload;
		if (p?.event === "gameAuthStatus") show(p);
	});
	client?.didReceiveGlobalSettings?.subscribe?.((ev) => toggleOther(settingsOf(ev)));
	reload();
	// The checkbox lives in the sdpi shadow DOM: read the saved value again after a click.
	$("game-auth-other-on")?.addEventListener("click", () => setTimeout(reload, 300));
	client?.send?.("sendToPlugin", { event: "gameAuthStatus" });
})();
