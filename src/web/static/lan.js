// SPDX-License-Identifier: MPL-2.0
// Fenêtre « Tablette / téléphone » : accès depuis le réseau local, invitation d'un appareil (QR code à usage unique),
// appareils appairés, actions dangereuses depuis un appareil. Sur le PC seulement (l'API répond 403 aux autres
// appareils). Adresse et QR code masqués à chaque ouverture : aucune IP à l'écran sans action explicite.

import { createRedrawGuard } from "./redraw-guard.js";

const POLL_MS = 3000;
/** While an invitation waits: read more often, to see at once the device that took it. */
const POLL_INVITE_MS = 1000;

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

/**
 * @param {object} ctx
 * @param {(key: string) => string} ctx.t
 * @param {() => string} ctx.token
 * @param {() => {id: string, name: string}[]} ctx.views vues disponibles (onglets)
 * @param {() => string | null} ctx.currentView vue affichée, sinon `null`
 * @param {() => string} [ctx.lang] langue des dates
 */
export function createLan(ctx) {
	const { t } = ctx;
	const openBtn = document.getElementById("lan-open");
	const dialog = document.getElementById("lan");
	/** Timer redraws wait while the player selects text in the window (to copy the address…). */
	const guard = createRedrawGuard(dialog);
	/** Something changed while the redraw had to wait: drawn at the next poll. */
	let stale = false;
	let state = null;
	let shown = false;
	let openOn = null;
	/** The player asked for the invitation in plain HTTP (both open): shown in red. */
	let plain = false;
	/** The optional « stop the warning » steps are unfolded (kept across redraws). */
	let caOpen = false;
	let qrUrl = null;
	let qrKey = "";
	let timer;
	let tick;
	let busy = false;
	let notice = "";

	const fmt = (key, ...args) => args.reduce((s, a, i) => s.replace(`{${i}}`, () => a), t(key));
	const api = (path, init = {}) =>
		fetch(path, { ...init, headers: { authorization: `Bearer ${ctx.token()}`, ...(init.body ? { "content-type": "application/json" } : {}) } });

	/** Waiting invitation (with its one-time link), if any. */
	const waiting = () => (state?.invite?.url && state.invite.expiresAt ? state.invite : null);
	/** One-time link of the waiting invitation, opening the chosen view. */
	/** Plain HTTP invitation: asked for (both open), or the only scheme open. */
	const plainLink = () => (plain && !!state?.http) || (!!state?.http && !state?.https);
	const link = () => {
		const w = waiting();
		if (!w) return "";
		const base = plain && state.http && state.https ? w.url.replace(/^https:/, "http:") : w.url;
		return base + (openOn ? `&view=${encodeURIComponent(openOn)}` : "");
	};

	async function load() {
		try {
			const r = await api("/api/v1/lan");
			if (r.status !== 200) return false;
			state = await r.json();
			return true;
		} catch {
			return false;
		}
	}

	/** Sends a change; the answer is the new state. */
	async function send(path, init, failKey = "lanFailed") {
		busy = true;
		notice = "";
		try {
			const r = await api(path, init);
			if (r.status === 200) state = await r.json();
			else {
				notice = t(r.status === 500 ? "lanListenFailed" : failKey);
				await load();
			}
		} catch {
			notice = t(failKey);
		}
		busy = false;
		render();
		await refreshQr();
		schedule();
	}
	const change = (body) => send("/api/v1/lan", { method: "PUT", body: JSON.stringify(body) });

	async function refreshQr() {
		const w = waiting();
		const asked = plain && !!state?.http && !!state?.https;
		const key = state?.enabled && w ? `${w.url}|${openOn ?? ""}|${asked ? "http" : ""}` : "";
		if (key === qrKey) return;
		qrKey = key;
		if (qrUrl) URL.revokeObjectURL(qrUrl);
		qrUrl = null;
		if (!key) return;
		let blob = null;
		try {
			const query = new URLSearchParams();
			if (openOn) query.set("view", openOn);
			if (asked) query.set("scheme", "http");
			const r = await api(`/api/v1/lan/qr${query.size ? `?${query}` : ""}`);
			if (r.ok) blob = await r.blob();
		} catch {
			/* QR indisponible : le lien reste copiable */
		}
		if (qrKey !== key) return; // demande plus récente en cours : c'est elle qui affiche son QR
		if (blob) qrUrl = URL.createObjectURL(blob);
		else qrKey = ""; // échec : redemandé au prochain sondage au lieu de rester une image cassée
		render();
	}

	async function copy() {
		const text = link();
		try {
			await navigator.clipboard.writeText(text);
			notice = t("lanCopied");
		} catch {
			// Repli : sélection d'un champ caché (navigateurs sans presse-papiers asynchrone).
			const area = el("textarea");
			area.value = text;
			area.style.position = "fixed";
			area.style.opacity = "0";
			document.body.append(area);
			area.select();
			const ok = document.execCommand("copy");
			area.remove();
			notice = ok ? t("lanCopied") : t("lanCopyFailed");
		}
		render();
	}

	function devicesText(d) {
		const total = d.others + (d.pc ? 1 : 0);
		const others = d.others === 0 ? null : d.others === 1 ? t("lanOneDevice") : fmt("lanNDevices", d.others);
		const detail = [d.pc ? t("lanThisPc") : null, others].filter(Boolean).join(" + ");
		return detail ? `${t("lanDevices")} ${total} (${detail})` : `${t("lanDevices")} 0`;
	}

	const day = (iso) => new Date(iso).toLocaleDateString(ctx.lang?.() ?? undefined, { day: "numeric", month: "numeric" });
	const when = (iso) => new Date(iso).toLocaleString(ctx.lang?.() ?? undefined, { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
	const left = (iso) => {
		const s = Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 1000));
		return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
	};
	const nameOf = (d) => (d.legacy && !d.name ? t("lanDeviceLegacy") : d.name);

	/** « Add a device »: the button, the waiting invitation (QR code, link, countdown), or the device that took it. */
	function addSection() {
		const sec = el("div", "lan-sec");
		const head = el("div", "lan-addhead");
		head.append(el("h3", "", t("lanAddTitle")));
		// Both open: HTTPS | HTTP switch for the invitation (HTTPS by default, HTTP in red).
		if (state.https && state.http) {
			const sw = el("div", "lan-scheme");
			sw.setAttribute("role", "group");
			sw.setAttribute("aria-label", t("lanQrScheme"));
			for (const [value, label] of [[false, "🔒 HTTPS"], [true, "🔓 HTTP"]]) {
				const b = button(value === plain ? (value ? "on plain" : "on") : "", label);
				b.setAttribute("aria-pressed", String(value === plain));
				b.title = t(value ? "lanQrHttp" : "lanQrHttps");
				b.addEventListener("click", () => {
					if (plain === value) return;
					plain = value;
					refreshQr();
					render();
				});
				sw.append(b);
			}
			head.append(sw);
		}
		sec.append(head);
		const w = waiting();
		const used = state.invite?.usedBy ? state.paired.find((d) => d.id === state.invite.usedBy) : null;
		if (!w) {
			if (used) sec.append(el("p", "lan-ok", fmt("lanInviteUsed", nameOf(used))));
			else sec.append(el("p", "lan-help", t("lanAddHelp")));
			const add = button("primary", t(used ? "lanAddAnother" : "lanAddBtn"));
			add.disabled = busy;
			add.addEventListener("click", () => {
				shown = false;
				send("/api/v1/lan/invite", { method: "POST" });
			});
			sec.append(add);
			return sec;
		}
		const body = el("div", "lan-body");
		// QR code (masqué : flou + voile)
		const qrw = el("div", `lan-qrw${shown ? "" : " hid"}${plainLink() ? " plain" : ""}`);
		const img = el("img", "lan-qr");
		img.alt = t("lanQrAlt");
		if (qrUrl) img.src = qrUrl;
		qrw.append(img);
		if (!shown) {
			const mask = el("div", "lan-mask");
			const show = button("", t("lanShow"));
			show.addEventListener("click", () => ((shown = true), render()));
			mask.append(el("span", "", "🙈"), el("span", "", t("lanQrHidden")), show);
			qrw.append(mask);
		}
		const info = el("div", "lan-info");
		info.append(el("p", "", t("lanScan")));
		const count = el("p", "lan-left", fmt("lanInviteLeft", left(w.expiresAt)));
		count.dataset.expires = w.expiresAt;
		info.append(count);
		const urlrow = el("div", "lan-urlrow");
		const url = el("div", "lan-url");
		if (shown) url.textContent = link();
		else url.append(el("span", "lan-dots", "••••••••••••••••••••••••"));
		const eye = button("", shown ? t("lanHide") : t("lanShow"));
		eye.addEventListener("click", () => ((shown = !shown), render()));
		urlrow.append(url, eye);
		info.append(urlrow);

		// Vue ouverte par le lien, carte réseau
		const opts = el("div", "lan-opts");
		const openLabel = el("label", "", `${t("lanOpenOn")} `);
		const openSel = el("select");
		for (const [value, label] of [["", t("lanOpenLast")], ["instrument", t("tabInstrument")], ...ctx.views().map((v) => [v.id, v.name])]) {
			const o = el("option", "", label);
			o.value = value;
			openSel.append(o);
		}
		openSel.value = openOn ?? "";
		openSel.addEventListener("change", () => {
			openOn = openSel.value || null;
			refreshQr();
			render();
		});
		openLabel.append(openSel);
		opts.append(openLabel);
		info.append(opts);

		const row = el("div", "lan-row");
		const copyBtn = button("", t("lanCopy"));
		copyBtn.addEventListener("click", copy);
		const cancel = button("", t("lanCancel"));
		cancel.addEventListener("click", () => send("/api/v1/lan/invite", { method: "DELETE" }));
		row.append(copyBtn, cancel);
		info.append(row);
		if (plainLink()) info.append(el("p", "lan-warn", t("lanQrPlainWarn")));
		body.append(qrw, info);
		sec.append(body);
		return sec;
	}

	/** Paired devices: connected or last seen, « new », remove one or all. */
	function devicesSection() {
		const sec = el("div", "lan-sec");
		sec.append(el("h3", "", fmt("lanPairedTitle", state.paired.length)));
		if (!state.paired.length) sec.append(el("p", "lan-help", t("lanNoPaired")));
		const list = el("ul", "lan-devs");
		for (const d of state.paired) {
			const li = el("li");
			li.append(el("span", `lan-dot${d.connected ? " on" : ""}`));
			const grow = el("div", "lan-grow");
			const name = el("div", "lan-name", nameOf(d));
			if (d.isNew) name.append(el("span", "lan-new", t("lanDeviceNew")));
			// Connected: encrypted (green) or plain HTTP (red).
			if (d.scheme) {
				const plainDev = d.scheme === "http";
				const tag = el("span", `lan-via${plainDev ? " plain" : ""}`, plainDev ? "🔓 HTTP" : "🔒 HTTPS");
				tag.title = t(plainDev ? "lanDeviceHttp" : "lanDeviceHttps");
				name.append(tag);
			}
			const seen = d.connected ? t("lanDeviceNow") : d.lastSeen ? fmt("lanDeviceSeen", when(d.lastSeen)) : t("lanDeviceNotSeen");
			grow.append(name, el("div", "lan-meta", `${seen} · ${fmt("lanDeviceAdded", day(d.added))}`));
			const rename = button("", t("lanRename"));
			rename.disabled = busy;
			rename.addEventListener("click", () => {
				const name = prompt(t("lanRenameAsk"), nameOf(d))?.trim();
				if (name && name !== d.name) send(`/api/v1/lan/devices/${encodeURIComponent(d.id)}/name`, { method: "PUT", body: JSON.stringify({ name }) });
			});
			const rm = button("", t("lanRemove"));
			rm.disabled = busy;
			rm.addEventListener("click", () => send(`/api/v1/lan/devices/${encodeURIComponent(d.id)}`, { method: "DELETE" }));
			li.append(grow, rename, rm);
			list.append(li);
		}
		sec.append(list);
		if (state.paired.length) {
			const row = el("div", "lan-row");
			const all = button("danger", t("lanRemoveAll"));
			all.disabled = busy;
			all.addEventListener("click", () => {
				if (confirm(t("lanRemoveAllConfirm"))) send("/api/v1/lan/devices", { method: "DELETE" });
			});
			row.append(all);
			sec.append(row, el("p", "lan-help", t("lanRemoveHelp")));
		}
		sec.append(el("p", "lan-dev", devicesText(state.devices)));
		return sec;
	}

	/** Dangerous actions from a device: like on the PC, confirmation (default), never. */
	function dangerSection() {
		const sec = el("div", "lan-sec");
		sec.append(el("h3", "", t("lanDangerTitle")), el("p", "lan-help", t("lanDangerHelp")));
		for (const value of ["press", "confirm", "never"]) {
			const l = el("label", "lan-radio");
			const i = el("input");
			i.type = "radio";
			i.name = "lan-danger";
			i.value = value;
			i.checked = state.dangerous === value;
			i.disabled = busy;
			i.addEventListener("change", () => change({ dangerous: value }));
			l.append(i, el("span", "", t(`lanDanger_${value}`)));
			sec.append(l);
		}
		return sec;
	}

	/**
	 * How devices connect: encrypted (HTTPS, on by default) and / or plain (HTTP, for devices already paired that
	 * way), on the same port; at least one stays ticked (the last one cannot be unticked). HTTPS: what the phone shows
	 * the first time and how to remove the warning (install the local authority, until when). HTTP: red warning.
	 */
	function httpsSection() {
		const section = el("div", "lan-https");
		section.append(el("b", "", t("lanSchemes")));
		const box = (key, checked, other, onChange) => {
			const label = el("label", "lan-all");
			const input = el("input");
			input.type = "checkbox";
			input.checked = checked;
			// At least one: the only ticked box cannot be unticked.
			input.disabled = busy || (checked && !other);
			if (checked && !other) label.title = t("lanSchemeMin");
			input.addEventListener("change", () => onChange(input));
			label.append(input, el("span", "", t(key)));
			section.append(label);
		};
		box("lanHttps", !!state.https, !!state.http, (input) => {
			if (!input.checked && !confirm(t("lanHttpsOffConfirm"))) return (input.checked = true);
			change({ https: input.checked });
		});
		if (state.https) {
			section.append(el("p", "lan-hint", t("lanHttpsHint")));
			if (state.caValidTo) {
				const date = new Date(state.caValidTo).toLocaleDateString(document.documentElement.lang || undefined, { dateStyle: "long" });
				// Optional, folded: accepting the warning once is enough; installing the authority only removes it.
				const more = el("details", "lan-hint lan-ca");
				more.open = caOpen;
				more.addEventListener("toggle", () => (caOpen = more.open));
				const steps = el("ul", "lan-steps");
				steps.append(el("li", "", t("lanHttpsCaAndroid")), el("li", "", t("lanHttpsCaIos")));
				more.append(el("summary", "", t("lanHttpsCaMore")), el("p", "", t("lanHttpsCa").replaceAll("{date}", date)), steps);
				section.append(more);
			}
		}
		box("lanHttp", !!state.http, !!state.https, (input) => change({ http: input.checked }));
		if (state.http) section.append(el("p", "lan-warn", t(state.https ? "lanHttpBothWarn" : "lanHttpsOffWarn")));
		return section;
	}

	function render() {
		if (!dialog.open) return;
		stale = false;
		const on = !!state?.enabled;
		const box = el("div", `lan-dlg${on ? " on" : ""}`);
		box.append(el("h2", "", t("lanTitle")), el("p", "lan-sub", t("lanSub")));

		// Interrupteur
		const sw = el("label", "lan-sw");
		const input = el("input");
		input.type = "checkbox";
		input.setAttribute("role", "switch");
		input.checked = on;
		input.disabled = busy || !state;
		input.addEventListener("change", () => change({ enabled: input.checked }));
		const text = el("div");
		text.append(el("b", "", t("lanAllow")), el("small", "", on ? t("lanOn") : t("lanOff")));
		sw.append(input, el("span", "lan-tog"), text);
		box.append(sw);
		if (!on) box.append(el("p", "lan-off-note", t("lanFirewall")));
		if (state?.error === "listen_failed" && !notice) box.append(el("p", "lan-error", t("lanListenFailed")));
		if (on && !state.url) box.append(el("p", "lan-error", t("lanNoNetwork")));
		if (on) box.append(httpsSection());

		if (on && state.url) {
			box.append(addSection());
			if (state.networks) {
				const netLabel = el("label", "lan-net", `${t("lanNetwork")} `);
				const netSel = el("select");
				for (const n of state.networks) {
					const o = el("option", "", n.name);
					o.value = n.id;
					netSel.append(o);
				}
				netSel.value = state.network ?? "";
				netSel.disabled = busy;
				netSel.addEventListener("change", () => change({ network: netSel.value }));
				netLabel.append(netSel);
				box.append(netLabel);
			}
		}
		if (notice) box.append(el("p", "lan-notice", notice));
		// Paired devices and the danger rule stay visible with the access off (remove a device, choose the rule first).
		if (state) box.append(devicesSection(), dangerSection());

		if (on) {
			// Option avancée : toutes les interfaces (0.0.0.0), avec ses risques.
			const adv = el("details", "lan-adv");
			adv.open = !!state.all;
			adv.append(el("summary", "", t("lanAdvanced")));
			const all = el("label", "lan-all");
			const allInput = el("input");
			allInput.type = "checkbox";
			allInput.checked = !!state.all;
			allInput.disabled = busy;
			allInput.addEventListener("change", () => {
				if (allInput.checked && !confirm(t("lanAllConfirm"))) return (allInput.checked = false);
				change({ all: allInput.checked });
			});
			all.append(allInput, el("span", "", t("lanAll")));
			adv.append(all, el("p", "lan-warn", t("lanAllWarn")));
			box.append(adv);

			const notes = el("div", "lan-note");
			for (const key of ["lanNoteMasked", "lanNoteToken", state.https ? "lanNoteEncrypted" : "lanNoteUnencrypted"]) notes.append(el("div", "", t(key)));
			box.append(notes);
		}

		const foot = el("form", "lan-foot");
		foot.method = "dialog";
		const close = el("button", "", t("close"));
		close.type = "submit";
		foot.append(close);
		box.append(foot);
		dialog.replaceChildren(box);
	}

	/** Countdown of the waiting invitation, every second, without redrawing the window. */
	function countdown() {
		const c = dialog.querySelector(".lan-left");
		if (!c) return;
		if (Date.parse(c.dataset.expires) <= Date.now()) {
			c.textContent = t("lanInviteEnded");
			poll();
		} else c.textContent = fmt("lanInviteLeft", left(c.dataset.expires));
	}

	function schedule() {
		clearTimeout(timer);
		if (dialog.open) timer = setTimeout(poll, waiting() ? POLL_INVITE_MS : POLL_MS);
	}

	async function poll() {
		clearTimeout(timer);
		if (!dialog.open) return;
		// Redessiné seulement si quelque chose a changé (une liste ouverte ou le focus ne doit pas sauter).
		const before = JSON.stringify(state);
		const changed = !busy && (await load()) && JSON.stringify(state) !== before;
		// Sans effet si le QR affiché est à jour ; sinon (premier essai échoué…) redemandé.
		if (!busy) await refreshQr();
		if (changed) stale = true;
		if (stale && !guard.busy()) render();
		schedule();
	}

	openBtn.addEventListener("click", async () => {
		// Masqué à chaque ouverture ; vue proposée : celle affichée.
		shown = false;
		plain = false;
		notice = "";
		openOn = ctx.currentView();
		dialog.showModal();
		render();
		await load();
		await refreshQr();
		render();
		schedule();
		clearInterval(tick);
		tick = setInterval(countdown, 1000);
	});
	dialog.addEventListener("close", () => {
		clearTimeout(timer);
		clearInterval(tick);
		shown = false;
	});

	return {
		/** Bouton visible seulement si l'appli répond (PC) ; à rappeler après un changement de jeton. */
		async check() {
			openBtn.hidden = !(await load());
		},
		applyTexts() {
			openBtn.textContent = t("lanButton");
			dialog.setAttribute("aria-label", t("lanTitle"));
			render();
		},
	};
}
