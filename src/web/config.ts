// SPDX-License-Identifier: MPL-2.0
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DEFAULT_GAME_ADDRESS, formatGameAddress, parseGameAddress } from "../game/address.js";
import { parseAuthConfig, type AuthConfig, type Channel, type ChannelMode } from "../game/auth.js";
import { parseAccess, type AccessToken } from "./access.js";
import { legacyDevice, parseDevices, type Device } from "./devices.js";
import { parseSavedPlugins, type SavedPlugin } from "./plugins/manager.js";

/**
 * Réglages de l'appli web, enregistrés dans `settings.json`.
 * `lan` : accès depuis le réseau local ; `lanAll` : sur toutes les interfaces (0.0.0.0, option avancée) ;
 * `lanNetwork` : carte réseau choisie quand il y en a plusieurs.
 */
/** `updateCheck: false` : vérification automatique des nouvelles versions désactivée (absent = activée). */
/** `access` : jetons externes (empreintes seulement, `src/web/access.ts`), absent quand il n'y en a aucun. */
export type WebSettings = {
	port: number;
	lan: boolean;
	lanAll?: boolean;
	lanNetwork?: string;
	/** Jeton admin : tous les droits, accepté seulement depuis le PC. */
	token: string;
	/**
	 * Paired tablets and phones (`src/web/devices.ts`): one token each (its hash only), page rights without the
	 * administration routes; absent when there is none.
	 */
	devices?: Device[];
	/** Dangerous actions from a device: one press like on the PC, never, or (absent) a confirmation on the device. */
	lanDangerous?: "press" | "never";
	updateCheck?: boolean;
	access?: AccessToken[];
	/** Read-only key in the address of the overlay pages (OBS, overlay program), made on first use. PC only. */
	overlayKey?: string;
	/** Plugins activés ou désactivés par le joueur (dossier → empreinte approuvée et droits accordés). */
	plugins?: Record<string, SavedPlugin>;
	/**
	 * Game API passphrase, one per channel (game option « Game Telemetry Passphrase »). Stored as is: it must be sent
	 * back to the game. `lastChannel`: channel of the last accepted passphrase, tried first at the next start.
	 */
	gamePassphrase?: SavedPassphrase;
	/** Where the app finds the game (Options › Game › « Game address »), `host:port`; absent = this PC, port 2942. */
	gameAddress?: string;
	/** Game folders the schema scan reads (Options › Game › « Game schema »), one per channel. */
	schemaFolders?: { live?: string; ptu?: string };
	/**
	 * Local network schemes, on the same port (at least one): HTTPS unless `lanHttps: false` (`src/web/tls.ts`),
	 * plain HTTP only with `lanHttp: true` (devices already paired in HTTP keep working; always written once read,
	 * absent only in settings from before HTTPS). The PC itself stays in HTTP.
	 */
	lanHttps?: boolean;
	lanHttp?: boolean;
	/** The player's own certificate and key (PEM files, e.g. from their OpenBao / Vault PKI), instead of the local one. */
	tlsCert?: string;
	tlsKey?: string;
};

export type SavedPassphrase = {
	live?: string;
	ptu?: string;
	other?: string;
	otherOn?: boolean;
	mode?: ChannelMode;
	lastChannel?: Channel;
};

/** What goes into `settings.json`; `undefined` when there is nothing worth keeping. */
export function savedPassphrase(cfg: AuthConfig): SavedPassphrase | undefined {
	const out: SavedPassphrase = {};
	if (cfg.live) out.live = cfg.live;
	if (cfg.ptu) out.ptu = cfg.ptu;
	if (cfg.other) out.other = cfg.other;
	if (cfg.otherOn) out.otherOn = true;
	if (cfg.mode !== "auto") out.mode = cfg.mode;
	if (cfg.lastGood) out.lastChannel = cfg.lastGood;
	return Object.keys(out).length ? out : undefined;
}

export const DEFAULT_PORT = 8743;
const MIN_TOKEN = 32;

/**
 * Something already reaching the app over the network in settings read from disk: paired devices, the old shared
 * mobile link, or an external token allowed on the local network (a tool on another machine).
 */
function hadDevices(raw: Record<string, unknown>): boolean {
	const lanToken = Array.isArray(raw.access) && raw.access.some((a) => !!a && typeof a === "object" && (a as { lan?: unknown }).lan === true);
	return (
		(Array.isArray(raw.devices) && raw.devices.length > 0) ||
		(raw.devices === undefined && raw.lan === true && typeof raw.mobileToken === "string") ||
		lanToken
	);
}

