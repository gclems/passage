import { markdownToDoc } from "@shared/markdown";
import { countDoc, type TextCount } from "@shared/text-count";

// Durée de calcul avant de rendre la main à l'interface, en millisecondes.
const MAX_BLOCKING_TIME = 10;

/** body : texte compté, pour reconnaître un compte périmé. */
type FileCount = { body: string; count: TextCount };

export type FileCounts = ReadonlyMap<string, FileCount>;

type CountedFile = { filePath: string; body: string | null };

/**
 * Crée une fonction qui compte des fichiers, par chemin, sans recompter ceux
 * qui n'ont pas changé depuis son dernier appel. Un nouvel appel arrête le
 * précédent, dont le résultat est alors incomplet et à ignorer.
 */
export function createFileCounter(): (
	files: CountedFile[],
) => Promise<FileCounts> {
	let known = new Map<string, FileCount>();
	let lastRun = 0;

	return async (files) => {
		lastRun++;
		const run = lastRun;
		const counts = new Map<string, FileCount>();
		let start = performance.now();
		for (const { filePath, body } of files) {
			if (body === null) continue;
			let file = known.get(filePath);
			if (file?.body !== body) {
				if (performance.now() - start > MAX_BLOCKING_TIME) {
					await new Promise((resolve) => setTimeout(resolve));
					// Dépassé : ses textes sont périmés.
					if (run !== lastRun) return counts;
					start = performance.now();
				}
				file = { body, count: countDoc(markdownToDoc(body)) };
				// Gardé aussi si cet appel est arrêté avant la fin.
				known.set(filePath, file);
			}
			counts.set(filePath, file);
		}
		// Oublie les fichiers qui ne sont plus demandés.
		known = new Map(counts);
		return counts;
	};
}
