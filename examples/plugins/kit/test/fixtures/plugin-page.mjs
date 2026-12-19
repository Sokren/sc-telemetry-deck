// SPDX-License-Identifier: MIT
// Fixture de test : une page dans ./page / Test fixture: one page in ./page.
import { startPlugin } from "../../sct-plugin-kit.mjs";

await startPlugin({ contract: "1.17.0", page: { dir: "page" } });
