// SPDX-License-Identifier: MPL-2.0
// Game API passphrase (`authorization: Bearer <passphrase>`, game option « Game Telemetry Passphrase »).
// Pure module: no gRPC here. Shared by the web app and the Stream Deck plugin.

export type Channel = "live" | "ptu" | "other";
export type ChannelMode = "auto" | Channel;

/** `other` is only used when `otherOn`; `lastGood` is the channel of the last success (never a passphrase). */
export type AuthConfig = {
	live?: string;
	ptu?: string;
	other?: string;
	otherOn?: boolean;
	mode: ChannelMode;
	lastGood?: Channel;
};

export type AuthState = "unknown" | "ok" | "refused" | "unreachable";
/** `channel` = what was sent on the last success or refusal (`none` = no header). */
export type AuthStatus = { state: AuthState; channel?: Channel | "none" };

type Candidate = Channel | "none";
/**
 * What a request was sent with: a reply is credited to it, not to whatever is current when the reply arrives
 * (a change or another reply may have moved the order in between).
 */
export type AuthTicket = { readonly gen: number; readonly cand: Candidate };

const CHANNELS: readonly Channel[] = ["live", "ptu", "other"];
const MODES: readonly ChannelMode[] = ["auto", ...CHANNELS];
const VALID = /^[\x21-\x7e]{1,128}$/;

const isChannel = (v: unknown): v is Channel => typeof v === "string" && (CHANNELS as readonly string[]).includes(v);

/** Trimmed passphrase, `undefined` when empty; throws `bad_passphrase` when the game would reject its format. */
export function cleanPassphrase(raw: unknown): string | undefined {
	if (raw === undefined || raw === null) return undefined;
	if (typeof raw !== "string") throw new Error("bad_passphrase");
	const s = raw.trim();
	if (!s) return undefined;
	if (!VALID.test(s) || s.startsWith("-") || s.endsWith("-")) throw new Error("bad_passphrase");
	return s;
}

function tryClean(raw: unknown): string | undefined {
	try {
		return cleanPassphrase(raw);
	} catch {
		return undefined;
	}
}

/** Lenient read of saved settings (`live`, `ptu`…) or Stream Deck global settings (`passLive`, `passPtu`…). */
export function parseAuthConfig(raw: unknown): AuthConfig {
	const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
	const pick = (key: string, sd: string) => (o[key] !== undefined ? o[key] : o[sd]);
	const out: AuthConfig = { mode: "auto" };
	const live = tryClean(pick("live", "passLive"));
	const ptu = tryClean(pick("ptu", "passPtu"));
	const other = tryClean(pick("other", "passOther"));
	if (live) out.live = live;
	if (ptu) out.ptu = ptu;
	if (other) out.other = other;
	if (pick("otherOn", "passOtherOn") === true) out.otherOn = true;
	const mode = pick("mode", "passMode");
	if (typeof mode === "string" && (MODES as readonly string[]).includes(mode)) out.mode = mode as ChannelMode;
	const last = pick("lastChannel", "passLastChannel");
	if (isChannel(last)) out.lastGood = last;
	return out;
}

/** Server name prefix sent by the game (`game.debug.shard_id`): `ptu_` = PTU, `pub_` = LIVE, anything else = other. */
export function channelFromShard(shardId: unknown): Channel | null {
	if (typeof shardId !== "string" || !shardId.trim()) return null;
	const s = shardId.trim().toLowerCase();
	if (s.startsWith("ptu_")) return "ptu";
	if (s.startsWith("pub_")) return "live";
	return "other";
}

/** Which passphrase to send, and what the game said about it. */
export class GameAuth {
	#cfg: AuthConfig = { mode: "auto" };
	#lastGood: Channel | undefined;
	#candidates: Candidate[] = ["none"];
	#index = 0;
	#gen = 0;
	#status: AuthStatus = { state: "unknown" };
	/** Game on another PC: passphrases cross the network in clear text, so never try them one after the other. */
	#remote = false;
	readonly #onChange: ((s: AuthStatus) => void) | undefined;

	constructor(config?: AuthConfig, onChange?: (s: AuthStatus) => void) {
		this.#onChange = onChange;
		if (config) this.set(config);
	}

	/** New settings: state back to `unknown`, start again from the first candidate. */
	set(config: AuthConfig): void {
		const otherOn = config.otherOn === true;
		const mode = config.mode === "other" && !otherOn ? "auto" : config.mode;
		this.#cfg = { ...config, otherOn, mode };
		if (config.lastGood) this.#lastGood = config.lastGood;
		this.#candidates = this.#order();
		this.#index = 0;
		this.#gen++;
		this.#update({ state: "unknown" });
	}

