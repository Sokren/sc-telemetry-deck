import { describe, expect, test } from "vitest";
// @ts-expect-error module JS de la page, sans types
import { confirmModeFor, copyName, keyImagePath, orderedDisplay, rawFieldList, rawGauge, rawKind, rawText, rawViewPaths, widthStep, setTall, SLIDE_DONE, slideProgress, uniqueName, sectionSlots, sizeSlots, slotAt, fitCol, sizeStep } from "../../src/web/static/view.js";
import { I18N } from "../../src/web/static/i18n.js";

describe("Ma vue : largeur des sections", () => {
	test("plus large / plus étroite : tiers ↔ demie ↔ deux tiers ↔ pleine", () => {
		expect(widthStep("third", 1)).toBe("half");
		expect(widthStep("half", 1)).toBe("two_thirds");
		expect(widthStep("two_thirds", 1)).toBe("full");
		expect(widthStep("full", -1)).toBe("two_thirds");
		expect(widthStep("half", -1)).toBe("third");
	});
	test("rien au-delà des bornes (pas de retour au début)", () => {
		expect(widthStep("full", 1)).toBeUndefined();
		expect(widthStep("third", -1)).toBeUndefined();
	});
});

describe("Ma vue : confirmation des actions", () => {
	const hold = new Set(["v_eject"]);
	test("glisser : seuil d'envoi, borné", () => {
		expect(slideProgress(-5, 100)).toBe(0);
		expect(slideProgress(97, 100)).toBeLessThan(SLIDE_DONE);
		expect(slideProgress(99, 100)).toBeGreaterThanOrEqual(SLIDE_DONE);
		expect(slideProgress(150, 100)).toBe(1);
		expect(slideProgress(10, 0)).toBe(0);
	});
	test("mode : le style choisi, sinon maintenir pour l'éjection, sinon un appui", () => {
		expect(confirmModeFor("v_eject", undefined, hold)).toBe("hold");
		expect(confirmModeFor("v_eject", "slide", hold)).toBe("slide");
		expect(confirmModeFor("v_eject", "card", hold)).toBe("hold");
		expect(confirmModeFor("v_self_destruct", "slide", hold)).toBe("slide");
		expect(confirmModeFor("v_lights", "hold", hold)).toBe("hold");
		expect(confirmModeFor("v_lights", undefined, new Set())).toBe("press");
	});
});

describe("Ma vue : nom d'une vue créée depuis un modèle", () => {
	test("libre → tel quel ; pris → suffixe 2, 3… ; 24 caractères au plus", () => {
		expect(uniqueName("Xeneon Edge – pilote", [])).toBe("Xeneon Edge – pilote");
		expect(uniqueName("Xeneon Edge – pilote", ["Xeneon Edge – pilote"])).toBe("Xeneon Edge – pilote 2");
		expect(uniqueName("Xeneon Edge – pilote", ["Xeneon Edge – pilote", "Xeneon Edge – pilote 2"])).toBe("Xeneon Edge – pilote 3");
		const long = "A".repeat(32);
		expect(uniqueName(long, [long])).toBe(`${"A".repeat(30)} 2`);
	});
});

describe("Ma vue : section haute", () => {
	test("clés dans l'ordre de l'appli, tall seulement si vrai", () => {
		const s: any = { id: "a", items: [], title: "A", width: "third" };
		setTall(s, true);
		expect(Object.keys(s)).toEqual(["id", "title", "width", "tall", "items"]);
		setTall(s, false);
		expect(s).toEqual({ id: "a", title: "A", width: "third", items: [] });
	});
});

describe("largeur affichée en emplacements entiers (jamais de fractions)", () => {
	test("¼ = 1, ½ = 2, 1 = 4, 1½ = 6, 2 = 8, 4 = 16", () => {
		expect([0.25, 0.5, 1, 1.5, 2, 3, 4].map(sizeSlots)).toEqual([1, 2, 4, 6, 8, 12, 16]);
	});
	test("emplacements d'une section : 16 en pleine largeur, 8 en demi ou tiers", () => {
		expect(["full", "half", "third"].map(sectionSlots)).toEqual([16, 8, 8]);
	});
});

