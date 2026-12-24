// SPDX-License-Identifier: MPL-2.0
// Fenêtre « Accès externes » : jetons nommés pour les autres logiciels (VoiceAttack, overlay, bot…), chacun avec
// un niveau (Lecture, Pilotage, Pilotage complet) et l'option réseau local. Sur le PC seulement (l'API répond
// 403 ailleurs). Un jeton n'est montré qu'une fois, juste après sa création.

import { attentionOf, groupCalls } from "./log-groups.js";
import { createRedrawGuard } from "./redraw-guard.js";
import { bodyFor, callChoices, callsToSend, capRights, groupsFor, labelKey, presetRights, renderCallGroup, renderRights } from "./rights-ui.js";

export { isAlert } from "./log-groups.js";

/** Rafraîchissement de la liste et des journaux pendant que la fenêtre est ouverte. */
const POLL_MS = 2000;
/** Indicateur de la barre du haut, fenêtre fermée. */
const POLL_BAR_MS = 5000;
/** Dernier appel vu dans le journal de chaque jeton (sur cet appareil) : les erreurs plus récentes sont signalées. */
const SEEN_KEY = "sctd-access-seen";

function readSeen() {
	try {
		const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}");
		return v && typeof v === "object" && !Array.isArray(v) ? v : {};
	} catch {
		return {};
	}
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

/**
 * @param {object} ctx
 * @param {(key: string) => string} ctx.t
 * @param {() => string} ctx.token jeton de l'appli
 * @param {() => string} ctx.lang langue de la page (dates)
 */
