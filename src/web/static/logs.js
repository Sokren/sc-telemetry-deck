// SPDX-License-Identifier: MPL-2.0
// Fenêtre « Journaux » (⚙ Options) : où sont l'historique et le diagnostic, leur taille, ouvrir le dossier,
// exporter pour le support après un aperçu en phrases lisibles, vider. Sur le PC seulement (l'API répond 403 ailleurs).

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
const fill = (text, vars) => text.replace(/\{([a-z]+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k])));

/** Étiquette d'une ligne : couleur et mot court dans l'aperçu. */
export function tagOf(line) {
	if (line.event === "dangerous_action") return "sensitive";
	if (line.event === "access_denied") return "denied";
	if (line.level === "error") return "error";
	if (line.source === "game") return "game";
	if (String(line.source).startsWith("plugin:")) return "plugin";
	if (line.source === "api:mobile") return "mobile";
	if (String(line.source).startsWith("api:ext:")) return "external";
	if (line.source === "api:admin") return "admin";
	return "app";
}

/**
 * Phrase lisible d'une ligne de journal, dans la langue de `t` ; les jetons et plugins par leur nom quand on le
 * connaît (sinon leur identifiant). Diagnostic lines are written in English: the page translates them by event
 * (`logEvent_<event>`); an unknown event shows its message, and an older "FR / EN" message shows the matching half.
 * @param {{source: string, event: string, level?: string, reason?: string, msg?: string, data?: Record<string, unknown>}} line
 * @param {(key: string) => string} t
 * @param {{tokens: Record<string, string>, plugins: Record<string, string>}} names
 */
export function sentenceOf(line, t, names) {
	const data = line.data ?? {};
	const repeat = typeof data.repeat === "number" && data.repeat > 0 ? fill(t("logRepeat"), { n: data.repeat }) : "";
	const key = `logEvent_${line.event}`;
	if (line.msg !== undefined && !t(key)) {
		const [fr, en] = line.msg.split(" / ");
		return (t("logLangEn") === "1" ? (en ?? fr) : fr) + repeat;
	}
	const token = (id) => (names.tokens[id] ? `« ${names.tokens[id]} »` : String(id));
	// "custom": rights chosen one by one (an unknown level name is shown as is, never an error).
	const level = (l) => (!l ? "" : l === "custom" ? t("rightsCustom") : (t(`accessLevel_${l}`) ?? String(l)).replace(" ⚠", ""));
	const pluginId = String(line.source).startsWith("plugin:") ? String(line.source).slice(7) : "";
	const who = (() => {
		const s = String(line.source);
		if (s === "api:admin") return t("logWhoAdmin");
		if (s === "api:mobile") return t("logWhoMobile");
		if (s.startsWith("api:ext:")) return token(s.slice(8));
		if (s.startsWith("plugin:")) return fill(t("logWhoPlugin"), { name: names.plugins[pluginId] ? `« ${names.plugins[pluginId]} »` : pluginId });
		return t("logWhoUnknown");
	})();
	const vars = {
		version: data.version,
		token: token(data.token),
		level: level(data.level),
		from: level(data.from),
		to: level(data.to),
		plugin: names.plugins[pluginId] ? `« ${names.plugins[pluginId]} »` : pluginId,
		code: data.code,
		action: data.action,
		// Rights a plugin asked for or was refused (keys of `can`, comma separated).
		rights: data.rights ?? "—",
		status: data.status,
		route: data.route ?? "—",
		method: data.method ?? "",
		port: data.port ?? "—",
		dropped: data.dropped ?? "?",
		who,
		reason: line.reason ? (t(`logReason_${line.reason}`) ?? line.reason) : "",
	};
	const text = t(key);
	return (text ? fill(text, vars) : line.event) + repeat;
}

/**
 * @param {object} ctx
 * @param {(key: string) => string} ctx.t
 * @param {() => string} ctx.token jeton de l'appli
 * @param {() => string} ctx.lang langue de la page (dates)
 */
