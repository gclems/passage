import { useCallback, useMemo, useRef } from "react";

import { markdownToDoc } from "@shared/markdown";
import {
	addCounts,
	countDoc,
	EMPTY_COUNT,
	type TextCount,
} from "@shared/text-count";

import { useAsyncValue } from "@/hooks/use-async-value";
import { countNode } from "@/routes/project/-components/editor/count-node";
import {
	type Book,
	flattenNodes,
	type ManuscriptNode,
} from "@/routes/project/-hooks/use-books";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useOpenDocumentsStore } from "@/stores/open-documents";

// Durée de calcul avant de rendre la main à l'interface, en millisecondes.
const MAX_BLOCKING_TIME = 10;

type FileCount = { body: string; count: TextCount };
type FileCounts = ReadonlyMap<string, FileCount>;

export type Counts = {
	/** Document affiché, null s'il n'y en a pas. */
	document: TextCount | null;
	/**
	 * Document affiché avec ses descendants, null s'il n'en a pas. count est
	 * null tant qu'un des fichiers n'est pas compté.
	 */
	element: { title: string; count: TextCount | null } | null;
	/** Manuscrit du tome affiché, null tant qu'un fichier n'est pas compté. */
	book: TextCount | null;
};

/** Comptes du document et du tome affichés, texte non enregistré compris. */
export function useCounts(books: Book[], activeBook: Book | null): Counts {
	const path = useActiveDocumentStore((state) => state.activeDocument);
	const documents = useOpenDocumentsStore((state) => state.documents);

	const element = useMemo(
		() =>
			books
				.flatMap(({ nodes, trash }) => flattenNodes([...nodes, ...trash]))
				.find(
					({ filePath, children }) => filePath === path && children.length > 0,
				),
		[books, path],
	);
	const bookNodes = useMemo(
		() => flattenNodes(activeBook?.nodes ?? []),
		[activeBook],
	);
	const elementNodes = useMemo(
		() => flattenNodes(element ? [element] : []),
		[element],
	);
	const files = useFileCounts(bookNodes, elementNodes);

	/** Un document ouvert est compté tel qu'il est dans l'éditeur. */
	function total(nodes: ManuscriptNode[]): TextCount | null {
		let sum = EMPTY_COUNT;
		for (const { filePath, body } of nodes) {
			const open = documents[filePath];
			if (!open && body === null) continue;
			const count = open ? countNode(open.doc) : files.get(filePath)?.count;
			if (!count) return null;
			sum = addCounts(sum, count);
		}
		return sum;
	}

	const document = path === null ? undefined : documents[path];
	return {
		document: document ? countNode(document.doc) : null,
		element: element
			? { title: element.title, count: total(elementNodes) }
			: null,
		book: total(bookNodes),
	};
}

/** Comptes des fichiers, par chemin. Seuls ceux qui ont changé sont recomptés. */
function useFileCounts(
	bookNodes: ManuscriptNode[],
	elementNodes: ManuscriptNode[],
): FileCounts {
	const known = useRef(new Map<string, FileCount>());

	const load = useCallback(async () => {
		let start = performance.now();
		for (const { filePath, body } of [...bookNodes, ...elementNodes]) {
			if (body === null || known.current.get(filePath)?.body === body) continue;
			if (performance.now() - start > MAX_BLOCKING_TIME) {
				await new Promise((resolve) => setTimeout(resolve));
				start = performance.now();
			}
			known.current.set(filePath, {
				body,
				count: countDoc(markdownToDoc(body)),
			});
		}
		return new Map(known.current);
	}, [bookNodes, elementNodes]);

	return useAsyncValue<FileCounts>(load, new Map());
}
