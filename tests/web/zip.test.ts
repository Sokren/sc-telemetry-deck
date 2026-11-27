import { describe, expect, test } from "vitest";
import { zip } from "../../src/web/zip.js";
import { unzip } from "./unzip.js";

describe("zip", () => {
	test("relu à l'identique, noms UTF-8, fichier vide compris", () => {
		const files = [
			{ name: "audit.jsonl", data: Buffer.from('{"a":1}\n'.repeat(500)) },
			{ name: "info-é.json", data: Buffer.from("{}") },
			{ name: "vide.txt", data: Buffer.alloc(0) },
		];
		const back = unzip(zip(files));
		expect([...back.keys()]).toEqual(files.map((f) => f.name));
		for (const f of files) expect(back.get(f.name)!.equals(f.data)).toBe(true);
	});

	test("fin de répertoire central : nombre d'entrées", () => {
		const buf = zip([{ name: "a", data: Buffer.from("x") }, { name: "b", data: Buffer.from("y") }]);
		const end = buf.subarray(buf.length - 22);
		expect(end.readUInt32LE(0)).toBe(0x06054b50);
		expect(end.readUInt16LE(10)).toBe(2);
	});
});
