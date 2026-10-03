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
