import { existsSync } from "node:fs";

import { writeAtomic } from "../write-atomic";
import { ExportError } from "./export-error";

/** Écrit le fichier exporté. Après un échec, celui qu'il remplaçait est intact. */
export async function writeTarget(
	target: string,
	content: Uint8Array,
): Promise<void> {
	try {
		await writeAtomic(target, content);
	} catch (error) {
		const { code = "", syscall } = error as NodeJS.ErrnoException;
		// Le dossier accepte l'écriture, mais pas le remplacement du fichier :
		// sous Windows, Word empêche de remplacer un document qu'il a ouvert.
		if (
			syscall === "rename" &&
			["EBUSY", "EPERM", "EACCES"].includes(code) &&
			existsSync(target)
		) {
			throw new ExportError("fileInUse", target, { cause: error });
		}
		throw error;
	}
}
