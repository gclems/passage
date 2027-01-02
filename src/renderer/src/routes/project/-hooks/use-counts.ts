import { useCallback, useMemo, useState } from "react";

import type { TextCount } from "@shared/text-count";

import { useAsyncValue } from "@/hooks/use-async-value";
import { countNode } from "@/routes/project/-components/editor/count-node";
import {
	type CountedFile,
	createFileCounter,
	type FileCounts,
	totalCount,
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

/** Comptes de fichiers, tels qu'ils sont sur le disque. files est à mémoïser. */
export function useFileCounts(files: CountedFile[]): FileCounts {
	const [countFiles] = useState(createFileCounter);
	const load = useCallback(() => countFiles(files), [countFiles, files]);
	return useAsyncValue<FileCounts>(load, new Map());
}

/** Document affiché s'il a des enfants, même hors du tome affiché. */
function useActiveElement(books: Book[]): ManuscriptNode | undefined {
	const path = useActiveDocumentStore((state) => state.activeDocument);
	return useMemo(
		() =>
			books
				.flatMap(({ nodes, trash }) => flattenNodes([...nodes, ...trash]))
				.find(
					({ filePath, children }) => filePath === path && children.length > 0,
				),
		[books, path],
	);
}

/** Comptes des fichiers du tome affiché, et du document affiché. */
export function useManuscriptCounts(
	books: Book[],
	activeBook: Book | null,
): FileCounts {
	const element = useActiveElement(books);
	return useFileCounts(
		useMemo(
			() =>
				flattenNodes([
					...(activeBook?.nodes ?? []),
					...(element ? [element] : []),
				]),
			[activeBook, element],
		),
	);
}

/** Comptes du document et du tome affichés, texte non enregistré compris. */
export function useCounts(
	books: Book[],
	activeBook: Book | null,
	fileCounts: FileCounts,
): Counts {
	const path = useActiveDocumentStore((state) => state.activeDocument);
	const documents = useOpenDocumentsStore((state) => state.documents);
	const element = useActiveElement(books);
	const total = (nodes: ManuscriptNode[]) =>
		totalCount(flattenNodes(nodes), fileCounts, documents);

	const document = path === null ? undefined : documents[path];
	return {
		document: document ? countNode(document.doc) : null,
		element: element ? { title: element.title, count: total([element]) } : null,
		book: total(activeBook?.nodes ?? []),
	};
}

/**
 * Mots de plusieurs documents, null tant qu'ils ne sont pas tous comptés. Une
 * frappe ne refait le rendu que si ce nombre change.
 */
export function useWords(
	files: CountedFile[],
	fileCounts: FileCounts,
): number | null {
	return useOpenDocumentsStore(
		({ documents }) => totalCount(files, fileCounts, documents)?.words ?? null,
	);
}
