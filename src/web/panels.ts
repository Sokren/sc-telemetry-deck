// SPDX-License-Identifier: MPL-2.0
import { percentText } from "../display/format.js";
import type { Lang } from "../catalog/labels.js";
import type { Condition } from "../display/condition.js";
import type { CountermeasureTracker } from "../display/countermeasures.js";
import { shipModel, validAltitude, type ShipModel } from "../display/flight.js";
import { seatLabel } from "../display/seat.js";
import { readGame, readQuantum, readWhereabouts, type GameInfo, type Quantum, type Whereabouts } from "../display/situation.js";
import { gimbalsWord, groupText } from "../display/ship-values.js";
import { DISPLAY_VALUES } from "../display/values.js";
import { readShields, SHIELD_FACES, type ShieldFaceId, type ShieldTracker } from "../display/shields.js";
import { readWeapons } from "../display/weapons.js";
import en from "./labels.en.json" with { type: "json" };
import fr from "./labels.fr.json" with { type: "json" };
import { vitalOf, type Vital } from "./routes/vitals.js";

type Obj = Record<string, unknown>;
type Level = "ok" | "warn" | "bad" | "none";
const TABLES = { fr, en };
export const MASTER_MODE_LABELS = { fr: fr.masterMode, en: en.masterMode };
const obj = (x: unknown): Obj | undefined => (x && typeof x === "object" && !Array.isArray(x) ? (x as Obj) : undefined);
const num = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);

const LOCOMOTION: Record<string, "on_foot" | "eva" | "seated"> = {
	ACTOR_LOCOMOTION_STATE_ON_FOOT: "on_foot",
	ACTOR_LOCOMOTION_STATE_EVA: "eva",
	ACTOR_LOCOMOTION_STATE_SEATED: "seated",
};
const CREW_ROLE: Record<string, "pilot" | "gunner" | "crew"> = {
	ACTOR_CREW_ROLE_PILOT: "pilot",
	ACTOR_CREW_ROLE_GUNNER: "gunner",
	ACTOR_CREW_ROLE_CREW: "crew",
};

export type Character = {
	available: boolean;
	locomotion: "on_foot" | "eva" | "seated" | "unknown";
	locomotionLabel: string;
	crewRole: "pilot" | "gunner" | "crew" | "none";
	crewRoleLabel: string;
	/** Nom technique du siège (ex. `RSI_Hermes_SeatDashboard_CoPilot_…`). */
	seat: string | null;
	/** Siège lisible (« Copilote ») ; à défaut le rôle ; `null` sans siège. */
	seatLabel: string | null;
	vitals: Vital[];
	/** Alive, downed or dead (game events, health as a fallback); `unknown` without a character. */
	condition: Condition;
	conditionLabel: string;
} & Whereabouts;

/** Onglet Personnage : position, rôle, siège et les 13 constantes. `actor` absente → indisponible. */
export function characterOf(actor: Obj | undefined, lang: Lang, condition: Condition = "unknown"): Character {
	const t = TABLES[lang];
	const state = obj(actor?.state) ?? {};
	const locomotion = actor ? (LOCOMOTION[String(state.locomotion)] ?? "unknown") : "unknown";
	const crewRole = actor ? (CREW_ROLE[String(state.crew_role)] ?? "none") : "none";
	return {
		available: actor !== undefined,
		locomotion,
		locomotionLabel: t.locomotion[locomotion],
		crewRole,
		crewRoleLabel: t.crewRole[crewRole],
		seat: typeof state.seat_name === "string" && state.seat_name ? state.seat_name : null,
		seatLabel: seatLabel(typeof state.seat_name === "string" ? state.seat_name : null, crewRole, lang),
		vitals: DISPLAY_VALUES.map((id) => vitalOf(id, actor, lang)),
		condition: actor ? condition : "unknown",
		conditionLabel: t.condition[actor ? condition : "unknown"],
		// Pseudo, mode, lieu, CrimeStat, mission suivie (build 13273298).
		...readWhereabouts(actor, lang),
	};
}

