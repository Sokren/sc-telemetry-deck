import { describe, expect, test } from "vitest";
import { FORBIDDEN_REASONS, REFUSAL_ERRORS } from "../../src/web/http.js";
import { OPENAPI } from "./harness.js";

// Codes de refus gelés : les outils externes et les plugins s'appuient dessus. On peut en AJOUTER (ici et dans le
// contrat), jamais en renommer ni en retirer. Ce test échoue si l'un d'eux disparaît du code ou du contrat.
const FROZEN_REASONS = ["level", "lan", "stopped", "view", "pc_only", "dangerous_action"];
const FROZEN_ERRORS = ["unauthorized", "forbidden", "bad_host", "lan_disabled"];

const contractReasons: string[] = OPENAPI.components.schemas.Forbidden.properties.reason.enum;
const description: string = OPENAPI.info.description;

describe("codes de refus gelés", () => {
	test("aucune raison de 403 n'a disparu du code ni du contrat", () => {
		for (const r of FROZEN_REASONS) {
			expect(FORBIDDEN_REASONS, r).toContain(r);
			expect(contractReasons, r).toContain(r);
		}
	});

	test("le contrat décrit toutes les raisons que le code renvoie", () => {
		for (const r of FORBIDDEN_REASONS) expect(contractReasons, r).toContain(r);
	});

	test("aucun code d'erreur de refus n'a disparu du code ; le contrat les nomme tous (EN et FR)", () => {
		for (const e of FROZEN_ERRORS) expect(REFUSAL_ERRORS, e).toContain(e);
		for (const e of REFUSAL_ERRORS) expect(description.match(new RegExp(`\\b${e}\\b`, "g"))?.length ?? 0, e).toBeGreaterThanOrEqual(2);
	});
});
