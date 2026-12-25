import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { attentionRank, canDo, enableBlock, listSection, releaseUrl } from "../../src/web/static/plugins.js";
// @ts-expect-error page JS module, no types
import { foldUnasked, groupsFor, canTick } from "../../src/web/static/rights-ui.js";
import { I18N } from "../../src/web/static/i18n.js";

describe("plugin list: sections", () => {
	test("running or stopped → enabled; new or disabled → to enable; invalid → to fix", () => {
		expect(listSection({ state: "running", grant: {} })).toBe("enabled");
		expect(listSection({ state: "stopped", grant: {} })).toBe("enabled");
		expect(listSection({ state: "new" })).toBe("todo");
		expect(listSection({ state: "disabled", grant: {} })).toBe("todo");
		expect(listSection({ state: "invalid" })).toBe("fix");
	});

	test("changed, update available, rights request or failed → needs your attention (in that order)", () => {
		const changed = { state: "changed", grant: {} };
		const update = { state: "running", grant: {}, update: { version: "0.2.0", url: "https://github.com/a/b/releases/tag/v0.2.0" } };
		const request = { state: "running", grant: {}, request: { rights: ["x"] } };
		const failed = { state: "failed", grant: {} };
		for (const p of [changed, update, request, failed]) expect(listSection(p)).toBe("attention");
		expect([failed, request, update, changed].sort((a, b) => attentionRank(a) - attentionRank(b))).toEqual([changed, update, request, failed]);
		// An ignored version: back where it was.
		expect(listSection({ ...update, update: { ...update.update, skipped: true } })).toBe("enabled");
	});

	test("a release link is shown only for a GitHub page", () => {
		expect(releaseUrl({ url: "https://github.com/a/b/releases/tag/v1.0.0" })).toBe("https://github.com/a/b/releases/tag/v1.0.0");
		expect(releaseUrl({ url: "javascript:alert(1)" })).toBeUndefined();
		expect(releaseUrl({ url: "https://github.com.evil.example/a" })).toBeUndefined();
		expect(releaseUrl(undefined)).toBeUndefined();
	});

	test("texts exist in French and English", () => {
		for (const key of ["pluginsSecAttention", "pluginsUpdateBadge", "pluginsUpdateWhy", "pluginsUpdateOn", "pluginsUpdateOpen", "pluginsUpdateSkip", "pluginsUpdateSkipped", "pluginsAttentionCount", "pluginsPillUpdates", "pluginsPillReview"]) {
			expect(I18N.fr[key], key).toBeTruthy();
			expect(I18N.en[key], key).toBeTruthy();
		}
	});
});

describe("activation panel: « what it will be able to do »", () => {
	const manifest = { access: "pilot_full", rights: ["read.status", "read.character", "actions.lights_controller", "actions.dangerous", "actions.protected"] };

	test("read rights only: see + no action, nothing sensitive", () => {
		const lines = canDo(manifest, { "read.status": true, "read.character": true }, "read", {});
		expect(lines.map((l: { kind: string }) => l.kind)).toEqual(["see", "noAction"]);
		expect(lines[0].keys).toEqual(["read.status", "read.character"]);
	});

	test("actions ticked: act line; dangerous and protected flagged as danger", () => {
		const lines = canDo(manifest, { "read.status": true, "actions.lights_controller": true, "actions.dangerous": true, "actions.protected": true }, "pilot_full", {});
		const kinds = lines.map((l: { kind: string }) => l.kind);
		expect(kinds).toEqual(["see", "act", "protected"]);
		expect(lines.find((l: { kind: string }) => l.kind === "act").keys).toEqual(["actions.lights_controller"]);
		expect(lines.at(-1).danger).toBe(true);
		const dangerousOnly = canDo(manifest, { "actions.dangerous": true }, "pilot", {}).map((l: { kind: string }) => l.kind);
		expect(dangerousOnly).toEqual(["dangerous"]);
	});

	test("nothing ticked: a single « nothing » line", () => {
		expect(canDo(manifest, {}, "read", {}).map((l: { kind: string }) => l.kind)).toEqual(["nothing"]);
	});

	test("views and page are listed when given", () => {
		const kinds = canDo(manifest, { "read.status": true }, "read", { views: { read: true, create: true, edit: false }, page: true, pageLan: true, overlay: true }).map((l: { kind: string }) => l.kind);
		expect(kinds).toEqual(["see", "noAction", "views", "page", "overlay"]);
	});

	test("a plugin without fine rights: the level says it", () => {
		expect(canDo({ access: "pilot" }, {}, "read", {}).map((l: { kind: string }) => l.kind)).toEqual(["see", "noAction"]);
		// Pilot also cuts the power and opens the doors: said as such.
		expect(canDo({ access: "pilot" }, {}, "pilot", {}).map((l: { kind: string }) => l.kind)).toEqual(["see", "act", "dangerous"]);
		expect(canDo({ access: "pilot_full" }, {}, "pilot_full", {}).map((l: { kind: string }) => l.kind)).toEqual(["see", "act", "protected"]);
	});
});

