// SPDX-License-Identifier: MPL-2.0
// Fenêtre « Plugins » et indicateur de la barre du haut. Les plugins sont des programmes séparés que l'appli lance
// (dossier `plugins` à côté de l'appli). Sur le PC seulement (l'API répond 403 ailleurs). Un plugin nouveau ou modifié
// ne se lance qu'après la fenêtre de consentement, qui montre la commande exacte, les fichiers et ce qu'il demande.

import { isAlert } from "./access.js";
import { canTick, capRights, ceilingOf, detectLevel, groupsFor, labelKey, presetRights, renderRights } from "./rights-ui.js";

const LEVELS = ["read", "pilot", "pilot_full"];
/** Liste et journaux pendant que la fenêtre est ouverte ; indicateur de la barre du haut sinon. */
const POLL_OPEN_MS = 2000;
const POLL_BAR_MS = 5000;
/** Dernière ligne vue dans le journal de chaque plugin (sur cet appareil) : les erreurs plus récentes sont signalées. */
const SEEN_KEY = "sctd-plugins-seen";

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
 * Accord envoyé pour un plugin. Sans `rights` dans son manifeste : le niveau seul (le serveur refuserait tout droit).
 * Sinon la carte des droits demandés, avec pour niveau le plafond de ce qui est coché, jamais au-dessus du manifeste ;
 * un droit au-dessus de ce niveau part décoché.
 */
export function grantBody(manifest, rights, level) {
	if (!manifest.rights) return { level };
	const asked = Object.fromEntries(manifest.rights.map((k) => [k, rights[k] === true]));
	const lv = LEVELS[Math.min(LEVELS.indexOf(ceilingOf(asked)), LEVELS.indexOf(manifest.access))];
	const allowed = (k) => k.startsWith("read.") || (k === "actions.protected" ? lv === "pilot_full" : lv !== "read");
	return { level: lv, rights: Object.fromEntries(manifest.rights.map((k) => [k, asked[k] && allowed(k)])) };
}

/** Badge d'un plugin accordé : le niveau dont ses droits sont le préréglage, sinon « custom ». */
export function grantBadge(manifest, grant) {
	if (!grant.rights || !manifest.rights) return grant.level;
	const keys = pluginGroups(manifest).flatMap((g) => g.keys);
	return detectLevel(capRights(grant.rights, grant.level), keys, tickable(manifest));
}

/** Cases cochables pour ce plugin : demandées, sous son niveau, et le morse seulement avec les phares. */
const tickable = (manifest) => (k) => canTick(k, manifest.access, (x) => manifest.rights.includes(x));

/** Droits cochés à l'ouverture de l'accord : ceux enregistrés vus à travers leur niveau, sinon le préréglage proposé. */
export function startRights(manifest, grant, level) {
	const keys = pluginGroups(manifest).flatMap((g) => g.keys);
	const ok = tickable(manifest);
	if (!grant?.rights) return presetRights(level, keys, ok);
	const seen = capRights(grant.rights, grant.level);
	return Object.fromEntries(keys.map((k) => [k, seen[k] === true && ok(k)]));
}

/** Groupes de l'écran des droits d'un plugin : les catégories qu'il demande y ont leur case, même inconnues. */
export const pluginGroups = (manifest) => groupsFor((manifest.rights ?? []).filter((k) => k.startsWith("actions.")).map((k) => k.slice(8)));

/**
 * Ce que propose la fenêtre d'accord : activer (nouveau, désactivé), revoir (fichiers changés), modifier les droits
 * (déjà activé, mêmes fichiers), ou rien (manifeste invalide).
 */
export function consentMode(p) {
	if (p.state === "new" || p.state === "disabled") return "enable";
	if (p.state === "changed") return "review";
	if (p.grant && (p.state === "running" || p.state === "stopped" || p.state === "failed")) return "edit";
	return null;
}

/**
 * "Show its page in the app" at the opening of the consent window: ticked when the plugin has a page (that is what
 * it is for), except when editing the rights of an enabled plugin, where the player's current choice is kept.
 * The relay to tablets and phones is never ticked by default.
 */
export function startPage(p) {
	if (!p.manifest?.page) return false;
	return consentMode(p) === "edit" ? p.pageShown === true : true;
}

/**
 * Niveau coché à l'ouverture de la fenêtre d'accord : un accord existant au plus égal au niveau demandé est gardé ;
 * sinon le niveau demandé, sauf Pilotage complet → Pilotage (le joueur choisit lui-même Pilotage complet ⚠).
 */
export function defaultLevel(asked, granted) {
	if (granted && LEVELS.indexOf(granted) >= 0 && LEVELS.indexOf(granted) <= LEVELS.indexOf(asked)) return granted;
	return asked === "pilot_full" ? "pilot" : asked;
}

/**
 * What a new version asks for compared with the last consent (`askedBefore`): rights added, rights dropped, and the
 * level it asked for before when it rises. Nothing without an earlier consent that recorded it.
 */