/** État du jeu (section `game`, build 13273298) ; `available: false` quand le jeu ne l'envoie pas. */
export type Game = { available: boolean } & GameInfo;
export function gameOf(game: Obj | undefined, lang: Lang): Game {
	const g = readGame(game, lang);
	return g ? { available: true, ...g } : { available: false, state: "unknown", label: "—", menuOpen: false, mode: null, perf: null, channel: null };
}

export type InstrumentId = "shields" | "shield_front" | "shield_back" | "shield_left" | "shield_right" | "hull" | "decoys" | "noise" | "weapons_ready" | "weapon_group" | "gimbals" | "hydrogen" | "quantum" | "speed" | "vertical_speed" | "radar_altitude" | "heading" | "g_force" | "boost";
export type Instrument = { id: InstrumentId; label: string; text: string; unit: string; percent?: number; level: Level };
export type AnnunciatorId = "pwr" | "wpn" | "thr" | "shld" | "cool" | "qdrv" | "radr" | "prox" | "hit" | "misl";
export type Annunciator = {
	id: AnnunciatorId;
	label: string;
	state: "off" | "nominal" | "minor" | "major" | "unknown";
	flashing: boolean;
};
/** Shields in detail: faces, down, weakest face, recharging. `null` without shields or outside a ship. */
export type ShipShields = {
	percent: number;
	level: Level;
	/** Every face at 0 (or the level at 0 without faces). */
	down: boolean;
	/** The level is rising (inferred from successive readings: the game does not send it). */
	recharging: boolean;
	/** 1 (bubble), 2 (front / back) or 4 faces, in the order front, back, left, right; empty when the game sends none. */
	faces: { id: ShieldFaceId; label: string; percent: number; level: Level }[];
	/** Weakest face, `null` without faces. */
	weakest: ShieldFaceId | null;
};
export type ShipStatus = {
	available: boolean;
	name: string | null;
	landed: boolean | null;
	masterMode: "nav" | "scm" | "stealth" | null;
	masterModeLabel: string;
	/** Modèle du vaisseau (constructeur, nom, type), `null` hors vaisseau. */
	model: ShipModel | null;
	/** Boost en cours d'utilisation. */
	boostEngaged: boolean;
	/** Saut quantique (build 13273298), `null` quand le jeu ne l'envoie pas. */
	quantum: Quantum | null;
	instruments: Instrument[];
	/** Shields in detail (contract 1.20.0). */
	shields: ShipShields | null;
	annunciators: Annunciator[];
};

export const INSTRUMENTS: readonly InstrumentId[] = ["shields", "shield_front", "shield_back", "shield_left", "shield_right", "hull", "decoys", "noise", "weapons_ready", "weapon_group", "gimbals", "hydrogen", "quantum", "speed", "vertical_speed", "radar_altitude", "heading", "g_force", "boost"];
const ANNUNCIATORS: readonly AnnunciatorId[] = ["pwr", "wpn", "thr", "shld", "cool", "qdrv", "radr", "prox", "hit", "misl"];
const MASTER: Record<string, "nav" | "scm" | "stealth"> = {
	VEHICLE_MASTER_MODE_NAVIGATION: "nav",
	VEHICLE_MASTER_MODE_SCM: "scm",
	VEHICLE_MASTER_MODE_STEALTH: "stealth",
};

const gaugeLevel = (p: number): Level => (p >= 50 ? "ok" : p >= 25 ? "warn" : "bad");
const fmt = (n: number, lang: Lang, decimals = 0) => {
	const s = n.toFixed(decimals);
	return lang === "fr" ? s.replace(".", ",") : s;
};

/** Nom lisible d'un vaisseau : `AEGS_Avenger_Titan` → « Avenger Titan » (code constructeur retiré). */
function shipName(state: Obj): string | null {
	const raw = typeof state.class_name === "string" && state.class_name ? state.class_name : undefined;
	if (!raw) return null;
	const parts = raw.split("_").filter(Boolean);
	return (parts.length > 1 ? parts.slice(1) : parts).join(" ");
}

