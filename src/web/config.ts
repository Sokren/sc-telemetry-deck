// SPDX-License-Identifier: MPL-2.0
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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
	/** Plugins activés ou désactivés par le joueur (dossier → empreinte approuvée et droits accordés). */
	plugins?: Record<string, SavedPlugin>;
	/**
	 * Game API passphrase, one per channel (game option « Game Telemetry Passphrase »). Stored as is: it must be sent
	 * back to the game. `lastChannel`: channel of the last accepted passphrase, tried first at the next start.
	 */
	gamePassphrase?: SavedPassphrase;
	/** Game folders the schema scan reads (Options › Game › « Game schema »), one per channel. */
	schemaFolders?: { live?: string; ptu?: string };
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
	const plugins = parseSavedPlugins(raw.plugins);
	if (Object.keys(plugins).length) settings.plugins = plugins;
	const pass = savedPassphrase(parseAuthConfig(raw.gamePassphrase));
	if (pass) settings.gamePassphrase = pass;
	const folders = raw.schemaFolders as Record<string, unknown> | undefined;
	if (folders && typeof folders === "object") {
		const kept: { live?: string; ptu?: string } = {};
		for (const c of ["live", "ptu"] as const) if (typeof folders[c] === "string" && folders[c]) kept[c] = folders[c] as string;
		if (Object.keys(kept).length) settings.schemaFolders = kept;
	}
	saveSettings(dir, settings);
	return settings;
}
