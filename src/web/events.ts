// SPDX-License-Identifier: MPL-2.0
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Lang } from "../catalog/labels.js";
import { DISPLAY_VALUES } from "../display/values.js";
import type { GameApi } from "../game/types.js";
import { SHIP_FUNCTION_IDS } from "../ship/functions.js";
import type { ConditionTracker } from "../display/condition.js";
import type { CountermeasureTracker } from "../display/countermeasures.js";
import type { TelemetryHub } from "../telemetry/hub.js";
import type { Tile } from "./layout.js";
import type { MorseControl } from "./morse-control.js";
import type { Can } from "./rights.js";
import { characterOf, gameOf, shipStatusOf } from "./panels.js";
import { shipStateOf } from "./routes/ship.js";
import { vitalOf } from "./routes/vitals.js";
import { renderTile, type TileFeedback, tileNeedsHold } from "./tiles.js";

export type EventHubDeps = {
	hub: Pick<TelemetryHub, "subscribe" | "section">;
	game: Pick<GameApi, "trigger">;
	morse: MorseControl;
	layout: () => readonly Tile[];
	status: () => unknown;
	/** Contre-mesures : plus grand stock vu par modèle de vaisseau (partagé avec l'API). */
	countermeasures?: CountermeasureTracker;
	/** Character condition (alive, downed, dead), shared with the API. */
	condition?: ConditionTracker;
	/** Vues « Ma vue » dans la langue du client (`{ views }`, envoyées à la connexion et quand elles changent). */
	views?: (lang: Lang) => unknown;
	/** Intervalle minimal entre deux envois (défaut 250 ms). */
	intervalMs?: number;
};

/** `tokenId` : jeton externe qui a ouvert le flux (fermé si ce jeton est révoqué ou modifié). */
/** `seeViews` : ce que ce client voit des vues (`null` : aucune) ; absent = toutes (jeton principal). */
type Client = {
	res: ServerResponse;
	remote: string;
	lang: Lang;
	status?: string;
	tiles: string[];
	state?: string;
	views?: string;
	tokenId?: string;
	seeViews?: ((all: unknown) => unknown) | null;
	/** Droits d'un jeton externe : le flux n'envoie que ce qu'ils permettent de lire ; absent = tout (appli). */
	can?: Can;
	/** Plugin whose own token opened the stream: it receives its page's commands (`page.command`). */
	plugin?: string;
};

const PING_MS = 15_000;

/**
 * Flux temps réel (Server-Sent Events) : état de l'appli, images des tuiles qui changent,
 * constantes et fonctions vaisseau, retours d'appui. Abonné au flux du jeu tant qu'un client écoute.
 */
export class EventHub {
	readonly #clients = new Set<Client>();
	readonly #interval: number;
	#unsubscribe: (() => void)[] = [];
	#timer: ReturnType<typeof setTimeout> | undefined;
	#ping: ReturnType<typeof setInterval> | undefined;
	#lastFlush = Number.NEGATIVE_INFINITY;

	constructor(private readonly deps: EventHubDeps) {
		this.#interval = deps.intervalMs ?? 250;
	}

