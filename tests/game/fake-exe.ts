// SPDX-License-Identifier: MPL-2.0
// Fake StarCitizen.exe for tests: random bytes with serialized schema files in the middle.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import protobuf from "protobufjs";
import descriptor from "protobufjs/ext/descriptor.js";

const ns = descriptor as unknown as protobuf.Namespace;
const SetType = ns.lookupType("FileDescriptorSet");
const ProtoType = ns.lookupType("FileDescriptorProto");

export type ProtoFile = { name: string; messageType?: { name: string; field?: { name: string; number: number; [k: string]: unknown }[] }[]; [k: string]: unknown };

/** The built-in schema files, as plain objects (a fresh copy each call, safe to change). */
export function builtinFiles(): ProtoFile[] {
	const set = SetType.toObject(SetType.decode(fs.readFileSync("schema/sc_extrait.desc"))) as { file: ProtoFile[] };
	return set.file;
}

/** Adds (or removes, with `field: null`) a field of message `message` in `files`. */
export function withField(files: ProtoFile[], message: string, field: { name: string; number: number; type: number; label?: number } | null, remove?: string): ProtoFile[] {
	for (const f of files)
		for (const m of f.messageType ?? [])
			if (m.name === message) {
				m.field = (m.field ?? []).filter((x) => x.name !== remove);
				if (field) m.field.push({ label: 1, ...field });
			}
	return files;
}

let n = 0;
/** Writes a fake exe holding `files` between random blocks; returns its path. */
export function fakeExe(dir: string, files: ProtoFile[] = builtinFiles(), { before = 50_000, after = 50_000 } = {}): string {
	const parts: Uint8Array[] = [crypto.randomBytes(before)];
	for (const f of files) parts.push(ProtoType.encode(ProtoType.fromObject(f)).finish(), crypto.randomBytes(997));
	parts.push(crypto.randomBytes(after));
	fs.mkdirSync(dir, { recursive: true });
	const file = path.join(dir, `fake${n++}.exe`);
	fs.writeFileSync(file, Buffer.concat(parts));
	return file;
}

/** A game channel folder: `Bin64/StarCitizen.exe` + `build_manifest.id`. */
export function gameFolder(root: string, files: ProtoFile[] = builtinFiles(), changelist = 13359551): string {
	const dir = fs.mkdtempSync(path.join(root, "game-"));
	fs.mkdirSync(path.join(dir, "Bin64"));
	fs.renameSync(fakeExe(dir, files), path.join(dir, "Bin64", "StarCitizen.exe"));
	fs.writeFileSync(path.join(dir, "build_manifest.id"), JSON.stringify({ Data: { Version: "5.0.203.55743", RequestedP4ChangeNum: String(changelist) } }));
	return dir;
}