export function createLogs(ctx) {
	const { t } = ctx;
	const openBtn = document.getElementById("logs-open");
	const dialog = document.getElementById("logs");
	/** @type {{dir: string, files: {name: string, bytes: number}[], totalBytes: number, maxBytes: number, failed: boolean} | null} */
	let state = null;
	/** Aperçu de l'export : `null` tant qu'on ne l'a pas demandé. */
	let preview = null;
	let names = { tokens: {}, plugins: {} };
	let notice = "";
	let busy = false;
	// « ← » while the export preview is shown goes back to the logs window, not to Options.
	dialog.backLabel = () => (preview ? t("backToLogs") : undefined);
	dialog.backTitle = () => (preview ? t("backToListTitle") : "");
	dialog.goBack = () => {
		if (!preview) return false;
		preview = null;
		render();
		dialog.scrollTop = 0;
		return true;
	};

	const api = (path, init = {}) => fetch(path, { ...init, headers: { authorization: `Bearer ${ctx.token()}` } });
	const size = (bytes) => {
		const mb = bytes / 1_048_576;
		return mb >= 1 ? `${mb.toLocaleString(ctx.lang(), { maximumFractionDigits: 1 })} ${t("logMb")}` : `${Math.ceil(bytes / 1024)} ${t("logKb")}`;
	};
	const sum = (prefix) => (state?.files ?? []).filter((f) => f.name.startsWith(prefix)).reduce((n, f) => n + f.bytes, 0);
	const when = (iso) => {
		const d = new Date(iso);
		return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(ctx.lang(), { dateStyle: "short", timeStyle: "short" });
	};

	async function load() {
		try {
			const r = await api("/api/v1/logs");
			if (r.status !== 200) return false;
			state = await r.json();
			return true;
		} catch {
			return false;
		}
	}

	/** Noms des jetons et des plugins, pour l'aperçu (les journaux n'ont que leurs identifiants). */
	async function loadNames() {
		const out = { tokens: {}, plugins: {} };
		try {
			const r = await api("/api/v1/access/tokens");
			if (r.ok) for (const tok of (await r.json()).tokens) out.tokens[tok.id] = tok.name;
		} catch {
			/* sans noms : identifiants */
		}
		try {
			const r = await api("/api/v1/plugins");
			if (r.ok) for (const p of (await r.json()).plugins) out.plugins[p.id] = p.manifest?.name ?? p.id;
		} catch {
			/* idem */
		}
		names = out;
	}

	async function showPreview() {
		busy = true;
		render();
		await loadNames();
		try {
			const r = await api("/api/v1/logs/preview?limit=200");
			preview = r.ok ? (await r.json()).entries : [];
		} catch {
			preview = [];
		}
		busy = false;
		render();
	}

	async function saveZip() {
		busy = true;
		render();
		try {
			const r = await api("/api/v1/logs/export");
			if (!r.ok) throw new Error(String(r.status));
			const url = URL.createObjectURL(await r.blob());
			const a = el("a");
			a.href = url;
			a.download = `sc-telemetry-logs-${new Date().toISOString().slice(0, 10)}.zip`;
			document.body.append(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 5000);
			notice = t("logExported");
			preview = null;
		} catch {
			notice = t("logFailed");
		}
		busy = false;
		await load();
		render();
	}

	async function clearAll() {
		if (!confirm(t("logClearConfirm"))) return;
		busy = true;
		render();
		const r = await api("/api/v1/logs", { method: "DELETE" }).catch(() => undefined);
		notice = r?.status === 204 ? t("logCleared") : t("logFailed");
		preview = null;
		busy = false;
		await load();
		render();
	}

	function render() {
		if (!dialog.open) return;
		const box = el("div", "log-dlg");
		box.append(el("h2", "", t("logTitle")), el("p", "lan-sub", t("logSub")));
		if (state?.failed) box.append(el("p", "log-failed", t("logWriteFailed")));
		if (!state) box.append(el("p", "acc-muted", t("accessLoading")));
		else {
			const cards = el("div", "log-cards");
			for (const [label, bytes, hint] of [
				[t("logHistory"), sum("audit"), t("logHistoryHint")],
				[t("logDiag"), sum("app"), t("logDiagHint")],
			]) {
				const card = el("div", "log-card");
				card.append(el("small", "", label), el("b", "", size(bytes)), el("small", "log-hint", hint));
				cards.append(card);
			}
			box.append(cards, el("code", "log-dir", state.dir));
			const row = el("div", "lan-row");
			const folder = button("", `📂 ${t("logOpenFolder")}`);
			folder.addEventListener("click", () => api("/api/v1/logs/open-folder", { method: "POST" }));
			const exp = button("acc-primary", `🗜 ${t("logExport")}`);
			exp.disabled = busy;
			exp.addEventListener("click", showPreview);
			const clear = button("log-danger", `🗑 ${t("logClear")}`);
			clear.disabled = busy;
			clear.addEventListener("click", clearAll);
			row.append(folder, exp, clear);
			box.append(row);
		}
		if (preview) {
			const sec = el("div", "log-preview");
			sec.append(el("h3", "", t("logPreviewTitle")));
			const list = el("div", "log-lines");
			if (!preview.length) list.append(el("p", "acc-muted", t("logEmpty")));
			for (const line of preview) {
				const row = el("div", "log-line");
				const tag = tagOf(line);
				row.append(el("span", "log-when", when(line.ts)), el("span", `log-tag log-${tag}`, t(`logTag_${tag}`)), el("span", "", sentenceOf(line, t, names)));
				list.append(row);
			}
			sec.append(list, el("p", "lan-sub", t("logPreviewNote")));
			const acts = el("div", "lan-row");
			const cancel = button("", t("logCancel"));
			cancel.addEventListener("click", () => ((preview = null), render()));
			const save = button("acc-primary", t("logSaveZip"));
			save.disabled = busy;
			save.addEventListener("click", saveZip);
			acts.append(cancel, save);
			sec.append(acts);
			box.append(sec);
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
	}

	async function open() {
		preview = null;
		notice = "";
		dialog.showModal();
		render();
		if (!(await load())) notice = t("logFailed");
		render();
	}
	openBtn.addEventListener("click", open);

	return {
		/** Bouton visible seulement sur le PC avec le jeton de l'appli. */
		async check() {
			let ok = false;
			try {
				ok = (await api("/api/v1/logs")).status === 200;
			} catch {
				/* appli arrêtée */
			}
			openBtn.hidden = !ok;
			document.getElementById("opt-logs").hidden = !ok;
		},
		applyTexts() {
			openBtn.textContent = t("logButton");
			document.getElementById("opt-h-logs").textContent = t("logTitle");
			dialog.setAttribute("aria-label", t("logTitle"));
			render();
		},
	};
}
