// SPDX-License-Identifier: MPL-2.0
// What a game schema scan found, as lines for the « Scan the game » window and as a pre-filled GitHub issue.
// Pure module (no DOM), tested in tests/web/schema-report.test.ts. The issue holds field names only, never a path
// of the player's PC, and is always in English (one place for every player).

const REPO = "https://github.com/Sokren/sc-telemetry-deck";
/** GitHub refuses very long « new issue » links: keep the whole link under this. */
const MAX_URL = 6000;

const sectionOf = (path) => path.split(".")[0];

/** Lines of a diff, section by section (`actor`, `vehicle`…): added, removed, then changed paths. */
function bySection(diff) {
	const groups = new Map();
	const add = (path, line) => {
		const key = sectionOf(path);
		if (!groups.has(key)) groups.set(key, []);
		groups.get(key).push(line);
	};
	for (const p of diff.added ?? []) add(p, { kind: "add", path: p });
	for (const p of diff.removed ?? []) add(p, { kind: "del", path: p });
	for (const c of diff.changed ?? []) add(c.path, { kind: "chg", path: c.path, change: c });
	return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

/** « 2 more values », « type changed »… with the texts of `t` (keys schemaMoreValues…). */
function changeText(c, t) {
	if (c.what === "type") return t("schemaTypeChanged");
	if (c.what === "number") return t("schemaNumberChanged");
	const more = c.added?.length ?? 0;
	const fewer = c.removed?.length ?? 0;
	return more >= fewer ? t("schemaMoreValues").replace("{n}", String(more)) : t("schemaFewerValues").replace("{n}", String(fewer));
}

const SIGN = { add: "+", del: "−", chg: "~" };
const lineText = (l, t) => `${SIGN[l.kind]} ${l.path}${l.kind === "chg" ? `${t("schemaSep")}${changeText(l.change, t)}` : ""}`;

/** Lines for the window: `{group}` headers, then `{cls: add|del|chg, text}`. */
export function diffLines(diff, t) {
	return bySection(diff).flatMap(([group, lines]) => [{ group }, ...lines.map((l) => ({ cls: l.kind, text: lineText(l, t) }))]);
}

const EN = {
	schemaMoreValues: "{n} more values",
	schemaFewerValues: "{n} fewer values",
	schemaTypeChanged: "type changed",
	schemaNumberChanged: "number changed",
	schemaSep: ": ",
};
const en = (k) => EN[k] ?? k;

/** « PTU 5.0.204.2578 (build 13371922) », or what is known. */
export function buildName(channel, b) {
	if (!b?.changelist) return String(channel ?? "?");
	const version = b.version && b.version !== "?" ? ` ${b.version}` : "";
	return `${channel}${version} (build ${b.changelist})`;
}

/**
 * « New issue » link, pre-filled in English (Markdown), label `schema`: test date, app and schemas, the changes as a
 * `diff` block section by section, then the paths the app uses.
 * @param {{channel: string, build: {changelist: number, version?: string}, builtin: {channel: string, changelist: number, version?: string}, appVersion: string, date: string, diff: object, refused: boolean}} r
 */
export function issueUrl(r) {
	const title = `${r.refused ? "Schema change" : "New fields"}: ${buildName(r.channel, r.build)}`;
	const head = [
		`**Test date:** ${r.date}`,
		"",
		`- **App:** SC Telemetry Deck ${r.appVersion}`,
		`- **Built-in schema:** ${buildName(r.builtin.channel, r.builtin)}`,
		`- **New schema:** ${buildName(r.channel, r.build)}`,
	].join("\n");
	const broken = r.diff.brokenUsed ?? [];
	const foot = `### Paths used by the app\n\n${broken.length ? `Now missing:\n${broken.map((p) => `- \`${p}\``).join("\n")}` : "All present."}`;
	// In a `diff` block GitHub colours « + » and « - » lines: plain ASCII minus here, not the « − » of the window.
	const sections = bySection(r.diff).map(([group, ls]) => [`# ${group}`, ...ls.map((l) => lineText(l, en).replace(/^−/, "-"))]);
	const total = sections.reduce((n, ls) => n + ls.length - 1, 0);
	const make = (shown) => {
		const out = [];
		let left = shown;
		for (const ls of sections) {
			if (left <= 0) break;
			if (out.length) out.push("");
			out.push(ls[0], ...ls.slice(1, 1 + left));
			left -= ls.length - 1;
		}
		if (total > shown) out.push(`…and ${total - shown} more`);
		const changes = total ? `### Changes (${total})\n\n\`\`\`diff\n${out.join("\n")}\n\`\`\`\n\n` : "";
		const body = `${head}\n\n${changes}${foot}`;
		return `${REPO}/issues/new?${new URLSearchParams({ labels: "schema", title, body })}`;
	};
	let shown = total;
	let url = make(shown);
	// Drop lines from the end until the link is short enough (halving first, then one by one).
	while (url.length >= MAX_URL && shown > 0) {
		shown = make(Math.floor(shown / 2)).length >= MAX_URL ? Math.floor(shown / 2) : shown - 1;
		url = make(shown);
	}
	return url;
}

/** Issues that name this build: someone may have reported it already. */
export const searchUrl = (changelist) => `${REPO}/issues?q=is%3Aissue+${changelist}`;
