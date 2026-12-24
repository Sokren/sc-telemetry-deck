// SPDX-License-Identifier: MPL-2.0
// Fenêtre « Plugins » et indicateur de la barre du haut. Les plugins sont des programmes séparés que l'appli lance
// (dossier `plugins` à côté de l'appli). Sur le PC seulement (l'API répond 403 ailleurs). Un plugin nouveau ou modifié
// ne se lance qu'après la fenêtre de consentement, qui montre la commande exacte, les fichiers et ce qu'il demande.

import { attentionOf, groupCalls } from "./log-groups.js";
import { createRedrawGuard } from "./redraw-guard.js";
import { callChoices, callsToSend, canTick, capRights, ceilingOf, detectLevel, groupsFor, labelKey, presetRights, renderCallGroup, renderRights } from "./rights-ui.js";

/**
 * Who may query plugin `id`: external tokens, then other plugins, with it ticked (`calls`). `stopped`: a stopped token
 * or a plugin not running.
 */
export function whoCanQuery(id, plugins, tokens) {
	const byName = (a, b) => a.name.localeCompare(b.name);
	const stoppedToken = (t) => !!t.stopped && (t.stopped.until === null || Date.parse(t.stopped.until) > Date.now());
	const fromTokens = (tokens ?? [])
		.filter((t) => t.calls?.includes(id))
		.map((t) => ({ kind: "token", name: t.name, stopped: stoppedToken(t) }))
		.sort(byName);
	const fromPlugins = (plugins ?? [])
		.filter((p) => p.id !== id && p.grant?.calls?.includes(id))
		.map((p) => ({ kind: "plugin", name: p.manifest?.name ?? p.id, stopped: p.state !== undefined && p.state !== "running" }))
		.sort(byName);
	return [...fromTokens, ...fromPlugins];
}

/**
 * Commands other tools will be able to call (`external: true`), with their description. `isNew`: not in the last
 * consent (`askedBefore.external`); without an earlier consent (first enable) nothing is new, as for rights. An older
 * consent without `external` predates these commands: they are all new.
 */
export function externalList(manifest, askedBefore) {
	const before = askedBefore ? new Set(askedBefore.external ?? []) : null;
	return Object.entries(manifest?.commands ?? {}).flatMap(([name, spec]) =>
		spec?.external === true ? [{ name, ...(spec.description ? { description: spec.description } : {}), isNew: before !== null && !before.has(name) }] : [],
	);
}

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

/** A newer release the player has not ignored. */
const updateShown = (p) => !!p.update && !p.update.skipped;

/**
 * Section of the plugin list: needs your attention (changed, update available, rights request, failed), enabled
 * (running or stopped), to enable (new, disabled) or to fix (invalid files). A plugin is in one section only.
 */
export function listSection(p) {
	if (p.state === "invalid") return "fix";
	if (attentionRank(p) < 4) return "attention";
	if (p.state === "running" || p.state === "stopped") return "enabled";
	return "todo";
}

/** Order in « needs your attention »: to review, update available, rights request, failed (4: not there). */
export function attentionRank(p) {
	if (p.state === "changed") return 0;
	if (updateShown(p)) return 1;
	if (p.request) return 2;
	if (p.state === "failed") return 3;
	return 4;
}

/** Release page of a plugin update, only on GitHub (the server checks it too). */
export function releaseUrl(update) {
	const url = update?.url;
	return typeof url === "string" && url.startsWith("https://github.com/") ? url : undefined;
}

/**
 * « What it will be able to do », from what is ticked: lines `{ kind, keys?, danger?, lan?, views? }`, in order
 * see, act (or noAction), protected (or dangerous), views, page; « nothing » when no right at all is ticked.
 * A plugin without fine rights (`rights` absent from its manifest) is described by its level.
 */
