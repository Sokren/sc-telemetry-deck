// SPDX-License-Identifier: MPL-2.0
// ⚙ Options › Game › « Game schema »: which schema the app uses, « Scan the game… » (window that reads
// StarCitizen.exe of the LIVE or PTU folder, shows what changes and saves it for the next start), back to the
// previous or built-in schema. On the PC; elsewhere the section only shows the schema in use (read-only).

import { createRedrawGuard } from "./redraw-guard.js";
import { buildName, diffLines, issueUrl, searchUrl } from "./schema-report.js";

/** Texts used by this section and its window (tests: every one exists in French and English). */
export const SCHEMA_KEYS = [
	"optSchema",
	"schemaPcOnly",
	"schemaUsed",
	"schemaScannedAt",
	"schemaBuiltinLabel",
	"schemaNextLabel",
	"schemaBuiltin",
	"schemaScanned",
	"schemaOverride",
	"schemaPending",
	"schemaNoticeFallback",
	"schemaNoticeOlder",
	"schemaScanButton",
	"schemaRevertPrevious",
	"schemaRevertBuiltin",
	"schemaHelp",
	"schemaTitle",
	"schemaPick",
	"schemaFolderMissing",
	"schemaFolderFound",
	"schemaFolderBad",
	"schemaMb",
	"schemaReadOnly",
	"schemaCancel",
	"schemaScan",
	"schemaReading",
	"schemaProgress",
	"schemaStop",
	"schemaGame",
	"schemaCurrent",
	"schemaCountAdded",
	"schemaCountRemoved",
	"schemaCountChanged",
	"schemaAllUsed",
	"schemaNewHelp",
	"schemaReport",
	"schemaSearch",
	"schemaSearchHelp",
	"schemaUse",
	"schemaSame",
	"schemaRefused",
	"schemaRefusedHelp",
	"schemaNotFound",
	"schemaNotFoundHelp",
	"schemaOtherFolder",
	"schemaLostRaw",
	"schemaSaved",
	"schemaFailed",
	"schemaErr_changed",
	"schemaErr_too_big",
	"schemaErr_unreadable",
	"schemaBusy",
	"schemaMoreValues",
	"schemaFewerValues",
	"schemaTypeChanged",
	"schemaNumberChanged",
	"schemaSep",
];

const CHANNELS = ["live", "ptu"];
const NAME = { live: "LIVE", ptu: "PTU" };
const POLL_MS = 300;
const fill = (text, vars) => text.replace(/\{([a-z]+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k])));

/** « PTU 5.0.203.55743 (build 13359551) » (or what is known). */
export function buildText(b, t) {
	return buildName(b?.channel, b);
}

/** Schema loaded at startup, in one line. */
export function usedText(s, t) {
	if (s.source === "override") return t("schemaOverride");
	if (s.source === "scanned" && s.active) return `${t("schemaScanned")} · ${buildText(s.active, t)}`;
	return `${t("schemaBuiltin")} · ${buildText(s.builtin, t)}`;
}

/** Local date, « 2026-12-08 » (the day of the test, in the GitHub report). */
const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Rows of the section: schema in use, scan date, built-in schema (also away from the PC, read-only). */
export function readOnlyRows(s, t, lang) {
	const rows = [[t("schemaUsed"), usedText(s, t)]];
	if (s.source === "scanned" && s.active) rows.push([t("schemaScannedAt"), new Date(s.active.scannedAt).toLocaleString(lang, { dateStyle: "short", timeStyle: "short" })]);
	if (s.source !== "builtin") rows.push([t("schemaBuiltinLabel"), buildText(s.builtin, t)]);
	return rows;
}

const megabytes = (bytes, t, lang) => `${Math.round(bytes / 1_048_576).toLocaleString(lang)} ${t("schemaMb")}`;
const day = (iso, lang) => new Date(iso).toLocaleDateString(lang, { day: "2-digit", month: "2-digit", year: "numeric" });

