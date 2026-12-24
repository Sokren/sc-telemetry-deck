// SPDX-License-Identifier: MPL-2.0
// Overlay page: `/?overlay=<id>&t=<key>` shows one card or one whole view of the page, without background, for the
// overlay program (over the game) and for OBS. The rest of the page is hidden by CSS rules aimed at stable classes, not
// by marking elements: cards are built again as the game data comes in. Nothing is written on this device.

const ID = /^(instrument:(ship|lights|quantum|functions|character|mission|perf)|character:(bio|env|mission)|rpg:(identity|effects|mission|resources)|ship:(card|instruments|lights|functions)|view:[A-Za-z0-9_-]{1,64}(:[A-Za-z0-9_-]{1,32})?)$/;
const POLL_MS = 1000;

/** Overlay asked for by the address, `null` for the normal page (also for an unknown id). */
export function overlayFrom(search) {
	const params = new URLSearchParams(search);
	const id = params.get("overlay");
	return id !== null && ID.test(id) ? { id, key: params.get("t") ?? "" } : null;
}

/** Tab of the page that holds it. */
export const overlayTab = (id) => {
	const [where, view] = id.split(":");
	return where === "view" ? `view:${view}` : where;
};

/**
 * Is there something to show? Nothing while the game sends nothing. In its menu or while it loads (no character yet),
 * every overlay is there, with dashes; once in the world, a card without a ship or a mission shows nothing at all.
 */
export function overlayHasData(id, live, state) {
	if (!live || !state) return false;
	const ship = !!state.shipStatus?.available;
	if (!state.character?.available || id.startsWith("view:")) return true;
	switch (id) {
		case "instrument:ship":
		case "instrument:lights":
		case "instrument:functions":
		case "ship:card":
		case "ship:instruments":
		case "ship:lights":
		case "ship:functions":
			return ship;
		case "instrument:quantum":
			return ship && !!state.shipStatus.quantum;
		case "instrument:mission":
		case "character:mission":
		case "rpg:mission":
			return !!state.character.mission;
		case "instrument:perf":
			return !!state.game?.perf;
	}
	return true;
}

/** Why it shows nothing: the game sends nothing, or nothing for this card (ship, mission…). */
export function emptyReason(id, live, state) {
	if (overlayHasData(id, live, state)) return "";
	return live && state ? "card" : "game";
}

const ROOT = ":root.overlay";
const HIDE = "{display:none!important}";
/** Boxes of static/deck.js, by the name of their fold button. */
const BOX = { "character:bio": "vitals", "character:env": "env", "character:mission": "actor-mission", "rpg:identity": "identity", "rpg:effects": "effects", "rpg:mission": "mission", "rpg:resources": "resources" };
const nth = (list, i) => `${list}>:nth-child(${i})`;
/** Parts of those boxes that can be left out. */
const BOX_PARTS = {
	"character:bio": {
		health: nth(".dt-instruments", 1),
		pulse: nth(".dt-vitals", 1),
		body: nth(".dt-vitals", 2),
		oxygen: nth(".dt-instruments", 3),
		food: nth(".dt-resources", 1),
		water: nth(".dt-resources", 2),
	},
	"character:env": Object.fromEntries(["air", "outside", "pressure", "gravity", "radiation", "intoxication"].map((id, i) => [id, nth(".dt-rows", i + 1)])),
	"rpg:identity": { profile: ".dt-profile", wallet: ".dt-wallet", details: ".dt-line" },
	"rpg:resources": Object.fromEntries(["health", "oxygen", "food", "water"].map((id, i) => [id, nth(".dt-gaugelist", i + 1)])),
};

/** Rules that leave only the asked card; `[data-overlay]` rules common to every overlay are in style.css. */
export function overlayCss(id) {
	const [where, card, section] = id.split(":");
	if (where === "instrument") return `${ROOT} #instrument-view .vsec:not([data-id="${card}"])${HIDE}`;
	if (where === "view") return section ? `${ROOT} #myview .vsec:not([data-id="${section}"])${HIDE}${ROOT} #myview .vsec{grid-column:1/-1!important}` : "";
	if (where === "ship") return card === "card" ? `${ROOT} #panel-ship>:not(.ship-top,#ship-head),${ROOT} #ship-qt${HIDE}` : `${ROOT} #panel-ship>:not(:has(>#ship-${card}))${HIDE}`;
	// The box that holds its title, whatever is around it.
	const holds = `:has([data-fold="deck:${BOX[id]}"])`;
	return `${ROOT} #sctd-deck :is(.dt-box,.dt-stack,.dt-page>*,.dt-context):not(${holds})${HIDE}`;
}

