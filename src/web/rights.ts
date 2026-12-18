// SPDX-License-Identifier: MPL-2.0
import crypto from "node:crypto";
import { DANGEROUS_ACTIONS, PROTECTED_ACTIONS } from "../game/dangerous.js";
import type { AccessLevel, Caller } from "./access.js";

/**
 * Droits d'un appelant (`can`), renvoyés par `GET /api/v1/access/me`. Objet plat, clés `domaine.objet` ; toutes les
 * clés connues sont présentes, `false` compris. Pour l'instant tout est déduit du niveau du jeton : Lecture ⊂ Pilotage ⊂
 * Pilotage complet. Les clients testent un droit dans `can`, jamais le nom du niveau, et ignorent les clés inconnues.
 */
export const READ_RIGHTS = ["read.status", "read.character", "read.ship", "read.game", "read.telemetry", "read.actions", "read.events"] as const;

export type CanValue = boolean | "all" | string[];
export type Can = Record<string, CanValue>;
export type AccessMe = {
	kind: "main" | "mobile" | "external" | "plugin";
	name: string | null;
	plugin: string | null;
	level: AccessLevel | null;
	custom: boolean;
	/** Empreinte courte des droits : change dès qu'ils changent (comparer, au lieu de relire tout `can`). */
	rev: string;
	can: Can;
};

/** Droits réglables un par un (étape 2), en plus d'une clé `actions.<catégorie>` par catégorie du jeu. */
export const CUSTOM_RIGHTS = [...READ_RIGHTS, "actions.unknown", "actions.dangerous", "actions.protected", "morse.send"] as const;
export type RightsMap = Record<string, boolean>;
const SPECIAL_ACTIONS = new Set(["actions.unknown", "actions.dangerous", "actions.protected"]);
/** Clé d'une catégorie d'actions du jeu (`actions.spaceship_power`), hors des trois clés spéciales. */
export const isCategoryRight = (k: string) => /^actions\.[a-z0-9_]{1,64}$/.test(k) && !SPECIAL_ACTIONS.has(k);
export const isCustomRight = (k: string) => (CUSTOM_RIGHTS as readonly string[]).includes(k) || isCategoryRight(k);

/**
 * Droits personnalisés lus dans `settings.json` : booléens seulement, clés inconnues ignorées. Un objet reste un jeton
 * personnalisé même vide (tout refusé) : un fichier abîmé ne rend jamais les droits du niveau.
 */
export function cleanRights(raw: unknown): RightsMap | undefined {
	if (raw === undefined) return undefined;
	// Présent mais pas un objet (fichier abîmé) : personnalisé sans aucun droit, jamais les droits du niveau.
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	const out: RightsMap = {};
	for (const [k, v] of Object.entries(raw)) if (typeof v === "boolean" && isCustomRight(k)) out[k] = v;
	return out;
}

/** Ce droit peut-il être accordé à ce niveau ? (plafond : Lecture ⊂ Pilotage ⊂ Pilotage complet) */
export const rightAllowedAt = (level: AccessLevel, k: string) => (isCategoryRight(k) ? level !== "read" : levelRights(level, [])[k] === true);

/** Rights capped to a level: what is above it becomes `false` (same ceiling as when reading). */
export function capRights(rights: RightsMap, level: AccessLevel): RightsMap {
	return Object.fromEntries(Object.entries(rights).map(([k, v]) => [k, v && rightAllowedAt(level, k)]));
}

/**
 * Droits envoyés par l'API (création, modification d'un jeton, accord d'un plugin) : `null` = retour au niveau ; sinon
 * un objet de booléens sur des droits connus, sans rien accorder au-dessus du niveau (`invalid` sinon, rien n'est
 * plafonné en silence).
 */
export function parseRightsInput(raw: unknown, level: AccessLevel): RightsMap | null | "invalid" {
	if (raw === null) return null;
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "invalid";
	const out: RightsMap = {};
	for (const [k, v] of Object.entries(raw)) {
		if (typeof v !== "boolean" || !isCustomRight(k)) return "invalid";
		if (v && !rightAllowedAt(level, k)) return "invalid";
		out[k] = v;
	}
	return out;
}

/** Ce que donne un niveau (table du dossier de conception, § 2.9) : c'est aussi le plafond d'un jeton personnalisé. */
export function levelRights(level: AccessLevel, categories: readonly string[]): RightsMap {
	const pilot = level !== "read";
	const out: RightsMap = {};
	for (const k of READ_RIGHTS) out[k] = true;
	for (const cat of categories) out[`actions.${cat}`] = pilot;
	out["actions.unknown"] = pilot;
	out["actions.dangerous"] = pilot;
	out["actions.protected"] = level === "pilot_full";
	out["morse.send"] = pilot;
	return out;
}

/**
 * Droits d'un jeton personnalisé : ce qui est coché ET permis par son niveau. Une catégorie sans réglage suit
 * `actions.unknown` (fermée par défaut : un patch du jeu n'élargit pas des droits choisis à la main) ; les actions
 * protégées impliquent les dangereuses.
 */