describe("placement libre : colonne sous le pointeur", () => {
	// Grille de 16 colonnes de 90 px, espacées de 10 px (1600 px), à partir de x = 100.
	const grid = { left: 100, width: 1590, gap: 10 };
	test("colonne visée (1 à 16)", () => {
		expect(slotAt(100, grid, 16)).toBe(1);
		expect(slotAt(205, grid, 16)).toBe(2);
		expect(slotAt(195, grid, 16)).toBe(1);
		expect(slotAt(1685, grid, 16)).toBe(16);
		expect(slotAt(20, grid, 16)).toBe(1);
		expect(slotAt(5000, grid, 16)).toBe(16);
	});
	test("une case ne dépasse jamais la ligne : colonne ramenée à gauche", () => {
		expect(fitCol(15, 4, 16)).toBe(13);
		expect(fitCol(3, 4, 16)).toBe(3);
		expect(fitCol(12, 4, 8)).toBe(5);
		expect(fitCol(undefined, 4, 16)).toBeUndefined();
	});
});

describe("taille : plus grand / plus petit", () => {
	const full = { width: "full" };
	const third = { width: "third" };
	const v = (size: number) => ({ kind: "vital", size });
	test("taille voisine dans les deux sens", () => {
		expect(sizeStep(v(1), full, 1)).toBe(1.5);
		expect(sizeStep(v(1), full, -1)).toBe(0.5);
		expect(sizeStep(v(2), full, 1)).toBe(3);
	});
	test("rien au-delà des bornes (pas de retour au début)", () => {
		expect(sizeStep(v(0.25), full, -1)).toBeUndefined();
		expect(sizeStep(v(4), full, 1)).toBeUndefined();
		expect(sizeStep(v(2), third, 1)).toBeUndefined();
		expect(sizeStep({ kind: "annunciators", size: 1 }, full, -1)).toBeUndefined();
	});
	test("case trop large pour sa section : plus petit la ramène dans la section", () => {
		expect(sizeStep(v(3), third, -1)).toBe(2);
		expect(sizeStep(v(3), third, 1)).toBeUndefined();
	});
});

describe("« Key » style and on / off buttons", () => {
	test("display settings in the app's order; key look only with the key style", () => {
		expect(orderedDisplay({ mode: "on", keyLook: "led", style: "key" })).toEqual({ style: "key", keyLook: "led", mode: "on" });
		expect(Object.keys(orderedDisplay({ mode: "on", keyLook: "led", style: "key" }))).toEqual(["style", "keyLook", "mode"]);
		expect(orderedDisplay({ style: "switch", keyLook: "led", mode: "off" })).toEqual({ style: "switch", mode: "off" });
		expect(orderedDisplay({})).toBeUndefined();
	});

	test("key image address: kind, ref, key look and mode, language", () => {
		expect(keyImagePath({ kind: "ship_function", ref: "gear", display: { style: "key", keyLook: "fill", mode: "on" } }, "fr")).toBe(
			"/api/v1/keys/image?kind=ship_function&ref=gear&keyLook=fill&mode=on&lang=fr",
		);
		expect(keyImagePath({ kind: "vital", ref: "oxygen", display: { style: "key" } }, "en")).toBe("/api/v1/keys/image?kind=vital&ref=oxygen&lang=en");
		expect(keyImagePath({ kind: "morse", settings: { text: "SOS" }, display: { style: "key" } }, "fr")).toBe("/api/v1/keys/image?kind=morse&ref=SOS&lang=fr");
	});
});

