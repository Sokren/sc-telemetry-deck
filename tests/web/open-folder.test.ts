// SPDX-License-Identifier: MPL-2.0
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FOREGROUND_SCRIPT, foregroundArgs, openFolderInFront } from "../../src/web/open-folder.js";

describe("openFolderInFront", () => {
	it("passes the folder through the environment, never in the script", () => {
		const calls: { cmd: string; args: string[]; env?: NodeJS.ProcessEnv }[] = [];
		const dir = path.join(os.tmpdir(), "sctd-open-folder-test", "a'b; c");
		const run = ((cmd: string, args: string[], o: { env?: NodeJS.ProcessEnv }) => {
			calls.push({ cmd, args, env: o.env });
			return { on: () => undefined, unref: () => undefined };
		}) as never;
		openFolderInFront(dir, run);
		expect(calls).toHaveLength(1);
		expect(calls[0].cmd).toBe("powershell.exe");
		expect(calls[0].env?.SCTD_OPEN_DIR).toBe(dir);
		const script = Buffer.from(calls[0].args.at(-1) ?? "", "base64").toString("utf16le");
		expect(script).toBe(FOREGROUND_SCRIPT);
		expect(script).not.toContain(dir);
	});

	it("falls back to explorer.exe when PowerShell cannot start", () => {
		const calls: string[] = [];
		const run = ((cmd: string) => {
			calls.push(cmd);
			if (cmd === "powershell.exe") throw new Error("ENOENT");
			return { on: () => undefined, unref: () => undefined };
		}) as never;
		openFolderInFront(path.join(os.tmpdir(), "sctd-open-folder-test"), run);
		expect(calls).toEqual(["powershell.exe", "explorer.exe"]);
	});

	it("encodes the script for -EncodedCommand", () => {
		expect(foregroundArgs()).toContain("-EncodedCommand");
	});
});