function customRights(rights: RightsMap, level: AccessLevel, categories: readonly string[]): RightsMap {
	const ceiling = levelRights(level, categories);
	const out: RightsMap = {};
	for (const [k, max] of Object.entries(ceiling)) {
		const wanted = isCategoryRight(k) ? (rights[k] ?? rights["actions.unknown"] ?? false) : (rights[k] ?? false);
		out[k] = max && wanted;
	}
	if (out["actions.protected"]) out["actions.dangerous"] = ceiling["actions.dangerous"];
	return out;
}

/** Ce que l'appelant peut faire, pour les catégories d'actions connues (`categories`, dans n'importe quel ordre). */
export function capabilitiesOf(caller: Caller, categories: readonly string[]): Can {
	const full = caller.kind === "main" || caller.kind === "mobile";
	const token = caller.kind === "external" ? caller.token : undefined;
	const cats = [...new Set(categories)].sort();
	// Lecture et actions : tout pour l'appli (admin, mobile) ; sinon les droits personnalisés du jeton sous le plafond
	// de son niveau, ou son niveau ; rien pour un anonyme.
	const r: RightsMap = full
		? levelRights("pilot_full", cats)
		: token
			? token.rights
				? customRights(token.rights, token.level, cats)
				: levelRights(token.level, cats)
			: Object.fromEntries(Object.keys(levelRights("read", cats)).map((k) => [k, false]));
	const views = full ? { read: true, edit: "all" as const, create: true } : (token?.plugin?.views ?? { read: false, edit: false as const, create: false });

	const can: Can = {};
	for (const key of READ_RIGHTS) can[key] = r[key];
	// Le flux brut de débogage n'est jamais accordé à un jeton : réservé à l'appli elle-même.
	can["read.debug"] = full;
	for (const cat of cats) can[`actions.${cat}`] = r[`actions.${cat}`];
	can["actions.unknown"] = r["actions.unknown"];
	// A paired device set to « never »: no dangerous action at all (only the PC and the Stream Deck).
	const never = caller.kind === "mobile" && caller.dangerous === "never";
	can["actions.dangerous"] = r["actions.dangerous"] && !never;
	can["actions.protected"] = r["actions.protected"] && !never;
	can["morse.send"] = r["morse.send"];
	can["views.read"] = views.read;
	can["views.edit"] = Array.isArray(views.edit) ? [...views.edit] : views.edit;
	can["views.create"] = views.create;
	// Plugins it may query: only those ticked one by one, never from a level (absent = not allowed).
	for (const id of token?.calls ?? []) can[`plugins.${id}`] = true;
	// Jeton principal : PC seulement ; téléphone : réseau local par nature ; plugin : lancé sur le PC, jamais.
	can["net.lan"] = caller.kind === "mobile" || (token !== undefined && !token.plugin && token.lan);
	can.admin = caller.kind === "main";
	return can;
}

export type TriggerCheck = "ok" | "level" | "dangerous_action";

/** A dangerous action from a paired device set to « confirmation »: it needs `confirm: true` in the request. */
export function needsConfirm(caller: Caller, action: string): boolean {
	return caller.kind === "mobile" && caller.dangerous === "confirm" && DANGEROUS_ACTIONS.has(action);
}

/** Answer when the confirmation is missing: the page asks the player, then sends again with `confirm: true`. */
export const confirmRequired = (action: string) => ({ status: 428 as const, json: { error: "confirm_required" as const, action } });

/**
 * Une action du jeu peut-elle partir ? Sa catégorie d'abord (`level` sinon), puis les droits « dangereuses » ou
 * « protégées » pour les actions risquées (`DANGEROUS_ACTIONS`) (`dangerous_action` sinon). Une catégorie absente de `can` suit
 * `actions.unknown`.
 */
export function mayTrigger(can: Can, action: { name: string; category: string }): TriggerCheck {
	if ((can[`actions.${action.category}`] ?? can["actions.unknown"]) !== true) return "level";
	if (PROTECTED_ACTIONS.has(action.name)) return can["actions.protected"] === true ? "ok" : "dangerous_action";
	if (DANGEROUS_ACTIONS.has(action.name)) return can["actions.dangerous"] === true ? "ok" : "dangerous_action";
	return "ok";
}

/** `can` de l'appelant pour la liste d'actions connue, et la vérification d'une action par son nom. */
export function actionRights(caller: Caller, actions: readonly { name: string; category: string }[]): { can: Can; check: (name: string) => TriggerCheck } {
	const can = capabilitiesOf(caller, actions.map((a) => a.category));
	const category = new Map(actions.map((a) => [a.name, a.category]));
	return { can, check: (name) => mayTrigger(can, { name, category: category.get(name) ?? "unknown" }) };
}

/** Qui est l'appelant et ce qu'il peut faire ; jamais la valeur du jeton, son empreinte, son id ni ses dates. */
export function describeCaller(caller: Caller, categories: readonly string[]): AccessMe {
	const token = caller.kind === "external" ? caller.token : undefined;
	const kind: AccessMe["kind"] = token ? (token.plugin ? "plugin" : "external") : caller.kind === "mobile" ? "mobile" : "main";
	const can = capabilitiesOf(caller, categories);
	const level = token?.level ?? null;
	const custom = token?.rights !== undefined;
	const rev = crypto.createHash("sha256").update(JSON.stringify({ level, custom, can })).digest("hex").slice(0, 12);
	return {
		kind,
		name: token?.name ?? null,
		plugin: token?.plugin?.id ?? null,
		level,
		custom,
		rev,
		can,
	};
}
