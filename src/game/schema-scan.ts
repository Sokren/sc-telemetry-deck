// SPDX-License-Identifier: MPL-2.0
// Reads the telemetry schema embedded in StarCitizen.exe (serialized FileDescriptorProto messages), like
// tools/sc_extract_proto.py. The file is only read, in chunks, never loaded whole and never written.
import fs from "node:fs";
import path from "node:path";
import protobuf from "protobufjs";
import descriptor from "protobufjs/ext/descriptor.js";
import { SERVICE } from "./schema.js";

export type BuildManifest = { version: string; changelist: number };
export type ScanProgress = { read: number; total: number };
export type ScanErrorCode = "aborted" | "changed" | "too_big" | "unreadable";

export class ScanError extends Error {
	constructor(readonly code: ScanErrorCode) {
		super(`schema scan failed: ${code}`);
	}
}

const MAX_FILE = 1024 ** 3;
const DEFAULT_CHUNK = 16 * 1024 * 1024;
/** Bytes shared by two chunks: a whole header (`0x0A`, length, name of 127 bytes at most) always fits in one. */
const OVERLAP = 512;
/** Bytes read after a header to decode one FileDescriptorProto (each schema file is far smaller). */
const WINDOW = 2 * 1024 * 1024;
/** Header of a serialized FileDescriptorProto: field 1 (name) = "sc/game/telemetry/….proto". */
const HEADER = /\x0a([\x01-\x7f])(sc\/game\/telemetry\/[\w./-]*?\.proto)/g;
/** FileDescriptorProto field number → expected wire type (2 = length-delimited, 0 = varint). */
const WIRE: Record<number, number> = { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2, 7: 2, 8: 2, 9: 2, 10: 0, 11: 0, 12: 2, 14: 0 };

const desc = descriptor as unknown as protobuf.Namespace;
const FileSet = desc.lookupType("FileDescriptorSet");
const FileProto = desc.lookupType("FileDescriptorProto");

/** Version and changelist of an installed game channel (`<folder>/build_manifest.id`); null if missing or malformed. */
export function readBuildManifest(channelDir: string): BuildManifest | null {
	try {
		const data = JSON.parse(fs.readFileSync(path.join(channelDir, "build_manifest.id"), "utf-8"))?.Data;
		const version = data?.Version;
		const changelist = Number(data?.RequestedP4ChangeNum);
		if (typeof version !== "string" || !version || !Number.isInteger(changelist) || changelist <= 0) return null;
		return { version, changelist };
	} catch {
		return null;
	}
}

function varint(data: Uint8Array, pos: number): [number, number] {
	let res = 0;
	let mul = 1;
	for (let shift = 0; shift <= 63; shift += 7) {
		if (pos >= data.length) throw new RangeError("varint");
		const b = data[pos++]!;
		res += (b & 0x7f) * mul;
		if (!(b & 0x80)) return [res, pos];
		mul *= 128;
	}
	throw new RangeError("varint");
}

/** Walks field by field while the bytes look like a FileDescriptorProto; returns the end of each field. */
function fieldEnds(data: Uint8Array): number[] {
	const ends: number[] = [];
	let pos = 0;
	let last = 0;
	while (pos < data.length) {
		try {
			const [tag, p0] = varint(data, pos);
			const num = Math.floor(tag / 8);
			const wt = tag & 7;
			if (WIRE[num] !== wt) break;
			// protoc writes fields by increasing number; the name (1) comes once.
			if (num < last || (num === 1 && last === 1)) break;
			last = num;
			let p = p0;
			if (wt === 0) [, p] = varint(data, p);
			else {
				const [len, p1] = varint(data, p);
				if (len > 5_000_000 || p1 + len > data.length) break;
				p = p1 + len;
			}
			pos = p;
			ends.push(pos);
		} catch {
			break;
		}
	}
	return ends;
}

type Decoded = { name: string; size: number; value: Record<string, unknown> };

/** Decodes the FileDescriptorProto at the start of `data`, dropping trailing fields until it parses. */
function decodeAt(data: Uint8Array): Decoded | null {
	const ends = fieldEnds(data);
	while (ends.length) {
		const size = ends.at(-1)!;
		try {
			const value = FileProto.toObject(FileProto.decode(data.subarray(0, size))) as Record<string, unknown>;
			const types = value.messageType as unknown[] | undefined;
			const services = value.service as unknown[] | undefined;
			if ((types?.length ?? 0) + (services?.length ?? 0) > 0 && typeof value.name === "string") return { name: value.name, size, value };
			return null;
		} catch {
			ends.pop();
		}
	}
	return null;
}

async function stat(file: string): Promise<fs.Stats> {
	try {
		return await fs.promises.stat(file);
	} catch {
		throw new ScanError("unreadable");
	}
}

/**
 * The telemetry schema found in `exePath`, as a serialized FileDescriptorSet; null when the file holds no
 * telemetry schema or one without `GameTelemetryService`. Throws `ScanError` when aborted, too big, unreadable, or
 * changed while being read (a game update in progress).
 */
export async function extractDescriptorSet(
	exePath: string,
	opts: { onProgress?: (p: ScanProgress) => void; signal?: AbortSignal; chunkSize?: number } = {},
): Promise<Uint8Array | null> {
	const chunkSize = Math.max(opts.chunkSize ?? DEFAULT_CHUNK, OVERLAP * 4);
	const check = () => {
		if (opts.signal?.aborted) throw new ScanError("aborted");
	};
	check();
	const before = await stat(exePath);
	if (!before.isFile()) throw new ScanError("unreadable");
	if (before.size > MAX_FILE) throw new ScanError("too_big");
	const total = before.size;
	let handle: fs.promises.FileHandle;
	try {
		handle = await fs.promises.open(exePath, "r");
	} catch {
		throw new ScanError("unreadable");
	}
	try {
		// Pass 1: offsets of every schema file header.
		const offsets = new Set<number>();
		const buf = Buffer.alloc(chunkSize);
		for (let start = 0; start < total; start += chunkSize - OVERLAP) {
			check();
			const { bytesRead } = await handle.read(buf, 0, Math.min(chunkSize, total - start), start);
			const text = buf.toString("latin1", 0, bytesRead);
			for (const m of text.matchAll(HEADER)) {
				if (m[2]!.length === m[1]!.charCodeAt(0)) offsets.add(start + m.index!);
			}
			opts.onProgress?.({ read: Math.min(start + bytesRead, total), total });
			if (start + bytesRead >= total) break;
		}
		// Pass 2: decode each one; keep the largest copy of each file.
		const files = new Map<string, Decoded>();
		const win = Buffer.alloc(WINDOW);
		for (const offset of [...offsets].sort((a, b) => a - b)) {
			check();
			const { bytesRead } = await handle.read(win, 0, Math.min(WINDOW, total - offset), offset);
			const d = decodeAt(win.subarray(0, bytesRead));
			if (d && (files.get(d.name)?.size ?? 0) < d.size) files.set(d.name, d);
		}
		const after = await stat(exePath);
		if (after.size !== before.size || after.mtimeMs !== before.mtimeMs) throw new ScanError("changed");
		if (!files.size) return null;
		const set = FileSet.encode(FileSet.fromObject({ file: [...files.values()].map((f) => f.value) })).finish();
		try {
			return protobuf.Root.fromDescriptor(set).lookupService(SERVICE) ? set : null;
		} catch {
			return null;
		}
	} finally {
		await handle.close();
	}
}
