// SPDX-License-Identifier: MPL-2.0
// Makes the optional overlay program: dist-overlay/overlay (official Electron, renamed, with our few files) and
// dist/sc-telemetry-overlay-<version>.zip, whose `overlay` folder goes next to the app.
// Options: --electron <folder that holds electron.exe> (otherwise downloaded with npm), --no-zip.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ELECTRON = "45.8.2";
/** Not 3.1.3 nor 3.1.4: npm marks their Windows builds as unstable. */
const KOFFI = "3.1.6";
/** Languages kept from Electron's own texts (its other 50 or so only add weight). */
const LOCALES = new Set(["en-US.pak", "en-GB.pak", "fr.pak"]);

if (process.platform !== "win32") throw new Error("Windows-only build / construction sous Windows seulement");
const at = process.argv.indexOf("--electron");
let dist = at > 0 ? process.argv[at + 1] : undefined;
const version = /export const VERSION = "([^"]+)"/.exec(fs.readFileSync("src/web/server-core.ts", "utf-8"))?.[1];
if (!version) throw new Error("VERSION not found in src/web/server-core.ts");

if (!dist) {
	// Kept apart from the project's own packages: only this build needs it.
	const cache = path.resolve("dist-overlay", ".electron");
	const pkg = path.join(cache, "node_modules", "electron");
	dist = path.join(pkg, "dist");
	if (!fs.existsSync(path.join(dist, "electron.exe"))) {
		fs.mkdirSync(cache, { recursive: true });
		execFileSync("npm", ["install", "--prefix", `"${cache}"`, "--no-audit", "--no-fund", "--save-exact", `electron@${ELECTRON}`], { stdio: "inherit", shell: true });
		execFileSync(process.execPath, [path.join(pkg, "install.js")], { stdio: "inherit" });
	}
}
if (!fs.existsSync(path.join(dist, "electron.exe"))) throw new Error(`electron.exe not found in ${dist}`);

const stage = path.join("dist-overlay", "overlay");
fs.rmSync(stage, { recursive: true, force: true });
fs.cpSync(dist, stage, { recursive: true });
fs.renameSync(path.join(stage, "electron.exe"), path.join(stage, "SC Telemetry Overlay.exe"));
fs.rmSync(path.join(stage, "resources", "default_app.asar"), { force: true });
for (const f of fs.readdirSync(path.join(stage, "locales"))) if (!LOCALES.has(f)) fs.rmSync(path.join(stage, "locales", f));
const app = path.join(stage, "resources", "app");
fs.cpSync("overlay", app, { recursive: true });
// Koffi asks Windows for the state of our shortcut keys (overlay/keys.js); only its files for this Windows are kept.
const libs = path.resolve("dist-overlay", ".libs");
const kept = path.join(libs, "node_modules", "koffi", "package.json");
if (!fs.existsSync(kept) || JSON.parse(fs.readFileSync(kept, "utf-8")).version !== KOFFI) {
	fs.mkdirSync(libs, { recursive: true });
	execFileSync("npm", ["install", "--prefix", `"${libs}"`, "--no-audit", "--no-fund", "--ignore-scripts", "--save-exact", `koffi@${KOFFI}`], { stdio: "inherit", shell: true });
}
for (const name of ["koffi", path.join("@koromix", "koffi-win32-x64")]) {
	const from = path.join(libs, "node_modules", name);
	if (!fs.existsSync(from)) throw new Error(`${name} not found in ${libs}`);
	const skip = ["vendor", "doc"].map((d) => path.join(from, d));
	fs.cpSync(from, path.join(app, "node_modules", name), { recursive: true, filter: (f) => !skip.includes(f) });
}
const manifest = JSON.parse(fs.readFileSync("overlay/package.json", "utf-8"));
fs.writeFileSync(path.join(app, "package.json"), `${JSON.stringify({ ...manifest, version }, null, "\t")}\n`);
// Electron and Chromium keep their own notices (LICENSE, LICENSES.chromium.html); ours next to them.
fs.renameSync(path.join(stage, "LICENSE"), path.join(stage, "LICENSE.electron.txt"));
fs.copyFileSync("LICENSE", path.join(stage, "LICENSE.txt"));

if (process.argv.includes("--no-zip")) console.log(`OK: ${stage}`);
else {
	fs.mkdirSync("dist", { recursive: true });
	const zip = path.resolve("dist", `sc-telemetry-overlay-${version}.zip`);
	fs.rmSync(zip, { force: true });
	execFileSync(path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe"), ["-a", "-c", "-f", zip, "-C", "dist-overlay", "overlay"], { stdio: "inherit" });
	console.log(`\nOK: ${path.relative(".", zip)} (${Math.round(fs.statSync(zip).size / 1e6)} MB)`);
}