describe("Raw field items (advanced)", () => {
	const it = (raw: object = {}) => ({ id: "r1", kind: "raw", ref: "actor.environment.wind", size: 1, label: "Wind", raw: { display: "text", ...raw } });
	const en = (k: string) => I18N.en[k as keyof typeof I18N.en] as string;

	test("raw text: value with unit, default dash, unknown field", () => {
		expect(rawText({ state: "ok", value: 4.2 }, it({ unit: "m/s" }))).toBe("4,2 m/s");
		expect(rawText({ state: "ok", value: 0 }, it({ unit: "m/s" }))).toBe("0 m/s");
		expect(rawText({ state: "missing" }, it({ unit: "m/s" }))).toBe("—");
		expect(rawText({ state: "unknown" }, it())).toBe("champ absent du schéma");
		expect(rawText({ state: "unknown" }, it(), en, "en")).toBe("field not in schema");
		expect(rawText({ state: "ok", value: 1234.5678 }, it(), en, "en")).toBe("1,234.57");
	});

	test("raw text: enum by its name, booleans, Gauge message by its current value", () => {
		expect(rawText({ state: "ok", value: "LOCOMOTION_STATE_EVA" }, it())).toBe("LOCOMOTION_STATE_EVA");
		expect(rawText({ state: "ok", value: true }, it())).toBe("Oui");
		expect(rawText({ state: "ok", value: false }, it(), en, "en")).toBe("No");
		expect(rawText({ state: "ok", value: { current: 72, max: 100 } }, it({ unit: "%" }))).toBe("72 %");
		expect(rawText({ state: "ok", value: { x: 1 } }, it())).toBe("{…}");
	});

	test("gauge from a Gauge message", () => {
		expect(rawGauge({ state: "ok", value: { current: 72, max: 100 } }, it({ display: "gauge", min: 0, max: "field" }))).toBeCloseTo(0.72);
	});

	test("gauge from a number, bounded; none for text items or values that are not there", () => {
		expect(rawGauge({ state: "ok", value: 15 }, it({ display: "gauge", min: 10, max: 20 }))).toBeCloseTo(0.5);
		expect(rawGauge({ state: "ok", value: 50 }, it({ display: "gauge", min: 0, max: 20 }))).toBe(1);
		expect(rawGauge({ state: "ok", value: -5 }, it({ display: "gauge" }))).toBe(0);
		expect(rawGauge({ state: "ok", value: 30 }, it({ display: "gauge" }))).toBeCloseTo(0.3);
		expect(rawGauge({ state: "ok", value: 15 }, it())).toBeNull();
		expect(rawGauge({ state: "missing" }, it({ display: "gauge" }))).toBeNull();
		expect(rawGauge({ state: "ok", value: 15 }, it({ display: "gauge", max: "field" }))).toBeNull();
		expect(rawGauge({ state: "ok", value: 15 }, it({ display: "gauge", min: 20, max: 20 }))).toBeNull();
	});

	test("repeated and map fields are not offered", () => {
		expect(rawKind({ name: "faces", type: "float", kind: "scalar", repeated: true })).toBeNull();
		expect(rawKind({ name: "stamina", type: "Gauge", kind: "message", fields: [{ name: "current", type: "float", kind: "scalar" }, { name: "max", type: "float", kind: "scalar" }] })).toBe("gauge");
		expect(rawKind({ name: "wind", type: "float", kind: "scalar" })).toBe("number");
		expect(rawKind({ name: "party_size", type: "uint32", kind: "scalar" })).toBe("number");
		expect(rawKind({ name: "mode", type: "MasterMode", kind: "enum" })).toBe("text");
		expect(rawKind({ name: "landed", type: "bool", kind: "scalar" })).toBe("text");
		expect(rawKind({ name: "flight", type: "VehicleFlight", kind: "message", fields: [] })).toBeNull();
	});

	test("fields to choose from: every offered path, the new ones first", () => {
		const tree = [
			{ name: "actor", type: "Actor", kind: "message", fields: [
				{ name: "vitals", type: "Vitals", kind: "message", fields: [
					{ name: "health", type: "Gauge", kind: "message", fields: [{ name: "current", type: "float", kind: "scalar" }, { name: "max", type: "float", kind: "scalar" }] },
					{ name: "faces", type: "float", kind: "scalar", repeated: true },
				] },
				{ name: "environment", type: "Env", kind: "message", fields: [{ name: "wind", type: "float", kind: "scalar" }] },
			] },
		];
		expect(rawFieldList(tree, ["actor.environment.wind"])).toEqual([
			{ path: "actor.environment.wind", kind: "number", type: "float", isNew: true },
			{ path: "actor.vitals.health", kind: "gauge", type: "Gauge", isNew: false },
		]);
	});

	test("paths to ask the app for: raw items of the view, once each", () => {
		const view = { sections: [{ items: [it(), { id: "x", kind: "vital", ref: "health" }] }, { items: [it(), { ...it(), id: "r2", ref: "actor.vitals.stamina" }] }] };
		expect(rawViewPaths(view)).toEqual(["actor.environment.wind", "actor.vitals.stamina"]);
		expect(rawViewPaths(null)).toEqual([]);
	});
});

describe("name of a copy", () => {
	test("says it is a copy, numbered from the second one, one mention only", () => {
		expect(copyName("Vaisseau", "copie", [])).toBe("Vaisseau (copie)");
		expect(copyName("Ship", "copy", ["Ship (copy)"])).toBe("Ship (copy 2)");
		expect(copyName("Ship (copy)", "copy", ["Ship (copy)"])).toBe("Ship (copy 2)");
		expect(copyName("Instrument de bord", "copie", ["Instrument de bord (copie)"])).toBe("Instrument de bord (copie 2)");
		expect(copyName("A".repeat(32), "copy", [])).toBe(`${"A".repeat(25)} (copy)`);
	});
});
