// SPDX-License-Identifier: MPL-2.0
// Journaux sur disque de l'appli web : historique des gestes (audit.jsonl) et diagnostic (app.jsonl).
// Un seul point d'écriture : liste fermée d'événements, données plates, secrets effacés sur la ligne déjà
// sérialisée, rafales regroupées, écriture asynchrone dans une file bornée, rotation par taille. Un échec
// d'écriture ne fait jamais tomber l'appli : il est signalé une fois, puis le journal se tait.
import fs from "node:fs";
import fsp from "node:fs/promises";
import net from "node:net";
import path from "node:path";

export const AUDIT_EVENTS = [
	"app_start",
	"app_stop",
	"token_created",
	"token_renewed",
	"token_revoked",
	"token_level_changed",
	"token_paused",
	"lan_enabled",
	"lan_disabled",
	"lan_https_on",
	"lan_https_off",
	"lan_http_on",
	"lan_http_off",
	"mobile_token_renewed",
	"device_paired",
	"device_removed",
	"plugin_enabled",
	"plugin_disabled",
	"plugin_rights_changed",
	"plugin_rights_requested",
	"plugin_rights_refused",
	"plugin_started",
	"plugin_stopped",
	"plugin_crashed",
	"plugin_called",
	"dangerous_action",
	"access_denied",
	"logs_cleared",
	"logs_exported",
	"game_passphrase_changed",
	"game_address_changed",
	"schema_applied",
	"schema_reverted",
] as const;
export type AuditEvent = (typeof AUDIT_EVENTS)[number];
export type DiagLevel = "error" | "warn" | "info";
export type LogSource = "app" | "game" | "api:admin" | "api:mobile" | `api:ext:${string}` | `plugin:${string}`;
export type LogData = Record<string, string | number | boolean>;
export type LogFile = "audit" | "app";
export type LogLine = {
	ts: string;
	level?: DiagLevel;
	source: LogSource;
	event: string;
	seq?: number;
	reason?: string;
	msg?: string;
	data?: LogData;
};

export type JournalOptions = {
	dir: string;
	/** Secrets du moment (jeton admin, jeton mobile) : jamais écrits. */
	secrets: () => string[];
	now?: () => Date;
	/** Lignes en attente au plus (défaut 1 000) ; au-delà, comptées puis signalées. */
	maxQueue?: number;
	/** Fenêtre de regroupement des répétitions (défaut 60 s). */
	burstMs?: number;
	maxAuditBytes?: number;
	maxAppBytes?: number;
	/** Premier échec d'écriture (une seule fois). */
	onFailure?: (err: Error) => void;
};

/** Ce que l'appli utilise : `Journal` réel, ou `NULL_JOURNAL` (tests, appli sans dossier). */
export interface JournalLike {
	readonly dir: string;
	readonly failed: boolean;
	audit(event: AuditEvent, source: LogSource, extra?: { reason?: string; data?: LogData }): void;
	diag(level: DiagLevel, source: LogSource, event: string, msg: string, data?: LogData): void;
	flush(): Promise<void>;
	close(): Promise<void>;
	/** Fichiers du dossier (courants et anciens), avec leur taille. */
	files(): { name: string; bytes: number }[];
	/** Vide les deux journaux (la suite des numéros continue). */
	clear(): Promise<void>;
}

export const NULL_JOURNAL: JournalLike = {
	dir: "",
	failed: false,
	audit() {},
	diag() {},
	flush: async () => {},
	close: async () => {},
	files: () => [],
	clear: async () => {},
};

/** Taille maximale des journaux : historique 1 Mo × 5 + diagnostic 2 Mo × 3. */
export const MAX_LOG_BYTES = 5 * 1_048_576 + 3 * 2_097_152;
const LOG_FILE = /^(audit|app)(\.\d+)?\.jsonl$/;

const FILES: Record<LogFile, { keep: number }> = { audit: { keep: 5 }, app: { keep: 3 } };
const APP_MAX_AGE_MS = 7 * 86_400_000;
const fileName = (f: LogFile, i: number) => (i === 0 ? `${f}.jsonl` : `${f}.${i}.jsonl`);

