import { useCallback } from "react";

import {
	documentTitle,
	type MarkdownFile,
	parseMarkdown,
} from "@shared/markdown";

import { useAsyncValue } from "@/hooks/use-async-value";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useProjectTreeStore } from "@/stores/project-tree";

export type ActiveDocument = MarkdownFile & {
	/**
	 * Chemin relatif à la racine du projet, séparateur « / »
	 * (« books/book1/chapter1.md », « notes/characters/hero.md »…).
	 */
	path: string;
	/** Titre du front matter, ou à défaut le nom du fichier. */
	title: string;
};

/**
 * Document choisi dans useActiveDocumentStore, relu à chaque nouvel arbre.
 * null s'il n'y a pas de document choisi, ou s'il est illisible. meta peut
 * être modifié puis réécrit avec stringifyMarkdown sans perdre le front matter.
 */
export function useActiveDocument(): ActiveDocument | null {
	const tree = useProjectTreeStore((state) => state.tree);

	const activeDocument = useActiveDocumentStore(
		(state) => state.activeDocument,
	);

	const load = useCallback(() => {
		if (!tree || activeDocument === null) return null;
		return window.api.projectFs.readFile(activeDocument).then((content) => {
			const { meta, body } = parseMarkdown(content);
			return {
				path: activeDocument,
				title: documentTitle(activeDocument, meta),
				meta,
				body,
			};
		});
	}, [tree, activeDocument]);

	return useAsyncValue<ActiveDocument | null>(load, null);
}
