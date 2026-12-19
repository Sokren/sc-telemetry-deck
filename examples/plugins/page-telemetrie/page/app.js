// SPDX-License-Identifier: MIT
// La page envoie la commande « status » au plugin via l'appli (_sct/cmd) : la réponse est { result }.
// The page sends the « status » command to the plugin through the app (_sct/cmd): the reply is { result }.
const out = document.querySelector("#out");
document.querySelector("#refresh").addEventListener("click", async () => {
	out.textContent = "…";
	const r = await fetch("_sct/cmd", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ command: "status", args: {} }),
	});
	const body = await r.json().catch(() => ({}));
	out.textContent = r.ok ? JSON.stringify(body.result, null, 2) : `${r.status} ${body.error ?? ""}`;
});

// Thème et langue de l'appli (sct.host), appliqués en variables CSS.
// The app's theme and language (sct.host), applied as CSS variables.
// Seules les couleurs au format #rrggbb sont retenues ; le reste est ignoré.
// Only #rrggbb colors are kept; anything else is ignored.
const HEX = /^#[0-9a-f]{6}$/;
const COLOR_KEYS = ["bg", "panel", "card", "line", "text", "muted", "accent", "ok", "warn", "bad"];

function applyHost(message) {
	const root = document.documentElement;
	root.lang = message.lang === "en" ? "en" : "fr";
	root.style.colorScheme = message.theme?.scheme === "light" ? "light" : "dark";
	for (const key of COLOR_KEYS) {
		const value = message.theme?.colors?.[key];
		if (typeof value === "string" && HEX.test(value)) root.style.setProperty(`--${key}`, value);
	}
}

// Seul notre parent (l'appli) peut nous écrire. Une page sandbox a une origine « null » :
// on se fie à event.source, pas à event.origin. / Only our parent (the app) may write to us. A sandboxed page has a
// « null » origin: we trust event.source, not event.origin.
window.addEventListener("message", (event) => {
	if (event.source !== window.parent || event.data?.type !== "sct.host") return;
	applyHost(event.data);
});
