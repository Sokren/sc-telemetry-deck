// SPDX-License-Identifier: MPL-2.0
// « Overlays » window (⚙ Options › Links): which cards and views are shown over the game, how strong their
// background is, placing them on the screen, and their address for OBS. On the PC only (the API answers 403 elsewhere).
// The overlay program itself is a separate, optional download (a browser cannot make a see-through window).

const RELEASES = "https://github.com/Sokren/sc-telemetry-deck/releases/latest";
/** « Install and usage », 42 seconds, in the language of the app. */
const GUIDE_VIDEO = { en: "https://youtube.com/shorts/JdnSEFixclM", fr: "https://youtube.com/shorts/Bu_Qqabemyw" };
/** Display options an overlay follows (same list as src/web/overlays.ts). */
export const LOOK_KEYS = ["sctd-lang", "sctd-theme", "sctd-numbers", "sctd-heading-look", "sctd-instrument-lights", "sctd-ship-picture", "sctd-shield-sides", "sctd-danger-alert"];
const POLL_MS = 2000;
/** Narrowest overlay (px), as in src/web/overlays.ts. */
const MIN_WIDTH = 160;

const el = (tag, cls, text) => {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text !== undefined) e.textContent = text;
	return e;
};
const button = (cls, text, run) => {
	const b = el("button", cls, text);
	b.type = "button";
	b.addEventListener("click", run);
	return b;
};

/** Address to paste in OBS: complete, whatever the app's port. */
export const obsUrl = (item, origin) => new URL(item.url, origin).href;

/** What the bottom of the window offers: get the program, start it, or place the overlays. */
export function programStep(state) {
	if (state.program.running) return "place";
	return state.program.installed ? "start" : "missing";
}

/**
 * @param {object} ctx
 * @param {(key: string) => string} ctx.t
 * @param {() => string} ctx.token app token
 * @param {() => string} ctx.lang language of the page
 * @param {(item: object) => string} ctx.itemLabel name of a view item
 * @param {(id: string) => string} ctx.emptyReason why an overlay shows nothing right now (static/overlay.js), "" if it does
 * @param {() => Record<string, string>} ctx.look display options of this page
 */
