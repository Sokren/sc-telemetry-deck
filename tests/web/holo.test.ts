import fs from "node:fs";
import { describe, expect, test } from "vitest";
// @ts-expect-error page JS module, no types
import { classId, findHull, flameOf, hologramData, meshOf, speedMemory } from "../../src/web/static/holo.js";
// @ts-expect-error page JS module, no types
import { HULLS } from "../../src/web/static/holo-data.js";
// @ts-expect-error page JS module, no types
import { between, mul, turn, VIEWPOINTS } from "../../src/web/static/holo-draw.js";
// @ts-expect-error page JS module, no types
import { HOLO_VIEWS } from "../../src/web/static/holo-view.js";
// @ts-expect-error page JS module, no types
import { buildHull } from "../../src/web/static/holo-mesh.js";
// @ts-expect-error page JS module, no types
import { SHIP_NAMES } from "../../src/web/static/holo-names.js";
import { I18N } from "../../src/web/static/i18n.js";

const model = { code: "ANVL", name: "Arrow", manufacturerShort: "Anvil" };
const status = (extra = {}) => ({
	available: true,
	model,
	masterMode: "scm",
	boostEngaged: false,
	quantum: null,
	shields: null,
	instruments: [{ id: "speed", text: "180" }],
	...extra,
});

describe("hologram: which drawing", () => {
	test("class name rebuilt from the ship model of the API", () => {
		expect(classId(model)).toBe("anvl_arrow");
		expect(classId({ code: "DRAK", name: "Cutlass Black" })).toBe("drak_cutlass_black");
		expect(classId(null)).toBe("");
	});
	test("a variant falls back on its ship; an unknown ship has none", () => {
		const arrow = findHull("anvl_arrow");
		expect(arrow?.ids).toContain("anvl_arrow");
		expect(findHull("anvl_arrow_some_paint")).toBe(arrow);
		expect(findHull("xxxx_unknown")).toBeNull();
		// The maker alone is not a ship.
		expect(findHull("anvl_unknown")).toBeNull();
		expect(findHull("anvl")).toBeNull();
		expect(findHull("")).toBeNull();
	});
	test("names of the game that differ from the usual ones", () => {
		for (const id of ["anvl_lightning_f8", "argo_mpuv_transport", "anvl_hornet_f7_mk2_collector_mod", "rsi_constellation_taurus", "aegs_idris_m"]) expect(findHull(id), id).not.toBeNull();
	});
	test("ships and vehicles that are not drawn keep the app icon", () => {
		for (const id of ["drak_kraken", "misc_odyssey", "drak_clipper", "rsi_ursa_rover"]) expect(findHull(id), id).toBeNull();
	});
	test("no id twice", () => {
		const ids = HULLS.flatMap((h: any) => h.ids);
		expect(new Set(ids).size).toBe(ids.length);
	});
});

describe("hologram: every drawing gives a sound mesh", () => {
	test("finite, inside the ring, with its exhausts", () => {
		for (const hull of HULLS) {
			const m = meshOf(hull);
			const name = hull.ids[0];
			expect(m.tri.length, name).toBeGreaterThan(0);
			expect(m.tri.every(Number.isFinite), name).toBe(true);
			expect(m.rim.every(Number.isFinite), name).toBe(true);
			let far = 0;
			for (let i = 0; i < m.tri.length; i += 11) far = Math.max(far, Math.hypot(m.tri[i], m.tri[i + 1]));
			expect(far, name).toBeLessThan(8.5);
		}
	}, 60_000);
});

describe("hologram: data from the game", () => {
	test("speed, boost, jump and engines", () => {
		const d = hologramData(status({ boostEngaged: true, quantum: { state: "traveling" } }), [{ id: "power_engines", state: "off" }]);
		expect(d).toMatchObject({ id: "anvl_arrow", name: "Anvil Arrow", speed: 180, boost: true, jump: true, engines: false });
	});
	test("engines count as on when the ship does not say; an unknown speed is 0", () => {
		expect(hologramData(status({ instruments: [{ id: "speed", text: "—" }] }), [])).toMatchObject({ engines: true, speed: 0 });
	});
	test("outside a ship or not drawn: the app icon", () => {
		expect(hologramData(status({ available: false }), [])).toBeNull();
		expect(hologramData(status({ model: null }), [])).toBeNull();
		expect(hologramData(status({ model: { code: "XXXX", name: "Unknown" } }), [])).toBeNull();
		expect(hologramData(null, null)).toBeNull();
	});
	test("full flame = highest speed seen, per ship and mode, without boost nor jump", () => {
		const top = speedMemory();
		const d = { ...hologramData(status(), [])!, speed: 100 };
		expect(top(d)).toBe(200);
		expect(top({ ...d, speed: 260 })).toBe(260);
		expect(top({ ...d, speed: 900, boost: true })).toBe(260);
		expect(top({ ...d, speed: 9e7, jump: true })).toBe(260);
		expect(top({ ...d, mode: "nav" })).toBe(200);
	});
	test("the speed kept after a jump or a boost is not a top speed", () => {
		const top = speedMemory();
		const d = { ...hologramData(status(), [])!, speed: 100 };
		top({ ...d, speed: 9e7, jump: true });
		expect(top({ ...d, speed: 5000 })).toBe(200);
		expect(top({ ...d, speed: 600 })).toBe(200);
		expect(top({ ...d, speed: 150 })).toBe(200);
		expect(top({ ...d, speed: 240 })).toBe(240);
	});
});

