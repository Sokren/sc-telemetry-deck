// SPDX-License-Identifier: MPL-2.0
// Tuto « Activer la télémétrie » : Star Citizen 5.0 (options du jeu, ou user.cfg), d'après le guide officiel de CIG,
// et 4.10.3 (variable d'environnement). L'appli ne touche à aucun fichier du jeu : elle explique, le joueur agit.

const CFG_LINES = ["server.game.telemetry.enabled = 1", "server.game.telemetry.trigger.actions.enabled = 1", "server.game.telemetry.debug.displayinfo = 1"].join("\n");
const DEFAULT_DIR = "C:\\Program Files\\Roberts Space Industries\\StarCitizen\\PTU\\";
const LIVE_COMMAND = "setx GRPC_CLIENT_SERVER_ENABLED true";
const LOG_LINE = "<GameTelemetry> Local services server is running on 127.0.0.1:2942";
const OFFICIAL_GUIDE = "https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/#enable-the-service";

const el = (tag, cls, text) => {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text !== undefined) e.textContent = text;
	return e;
};

/**
 * @param {object} o
 * @param {HTMLDialogElement} o.dialog
 * @param {(key: string) => string} o.t
 * @param {() => string} o.readme lien vers la section du README dans la langue de la page
 */
export function createSetup({ dialog, t, readme }) {
	/** Ligne à copier : texte sélectionnable + bouton « Copier » (sélectionne le texte si le presse-papiers est refusé, ex. en http sur le réseau). */
	const copyLine = (text) => {
		const row = el("div", "setup-copy");
		const code = el("code", text.includes("\n") ? "multi" : "", text);
		const b = el("button", "", t("copy"));
		b.type = "button";
		b.addEventListener("click", async () => {
			try {
				await navigator.clipboard.writeText(text);
				b.textContent = t("copied");
				setTimeout(() => (b.textContent = t("copy")), 1500);
			} catch {
				const range = document.createRange();
				range.selectNodeContents(code);
				getSelection()?.removeAllRanges();
				getSelection()?.addRange(range);
			}
		});
		row.append(code, b);
		return row;
	};

	function render() {
		const steps = el("ol", "setup-steps");
		const step = (...parts) => {
			const li = el("li");
			li.append(...parts);
			steps.append(li);
		};
		for (const k of ["setupStep1", "setupStep2", "setupStep3", "setupStep4", "setupStep5"]) step(t(k));

		const cfg = el("div", "setup-live");
		cfg.append(
			el("h3", "", t("setupCfgTitle")),
			el("p", "", t("setupCfgDir")),
			copyLine(DEFAULT_DIR),
			el("small", "", t("setupCfgHint")),
			el("p", "", t("setupCfgFile")),
			copyLine(CFG_LINES),
		);

		const check = el("p", "setup-check", t("setupCheck"));
		check.append(el("code", "", LOG_LINE));

		const live = el("div", "setup-live");
		live.append(el("h3", "", t("setupLiveTitle")), el("p", "", t("setupLive")), copyLine(LIVE_COMMAND));

		const links = el("p", "links");
		for (const [key, href] of [["setupOfficial", OFFICIAL_GUIDE], ["setupReadme", readme()]]) {
			const a = el("a", "", t(key));
			a.href = href;
			a.target = "_blank";
			a.rel = "noopener";
			links.append(a, " ");
		}

		const close = el("form");
		close.method = "dialog";
		const b = el("button", "", t("close"));
		b.type = "submit";
		close.append(b);

		const title = el("h2", "", t("setupTitle"));
		title.id = "setup-title";
		dialog.replaceChildren(title, el("p", "setup-intro", t("setupIntro")), steps, cfg, check, live, el("p", "setup-note", t("setupNote")), links, close);
	}

	return {
		open() {
			render();
			if (!dialog.open) dialog.showModal();
		},
		/** Changement de langue : refaire la fenêtre si elle est ouverte. */
		applyTexts() {
			if (dialog.open) render();
		},
	};
}