export function createOverlays(ctx) {
	const { t } = ctx;
	const openBtn = document.getElementById("overlays-open");
	const dialog = document.getElementById("overlays");
	let state = null;
	let notice = "";
	/** Overlay whose OBS address was just copied. */
	let copied = null;
	/** Tab of the page whose cards are listed. */
	let tab = null;
	/** Overlay whose settings are unfolded. */
	let open = null;
	/** The guide is shown in place of the list. */
	let guide = false;
	let available = false;
	let timer;
	/** Texts and rows as drawn: polling redraws only when something changed (a slider being moved stays in hand). */
	let drawn = "";

	async function api(method, path, body) {
		try {
			const r = await fetch(`${path}?lang=${ctx.lang()}`, {
				method,
				headers: { authorization: `Bearer ${ctx.token()}`, ...(body ? { "content-type": "application/json" } : {}) },
				...(body ? { body: JSON.stringify(body) } : {}),
			});
			return { status: r.status, body: await r.json().catch(() => null) };
		} catch {
			return { status: 0, body: null };
		}
	}
	/** Sends a change and shows the state the app answers. */
	async function change(method, path, body) {
		const r = await api(method, path, body);
		if (r.status === 200) state = r.body;
		notice = r.status === 200 ? "" : t("ovFailed");
		render();
		return r.status === 200;
	}
	const setItem = (id, patch) => change("PUT", `/api/v1/overlays/${encodeURIComponent(id)}`, patch);

	async function start() {
		const r = await api("POST", "/api/v1/overlays/start");
		notice = r.status === 202 ? "" : t("ovFailed");
		if (r.status === 202) setTimeout(refresh, 1500);
		render();
	}

	async function copyUrl(item) {
		const url = obsUrl(item, location.origin);
		try {
			await navigator.clipboard.writeText(url);
			copied = item.id;
		} catch {
			// Clipboard refused by the browser: the address is shown to be copied by hand.
			prompt(t("ovObs"), url);
		}
		render();
	}

	const partName = (p) => p.label ?? (p.kind ? ctx.itemLabel(p) : t(`ovPart_${p.id}`));
	/** What the card shows: one box per part; the last one stays. */
	function partList(item) {
		const list = el("div", "ov-parts");
		const last = item.parts.filter((p) => p.id !== "title" && !item.hide.includes(p.id));
		for (const p of item.parts) {
			const label = el("label");
			const input = el("input");
			input.type = "checkbox";
			input.checked = !item.hide.includes(p.id);
			input.disabled = last.length === 1 && last[0] === p;
			input.addEventListener("change", () => setItem(item.id, { hide: input.checked ? item.hide.filter((id) => id !== p.id) : [...item.hide, p.id] }));
			label.append(input, el("span", "", partName(p)));
			list.append(label);
		}
		return list;
	}

	function row(item) {
		const line = el("div", `ov-row${item.on ? " on" : ""}`);
		const sw = el("label", "lan-sw ov-sw");
		const input = el("input");
		input.type = "checkbox";
		input.checked = item.on;
		input.setAttribute("role", "switch");
		input.addEventListener("change", async () => {
			const on = input.checked;
			// Shown for the first time: the program starts if it is there, otherwise only the OBS address is of use.
			if ((await setItem(item.id, { on })) && on && programStep(state) === "start") start();
		});
		const text = el("span", "ov-name");
		text.append(el("b", "", item.name));
		sw.append(input, el("span", "lan-tog"), text);
		line.append(sw);
		const set = button("ov-set", `${t("ovSettings")} ${open === item.id ? "▴" : "▾"}`, () => {
			open = open === item.id ? null : item.id;
			render();
		});
		set.setAttribute("aria-expanded", String(open === item.id));
		line.append(set);
		if (open !== item.id) return line;
		const more = el("div", "ov-panel");
		const first = Math.max(MIN_WIDTH, item.naturalWidth);
		// The page of a plugin draws its own background.
		if (item.kind !== "plugin") {
			const bg = el("label", "ov-bg");
			const range = el("input");
			range.type = "range";
			range.min = "0";
			range.max = "100";
			range.step = "5";
			range.value = String(item.opacity);
			const value = el("output", "", `${item.opacity} %`);
			range.addEventListener("input", () => (value.textContent = `${range.value} %`));
			range.addEventListener("change", () => setItem(item.id, { opacity: Number(range.value) }));
			bg.append(el("span", "", t("ovBackground")), range, value);
			more.append(bg);
		}
		const seen = el("label", "ov-seen");
		const box = el("input");
		box.type = "checkbox";
		box.checked = item.captured;
		box.addEventListener("change", () => setItem(item.id, { captured: box.checked }));
		seen.append(box, el("span", "", t("ovCaptured")));
		seen.title = t(item.captured ? "ovCapturedOn" : "ovCapturedOff");
		more.append(seen);
		const size = button("ov-obs", `↺ ${t("ovSizeReset")}`, () => setItem(item.id, { width: first, pageWidth: null, pageHeight: null }));
		size.disabled = item.width === first && !item.pageWidth && !item.pageHeight;
		more.append(size);
		const obs = button("ov-obs", copied === item.id ? `✔ ${t("ovCopied")}` : t("ovObs"), () => copyUrl(item));
		obs.title = t("ovObsTip").replace("{w}", Math.round(item.pageWidth ?? item.naturalWidth));
		more.append(obs);
		if (item.parts) more.append(el("b", "ov-parts-h", t("ovParts")), partList(item));
		line.append(more);
		return line;
	}

	function outLink(text, href) {
		const a = el("a", "", `${text} ↗`);
		a.href = href;
		a.target = "_blank";
		a.rel = "noopener";
		return a;
	}

	const downloadLink = () => outLink(t("ovDownload"), RELEASES);

	/** How to install the program and use the overlays. */
	function guideSteps() {
		const steps = el("ol", "ov-steps");
		for (const id of ["get", "put", "game", "choose", "place"]) {
			const step = el("li", "", t(`ovGuide_${id}`));
			if (id === "get") {
				step.append(" ", downloadLink());
			}
			steps.append(step);
		}
		// A link, not a player: the app loads nothing from YouTube.
		const video = el("p", "ov-video");
		video.append(outLink(`▶ ${t("ovGuideVideo")}`, GUIDE_VIDEO[ctx.lang()] ?? GUIDE_VIDEO.en));
		return [video, steps, el("p", "lan-sub", t("ovGuide_obs"))];
	}

	/** One line when something turned on shows nothing right now, with the reason. */
	function emptyText() {
		const empty = (state?.overlays ?? []).filter((o) => o.on && o.kind !== "plugin").map((o) => [o.name, ctx.emptyReason(o.id)]).filter(([, why]) => why);
		if (!empty.length) return "";
		if (empty.some(([, why]) => why === "game")) return t("ovNoGame");
		return t("ovNoData").replace("{names}", empty.map(([name]) => name).join(", "));
	}

	function render() {
		if (!dialog.open) return;
		const empty = emptyText();
		const key = JSON.stringify(guide ? ["guide", ctx.lang()] : [state, notice, copied, tab, open, empty, ctx.lang()]);
		if (key === drawn) return;
		drawn = key;
		const focus = [...dialog.querySelectorAll("button, input")].indexOf(document.activeElement);
		const box = el("div", "ov-dlg");
		if (guide) {
			const foot = el("div", "lan-foot");
			const back = button("", t("ovBack"), () => {
				guide = false;
				render();
				dialog.querySelector(".ov-head button")?.focus();
			});
			foot.append(back);
			box.append(el("h2", "", t("ovGuide")), ...guideSteps(), foot);
			dialog.replaceChildren(box);
			dialog.scrollTop = 0;
			back.focus();
			return;
		}
		const openGuide = () => {
			guide = true;
			render();
		};
		const head = el("div", "ov-head");
		head.append(el("h2", "", t("ovTitle")), button("ov-obs", `📖 ${t("ovGuideShort")}`, openGuide));
		box.append(head, el("p", "lan-sub", t("ovSub")));
		if (!state) box.append(el("p", "acc-muted", t("accessLoading")));
		else {
			const step = programStep(state);
			if (step === "missing") {
				const p = el("div", "ov-missing");
				p.append(el("span", "", t("ovGuideMissing")), downloadLink());
				box.append(p);
			}
			if (empty) box.append(el("p", "ov-warn", empty));
			const list = el("div", "ov-list");
			const tabs = new Map(state.overlays.map((o) => [o.tab, o.from]));
			if (!tabs.has(tab)) tab = state.overlays.find((o) => o.on)?.tab ?? state.overlays[0]?.tab;
			const bar = el("div", "ov-tabs");
			bar.setAttribute("role", "tablist");
			for (const [id, name] of tabs) {
				const on = state.overlays.filter((o) => o.tab === id && o.on).length;
				const b = button("", name, () => {
					tab = id;
					render();
				});
				b.setAttribute("role", "tab");
				b.setAttribute("aria-selected", String(id === tab));
				if (on) b.append(el("span", "ov-count", String(on)));
				bar.append(b);
			}
			list.append(...state.overlays.filter((o) => o.tab === tab).map(row));
			box.append(bar, list);
			const acts = el("div", "lan-row ov-acts");
			if (step === "start") acts.append(button("acc-primary", t("ovStart"), start));
			if (step === "place") {
				const place = button("acc-primary", t(state.placing ? "ovPlaceDone" : "ovPlace"), () => change("PUT", "/api/v1/overlays", { placing: !state.placing }));
				place.disabled = !state.overlays.some((o) => o.on);
				acts.append(place, button("", t(state.hidden ? "ovShowAll" : "ovHideAll"), () => change("PUT", "/api/v1/overlays", { hidden: !state.hidden })));
				acts.append(el("small", "ov-keys", t("ovKeys")));
			}
			box.append(acts);
		}
		if (notice) box.append(el("p", "lan-notice", notice));
		const foot = el("form", "lan-foot");
		foot.method = "dialog";
		const close = el("button", "", t("close"));
		close.type = "submit";
		foot.append(close);
		box.append(foot);
		const scroll = dialog.scrollTop;
		dialog.replaceChildren(box);
		dialog.scrollTop = scroll;
		if (focus >= 0) dialog.querySelectorAll("button, input")[focus]?.focus();
	}

	async function refresh() {
		const r = await api("GET", "/api/v1/overlays");
		if (r.status === 200) state = r.body;
		else if (!state) notice = t("ovFailed");
		// Never under the player's hand: a slider being moved is redrawn at the next round.
		if (!dialog.querySelector('input[type="range"]:active')) render();
	}

	openBtn.addEventListener("click", () => {
		notice = "";
		copied = null;
		guide = false;
		drawn = "";
		dialog.showModal();
		render();
		refresh();
		clearInterval(timer);
		timer = setInterval(refresh, POLL_MS);
	});
	// Placing goes on once this window is closed: each overlay has its own « OK », and Home ends it too.
	dialog.addEventListener("close", () => clearInterval(timer));

	const sendLook = () => {
		if (available) api("PUT", "/api/v1/overlays", { look: ctx.look() });
	};

	return {
		sendLook,
		/** Shown only on the PC with the app's token. */
		async check() {
			available = (await api("GET", "/api/v1/overlays")).status === 200;
			openBtn.hidden = !available;
			document.getElementById("opt-overlays").hidden = !available;
			sendLook();
		},
		applyTexts() {
			openBtn.textContent = t("ovButton");
			document.getElementById("opt-h-overlays").textContent = t("ovTitle");
			dialog.setAttribute("aria-label", t("ovTitle"));
			render();
		},
	};
}