	/** Same settings, state back to `unknown` (the game moved: another game may want another passphrase). */
	restart(): void {
		this.set({ ...this.#cfg, ...(this.#lastGood ? { lastGood: this.#lastGood } : {}) });
	}

	/** Game on another PC or not: Automatic then sends nothing, a chosen channel sends only its passphrase. */
	setRemote(remote: boolean): void {
		if (remote === this.#remote) return;
		this.#remote = remote;
		this.restart();
	}

	remote(): boolean {
		return this.#remote;
	}

	/** Game on another PC in Automatic mode: nothing is sent until the player picks the channel started. */
	needsChannel(): boolean {
		return this.#remote && this.#cfg.mode === "auto";
	}

	/** Booleans only, never the passphrases. */
	config(): { live: boolean; ptu: boolean; other: boolean; otherOn: boolean; mode: ChannelMode } {
		const c = this.#cfg;
		return { live: !!c.live, ptu: !!c.ptu, other: !!c.other, otherOn: c.otherOn === true, mode: c.mode };
	}

	/** Channel of the last success, kept across restarts by the caller. */
	lastGood(): Channel | undefined {
		return this.#lastGood;
	}

	/** `Bearer …` for the current candidate, `undefined` when nothing is sent. */
	header(): string | undefined {
		return this.headerOf(this.ticket());
	}

	/** The current candidate, to send with a request and give back with its reply. */
	ticket(): AuthTicket {
		return { gen: this.#gen, cand: this.#current() };
	}

	/** `Bearer …` for the ticket's candidate, `undefined` when nothing is sent. */
	headerOf(t: AuthTicket): string | undefined {
		const value = t.cand === "none" ? undefined : this.#value(t.cand);
		return value ? `Bearer ${value}` : undefined;
	}

	#stale(t: AuthTicket | undefined): boolean {
		return !!t && (t.gen !== this.#gen || t.cand !== this.#current());
	}

	/** Accepted. A reply to an older candidate is ignored. */
	succeeded(t?: AuthTicket): void {
		if (this.#stale(t)) return;
		const c = this.#current();
		if (c !== "none") this.#lastGood = c;
		this.#update({ state: "ok", channel: c });
	}

	/**
	 * Next candidate; `true` if there is one to try, else state `refused` and back to the first. A refusal of an
	 * older candidate changes nothing and returns `true`: try again with the current one.
	 */
	refused(t?: AuthTicket): boolean {
		if (this.#stale(t)) return true;
		const c = this.#current();
		if (this.#index + 1 < this.#candidates.length) {
			this.#index++;
			return true;
		}
		this.#restart();
		this.#update({ state: "refused", channel: c });
		return false;
	}

	unreachable(t?: AuthTicket): void {
		if (t && t.gen !== this.#gen) return;
		this.#restart();
		this.#update({ state: "unreachable" });
	}

	status(): AuthStatus {
		return { ...this.#status };
	}

	/** Passphrases to scrub from logs. */
	secrets(): string[] {
		return [this.#cfg.live, this.#cfg.ptu, this.#cfg.other].filter((s): s is string => !!s);
	}

	#value(c: Channel): string | undefined {
		if (c === "other" && !this.#cfg.otherOn) return undefined;
		return this.#cfg[c];
	}

	/** Back to the first candidate, with the last accepted channel in front. */
	#restart(): void {
		this.#candidates = this.#order();
		this.#index = 0;
		this.#gen++;
	}

	#current(): Candidate {
		return this.#candidates[this.#index] ?? "none";
	}

	#order(): Candidate[] {
		const mode = this.#cfg.mode;
		if (mode !== "auto") return this.#value(mode) ? [mode] : ["none"];
		if (this.#remote) return ["none"];
		const filled = CHANNELS.filter((c) => this.#value(c));
		if (!filled.length) return ["none"];
		const last = this.#lastGood;
		const ordered = last && filled.includes(last) ? [last, ...filled.filter((c) => c !== last)] : filled;
		return [...ordered, "none"];
	}

	#update(next: AuthStatus): void {
		const prev = this.#status;
		this.#status = next;
		if (prev.state !== next.state || prev.channel !== next.channel) this.#onChange?.(this.status());
	}
}