function annunciator(x: unknown): Pick<Annunciator, "state" | "flashing"> {
	switch (x) {
		case "ANNUNCIATOR_STATE_OFF":
			return { state: "off", flashing: false };
		case "ANNUNCIATOR_STATE_NOMINAL":
			return { state: "nominal", flashing: false };
		case "ANNUNCIATOR_STATE_MINOR_ON":
			return { state: "minor", flashing: false };
		case "ANNUNCIATOR_STATE_MINOR_FLASHING":
			return { state: "minor", flashing: true };
		case "ANNUNCIATOR_STATE_MAJOR_ON":
			return { state: "major", flashing: false };
		case "ANNUNCIATOR_STATE_MAJOR_FLASHING":
			return { state: "major", flashing: true };
		default:
			return { state: "unknown", flashing: false };
	}
}

/**
 * Process trackers: countermeasures (`weapons` section of the stream and largest stock seen, the game does not give
 * the maximum) and shield recharging (fed on every frame by the app).
 */
export type ShipCountermeasures = { weapons?: Obj; tracker: CountermeasureTracker; shields?: ShieldTracker };

/**
 * Onglet Vaisseau : nom, posé, mode, instruments et voyants. Mêmes règles que les touches :
 * pas de section `vehicle`, ou perso pas assis → indisponible (« — »).
 */