export function rightsChanges(manifest, askedBefore) {
	if (!askedBefore || !manifest) return { added: [], removed: [], levelFrom: null };
	const now = manifest.rights ?? [];
	const before = askedBefore.rights ?? [];
	return {
		added: now.filter((k) => !before.includes(k)),
		removed: before.filter((k) => !now.includes(k)),
		levelFrom: LEVELS.indexOf(manifest.access) > LEVELS.indexOf(askedBefore.access) ? askedBefore.access : null,
	};
}

/** Table par id de plugin, sans prototype : « __proto__ » ou « constructor » y restent de simples entrées. */
export const idMap = (v = {}) => Object.assign(Object.create(null), v && typeof v === "object" && !Array.isArray(v) ? v : {});

function readSeen() {
	try {
		const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}");
		return idMap(v);
	} catch {
		return idMap();
	}
}

/**
 * @param {object} ctx
 * @param {(key: string) => string} ctx.t
 * @param {() => string} ctx.token jeton de l'appli
 * @param {() => string} ctx.lang langue de la page (dates)
 */
export function createPlugins(ctx) {
	const { t } = ctx;
	const openBtn = document.getElementById("plugins-open");
	const pill = document.getElementById("plugins-pill");
	const dialog = document.getElementById("plugins");
	/** @type {{dir: string, plugins: any[]} | null} */
	let data = null;
	/** Journaux : `{calls, output}` par plugin. */
	let logs = idMap();
	const seen = readSeen();
	let openLog = null;
	let logTab = "calls";
	/** Plugin dont on montre la fenêtre de consentement, avec les choix en cours. */
	let consent = null;
	/** Rights request being answered: `{ id, never }`. */
	let ask = null;
	let views = [];
	let notice = "";
	/** Command being sent from a plugin's row ({ id, name }), then its result shown on that row for a few seconds. */
	let pending = null;
	let done = null;
	let doneTimer;
	let busy = false;
	let timer;
	let barTimer;
	let lastStates = "";

	/** Message d'erreur : en rouge, bien visible (un message simple reste discret). */
	const bad = (text) => ({ bad: true, text });
	const fmt = (key, ...args) => args.reduce((s, a, i) => s.replace(`{${i}}`, () => a), t(key));
	const api = (path, init = {}) =>
		fetch(path, { ...init, headers: { authorization: `Bearer ${ctx.token()}`, ...(init.body ? { "content-type": "application/json" } : {}) } });
	const time = (iso) => {
		const d = new Date(iso);
		return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString(ctx.lang(), { timeStyle: "medium" });
	};

	async function load(scan = false) {
		try {
			const r = await api(scan ? "/api/v1/plugins/scan" : "/api/v1/plugins", scan ? { method: "POST" } : {});
			if (r.status !== 200) return false;
			const next = await r.json();
			const out = idMap();
			await Promise.all(
				next.plugins
					.filter((p) => p.grant)
					.map(async (p) => {
						try {
							const l = await api(`/api/v1/plugins/${encodeURIComponent(p.id)}/log`);
							if (l.ok) out[p.id] = await l.json();
						} catch {
							if (logs[p.id]) out[p.id] = logs[p.id];
						}
					}),
			);
			data = next;
			logs = out;
			return true;
		} catch {
			return false;
		}
	}

	/** Erreurs depuis la dernière ouverture du journal : appels refusés ou en erreur, lignes d'erreur du programme. */
	const unseenErrors = (id) => {
		const l = logs[id];
		if (!l) return 0;
		const since = seen[id] ?? "";
		return l.calls.entries.filter((e) => isAlert(e.status) && e.at > since).length + l.output.filter((o) => o.stream === "err" && o.at > since).length;
	};
	function markSeen(id) {
		const l = logs[id];
		const last = [l?.calls.entries.at(-1)?.at ?? "", l?.output.at(-1)?.at ?? ""].sort().at(-1);
		if (!last || seen[id] === last) return;
		seen[id] = last;
		try {
			localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
		} catch {
			/* stockage indisponible */
		}
	}

	/** Indicateur « 🧩 N plugins » : vert, orange (erreurs non vues), rouge (un plugin en échec). */
	function renderPill() {
		// États changés (démarré, arrêté…) : la vue d'un plugin affiche le sien.
		const states = JSON.stringify((data?.plugins ?? []).map((p) => [p.id, p.state]));
		if (states !== lastStates) {
			lastStates = states;
			ctx.onChange?.();
		}
		const enabled = (data?.plugins ?? []).filter((p) => p.grant && p.state !== "disabled" && p.state !== "new");
		pill.hidden = !enabled.length;
		if (!enabled.length) return;
		const running = enabled.filter((p) => p.state === "running");
		const failed = enabled.filter((p) => p.state === "failed");
		const errors = enabled.reduce((n, p) => n + unseenErrors(p.id), 0);
		// A rights request waits for the player: orange with 🔑 (a failed plugin, red, comes first).
		const asking = enabled.filter((p) => p.request);
		pill.className = `plg-pill ${failed.length ? "bad" : errors || asking.length ? "warn" : "ok"}`;
		pill.textContent = `🧩 ${fmt(running.length === 1 ? "pluginsOne" : "pluginsMany", running.length)}${failed.length ? ` · ${fmt("pluginsFailedCount", failed.length)}` : errors ? ` · ⚠ ${errors}` : ""}${asking.length ? ` · 🔑 ${asking.length}` : ""}`;
		const piloting = running.filter((p) => p.grant.level !== "read").length;
		pill.title = [
			fmt("pluginsPillRunning", running.length, piloting),
			asking.length ? fmt("pluginsPillRequests", asking.map((p) => p.manifest?.name ?? p.id).join(", ")) : "",
			errors ? fmt("pluginsPillErrors", errors) : "",
			failed.length ? fmt("pluginsPillFailed", failed.map((p) => p.manifest?.name ?? p.id).join(", ")) : "",
		]
			.filter(Boolean)
			.join(" · ");
	}

	async function command(p, name) {
		busy = true;
		notice = "";
		pending = { id: p.id, name };
		done = null;
		clearTimeout(doneTimer);
		render();
		try {
			const r = await api(`/api/v1/plugins/${encodeURIComponent(p.id)}/${name}`, { method: "POST" });
			if (r.status !== 200) notice = bad(fmt("pluginsCommandFailed", (await r.json().catch(() => ({}))).error ?? r.status));
			else {
				// Seen on the plugin's own row: a restart is too quick to notice otherwise.
				const info = await r.json().catch(() => ({}));
				const at = new Date().toLocaleTimeString(ctx.lang(), { timeStyle: "medium" });
				done = { id: p.id, text: fmt(`pluginsDone_${name}`, at, info.pid ?? "?") };
				doneTimer = setTimeout(() => {
					done = null;
					if (dialog.open && !busy) render();
				}, 6000);
			}
		} catch {
			notice = bad(t("accessFailed"));
		}
		pending = null;
		busy = false;
		await load();
		render();
	}

	async function stopAll() {
		const running = (data?.plugins ?? []).filter((p) => p.state === "running");
		if (!running.length || !confirm(fmt("pluginsStopAllConfirm", running.length))) return;
		busy = true;
		render();
		await Promise.all(running.map((p) => api(`/api/v1/plugins/${encodeURIComponent(p.id)}/stop`, { method: "POST" }).catch(() => null)));
		busy = false;
		notice = t("pluginsStoppedAll");
		await load();
		render();
	}

	async function openConsent(p) {
		const asked = new Set(p.manifest.views ?? []);
		consent = {
			p,
			level: defaultLevel(p.manifest.access, p.grant?.level),
			read: asked.has("read"),
			create: asked.has("create"),
			// Modifier des vues : décoché tant que le joueur n'a rien choisi (rien n'est accordé d'office).
			edit: asked.has("edit") ? (p.grant?.views.edit ?? false) : false,
			mode: consentMode(p),
			// Modifier les droits d'un plugin déjà activé : pas de nouvelle case de confiance (ses fichiers n'ont pas changé).
			trust: consentMode(p) === "edit",
			// Its page in an app tab: ticked by default (kept as is when only editing rights).
			page: startPage(p),
			pageLan: p.pageRelay === true,
		};
		// A new version: what it asks for that the player has not seen yet (never ticked by default).
		consent.changes = consent.mode === "review" ? rightsChanges(p.manifest, p.askedBefore) : rightsChanges(null, null);
		if (p.manifest.rights) {
			consent.rights = startRights(p.manifest, p.grant, consent.level);
			for (const k of consent.changes.added) consent.rights[k] = false;
			// Groups holding a new right are open, so it is seen.
			consent.open = Object.fromEntries(pluginGroups(p.manifest).map((g) => [g.id, g.open || g.keys.some((k) => consent.changes.added.includes(k))]));
		}
		notice = "";
		views = [];
		if (asked.has("edit")) {
			try {
				const r = await api(`/api/v1/views?lang=${ctx.lang()}`);
				if (r.ok) views = (await r.json()).views.filter((v) => !v.plugin);
			} catch {
				/* liste indisponible : « toutes » reste possible */
			}
		}
		render();
		dialog.scrollTop = 0;
	}

	async function enable() {
		const c = consent;
		if (!c.trust) {
			notice = bad(t("pluginsTrustMissing"));
			return render();
		}
		const g = grantBody(c.p.manifest, c.rights ?? {}, c.level);
		if (g.level === "pilot_full" && !confirm(t("accessFullConfirm"))) return;
		busy = true;
		render();
		let r = null;
		try {
			r = await api(`/api/v1/plugins/${encodeURIComponent(c.p.id)}/enable`, {
				method: "POST",
				body: JSON.stringify({
					hash: c.p.hash,
					level: g.level,
					...(g.rights ? { rights: g.rights } : {}),
					views: { read: c.read, edit: c.edit === false || (Array.isArray(c.edit) && !c.edit.length) ? false : c.edit, create: c.create },
					...(c.p.manifest.page ? { page: c.page, pageLan: c.page && c.pageLan } : {}),
				}),
			});
		} catch {
			/* appli arrêtée */
		}
		busy = false;
		if (r?.status === 200) {
			notice = fmt(c.mode === "edit" ? "pluginsRightsSaved" : "pluginsEnabled", c.p.manifest.name);
			consent = null;
		} else {
			const error = r ? (await r.json().catch(() => ({}))).error : null;
			notice = error === "hash_mismatch" ? bad(t("pluginsHashMismatch")) : bad(t("accessFailed"));
			if (error === "hash_mismatch") consent = null;
		}
		await load();
		render();
	}

	/** Shows the rights request of a running plugin (answered on this PC only). */
	function openRequest(id) {
		consent = null;
		notice = "";
		ask = { id, never: false };
		if (!dialog.open) open({ request: id });
		else render();
		dialog.scrollTop = 0;
	}

	async function answer(grant) {
		const a = ask;
		const p = data?.plugins.find((x) => x.id === a.id);
		busy = true;
		render();
		let r = null;
		try {
			r = await api(`/api/v1/plugins/${encodeURIComponent(a.id)}/rights-answer`, { method: "POST", body: JSON.stringify({ grant, ...(grant ? {} : { never: a.never }) }) });
		} catch {
			/* appli arrêtée */
		}
		busy = false;
		const name = p?.manifest?.name ?? a.id;
		if (r?.status === 200) notice = fmt(grant ? "pluginsRequestGranted" : a.never ? "pluginsRequestRefusedNever" : "pluginsRequestRefused", name);
		else notice = bad((r && (await r.json().catch(() => ({}))).error === "no_request") ? fmt("pluginsRequestGone", name) : t("accessFailed"));
		ask = null;
		await load();
		render();
	}

	function renderRequest() {
		const p = data?.plugins.find((x) => x.id === ask.id);
		const box = el("div", "plg-request");
		/** Closes the request without answering (it keeps waiting). */
		const later = (label) => {
			const b = button("", label);
			b.addEventListener("click", () => {
				ask = null;
				render();
			});
			return b;
		};
		if (!p?.request) {
			box.append(el("p", "acc-muted", fmt("pluginsRequestGone", p?.manifest?.name ?? ask.id)));
		} else {
			const r = p.request;
			box.append(el("h3", "", `🔑 ${fmt(r.rights.length === 1 ? "pluginsRequestTitleOne" : "pluginsRequestTitleMany", p.manifest?.name ?? p.id)}`));
			box.append(el("p", "acc-muted", fmt("pluginsRequestSub", p.manifest?.version ?? "?", t(`accessLevel_${p.grant?.level ?? "read"}`))));
			for (const k of r.rights) {
				const row = el("div", "plg-right");
				row.append(el("b", "", t(labelKey(k)) ?? k), el("code", "", k));
				box.append(row);
			}
			box.append(el("p", "acc-muted", t("pluginsRequestListed")));
			if (r.reason) {
				const q = el("p", "plg-reason", `${t("pluginsRequestReason")} `);
				q.append(el("q", "", r.reason));
				box.append(q);
			}
			if (r.rights.some((k) => k === "actions.dangerous")) box.append(el("p", "acc-warn", `⚠ ${t("rightsWarnDangerous")}`));
			const l = el("label", "opt-check plg-check");
			const i = el("input");
			i.type = "checkbox";
			i.checked = ask.never;
			i.addEventListener("change", () => (ask.never = i.checked));
			l.append(i, el("span", "", ` ${t("pluginsRequestNever")}`));
			box.append(l);
			const row = el("div", "lan-row");
			const yes = button("acc-primary", t("pluginsRequestGrant"));
			yes.disabled = busy;
			yes.addEventListener("click", () => answer(true));
			const no = button("", t("pluginsRequestRefuse"));
			no.disabled = busy;
			no.addEventListener("click", () => answer(false));
			row.append(yes, no, later(t("pluginsRequestLater")));
			box.append(row, el("p", "acc-muted", t("pluginsRequestLaterHelp")));
			return box;
		}
		const foot = el("div", "lan-row");
		foot.append(later(t("close")));
		box.append(foot);
		return box;
	}

	const stateText = (p) => (p.state === "running" ? `● ${t("plgState_running")}` : p.state === "failed" ? `✕ ${t("plgState_failed")}` : p.state === "changed" ? `⚠ ${t("plgState_changed")}` : t(`plgState_${p.state}`));
	const stateClass = { running: "on", failed: "off", invalid: "off", changed: "tmp" };
	const levelBadge = (level) => el("span", `acc-badge acc-${level}`, t(`accessLevel_${level}`));

	function viewsText(p) {
		const v = p.grant?.views;
		if (!v) return "";
		const parts = [];
		if (v.read) parts.push(`👁 ${t("pluginsViewsRead")}`);
		if (v.edit === "all") parts.push(`✏️ ${t("pluginsViewsEditAll")}`);
		else if (Array.isArray(v.edit) && v.edit.length) parts.push(`✏️ ${fmt("pluginsViewsEditSome", v.edit.length)}`);
		if (v.create) parts.push(`➕ ${t("pluginsViewsCreate")}`);
		return parts.join(" · ");
	}

	function renderLog(p) {
		const box = el("div", "acc-log");
		const tabs = el("div", "plg-tabs");
		for (const [key, label] of [
			["calls", t("pluginsLogCalls")],
			["output", t("pluginsLogOutput")],
		]) {
			const b = button(logTab === key ? "sel" : "", label);
			b.addEventListener("click", () => {
				logTab = key;
				render();
			});
			tabs.append(b);
		}
		box.append(tabs, el("p", "acc-livebadge", `● ${t("accessLive")}`));
		const l = logs[p.id];
		if (logTab === "calls") {
			if (!l?.calls.entries.length) box.append(el("p", "acc-muted", t("pluginsLogNoCalls")));
			else {
				if (l.calls.refused) box.append(el("p", "acc-refused", fmt("accessRefused", l.calls.refused)));
				const list = el("ol", "acc-entries");
				for (const e of [...l.calls.entries].reverse()) {
					const li = el("li", isAlert(e.status) ? "bad" : "");
					li.append(el("span", "acc-at", time(e.at)), el("code", "", `${e.method} ${e.path}`), el("span", "acc-status", String(e.status)));
					if (e.sensitive) li.append(el("span", "acc-sensitive", `⚠ ${t("accessSensitive")}`));
					list.append(li);
				}
				box.append(list);
			}
		} else {
			const pre = el("pre", "plg-out");
			if (!l?.output.length) pre.textContent = t("pluginsLogNoOutput");
			for (const o of l?.output ?? []) pre.append(el("span", o.stream === "err" ? "err" : o.stream === "app" ? "app" : "", `[${time(o.at)}] ${o.text}\n`));
			box.append(pre);
		}
		return box;
	}

	function renderPlugin(p) {
		const item = el("li", "acc-item");
		const head = el("div", "acc-head");
		const id = el("div", "acc-id");
		id.append(el("b", "", p.manifest?.name ?? p.id), el("span", "acc-last4", p.manifest ? `v${p.manifest.version}${p.manifest.author ? ` · ${p.manifest.author}` : ""}` : ""));
		const tags = el("div", "acc-tags");
		if (openLog === p.id) markSeen(p.id);
		const errors = unseenErrors(p.id);
		if (errors) {
			const warn = button("acc-badge acc-errors", `⚠ ${errors}`);
			warn.title = fmt("accessErrors", errors);
			warn.addEventListener("click", () => {
				openLog = p.id;
				render();
			});
			tags.append(warn);
		}
		if (p.request) {
			const k = button("acc-badge plg-ask", `🔑 ${t("pluginsRequestBadge")}`);
			k.addEventListener("click", () => openRequest(p.id));
			tags.append(k);
		}
		tags.append(el("span", `acc-badge acc-run ${stateClass[p.state] ?? ""}`, stateText(p)));
		const added = p.state === "changed" ? rightsChanges(p.manifest, p.askedBefore).added.length : 0;
		if (added) tags.append(el("span", "acc-badge plg-new", fmt("pluginsNewRightsBadge", added)));
		// Le niveau dont ses droits sont le préréglage (droits posés par l'API compris), sinon « Personnalisé ».
		const badge = p.grant && p.manifest ? grantBadge(p.manifest, p.grant) : undefined;
		const level = badge ?? p.manifest?.access;
		if (badge === "custom") {
			const on = p.manifest.rights.filter((k) => p.grant.rights[k] === true);
			const b = el("span", "acc-badge acc-custom", `${t("rightsCustom")} · ${on.length}/${p.manifest.rights.length}`);
			b.title = on.map((k) => t(labelKey(k)) ?? k).join("\n");
			tags.append(b);
		} else if (level) tags.append(levelBadge(level));
		head.append(id, tags);
		item.append(head);
		if (p.manifest?.description) item.append(el("div", "acc-muted", p.manifest.description));
		const vt = viewsText(p);
		if (vt) item.append(el("div", "acc-muted", vt));
		if (p.grant?.level === "pilot_full" && p.state !== "disabled") item.append(el("p", "acc-warn", t("pluginsFullWarn")));
		if (p.state === "changed") item.append(el("p", "plg-why warn", t("pluginsChangedWhy")));
		if (p.state === "failed") item.append(el("p", "acc-warn", t("pluginsFailedWhy")));
		if (p.state === "invalid") item.append(el("p", "acc-warn", fmt("pluginsInvalidWhy", t(`plgReason_${p.reason}`) || p.reason)));

		const row = el("div", "lan-row acc-actions");
		const add = (label, cls, fn) => {
			const b = button(cls, label);
			b.disabled = busy;
			b.addEventListener("click", fn);
			row.append(b);
		};
		if (p.request) add(`🔑 ${t("pluginsRequestOpen")}…`, "acc-primary", () => openRequest(p.id));
		if (p.state === "running") {
			add(`⏹ ${t("pluginsStop")}`, "", () => command(p, "stop"));
			add(pending?.id === p.id && pending.name === "restart" ? `↻ ${t("pluginsRestarting")}` : `↻ ${t("pluginsRestart")}`, "", () => command(p, "restart"));
		}
		if (p.state === "stopped") {
			add(`▶ ${t("pluginsStart")}`, "acc-primary", () => command(p, "start"));
			add(t("pluginsDisable"), "", () => command(p, "disable"));
		}
		if (p.state === "failed") {
			add(`↻ ${t("pluginsRestart")}`, "acc-primary", () => command(p, "start"));
			add(t("pluginsDisable"), "", () => command(p, "disable"));
		}
		const mode = consentMode(p);
		if (mode === "enable") add(`${t("pluginsEnable")}…`, "acc-primary", () => openConsent(p));
		if (mode === "review") add(`${t("pluginsReview")}…`, "acc-primary", () => openConsent(p));
		if (mode === "edit") add(`${t("pluginsEditRights")}…`, "", () => openConsent(p));
		if (p.grant && p.state !== "invalid") {
			add(openLog === p.id ? t("accessLogHide") : `${t("accessLog")}${errors ? " ⚠" : ""}`, errors ? "acc-log-warn" : "", () => {
				openLog = openLog === p.id ? null : p.id;
				render();
			});
		}
		if (row.childElementCount) item.append(row);
		if (done?.id === p.id) item.append(el("p", "lan-notice", `✓ ${done.text}`));
		if (openLog === p.id) item.append(renderLog(p));
		return item;
	}

	function renderConsent() {
		const c = consent;
		const p = c.p;
		const box = el("div", "plg-consent");
		box.append(el("h3", "", fmt(c.mode === "edit" ? "pluginsEditTitle" : "pluginsConsentTitle", p.manifest.name)));
		const facts = el("dl", "plg-facts");
		const fact = (k, v) => facts.append(el("dt", "", k), el("dd", "", v));
		fact(t("pluginsVersion"), `${p.manifest.version}${p.manifest.author ? ` — ${p.manifest.author}` : ""}`);
		fact(t("pluginsFolder"), `${data.dir}\\${p.folder ?? p.id}`);
		fact(t("pluginsCommand"), `${p.command} (${t("pluginsNoShell")})`);
		fact(t("pluginsFiles"), fmt("pluginsFilesValue", p.files, `${p.hash.slice(0, 4)}…${p.hash.slice(-4)}`));
		if (p.manifest.page) fact(t("pluginsPage"), p.manifest.page.port === undefined ? t("pluginsPageAuto") : fmt("pluginsPageValue", p.manifest.page.port));
		box.append(facts);
		if (p.state === "changed") box.append(el("p", "plg-why warn", t("pluginsChangedWhy")));
		if (p.pagePortTakenBy) box.append(el("p", "plg-why warn", fmt("pluginsPagePortTaken", p.manifest.page.port, p.pagePortTakenBy.join(", "))));
		const ch = c.changes;
		if (ch.levelFrom) box.append(el("p", "plg-why warn", fmt("pluginsLevelRises", t(`accessLevel_${ch.levelFrom}`), t(`accessLevel_${p.manifest.access}`))));
		if (ch.added.length) box.append(el("p", "plg-why warn", fmt(ch.added.length === 1 ? "pluginsNewRightsOne" : "pluginsNewRightsMany", ch.added.length)));
		if (ch.removed.length) box.append(el("p", "acc-muted", fmt("pluginsRightsDropped", ch.removed.map((k) => t(labelKey(k)) ?? k).join(", "))));

		box.append(el("h4", "", t("pluginsLevelAsked")));
		if (p.manifest.rights) {
			box.append(
				renderRights({
					t,
					groups: pluginGroups(p.manifest),
					rights: c.rights,
					open: c.open,
					maxLevel: p.manifest.access,
					askable: (k) => p.manifest.rights.includes(k),
					isNew: (k) => ch.added.includes(k),
					onChange: (r) => {
						c.rights = r;
						render();
					},
				}),
			);
		} else {
			const levels = el("div", "acc-levels");
			levels.setAttribute("role", "radiogroup");
			for (const level of LEVELS) {
				if (LEVELS.indexOf(level) > LEVELS.indexOf(p.manifest.access)) continue;
				const card = button(`acc-level acc-${level}`);
				card.setAttribute("role", "radio");
				card.setAttribute("aria-checked", String(c.level === level));
				card.append(el("b", "", t(`accessLevel_${level}`)), el("small", "", t(`accessLevelDesc_${level}`)));
				card.addEventListener("click", () => {
					c.level = level;
					render();
				});
				levels.append(card);
			}
			box.append(levels, el("p", "acc-muted", t("pluginsLevelLower")));
			if (c.level === "pilot_full") box.append(el("p", "acc-warn", t("pluginsFullWarn")));
		}

		const asked = new Set(p.manifest.views ?? []);
		if (asked.size) {
			box.append(el("h4", "", t("pluginsViewsTitle")));
			const check = (label, on, set) => {
				const l = el("label", "opt-check plg-check");
				const i = el("input");
				i.type = "checkbox";
				i.checked = on;
				i.addEventListener("change", () => {
					set(i.checked);
					render();
				});
				l.append(i, el("span", "", ` ${label}`));
				box.append(l);
				return l;
			};
			if (asked.has("read")) check(t("pluginsViewsReadLong"), c.read, (v) => (c.read = v));
			if (asked.has("edit")) {
				check(t("pluginsViewsEditLong"), c.edit !== false, (v) => (c.edit = v ? [] : false));
				if (c.edit !== false) {
					const sub = el("div", "plg-sub");
					check(t("pluginsViewsEditAll"), c.edit === "all", (v) => (c.edit = v ? "all" : []));
					if (c.edit !== "all") {
						for (const v of views) {
							const l = el("label", "opt-check plg-check");
							const i = el("input");
							i.type = "checkbox";
							i.checked = Array.isArray(c.edit) && c.edit.includes(v.id);
							i.addEventListener("change", () => {
								const set = new Set(Array.isArray(c.edit) ? c.edit : []);
								if (i.checked) set.add(v.id);
								else set.delete(v.id);
								c.edit = [...set];
							});
							l.append(i, el("span", "", ` ${v.name}`));
							sub.append(l);
						}
					}
					box.append(sub);
				}
			}
			if (asked.has("create")) check(fmt("pluginsViewsCreateLong", p.manifest.name), c.create, (v) => (c.create = v));
		}

		if (p.manifest.page) {
			box.append(el("h4", "", t("pluginsPageTitle")));
			const l = el("label", "opt-check plg-check");
			const i = el("input");
			i.type = "checkbox";
			i.checked = c.page;
			i.addEventListener("change", () => {
				c.page = i.checked;
				render();
			});
			// Its manifest asks for a page: same « asked » pill as the rights.
			l.append(i, el("span", "", ` ${t("pluginsPageShow")}`), el("span", "rgt-asked", t("rightsAsked")));
			box.append(l, el("p", "acc-muted", t("pluginsPageHelp")));
			// What its buttons can ask the plugin: checked by the app, nothing else gets through.
			const cmds = Object.entries(p.manifest.commands ?? {});
			if (cmds.length) {
				// Framed button row, folded: a plugin may list dozens of commands. Stays open across redraws once opened.
				const fold = el("details", "plg-cmds-fold");
				fold.open = c.cmdsOpen === true;
				fold.addEventListener("toggle", () => (c.cmdsOpen = fold.open));
				const sum = el("summary");
				const text = el("span", "plg-cmds-text");
				text.append(el("span", "plg-cmds-title", t("pluginsCmdsTitle")), el("span", "plg-cmds-sub", t("pluginsCmdsSub")));
				sum.append(el("span", "plg-cmds-ic", "🛡"), text, el("span", "plg-cmds-count", String(cmds.length)), el("span", "plg-cmds-chev", "▶"));
				fold.append(sum);
				const list = el("ul", "plg-cmds");
				for (const [name, spec] of cmds) {
					const args = Object.entries(spec.args ?? {}).map(([a, type]) => (type.endsWith("?") ? `${a}?: ${type.slice(0, -1)}` : `${a}: ${type}`));
					list.append(el("li", "", `${name}(${args.join(", ")})`));
				}
				const body = el("div", "plg-cmds-body");
				body.append(list);
				fold.append(body);
				box.append(fold);
			} else box.append(el("p", "acc-muted", t("pluginsPageNoCommands")));
			// Also on tablets and phones, through the app (only on top of the page).
			if (c.page) {
				const sub = el("div", "plg-sub");
				const ll = el("label", "opt-check plg-check");
				const li = el("input");
				li.type = "checkbox";
				li.checked = c.pageLan;
				li.addEventListener("change", () => (c.pageLan = li.checked));
				ll.append(li, el("span", "", ` ${t("pluginsPageLan")}`));
				sub.append(ll, el("p", "acc-muted", t("pluginsPageLanHelp")));
				box.append(sub);
			}
		}
		box.append(el("p", p.protection === "node" ? "plg-shield" : "acc-warn", p.protection === "node" ? `🛡 ${t("pluginsShieldNode")}` : `⚠ ${t("pluginsShieldNone")}`));
		box.append(el("p", "acc-warn", `⚠ ${t("pluginsProgramWarn")}`), el("p", "acc-muted", t("pluginsGameWarn")));
		// Modifier les droits d'un plugin déjà activé (mêmes fichiers) : la confiance est déjà donnée.
		if (c.mode !== "edit") {
			const trust = el("label", "opt-check plg-check");
			const ti = el("input");
			ti.type = "checkbox";
			ti.checked = c.trust;
			ti.addEventListener("change", () => (c.trust = ti.checked));
			trust.append(ti, el("span", "", ` ${t("pluginsTrust")}`));
			box.append(trust);
		}
		const row = el("div", "lan-row");
		const go = button("acc-primary", c.mode !== "edit" ? t("pluginsEnableStart") : p.state === "running" ? t("accessSave") : t("pluginsSaveStart"));
		go.disabled = busy;
		go.addEventListener("click", enable);
		const cancel = button("", t("accessCancel"));
		cancel.addEventListener("click", () => {
			consent = null;
			notice = "";
			render();
		});
		row.append(go, cancel);
		box.append(row);
		return box;
	}

	function render() {
		renderPill();
		if (!dialog.open) return;
		const box = el("div", "acc-dlg");
		box.append(el("h2", "", t("pluginsTitle")), el("p", "lan-sub", t("pluginsSub")));
		if (notice) box.append(el("p", notice.bad ? "lan-notice acc-notice-bad" : "lan-notice", notice.bad ? `⚠ ${notice.text}` : notice));
		if (ask && data) box.append(renderRequest());
		else if (consent) box.append(renderConsent());
		else if (!data) box.append(el("p", "acc-muted", t("accessLoading")));
		else {
			const top = el("div", "lan-row plg-top");
			const running = data.plugins.filter((p) => p.state === "running").length;
			top.append(el("span", "plg-count", fmt("pluginsCount", running, data.plugins.length)));
			const actions = el("div", "lan-row");
			const scan = button("", `🔄 ${t("pluginsScan")}`);
			scan.disabled = busy;
			scan.addEventListener("click", async () => {
				notice = "";
				await load(true);
				render();
			});
			const folder = button("", `📂 ${t("pluginsOpenFolder")}`);
			folder.addEventListener("click", () => api("/api/v1/plugins/open-folder", { method: "POST" }).catch(() => null));
			const all = button("acc-revoke", `⏹ ${t("pluginsStopAll")}`);
			all.disabled = busy || !running;
			all.addEventListener("click", stopAll);
			actions.append(scan, folder, all);
			top.append(actions);
			box.append(top);
			if (!data.plugins.length) box.append(el("p", "acc-muted", fmt("pluginsNone", data.dir)));
			else {
				const list = el("ul", "acc-list");
				list.append(...data.plugins.map(renderPlugin));
				box.append(list);
			}
		}
		const notes = el("div", "lan-note");
		for (const key of ["pluginsNoteProgram", "pluginsNoteNew", "pluginsNoteToken"]) notes.append(el("div", "", t(key)));
		box.append(notes);
		const foot = el("form", "lan-foot");
		foot.method = "dialog";
		const close = el("button", "", t("close"));
		close.type = "submit";
		foot.append(close);
		box.append(foot);
		const scroll = dialog.scrollTop;
		const logScroll = dialog.querySelector(".acc-entries, .plg-out")?.scrollTop ?? 0;
		dialog.replaceChildren(box);
		dialog.scrollTop = scroll;
		const logBox = dialog.querySelector(".acc-entries, .plg-out");
		if (logBox) logBox.scrollTop = logScroll;
	}

	/** Pendant que la fenêtre est ouverte : redessinée seulement si quelque chose a changé, jamais pendant le consentement. */
	async function poll() {
		clearTimeout(timer);
		if (!dialog.open) return;
		const before = JSON.stringify([data, logs]);
		if (!busy && !consent && (await load()) && dialog.open && !consent && JSON.stringify([data, logs]) !== before) render();
		timer = setTimeout(poll, POLL_OPEN_MS);
	}

	/** Fenêtre fermée : l'indicateur de la barre du haut suit l'état des plugins. */
	async function pollBar() {
		clearTimeout(barTimer);
		if (!dialog.open && (await load())) renderPill();
		barTimer = setTimeout(pollBar, POLL_BAR_MS);
	}

	/** `request`: show that plugin's rights request; `pill`: from the top bar, the first waiting request if any. */
	async function open(o = {}) {
		consent = null;
		notice = "";
		ask = o.request ? { id: o.request, never: false } : null;
		if (!dialog.open) dialog.showModal();
		render();
		if (!(await load(true))) notice = bad(t("accessFailed"));
		if (o.pill && !ask) {
			const waiting = data?.plugins.find((p) => p.request);
			if (waiting) ask = { id: waiting.id, never: false };
		}
		render();
		clearTimeout(timer);
		timer = setTimeout(poll, POLL_OPEN_MS);
	}
	openBtn.addEventListener("click", () => open());
	pill.addEventListener("click", () => open({ pill: true }));
	dialog.addEventListener("close", () => {
		clearTimeout(timer);
		consent = null;
		ask = null;
		renderPill();
	});

	return {
		/** Visible seulement sur le PC avec le jeton de l'appli ; lance le suivi de l'indicateur. */
		async check() {
			const ok = await load();
			openBtn.hidden = !ok;
			document.getElementById("opt-plugins").hidden = !ok;
			renderPill();
			if (ok) barTimer = setTimeout(pollBar, POLL_BAR_MS);
		},
		/** Nom et état d'un plugin (pour sa vue) ; `undefined` si la liste n'est pas connue (autre appareil que le PC). */
		state(id) {
			const p = data?.plugins.find((x) => x.id === id);
			if (!data) return undefined;
			return { name: p?.manifest?.name ?? id, state: p?.state ?? "missing" };
		},
		applyTexts() {
			openBtn.textContent = `🧩 ${t("pluginsButton")}`;
			document.getElementById("opt-h-plugins").textContent = t("pluginsTitle");
			dialog.setAttribute("aria-label", t("pluginsTitle"));
			render();
		},
	};
}
