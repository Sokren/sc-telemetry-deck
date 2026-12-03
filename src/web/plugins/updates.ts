// SPDX-License-Identifier: MPL-2.0
import { CHECK_EVERY_MS, fetchLatestRelease, type LatestRelease } from "../update-check.js";

/**
 * New versions of plugins that declare `updates.github` (a public repository): read from its GitHub releases, in the
 * background, once a day per repository, and only while the app's update check is on. Nothing is downloaded or sent:
 * the player is shown the release page.
 */

/** GitHub `owner/name`: letters, digits, `-` (owner), plus `.` and `_` (name); never `.` or `..`. */
export const GITHUB_REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/(?!\.\.?$)[A-Za-z0-9._-]{1,100}$/;

export const releasesApi = (repo: string) => `https://api.github.com/repos/${repo}/releases?per_page=30`;
const releasePage = (repo: string) => `https://github.com/${repo}/releases/`;
/** GitHub out of reach or limited: tried again after this long. */
const RETRY_MS = 60 * 60_000;

type Known = { release?: LatestRelease; checkedAt: number; ok: boolean };

export class PluginUpdates {
	readonly #known = new Map<string, Known>();
	readonly #running = new Set<string>();
	readonly #latest: (repo: string) => Promise<LatestRelease>;
	readonly #now: () => number;
	readonly #every: number;

	constructor(
		private readonly o: {
			/** The app's update check is on (setting). */
			auto: () => boolean;
			latest?: (repo: string) => Promise<LatestRelease>;
			now?: () => number;
			everyMs?: number;
			/** A repository's answer arrived (the plugin list changes). */
			onChange?: () => void;
		},
	) {
		this.#latest = o.latest ?? ((repo) => fetchLatestRelease(fetch, releasesApi(repo), releasePage(repo)));
		this.#now = o.now ?? Date.now;
		this.#every = o.everyMs ?? CHECK_EVERY_MS;
	}

	/**
	 * Latest stable release known for this repository (`undefined`: not read yet, none, or update check off). Reads it
	 * again in the background when the last read is older than a day (an hour after a failure).
	 */
	get(repo: string): LatestRelease | undefined {
		if (!this.o.auto()) return undefined;
		const k = this.#known.get(repo);
		const due = !k || this.#now() - k.checkedAt >= (k.ok ? this.#every : RETRY_MS);
		if (due && !this.#running.has(repo)) {
			this.#running.add(repo);
			void this.#latest(repo)
				.then(
					(release) => this.#known.set(repo, { release, checkedAt: this.#now(), ok: true }),
					// Keep the last answer known.
					() => this.#known.set(repo, { release: k?.release, checkedAt: this.#now(), ok: false }),
				)
				.finally(() => {
					this.#running.delete(repo);
					this.o.onChange?.();
				});
		}
		return k?.release;
	}
}
