import { markdownToDoc } from "@shared/markdown";
import {
	addCounts,
	countDoc,
	EMPTY_COUNT,
	type TextCount,
} from "@shared/text-count";
import type { Node } from "@tiptap/pm/model";

import { countNode } from "@/routes/project/-components/editor/count-node";
import { createLatestRun } from "@/routes/project/-hooks/latest-run";

/** body : texte compté, pour reconnaître un compte périmé. */
type FileCount = { body: string; count: TextCount };

export type FileCounts = ReadonlyMap<string, FileCount>;

export type CountedFile = { filePath: string; body: string | null };

/**
 * Crée une fonction qui compte des fichiers, par chemin, sans recompter ceux
 * qui n'ont pas changé depuis son dernier appel. Un nouvel appel arrête le
 * précédent, dont le résultat est alors incomplet et à ignorer.
 */
export function createFileCounter(): (
	files: CountedFile[],
) => Promise<FileCounts> {
	let known = new Map<string, FileCount>();
	const startRun = createLatestRun();

	return async (files) => {
		const isOutdated = startRun();
		const counts = new Map<string, FileCount>();
		for (const { filePath, body } of files) {
			if (body === null) continue;
			let file = known.get(filePath);
			if (file?.body !== body) {
				// Dépassé : ses textes sont périmés.
				if (await isOutdated()) return counts;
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

/**
 * Total de plusieurs fichiers. Un document ouvert est compté tel qu'il est dans
 * l'éditeur. null tant qu'un des fichiers n'est pas compté, ou est à recompter.
 */
export function totalCount(
	files: CountedFile[],
	counts: FileCounts,
	documents: Record<string, { doc: Node }>,
): TextCount | null {
	let sum = EMPTY_COUNT;
	for (const { filePath, body } of files) {
		const open = documents[filePath];
		if (open) {
			sum = addCounts(sum, countNode(open.doc));
		} else if (body !== null) {
			const file = counts.get(filePath);
			if (file?.body !== body) return null;
			sum = addCounts(sum, file.count);
		}
	}
	return sum;
}
