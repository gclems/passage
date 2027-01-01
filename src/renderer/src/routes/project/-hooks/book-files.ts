import type { BookTarget } from "@shared/books";
import { bookPath } from "@shared/project";

import {
	type DirectoryEntry,
	runOperation,
	UnsavedTextError,
} from "@/routes/project/-hooks/document-files";
import {
	saveBeforeTrash,
	trashPath,
} from "@/routes/project/-hooks/save-documents";

// Opérations sur les tomes, dans la même file que les enregistrements. Un tome
// est désigné par le nom de son dossier. Le main modifie le fichier .passage.

/** Crée un tome vide à la fin du projet, et renvoie le nom de son dossier. */
export function createBook(title: string): Promise<string> {
	return runOperation(() => window.api.projectFs.createBook(title));
}

export function moveBook(book: string, target: BookTarget): Promise<void> {
	return runOperation(() => window.api.projectFs.moveBook(book, target));
}

/**
 * Envoie le dossier d'un tome à la corbeille de l'OS. Rien n'est supprimé s'il
 * ne contient pas exactement expected, renvoyé par inspectDirectory.
 */
export function deleteBook(
	book: string,
	expected: DirectoryEntry[],
): Promise<boolean> {
	return runOperation(async (checkOpen) => {
		const path = bookPath(book);
		const remove = () => window.api.projectFs.deleteBook(book, expected);
		if (
			!(await saveBeforeTrash(path)) ||
			!(await trashPath(path, checkOpen, remove))
		) {
			throw new UnsavedTextError();
		}
		return true;
	});
}

/** Retire de la liste un tome dont le dossier n'existe pas. */
export function unlistBook(book: string): Promise<void> {
	return runOperation(() => window.api.projectFs.unlistBook(book));
}
