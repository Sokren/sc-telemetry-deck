// SPDX-License-Identifier: MPL-2.0
import * as grpc from "@grpc/grpc-js";
import type protobuf from "protobufjs";
import type { AuthTicket, GameAuth } from "./auth.js";
import { SERVICE, type GameSchema } from "./schema.js";
import type { GameAction, GameApi, StreamSubscription, TelemetryFrame, TriggerResult } from "./types.js";

const STATUS_OK = "TRIGGER_GAME_ACTION_STATUS_OK";
const REFUSED = new Set<number>([grpc.status.UNAUTHENTICATED, grpc.status.PERMISSION_DENIED]);
const UNREACHABLE = new Set<number>([grpc.status.UNAVAILABLE, grpc.status.DEADLINE_EXCEEDED]);
/**
 * After a burst of wrong passphrases the game answers RESOURCE_EXHAUSTED to every call for up to 1 s, even with the
 * right one (CIG telemetry docs). The same passphrase is sent again once, after this wait.
 */
export const THROTTLE_WAIT_MS = 1100;

const codeOf = (err: unknown): number | undefined => (err as grpc.ServiceError | undefined)?.code;

/** Client unique de l'API locale du jeu (gRPC en clair ; passphrase facultative, `authorization: Bearer …`). */
export class GameClient implements GameApi {
	readonly #client: grpc.Client;
	readonly #schema: GameSchema;
	readonly #auth: GameAuth | undefined;

