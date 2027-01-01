import { realpath } from "node:fs/promises";

// Écritures dans un projet et opérations sur ses versions, une à la fois : deux
// fenêtres peuvent ouvrir le même dossier, par deux fichiers d'entrée.
const queues = new Map<string, Promise<unknown>>();

/**
 * Exécute une tâche après celles déjà demandées pour ce projet. Une tâche ne
 * doit pas en attendre une autre de la même file : elle se bloquerait.
 */
export async function runExclusive<T>(
	root: string,
	task: () => Promise<T>,
): Promise<T> {
	// Dossier disparu : la tâche échouera d'elle-même, avec la bonne erreur.
	const key = await realpath(root).catch(() => root);
	const result = (queues.get(key) ?? Promise.resolve()).then(task);
	const settled = result.catch(() => undefined);
	queues.set(key, settled);
	settled.then(() => {
		if (queues.get(key) === settled) queues.delete(key);
	});
	return result;
}