/** Rules that leave out the parts the player does not want (`hide`), and let what is left take the room. */
export function partsCss(id, hide) {
	if (!hide.length) return "";
	const [where, , section] = id.split(":");
	const out = [];
	if (where === "view" && !section) out.push(...hide.map((s) => `#myview .vsec[data-id="${s}"]`));
	else if (where === "view" || where === "instrument") {
		const root = where === "view" ? `#myview .vsec[data-id="${section}"]` : "#instrument-view";
		out.push(...hide.map((p) => (p === "title" ? `${root} .vhead` : `${root} .vitem[data-id="${p}"]`)));
	} else {
		const parts = BOX_PARTS[id] ?? {};
		out.push(...hide.flatMap((p) => (p === "title" ? [where === "ship" ? "#panel-ship h2" : "#sctd-deck .dt-caption"] : parts[p] ? [`#sctd-deck ${parts[p]}`] : [])));
		if (id === "character:bio") {
			if (hide.includes("pulse") && hide.includes("body")) out.push("#sctd-deck .dt-vitals");
			if (hide.includes("food") && hide.includes("water")) out.push("#sctd-deck .dt-resources");
			if (["health", "oxygen", "pulse", "body"].every((p) => hide.includes(p))) out.push("#sctd-deck .dt-instruments");
		}
	}
	return out.length ? `${out.map((s) => `${ROOT} ${s}`).join(",")}${HIDE}` : "";
}

/**
 * Runs the page as an overlay: follows its background strength and the display options of the PC's page (`look`), and
 * says how tall it is (`data-overlay-height`, read by the overlay program).
 * @param {{ id: string, key: string }} overlay
 * @param {string} lookText options the page was started with (JSON)
 */
export function startOverlay(overlay, lookText) {
	const root = document.documentElement;
	const main = document.querySelector("main");
	let live = false;
	let state = null;
	let placing = false;
	/** Its view was deleted: nothing any more (the page would fall back to another view). */
	let gone = false;
	/** Parts left out, as last drawn. */
	let hidden = "";
	const parts = document.createElement("style");
	document.head.append(parts);
	const paint = () => {
		const why = gone ? "deleted" : emptyReason(overlay.id, live, state);
		root.classList.toggle("overlay-empty", gone || (!placing && why !== ""));
		// Read by the overlay program for its log.
		if (root.dataset.overlayWhy !== why) root.dataset.overlayWhy = why;
	};
	const measure = () => (root.dataset.overlayHeight = String(Math.ceil(main.getBoundingClientRect().height)));
	new ResizeObserver(measure).observe(main);
	const poll = async () => {
		const page = await readOverlay(overlay);
		gone = page === "gone";
		if (page && !gone) {
			// Another language, theme or number format chosen on the PC: started again with it.
			if (JSON.stringify(page.look) !== lookText) return location.reload();
			placing = page.placing;
			if (page.hide.join() !== hidden) {
				hidden = page.hide.join();
				parts.textContent = partsCss(overlay.id, page.hide);
				root.classList.toggle("overlay-parts", page.hide.some((p) => p !== "title"));
			}
			root.style.setProperty("--overlay-bg", String(page.opacity / 100));
		}
		paint();
		setTimeout(poll, POLL_MS);
	};
	paint();
	poll();
	return {
		setLive(on) {
			live = on;
			paint();
		},
		setState(s) {
			state = s;
			paint();
		},
	};
}

/** `{ look, opacity, hide, placing }`, `"gone"` when it no longer exists, `null` while the app does not answer. */
export async function readOverlay({ id, key }) {
	try {
		const r = await fetch(`/api/v1/overlays/page?id=${encodeURIComponent(id)}`, { headers: { authorization: `Bearer ${key}` } });
		return r.ok ? await r.json() : r.status === 404 ? "gone" : null;
	} catch {
		return null;
	}
}