describe("hologram: flame", () => {
	const d = { speed: 0, boost: false, jump: false, engines: true };
	test("off, idle, faster, boost, jump", () => {
		expect(flameOf({ ...d, engines: false }, 200).len).toBe(0);
		const idle = flameOf(d, 200);
		const fast = flameOf({ ...d, speed: 200 }, 200);
		const boost = flameOf({ ...d, speed: 200, boost: true }, 200);
		expect(idle.len).toBeGreaterThan(0);
		expect(fast.len).toBeGreaterThan(idle.len);
		expect(boost.len).toBeGreaterThan(fast.len);
		expect(boost.boost).toBe(1);
		expect(flameOf({ ...d, jump: true }, 200).q).toBe(1);
	});
	test("longer while speeding up, shorter while slowing down, never negative", () => {
		const at = (gain: number) => flameOf({ ...d, speed: 100 }, 200, gain).len;
		expect(at(20)).toBeGreaterThan(at(0));
		expect(at(-20)).toBeLessThan(at(0));
		expect(flameOf(d, 200, -500).len).toBeGreaterThan(0);
	});
});

describe("hologram: gear, VTOL and hull", () => {
	const fn = (gear: string, vtol: string) => [
		{ id: "gear", state: gear },
		{ id: "vtol", state: vtol },
	];
	test("out as soon as the game says it is on its way, back when it retracts", () => {
		expect(hologramData(status(), fn("on", "moving-on"))).toMatchObject({ gear: true, vtol: true });
		expect(hologramData(status(), fn("moving-off", "off"))).toMatchObject({ gear: false, vtol: false });
		expect(hologramData(status(), fn("unavailable", "unknown"))).toMatchObject({ gear: false, vtol: false });
		expect(hologramData(status(), null)).toMatchObject({ gear: false, vtol: false });
	});
	test("hull level as shown by the app; none when the game does not send it", () => {
		expect(hologramData(status({ instruments: [{ id: "hull", text: "20", level: "bad" }] }), [])).toMatchObject({ hullLevel: "bad" });
		expect(hologramData(status(), [])).toMatchObject({ hullLevel: "none" });
	});
	test("moving parts are cut out of the ship, nothing lost", () => {
		const hull = findHull("drak_cutlass_black")!;
		const m = meshOf(hull);
		const whole = buildHull(hull.parts, hull.round, hull.volume);
		expect(m.tri.length + m.vtol!.tri.length).toBe(whole.tri.length);
		expect(m.fine.length + m.vtol!.fine.length).toBe(whole.fine.length);
		expect(m.vtol!.plumes.length).toBe(2);
		// Front leg in three pieces, rear legs in three, one on each side; every piece hangs from the one before it.
		expect(m.gear.map((g: any) => g.on)).toEqual([-1, 0, 1, -1, -1, 3, 4, 5, 6]);
		expect(m.gear.every((g: any) => g.tri.length > 0 && g.at.every(Number.isFinite))).toBe(true);
		expect([...m.vtol!.tri, ...m.gear.flatMap((g: any) => [...g.tri, ...g.rim])].every(Number.isFinite)).toBe(true);
		// A ship with no moving part keeps everything together.
		expect(meshOf(HULLS.find((h: any) => !h.moves)!)).toMatchObject({ vtol: null, gear: [] });
	});
	test("the wings follow the game, and stay open when it says nothing", () => {
		const wings = (state?: string) => hologramData(status(), state ? [{ id: "transform", state }] : null)!.wings;
		expect(["on", "moving-on", "off", "moving-off", "unavailable", "unknown"].map(wings)).toEqual([true, true, false, false, true, true]);
		expect(wings()).toBe(true);
	});
	test("the Corsair folds three wings, kept apart from the ship", () => {
		const m = meshOf(findHull("drak_corsair")!);
		expect(m.wings).toHaveLength(3);
		expect(m.wings.every((w: any) => w.tri.length > 0 && w.at.every(Number.isFinite) && w.from < w.to)).toBe(true);
		expect(meshOf(findHull("drak_vulture")!).wings).toEqual([]);
	});
	test("the Arrow raises its wings with the landing gear and its canopy with the door", () => {
		expect(meshOf(findHull("anvl_arrow")!).wings.map((w: any) => [w.by, w.across])).toEqual([
			["gear", false],
			["gear", false],
			["door", true],
			["door", true],
		]);
		const door = (state?: string) => hologramData(status(), state ? [{ id: "doors_closed", state }] : null)!.door;
		expect(["off", "moving-off", "on", "moving-on", "unavailable", undefined].map(door)).toEqual([true, true, false, false, false, false]);
	});
	test("the Reliant folds its wings too", () => {
		const reliant = meshOf(findHull("misc_reliant")!).wings;
		// The Reliant is drawn landed: its wings turn upright on the way out.
		expect(reliant.map((w: any) => [w.turn, w.open])).toEqual([[0, Math.PI / 2]]);
		expect(reliant.every((w: any) => w.tri.length > 0)).toBe(true);
	});

	test("every landing gear hangs from a piece that comes before it, and stands under the ship", () => {
		for (const h of HULLS.filter((h: any) => h.moves?.gear)) {
			const m = meshOf(h),
				reach = Math.max(...m.gear.flatMap((g: any) => Array.from(g.tri as Float32Array).filter((_, i) => i % 11 === 0).map(Math.abs))),
				// Lowest point, wings aside: some hang lower than the feet.
				low = (tri: Float32Array) => tri.reduce((a, z, i) => (i % 11 === 2 && Math.abs(tri[i - 2]!) <= reach ? Math.min(a, z) : a), 9);
			expect(m.gear.every((g: any, i: number) => g.on < i && g.tri.every(Number.isFinite)), h.ids[0]).toBe(true);
			expect(Math.min(...m.gear.map((g: any) => low(g.tri))), h.ids[0]).toBeLessThan(low(m.tri));
		}
	});
	test("hovering on turned engines keeps a flame", () => {
		const d = { speed: 0, boost: false, jump: false, engines: true, vtol: true };
		expect(flameOf({ ...d, hull: findHull("drak_cutlass_black") }, 200).len).toBeGreaterThan(flameOf({ ...d, hull: findHull("anvl_arrow") }, 200).len);
	});
});

