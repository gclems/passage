import type { SearchQuery } from "@shared/text-search";

import { isDialogOpen } from "@/hooks/is-dialog-open";
import type { TextMatch } from "@/routes/project/-components/editor/find-in-node";
import {
	adjacentMatch,
	type SearchedDocument,
	type SearchResults,
} from "@/routes/project/-hooks/search-files";
import { useActiveBookStore } from "@/stores/active-book";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useEditorSelectionStore } from "@/stores/editor-selection";

/** Ouvre le document d'un résultat, à son endroit. match null : au début. */
export function showResult(
	{ book, filePath }: SearchedDocument,
	match: TextMatch | null,
	query: SearchQuery,
	shouldFocus: boolean,
): void {
	if (book !== null) useActiveBookStore.getState().setActiveBook(book);
	useActiveDocumentStore
		.getState()
		.openAt(filePath, { query, match, shouldFocus });
}

/** Montre le résultat suivant (1) ou précédent (-1), à partir de la sélection. */
export function showAdjacentResult(
	{ request, documents, found }: SearchResults,
	step: 1 | -1,
): void {
	// La frappe suivante remplacerait le passage sélectionné, sans qu'on le voie.
	if (isDialogOpen()) return;
	const next = adjacentMatch(
		found,
		documents,
		{
			path: useActiveDocumentStore.getState().activeDocument,
			...useEditorSelectionStore.getState(),
		},
		step,
	);
	if (!next) return;
	// Changer de document recrée l'éditeur, qui perdrait le focus. Un champ, lui,
	// garde le sien.
	const { activeElement, body } = document;
	const shouldFocus =
		activeElement === null ||
		activeElement === body ||
		activeElement.closest(".tiptap") !== null;
	showResult(next.document, next.match, request.query, shouldFocus);
}