/** Line under a folder field: the exe found (size, date) or not. */
export function folderText(f, t, lang) {
	if (!f?.found) return { cls: "bad", text: t("schemaFolderMissing") };
	return { cls: "ok", text: fill(t("schemaFolderFound"), { size: megabytes(f.size ?? 0, t, lang), date: f.modified ? day(f.modified, lang) : "?" }) };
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
const link = (cls, text, href) => {
	const a = el("a", cls, text);
	a.href = href;
	a.target = "_blank";
	a.rel = "noopener";
	return a;
};
const kv = (pairs) => {
	const box = el("div", "schema-kv");
	for (const [k, v] of pairs) box.append(el("span", "", k), typeof v === "string" ? el("span", "", v) : v);
	return box;
};
const box = (cls, ...children) => {
	const b = el("div", `schema-box ${cls}`);
	b.append(...children);
	return b;
};

/**
 * @param {object} ctx
 * @param {(key: string) => string} ctx.t
 * @param {() => string} ctx.token app token
 * @param {() => string} ctx.lang page language (dates, sizes)
 * @param {() => string} ctx.appVersion app version (GitHub report)
 */
export function createSchemaScan(ctx) {
	const { t } = ctx;
	const section = document.getElementById("opt-schema");
	const openBtn = document.getElementById("schema-open");
	const info = document.getElementById("opt-schema-info");
	const dialog = document.getElementById("schema-scan");
	const options = document.getElementById("options");
	/** The progress redraws the window: it waits while the player selects text in it. */
	const guard = dialog ? createRedrawGuard(dialog) : null;
	let state = null;
	/** Away from the PC: the schema in use from `GET /api/v1/status`, no scan. */
	let readOnly = false;
	/** Window screen: pick → scan → result → saved. */
	let screen = "pick";
	let channel = "ptu";
	let notice = "";
	let badFolder = "";
	let poll;

	const api = (path, init = {}) =>
		fetch(path, { ...init, headers: { authorization: `Bearer ${ctx.token()}`, ...(init.body ? { "content-type": "application/json" } : {}) } });
	const post = (path, body) => api(path, { method: "POST", body: JSON.stringify(body ?? {}) });

	async function load() {
		try {
			const r = await api("/api/v1/schema");
			if (r.status !== 200) return false;
			state = await r.json();
			return true;
		} catch {
			return false;
		}
	}

	// ---------- Section in ⚙ Options ----------

	async function revert(to) {
		try {
			const r = await post("/api/v1/schema/revert", { to });
			if (r.status === 200) state = await r.json();
		} catch {
			/* app stopped */
		}
		renderSection();
	}

	function renderSection() {
		if (!section || !info || !state) return;
		const rows = readOnlyRows(state, t, ctx.lang());
		const warn = { fallback: "schemaNoticeFallback", older_than_app: "schemaNoticeOlder" }[state.notice];
		// Away from the PC: what is in use, read-only (scanning reads a file on the PC).
		if (readOnly) {
			info.replaceChildren(kv(rows), ...(warn ? [box("warn", t(warn))] : []), el("p", "pass-help", t("schemaPcOnly")));
			return;
		}
		if (state.pendingRestart) {
			const next = el("span");
			next.append(state.saved ? `${t("schemaScanned")} · ${buildText(state.saved, t)}` : `${t("schemaBuiltin")} · ${buildText(state.builtin, t)}`, " ", el("span", "schema-pending", t("schemaPending")));
			rows.push([t("schemaNextLabel"), next]);
		}
		const parts = [kv(rows)];
		if (warn) parts.push(box("warn", t(warn)));
		// « Scan the game… » (in the page: Options' « back » button needs it there), then the « back to » buttons.
		const acts = el("div", "schema-acts");
		if (openBtn) acts.append(openBtn);
		if (state.previous) {
			const prev = button("", t("schemaRevertPrevious"));
			prev.addEventListener("click", () => revert("previous"));
			acts.append(prev);
		}
		if (state.saved) {
			const builtin = button("", t("schemaRevertBuiltin"));
			builtin.addEventListener("click", () => revert("builtin"));
			acts.append(builtin);
		}
		parts.push(acts, el("p", "pass-help", t("schemaHelp")));
		info.replaceChildren(...parts);
		openBtn.textContent = t("schemaScanButton");
	}

	// ---------- « Scan the game » window ----------

	async function saveFolder(c, value) {
		badFolder = "";
		try {
			const r = await api("/api/v1/schema/folders", { method: "PUT", body: JSON.stringify({ [c]: value }) });
			if (r.status === 200) state.folders = await r.json();
			else badFolder = c;
		} catch {
			/* app stopped */
		}
		renderWin();
	}

	async function startScan() {
		notice = "";
		try {
			const r = await post("/api/v1/schema/scan", { channel });
			if (r.status === 202) {
				state.scan = await r.json();
				screen = "scan";
				follow();
			} else {
				const e = (await r.json().catch(() => ({}))).error;
				notice = e === "scan_busy" ? t("schemaBusy") : t("schemaFolderMissing");
			}
		} catch {
			/* app stopped */
		}
		renderWin();
	}

	/** Reads the scan state every 300 ms while it runs. */
	function follow() {
		clearTimeout(poll);
		poll = setTimeout(async () => {
			if (!dialog.open) return;
			try {
				const r = await api("/api/v1/schema/scan");
				if (r.status === 200) state.scan = await r.json();
			} catch {
				/* app stopped: try again */
			}
			if (state.scan.state === "running") follow();
			else screen = state.scan.state === "idle" ? "pick" : "result";
			if (!guard?.busy() || screen !== "scan") renderWin();
		}, POLL_MS);
	}

	async function stopScan() {
		await api("/api/v1/schema/scan", { method: "DELETE" }).catch(() => undefined);
	}

	async function apply() {
		try {
			const r = await post("/api/v1/schema/apply");
			if (r.status === 200) {
				state = await r.json();
				screen = "saved";
			} else notice = t("schemaFailed").replace("{reason}", "");
		} catch {
			/* app stopped */
		}
		renderWin();
		renderSection();
	}

	const exeName = () => `${NAME[channel]}\\Bin64\\StarCitizen.exe`;

	function pickScreen(body, foot) {
		body.append(el("p", "pass-help schema-first", t("schemaPick")));
		for (const c of CHANNELS) {
			const f = state.folders?.[c];
			const radio = el("label", "schema-radio");
			const input = el("input");
			input.type = "radio";
			input.name = "schema-channel";
			input.checked = channel === c;
			input.addEventListener("change", () => ((channel = c), renderWin()));
			radio.append(input, ` ${NAME[c]}`);
			const path = el("input", "schema-path");
			path.type = "text";
			path.value = f?.path ?? "";
			path.spellcheck = false;
			path.setAttribute("aria-label", `${t("schemaGame")} ${NAME[c]}`);
			path.addEventListener("change", () => saveFolder(c, path.value));
			const line = badFolder === c ? { cls: "bad", text: t("schemaFolderBad") } : folderText(f, t, ctx.lang());
			body.append(radio, path, el("p", `pass-help schema-line ${line.cls}`, line.text));
		}
		body.append(el("p", "pass-help", t("schemaReadOnly")));
		const cancel = el("button", "", t("schemaCancel"));
		cancel.type = "submit";
		const go = button("acc-primary", t("schemaScan"));
		go.disabled = !state.folders?.[channel]?.found;
		go.addEventListener("click", startScan);
		foot.append(cancel, go);
	}

	function scanScreen(body, foot) {
		const s = state.scan;
		body.append(el("p", "", fill(t("schemaReading"), { file: exeName() })));
		const bar = el("div", "schema-progress");
		const fillBar = el("b");
		fillBar.style.width = s.total ? `${Math.min(100, Math.round(((s.read ?? 0) / s.total) * 100))}%` : "0%";
		bar.append(fillBar);
		body.append(bar);
		if (s.total) body.append(el("p", "pass-help", fill(t("schemaProgress"), { read: megabytes(s.read ?? 0, t, ctx.lang()), total: megabytes(s.total, t, ctx.lang()) })));
		const stop = button("", t("schemaStop"));
		stop.addEventListener("click", stopScan);
		foot.append(stop);
	}

	function reportRow(body, r) {
		const data = { channel: NAME[channel], build: r.build, builtin: state.builtin, appVersion: ctx.appVersion(), date: today(), diff: r.diff, refused: r.kind === "refused" };
		const row = el("div", "schema-acts");
		row.append(link("schema-link", t("schemaReport"), issueUrl(data)), link("schema-link", t("schemaSearch"), searchUrl(r.build.changelist)));
		body.append(row, el("p", "pass-help", t("schemaSearchHelp")));
	}

	function counts(d) {
		const row = el("div", "schema-summary");
		if (d.added.length) row.append(el("span", "add", fill(t("schemaCountAdded"), { n: d.added.length })));
		if (d.removed.length) row.append(el("span", "del", fill(t("schemaCountRemoved"), { n: d.removed.length })));
		if (d.changed.length) row.append(el("span", "chg", fill(t("schemaCountChanged"), { n: d.changed.length })));
		return row;
	}

	function diffBox(d) {
		const list = el("div", "schema-diff");
		for (const l of diffLines(d, t)) list.append(l.group ? el("div", "h", l.group) : el("div", l.cls, l.text));
		return list;
	}

	function closeButton(primary) {
		const close = el("button", primary ? "acc-primary" : "", t("close"));
		close.type = "submit";
		return close;
	}

	function resultScreen(body, foot) {
		const s = state.scan;
		const r = s.result;
		if (s.state === "failed" || !r) {
			body.append(box("bad", fill(t("schemaFailed"), { reason: t(`schemaErr_${s.error}`) ?? s.error ?? "" })));
			const other = button("acc-primary", t("schemaOtherFolder"));
			other.addEventListener("click", () => ((screen = "pick"), renderWin()));
			foot.append(closeButton(false), other);
			return;
		}
		if (r.build) body.append(kv([[t("schemaGame"), buildName(NAME[channel], r.build)], [t("schemaCurrent"), usedText(state, t)]]));
		if (r.kind === "notfound") {
			body.append(box("warn", fill(t("schemaNotFound"), { file: exeName() })), el("p", "pass-help", t("schemaNotFoundHelp")));
			const other = button("acc-primary", t("schemaOtherFolder"));
			other.addEventListener("click", () => ((screen = "pick"), renderWin()));
			foot.append(closeButton(false), other);
			return;
		}
		if (r.kind === "same") {
			body.append(box("ok", t("schemaSame")));
			foot.append(closeButton(true));
			return;
		}
		const d = r.diff;
		body.append(counts(d));
		if (r.kind === "refused") {
			const b = box("bad", t("schemaRefused"));
			for (const p of d.brokenUsed) b.append(el("br"), el("code", "", p));
			body.append(b, el("p", "pass-help", t("schemaRefusedHelp")));
			reportRow(body, r);
			foot.append(closeButton(true));
			return;
		}
		body.append(diffBox(d));
		if (d.lostRaw.length) body.append(box("warn", fill(t("schemaLostRaw"), { n: d.lostRaw.length, paths: d.lostRaw.join(", ") })));
		body.append(box("ok", t("schemaAllUsed")), el("p", "pass-help", t("schemaNewHelp")));
		reportRow(body, r);
		const cancel = el("button", "", t("schemaCancel"));
		cancel.type = "submit";
		const use = button("acc-primary", t("schemaUse"));
		use.addEventListener("click", apply);
		foot.append(cancel, use);
	}

	function renderWin() {
		if (!dialog?.open || !state) return;
		const wrap = el("div", "schema-dlg");
		wrap.append(el("h2", "", t("schemaTitle")));
		const body = el("div", "schema-body");
		const foot = el("form", "lan-foot");
		foot.method = "dialog";
		if (screen === "pick") pickScreen(body, foot);
		else if (screen === "scan") scanScreen(body, foot);
		else if (screen === "result") resultScreen(body, foot);
		else {
			body.append(box("ok", t("schemaSaved")));
			foot.append(closeButton(true));
		}
		if (notice) body.append(el("p", "lan-notice", notice));
		wrap.append(body, foot);
		const scroll = dialog.scrollTop;
		dialog.replaceChildren(wrap);
		dialog.scrollTop = scroll;
	}

	async function open() {
		notice = "";
		badFolder = "";
		dialog.showModal();
		if (!state) dialog.replaceChildren(el("p", "acc-muted", t("accessLoading")));
		if (!(await load())) return;
		channel = state.scan.state === "running" ? channel : state.defaultChannel;
		screen = state.scan.state === "running" ? "scan" : "pick";
		renderWin();
		if (screen === "scan") follow();
	}
	openBtn?.addEventListener("click", open);
	dialog?.addEventListener("close", () => {
		clearTimeout(poll);
		load().then(renderSection);
	});
	// The section is read again each time ⚙ Options opens (a restart or another window may have changed it).
	if (options) new MutationObserver(() => options.open && load().then(renderSection)).observe(options, { attributes: true, attributeFilter: ["open"] });

	return {
		/** Full section on the PC; read-only elsewhere (schema in use from the status). Call again after a token change. */
		async check() {
			readOnly = false;
			let ok = await load();
			if (!ok) {
				try {
					const r = await api("/api/v1/status");
					const s = r.ok ? (await r.json()).schemaInUse : undefined;
					if (s) ((state = s), (readOnly = ok = true));
				} catch {
					/* app stopped */
				}
			}
			if (section) section.hidden = !ok;
			if (ok) renderSection();
		},
		applyTexts() {
			const h = document.getElementById("opt-h-schema");
			if (h) h.textContent = t("optSchema");
			dialog?.setAttribute("aria-label", t("schemaTitle"));
			renderSection();
			renderWin();
		},
	};
}
