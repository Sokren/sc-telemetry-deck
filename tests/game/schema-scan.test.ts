// SPDX-License-Identifier: MPL-2.0
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import protobuf from "protobufjs";
import descriptor from "protobufjs/ext/descriptor.js";
import { afterAll, describe, expect, it } from "vitest";
import { SERVICE } from "../../src/game/schema.js";
import { extractDescriptorSet, readBuildManifest, type ScanProgress } from "../../src/game/schema-scan.js";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sctd-scan-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const SetType = (descriptor as unknown as protobuf.Namespace).lookupType("FileDescriptorSet");
const ProtoType = (descriptor as unknown as protobuf.Namespace).lookupType("FileDescriptorProto");
/** The built-in schema, one serialized FileDescriptorProto per .proto file. */
const protos: Uint8Array[] = (SetType.decode(fs.readFileSync("schema/sc_extrait.desc")) as unknown as { file: object[] }).file.map((f) =>
	ProtoType.encode(ProtoType.fromObject(f)).finish(),
);

let n = 0;
/** Random bytes with the schema files written in the middle (`before` random bytes first, `after` at the end). */
function fakeExe({ before, after }: { before: number; after: number }): string {
	const parts: Uint8Array[] = [crypto.randomBytes(before)];
	for (const p of protos) parts.push(p, crypto.randomBytes(997));
	parts.push(crypto.randomBytes(after));
	const file = path.join(tmp, `fake${n++}.exe`);
	fs.writeFileSync(file, Buffer.concat(parts));
	return file;
}
function randomFile(size: number): string {
	const file = path.join(tmp, `rand${n++}.exe`);
	fs.writeFileSync(file, crypto.randomBytes(size));
	return file;
}
function dirWith(manifest: unknown): string {
	const dir = fs.mkdtempSync(path.join(tmp, "game-"));
	fs.writeFileSync(path.join(dir, "build_manifest.id"), JSON.stringify(manifest));
	return dir;
}

describe("extractDescriptorSet", () => {
	it("finds the schema buried in random bytes, even across a chunk boundary", async () => {
		// The first schema file starts 3 bytes after the 3rd chunk boundary: its header straddles nothing, the next files do.
		const exe = fakeExe({ before: 2_999_990, after: 2_000_000 });
		const set = await extractDescriptorSet(exe, { chunkSize: 1_000_000 });
		expect(set).not.toBeNull();
		expect(protobuf.Root.fromDescriptor(set!).lookupService(SERVICE)).toBeTruthy();
	});
	it("finds a header cut by a chunk boundary", async () => {
		const exe = fakeExe({ before: 999_995, after: 10 });
		const set = await extractDescriptorSet(exe, { chunkSize: 1_000_000 });
		expect(protobuf.Root.fromDescriptor(set!).lookupService(SERVICE)).toBeTruthy();
	});
	it("returns null for a file without the schema", async () => {
		expect(await extractDescriptorSet(randomFile(500_000))).toBeNull();
	});
	it("reports progress up to the file size", async () => {
		const exe = fakeExe({ before: 300_000, after: 300_000 });
		const seen: ScanProgress[] = [];
		await extractDescriptorSet(exe, { chunkSize: 100_000, onProgress: (p) => seen.push(p) });
		const last = seen.at(-1)!;
		expect(last.read).toBe(last.total);
		expect(last.total).toBe(fs.statSync(exe).size);
		expect(seen.length).toBeGreaterThan(3);
	});
	it("stops on abort", async () => {
		const exe = fakeExe({ before: 100, after: 100 });
		await expect(extractDescriptorSet(exe, { signal: AbortSignal.abort() })).rejects.toMatchObject({ code: "aborted" });
	});
	it("fails with 'changed' when the file changes during the scan", async () => {
		const exe = fakeExe({ before: 300_000, after: 300_000 });
		let once = false;
		const scan = extractDescriptorSet(exe, {
			chunkSize: 100_000,
			onProgress: () => {
				if (!once) fs.appendFileSync(exe, crypto.randomBytes(1000));
				once = true;
			},
		});
		await expect(scan).rejects.toMatchObject({ code: "changed" });
	});
	it("fails with 'unreadable' for a missing file", async () => {
		await expect(extractDescriptorSet(path.join(tmp, "nope.exe"))).rejects.toMatchObject({ code: "unreadable" });
	});
});

describe("readBuildManifest", () => {
	it("reads the version and changelist", () => {
		expect(readBuildManifest(dirWith({ Data: { Version: "5.0.203.55743", RequestedP4ChangeNum: "13359551" } }))).toEqual({
			version: "5.0.203.55743",
			changelist: 13359551,
		});
	});
	it("is null when missing or malformed", () => {
		expect(readBuildManifest(fs.mkdtempSync(path.join(tmp, "empty-")))).toBeNull();
		expect(readBuildManifest(dirWith({ Data: { Version: 3 } }))).toBeNull();
	});
});
