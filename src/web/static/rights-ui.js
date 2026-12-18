// SPDX-License-Identifier: MPL-2.0
// Écran des droits d'un jeton externe ou d'un plugin : choisir un niveau, ou cocher les droits un par un
// (« Personnalisé »). Ce fichier porte la logique (sans DOM) et le rendu partagé par les deux fenêtres.

const LEVELS = ["read", "pilot", "pilot_full"];

/** Groupes de l'écran, dans l'ordre. Les catégories d'actions du jeu absentes d'ici vont dans « news ». */
export const RIGHT_GROUPS = [
	{ id: "read", keys: ["read.status", "read.character", "read.ship", "read.game", "read.telemetry", "read.actions", "read.events"], open: false },
	{
		id: "ship",
		keys: [
			"actions.spaceship_movement",
			"actions.lights_controller",
			"actions.spaceship_power",
			"actions.spaceship_general",
			"actions.spaceship_quantum",
			"actions.spaceship_docking",
			"actions.spaceship_radar",
			"actions.spaceship_target_hailing",
			"actions.spaceship_mining",
		],
		open: true,
	},
	{ id: "character", keys: ["actions.player", "actions.player_emotes", "actions.seat_general", "morse.send"], open: false },
	{ id: "news", keys: ["actions.unknown"], open: false },
	{ id: "sensitive", keys: ["actions.dangerous", "actions.protected"], open: true, danger: true },
];

/** Nom de catégorie que l'appli accepte (`isCategoryRight`) : un autre ferait refuser tout l'enregistrement. */
const validCategory = (c) => /^[a-z0-9_]{1,64}$/.test(c);
const SPECIAL = new Set(["actions.unknown", "actions.dangerous", "actions.protected"]);

/**
 * Groupes avec les catégories qui n'ont pas encore de place : apparues après un patch (`categories`, jeu lancé), ou
 * enregistrées dans les droits d'un jeton (`saved`) alors que le jeu ne les a plus — leur refus reste visible.
 */
export function groupsFor(categories, saved = {}) {
	const placed = new Set(RIGHT_GROUPS.flatMap((g) => g.keys));
	const fromSaved = Object.keys(saved).filter((k) => k.startsWith("actions.") && !SPECIAL.has(k)).map((k) => k.slice(8));
	const extra = [...new Set([...categories, ...fromSaved].filter(validCategory).map((c) => `actions.${c}`))].filter((k) => !placed.has(k)).sort();
	return RIGHT_GROUPS.map((g) => ({ ...g, keys: g.id === "news" ? [...g.keys, ...extra] : [...g.keys] }));
}

/** Plus petit niveau qui accorde ce droit. */
const minLevel = (k) => (k.startsWith("read.") ? "read" : k === "actions.protected" ? "pilot_full" : "pilot");
const atLeast = (level, min) => LEVELS.indexOf(level) >= LEVELS.indexOf(min);

/** Ce que donne un niveau, sur ces cases ; `askable` exclut ce qu'un plugin ne demande pas. */
export function presetRights(level, keys, askable = () => true) {
	return Object.fromEntries(keys.map((k) => [k, atLeast(level, minLevel(k)) && askable(k)]));
}

const allKeys = (rights, keys) => [...new Set([...keys, ...Object.keys(rights)])];

/** Niveau dont ces droits sont exactement le préréglage, sinon « custom ». */
export function detectLevel(rights, keys, askable = () => true) {
	const all = allKeys(rights, keys);
	for (const level of LEVELS) {
		const p = presetRights(level, all, askable);
		if (all.every((k) => (rights[k] === true) === p[k])) return level;
	}
	return "custom";
}

/** Niveaux proposés jusqu'à `maxLevel`, sans ceux qui donneraient exactement les mêmes cases que le précédent. */
export function levelsOffered(keys, ok, maxLevel) {
	const out = [];
	let last = null;
	for (const level of LEVELS.slice(0, LEVELS.indexOf(maxLevel) + 1)) {
		const preset = JSON.stringify(presetRights(level, keys, ok));
		if (preset !== last) out.push(level);
		last = preset;
	}
	return out;
}

