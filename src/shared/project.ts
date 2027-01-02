/** Extension du fichier d'entrée d'un projet (sans le point). */
export const PROJECT_EXTENSION = "passage";

/**
 * Version du format des projets, écrite dans le fichier d'entrée (clé
 * `format`, cf. resources/project-template). À incrémenter à chaque changement incompatible de structure.
 */
export const PROJECT_FORMAT = 1;

export function isProjectFile(path: string): boolean {
	return path.toLowerCase().endsWith(`.${PROJECT_EXTENSION}`);
}

function splitPath(path: string): string[] {
	// Hors de Windows, « \ » est un caractère comme un autre.
	return path.split(path.startsWith("/") ? "/" : /[\\/]/);
}

/** Nom du fichier d'entrée dans son dossier, racine du projet. */
export function projectFileName(path: string): string {
	return splitPath(path).at(-1) ?? path;
}

/** Nom du dossier d'un projet, son titre quand il n'en a pas. */
export function projectFolderName(path: string): string {
	return splitPath(path).at(-2) ?? "";
}

/** Dossier des tomes, relatif à la racine du projet. */
export const BOOKS_DIRECTORY = "books";

/** Fichier de structure d'un tome, à la racine de son dossier. */
export const MANUSCRIPT_FILE = "manuscript.yaml";

/**
 * Chemin relatif à la racine du projet d'un tome (book : nom de son dossier
 * dans books/) ou, avec file, d'un fichier de ce tome.
 */
export function bookPath(book: string, file?: string): string {
	const dir = `${BOOKS_DIRECTORY}/${book}`;
	return file ? `${dir}/${file}` : dir;
}

/** Dossier des notes, relatif à la racine du projet : un sous-dossier par catégorie. */
export const NOTES_DIRECTORY = "notes";

/** Fichier de configuration d'une catégorie de notes, à la racine de son dossier. */
export const NOTE_CATEGORY_FILE = "config.yaml";