describe("hologram: views", () => {
	test("turning from any view to any other lands on it", () => {
		const views = Object.values(VIEWPOINTS) as number[][][];
		for (const a of views)
			for (const b of views) {
				const got = mul(turn(between(a, b)), a) as number[][];
				got.flat().forEach((x, i) => expect(x).toBeCloseTo(b.flat()[i], 5));
			}
	});
	test("each view has its name in both languages", () => {
		for (const id of HOLO_VIEWS) for (const lang of ["fr", "en"] as const) expect(I18N[lang][`holo_${id}`], `${lang} ${id}`).toBeTruthy();
	});
	test("each theme has its quantum travel colour", () => {
		const css = fs.readFileSync(new URL("../../src/web/static/style.css", import.meta.url), "utf-8");
		expect(css.match(/--quantum: #[0-9a-f]{6};/g)?.length).toBe(6);
	});
});

describe("ships page", () => {
	const ids = Object.values(SHIP_NAMES as Record<string, Record<string, string>>).flatMap((names) => Object.keys(names));
	test("every name has its own drawing, and every drawing is on the page", () => {
		const known = new Set(HULLS.flatMap((h: { ids: string[] }) => h.ids));
		for (const id of ids) expect(known.has(id), id).toBe(true);
		expect(new Set(ids).size).toBe(ids.length);
		for (const h of HULLS as { ids: string[] }[]) expect(h.ids.some((id) => ids.includes(id)), h.ids[0]).toBe(true);
	});
	test("every text of the page exists in both languages", () => {
		const page = fs.readFileSync(new URL("../../src/web/static/ships.js", import.meta.url), "utf-8");
		const keys = [...page.matchAll(/\bt\("(\w+)"\)/g)].map((m) => m[1] as string);
		for (const m of ["gear", "vtol", "wings", "door"]) keys.push(`shipsMove_${m}`);
		for (const f of ["off", "stop", "cruise", "boost", "quantum"]) keys.push(`shipsFlame_${f}`);
		for (const g of ["moves", "views", "flames", "shields", "hulls", "colours"]) keys.push(`shipsGroup_${g}`);
		for (const s of ["full", "hit", "down", "none"]) keys.push(`shipsShield_${s}`);
		for (const h of ["ok", "warn", "bad"]) keys.push(`shipsHull_${h}`);
		keys.push("shipsZoomIn", "shipsZoomOut", "holo_low");
		for (const lang of ["fr", "en"] as const) for (const k of keys) expect((I18N[lang] as Record<string, unknown>)[k], `${lang} ${k}`).toBeTypeOf("string");
	});
});
