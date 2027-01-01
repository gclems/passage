import { randomBytes } from "node:crypto";
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** Suffixe des fichiers et dossiers temporaires de Passage, ignorés partout. */
export const TEMP_SUFFIX = ".passage-tmp";

/** Chemin temporaire inédit dans dir, donc sur le même volume que la cible du renommage. */
export function tempPath(dir: string): string {
	return join(dir, `.${randomBytes(8).toString("hex")}${TEMP_SUFFIX}`);
}

/** Crée un dossier et ses parents, s'il n'existe pas. */
async function ensureDirectory(path: string): Promise<void> {
	try {
		await mkdir(path, { recursive: true });
	} catch (error) {
		// Windows refuse de créer la racine d'un lecteur (« E:\ »), même si elle
		// existe déjà.
		const existing = await stat(path).catch(() => null);
		if (!existing?.isDirectory()) throw error;
	}
}

/**
 * Écrit dans un fichier temporaire puis le renomme : un plantage en cours
 * d'écriture ne laisse jamais un fichier tronqué.
 */
export async function writeAtomic(
	file: string,
	content: string | Uint8Array,
): Promise<void> {
	await ensureDirectory(dirname(file));
	const temp = tempPath(dirname(file));
	try {
		await writeFile(temp, content, "utf8");
		await rename(temp, file);
	} catch (error) {
		await rm(temp, { force: true });
		throw error;
	}
}