/** Plafond enregistré pour des droits personnalisés : le plus petit niveau qui contient ce qui est coché. */
export function ceilingOf(rights) {
	const on = Object.keys(rights).filter((k) => rights[k] === true);
	if (on.includes("actions.protected")) return "pilot_full";
	return on.some((k) => !k.startsWith("read.")) ? "pilot" : "read";
}

/** Coche ou décoche une case, avec les liens que le serveur impose aussi. Renvoie une nouvelle carte. */
export function setRight(rights, key, value) {
	const r = { ...rights, [key]: value };
	if (key === "actions.protected" && value) r["actions.dangerous"] = true;
	if (key === "actions.dangerous" && !value) r["actions.protected"] = false;
	if (key === "morse.send" && value) r["actions.lights_controller"] = true;
	if (key === "actions.lights_controller" && !value) r["morse.send"] = false;
	return r;
}

/** Plugin screen: groups with nothing it may tick are folded together (« not requested »), the others shown. */
export function foldUnasked(groups, ok) {
	return { shown: groups.filter((g) => g.keys.some(ok)), unasked: groups.filter((g) => !g.keys.some(ok)) };
}

/** Avertissements en clair (clés i18n), du plus grave au moins grave. */
export function warningsOf(rights, lan) {
	const w = [];
	if (rights["actions.protected"]) w.push("rightsWarnProtected");
	else if (rights["actions.dangerous"]) w.push("rightsWarnDangerous");
	if (lan) w.push("rightsWarnLan");
	if (!rights["read.status"] && !rights["read.events"]) w.push("rightsWarnBlind");
	return w;
}

/** Ce qu'on envoie à l'API : un niveau seul, ou le plafond avec la carte complète des droits. */
export function bodyFor(rights, keys, askable = () => true) {
	const level = detectLevel(rights, keys, askable);
	if (level !== "custom") return { level, rights: null };
	const all = allKeys(rights, keys);
	return { level: ceilingOf(rights), rights: Object.fromEntries(all.map((k) => [k, rights[k] === true && askable(k)])) };
}

/**
 * Case cochable : demandée (plugin), permise au plus haut niveau proposé, et pour le morse avec les phares aussi
 * cochables (le serveur demande les deux ; sinon le morse paraîtrait accordé sans marcher).
 */
export function canTick(k, maxLevel, askable = () => true) {
	if (!askable(k) || !atLeast(maxLevel, minLevel(k))) return false;
	return k !== "morse.send" || canTick("actions.lights_controller", maxLevel, askable);
}

/** État d'une case de groupe, compté sur ses cases cochables seulement. */
export function groupState(group, rights, ok) {
	const keys = group.keys.filter(ok);
	const n = keys.filter((k) => rights[k] === true).length;
	return { n, total: keys.length, all: keys.length > 0 && n === keys.length };
}

/** Droits enregistrés vus à travers le niveau, comme le serveur les applique (un droit au-dessus est ignoré). */
export function capRights(rights, level) {
	return Object.fromEntries(Object.entries(rights).map(([k, v]) => [k, v === true && atLeast(level, minLevel(k))]));
}

/** Clé i18n du libellé d'un droit : `read.status` → `right_read_status`. */
export const labelKey = (k) => `right_${k.replace(/\./g, "_")}`;
/** Libellé d'un droit ; une catégorie apparue après un patch prend son nom technique rendu lisible. */
const labelOf = (t, k) => t(labelKey(k)) ?? k.replace(/^actions\./, "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** Niveau choisi au clavier (flèches) : il reprend le focus après que la page a été redessinée. */
let focusLevel = null;

const el = (tag, cls, text) => {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text !== undefined) e.textContent = text;
	return e;
};
const checkbox = (checked, disabled) => {
	const i = el("input");
	i.type = "checkbox";
	i.checked = checked;
	i.disabled = disabled;
	return i;
};

