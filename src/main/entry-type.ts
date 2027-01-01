import type { Dirent, Stats } from "node:fs";
import { lstat } from "node:fs/promises";

type EntryType = Pick<
	Dirent | Stats,
	"isDirectory" | "isFile" | "isSymbolicLink"
>;

/**
 * Vrai type d'une entrée lue par readdir. Sous Windows, readdir annonce comme
 * un lien tout élément marqué par un autre programme, dont les fichiers à la
 * demande de OneDrive ; lstat ne le fait que pour un vrai lien.
 */
export async function entryType(
	path: string,
	entry: Dirent,
): Promise<EntryType> {
	if (!entry.isSymbolicLink()) return entry;
	try {
		return await lstat(path);
	} catch (error) {
		// Supprimé entre-temps.
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return entry;
		throw error;
	}
}
