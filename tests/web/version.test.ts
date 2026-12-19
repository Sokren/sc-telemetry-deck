import { describe, expect, test } from "vitest";
import { VERSION } from "../../src/web/server-core.js";

describe("numéro de version", () => {
	// Since 0.5.1 the Stream Deck plugin is no longer released with the app: it stays at 0.5.0.0 and is not
	// required to match the web app's version any more.
	test("forme X.Y.Z, avec une préversion facultative (-beta.N, -rc.N) ou -dev entre deux versions", () => {
		expect(VERSION).toMatch(/^\d+\.\d+\.\d+(-(alpha|beta|rc)\.\d+|-dev)?$/);
	});
});
