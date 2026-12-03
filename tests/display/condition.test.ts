import { describe, expect, test } from "vitest";
import { ConditionTracker } from "../../src/display/condition.js";

const actor = (health: number | undefined, max = 100) => ({ vitals: { health: health === undefined ? { max } : { current: health, max } } });
const events = (...types: string[]) => ({ events: { events: types.map((t) => ({ type: `GAME_EVENT_TYPE_${t}` })) } });

describe("character condition: alive, downed, dead", () => {
	test("no character: unknown; character with health: alive", () => {
		const c = new ConditionTracker();
		expect(c.current(undefined)).toBe("unknown");
		c.observe({ actor: actor(100) });
		expect(c.current(actor(100))).toBe("alive");
	});

	test("ACTOR_DOWNED: downed, even if health stays above 0", () => {
		const c = new ConditionTracker();
		c.observe({ actor: actor(40) });
		c.observe(events("ACTOR_DOWNED"));
		expect(c.current(actor(40))).toBe("downed");
		c.observe({ actor: actor(35) }); // still bleeding
		expect(c.current(actor(35))).toBe("downed");
	});

	test("downed then health rises (healed, medpen): alive again", () => {
		const c = new ConditionTracker();
		c.observe({ ...events("ACTOR_DOWNED"), actor: actor(20) });
		c.observe({ actor: actor(18) });
		c.observe({ actor: actor(19) }); // tiny change: not a heal
		expect(c.current(actor(19))).toBe("downed");
		c.observe({ actor: actor(45) });
		expect(c.current(actor(45))).toBe("alive");
	});

	test("ACTOR_DEAD: dead until a spawn, a respawn, or health back above 0", () => {
		const c = new ConditionTracker();
		c.observe({ actor: actor(10) });
		c.observe(events("ACTOR_DEAD"));
		expect(c.current(actor(10))).toBe("dead");
		c.observe(events("ACTOR_RESPAWN"));
		expect(c.current(actor(100))).toBe("alive");
		c.observe(events("ACTOR_DEAD"));
		c.observe(events("ACTOR_SPAWN"));
		expect(c.current(actor(100))).toBe("alive");
	});

	test("health 0 without events (4.10.3 sends none): downed, never dead; back to 100 at respawn: alive", () => {
		const c = new ConditionTracker();
		c.observe({ actor: actor(30) });
		c.observe({ actor: actor(undefined) }); // 0 is not sent (proto3)
		expect(c.current(actor(undefined))).toBe("downed");
		c.observe({ actor: actor(undefined) }); // still 0 while dead, about 40 s
		expect(c.current(actor(undefined))).toBe("downed");
		c.observe({ actor: actor(100) });
		expect(c.current(actor(100))).toBe("alive");
	});

	test("ACTOR_DOWNED then health 0 (the real sequence): stays downed; ACTOR_DEAD then: dead", () => {
		const c = new ConditionTracker();
		c.observe({ actor: actor(12) });
		c.observe({ ...events("ACTOR_DOWNED"), actor: actor(5) });
		c.observe({ actor: actor(undefined) });
		expect(c.current(actor(undefined))).toBe("downed");
		c.observe(events("ACTOR_DEAD"));
		c.observe({ actor: actor(undefined) });
		expect(c.current(actor(undefined))).toBe("dead");
		c.observe({ actor: actor(100) });
		expect(c.current(actor(100))).toBe("alive");
	});

	test("frame without vitals (partial frame): nothing changes", () => {
		const c = new ConditionTracker();
		c.observe(events("ACTOR_DOWNED"));
		c.observe({ actor: { state: { locomotion: "ACTOR_LOCOMOTION_STATE_ON_FOOT" } } });
		c.observe({ vehicle: {} });
		expect(c.current({ state: {} })).toBe("downed");
	});

	test("unknown event types are ignored (open enum)", () => {
		const c = new ConditionTracker();
		c.observe({ actor: actor(100) });
		c.observe({ events: { events: [{ type: "GAME_EVENT_TYPE_SOMETHING_NEW" }, { type: 99 }, null] } });
		expect(c.current(actor(100))).toBe("alive");
	});
});

describe("character condition: review of the death rule", () => {
	test("ACTOR_DEAD while the last health is still above 0: stays dead until health rises", () => {
		const c = new ConditionTracker();
		c.observe({ actor: actor(10) });
		c.observe({ ...events("ACTOR_DEAD"), actor: actor(10) });
		c.observe({ actor: actor(10) });
		expect(c.current(actor(10))).toBe("dead");
		c.observe({ actor: actor(100) });
		expect(c.current(actor(100))).toBe("alive");
	});
});