/**
 * Rangée des niveaux, groupes repliables et avertissements. L'appelant garde l'état et redessine à chaque `onChange`.
 * @param {object} o
 * @param {(key: string) => string | undefined} o.t
 * @param {{id: string, keys: string[], danger?: boolean}[]} o.groups `groupsFor(…)`
 * @param {Record<string, boolean>} o.rights
 * @param {Record<string, boolean>} o.open groupes dépliés (modifié ici)
 * @param {(rights: Record<string, boolean>) => void} o.onChange
 * @param {string} [o.maxLevel] plus haut niveau proposé (plugin : celui que le manifeste demande)
 * @param {(k: string) => boolean} [o.askable] plugin : seulement ce que le manifeste demande
 * @param {{value: boolean, onChange: (v: boolean) => void}} [o.lan] jeton : case « réseau local » dans Sensible
 * @param {string} [o.levelNote] plugin: note under the levels (replaces the generic one); the caller titles the block
 */
export function renderRights(o) {
	const askable = o.askable ?? (() => true);
	const maxLevel = o.maxLevel ?? "pilot_full";
	// Cochable : demandé (plugin) et permis au plus haut niveau proposé. Sert aussi aux préréglages et à la détection.
	const ok = (k) => canTick(k, maxLevel, askable);
	const keys = o.groups.flatMap((g) => g.keys);
	const level = detectLevel(o.rights, keys, ok);
	const box = el("div", "rgt");

	// A plugin's window has its own « Level » title: not repeated here.
	if (!o.levelNote) box.append(el("div", "rgt-hint", o.t("rightsLevel")));
	const seg = el("div", "rgt-seg");
	seg.setAttribute("role", "radiogroup");
	seg.setAttribute("aria-label", o.t("rightsLevel"));
	// Un niveau qui donnerait les mêmes cases que le précédent n'est pas proposé (il paraîtrait ne rien faire).
	const choices = [...levelsOffered(keys, ok, maxLevel), "custom"];
	const buttons = choices.map((l) => {
		const b = el("button", `rgt-lv rgt-${l}`, l === "custom" ? o.t("rightsCustom") : o.t(`accessLevel_${l}`));
		b.type = "button";
		b.dataset.level = l;
		b.setAttribute("role", "radio");
		b.setAttribute("aria-checked", String(level === l));
		// Un seul arrêt de Tab dans la rangée ; les flèches passent d'un niveau à l'autre.
		b.tabIndex = level === l ? 0 : -1;
		if (l !== "custom") b.title = o.t(`accessLevelDesc_${l}`) ?? "";
		b.addEventListener("click", () => {
			if (l === "custom") {
				for (const g of o.groups) o.open[g.id] = true;
				o.onChange(o.rights);
			} else o.onChange(presetRights(l, keys, ok));
		});
		return b;
	});
	seg.addEventListener("keydown", (e) => {
		const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
		if (!step) return;
		e.preventDefault();
		const from = Math.max(0, choices.indexOf(e.target.dataset?.level ?? level));
		const next = choices[(from + step + choices.length) % choices.length];
		focusLevel = next;
		buttons[choices.indexOf(next)].click();
	});
	seg.append(...buttons);
	// La page est redessinée après chaque choix : on rend le focus au niveau choisi au clavier.
	if (focusLevel) {
		const target = buttons[choices.indexOf(focusLevel)];
		focusLevel = null;
		if (target) {
			target.tabIndex = 0;
			queueMicrotask(() => target.focus());
		}
	}
	box.append(seg, el("div", "rgt-hint", level !== "custom" && o.levelNote ? o.levelNote : o.t(level === "custom" ? "rightsNoteCustom" : "rightsNoteLevel")));

	// Plugin: groups it asks nothing in are folded together, so the screen is not full of greyed rights.
	const { shown, unasked } = o.askable ? foldUnasked(o.groups, ok) : { shown: o.groups, unasked: [] };
	for (const g of shown) {
		const { n, total, all } = groupState(g, o.rights, ok);
		const name = o.t(`rightsGroup_${g.id}`);
		const grp = el("div", `rgt-grp${g.danger ? " rgt-danger" : ""}`);
		const head = el("div", "rgt-head");
		const gcb = checkbox(all, total === 0);
		gcb.indeterminate = n > 0 && !all;
		gcb.setAttribute("aria-label", `${o.t("rightsGroupAll")} : ${name}`);
		gcb.addEventListener("click", (e) => {
			e.stopPropagation();
			let r = o.rights;
			for (const k of g.keys) if (ok(k)) r = setRight(r, k, !all);
			o.onChange(r);
		});
		const toggle = el("span", "rgt-toggle");
		toggle.setAttribute("role", "button");
		toggle.tabIndex = 0;
		toggle.setAttribute("aria-expanded", String(Boolean(o.open[g.id])));
		toggle.append(el("b", "", name), el("span", "rgt-count", `${n} / ${total}`), el("span", "rgt-chev", o.open[g.id] ? "▴" : "▾"));
		head.append(gcb, toggle);
		const flip = () => {
			o.open[g.id] = !o.open[g.id];
			o.onChange(o.rights);
		};
		head.addEventListener("click", flip);
		toggle.addEventListener("keydown", (e) => {
			if (e.key !== "Enter" && e.key !== " ") return;
			e.preventDefault();
			flip();
		});
		grp.append(head);
		if (o.open[g.id]) {
			const body = el("div", "rgt-body");
			for (const k of g.keys) {
				const tick = ok(k);
				const lab = el("label", tick ? "" : "rgt-off");
				const cb = checkbox(o.rights[k] === true, !tick);
				cb.addEventListener("change", () => o.onChange(setRight(o.rights, k, cb.checked)));
				lab.append(cb, el("span", "", ` ${labelOf(o.t, k)}`));
				if (o.askable && askable(k)) lab.append(el("span", "rgt-asked", o.t("rightsAsked")));
				// A plugin's new version asks for it (not asked at the last consent): never ticked by default.
				if (o.isNew?.(k)) lab.append(el("span", "rgt-new", o.t("rightsNew")));
				if (!tick) lab.title = o.t(askable(k) ? "rightsAboveLevel" : "rightsNotAsked") ?? "";
				body.append(lab);
			}
			if (g.id === "sensitive" && o.lan) {
				const lab = el("label");
				const cb = checkbox(o.lan.value, false);
				cb.addEventListener("change", () => o.lan.onChange(cb.checked));
				lab.append(cb, el("span", "", ` ${o.t("accessLan")}`));
				body.append(lab);
			}
			grp.append(body);
		}
		box.append(grp);
	}
	if (unasked.length) {
		const total = unasked.reduce((n, g) => n + g.keys.length, 0);
		const grp = el("div", "rgt-grp rgt-unasked");
		const head = el("div", "rgt-head");
		const toggle = el("span", "rgt-toggle");
		toggle.setAttribute("role", "button");
		toggle.tabIndex = 0;
		toggle.setAttribute("aria-expanded", String(Boolean(o.open._unasked)));
		toggle.append(
			el("b", "", o.t("rightsUnasked").replace("{0}", String(total))),
			el("span", "rgt-count", unasked.map((g) => o.t(`rightsGroup_${g.id}`)).join(", ")),
			el("span", "rgt-chev", o.open._unasked ? "▴" : "▾"),
		);
		head.append(toggle);
		const flip = () => {
			o.open._unasked = !o.open._unasked;
			o.onChange(o.rights);
		};
		head.addEventListener("click", flip);
		toggle.addEventListener("keydown", (e) => {
			if (e.key !== "Enter" && e.key !== " ") return;
			e.preventDefault();
			flip();
		});
		grp.append(head);
		if (o.open._unasked) {
			const body = el("div", "rgt-body");
			for (const g of unasked) {
				for (const k of g.keys) {
					const lab = el("label", "rgt-off");
					lab.append(checkbox(false, true), el("span", "", ` ${labelOf(o.t, k)}`));
					lab.title = o.t("rightsNotAsked") ?? "";
					body.append(lab);
				}
			}
			grp.append(body, el("p", "rgt-hint rgt-unasked-help", o.t("rightsUnaskedHelp")));
		}
		box.append(grp);
	}

	// Plugin: dangerous and protected rights are already in « what it will be able to do ».
	const warns = warningsOf(o.rights, o.lan?.value ?? false).filter((w) => !o.levelNote || (w !== "rightsWarnProtected" && w !== "rightsWarnDangerous"));
	if (warns.length) box.append(el("p", "acc-warn", o.t("rightsWarn").replace("{0}", warns.map((w) => o.t(w)).join(o.t("rightsWarnSep")))));
	return box;
}