/** Dossier des réglages : `%APPDATA%\SC Telemetry Deck` (ou le dossier personnel à défaut). */
export function defaultSettingsDir(): string {
	return path.join(process.env.APPDATA ?? os.homedir(), "SC Telemetry Deck");
}

export const newToken = () => crypto.randomBytes(24).toString("base64url");

/** Réécrit `settings.json`. */
export function saveSettings(dir: string, settings: WebSettings): void {
	fs.writeFileSync(path.join(dir, "settings.json"), `${JSON.stringify(settings, null, "\t")}\n`);
}

/**
 * Lit les réglages (dossier et fichier créés au besoin). Champ absent ou invalide → valeur par défaut ;
 * fichier illisible → réglages neufs, l'ancien gardé en `settings.json.bak`. Le résultat est réécrit.
 */
export function loadSettings(dir: string): WebSettings {
	fs.mkdirSync(dir, { recursive: true });
	const file = path.join(dir, "settings.json");
	let raw: Record<string, unknown> = {};
	if (fs.existsSync(file)) {
		const text = fs.readFileSync(file, "utf-8");
		try {
			const parsed: unknown = JSON.parse(text);
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) raw = parsed as Record<string, unknown>;
			else throw new Error("format");
		} catch {
			fs.writeFileSync(`${file}.bak`, text);
		}
	}
	const port = Number.isInteger(raw.port) && (raw.port as number) >= 1 && (raw.port as number) <= 65535 ? (raw.port as number) : DEFAULT_PORT;
	const token = typeof raw.token === "string" && raw.token.length >= MIN_TOKEN ? raw.token : newToken();
	const settings: WebSettings = {
		port,
		lan: raw.lan === true,
		...(typeof raw.lanAll === "boolean" ? { lanAll: raw.lanAll } : {}),
		...(typeof raw.lanNetwork === "string" && raw.lanNetwork ? { lanNetwork: raw.lanNetwork } : {}),
		token,
		...(raw.updateCheck === false ? { updateCheck: false } : {}),
		...(raw.lanDangerous === "press" || raw.lanDangerous === "never" ? { lanDangerous: raw.lanDangerous } : {}),
		// Never both closed: HTTPS turned off means HTTP open. Settings from before HTTPS (`lanHttp` never written)
		// with paired devices or network tokens keep HTTP open, so they (http:// links) still work; otherwise closed. Always
		// written from now on, so devices paired later never reopen HTTP at the next start.
		...(raw.lanHttps === false
			? { lanHttps: false, lanHttp: true }
			: { lanHttp: raw.lanHttp === true || (raw.lanHttp === undefined && hadDevices(raw)) }),
		...(typeof raw.tlsCert === "string" && raw.tlsCert && typeof raw.tlsKey === "string" && raw.tlsKey
			? { tlsCert: raw.tlsCert, tlsKey: raw.tlsKey }
			: {}),
	};
	const devices = parseDevices(raw.devices);
	// Before paired devices: the old shared mobile link, when the network access was on, becomes one device
	// (« old link ») that the player can remove; otherwise it simply ends.
	const old = raw.mobileToken;
	if (raw.devices === undefined && raw.lan === true && typeof old === "string" && old.length >= MIN_TOKEN && old !== token)
		devices.push(legacyDevice(old, new Date().toISOString()));
	if (devices.length) settings.devices = devices;
	const access = parseAccess(raw.access);
	if (access.length) settings.access = access;
	if (typeof raw.overlayKey === "string" && raw.overlayKey.length >= MIN_TOKEN && raw.overlayKey !== token) settings.overlayKey = raw.overlayKey;
	const plugins = parseSavedPlugins(raw.plugins);
	if (Object.keys(plugins).length) settings.plugins = plugins;
	const pass = savedPassphrase(parseAuthConfig(raw.gamePassphrase));
	if (pass) settings.gamePassphrase = pass;
	if (typeof raw.gameAddress === "string") {
		const addr = parseGameAddress(raw.gameAddress);
		if (addr && formatGameAddress(addr) !== DEFAULT_GAME_ADDRESS) settings.gameAddress = formatGameAddress(addr);
	}
	const folders = raw.schemaFolders as Record<string, unknown> | undefined;
	if (folders && typeof folders === "object") {
		const kept: { live?: string; ptu?: string } = {};
		for (const c of ["live", "ptu"] as const) if (typeof folders[c] === "string" && folders[c]) kept[c] = folders[c] as string;
		if (Object.keys(kept).length) settings.schemaFolders = kept;
	}
	saveSettings(dir, settings);
	return settings;
}
