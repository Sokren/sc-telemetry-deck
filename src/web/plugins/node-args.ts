// SPDX-License-Identifier: MPL-2.0
import { spawnSync } from "node:child_process";

/** Node version that added network to its permission model (`--allow-net`); older versions refuse the flag. */
const ALLOW_NET_SINCE = 25;
const majors = new Map<string, number | undefined>();

/** Major version of the Node executable that will run a plugin (cached per path); `undefined` if it cannot be read. */
export function nodeMajor(file: string): number | undefined {
	if (majors.has(file)) return majors.get(file);
	let major: number | undefined;
	try {
		const r = spawnSync(file, ["--version"], { encoding: "utf8", shell: false, windowsHide: true, timeout: 5000 });
		const m = /^v(\d+)\./.exec(r.stdout?.trim() ?? "");
		major = m ? Number(m[1]) : undefined;
	} catch {
		major = undefined;
	}
	majors.set(file, major);
	return major;
}

/**
 * Command line of a Node plugin: Node's permission model limits files to the plugin's folder (read) and its `data`
 * folder (write). From Node 25 on, the same model also blocks the network: `--allow-net` keeps it open, so the plugin
 * can reach the app's API and open its page port, as with older Node versions. Node then writes an experimental
 * warning (two lines) at each start, which the plugin's log would count as errors: `--disable-warning` drops that kind
 * of warning only, the plugin's own errors still show.
 */
export function nodePluginArgs(major: number | undefined, root: string, dataDir: string, script: string, args: string[]): string[] {
	const net = major !== undefined && major >= ALLOW_NET_SINCE ? ["--allow-net", "--disable-warning=ExperimentalWarning"] : [];
	return ["--permission", `--allow-fs-read=${root}`, `--allow-fs-write=${dataDir}`, ...net, script, ...args];
}