/** Commands other tools may call (`external: true` in its plugin.json), with the description the plugin wrote. */
const externalDetails = (manifest) =>
	Object.entries(manifest?.commands ?? {}).flatMap(([name, spec]) => (spec?.external === true ? [{ name, ...(spec.description ? { description: spec.description } : {}) }] : []));

/**
 * Plugins a token (or another plugin) may be allowed to query: accepted, with `external` commands, never `selfId`.
 * Unticked unless its id is in `calls`. Any level: the tick is the player's consent (the plugin's level is only shown).
 */
export function callChoices(plugins, calls, selfId) {
	const ticked = new Set(calls ?? []);
	return (plugins ?? []).flatMap((p) => {
		const details = externalDetails(p.manifest);
		if (!p.grant || p.id === selfId || !details.length) return [];
		const commands = details.map((d) => d.name);
		return [{ id: p.id, name: p.manifest.name, level: p.grant.level, count: commands.length, commands, details, checked: ticked.has(p.id) }];
	});
}

/** `calls` to save: the ticked choices, plus ids not offered right now (a removed plugin keeps its right). */
export function callsToSend(choices, calls) {
	const offered = new Set(choices.map((c) => c.id));
	return [...choices.filter((c) => c.checked).map((c) => c.id), ...(calls ?? []).filter((id) => !offered.has(id))];
}

