import { createReadStream } from "node:fs";
import { open, readFile } from "node:fs/promises";
import { PassThrough, Readable, type Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { crc32, createGunzip, createInflateRaw } from "node:zlib";

// Extraction d'un seul fichier, désigné par son chemin exact dans l'archive,
// vers un chemin choisi par l'appelant : aucun nom lu dans l'archive ne sert de
// chemin sur le disque. Un lien ou un dossier portant ce nom est refusé.

type Chunks = AsyncIterable<Buffer>;

/** pipeline, dont l'erreur reste celle de consume (disque plein…). */
async function consumeStream(
	source: Readable,
	transform: Transform,
	consume: (chunks: Chunks) => Promise<void>,
): Promise<void> {
	let failure: unknown;
	try {
		await pipeline(source, transform, async (chunks: Chunks) => {
			try {
				await consume(chunks);
			} catch (error) {
				failure = error;
				throw error;
			}
		});
	} catch (error) {
		// Interrompre le flux peut donner « aborted » à la place de la cause.
		throw failure ?? error;
	}
}

/** Écrit un nouveau fichier de size octets exactement, et renvoie son CRC-32. */
async function writeNewFile(
	target: string,
	size: number,
	chunks: Chunks,
	mode: number,
): Promise<number> {
	// wx : n'écrit jamais à travers un fichier ou un lien déjà là.
	const file = await open(target, "wx", mode);
	try {
		let written = 0;
		let crc = 0;
		for await (const chunk of chunks) {
			written += chunk.length;
			if (written > size) throw new Error("Archive : contenu trop long");
			crc = crc32(chunk, crc);
			await file.writeFile(chunk);
		}
		if (written !== size) throw new Error("Archive : contenu tronqué");
		await file.sync();
		return crc;
	} finally {
		await file.close();
	}
}

type ZipEntry = {
	name: string;
	/** false pour un lien symbolique, un dossier… */
	isFile: boolean;
	method: number;
	crc: number;
	size: number;
	/** Contenu compressé. */
	data: Buffer;
};

const ZIP_END = 0x06054b50;
const ZIP_CENTRAL = 0x02014b50;
const ZIP_LOCAL = 0x04034b50;
const ZIP_END_SIZE = 22;
const ZIP_MAX_COMMENT = 0xffff;

const FILE_TYPE_MASK = 0o170000;
const REGULAR_FILE = 0o100000;

/** Fichiers d'une archive zip. Ni zip64 ni chiffrement : lève une erreur. */
export function readZipEntries(archive: Buffer): ZipEntry[] {
	let end = archive.length - ZIP_END_SIZE;
	const lowest = Math.max(0, end - ZIP_MAX_COMMENT);
	while (end >= lowest && archive.readUInt32LE(end) !== ZIP_END) end--;
	if (end < lowest) throw new Error("Archive zip invalide");

	const entries: ZipEntry[] = [];
	const count = archive.readUInt16LE(end + 10);
	let offset = archive.readUInt32LE(end + 16);
	for (let i = 0; i < count; i++) {
		// Une lecture hors de l'archive lève une erreur d'elle-même.
		if (archive.readUInt32LE(offset) !== ZIP_CENTRAL) {
			throw new Error("Archive zip invalide");
		}
		const isUnix = archive.readUInt8(offset + 5) === 3;
		const flags = archive.readUInt16LE(offset + 8);
		const compressedSize = archive.readUInt32LE(offset + 20);
		const nameLength = archive.readUInt16LE(offset + 28);
		const name = archive.toString(
			"utf8",
			offset + 46,
			offset + 46 + nameLength,
		);
		const type = isUnix
			? (archive.readUInt32LE(offset + 38) >>> 16) & FILE_TYPE_MASK
			: 0;
		const local = archive.readUInt32LE(offset + 42);
		if (archive.readUInt32LE(local) !== ZIP_LOCAL || flags & 1) {
			throw new Error("Archive zip invalide");
		}
		const start =
			local +
			30 +
			archive.readUInt16LE(local + 26) +
			archive.readUInt16LE(local + 28);
		if (start + compressedSize > archive.length) {
			throw new Error("Archive zip tronquée");
		}
		entries.push({
			name,
			isFile: !name.endsWith("/") && (type === 0 || type === REGULAR_FILE),
			method: archive.readUInt16LE(offset + 10),
			crc: archive.readUInt32LE(offset + 16),
			size: archive.readUInt32LE(offset + 24),
			data: archive.subarray(start, start + compressedSize),
		});
		offset +=
			46 +
			nameLength +
			archive.readUInt16LE(offset + 30) +
			archive.readUInt16LE(offset + 32);
	}
	return entries;
}

async function extractZipFile(
	archive: string,
	name: string,
	target: string,
	mode: number,
): Promise<void> {
	const entry = readZipEntries(await readFile(archive)).find(
		(entry) => entry.name === name,
	);
	if (!entry?.isFile) throw new Error(`Absent de l'archive : ${name}`);
	if (entry.method !== 0 && entry.method !== 8) {
		throw new Error("Archive zip : compression inconnue");
	}
	await consumeStream(
		Readable.from([entry.data]),
		entry.method === 0 ? new PassThrough() : createInflateRaw(),
		async (chunks) => {
			const crc = await writeNewFile(target, entry.size, chunks, mode);
			if (crc !== entry.crc) throw new Error("Archive zip : contenu altéré");
		},
	);
}

const TAR_BLOCK = 512;

/** Texte d'un champ d'en-tête, terminé par un octet nul s'il est plus court. */
function tarText(header: Buffer, start: number, length: number): string {
	const text = header.toString("utf8", start, start + length);
	const end = text.indexOf("\0");
	return end === -1 ? text : text.slice(0, end);
}

async function extractTarFile(
	archive: string,
	name: string,
	target: string,
	mode: number,
): Promise<void> {
	let isFound = false;

	const extract = async (source: Chunks) => {
		const iterator = source[Symbol.asyncIterator]();
		let rest: Buffer = Buffer.alloc(0);

		/** Les size octets suivants, par morceaux. */
		async function* take(size: number): AsyncGenerator<Buffer> {
			let left = size;
			while (left > 0) {
				if (rest.length === 0) {
					const { done, value } = await iterator.next();
					if (done) throw new Error("Archive tar tronquée");
					rest = value;
				}
				const chunk = rest.subarray(0, left);
				rest = rest.subarray(chunk.length);
				left -= chunk.length;
				yield chunk;
			}
		}
		async function skip(size: number): Promise<void> {
			for await (const _ of take(size));
		}

		for (;;) {
			const header = Buffer.concat(await Array.fromAsync(take(TAR_BLOCK)));
			// Un bloc nul marque la fin.
			if (header.every((byte) => byte === 0)) break;
			const prefix = tarText(header, 345, 155);
			const entryName = (prefix ? `${prefix}/` : "") + tarText(header, 0, 100);
			const sizeText = tarText(header, 124, 12).trim();
			if (!/^[0-7]+$/.test(sizeText)) throw new Error("Archive tar invalide");
			const size = Number.parseInt(sizeText, 8);
			const type = tarText(header, 156, 1);

			if (entryName === name) {
				if (isFound || (type !== "0" && type !== "")) {
					throw new Error(`Élément inattendu dans l'archive : ${name}`);
				}
				isFound = true;
				await writeNewFile(target, size, take(size), mode);
			} else {
				await skip(size);
			}
			await skip((TAR_BLOCK - (size % TAR_BLOCK)) % TAR_BLOCK);
		}
		// Jusqu'au bout : gzip vérifie son contenu à la fin.
		while (!(await iterator.next()).done);
	};

	await consumeStream(createReadStream(archive), createGunzip(), extract);
	if (!isFound) throw new Error(`Absent de l'archive : ${name}`);
}

/**
 * Extrait le fichier name de l'archive vers target, qui ne doit pas exister.
 * Après une erreur, target peut être incomplet.
 */
export async function extractFile(
	archive: string,
	format: "zip" | "tar.gz",
	name: string,
	target: string,
	mode = 0o644,
): Promise<void> {
	if (format === "zip") await extractZipFile(archive, name, target, mode);
	else await extractTarFile(archive, name, target, mode);
}
