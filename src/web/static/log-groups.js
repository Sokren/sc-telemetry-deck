// SPDX-License-Identifier: MPL-2.0
// Call logs (external tokens, plugins): a tool that repeats the same call takes one line with its count, not one line
// per call.

/**
 * Groups identical calls (same request, same answer, same way in), most recent first.
 * @template {{at: string, method: string, path: string, status: number, via?: string, sensitive?: true}} E
 * @param {E[]} entries oldest first, as the app sends them
 * @returns {{last: E, first: string, count: number}[]} `last`: the most recent call; `first`: time of the oldest one
 */
export function groupCalls(entries) {
	const groups = new Map();
	for (const e of [...entries].reverse()) {
		const key = JSON.stringify([e.method, e.path, e.status, e.via ?? "", !!e.sensitive]);
		const g = groups.get(key);
		if (g) {
			g.count++;
			g.first = e.at;
		} else groups.set(key, { last: e, first: e.at, count: 1 });
	}
	return [...groups.values()];
}

/**
 * Appel à signaler (rouge et ⚠) : refusé (401, 403), requête invalide (400) ou erreur de l'appli ou du jeu (5xx).
 * Une réponse normale comme 404 (aucune donnée du jeu) ou 409 (rien à arrêter) reste neutre.
 */
export const isAlert = (status) => status === 400 || status === 401 || status === 403 || status >= 500;

const PLUGIN_CALL = "/api/v1/plugins/{id}/call/{command}";

/**
 * Does this call need the player's attention? `null` when all is well; otherwise its colour and the text that says why.
 * A 404 is a normal answer everywhere (no data from the game) except on a plugin call: that plugin cannot be reached.
 * @param {{path: string, status: number}} e
 * @returns {{level: "bad" | "warn", key: string} | null}
 */
export function attentionOf(e) {
	if (e.status === 404 && e.path === PLUGIN_CALL) return { level: "warn", key: "accessWhyPlugin" };
	if (!isAlert(e.status)) return null;
	return { level: "bad", key: e.status === 400 ? "accessWhyInvalid" : e.status < 500 ? "accessWhyRefused" : "accessWhyError" };
}