export function canDo(manifest, rights, level, extra = {}) {
	const lines = [];
	let see, act, dangerous, protectedOn;
	if (manifest.rights) {
		const on = manifest.rights.filter((k) => rights[k] === true);
		see = on.filter((k) => k.startsWith("read."));
		act = on.filter((k) => (k.startsWith("actions.") && k !== "actions.dangerous" && k !== "actions.protected") || k === "morse.send");
		dangerous = on.includes("actions.dangerous");
		protectedOn = on.includes("actions.protected");
	} else {
		see = [];
		act = level === "read" ? null : [];
		dangerous = level !== "read";
		protectedOn = level === "pilot_full";
	}
	if (manifest.rights && !see.length && !act.length && !dangerous && !protectedOn) lines.push({ kind: "nothing" });
	else {
		if (see.length || !manifest.rights) lines.push({ kind: "see", keys: see });
		if (act && (act.length || !manifest.rights)) lines.push({ kind: "act", keys: act });
		else if (!dangerous && !protectedOn) lines.push({ kind: "noAction" });
		if (protectedOn) lines.push({ kind: "protected", danger: true });
		else if (dangerous) lines.push({ kind: "dangerous", danger: true });
	}
	const v = extra.views;
	if (v && (v.read || v.create || (v.edit !== false && v.edit !== undefined && !(Array.isArray(v.edit) && !v.edit.length)))) lines.push({ kind: "views", views: v });
	if (extra.page) lines.push({ kind: "page", lan: extra.pageLan === true });
	if (extra.overlay) lines.push({ kind: "overlay" });
	if (extra.calls?.length) lines.push({ kind: "query", names: extra.calls });
	return lines;
}

/**
 * Why « Enable » cannot be clicked yet: `"trust"` (the trust box, not asked when only editing rights), `"full"`
 * (Full pilot needs its own box, instead of a browser confirm), or null.
 */