/** Efface les secrets d'une ligne déjà sérialisée : jetons du moment, jetons externes / de plugin, `?t=`. */
export function scrub(text: string, secrets: string[]): string {
	let out = text;
	for (const s of secrets) if (s && s.length >= 8) out = out.split(s).join("[secret]");
	return out.replace(/sct_(ext|plg|dev)_[A-Za-z0-9_-]+/g, "[secret]").replace(/[?&](t|pair)=[^\s"&]+/g, "[secret]");
}

/** IPv4 → réseau /24 (`192.168.1.0/24`) ; IPv6 → `ipv6` (jamais l'adresse d'un appareil). */
export function truncateIp(ip: string): string {
	const v4 = ip.replace(/^::ffff:/, "");
	if (net.isIPv4(v4)) return `${v4.split(".").slice(0, 3).join(".")}.0/24`;
	return "ipv6";
}

/** Lignes d'un journal, du plus ancien fichier au plus récent ; lignes illisibles ignorées. */
export function readLines(dir: string, file: LogFile): LogLine[] {
	const out: LogLine[] = [];
	for (let i = FILES[file].keep - 1; i >= 0; i--) {
		let text: string;
		try {
			text = fs.readFileSync(path.join(dir, fileName(file, i)), "utf-8");
		} catch {
			continue;
		}
		for (const line of text.split("\n")) {
			if (!line.trim()) continue;
			try {
				out.push(JSON.parse(line) as LogLine);
			} catch {
				/* ligne coupée (arrêt brutal) : ignorée */
			}
		}
	}
	return out;
}

type Group = { line: LogLine; file: LogFile; count: number; timer: ReturnType<typeof setTimeout> | undefined; window: number };
/** Fenêtre de regroupement la plus longue (elle double tant que les répétitions continuent). */
const MAX_BURST_MS = 3_600_000;

export class Journal implements JournalLike {
	readonly dir: string;
	#failed = false;
	readonly #o: JournalOptions;
	readonly #now: () => Date;
	readonly #max: Record<LogFile, number>;
	readonly #size: Record<LogFile, number> = { audit: 0, app: 0 };
	/** Lines to write, in order; "clear" takes its turn here so it never erases a line that arrived after the request. */
	readonly #queue: ({ file: LogFile; line: LogLine } | { clear: () => void })[] = [];
	#closed = false;
	readonly #groups = new Map<string, Group>();
	#seq = 0;
	#dropped = 0;
	#badReported = false;
	#draining: Promise<void> | undefined;

	constructor(o: JournalOptions) {
		this.#o = o;
		this.dir = o.dir;
		this.#now = o.now ?? (() => new Date());
		this.#max = { audit: o.maxAuditBytes ?? 1_048_576, app: o.maxAppBytes ?? 2_097_152 };
		try {
			fs.mkdirSync(o.dir, { recursive: true });
			for (const f of ["audit", "app"] as const) {
				try {
					const file = path.join(o.dir, fileName(f, 0));
					this.#size[f] = fs.statSync(file).size;
					// Line cut at the end of the file (disk full, hard stop): finish it so the next line stays readable.
					if (this.#size[f] > 0 && !endsWithNewline(file, this.#size[f])) {
						fs.appendFileSync(file, "\n");
						this.#size[f] += 1;
					}
				} catch {
					this.#size[f] = 0;
				}
			}
			this.#seq = readLines(o.dir, "audit").reduce((m, l) => Math.max(m, l.seq ?? 0), 0);
			this.#removeOldApp();
		} catch (e) {
			this.#fail(e);
		}
	}

	get failed(): boolean {
		return this.#failed;
	}

	audit(event: AuditEvent, source: LogSource, extra: { reason?: string; data?: LogData } = {}): void {
		// Jamais d'exception vers l'appli (requête, sortie d'un plugin) : une mauvaise ligne est signalée une fois.
		try {
			if (!(AUDIT_EVENTS as readonly string[]).includes(event)) throw new Error(`unknown audit event: ${event}`);
			const data = this.#data(extra.data, event === "access_denied" && (extra.reason === "lan" || extra.reason === "lan_disabled"));
			const line: LogLine = { ts: "", source, event, ...(extra.reason ? { reason: extra.reason } : {}), ...(data ? { data } : {}) };
			// Ce qui peut arriver en rafale est regroupé : refus (un appareil qui insiste) par source, raison et route ;
			// actions dangereuses par source et action (une boucle ne chasse pas le reste de l'historique).
			if (event === "access_denied") this.#grouped(`a|${source}|${extra.reason ?? ""}|${String(data?.route ?? "")}`, "audit", line);
			else if (event === "dangerous_action") this.#grouped(`x|${source}|${String(data?.action ?? "")}`, "audit", line);
			else this.#enqueue("audit", line);
		} catch {
			this.#bad();
		}
	}

	diag(level: DiagLevel, source: LogSource, event: string, msg: string, data?: LogData): void {
		try {
			const flat = this.#data(data, false);
			this.#grouped(`d|${level}|${source}|${event}|${msg}|${JSON.stringify(flat ?? {})}`, "app", { ts: "", level, source, event, msg, ...(flat ? { data: flat } : {}) });
		} catch {
			this.#bad();
		}
	}

	#bad(): void {
		if (this.#badReported) return;
		this.#badReported = true;
		this.#enqueue("app", { ts: "", level: "warn", source: "app", event: "journal_bad_line", msg: "Log line refused (bug)" });
	}

	async flush(): Promise<void> {
		while (this.#draining) await this.#draining;
	}

	async close(): Promise<void> {
		for (const [key, g] of this.#groups) {
			clearTimeout(g.timer);
			this.#groups.delete(key);
			if (g.count > 0) this.#enqueue(g.file, { ...g.line, data: { ...(g.line.data ?? {}), repeat: g.count } });
		}
		// Nothing after close (a late request or plugin never writes to a closed journal).
		this.#closed = true;
		await this.flush();
	}

	files(): { name: string; bytes: number }[] {
		try {
			return fs
				.readdirSync(this.dir)
				.filter((f) => LOG_FILE.test(f))
				.sort()
				.map((name) => ({ name, bytes: fs.statSync(path.join(this.dir, name)).size }));
		} catch {
			return [];
		}
	}

	async clear(): Promise<void> {
		for (const g of this.#groups.values()) clearTimeout(g.timer);
		this.#groups.clear();
		if (this.#failed) return this.#removeAll();
		// In its place in the queue: what came before is erased, what comes after stays.
		await new Promise<void>((clear) => {
			this.#queue.push({ clear });
			this.#startDrain();
		});
	}

	async #removeAll(): Promise<void> {
		for (const f of this.files()) await fsp.rm(path.join(this.dir, f.name), { force: true });
		this.#size.audit = 0;
		this.#size.app = 0;
	}

	#data(data: LogData | undefined, keepIp: boolean): LogData | undefined {
		if (!data) return undefined;
		const out: LogData = {};
		for (const [k, v] of Object.entries(data)) {
			if (typeof v !== "string" && typeof v !== "number" && typeof v !== "boolean") throw new Error("flat data only");
			if (k === "ip") {
				if (keepIp && typeof v === "string") out.ip = truncateIp(v);
				continue;
			}
			out[k] = v;
		}
		return Object.keys(out).length ? out : undefined;
	}

	#grouped(key: string, file: LogFile, line: LogLine): void {
		if (this.#closed) return;
		const g = this.#groups.get(key);
		if (g) {
			g.count++;
			return;
		}
		this.#enqueue(file, line);
		this.#arm(key, { line, file, count: 0, timer: undefined, window: this.#o.burstMs ?? 60_000 });
	}

	#arm(key: string, g: Group): void {
		g.timer = setTimeout(() => this.#tick(key), g.window);
		g.timer.unref?.();
		this.#groups.set(key, g);
	}

	/**
	 * Fin d'une fenêtre : rien de neuf → le groupe s'arrête ; sinon une ligne « repeat », et une fenêtre deux fois plus
	 * longue (1 h au plus) : un appareil qui insiste des heures écrit quelques lignes, pas deux par minute.
	 */
	#tick(key: string): void {
		const g = this.#groups.get(key);
		if (!g) return;
		if (g.count === 0) {
			this.#groups.delete(key);
			return;
		}
		this.#enqueue(g.file, { ...g.line, data: { ...(g.line.data ?? {}), repeat: g.count } });
		g.count = 0;
		g.window = Math.min(g.window * 2, MAX_BURST_MS);
		this.#arm(key, g);
	}

	#enqueue(file: LogFile, line: LogLine): void {
		if (this.#failed || this.#closed) return;
		// Numéro donné à l'entrée dans la file : une ligne d'historique perdue (file pleine) laisse un trou visible.
		if (file === "audit") line = { ...line, seq: ++this.#seq };
		if (this.#queue.length >= (this.#o.maxQueue ?? 1000)) {
			this.#dropped++;
			return;
		}
		this.#queue.push({ file, line: { ...line, ts: this.#now().toISOString() } });
		this.#startDrain();
	}

	#startDrain(): void {
		this.#draining ??= this.#drain().finally(() => {
			this.#draining = undefined;
		});
	}

	async #drain(): Promise<void> {
		for (;;) {
			const item = this.#queue.shift();
			if (!item) {
				if (this.#dropped === 0 || this.#failed) return;
				const dropped = this.#dropped;
				this.#dropped = 0;
				this.#queue.push({
					file: "app",
					line: { ts: this.#now().toISOString(), level: "warn", source: "app", event: "journal_overflow", msg: "Log saturated: lines lost", data: { dropped } },
				});
				continue;
			}
			if ("clear" in item) {
				try {
					await this.#removeAll();
				} finally {
					item.clear();
				}
				continue;
			}
			if (this.#failed) {
				this.#queue.length = 0;
				return;
			}
			try {
				await this.#write(item.file, item.line);
			} catch (e) {
				this.#fail(e);
			}
		}
	}

	async #write(file: LogFile, line: LogLine): Promise<void> {
		// Ordre des champs fixé : ts, level, source, event, seq, reason, msg, data.
		const ordered = {
			ts: line.ts,
			...(line.level ? { level: line.level } : {}),
			source: line.source,
			event: line.event,
			...(line.seq !== undefined ? { seq: line.seq } : {}),
			...(line.reason ? { reason: line.reason } : {}),
			...(line.msg !== undefined ? { msg: line.msg } : {}),
			...(line.data ? { data: line.data } : {}),
		};
		const text = `${scrub(JSON.stringify(ordered), this.#o.secrets())}\n`;
		const bytes = Buffer.byteLength(text);
		if (this.#size[file] > 0 && this.#size[file] + bytes > this.#max[file]) await this.#rotate(file);
		await fsp.appendFile(path.join(this.dir, fileName(file, 0)), text);
		this.#size[file] += bytes;
	}

	async #rotate(file: LogFile): Promise<void> {
		// Rotation gênée (antivirus ou indexeur qui tient un fichier) : pas une panne, le journal continue ; seul un
		// échec d'écriture arrête le journal.
		const keep = FILES[file].keep;
		try {
			await fsp.rm(path.join(this.dir, fileName(file, keep - 1)), { force: true });
		} catch {
			/* fichier tenu : on décale quand même ce qui peut l'être */
		}
		for (let i = keep - 2; i >= 0; i--) {
			try {
				await fsp.rename(path.join(this.dir, fileName(file, i)), path.join(this.dir, fileName(file, i + 1)));
			} catch {
				/* fichier absent ou tenu : rien à décaler */
			}
		}
		this.#size[file] = 0;
		if (file === "app") {
			try {
				this.#removeOldApp();
			} catch {
				/* idem */
			}
		}
	}

	#removeOldApp(): void {
		const limit = this.#now().getTime() - APP_MAX_AGE_MS;
		for (const f of fs.readdirSync(this.dir)) {
			if (!/^app(\.\d+)?\.jsonl$/.test(f)) continue;
			const p = path.join(this.dir, f);
			if (fs.statSync(p).mtimeMs < limit) {
				fs.rmSync(p, { force: true });
				if (f === fileName("app", 0)) this.#size.app = 0;
			}
		}
	}

	#fail(e: unknown): void {
		if (this.#failed) return;
		this.#failed = true;
		this.#queue.length = 0;
		for (const g of this.#groups.values()) clearTimeout(g.timer);
		this.#groups.clear();
		this.#o.onFailure?.(e instanceof Error ? e : new Error(String(e)));
	}
}

/** Does the file end with a newline? (reads the last byte only) */
function endsWithNewline(file: string, size: number): boolean {
	const fd = fs.openSync(file, "r");
	try {
		const b = Buffer.alloc(1);
		fs.readSync(fd, b, 0, 1, size - 1);
		return b[0] === 0x0a;
	} finally {
		fs.closeSync(fd);
	}
}
