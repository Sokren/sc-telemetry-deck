// SPDX-License-Identifier: MPL-2.0
// Stream Deck: text of the « Game connection » block (English then French, like the other settings).
import type { Lang } from "../catalog/labels.js";
import type { AuthConfig, AuthStatus, Channel } from "./auth.js";

const NAMES: Record<Channel, [string, string]> = { live: ["LIVE", "LIVE"], ptu: ["PTU", "PTU"], other: ["Other", "Autre"] };

/** Colour (`ok`, `warn`, `bad`, `unknown`) and bilingual text of the game connection state. */
export function statusMessage(s: AuthStatus): { cls: StatusClass; text: string } {
	const name = s.channel && s.channel !== "none" ? NAMES[s.channel] : undefined;
	switch (s.state) {
		case "ok":
			return { cls: "ok", text: name ? `● Connected: ${name[0]} / Connecté : ${name[1]}` : "● Connected / Connecté" };
		case "refused":
			return { cls: "bad", text: name ? `● ${name[0]} passphrase refused / Passphrase ${name[1]} refusée` : "● Passphrase refused / Passphrase refusée" };
		case "unreachable":
			return { cls: "warn", text: "● Game unreachable / Jeu injoignable" };
		default:
			return { cls: "unknown", text: "● Waiting for the game / En attente du jeu" };
	}
}

export type StatusClass = "ok" | "warn" | "bad" | "unknown";

/**
 * What every key's settings page shows: the state, whether the full block is unfolded (`open`) and the red
 * explanation when the game refuses. Unfolded on a refusal, and until the game has accepted once (`everOk`).
 */
export function panelMessage(s: AuthStatus, everOk: boolean): { cls: StatusClass; text: string; open: boolean; error: string } {
	const open = s.state === "refused" || (!everOk && s.state !== "ok");
	let error = "";
	if (s.state === "refused") {
		error =
			s.channel === "none"
				? "The game asks for a passphrase: copy it from the game (Options › Game Telemetry Passphrase).\nLe jeu demande une passphrase : copie-la depuis le jeu (Options › Game Telemetry Passphrase)."
				: "The game refuses this passphrase: copy the new one from the game (Options › Game Telemetry Passphrase).\nLe jeu refuse cette passphrase : copie la nouvelle depuis le jeu (Options › Game Telemetry Passphrase).";
	}
	return { ...statusMessage(s), open, error };
}

/** Big text of the Game Connection key: the channel, « ✕ » when refused, « — » unreachable, « … » waiting. */
export function keyFace(s: AuthStatus, lang: Lang): { cls: StatusClass; text: string } {
	const name = s.channel && s.channel !== "none" ? NAMES[s.channel][lang === "fr" ? 1 : 0].toUpperCase() : undefined;
	switch (s.state) {
		case "ok":
			return { cls: "ok", text: name ?? "OK" };
		case "refused":
			return { cls: "bad", text: name ? `${name} ✕` : "✕" };
		case "unreachable":
			return { cls: "warn", text: "—" };
		default:
			return { cls: "unknown", text: "…" };
	}
}

/** Same passphrases, switch and channel mode (the last accepted channel does not count). */
export function sameAuth(a: AuthConfig, b: AuthConfig): boolean {
	const key = (c: AuthConfig) => JSON.stringify([c.live ?? "", c.ptu ?? "", c.other ?? "", c.otherOn === true, c.mode]);
	return key(a) === key(b);
}
