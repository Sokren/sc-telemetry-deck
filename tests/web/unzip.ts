import zlib from "node:zlib";

/** Lecteur minimal (en-têtes locaux) : nom → contenu décompressé, CRC vérifié. */
export function unzip(buf: Buffer): Map<string, Buffer> {
	const out = new Map<string, Buffer>();
	let i = 0;
	while (buf.readUInt32LE(i) === 0x04034b50) {
		const method = buf.readUInt16LE(i + 8);
		const crc = buf.readUInt32LE(i + 14);
		const csize = buf.readUInt32LE(i + 18);
		const nlen = buf.readUInt16LE(i + 26);
		const xlen = buf.readUInt16LE(i + 28);
		const name = buf.subarray(i + 30, i + 30 + nlen).toString("utf-8");
		const start = i + 30 + nlen + xlen;
		const raw = buf.subarray(start, start + csize);
		const data = method === 8 ? zlib.inflateRawSync(raw) : Buffer.from(raw);
		if (zlib.crc32(data) !== crc) throw new Error(`crc ${name}`);
		out.set(name, data);
		i = start + csize;
	}
	if (buf.readUInt32LE(i) !== 0x02014b50) throw new Error("répertoire central absent");
	return out;
}