describe("activation panel: when the button can be used", () => {
	test("trust box needed to enable or review, not to edit rights", () => {
		expect(enableBlock({ mode: "enable", trust: false, level: "read" })).toBe("trust");
		expect(enableBlock({ mode: "review", trust: false, level: "read" })).toBe("trust");
		expect(enableBlock({ mode: "edit", trust: true, level: "read" })).toBeNull();
		expect(enableBlock({ mode: "enable", trust: true, level: "pilot" })).toBeNull();
	});

	test("full pilot also needs its own box (replaces the browser confirm)", () => {
		expect(enableBlock({ mode: "enable", trust: true, level: "pilot_full", fullOk: false })).toBe("full");
		expect(enableBlock({ mode: "edit", trust: true, level: "pilot_full", fullOk: false })).toBe("full");
		expect(enableBlock({ mode: "enable", trust: true, level: "pilot_full", fullOk: true })).toBeNull();
		expect(enableBlock({ mode: "enable", trust: false, level: "pilot_full", fullOk: true })).toBe("trust");
	});
});

describe("rights screen: groups a plugin does not ask for are folded together", () => {
	test("groups with no tickable right go to « not requested »; the others stay", () => {
		const askable = (k: string) => ["read.status", "read.character"].includes(k);
		const ok = (k: string) => canTick(k, "read", askable);
		const { shown, unasked } = foldUnasked(groupsFor([]), ok);
		expect(shown.map((g: { id: string }) => g.id)).toEqual(["read"]);
		expect(unasked.map((g: { id: string }) => g.id)).toEqual(["ship", "character", "news", "sensitive"]);
	});
});

describe("wording after the UI review (FR + EN)", () => {
	test("« New » has one meaning only: a never-enabled plugin vs a right added by a version", () => {
		expect(I18N.fr.plgState_new).toBe("Jamais activé");
		expect(I18N.en.plgState_new).toBe("Never enabled");
		expect(I18N.fr.rightsNew).toBe("Ajouté dans cette version");
		expect(I18N.en.rightsNew).toBe("Added in this version");
	});

	test("no jargon left in the activation panel texts", () => {
		for (const lang of ["fr", "en"] as const) {
			const d = I18N[lang];
			expect(d.pluginsShieldNode).not.toMatch(/Node|jeton|token/);
			expect(d.pluginsFilesValue).not.toMatch(/empreinte|fingerprint/);
			expect(d.pluginsPageHelp).not.toMatch(/jeton|token/);
		}
	});

	test("every new text exists in both languages", () => {
		const keys = [
			"pluginsSecEnabled", "pluginsSecTodo", "pluginsSecFix", "pluginsAsksLevel", "pluginsCanTitle", "pluginsCanSee", "pluginsCanAct",
			"pluginsCanNoAction", "pluginsCanDangerous", "pluginsCanProtected", "pluginsCanNothing", "pluginsCanViews", "pluginsCanPage",
			"pluginsCanPageLan", "pluginsLevelNote", "rightsUnasked", "rightsUnaskedHelp", "pluginsTechTitle", "pluginsChangesTitle",
			"pluginsFullBox", "pluginsFullAck", "pluginsEnableFull", "pluginsTrustHint", "pluginsFullHint",
		];
		for (const k of keys) {
			expect(I18N.fr[k], `fr ${k}`).toBeTruthy();
			expect(I18N.en[k], `en ${k}`).toBeTruthy();
		}
	});
});
