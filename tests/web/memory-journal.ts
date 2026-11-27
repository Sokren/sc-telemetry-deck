import type { AuditEvent, DiagLevel, JournalLike, LogData, LogSource } from "../../src/web/journal.js";

/** Journal de test : garde les appels en mémoire, sans fichier. */
export class MemoryJournal implements JournalLike {
	readonly dir = "";
	readonly failed = false;
	readonly audits: { event: AuditEvent; source: LogSource; reason?: string; data?: LogData }[] = [];
	readonly diags: { level: DiagLevel; source: LogSource; event: string; msg: string; data?: LogData }[] = [];
	audit(event: AuditEvent, source: LogSource, extra: { reason?: string; data?: LogData } = {}): void {
		this.audits.push({ event, source, ...(extra.reason ? { reason: extra.reason } : {}), ...(extra.data ? { data: extra.data } : {}) });
	}
	diag(level: DiagLevel, source: LogSource, event: string, msg: string, data?: LogData): void {
		this.diags.push({ level, source, event, msg, ...(data ? { data } : {}) });
	}
	flush = async () => {};
	close = async () => {};
	files = () => [];
	clear = async () => {};
}
