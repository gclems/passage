import { useCallback, useMemo, useState } from "react";

import { documentTitle } from "@shared/markdown";
import { createFinder } from "@shared/text-search";
import { useTranslation } from "react-i18next";

import { useAsyncValue } from "@/hooks/use-async-value";
import {
	createSearcher,
	listDocuments,
	type SearchedDocument,
	type SearchResults,
} from "@/routes/project/-hooks/search-files";
import type { Book } from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useOpenDocumentsStore } from "@/stores/open-documents";
import { useSearchStore } from "@/stores/search";

export type Search = {
	/** Documents où l'on cherche, dans l'ordre des résultats. */
	documents: SearchedDocument[];
	/** Derniers résultats connus, null s'il n'y a rien à chercher. */
	results: SearchResults | null;
	/** true si results est celui d'une saisie ou d'options précédentes. */
	isPending: boolean;
};

/** Résultats de la recherche ouverte, à jour du disque et de l'éditeur. */
export function useSearch(books: Book[], categories: NoteCategory[]): Search {
	const { t } = useTranslation();
	const query = useSearchStore((state) => state.query);
	const scope = useSearchStore((state) => state.scope);
	const includeTrash = useSearchStore((state) => state.includeTrash);
	const openDocs = useOpenDocumentsStore((state) => state.documents);
	const activeDocument = useActiveDocumentStore(
		(state) => state.activeDocument,
	);
	// Le document affiché ne compte pas dans une recherche sur tout le projet.
	const path = scope === "document" ? activeDocument : null;

	const all = useMemo(
		() =>
			listDocuments(books, categories, {
				unclassified: t("project.search.sections.unclassified"),
				trash: t("project.search.sections.trash"),
				notes: t("project.search.sections.notes"),
			}),
		[books, categories, t],
	);
	const documents = useMemo(() => {
		if (scope === "document") {
			if (path === null) return [];
			const document = [...all.documents, ...all.trash].find(
				({ filePath }) => filePath === path,
			);
			// Absent des listes, comme dans un tome dont la structure est illisible :
			// son texte est alors celui de l'éditeur.
			return [
				document ?? {
					filePath: path,
					title: documentTitle(path),
					location: [],
					book: null,
					body: null,
				},
			];
		}
		return includeTrash ? [...all.documents, ...all.trash] : all.documents;
	}, [all, scope, path, includeTrash]);

	const [search] = useState(createSearcher);
	const load = useCallback(
		() => search(documents, openDocs, query),
		[search, documents, openDocs, query],
	);
	const results = useAsyncValue<SearchResults | null>(load, null);

	const isBlank = useMemo(() => createFinder(query) === null, [query]);
	return {
		documents,
		results: isBlank ? null : results,
		isPending: !isBlank && results?.query !== query,
	};
}
