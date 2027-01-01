import { useCallback, useMemo, useState } from "react";

import { createFinder } from "@shared/text-search";
import { useTranslation } from "react-i18next";

import { useAsyncValue } from "@/hooks/use-async-value";
import {
	createSearcher,
	listDocuments,
	resultsState,
	type SearchRequest,
	type SearchResults,
} from "@/routes/project/-hooks/search-files";
import type { Book } from "@/routes/project/-hooks/use-books";
import type { NoteCategory } from "@/routes/project/-hooks/use-notes";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useOpenDocumentsStore } from "@/stores/open-documents";
import { useSearchStore } from "@/stores/search";

export type Search = {
	/**
	 * Résultats à montrer, null s'il n'y en a pas encore ou rien à chercher.
	 * Pendant la saisie, les précédents restent affichés.
	 */
	results: SearchResults | null;
	/** true si results n'est pas celui de la demande actuelle. */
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
	const request = useMemo<SearchRequest>(
		() => ({ query, scope, includeTrash, path }),
		[query, scope, includeTrash, path],
	);

	const [search] = useState(createSearcher);
	const load = useCallback(
		() => search(all, openDocs, request),
		[search, all, openDocs, request],
	);
	const results = useAsyncValue<SearchResults | null>(load, null);

	const isBlank = useMemo(() => createFinder(query) === null, [query]);
	if (isBlank) return { results: null, isPending: false };
	const state = results ? resultsState(results, request) : "outdated";
	return {
		results: state === "outdated" ? null : results,
		isPending: state !== "current",
	};
}
