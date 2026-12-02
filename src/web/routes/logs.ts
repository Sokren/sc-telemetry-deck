// SPDX-License-Identifier: MPL-2.0
// Journaux sur disque vus depuis la page : état, dossier, aperçu, export pour le support, vider.
// Jeton admin seulement, depuis le PC. L'export repasse le même nettoyage qu'à l'écriture et retire l'IP.
import fs from "node:fs";
import type { IncomingMessage } from "node:http";
import path from "node:path";
import { sourceOf, type Route } from "../http.js";
import { MAX_LOG_BYTES, readLines, scrub, type JournalLike, type LogLine } from "../journal.js";
import { zip } from "../zip.js";

const pcOnly = { status: 403, json: { error: "forbidden", reason: "pc_only" } } as const;

/** Ligne sans adresse IP (jamais dans l'aperçu ni dans l'export). */
function withoutIp(line: LogLine): LogLine {
	if (!line.data || !("ip" in line.data)) return line;
	const { ip: _ip, ...data } = line.data;
	const { data: _d, ...rest } = line;
	return Object.keys(data).length ? { ...rest, data } : rest;
}

export function logsRoutes(deps: {
	journal: JournalLike;
	isLocal: (req: IncomingMessage) => boolean;
	openFolder: (dir: string) => void;
	/** Secrets du moment, effacés une seconde fois à l'export. */
	secrets: () => string[];
	/** Contexte joint à l'export (versions, réglages sans secret). */
	info: () => Record<string, unknown>;
}): Route[] {
	const { journal } = deps;
	return [
		{
			method: "GET",
			path: "/api/v1/logs",
			handle: async ({ req }) => {
				if (!deps.isLocal(req)) return pcOnly;
				const files = journal.files();
				return {
					status: 200,
					json: { dir: journal.dir, files, totalBytes: files.reduce((n, f) => n + f.bytes, 0), maxBytes: MAX_LOG_BYTES, failed: journal.failed },
				};
			},
		},
		{
			method: "POST",
			path: "/api/v1/logs/open-folder",
			handle: async ({ req }) => {
				if (!deps.isLocal(req)) return pcOnly;
				deps.openFolder(journal.dir);
				return { status: 204 };
			},
		},
		{
			method: "GET",
			path: "/api/v1/logs/preview",
			handle: async ({ req, query }) => {
				if (!deps.isLocal(req)) return pcOnly;
				const asked = Number(query.get("limit") ?? 200);
				const limit = Number.isInteger(asked) && asked >= 1 && asked <= 500 ? asked : 200;
				await journal.flush();
				// Tri stable par heure, du plus récent au plus ancien (à heure égale, la ligne écrite après d'abord).
				const all = [...readLines(journal.dir, "audit"), ...readLines(journal.dir, "app")].map((l, i) => ({ l, i }));
				all.sort((a, b) => (a.l.ts === b.l.ts ? b.i - a.i : a.l.ts < b.l.ts ? 1 : -1));
				return { status: 200, json: { entries: all.slice(0, limit).map(({ l }) => withoutIp(l)) } };
			},
		},
		{
			method: "GET",
			path: "/api/v1/logs/export",
			handle: async ({ req, caller }) => {
				if (!deps.isLocal(req)) return pcOnly;
				await journal.flush();
				const files = journal.files().map(({ name }) => {
					const text = fs.readFileSync(path.join(journal.dir, name), "utf-8");
					const lines = text.split("\n").flatMap((raw) => {
						if (!raw.trim()) return [];
						try {
							return [JSON.stringify(withoutIp(JSON.parse(raw) as LogLine))];
						} catch {
							return [];
						}
					});
					return { name, data: Buffer.from(scrub(lines.map((l) => `${l}\n`).join(""), deps.secrets())) };
				});
				files.push({ name: "info.json", data: Buffer.from(scrub(JSON.stringify(deps.info(), null, 2), deps.secrets())) });
				journal.audit("logs_exported", sourceOf(caller), { data: { files: files.length } });
				return { status: 200, data: zip(files), contentType: "application/zip" };
			},
		},
		{
			method: "DELETE",
			path: "/api/v1/logs",
			handle: async ({ req, caller }) => {
				if (!deps.isLocal(req)) return pcOnly;
				await journal.clear();
				journal.audit("logs_cleared", sourceOf(caller));
				return { status: 204 };
			},
		},
	];
}