export function shipStatusOf(vehicle: Obj | undefined, actor: Obj | undefined, lang: Lang, cm?: ShipCountermeasures): ShipStatus {
	const t = TABLES[lang];
	const seated = !actor || obj(actor.state)?.locomotion === "ACTOR_LOCOMOTION_STATE_SEATED";
	const state = seated ? obj(vehicle?.state) : undefined;
	const none = (id: InstrumentId): Instrument => ({ id, label: t.instruments[id], text: "—", unit: "", level: "none" });
	// Contre-mesures : même règle que la touche Ship Display (section `weapons` fraîche, perso assis), même si
	// la section `vehicle` est en retard.
	const countermeasure = (id: "decoys" | "noise"): Instrument => {
		const r = cm ? cm.tracker.read(id === "decoys" ? "decoy" : "noise", { weapons: cm.weapons, vehicle, actor }) : undefined;
		if (!r?.available) return none(id);
		return { id, label: t.instruments[id], text: String(r.amount), unit: "", percent: r.percent, level: r.level };
	};
	// Armes : même règle (section `weapons` fraîche, perso assis), affichage seulement.
	const weapon = (id: "weapons_ready" | "weapon_group" | "gimbals"): Instrument => {
		const w = cm ? readWeapons({ weapons: cm.weapons, actor }) : undefined;
		if (!w?.available || !w.total) return none(id);
		const label = t.instruments[id];
		if (id === "weapon_group") return { id, label, text: groupText(w.group, lang), unit: "", level: "none" };
		if (id === "gimbals") return { id, label, text: gimbalsWord(w.gimbalsLocked, lang), unit: "", level: "none" };
		return { id, label, text: `${w.ready} / ${w.total}`, unit: "", percent: w.percent, level: w.level };
	};
	const fromWeapons = (id: InstrumentId): Instrument | undefined =>
		id === "decoys" || id === "noise" ? countermeasure(id) : id === "weapons_ready" || id === "weapon_group" || id === "gimbals" ? weapon(id) : undefined;
	if (!state) {
		return {
			available: false,
			name: null,
			landed: null,
			masterMode: null,
			masterModeLabel: "—",
			model: null,
			boostEngaged: false,
			quantum: null,
			instruments: INSTRUMENTS.map((id) => fromWeapons(id) ?? none(id)),
			shields: null,
			annunciators: ANNUNCIATORS.map((id) => ({ id, label: t.annunciators[id], state: "unknown", flashing: false })),
		};
	}
	const flight = obj(state.flight);
	const instr = obj(flight?.instruments);
	const gauge = (id: InstrumentId, ratio: number | undefined): Instrument => {
		if (ratio === undefined) return none(id);
		const percent = Math.min(100, Math.max(0, ratio * 100));
		return { id, label: t.instruments[id], text: percentText(percent), unit: "%", percent, level: gaugeLevel(percent) };
	};
	const plain = (id: InstrumentId, value: number | undefined, unit: string): Instrument =>
		value === undefined ? none(id) : { id, label: t.instruments[id], text: fmt(value, lang), unit, level: "none" };
	const shieldReading = readShields(state);
	const shieldFaceInstrument = (f: ShieldFaceId): Instrument => {
		const id: InstrumentId = `shield_${f}`;
		const face = shieldReading?.faces.find((x) => x.id === f);
		return face ? { ...gauge(id, face.percent / 100), level: face.level } : none(id);
	};
	const shields: ShipShields | null = shieldReading
		? {
				percent: shieldReading.percent,
				level: shieldReading.level,
				down: shieldReading.down,
				recharging: cm?.shields?.recharging() ?? false,
				faces: shieldReading.faces.map((f) => ({ id: f.id, label: t.shieldFaces[f.id], percent: f.percent, level: f.level })),
				weakest: shieldReading.weakest?.id ?? null,
			}
		: null;
	// Vol (captures de l'Arrow) : vitesse verticale signée, G subis (sans limite connue), réserve de boost.
	const boost = obj(instr?.boost);
	const verticalSpeed = (): Instrument => {
		if (!instr) return none("vertical_speed");
		const r = Math.round(num(instr.vertical_speed_indicator));
		return { id: "vertical_speed", label: t.instruments.vertical_speed, text: r > 0 ? `+${r}` : r < 0 ? `−${-r}` : "0", unit: "m/s", level: "none" };
	};
	const instruments: Instrument[] = [
		// Down → red « 0 % »; a face under 25 % → orange even when the total is high.
		shields ? { ...gauge("shields", shields.percent / 100), level: shields.level } : none("shields"),
		// One item per face, to place in a view: « — » when the ship does not have that face.
		...SHIELD_FACES.map((f) => shieldFaceInstrument(f)),
		// Absente sur les versions du jeu qui ne l'envoient pas → « — » plutôt qu'un faux 0 % rouge.
		gauge("hull", typeof state.health === "number" ? num(state.health) : undefined),
		countermeasure("decoys"),
		countermeasure("noise"),
		weapon("weapons_ready"),
		weapon("weapon_group"),
		weapon("gimbals"),
		// Non envoyé par certains vaisseaux (Prospector) → « — » plutôt qu'un faux 0 % rouge.
		gauge("hydrogen", instr && typeof instr.hydrogen_fuel === "number" ? num(instr.hydrogen_fuel) : undefined),
		// Same for a ship with no quantum fuel tank (optional field: an empty tank is sent as 0).
		gauge("quantum", instr && typeof instr.quantum_fuel === "number" ? num(instr.quantum_fuel) : undefined),
		plain("speed", instr ? num(instr.speed) : undefined, "m/s"),
		verticalSpeed(),
		plain("radar_altitude", instr ? validAltitude(instr.radar_altitude) : undefined, "m"),
		plain("heading", instr ? Math.round(num(instr.heading)) % 360 : undefined, "°"),
		instr ? { id: "g_force", label: t.instruments.g_force, text: fmt(num(obj(instr.g_meter)?.current), lang, 1), unit: "G", level: "none" } : none("g_force"),
		boost ? { ...gauge("boost", num(boost.reserves)), ...(boost.critical === true ? { level: "bad" as const } : {}) } : none("boost"),
	];
	const ann = obj(state.annunciators);
	const masterMode = MASTER[String(obj(state.master_mode)?.mode)] ?? null;
	return {
		available: true,
		name: shipName(state),
		model: shipModel(state, lang),
		boostEngaged: boost?.engaged === true,
		quantum: readQuantum(vehicle, actor, lang),
		landed: flight ? obj(flight.state)?.is_landed === true : null,
		masterMode,
		masterModeLabel: masterMode ? t.masterMode[masterMode] : "—",
		instruments,
		shields,
		annunciators: ANNUNCIATORS.map((id) => ({ id, label: t.annunciators[id], ...(ann ? annunciator(ann[id]) : annunciator(undefined)) })),
	};
}
