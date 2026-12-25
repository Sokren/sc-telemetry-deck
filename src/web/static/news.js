// SPDX-License-Identifier: MPL-2.0
// « What's new » window: opens by itself the first time the page runs a new version, and from ⚙ Options > Help.
// Its content (news-data.js) is written from the release notes by scripts/whats-new.mjs.
import { NEWS } from "./news-data.js";

/** Last version whose news were closed, on this device. */
export const NEWS_KEY = "sctd-news-seen";

const parts = (v) => String(v).replace(/^v/i, "").replace(/-.*$/, "").split(".").map((n) => Number.parseInt(n, 10) || 0);
/** Order of two `X.Y.Z` versions; a suffix (`-dev`, `-beta.1`) is ignored. */
export function newer(a, b) {
	const [x, y] = [parts(a), parts(b)];
	for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
	return false;
}

/**
 * What to do when the page starts on `version`.
 * `seen`: version kept in NEWS_KEY; `used`: this device already used the app before (else a first install, where
 * everything is new); `known`: versions of news-data.js, newest first.
 * Returns the versions to show (every one missed, newest first) and `remember`: note the version without showing anything.
 */
export function newsAtStart({ version, seen, used, known }) {
	const none = { show: [], remember: false };
	const current = known.find((v) => !newer(v, version) && !newer(version, v));
	// No notes for this version (development copy, page older than the app): nothing to say, nothing to note.
	if (!current) return none;
	if (seen) return { show: known.filter((v) => newer(v, seen) && !newer(v, version)), remember: false };
	return used ? { show: [current], remember: false } : { show: [], remember: true };
}

/** Bold, code and https links of a text of the notes, cut in `{ type, text, href }` pieces. */
export function inline(text) {
	const out = [];
	let last = 0;
	for (const m of text.matchAll(/\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g)) {
		if (m.index > last) out.push({ type: "text", text: text.slice(last, m.index) });
		if (m[1]) out.push({ type: "bold", text: m[1] });
		else if (m[2]) out.push({ type: "code", text: m[2] });
		else out.push({ type: "link", text: m[3], href: m[4] });
		last = m.index + m[0].length;
	}
	if (last < text.length) out.push({ type: "text", text: text.slice(last) });
	return out;
}

const el = (tag, cls, text) => {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text !== undefined) e.textContent = text;
	return e;
};

function rich(tag, text) {
	const e = el(tag);
	for (const p of inline(text)) {
		if (p.type === "text") e.append(p.text);
		else if (p.type === "bold") e.append(rich("strong", p.text));
		else if (p.type === "code") e.append(el("code", "", p.text));
		else {
			const a = el("a", "", p.text);
			a.href = p.href;
			a.target = "_blank";
			a.rel = "noopener";
			e.append(a);
		}
	}
	return e;
}

/** Blocks of a section, one box per group title (`h`); what comes before the first title goes in a box without one. */
function groups(blocks) {
	const boxes = [];
	let box = null;
	let list = null;
	for (const [type, text] of blocks) {
		if (type === "h" || !box) {
			box = el("div", "news-group");
			boxes.push(box);
			list = null;
		}
		if (type === "h") box.append(el("h4", "", text));
		else if (type === "li") {
			if (!list) box.append((list = el("ul")));
			list.append(rich("li", text));
		} else {
			list = null;
			box.append(rich("p", text));
		}
	}
	return boxes;
}

/**
 * @param {object} o
 * @param {HTMLDialogElement} o.dialog
 * @param {(key: string) => string} o.t
 * @param {() => "fr" | "en"} o.lang
 * @param {() => string} o.changelog address of the full changelog in the language of the page
 * @param {{ get: () => string | null, set: (v: string) => void }} o.seen NEWS_KEY on this device
 */