	connect(
		req: IncomingMessage,
		res: ServerResponse,
		lang: Lang,
		tokenId?: string,
		seeViews?: ((all: unknown) => unknown) | null,
		access?: { can: Can; rev: string; plugin?: string },
	): void {
		res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", connection: "keep-alive" });
		const client: Client = {
			res,
			remote: req.socket?.remoteAddress ?? "",
			lang,
			tiles: [],
			...(tokenId ? { tokenId } : {}),
			...(seeViews !== undefined ? { seeViews } : {}),
			...(access ? { can: access.can } : {}),
			...(access?.plugin ? { plugin: access.plugin } : {}),
		};
		this.#clients.add(client);
		// Jeton externe : ses droits d'abord (`rev`), pour qu'un outil sache s'il doit relire /access/me. Un changement
		// de droits ferme le flux ; l'outil se reconnecte et reçoit le nouveau `rev`.
		if (access) this.#write(client, "access", { rev: access.rev });
		if (this.#clients.size === 1) this.#start();
		req.on("close", () => this.#remove(client));
		this.#send(client);
	}

	/** Adresses distantes des pages connectées (appareils, jamais affichées). */
	remotes(): string[] {
		return [...this.#clients].map((c) => c.remote);
	}

	/** Marks of the open streams (`tokenId`), e.g. `device:<id>` for a paired device. */
	streamIds(): string[] {
		return [...this.#clients].flatMap((c) => (c.tokenId ? [c.tokenId] : []));
	}

	/** Retour ✔ / ⚠ d'un appui de tuile, pour toutes les pages connectées. */
	feedback(index: number, feedback: TileFeedback): void {
		// Comme les images des touches : réservé à qui lit le vaisseau.
		for (const c of this.#clients) if (!c.can || c.can["read.ship"] === true) this.#write(c, "feedback", { index, ...feedback });
	}

	/** Event for one plugin only, on the streams its own token opened; false when it has none open. */
	sendToPlugin(plugin: string, event: string, data: unknown): boolean {
		let sent = false;
		for (const c of this.#clients) {
			if (c.plugin !== plugin) continue;
			this.#write(c, event, data);
			sent = true;
		}
		return sent;
	}

	/** Renvoie aux pages ce qui a changé hors du flux du jeu (ex. capacité « actions »). */
	refresh(): void {
		if (this.#clients.size > 0) this.#schedule();
	}

	/** Ferme les flux ouverts avec ce jeton externe (révoqué ou modifié). */
	closeFor(tokenId: string): void {
		for (const c of [...this.#clients].filter((x) => x.tokenId === tokenId)) {
			c.res.end();
			this.#remove(c);
		}
	}

	close(): void {
		for (const c of [...this.#clients]) {
			c.res.end();
			this.#remove(c);
		}
	}

	#start(): void {
		const changed = () => this.#schedule();
		this.#unsubscribe = [this.deps.hub.subscribe(changed), this.deps.morse.onChange(changed)];
		this.#ping = setInterval(() => {
			for (const c of this.#clients) c.res.write(": ping\n\n");
		}, PING_MS);
	}

	#remove(client: Client): void {
		if (!this.#clients.delete(client) || this.#clients.size > 0) return;
		this.#unsubscribe.forEach((u) => u());
		this.#unsubscribe = [];
		clearInterval(this.#ping);
		clearTimeout(this.#timer);
		this.#timer = undefined;
	}

	#schedule(): void {
		if (this.#timer) return;
		const wait = Math.max(0, this.#lastFlush + this.#interval - Date.now());
		this.#timer = setTimeout(() => {
			this.#timer = undefined;
			this.#lastFlush = Date.now();
			for (const c of this.#clients) this.#send(c);
		}, wait);
	}

	/** Envoie au client ce qui a changé depuis son dernier envoi. */
	#send(c: Client): void {
		const may = (right: string) => !c.can || c.can[right] === true;
		const status = JSON.stringify(this.deps.status());
		if (may("read.status") && status !== c.status) {
			c.status = status;
			this.#writeRaw(c, "status", status);
		}
		if (this.deps.views && c.seeViews !== null) {
			const all = this.deps.views(c.lang);
			const views = JSON.stringify(c.seeViews ? c.seeViews(all) : all);
			if (views !== c.views) {
				c.views = views;
				this.#writeRaw(c, "views", views);
			}
		}
		const ctx = { hub: this.deps.hub, morse: this.deps.morse, lang: c.lang };
		// Images des touches : l'état du vaisseau et du perso en clair, donc réservées à qui lit le vaisseau.
		if (may("read.ship")) {
			this.deps.layout().forEach((tile, index) => {
				const image = renderTile(tile, ctx);
				if (image !== c.tiles[index]) {
					c.tiles[index] = image;
					this.#write(c, "tile", { index, image, ...(tileNeedsHold(tile) ? { hold: true } : {}) });
				}
			});
		}
		const actor = this.deps.hub.section("actor");
		// Chaque partie de « state » suit le droit de lecture de la route équivalente (absente, pas null, sans le droit).
		const state = JSON.stringify({
			...(may("read.character") ? { vitals: DISPLAY_VALUES.map((id) => vitalOf(id, actor, c.lang)) } : {}),
			...(may("read.ship") ? { ship: SHIP_FUNCTION_IDS.map((id) => shipStateOf(id, this.deps.hub, c.lang)) } : {}),
			...(may("read.character") ? { character: characterOf(actor, c.lang, this.deps.condition?.current(actor)) } : {}),
			// État du jeu, menu ouvert, performances (section `game`, build 13273298).
			...(may("read.game") ? { game: gameOf(this.deps.hub.section("game"), c.lang) } : {}),
			// Morse en cours (cases morse des vues : allumées pendant l'envoi, lettre et signe en cours).
			...(may("read.status") || may("morse.send")
				? {
						morse: {
							playing: this.deps.morse.playing,
							text: this.deps.morse.text,
							light: this.deps.morse.light,
							progress: this.deps.morse.progress ?? null,
						},
					}
				: {}),
			...(may("read.ship")
				? {
						shipStatus: shipStatusOf(
							this.deps.hub.section("vehicle"),
							actor,
							c.lang,
							this.deps.countermeasures && { weapons: this.deps.hub.section("weapons"), tracker: this.deps.countermeasures },
						),
					}
				: {}),
		});
		if (state !== c.state) {
			c.state = state;
			this.#writeRaw(c, "state", state);
		}
	}

	#write(c: Client, event: string, data: unknown): void {
		this.#writeRaw(c, event, JSON.stringify(data));
	}

	#writeRaw(c: Client, event: string, json: string): void {
		c.res.write(`event: ${event}\ndata: ${json}\n\n`);
	}
}
