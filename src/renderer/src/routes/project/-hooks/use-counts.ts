import { useCallback, useMemo, useState } from "react";

import { addCounts, EMPTY_COUNT, type TextCount } from "@shared/text-count";

import { useAsyncValue } from "@/hooks/use-async-value";
import { countNode } from "@/routes/project/-components/editor/count-node";
import {
	createFileCounter,
	type FileCounts,
} from "@/routes/project/-hooks/count-files";
import {
	type Book,
	flattenNodes,
	type ManuscriptNode,
} from "@/routes/project/-hooks/use-books";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useOpenDocumentsStore } from "@/stores/open-documents";

export type Counts = {
	/** Document affiché, null s'il n'y en a pas. */
	document: TextCount | null;
	/**
	 * Document affiché avec ses descendants, null s'il n'en a pas. count est
	 * null tant qu'un des fichiers n'est pas compté, ou est à recompter.
	 */
	element: { title: string; count: TextCount | null } | null;
	/** Manuscrit du tome affiché, null tant qu'un fichier est à compter. */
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
	const [countFiles] = useState(createFileCounter);
	const load = useCallback(
		() => countFiles([...bookNodes, ...elementNodes]),
		[countFiles, bookNodes, elementNodes],
	);
	const files = useAsyncValue<FileCounts>(load, new Map());

	/** Un document ouvert est compté tel qu'il est dans l'éditeur. */
	function total(nodes: ManuscriptNode[]): TextCount | null {
		let sum = EMPTY_COUNT;
		for (const { filePath, body } of nodes) {
			const open = documents[filePath];
			if (open) {
				sum = addCounts(sum, countNode(open.doc));
			} else if (body !== null) {
				const file = files.get(filePath);
				if (file?.body !== body) return null;
				sum = addCounts(sum, file.count);
			}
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
