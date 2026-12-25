// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { send } from "./http.js";

const TYPES: Record<string, string> = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".webp": "image/webp",
	".ico": "image/x-icon",
	".woff": "font/woff",
};

/**
 * Sert les fichiers de la page (sans jeton : ils ne contiennent aucune donnée du jeu).
 * Seuls les fichiers présents dans `dir` au démarrage sont servis ; `/` → `index.html`.
 * `framesAllowed`: a plugin page is accepted; the HTML page may then frame the app's own address only (`'self'`, relay
 * path `/plugin-pages/…`, on the PC too), never a plugin's port nor any other address (`frame-src`, set at each load).
 */
export function staticFiles(dir: string, framesAllowed: () => boolean = () => false): (req: IncomingMessage, res: ServerResponse) => boolean {
	const files = new Map<string, string>();
	for (const name of fs.readdirSync(dir)) {
		const type = TYPES[path.extname(name)];
		if (type) files.set(`/${name}`, type);
	}
	return (req, res) => {
		if (req.method !== "GET") return false;
		const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
		const name = pathname === "/" ? "/index.html" : pathname;
		const type = files.get(name);
		if (!type) return false;
		const data = fs.readFileSync(path.join(dir, name.slice(1)));
		if (type.startsWith("text/html")) {
			const frameSrc = framesAllowed() ? "'self'" : "'none'";
			res.writeHead(200, { "cache-control": "no-store", "content-type": type, "content-security-policy": `frame-src ${frameSrc}` });
			res.end(data);
			return true;
		}
		send(res, { status: 200, data, contentType: type });
		return true;
	};
}
