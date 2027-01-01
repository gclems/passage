import { useEffect } from "react";

import type { Editor } from "@tiptap/core";
import { Selection, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

import { relocateMatch } from "@/routes/project/-components/editor/find-in-node";
import { setSearchHighlight } from "@/routes/project/-components/editor/search-highlight";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useSearchStore } from "@/stores/search";

/**
 * Surligne la recherche en cours dans l'éditeur, et y montre le résultat
 * choisi. À appeler après useDocumentEditor, qui met le document dans l'éditeur.
 */
export function useSearchInEditor(
	editor: Editor,
	path: string | undefined,
): void {
	const query = useSearchStore((state) => (state.opened ? state.query : null));
	const target = useActiveDocumentStore((state) => state.target);

	useEffect(() => {
		if (editor.isDestroyed || path === undefined) return;
		setSearchHighlight(editor, query);
	}, [editor, path, query]);

	useEffect(() => {
		const { activeDocument, clearTarget } = useActiveDocumentStore.getState();
		// Le document demandé est encore en cours de lecture.
		if (!target || editor.isDestroyed || path !== activeDocument) return;
		const { view } = editor;
		const { doc, tr } = view.state;
		// Le texte a pu changer depuis la recherche : plutôt le début du document
		// qu'un mauvais endroit.
		const match =
			target.match && relocateMatch(doc, target.query, target.match);
		view.dispatch(
			tr.setSelection(
				match
					? TextSelection.create(doc, match.from, match.to)
					: Selection.atStart(doc),
			),
		);
		if (target.shouldFocus) view.focus();
		reveal(view);
		clearTarget();
	}, [editor, path, target]);

	// À la fermeture, l'auteur reprend son texte où il en était.
	useEffect(() => {
		if (path === undefined) return;
		return useSearchStore.subscribe(({ opened }, previous) => {
			if (!opened && previous.opened && !editor.isDestroyed) {
				editor.view.focus();
			}
		});
	}, [editor, path]);
}

/**
 * Fait défiler jusqu'à la sélection, sauf si elle est déjà bien visible.
 * ProseMirror ne le ferait que si l'éditeur avait le focus.
 */
function reveal(view: EditorView): void {
	const viewport = view.dom.closest('[data-slot="scroll-area-viewport"]');
	if (!viewport) return;
	const { top, height } = viewport.getBoundingClientRect();
	const position = view.coordsAtPos(view.state.selection.from).top - top;
	if (position > height * 0.1 && position < height * 0.8) return;
	viewport.scrollTop += position - height / 3;
}
