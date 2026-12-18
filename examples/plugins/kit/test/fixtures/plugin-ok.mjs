// SPDX-License-Identifier: MIT
// Fixture de test : commandes seulement, sans page / Test fixture: commands only, no page.
import { startPlugin } from "../../sct-plugin-kit.mjs";

await startPlugin({
	contract: "1.17.0",
	commands: {
		sum: ({ a, b }) => a + b,
	},
});
