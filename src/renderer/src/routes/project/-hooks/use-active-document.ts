import { useEffect, useState } from "react";

import {
	documentTitle,
	type MarkdownFile,
	parseMarkdown,
} from "@shared/markdown";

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
	const [document, setDocument] = useState<ActiveDocument | null>(null);

	useEffect(() => {
		if (!tree || activeDocument === null) {
			setDocument(null);
			return;
		}
		// Une lecture lente ne doit pas écraser le résultat d'une plus récente.
		let cancelled = false;

		window.api.projectFs.readFile(activeDocument).then(
			(content) => {
				if (cancelled) return;
				const { meta, body } = parseMarkdown(content);
				setDocument({
					path: activeDocument,
					title: documentTitle(activeDocument, meta),
					meta,
					body,
				});
			},
			() => {
				if (!cancelled) setDocument(null);
			},
		);

		return () => {
			cancelled = true;
		};
	}, [tree, activeDocument]);

	return document;
}