	constructor(schema: GameSchema, address = "127.0.0.1:2942", auth?: GameAuth) {
		this.#schema = schema;
		this.#auth = auth;
		// Le jeu tourne en local : on plafonne la reconnexion interne de gRPC à 5 s (120 s par défaut),
		// pour que les touches se remettent à jour vite après un redémarrage du jeu.
		this.#client = new grpc.Client(address, grpc.credentials.createInsecure(), {
			"grpc.initial_reconnect_backoff_ms": 1000,
			"grpc.max_reconnect_backoff_ms": 5000,
		});
	}

	async listActions(timeoutMs: number): Promise<GameAction[]> {
		const res = await this.#call("ListTriggerableActions", {}, timeoutMs);
		const actions = (res.actions ?? []) as { action_name: string; category: string; holdable: boolean }[];
		return actions.map((a) => ({ name: a.action_name, category: a.category, holdable: a.holdable }));
	}

	async trigger(name: string, timeoutMs: number, holdMs?: number): Promise<TriggerResult> {
		try {
			const res = await this.#call("TriggerGameAction", { action_name: name, ...(holdMs ? { hold_ms: holdMs } : {}) }, timeoutMs);
			const status = res.status as string | number;
			if (status === STATUS_OK) return { ok: true };
			const reason = typeof status === "number" ? `STATUS_${status}` : status;
			return res.message ? { ok: false, reason, message: res.message as string } : { ok: false, reason };
		} catch (err) {
			const code = (err as grpc.ServiceError).code;
			const reason = typeof code === "number" ? (grpc.status[code] ?? `GRPC_${code}`) : "ERROR";
			return { ok: false, reason, message: (err as Error).message };
		}
	}

	openStream(onFrame: (frame: TelemetryFrame) => void, onEnd: (err?: Error) => void): StreamSubscription {
		const req = this.#schema.type("TelemetryStreamRequest");
		const res = this.#schema.type("TelemetryStreamResponse");
		let finished = false;
		let call: grpc.ClientReadableStream<TelemetryFrame>;
		let waitTimer: ReturnType<typeof setTimeout> | undefined;
		// One wait per passphrase tried: the right one, sent just after a wrong one, can land in the game's blocked second.
		let waited = false;
		const finish = (err?: Error) => {
			if (finished) return;
			finished = true;
			onEnd(err);
		};
		// One attempt per passphrase: a refused one opens the next at once (bounded by the number of passphrases);
		// once none is left, the stream ends and the hub reopens it after its usual delay.
		const attempt = () => {
			let done = false;
			let gotFrame = false;
			const ticket = this.#auth?.ticket();
			call = this.#client.makeServerStreamRequest(
				`/${SERVICE}/TelemetryStream`,
				(o: object) => Buffer.from(req.encode(req.fromObject(o)).finish()),
				(b: Buffer) => res.toObject(res.decode(b), { enums: String, longs: String }) as TelemetryFrame,
				{},
				this.#metadata(ticket),
			);
			call.on("data", (frame: TelemetryFrame) => {
				if (finished || done) return;
				if (!gotFrame) {
					gotFrame = true;
					this.#auth?.succeeded(ticket);
				}
				onFrame(frame);
			});
			const end = (err?: Error) => {
				if (done || finished) return;
				done = true;
				const code = codeOf(err);
				if (code !== undefined && REFUSED.has(code)) {
					waited = false;
					if (this.#auth?.refused(ticket)) return attempt();
				} else if (code === grpc.status.RESOURCE_EXHAUSTED && !waited) {
					waited = true;
					waitTimer = setTimeout(() => !finished && attempt(), THROTTLE_WAIT_MS);
					return;
				} else if (code !== undefined && UNREACHABLE.has(code)) this.#auth?.unreachable(ticket);
				finish(err);
			};
			call.on("error", (err: Error) => end(err));
			call.on("end", () => end());
		};
		attempt();
		return {
			cancel: () => {
				finished = true;
				clearTimeout(waitTimer);
				call.cancel();
			},
		};
	}

	close(): void {
		this.#client.close();
	}

	/** Header of the ticket's candidate; nothing when there is no passphrase. */
	#metadata(ticket: AuthTicket | undefined): grpc.Metadata {
		const md = new grpc.Metadata();
		const header = ticket ? this.#auth?.headerOf(ticket) : undefined;
		if (header) md.set("authorization", header);
		return md;
	}

	/** Unary call; on refusal, tries the next passphrase until one passes or none is left. */
	async #call(rpc: string, request: object, timeoutMs: number): Promise<Record<string, unknown>> {
		const deadline = Date.now() + timeoutMs;
		let waited = false;
		for (;;) {
			const ticket = this.#auth?.ticket();
			try {
				const res = await this.#callOnce(rpc, request, deadline, ticket);
				this.#auth?.succeeded(ticket);
				return res;
			} catch (err) {
				const code = codeOf(err);
				if (code !== undefined && REFUSED.has(code)) {
					waited = false;
					if (this.#auth?.refused(ticket)) continue;
				}
				// Blocked for a moment after wrong passphrases: wait, then the same passphrase once more, if time allows.
				else if (code === grpc.status.RESOURCE_EXHAUSTED && !waited && deadline - Date.now() > THROTTLE_WAIT_MS + 200) {
					waited = true;
					await new Promise((r) => setTimeout(r, THROTTLE_WAIT_MS));
					continue;
				}
				// Only « no game here »: a slow answer (deadline) says nothing about the connection.
				else if (code === grpc.status.UNAVAILABLE) this.#auth?.unreachable(ticket);
				throw err;
			}
		}
	}

	#callOnce(rpc: string, request: object, deadline: number, ticket: AuthTicket | undefined): Promise<Record<string, unknown>> {
		const req: protobuf.Type = this.#schema.type(`${rpc}Request`);
		const res: protobuf.Type = this.#schema.type(`${rpc}Response`);
		return new Promise((resolve, reject) => {
			this.#client.makeUnaryRequest(
				`/${SERVICE}/${rpc}`,
				(o: object) => Buffer.from(req.encode(req.fromObject(o)).finish()),
				(b: Buffer) => res.toObject(res.decode(b), { enums: String, defaults: true }),
				request,
				this.#metadata(ticket),
				{ deadline },
				(err, value) => (err ? reject(err) : resolve(value as Record<string, unknown>)),
			);
		});
	}
}
