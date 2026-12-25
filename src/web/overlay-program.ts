// SPDX-License-Identifier: MPL-2.0
// The optional overlay program (`overlay` folder next to the app): a browser page cannot be a see-through window that
// lets the mouse go to the game, so a small separate program does it. The app only starts it; it reads the overlays
// through the API, never touches the game, and stops by itself once the app is closed.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { OverlayProgram } from "./routes/overlays.js";

export const OVERLAY_EXE = "SC Telemetry Overlay.exe";

export function overlayProgram(dir: string | undefined, onError: (message: string) => void = () => {}, run: typeof spawn = spawn): OverlayProgram {
	const file = dir ? path.join(dir, OVERLAY_EXE) : undefined;
	const installed = () => file !== undefined && fs.existsSync(file);
	return {
		installed,
		start() {
			if (!file || !installed()) return false;
			// Electron would run as plain Node.js with this variable set (some development tools set it).
			const { ELECTRON_RUN_AS_NODE: _node, ...env } = process.env;
			try {
				const child = run(file, [], { cwd: dir, env: { ...env, SCTD_APP_PID: String(process.pid) }, detached: true, stdio: "ignore" });
				child.on("error", (e) => onError(e.message));
				child.unref();
				return true;
			} catch (e) {
				onError((e as Error).message);
				return false;
			}
		},
	};
}
