import { randomBytes } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** Suffixe des fichiers et dossiers temporaires de Passage, ignorés partout. */
export const TEMP_SUFFIX = ".passage-tmp";

/** Chemin temporaire inédit dans dir, donc sur le même volume que la cible du renommage. */
export function tempPath(dir: string): string {
	return join(dir, `.${randomBytes(8).toString("hex")}${TEMP_SUFFIX}`);
}

/**
 * Écrit dans un fichier temporaire puis le renomme : un plantage en cours
 * d'écriture ne laisse jamais un fichier tronqué.
 */
export async function writeAtomic(
	file: string,
	content: string | Uint8Array,
): Promise<void> {
	await mkdir(dirname(file), { recursive: true });
	const temp = tempPath(dirname(file));
	try {
		await writeFile(temp, content, "utf8");
		await rename(temp, file);
	} catch (error) {
		await rm(temp, { force: true });
		throw error;
	}
}