export function createNews({ dialog, t, lang, changelog, seen }) {
	/** Versions opened in full; the others are folded under « Earlier versions ». */
	let shown = [];
	let running = "";
	let atStart = false;

	const dateOf = (n) => (n.date ? new Intl.DateTimeFormat(lang(), { dateStyle: "long" }).format(new Date(`${n.date}T12:00:00`)) : "");

	function sections(n, open) {
		// New features first; « Before you update » of the notes comes after them here, the update being done.
		const list = [...n[lang()].sections].sort((a, b) => (b.kind === "new") - (a.kind === "new"));
		return list.map(({ kind, blocks }) => {
			const boxes = groups(blocks);
			if (open && kind === "new") {
				const s = el("section", "news-new");
				s.append(el("h3", "", t("news_new")), el("div", "news-cards"));
				s.lastChild.append(...boxes);
				return s;
			}
			if (open) {
				const d = el("details", `news-more news-${kind}`);
				const head = el("summary", "", t(`news_${kind}`));
				head.append(" ", el("span", "news-count", String(blocks.filter(([type]) => type !== "h").length)));
				d.append(head, ...boxes);
				return d;
			}
			const s = el("section", "news-old-part");
			s.append(el("h3", "", t(`news_${kind}`)), ...boxes);
			return s;
		});
	}

	function render() {
		const top = NEWS.filter((n) => shown.includes(n.version));
		const others = NEWS.filter((n) => !shown.includes(n.version) && !newer(n.version, running));

		const head = el("div", "news-head");
		const logo = el("img");
		logo.src = "logo.svg";
		logo.alt = "";
		const names = el("div");
		if (atStart) names.append(el("p", "news-eyebrow", t("newsUpdated")));
		const title = el("h2", "", t("newsTitle").replace("{v}", running));
		title.id = "news-title";
		names.append(title);
		head.append(logo, names);

		const body = el("div", "news-body");
		for (const n of top) {
			const box = el("article", "news-version");
			if (top.length > 1) box.append(el("h2", "news-v", `${n.version}${n.date ? ` · ${dateOf(n)}` : ""}`));
			box.append(rich("p", n[lang()].summary), ...sections(n, true));
			box.querySelector("p").className = "news-summary";
			body.append(box);
		}
		if (others.length) {
			body.append(el("h3", "news-others", t("newsOthers")));
			for (const n of others) {
				const d = el("details", "news-more");
				const s = el("summary", "", n.version);
				if (n.date) s.append(" ", el("span", "news-count", dateOf(n)));
				d.append(s, rich("p", n[lang()].summary), ...sections(n, false));
				d.querySelector("p").className = "news-summary";
				body.append(d);
			}
		}

		const foot = el("div", "news-foot");
		const all = el("a", "", t("newsAll"));
		all.href = changelog();
		all.target = "_blank";
		all.rel = "noopener";
		const form = el("form");
		form.method = "dialog";
		const close = el("button", "", t("close"));
		close.type = "submit";
		close.autofocus = true;
		form.append(close);
		foot.append(all, form);
		if (atStart) foot.prepend(el("p", "news-where", t("newsWhere")));
		dialog.replaceChildren(head, body, foot);
	}

	function open(versions, start) {
		shown = versions;
		atStart = start;
		render();
		if (!dialog.open) dialog.showModal();
	}

	dialog.addEventListener("close", () => {
		if (atStart) seen.set(running);
		atStart = false;
	});
	// Closed in another window of the app (one view per screen): close it here too.
	addEventListener("storage", (e) => {
		if (e.key === NEWS_KEY && atStart && dialog.open) dialog.close();
	});

	return {
		/** Page connected to the app, version `version`: shows the news missed, unless another window is open. */
		start(version, used) {
			running = version.replace(/-.*$/, "");
			const { show, remember } = newsAtStart({ version, seen: seen.get(), used, known: NEWS.map((n) => n.version) });
			if (remember) seen.set(running);
			if (show.length && !document.querySelector("dialog[open]")) open(show, true);
		},
		/** From ⚙ Options > Help and About. */
		open(version) {
			running = (version ?? NEWS[0].version).replace(/-.*$/, "");
			const known = NEWS.map((n) => n.version);
			open([known.find((v) => !newer(v, running)) ?? known[0]], false);
		},
		applyTexts() {
			if (dialog.open) render();
		},
	};
}
