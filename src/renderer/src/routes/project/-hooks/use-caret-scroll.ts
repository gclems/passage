import { useEffect } from "react";

import type { Editor } from "@tiptap/core";
import type { EditorView } from "@tiptap/pm/view";

import {
	caretLine,
	centerCaret,
	isCentered,
	viewportOf,
} from "@/routes/project/-components/editor/typewriter-scroll";
import { useFocusModeStore } from "@/stores/focus-mode";
import { useTypewriterStore } from "@/stores/typewriter";

/** Espace avant et après le texte, pour centrer la première et la dernière ligne. */
const SPACE = "--typewriter-space";

/**
 * Applique le défilement « machine à écrire » au document affiché, et garde le
 * curseur visible quand la hauteur change (mode concentration, plein écran). À
 * appeler après useDocumentEditor, et avant useSearchInEditor, qui a le dernier mot.
 */
export function useCaretScroll(editor: Editor, path: string | undefined): void {
	const isTypewriter = useTypewriterStore((state) => state.enabled);

	useEffect(() => {
		if (editor.isDestroyed || path === undefined) return;
		const { view } = editor;
		const viewport = viewportOf(view);
		if (!viewport) return;

		let height = viewport.clientHeight;
		setSpace(view, viewport, isTypewriter ? height / 2 : 0);
		if (isTypewriter) centerCaret(view);

		// Ligne du curseur juste avant le changement de mode, qui peut aussi
		// élargir la page et donc redécouper tout le texte.
		let beforeMode: ReturnType<typeof caretLine> | null = null;
		const unsubscribe = useFocusModeStore.subscribe((state, previous) => {
			// Les barres de ce mode passent par-dessus la page, qui ne bouge pas.
			if (state.enabled === previous.enabled || editor.isDestroyed) return;
			beforeMode = caretLine(view, viewport);
		});

		const observer = new ResizeObserver(() => {
			const previous = height;
			height = viewport.clientHeight;
			if (height === previous || editor.isDestroyed) return;
			const before = beforeMode ?? caretLine(view, viewport);
			beforeMode = null;
			if (isTypewriter) setSpace(view, viewport, height / 2);

			if (isTypewriter && isCentered(before, previous)) {
				centerCaret(view);
				return;
			}
			// Curseur hors de l'écran : l'auteur a choisi ce qu'il regarde.
			if (before.bottom <= 0 || before.top >= previous) return;
			const lineHeight = before.bottom - before.top;
			const top = Math.min(before.top, height - 2 * lineHeight);
			viewport.scrollTop += caretLine(view, viewport).top - top;
		});
		observer.observe(viewport);
		return () => {
			unsubscribe();
			observer.disconnect();
		};
	}, [editor, path, isTypewriter]);
}

/** Sans que le texte bouge à l'écran. */
function setSpace(
	view: EditorView,
	viewport: HTMLElement,
	space: number,
): void {
	const value = `${space}px`;
	if ((viewport.style.getPropertyValue(SPACE) || "0px") === value) return;
	const before = caretLine(view, viewport).top;
	viewport.style.setProperty(SPACE, value);
	viewport.scrollTop += caretLine(view, viewport).top - before;
}