export function enableBlock(c) {
	if (c.mode !== "edit" && !c.trust) return "trust";
	if (c.level === "pilot_full" && !c.fullOk) return "full";
	return null;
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
	/** Timer redraws wait while the player selects text in the window (to copy an error, a path…). */
	const guard = createRedrawGuard(dialog);
	/** Something changed while the redraw had to wait: drawn at the next poll. */
	let stale = false;
	/** @type {{dir: string, plugins: any[]} | null} */
	let data = null;
	/** External tokens (`GET /api/v1/access/tokens`), for « Who can query it ». */
	let tokens = [];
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
	/** « To fix » section of the list unfolded. */
	let fixOpen = false;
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
			// External tokens: who may query each plugin (« Who can query it »); kept as is when unreadable.
			try {
				const tk = await api("/api/v1/access/tokens");
				if (tk.ok) tokens = (await tk.json()).tokens ?? [];
			} catch {
				/* keep the last list */
			}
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
		return l.calls.entries.filter((e) => attentionOf(e) && e.at > since).length + l.output.filter((o) => o.stream === "err" && o.at > since).length;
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
		const states = JSON.stringify((data?.plugins ?? []).map((p) => [p.id, p.state, p.pageTab]));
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
		// Something waits for the player's decision (to review, update, rights request): orange (failed, red, comes first).
		const asking = enabled.filter((p) => p.request);
		const review = enabled.filter((p) => p.state === "changed");
		const updates = enabled.filter(updateShown);
		const toSee = enabled.filter((p) => listSection(p) === "attention" && p.state !== "failed").length;
		const names = (list) => list.map((p) => p.manifest?.name ?? p.id).join(", ");
		pill.className = `plg-pill ${failed.length ? "bad" : errors || toSee ? "warn" : "ok"}`;
		pill.textContent = `🧩 ${fmt(running.length === 1 ? "pluginsOne" : "pluginsMany", running.length)}${failed.length ? ` · ${fmt("pluginsFailedCount", failed.length)}` : ""}${toSee ? ` · ⚠ ${fmt("pluginsAttentionCount", toSee)}` : !failed.length && errors ? ` · ⚠ ${errors}` : ""}`;
		pill.dataset.short = `🧩 ${running.length}`;
		const piloting = running.filter((p) => p.grant.level !== "read").length;
		pill.title = [
			fmt("pluginsPillRunning", running.length, piloting),
			updates.length ? fmt("pluginsPillUpdates", names(updates)) : "",
			review.length ? fmt("pluginsPillReview", names(review)) : "",
			asking.length ? fmt("pluginsPillRequests", names(asking)) : "",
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

	/** « Ignore this version »: no more alert for this release (the next one alerts again). */
	async function skipUpdate(p) {
		busy = true;
		notice = "";
		render();
		try {
			const r = await api(`/api/v1/plugins/${encodeURIComponent(p.id)}/skip-update`, { method: "POST", body: JSON.stringify({ version: p.update.version }) });
			if (r.status !== 200) notice = bad(fmt("pluginsCommandFailed", (await r.json().catch(() => ({}))).error ?? r.status));
			else notice = fmt("pluginsUpdateSkipped", p.manifest?.name ?? p.id, p.update.version);
		} catch {
			notice = bad(t("accessFailed"));
		}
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
			// Where it shows: the player's choice, otherwise what the plugin asks for.
			pageTab: p.pageTab ?? "own",
			// Over the game: never ticked until the player does it.
			overlay: p.overlayShown === true,
			// Plugins it may query (ticked one by one, never by a level).
			calls: [...(p.grant?.calls ?? [])],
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
		// Full pilot is confirmed by its own box in the panel (no browser confirm).
		if (enableBlock({ ...c, level: g.level })) return render();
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
					...(c.p.manifest.page ? { page: c.page, pageLan: c.page && c.pageLan, pageTab: c.pageTab } : {}),
					...(c.p.manifest.overlay ? { overlay: c.overlay } : {}),
					calls: callsToSend(callChoices(data?.plugins, c.calls, c.p.id), c.calls),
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
				for (const { last: e, first, count } of groupCalls(l.calls.entries)) {
					const why = attentionOf(e);
					const li = el("li", why?.level ?? "");
					li.append(el("span", "acc-at", time(e.at)), el("code", "", `${e.method} ${e.path}`));
					if (count > 1) {
						const n = el("span", "acc-count", `× ${count}`);
						n.title = fmt("accessLogSame", count, time(first), time(e.at));
						li.append(n);
					}
					li.append(el("span", "acc-status", String(e.status)));
					if (e.sensitive) li.append(el("span", "acc-sensitive", `⚠ ${t("accessSensitive")}`));
					if (why) li.append(el("span", "acc-why", `⚠ ${t(why.key)}`));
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
		// A new version to review: « before → now ».
		const ver = p.manifest && p.state === "changed" && p.acceptedVersion && p.acceptedVersion !== p.manifest.version ? `v${p.acceptedVersion} → ${p.manifest.version}` : p.manifest ? `v${p.manifest.version}` : "";
		id.append(el("b", "", p.manifest?.name ?? p.id), el("span", "acc-last4", ver ? `${ver}${p.manifest.author ? ` · ${p.manifest.author}` : ""}` : ""));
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
		if (updateShown(p)) tags.append(el("span", "acc-badge plg-new", fmt("pluginsUpdateBadge", p.update.version)));
		tags.append(el("span", `acc-badge acc-run ${stateClass[p.state] ?? ""}`, stateText(p)));
		const added = p.state === "changed" ? rightsChanges(p.manifest, p.askedBefore).added.length : 0;
		if (added) tags.append(el("span", "acc-badge plg-new", fmt("pluginsNewRightsBadge", added)));
		// Le niveau dont ses droits sont le préréglage (droits posés par l'API compris), sinon « Personnalisé ».
		const badge = p.grant && p.manifest ? grantBadge(p.manifest, p.grant) : undefined;
		const level = badge ?? p.manifest?.access;
		if (!p.grant && level) {
			// Never enabled: what it asks for, not a level it has (dashed).
			tags.append(el("span", `acc-badge plg-asks acc-${level}`, fmt("pluginsAsksLevel", t(`accessLevel_${level}`))));
		} else if (badge === "custom") {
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
		if (updateShown(p)) {
			const d = new Date(p.update.publishedAt ?? "");
			const on = Number.isNaN(d.getTime()) ? "" : fmt("pluginsUpdateOn", d.toLocaleDateString(ctx.lang(), { day: "2-digit", month: "2-digit" }));
			item.append(el("p", "plg-why", fmt("pluginsUpdateWhy", on, p.manifest?.version ?? "?")));
		}
		if (p.state === "failed") item.append(el("p", "acc-warn", t("pluginsFailedWhy")));
		if (p.state === "invalid") {
			item.append(el("p", "acc-warn", fmt("pluginsInvalidWhy", t(`plgReason_${p.reason}`) || p.reason)));
			// The exact field and limit, in English, as in the plugin's log.
			if (p.detail) item.append(el("p", "plg-why", p.detail));
		}

		const row = el("div", "lan-row acc-actions");
		const add = (label, cls, fn) => {
			const b = button(cls, label);
			b.disabled = busy;
			b.addEventListener("click", fn);
			row.append(b);
		};
		if (p.request) add(`🔑 ${t("pluginsRequestOpen")}…`, "acc-primary", () => openRequest(p.id));
		const url = updateShown(p) ? releaseUrl(p.update) : undefined;
		if (url) {
			// The new version is installed by the player (unzipped into the plugins folder), then reviewed here.
			add(fmt("pluginsUpdateOpen", p.update.version), p.state === "changed" ? "" : "acc-primary", () => window.open(url, "_blank", "noopener"));
			add(`📂 ${t("pluginsOpenFolder")}`, "", () => api("/api/v1/plugins/open-folder", { method: "POST" }).catch(() => null));
			add(t("pluginsUpdateSkip"), "", () => skipUpdate(p));
		}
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

	/** « What it will be able to do »: summary of what is ticked, updated at each click. */
	function renderCan(c, level) {
		const p = c.p;
		const lines = canDo(p.manifest, c.rights ?? {}, level, {
			views: p.manifest.views?.length ? { read: c.read, create: c.create, edit: c.edit } : undefined,
			page: p.manifest.page ? c.page : false,
			pageLan: c.page && c.pageLan,
			overlay: Boolean(p.manifest.overlay) && c.overlay,
			// Plugins it may query (ticked).
			calls: callChoices(data?.plugins, c.calls, p.id)
				.filter((x) => x.checked)
				.map((x) => x.name),
		});
		const label = (k) => t(labelKey(k)) ?? k.replace(/^actions\./, "").replace(/_/g, " ");
		const box = el("div", `plg-can${lines.some((l) => l.danger) ? " risk" : ""}`);
		box.append(el("b", "", t("pluginsCanTitle")));
		const list = el("ul");
		for (const l of lines) {
			let text;
			if (l.kind === "see") text = l.keys.length ? fmt("pluginsCanSee", l.keys.map(label).join(", ")) : t("pluginsCanSeeGame");
			else if (l.kind === "act") text = l.keys.length ? fmt("pluginsCanAct", l.keys.map(label).join(", ")) : t("pluginsCanActAny");
			else if (l.kind === "noAction") text = t("pluginsCanNoAction");
			else if (l.kind === "dangerous") text = t("pluginsCanDangerous");
			else if (l.kind === "protected") text = t("pluginsCanProtected");
			else if (l.kind === "nothing") text = t("pluginsCanNothing");
			else if (l.kind === "query") text = fmt("pluginsCanQuery", l.names.join(", "));
			else if (l.kind === "views") {
				const v = l.views;
				const parts = [];
				if (v.read) parts.push(t("pluginsViewsRead"));
				if (v.edit === "all") parts.push(t("pluginsViewsEditAll"));
				else if (Array.isArray(v.edit) && v.edit.length) parts.push(fmt("pluginsViewsEditSome", v.edit.length));
				if (v.create) parts.push(t("pluginsViewsCreate"));
				text = fmt("pluginsCanViews", parts.join(", "));
			} else if (l.kind === "overlay") text = t("pluginsCanOverlay");
			else text = t(l.lan ? "pluginsCanPageLan" : "pluginsCanPage");
			list.append(el("li", l.danger ? "danger" : "", text));
		}
		box.append(list);
		return box;
	}

	/** A checkbox line of the panel; `redraw`: the summary and the button follow it. */
	function checkLine(label, on, set, cls = "") {
		const l = el("label", `opt-check plg-check${cls ? ` ${cls}` : ""}`);
		const i = el("input");
		i.type = "checkbox";
		i.checked = on;
		i.addEventListener("change", () => {
			set(i.checked);
			render();
		});
		l.append(i, el("span", "", ` ${label}`));
		return l;
	}

	function renderConsent() {
		const c = consent;
		const p = c.p;
		const g = grantBody(p.manifest, c.rights ?? {}, c.level);
		const box = el("div", "plg-consent");
		// 1. Title, who and what.
		box.append(el("h3", "", fmt(c.mode === "edit" ? "pluginsEditTitle" : "pluginsConsentTitle", p.manifest.name)));
		box.append(el("p", "plg-meta", `v${p.manifest.version}${p.manifest.author ? ` · ${p.manifest.author}` : ""}`));
		if (p.manifest.description) box.append(el("p", "plg-desc", p.manifest.description));
		// 2. What it will be able to do.
		box.append(renderCan(c, g.level));
		// 2b. What other tools will be able to ask it (nothing to tick: declaring opens nothing by itself).
		const ext = externalList(p.manifest, c.mode === "review" ? p.askedBefore : undefined);
		if (ext.length) {
			const block = el("div", "plg-ext");
			block.append(el("b", "", t("pluginsExternalTitle")));
			const list = el("ul");
			for (const x of ext) {
				const li = el("li");
				li.append(el("code", "", x.name));
				// Written by the plugin, shown as is: quoted and muted, never like the app's own text.
				if (x.description) li.append(document.createTextNode(t("pluginsExternalSep")), el("q", "plg-ext-desc", x.description));
				if (x.isNew) li.append(document.createTextNode(" "), el("span", "rgt-new", t("pluginsExternalNew")));
				list.append(li);
			}
			if (ext.some((x) => x.description)) list.append(el("li", "plg-ext-by", t("pluginsExternalByPlugin")));
			block.append(list, el("p", "", fmt("pluginsExternalNote", p.manifest.name, t(`accessLevel_${g.level}`))));
			// Calls come on its event stream: without « Live stream » it never hears them.
			if (p.manifest.rights && g.rights?.["read.events"] !== true) block.append(el("p", "warn", t("pluginsExternalNoEvents")));
			// Who has the « Query » right on it today (tokens, other plugins).
			const who = whoCanQuery(p.id, data?.plugins ?? [], tokens);
			block.append(el("b", "plg-who-title", t("pluginsWhoTitle")));
			if (!who.length) block.append(el("p", "acc-muted", fmt("pluginsWhoNone", p.manifest.name)));
			else {
				const wl = el("ul", "plg-who");
				for (const w of who) {
					const li = el("li", w.stopped ? "acc-muted" : "", `${w.kind === "token" ? "🔑" : "🧩"} ${w.name} ${t(w.kind === "token" ? "pluginsWhoToken" : "pluginsWhoPlugin")}`);
					if (w.stopped) li.append(el("span", "plg-who-off", ` — ${t("pluginsWhoStopped")}`));
					wl.append(li);
				}
				block.append(wl);
			}
			box.append(block);
		}
		// 3. A new version: what changes.
		const ch = c.changes;
		if (p.state === "changed" || ch.levelFrom || ch.added.length || ch.removed.length) {
			const chg = el("div", "plg-chg");
			chg.append(el("b", "", t("pluginsChangesTitle")));
			if (p.state === "changed") chg.append(el("p", "", t("pluginsChangedWhy")));
			if (ch.levelFrom) chg.append(el("p", "warn", fmt("pluginsLevelRises", t(`accessLevel_${ch.levelFrom}`), t(`accessLevel_${p.manifest.access}`))));
			if (ch.added.length) chg.append(el("p", "warn", fmt(ch.added.length === 1 ? "pluginsNewRightsOne" : "pluginsNewRightsMany", ch.added.length)));
			if (ch.removed.length) chg.append(el("p", "acc-muted", fmt("pluginsRightsDropped", ch.removed.map((k) => t(labelKey(k)) ?? k).join(", "))));
			box.append(chg);
		}
		if (p.pagePortTakenBy) box.append(el("p", "plg-why warn", fmt("pluginsPagePortTaken", p.manifest.page.port, p.pagePortTakenBy.join(", "))));

		// 4. Level and rights.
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
					levelNote: fmt("pluginsLevelNote", t(`accessLevel_${p.manifest.access}`)),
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
		}
		// Other plugins it may query (never ticked by a level).
		const calls = renderCallGroup({
			t,
			choices: callChoices(data?.plugins, c.calls, p.id),
			onChange: (id, on) => {
				c.calls = on ? [...c.calls.filter((x) => x !== id), id] : c.calls.filter((x) => x !== id);
				render();
			},
		});
		if (calls) box.append(calls);

		// 5. Your views.
		const asked = new Set(p.manifest.views ?? []);
		if (asked.size) {
			box.append(el("h4", "", t("pluginsViewsTitle")));
			if (asked.has("read")) box.append(checkLine(t("pluginsViewsReadLong"), c.read, (v) => (c.read = v)));
			if (asked.has("edit")) {
				box.append(checkLine(t("pluginsViewsEditLong"), c.edit !== false, (v) => (c.edit = v ? [] : false)));
				if (c.edit !== false) {
					const sub = el("div", "plg-sub");
					sub.append(checkLine(t("pluginsViewsEditAll"), c.edit === "all", (v) => (c.edit = v ? "all" : [])));
					if (c.edit !== "all") {
						for (const v of views) {
							sub.append(
								checkLine(v.name, Array.isArray(c.edit) && c.edit.includes(v.id), (on) => {
									const set = new Set(Array.isArray(c.edit) ? c.edit : []);
									if (on) set.add(v.id);
									else set.delete(v.id);
									c.edit = [...set];
								}),
							);
						}
					}
					box.append(sub);
				}
			}
			if (asked.has("create")) box.append(checkLine(fmt("pluginsViewsCreateLong", p.manifest.name), c.create, (v) => (c.create = v)));
		}

		// 6. Over the game.
		if (p.manifest.overlay) {
			box.append(el("h4", "", t("pluginsOverlayTitle")));
			const l = checkLine(t("pluginsOverlayShow"), c.overlay, (v) => (c.overlay = v));
			l.append(el("span", "rgt-asked", t("rightsAsked")));
			box.append(l, el("p", "acc-muted", t("pluginsOverlayHelp")));
		}

		// 7. Its page.
		if (p.manifest.page) {
			box.append(el("h4", "", t("pluginsPageTitle")));
			const l = checkLine(t("pluginsPageShow"), c.page, (v) => (c.page = v));
			// Its manifest asks for a page: same « asked » pill as the rights.
			l.append(el("span", "rgt-asked", t("rightsAsked")));
			box.append(l, el("p", "acc-muted", t("pluginsPageHelp")));
			// Also on tablets and phones, through the app (only on top of the page).
			if (c.page) {
				const sub = el("div", "plg-sub");
				const where = el("div", "plg-where");
				where.setAttribute("role", "radiogroup");
				where.setAttribute("aria-label", t("pluginsPageTab"));
				where.append(el("b", "", t("pluginsPageTab")));
				for (const tab of ["own", "settings"]) {
					const line = el("label", "opt-check plg-check");
					const i = el("input");
					i.type = "radio";
					i.name = "plg-page-tab";
					i.checked = c.pageTab === tab;
					i.addEventListener("change", () => (c.pageTab = tab));
					line.append(i, el("span", "", ` ${t(`pluginsPageTab_${tab}`)}`));
					where.append(line);
				}
				sub.append(where);
				sub.append(checkLine(t("pluginsPageLan"), c.pageLan, (v) => (c.pageLan = v)), el("p", "acc-muted", t("pluginsPageLanHelp")));
				box.append(sub);
			}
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
		}

		// 7. File protection.
		box.append(el("p", p.protection === "node" ? "plg-shield" : "acc-warn", p.protection === "node" ? `🛡 ${t("pluginsShieldNode")}` : `⚠ ${t("pluginsShieldNone")}`));

		// 8. Full pilot: its own red box (replaces the browser confirm).
		if (g.level === "pilot_full") {
			const full = el("div", "plg-full");
			full.append(el("p", "", `⚠ ${t("pluginsFullBox")}`), checkLine(t("pluginsFullAck"), c.fullOk === true, (v) => (c.fullOk = v)));
			box.append(full);
		}
		// 9. One warning, next to the trust box (not when only editing rights: trust was given for these files).
		if (c.mode !== "edit") {
			const fin = el("div", "plg-final");
			fin.append(el("p", "", `⚠ ${t("pluginsProgramWarn")}`), checkLine(t("pluginsTrust"), c.trust, (v) => (c.trust = v)));
			box.append(fin);
		}
		const block = enableBlock({ ...c, level: g.level });
		const row = el("div", "lan-row");
		const label = c.mode !== "edit" ? (g.level === "pilot_full" ? t("pluginsEnableFull") : t("pluginsEnableStart")) : p.state === "running" ? t("accessSave") : t("pluginsSaveStart");
		const go = button("acc-primary", label);
		go.disabled = busy || block !== null;
		go.addEventListener("click", enable);
		const cancel = button("", t("accessCancel"));
		cancel.addEventListener("click", () => {
			consent = null;
			notice = "";
			render();
		});
		row.append(go, cancel);
		box.append(row);
		if (block) box.append(el("p", "plg-hint", t(block === "trust" ? "pluginsTrustHint" : "pluginsFullHint")));

		// 10. Technical details, folded.
		const tech = el("details", "plg-tech");
		tech.open = c.techOpen === true;
		tech.addEventListener("toggle", () => (c.techOpen = tech.open));
		tech.append(el("summary", "", t("pluginsTechTitle")));
		const facts = el("dl", "plg-facts");
		const fact = (k, v) => facts.append(el("dt", "", k), el("dd", "", v));
		fact(t("pluginsFolder"), `${data.dir}\\${p.folder ?? p.id}`);
		fact(t("pluginsCommand"), p.command);
		fact(t("pluginsFiles"), fmt("pluginsFilesValue", p.files, `${p.hash.slice(0, 4)}…${p.hash.slice(-4)}`));
		if (p.manifest.page) fact(t("pluginsPage"), p.manifest.page.port === undefined ? t("pluginsPageAuto") : fmt("pluginsPageValue", p.manifest.page.port));
		tech.append(facts, el("p", "acc-muted", t("pluginsGameWarn")));
		box.append(tech);
		return box;
	}

	function render() {
		renderPill();
		if (!dialog.open) return;
		stale = false;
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
				// Sections: needs your attention (always open, on top), enabled, to enable, to fix (folded at the bottom).
				for (const sec of ["attention", "enabled", "todo", "fix"]) {
					const items = data.plugins.filter((p) => listSection(p) === sec);
					if (!items.length) continue;
					if (sec === "attention") items.sort((a, b) => attentionRank(a) - attentionRank(b));
					const list = el("ul", "acc-list");
					list.append(...items.map(renderPlugin));
					const title = fmt({ attention: "pluginsSecAttention", enabled: "pluginsSecEnabled", todo: "pluginsSecTodo", fix: "pluginsSecFix" }[sec], items.length);
					if (sec === "attention") {
						const att = el("section", "plg-att");
						att.append(el("h3", "plg-sec warn", title), list);
						box.append(att);
					} else if (sec === "fix") {
						const fold = el("details", "plg-sec-fold");
						fold.open = fixOpen;
						fold.addEventListener("toggle", () => (fixOpen = fold.open));
						fold.append(el("summary", "plg-sec bad", title), list);
						box.append(fold);
					} else box.append(el("h3", "plg-sec", title), list);
				}
			}
		}
		// General notes: hidden while a plugin is being enabled or a request answered (the panel says it already).
		if (!consent && !ask) {
			const notes = el("div", "lan-note");
			for (const key of ["pluginsNoteProgram", "pluginsNoteNew", "pluginsNoteToken"]) notes.append(el("div", "", t(key)));
			box.append(notes);
		}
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
		if (!busy && !consent && (await load()) && dialog.open && !consent && JSON.stringify([data, logs]) !== before) stale = true;
		if (stale && dialog.open && !consent && !guard.busy()) render();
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
	// « ← » inside a plugin (rights, request) goes back to the plugin list, not to Options.
	dialog.backLabel = () => (consent || ask ? t("backToPlugins") : undefined);
	dialog.backTitle = () => (consent || ask ? t("backToListTitle") : "");
	dialog.goBack = () => {
		if (!consent && !ask) return false;
		consent = null;
		ask = null;
		notice = "";
		render();
		dialog.scrollTop = 0;
		return true;
	};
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
