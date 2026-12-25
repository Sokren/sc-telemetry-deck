import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";
import { nodeMajor, nodePluginArgs } from "../../src/web/plugins/node-args.js";

// Node 25 added network to its permission model: without --allow-net, a Node plugin can neither call the app's API
// nor open its page port. Node 24 does not know the flag and refuses to start with it.
describe("command line of a Node plugin", () => {
	const root = "C:\\plugins\\demo";
	const data = "C:\\plugins\\demo\\data";

	test("Node 25 and later: network allowed, files still limited to the plugin's folder", () => {
		expect(nodePluginArgs(26, root, data, "main.mjs", ["8000"])).toEqual([
			"--permission",
			`--allow-fs-read=${root}`,
			`--allow-fs-write=${data}`,
			"--allow-net",
			"--disable-warning=ExperimentalWarning",
			"main.mjs",
			"8000",
		]);
		expect(nodePluginArgs(25, root, data, "main.mjs", [])).toContain("--allow-net");
	});

	test("Node 24 and older, or an unknown version: no --allow-net (the flag does not exist there)", () => {
		expect(nodePluginArgs(24, root, data, "main.mjs", [])).toEqual(["--permission", `--allow-fs-read=${root}`, `--allow-fs-write=${data}`, "main.mjs"]);
		expect(nodePluginArgs(undefined, root, data, "main.mjs", [])).not.toContain("--allow-net");
	});

	test("Node's own warning about --allow-net is not written as a plugin error, the plugin's errors still are", () => {
		const args = nodePluginArgs(25, root, data, "main.mjs", []).filter((a) => a.startsWith("--disable-warning"));
		const code = 'process.emitWarning("The flag --allow-net is under experimental phase.", "ExperimentalWarning"); console.error("own error");';
		const r = spawnSync("node", [...args, "-e", code], { encoding: "utf8" });
		expect(r.stderr.trim()).toBe("own error");
	});

	test("the major version is read from the Node that will run the plugin", () => {
		expect(nodeMajor(process.execPath)).toBe(Number(process.versions.node.split(".")[0]));
		expect(nodeMajor("C:\\does-not-exist\\node.exe")).toBeUndefined();
	});
});