export function createAccess(ctx) {
	const { t } = ctx;
	const openBtn = document.getElementById("access-open");
	const pill = document.getElementById("access-pill");
	const dialog = document.getElementById("access");
	/** Timer redraws wait while the player selects text in the window (to copy a log line…). */
	const guard = createRedrawGuard(dialog);
	/** Something changed while the redraw had to wait: drawn at the next poll. */
	let stale = false;
	/** @type {{id: string, name: string, level: string, lan: boolean, last4: string, created: string}[] | null} */
	let tokens = null;
	/** @type {Record<string, {entries: {at: string, method: string, path: string, status: number, sensitive?: true}[], refused: number, lastUsed: string | null}>} */
	let logs = {};
	/** Formulaire ouvert : `null`, `"new"` ou l'id du jeton modifié. */
	let form = null;
	/** Formulaire : nom, droits cochés (un niveau ou personnalisés), réseau local. */
	let draft = { name: "", rights: {}, lan: false, calls: [] };
	/** Installed plugins (for « Query plugins »); empty when the list cannot be read. */
	let plugins = [];
	/** Catégories d'actions du jeu lancé (sinon les 11 connues) et groupes dépliés de l'écran des droits. */
	let categories = [];
	let openGroups = {};
	// Avec les catégories enregistrées sur le jeton (`saved`) : une catégorie retirée du jeu garde sa case.
	const groups = (saved = draft.rights) => groupsFor(categories, saved);
	const keys = (saved = draft.rights) => groups(saved).flatMap((g) => g.keys);
	/** Jeton tout juste créé ou renouvelé : `{name, secret, renewed?}`, montré une seule fois. */
	let created = null;
	let openLog = null;
	/** @type {Record<string, string>} */
	const seen = readSeen();
	/** Jeton dont on choisit la durée du stop, sinon `null`. */
	let stopping = null;
	let notice = "";
	let busy = false;
	let timer;
	let barTimer;
	// « ← » while a token is being edited or created, or its log is open, goes back to the token list, not to Options.
	const inSub = () => form !== null || openLog !== null;
	dialog.backLabel = () => (inSub() ? t("backToAccess") : undefined);
	dialog.backTitle = () => (inSub() ? t("backToListTitle") : "");
	dialog.goBack = () => {
		if (!inSub()) return false;
		form = null;
		openLog = null;
		notice = "";
		render();
		dialog.scrollTop = 0;
		return true;
	};

	/** Message d'erreur : en rouge, bien visible (un message simple reste discret). */
	const bad = (text) => ({ bad: true, text });
	const fmt = (key, ...args) => args.reduce((s, a, i) => s.replace(`{${i}}`, () => a), t(key));
	const api = (path, init = {}) =>
		fetch(path, { ...init, headers: { authorization: `Bearer ${ctx.token()}`, ...(init.body ? { "content-type": "application/json" } : {}) } });
	const when = (iso, timeStyle = "short") => {
		const d = new Date(iso);
		return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(ctx.lang(), { dateStyle: "short", timeStyle });
	};

	async function load() {
		try {
			const r = await api("/api/v1/access/tokens");
			if (r.status !== 200) return false;
			const list = (await r.json()).tokens;
			const next = {};
			await Promise.all([...list.map((tok) => loadLog(tok.id, next)), loadPlugins()]);
			tokens = list;
			logs = next;
			return true;
		} catch {
			return false;
		}
	}

	async function loadPlugins() {
		try {
			const r = await api("/api/v1/plugins");
			if (r.ok) plugins = (await r.json()).plugins ?? [];
		} catch {
			/* list unavailable: no « Query plugins » group */
		}
	}

	async function loadLog(id, into = logs) {
		try {
			const r = await api(`/api/v1/access/tokens/${encodeURIComponent(id)}/log`);
			if (r.ok) into[id] = await r.json();
			else if (logs[id]) into[id] = logs[id];
		} catch {
			if (logs[id]) into[id] = logs[id]; // appli arrêtée : on garde l'ancien journal
		}
	}

	/** Journal en direct : redessiné seulement si quelque chose a changé, jamais pendant une saisie. */
	async function poll() {
		clearTimeout(timer);
		if (!dialog.open) return;
		// Le temps restant d'un stop compte aussi : la pastille se met à jour chaque minute.
		const snapshot = () => JSON.stringify([tokens, logs, (tokens ?? []).map(stopText)]);
		const before = snapshot();
		if (!busy && form === null && (await load()) && dialog.open && form === null && snapshot() !== before) stale = true;
		if (stale && dialog.open && form === null && !guard.busy()) render();
		timer = setTimeout(poll, POLL_MS);
	}

	async function send(path, method, body) {
		busy = true;
		notice = "";
		render();
		let r = null;
		try {
			r = await api(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
		} catch {
			/* appli arrêtée */
		}
		busy = false;
		return r;
	}

	async function save() {
		const name = draft.name.trim();
		if (!name) {
			notice = bad(t("accessNameMissing"));
			return render();
		}
		// Même nom qu'un autre jeton (majuscules ignorées) : refusé tout de suite, l'appli le refuserait aussi.
		if ((tokens ?? []).some((x) => x.id !== form && x.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
			notice = bad(fmt("accessNameTaken", name));
			return render();
		}
		const level = bodyFor(draft.rights, keys());
		const body = { name, lan: draft.lan, ...level, calls: callsToSend(callChoices(plugins, draft.calls), draft.calls) };
		if (body.level === "pilot_full" && !confirm(draft.lan ? t("accessFullLanConfirm") : t("accessFullConfirm"))) return;
		const isNew = form === "new";
		const r = await send(isNew ? "/api/v1/access/tokens" : `/api/v1/access/tokens/${encodeURIComponent(form)}`, isNew ? "POST" : "PUT", body);
		if (r && (r.status === 201 || r.status === 200)) {
			if (isNew) created = { name, secret: (await r.json()).secret };
			else notice = fmt("accessSaved", name);
			form = null;
		} else if (r?.status === 409) notice = (await r.json().catch(() => ({}))).error === "name_taken" ? bad(fmt("accessNameTaken", name)) : bad(t("accessTooMany"));
		else notice = r?.status === 400 ? bad(t("accessInvalid")) : bad(t("accessFailed"));
		await load();
		render();
	}

	async function revoke(tok) {
		if (!confirm(fmt("accessRevokeConfirm", tok.name))) return;
		const r = await send(`/api/v1/access/tokens/${encodeURIComponent(tok.id)}`, "DELETE");
		notice = r && (r.status === 204 || r.status === 404) ? fmt("accessRevoked", tok.name) : bad(t("accessFailed"));
		if (form === tok.id) form = null;
		await load();
		render();
	}

	async function renew(tok) {
		if (!confirm(fmt("accessRenewConfirm", tok.name))) return;
		const r = await send(`/api/v1/access/tokens/${encodeURIComponent(tok.id)}/renew`, "POST");
		if (r?.status === 200) {
			created = { name: tok.name, secret: (await r.json()).secret, renewed: true };
			form = null;
		} else notice = bad(t("accessFailed"));
		await load();
		render();
	}

	async function copy(text) {
		try {
			await navigator.clipboard.writeText(text);
			notice = t("lanCopied");
		} catch {
			const area = el("textarea");
			area.value = text;
			area.style.position = "fixed";
			area.style.opacity = "0";
			document.body.append(area);
			area.select();
			const ok = document.execCommand("copy");
			area.remove();
			notice = ok ? t("lanCopied") : bad(t("lanCopyFailed"));
		}
		render();
	}

	/** Pastille de niveau (rouge pour Pilotage complet). */
	/** Minutes restantes d'un stop temporaire ; `null` = sans limite ; 0 = en marche. */
	const stopLeft = (tok) => {
		if (!tok.stopped) return 0;
		if (tok.stopped.until === null) return null;
		return Math.max(0, Math.ceil((Date.parse(tok.stopped.until) - Date.now()) / 60_000));
	};
	/** Paused by the app itself, after too many refused calls. */
	const paused = (tok) => tok.stopped?.reason === "refused";
	const stopText = (tok) => {
		const left = stopLeft(tok);
		if (paused(tok)) return `⏸ ${t("accessPaused")}`;
		return left === 0 ? t("accessRunning") : left === null ? `⏹ ${t("accessStopped")}` : `⏹ ${fmt("accessStoppedFor", left < 60 ? `${left} min` : `${Math.floor(left / 60)} h ${String(left % 60).padStart(2, "0")}`)}`;
	};

	async function stop(tok, minutes) {
		const r = await send(`/api/v1/access/tokens/${encodeURIComponent(tok.id)}/stop`, "POST", minutes ? { minutes } : {});
		notice = r?.status === 200 ? fmt("accessStopDone", tok.name) : bad(t("accessFailed"));
		stopping = null;
		await load();
		render();
	}

	async function start(tok) {
		const r = await send(`/api/v1/access/tokens/${encodeURIComponent(tok.id)}/start`, "POST");
		notice = r?.status === 200 ? fmt("accessStartDone", tok.name) : bad(t("accessFailed"));
		await load();
		render();
	}

	const levelBadge = (level) => el("span", `acc-badge acc-${level}`, t(`accessLevel_${level}`));
	/** Badge d'un jeton : son niveau, ou « Personnalisé · n/total » avec la liste des droits au survol. */
	function tokenBadge(tok) {
		if (!tok.rights) return levelBadge(tok.level);
		const r = rightsOf(tok);
		const all = keys(tok.rights);
		const on = all.filter((k) => r[k]);
		const b = el("span", "acc-badge acc-custom", `${t("rightsCustom")} · ${on.length}/${all.length}`);
		b.title = on.map((k) => t(labelKey(k)) ?? k).join("\n");
		return b;
	}
	/** Droits d'un jeton sur les cases de l'écran : une catégorie absente suit « actions.unknown », comme sur l'appli. */
	function rightsOf(tok) {
		if (!tok.rights) return presetRights(tok.level, keys({}));
		const r = { ...tok.rights };
		const special = ["actions.unknown", "actions.dangerous", "actions.protected"];
		for (const k of keys(tok.rights)) if (!(k in r)) r[k] = k.startsWith("actions.") && !special.includes(k) ? tok.rights["actions.unknown"] === true : false;
		// Vus à travers le niveau, comme l'appli les applique : un niveau baissé par l'API ne remonte pas à l'enregistrement.
		return capRights(r, tok.level);
	}

	function renderForm() {
		const box = el("div", "acc-form");
		box.append(el("h3", "", form === "new" ? t("accessNew") : t("accessEdit")));
		const nameLabel = el("label", "acc-name", `${t("accessName")} `);
		const name = el("input");
		name.maxLength = 32;
		name.value = draft.name;
		name.placeholder = "VoiceAttack";
		name.addEventListener("input", () => (draft.name = name.value));
		nameLabel.append(name);
		box.append(nameLabel);

		box.append(
			renderRights({
				t,
				groups: groups(),
				rights: draft.rights,
				open: openGroups,
				onChange: (r) => {
					draft.rights = r;
					render();
				},
				lan: {
					value: draft.lan,
					onChange: (v) => {
						draft.lan = v;
						render();
					},
				},
			}),
		);
		// Plugins this token may query (never ticked by a level).
		const calls = renderCallGroup({
			t,
			choices: callChoices(plugins, draft.calls),
			onChange: (id, on) => {
				draft.calls = on ? [...draft.calls.filter((x) => x !== id), id] : draft.calls.filter((x) => x !== id);
				render();
			},
		});
		if (calls) box.append(calls);

		const row = el("div", "lan-row");
		const ok = button("acc-primary", form === "new" ? t("accessCreate") : t("accessSave"));
		ok.disabled = busy;
		ok.addEventListener("click", save);
		const cancel = button("", t("accessCancel"));
		cancel.addEventListener("click", () => {
			form = null;
			notice = "";
			render();
		});
		row.append(ok, cancel);
		box.append(row);
		queueMicrotask(() => {
			if (document.activeElement === document.body || !box.contains(document.activeElement)) name.focus();
		});
		return box;
	}

	/** Journal ouvert : tout ce qu'il montre est vu. */
	function markSeen(id) {
		const last = logs[id]?.entries.at(-1)?.at;
		if (!last || seen[id] === last) return;
		seen[id] = last;
		try {
			localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
		} catch {
			/* stockage indisponible : signalé de nouveau au prochain chargement */
		}
	}
	/** Appels arrivés depuis la dernière ouverture du journal de ce jeton. */
	const unseenCalls = (id) => (logs[id]?.entries ?? []).filter((e) => !seen[id] || e.at > seen[id]);

	/** Indicateur « 🔑 N appels » de la barre du haut : du nouveau dans les journaux ; orange s'il y a des erreurs. */
	function renderPill() {
		const fresh = (tokens ?? []).map((tok) => ({ tok, calls: unseenCalls(tok.id) })).filter((x) => x.calls.length);
		const calls = fresh.reduce((n, x) => n + x.calls.length, 0);
		const halted = (tokens ?? []).filter(paused);
		pill.hidden = !calls && !halted.length;
		if (pill.hidden) return;
		// A paused access needs the player: shown until it is resumed, before the count of new calls.
		if (halted.length) {
			pill.className = "plg-pill warn";
			pill.textContent = `🔑 ⏸ ${fmt("accessPillPaused", halted.length === 1 ? halted[0].name : String(halted.length))}`;
			pill.title = halted.map((tok) => `${tok.name} : ${t("accessPausedWhy")}`).join("\n");
			return;
		}
		const errors = fresh.reduce((n, x) => n + x.calls.filter(attentionOf).length, 0);
		pill.className = `plg-pill ${errors ? "warn" : "ok"}`;
		pill.textContent = `🔑 ${fmt(calls === 1 ? "accessPillOne" : "accessPillMany", calls)}${errors ? ` · ⚠ ${errors}` : ""}`;
		pill.dataset.short = `🔑 ${calls}`;
		pill.title = fresh
			.map(({ tok, calls: c }) => {
				const bad = c.filter(attentionOf).length;
				return fmt(bad ? "accessPillTokenErr" : "accessPillToken", tok.name, c.length, bad);
			})
			.join(" · ");
	}

	/** Fenêtre fermée : l'indicateur suit les journaux. */
	async function pollBar() {
		clearTimeout(barTimer);
		if (!dialog.open && (await load())) renderPill();
		barTimer = setTimeout(pollBar, POLL_BAR_MS);
	}

	/** Appels à signaler arrivés depuis la dernière ouverture du journal. */
	const unseenErrors = (id) => (logs[id]?.entries ?? []).filter((e) => attentionOf(e) && (!seen[id] || e.at > seen[id])).length;

	/** How a call from another machine came: 🔒 HTTPS (green) or 🔓 HTTP (red). */
	function viaBadge(via, cls) {
		const plain = via === "http";
		const b = el("span", `${cls} lan-via${plain ? " plain" : ""}`.trim(), plain ? "🔓 HTTP" : "🔒 HTTPS");
		b.title = t(plain ? "accessViaHttp" : "accessViaHttps");
		return b;
	}

	function renderLog(tok) {
		const log = logs[tok.id];
		const box = el("div", "acc-log");
		if (!log || !log.entries.length) {
			box.append(el("p", "acc-livebadge", `● ${t("accessLive")}`), el("p", "acc-muted", t("accessLogEmpty")));
			return box;
		}
		box.append(el("p", "acc-livebadge", `● ${t("accessLive")}`));
		if (log.refused) box.append(el("p", "acc-refused", fmt("accessRefused", log.refused)));
		const list = el("ol", "acc-entries");
		for (const { last: e, first, count } of groupCalls(log.entries)) {
			const why = attentionOf(e);
			const li = el("li", why?.level ?? "");
			li.append(el("span", "acc-at", when(e.at, "medium")), el("code", "", `${e.method} ${e.path}`));
			if (count > 1) {
				const n = el("span", "acc-count", `× ${count}`);
				n.title = fmt("accessLogSame", count, when(first, "medium"), when(e.at, "medium"));
				li.append(n);
			}
			li.append(el("span", "acc-status", String(e.status)));
			if (e.via) li.append(viaBadge(e.via, ""));
			if (e.sensitive) li.append(el("span", "acc-sensitive", `⚠ ${t("accessSensitive")}`));
			if (why) li.append(el("span", "acc-why", `⚠ ${t(why.key)}`));
			list.append(li);
		}
		box.append(list, el("p", "acc-muted acc-live", t("accessLogNote")));
		return box;
	}

	function renderToken(tok) {
		const item = el("li", "acc-item");
		const head = el("div", "acc-head");
		const id = el("div", "acc-id");
		id.append(el("b", "", tok.name), el("span", "acc-last4", `…${tok.last4}`));
		const tags = el("div", "acc-tags");
		const left = stopLeft(tok);
		tags.append(el("span", `acc-badge acc-run${left === 0 ? " on" : left === null ? " off" : " tmp"}`, stopText(tok)), tokenBadge(tok));
		if (openLog === tok.id) markSeen(tok.id);
		const errors = unseenErrors(tok.id);
		if (errors) {
			const warn = button("acc-badge acc-errors", `⚠ ${errors}`);
			warn.title = fmt("accessErrors", errors);
			warn.setAttribute("aria-label", fmt("accessErrors", errors));
			warn.addEventListener("click", () => {
				openLog = tok.id;
				render();
			});
			tags.prepend(warn);
		}
		if (tok.lan) tags.append(el("span", `acc-badge acc-lanb${tok.level === "pilot_full" ? " danger" : ""}`, `📶 ${t("accessLanShort")}`));
		// Last call from another machine: over HTTPS (green) or plain HTTP (red).
		const via = [...(logs[tok.id]?.entries ?? [])].reverse().find((e) => e.via)?.via;
		if (via) tags.append(viaBadge(via, "acc-badge"));
		head.append(id, tags);
		const used = logs[tok.id]?.lastUsed;
		const meta = el("div", "acc-muted", `${fmt("accessCreated", when(tok.created))} · ${used ? fmt("accessUsed", when(used)) : t("accessNeverUsed")}`);
		const row = el("div", "lan-row acc-actions");
		const logBtn = button(errors ? "acc-log-warn" : "", openLog === tok.id ? t("accessLogHide") : errors ? `${t("accessLog")} ⚠` : t("accessLog"));
		logBtn.addEventListener("click", async () => {
			openLog = openLog === tok.id ? null : tok.id;
			if (openLog) await loadLog(tok.id);
			render();
		});
		const edit = button("", t("accessEditBtn"));
		edit.disabled = busy;
		edit.addEventListener("click", () => {
			form = tok.id;
			draft = { name: tok.name, rights: rightsOf(tok), lan: tok.lan, calls: [...(tok.calls ?? [])] };
			openGroups = freshOpen();
			notice = "";
			render();
		});
		const again = button("", t("accessRenew"));
		again.disabled = busy;
		again.addEventListener("click", () => renew(tok));
		const del = button("acc-revoke", t("accessRevoke"));
		del.disabled = busy;
		del.addEventListener("click", () => revoke(tok));
		const power = button(left === 0 ? "" : "acc-primary", left === 0 ? `⏹ ${t("accessStop")}` : `▶ ${t("accessStart")}`);
		power.disabled = busy;
		power.addEventListener("click", () => {
			if (left !== 0) return start(tok);
			stopping = stopping === tok.id ? null : tok.id;
			render();
		});
		row.append(power, logBtn, edit, again, del);
		item.append(head, meta);
		if (paused(tok)) item.append(el("p", "acc-paused", `⏸ ${t("accessPausedWhy")}`));
		item.append(row);
		if (stopping === tok.id && left === 0) {
			const choice = el("div", "lan-row acc-stop");
			choice.append(el("span", "acc-muted", t("accessStopFor")));
			for (const [label, minutes] of [["15 min", 15], ["1 h", 60], [t("accessStopNoLimit"), undefined]]) {
				const b = button(minutes ? "" : "acc-revoke", label);
				b.disabled = busy;
				b.addEventListener("click", () => stop(tok, minutes));
				choice.append(b);
			}
			const cancel = button("", t("accessCancel"));
			cancel.addEventListener("click", () => ((stopping = null), render()));
			choice.append(cancel);
			item.append(choice);
		}
		if (form === tok.id) item.append(renderForm());
		if (openLog === tok.id) item.append(renderLog(tok));
		return item;
	}

	function render() {
		renderPill();
		if (!dialog.open) return;
		stale = false;
		const box = el("div", "acc-dlg");
		box.append(el("h2", "", t("accessTitle")), el("p", "lan-sub", t("accessSub")));

		if (created) {
			const once = el("div", "acc-once");
			once.append(el("b", "", fmt(created.renewed ? "accessRenewedTitle" : "accessOnceTitle", created.name)), el("p", "", t(created.renewed ? "accessRenewedOnce" : "accessOnce")));
			const code = el("code", "acc-secret", created.secret);
			const copyBtn = button("acc-primary", t("accessCopy"));
			const secret = created.secret;
			copyBtn.addEventListener("click", () => copy(secret));
			const done = button("", t("accessOnceDone"));
			done.addEventListener("click", () => {
				created = null;
				notice = "";
				render();
			});
			const row = el("div", "lan-row");
			row.append(copyBtn, done);
			once.append(code, row);
			box.append(once);
		}

		if (tokens === null) box.append(el("p", "acc-muted", t("accessLoading")));
		else if (!tokens.length && form !== "new") box.append(el("p", "acc-muted", t("accessNone")));
		else if (tokens.length) {
			const list = el("ul", "acc-list");
			list.append(...tokens.map(renderToken));
			box.append(list);
		}

		if (form === "new") box.append(renderForm());
		else if (tokens && !created) {
			const add = button("acc-primary acc-add", `＋ ${t("accessNew")}`);
			add.disabled = busy || tokens.length >= 20;
			add.addEventListener("click", () => {
				form = "new";
				draft = { name: "", rights: presetRights("read", keys({})), lan: false, calls: [] };
				openGroups = freshOpen();
				notice = "";
				render();
			});
			box.append(add);
		}
		if (notice) box.append(el("p", notice.bad ? "lan-notice acc-notice-bad" : "lan-notice", notice.bad ? `⚠ ${notice.text}` : notice));

		const notes = el("div", "lan-note");
		for (const key of ["accessNoteHeader", "accessNoteApp", "accessNoteLan"]) notes.append(el("div", "", t(key)));
		box.append(notes);

		const foot = el("form", "lan-foot");
		foot.method = "dialog";
		const close = el("button", "", t("close"));
		close.type = "submit";
		foot.append(close);
		box.append(foot);
		const scroll = dialog.scrollTop;
		const logScroll = dialog.querySelector(".acc-entries")?.scrollTop ?? 0;
		dialog.replaceChildren(box);
		dialog.scrollTop = scroll;
		const entries = dialog.querySelector(".acc-entries");
		if (entries) entries.scrollTop = logScroll;
	}

	const freshOpen = () => Object.fromEntries(groups().map((g) => [g.id, g.open]));

	/** Catégories du jeu lancé, pour l'écran des droits ; jeu fermé : les 11 connues suffisent. */
	async function loadCategories() {
		try {
			const r = await api(`/api/v1/actions?lang=${ctx.lang()}`);
			if (!r.ok) return;
			categories = ((await r.json()).groups ?? []).map((g) => g.category);
			// Formulaire déjà ouvert : une catégorie qui arrive suit « actions.unknown », comme sur l'appli.
			for (const k of keys()) if (!(k in draft.rights)) draft.rights = { ...draft.rights, [k]: draft.rights["actions.unknown"] === true };
			render();
		} catch {
			/* appli arrêtée */
		}
	}

	async function open() {
		void loadCategories();
		form = null;
		created = null;
		openLog = null;
		stopping = null;
		notice = "";
		dialog.showModal();
		render();
		if (!(await load())) notice = bad(t("accessFailed"));
		render();
		timer = setTimeout(poll, POLL_MS);
	}
	openBtn.addEventListener("click", open);
	pill.addEventListener("click", open);
	dialog.addEventListener("close", () => {
		clearTimeout(timer);
		renderPill();
		// Le jeton créé n'est plus jamais affiché une fois la fenêtre fermée.
		created = null;
		form = null;
	});

	return {
		/** Bouton visible seulement sur le PC avec le jeton de l'appli ; à rappeler après un changement de jeton. */
		async check() {
			let ok = false;
			try {
				ok = (await api("/api/v1/access/tokens")).status === 200;
			} catch {
				/* appli arrêtée */
			}
			openBtn.hidden = !ok;
			document.getElementById("opt-access").hidden = !ok;
			clearTimeout(barTimer);
			if (ok) pollBar();
			else pill.hidden = true;
		},
		applyTexts() {
			openBtn.textContent = t("accessButton");
			document.getElementById("opt-h-access").textContent = t("accessTitle");
			dialog.setAttribute("aria-label", t("accessTitle"));
			render();
		},
	};
}
