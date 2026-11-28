import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Journal, readLines, type AuditEvent, type JournalOptions } from "../../src/web/journal.js";

const NOW = new Date("2026-11-27T20:00:00.000Z");
const dirs: string[] = [];
const journals: Journal[] = [];
afterEach(async () => {
	for (const j of journals.splice(0)) await j.close();
	for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function tmp(): string {
	const d = fs.mkdtempSync(path.join(os.tmpdir(), "sc-journal-"));
	dirs.push(d);
	return d;
}
function open(o: Partial<JournalOptions> = {}): Journal {
	const j = new Journal({ dir: o.dir ?? tmp(), secrets: () => ["ADMINTOKEN123", "MOBILETOKEN456"], now: () => NOW, ...o });
	journals.push(j);
	return j;
}
const read = (j: Journal, f: "audit" | "app") => {
	const p = path.join(j.dir, `${f}.jsonl`);
	return fs.existsSync(p) ? fs.readFileSync(p, "utf-8") : "";
};
const lines = (j: Journal, f: "audit" | "app") => read(j, f).split("\n").filter(Boolean);

describe("journal : format et liste fermée", () => {
	test("écrit une ligne d'historique au format fixé", async () => {
		const j = open();
		j.audit("token_created", "api:admin", { data: { token: "tk_1", level: "pilot" } });
		await j.flush();
		expect(lines(j, "audit")).toEqual(['{"ts":"2026-11-27T20:00:00.000Z","source":"api:admin","event":"token_created","seq":1,"data":{"token":"tk_1","level":"pilot"}}']);
	});

	test("écrit une ligne de diagnostic avec son niveau", async () => {
		const j = open();
		j.diag("warn", "game", "game_lost", "Connexion au jeu perdue / Game connection lost");
		await j.flush();
		expect(lines(j, "app")).toEqual(['{"ts":"2026-11-27T20:00:00.000Z","level":"warn","source":"game","event":"game_lost","msg":"Connexion au jeu perdue / Game connection lost"}']);
	});

});

describe("journal : aucun secret sur le disque (anti-motifs)", () => {
	test("jetons admin / mobile, jetons externes et de plugin, ?t= : effacés avant l'écriture", async () => {
		const j = open();
		const dirty = "ADMINTOKEN123 MOBILETOKEN456 sct_ext_abcdef sct_plg_abcdef http://x/?t=abc&y=1";
		j.audit("app_start", "app", { data: { note: dirty } });
		j.diag("error", "app", "internal", dirty, { more: dirty });
		await j.flush();
		const all = read(j, "audit") + read(j, "app");
		expect(all).not.toMatch(/ADMINTOKEN123|MOBILETOKEN456|sct_(ext|plg)_[A-Za-z0-9_-]+|[?&]t=[^\s"&]+/);
		expect(all).toContain("[secret]");
	});

	test("IP tronquée en /24, seulement sur un refus du réseau local", async () => {
		const j = open();
		j.audit("access_denied", "api:ext:tk_1", { reason: "lan", data: { route: "/api/v1/status", ip: "192.168.1.37" } });
		j.audit("access_denied", "api:ext:tk_2", { reason: "lan", data: { route: "/api/v1/status", ip: "fe80::1" } });
		j.audit("access_denied", "api:ext:tk_3", { reason: "level", data: { route: "/api/v1/status", ip: "192.168.1.37" } });
		await j.flush();
		const [a, b, c] = lines(j, "audit").map((l) => JSON.parse(l));
		expect(a.data.ip).toBe("192.168.1.0/24");
		expect(b.data.ip).toBe("ipv6");
		expect(c.data.ip).toBeUndefined();
	});
});

describe("journal : regroupement", () => {
	test("rafale de refus regroupée : une ligne, puis une ligne « repeat »", async () => {
		const j = open({ burstMs: 60_000 });
		for (let i = 0; i < 1000; i++) j.audit("access_denied", "api:ext:tk_1", { reason: "level", data: { route: "/api/v1/actions/{name}" } });
		await j.close();
		const out = lines(j, "audit").map((l) => JSON.parse(l));
		expect(out).toHaveLength(2);
		expect(out[0].data.repeat).toBeUndefined();
		expect(out[1].data).toEqual({ route: "/api/v1/actions/{name}", repeat: 999 });
		expect(out.map((l) => l.seq)).toEqual([1, 2]);
	});

	test("diagnostic répété regroupé", async () => {
		const j = open();
		for (let i = 0; i < 500; i++) j.diag("warn", "game", "game_lost", "Connexion au jeu perdue / Game connection lost");
		await j.close();
		const out = lines(j, "app").map((l) => JSON.parse(l));
		expect(out).toHaveLength(2);
		expect(out[1].data).toEqual({ repeat: 499 });
	});

	test("refus différents (raison, source, route) : lignes séparées", async () => {
		const j = open();
		j.audit("access_denied", "api:ext:tk_1", { reason: "level", data: { route: "/a" } });
		j.audit("access_denied", "api:ext:tk_1", { reason: "stopped", data: { route: "/a" } });
		j.audit("access_denied", "api:ext:tk_2", { reason: "level", data: { route: "/a" } });
		j.audit("access_denied", "api:ext:tk_1", { reason: "level", data: { route: "/b" } });
		await j.close();
		expect(lines(j, "audit")).toHaveLength(4);
	});
});

describe("journal : fichiers", () => {
	test("rotation de l'historique : 5 fichiers au plus", async () => {
		const j = open({ maxAuditBytes: 400 });
		for (let i = 0; i < 60; i++) j.audit("token_created", "api:admin", { data: { token: `tk_${i}`, level: "read" } });
		await j.flush();
		const files = fs.readdirSync(j.dir).filter((f) => f.startsWith("audit")).sort();
		expect(files).toEqual(["audit.1.jsonl", "audit.2.jsonl", "audit.3.jsonl", "audit.4.jsonl", "audit.jsonl"]);
		for (const f of files) expect(fs.statSync(path.join(j.dir, f)).size).toBeLessThanOrEqual(400);
		// Du plus ancien au plus récent, sans trou dans ce qui reste.
		const seqs = readLines(j.dir, "audit").map((l) => l.seq!);
		expect(seqs.at(-1)).toBe(60);
		expect(seqs).toEqual(seqs.map((_, i) => seqs[0] + i));
	});

	test("rotation du diagnostic : 3 fichiers au plus", async () => {
		const j = open({ maxAppBytes: 300 });
		for (let i = 0; i < 40; i++) j.diag("info", "app", `e${i}`, `message ${i}`);
		await j.flush();
		expect(fs.readdirSync(j.dir).filter((f) => f.startsWith("app")).sort()).toEqual(["app.1.jsonl", "app.2.jsonl", "app.jsonl"]);
	});

	test("diagnostic de plus de 7 jours supprimé au démarrage, historique gardé", () => {
		const dir = tmp();
		for (const f of ["app.jsonl", "app.1.jsonl", "audit.1.jsonl"]) fs.writeFileSync(path.join(dir, f), "{}\n");
		const old = new Date(NOW.getTime() - 8 * 86_400_000);
		for (const f of ["app.1.jsonl", "audit.1.jsonl"]) fs.utimesSync(path.join(dir, f), old, old);
		open({ dir });
		expect(fs.readdirSync(dir).sort()).toEqual(["app.jsonl", "audit.1.jsonl"]);
	});

	test("seq reprend après un redémarrage", async () => {
		const dir = tmp();
		const a = open({ dir });
		a.audit("app_start", "app");
		a.audit("app_stop", "app");
		await a.close();
		const b = open({ dir });
		b.audit("app_start", "app");
		await b.flush();
		expect(readLines(dir, "audit").map((l) => l.seq)).toEqual([1, 2, 3]);
	});

	test("échec d'écriture : l'appli continue, un seul signalement", async () => {
		const file = path.join(tmp(), "pas-un-dossier");
		fs.writeFileSync(file, "x");
		const failures: Error[] = [];
		const j = open({ dir: file, onFailure: (e) => failures.push(e) });
		for (let i = 0; i < 20; i++) j.audit("app_start", "app");
		await j.flush();
		j.diag("error", "app", "x", "y");
		await j.flush();
		expect(j.failed).toBe(true);
		expect(failures).toHaveLength(1);
	});

	test("file bornée : lignes en trop comptées, puis signalées", async () => {
		const j = open({ maxQueue: 10 });
		for (let i = 0; i < 50; i++) j.audit("token_created", "api:admin", { data: { token: `tk_${i}`, level: "read" } });
		await j.flush();
		expect(lines(j, "audit").length).toBeLessThanOrEqual(11);
		const warn = lines(j, "app").map((l) => JSON.parse(l)).find((l) => l.event === "journal_overflow");
		expect(warn?.level).toBe("warn");
		expect(warn?.msg).toBe("Log saturated: lines lost");
		expect(warn?.data.dropped).toBeGreaterThanOrEqual(39);
	});
});

describe("journal : corrections de la relecture", () => {
	test("un client qui insiste des heures : la fenêtre de regroupement s'allonge, peu de lignes", async () => {
		vi.useFakeTimers();
		try {
			const j = open({ burstMs: 60_000 });
			for (let s = 0; s < 3 * 3600; s++) {
				j.audit("access_denied", "app", { reason: "unauthorized", data: { route: "/api/v1/status" } });
				vi.advanceTimersByTime(1000);
			}
			await j.close();
			const out = lines(j, "audit").map((l) => JSON.parse(l));
			expect(out.length).toBeLessThanOrEqual(12);
			// Chaque appel compté une fois : la première ligne, puis les répétitions.
			expect(1 + out.reduce((n, l) => n + (l.data.repeat ?? 0), 0)).toBe(3 * 3600);
		} finally {
			vi.useRealTimers();
		}
	});

	test("rafale d'actions dangereuses regroupée par source et action", async () => {
		const j = open();
		for (let i = 0; i < 1000; i++) j.audit("dangerous_action", "api:mobile", { data: { action: "v_eject", status: 200 } });
		j.audit("dangerous_action", "api:mobile", { data: { action: "v_self_destruct", status: 200 } });
		await j.close();
		expect(lines(j, "audit")).toHaveLength(3);
	});

	test("lignes d'historique perdues (file pleine) : un trou dans seq", async () => {
		const j = open({ maxQueue: 10 });
		for (let i = 0; i < 50; i++) j.audit("token_created", "api:admin", { data: { token: `tk_${i}`, level: "read" } });
		await j.flush();
		j.audit("app_stop", "app");
		await j.flush();
		// La ligne suivante porte le numéro 51 : le trou montre les lignes perdues.
		const seqs = lines(j, "audit").map((l) => JSON.parse(l).seq);
		expect(seqs.at(-1)).toBe(51);
		expect(seqs.length).toBeLessThan(51);
	});

	test("rotation gênée (fichier verrouillé, ici un dossier) : le journal continue", async () => {
		const dir = tmp();
		fs.mkdirSync(path.join(dir, "audit.4.jsonl"));
		const j = open({ dir, maxAuditBytes: 300 });
		for (let i = 0; i < 40; i++) j.audit("token_created", "api:admin", { data: { token: `tk_${i}`, level: "read" } });
		await j.flush();
		expect(j.failed).toBe(false);
		expect(readLines(dir, "audit").at(-1)?.seq).toBe(40);
	});

	test("mauvaise ligne (événement inconnu, données non plates) : jamais d'exception, signalée une fois", async () => {
		const j = open();
		expect(() => j.audit("x" as AuditEvent, "app")).not.toThrow();
		expect(() => j.audit("app_start", "app", { data: { v: { a: 1 } as unknown as string } })).not.toThrow();
		await j.flush();
		expect(read(j, "audit")).toBe("");
		const bad = lines(j, "app").map((l) => JSON.parse(l)).filter((l) => l.event === "journal_bad_line");
		expect(bad).toHaveLength(1);
		expect(bad[0].msg).toBe("Log line refused (bug)");
		expect(bad[0].data?.repeat).toBeUndefined();
	});
});

describe("journal: small review defects", () => {
	test("clear while a line arrives: the line written after the request stays", async () => {
		const j = open();
		j.audit("token_created", "api:admin", { data: { token: "avant", level: "read" } });
		const cleared = j.clear();
		j.audit("token_created", "api:admin", { data: { token: "apres", level: "read" } });
		await cleared;
		await j.flush();
		expect(lines(j, "audit").map((l) => JSON.parse(l).data.token)).toEqual(["apres"]);
	});

	test("after close nothing is written (no line, no grouping)", async () => {
		const j = open();
		await j.close();
		j.audit("token_created", "api:admin", { data: { token: "tard", level: "read" } });
		j.diag("warn", "app", "late", "Tard / Late");
		await j.flush();
		expect(read(j, "audit") + read(j, "app")).toBe("");
	});

	test("line cut at the end of the file (disk full): the next line stays readable", async () => {
		const dir = tmp();
		fs.writeFileSync(path.join(dir, "audit.jsonl"), '{"ts":"2026-11-27T19:00:00.000Z","source":"app","event":"app_start","seq":1}\n{"ts":"2026-11-27T19:00:01');
		const j = open({ dir });
		j.audit("token_created", "api:admin", { data: { token: "suite", level: "read" } });
		await j.flush();
		expect(readLines(dir, "audit").map((l) => l.event)).toEqual(["app_start", "token_created"]);
	});
});
