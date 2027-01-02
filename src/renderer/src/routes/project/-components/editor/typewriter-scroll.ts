import { Extension } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/**
 * Entre deux lignes d'un même paragraphe, une position en désigne deux : la fin
 * de l'une (-1) et le début de l'autre (1).
 */
type Side = -1 | 1;

// En dessous, la ligne est déjà au centre : gras et italique n'ont pas
// exactement la même hauteur.
const TOLERANCE = 2;

const key = new PluginKey<Side>("typewriterScroll");

/**
 * Défilement « machine à écrire » : la ligne du curseur reste au centre.
 * N'intervient que là où ProseMirror veut montrer le curseur (frappe, flèches,
 * annulation) : ni clic, ni sélection, ni molette, ni recherche.
 */
export const TypewriterScroll = Extension.create<{ isEnabled: () => boolean }>({
	name: "typewriterScroll",

	addOptions: () => ({ isEnabled: () => false }),

	addProseMirrorPlugins() {
		return [typewriterPlugin(this.options.isEnabled)];
	},
});

export function typewriterPlugin(isEnabled: () => boolean): Plugin<Side> {
	// Fin (⌘→ sous macOS) est la seule touche qui laisse le curseur en fin de ligne.
	let isLineEndKey = false;

	return new Plugin<Side>({
		key,
		state: {
			init: () => 1,
			apply(tr, current) {
				// Le curseur suit ce qu'on vient de taper.
				if (tr.docChanged) return -1;
				if (!tr.selectionSet) return current;
				return isLineEndKey ? -1 : 1;
			},
		},
		props: {
			handleDOMEvents: {
				keydown(_view, event) {
					isLineEndKey =
						event.key === "End" ||
						(event.metaKey && event.key === "ArrowRight");
				},
				mousedown() {
					isLineEndKey = false;
				},
			},
			handleScrollToSelection(view) {
				const { selection } = view.state;
				const isCaret = selection.empty || selection instanceof NodeSelection;
				return isEnabled() && isCaret && centerCaret(view);
			},
		},
	});
}

/** Zone de défilement où se trouve l'éditeur. */
export function viewportOf(view: EditorView): HTMLElement | null {
	return view.dom.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
}

/** Haut et bas de la ligne du curseur, depuis le haut de la zone visible. */
export function caretLine(
	view: EditorView,
	viewport: HTMLElement,
): { top: number; bottom: number } {
	const { $head, from } = view.state.selection;
	const origin = viewport.getBoundingClientRect().top;
	if (view.state.selection instanceof NodeSelection) {
		const node = view.nodeDOM(from);
		if (node instanceof Element) {
			const { top, bottom } = node.getBoundingClientRect();
			return { top: top - origin, bottom: bottom - origin };
		}
	}
	// -1 n'a de sens qu'après un caractère de la même ligne.
	const side = $head.nodeBefore?.isText ? (key.getState(view.state) ?? 1) : 1;
	const { top, bottom } = view.coordsAtPos($head.pos, side);
	return { top: top - origin, bottom: bottom - origin };
}

export function isCentered(
	{ top, bottom }: { top: number; bottom: number },
	height: number,
): boolean {
	return Math.abs((top + bottom - height) / 2) < TOLERANCE;
}

/**
 * Amène la ligne du curseur au centre, d'un coup : une animation prendrait du
 * retard sur la frappe. false s'il n'y a pas de zone de défilement.
 */
export function centerCaret(view: EditorView): boolean {
	const viewport = viewportOf(view);
	if (!viewport) return false;
	const line = caretLine(view, viewport);
	const height = viewport.clientHeight;
	if (!isCentered(line, height)) {
		viewport.scrollTop += (line.top + line.bottom - height) / 2;
	}
	return true;
}