/**
 * Group « 🔌 Query plugins »: one box per plugin from `callChoices`, never ticked by a level (the rule is said under the
 * title). Absent (null) when no plugin declares `external` commands.
 * @param {object} o
 * @param {(key: string) => string | undefined} o.t
 * @param {ReturnType<typeof callChoices>} o.choices
 * @param {(id: string, on: boolean) => void} o.onChange
 */
export function renderCallGroup(o) {
	if (!o.choices.length) return null;
	const fmt = (key, ...args) => args.reduce((s, a, i) => s.replaceAll(`{${i}}`, a), o.t(key) ?? key);
	/** Text with `{0}` replaced by a bold name. */
	const withName = (key, name) => {
		const span = el("span");
		const [before, after = ""] = (o.t(key) ?? key).split("{0}");
		span.append(document.createTextNode(` ${before}`), el("b", "", name), document.createTextNode(after));
		return span;
	};
	const grp = el("div", "rgt-grp rgt-calls");
	const head = el("div", "rgt-head");
	const on = o.choices.filter((c) => c.checked).length;
	head.append(el("b", "", o.t("rightsCallsTitle")), el("span", "rgt-count", `${on} / ${o.choices.length}`));
	grp.append(head, el("p", "rgt-hint rgt-calls-rule", o.t("rightsCallsHint")));
	const body = el("div", "rgt-calls-body");
	for (const c of o.choices) {
		const level = o.t(`accessLevel_${c.level}`) ?? c.level;
		const row = el("div", "rgt-call");
		const lab = el("label");
		const cb = checkbox(c.checked, false);
		cb.addEventListener("change", () => o.onChange(c.id, cb.checked));
		const badge = el("span", `acc-badge acc-${c.level}`, level);
		badge.setAttribute("aria-label", fmt("rightsCallsLevelAria", level));
		lab.append(cb, withName("rightsCallsQuery", c.name), badge);
		row.append(lab);
		// Its commands, unfolded on demand with the descriptions its plugin wrote (shown as written, quoted).
		const more = el("details", "rgt-call-more");
		const sum = el("summary", "", `${fmt(c.count === 1 ? "rightsCallsCommandsOne" : "rightsCallsCommands", String(c.count), c.commands.join(", "))} · ${o.t("rightsCallsShow")}`);
		more.append(sum);
		const list = el("ul", "rgt-call-list");
		for (const d of c.details) {
			const li = el("li");
			li.append(el("code", "", d.name));
			if (d.description) li.append(document.createTextNode(o.t("pluginsExternalSep") ?? " : "), el("q", "plg-ext-desc", d.description));
			list.append(li);
		}
		if (c.details.some((d) => d.description)) list.append(el("li", "rgt-hint", o.t("pluginsExternalByPlugin")));
		more.append(list);
		row.append(more);
		body.append(row);
	}
	grp.append(body);
	return grp;
}
