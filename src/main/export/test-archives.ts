import { crc32, deflateRawSync, gzipSync } from "node:zlib";

// Archives minimales pour les tests, y compris piégées.

type ZipItem = {
	name: string;
	content: string;
	/** Type et droits Unix (0o120777 : lien symbolique). */
	mode?: number;
	stored?: boolean;
	/** Taille annoncée, si elle est fausse. */
	size?: number;
	crc?: number;
};

export function makeZip(items: ZipItem[]): Buffer {
	const files: Buffer[] = [];
	const directory: Buffer[] = [];
	let offset = 0;
	for (const item of items) {
		const content = Buffer.from(item.content);
		const data = item.stored ? content : deflateRawSync(content);
		const name = Buffer.from(item.name);
		const common = Buffer.alloc(26);
		common.writeUInt16LE(20, 0);
		common.writeUInt16LE(item.stored ? 0 : 8, 4);
		common.writeUInt32LE(item.crc ?? crc32(content), 10);
		common.writeUInt32LE(data.length, 14);
		common.writeUInt32LE(item.size ?? content.length, 18);
		common.writeUInt16LE(name.length, 22);
		const tail = Buffer.alloc(14);
		tail.writeUInt32LE(((item.mode ?? 0o100644) << 16) >>> 0, 6);
		tail.writeUInt32LE(offset, 10);
		files.push(Buffer.from("PK\x03\x04"), common, name, data);
		// 3 : créé sous Unix.
		directory.push(Buffer.from("PK\x01\x02\x14\x03"), common, tail, name);
		offset += 30 + name.length + data.length;
	}
	const end = Buffer.alloc(22);
	end.write("PK\x05\x06");
	end.writeUInt16LE(items.length, 10);
	end.writeUInt32LE(Buffer.concat(directory).length, 12);
	end.writeUInt32LE(offset, 16);
	return Buffer.concat([...files, ...directory, end]);
}

type TarItem = { name: string; content?: string; type?: string; link?: string };

export function makeTarGz(items: TarItem[]): Buffer {
	const blocks = items.flatMap(({ name, content = "", type = "0", link }) => {
		const header = Buffer.alloc(512);
		const data = Buffer.from(content);
		header.write(name, 0);
		header.write(`${data.length.toString(8).padStart(11, "0")}\0`, 124);
		header.write(type, 156);
		header.write(link ?? "", 157);
		const padding = Buffer.alloc((512 - (data.length % 512)) % 512);
		return [header, data, padding];
	});
	return gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]));
}
