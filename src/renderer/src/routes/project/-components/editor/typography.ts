import { Extension } from "@tiptap/core";
import { closeHistory, undo } from "@tiptap/pm/history";
import {
	type EditorState,
	Plugin,
	PluginKey,
	type Transaction,
} from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

import { typographicEdit } from "@/routes/project/-components/editor/typography-rules";

/** true juste après un remplacement : Retour arrière l'annule. */
const key = new PluginKey<boolean>("typography");

/**
 * Typographie française à la saisie. Ne voit que ce qui est tapé, un caractère
 * à la fois : ni collage, ni chargement, ni texte existant.
 */
export const Typography = Extension.create<{ isEnabled: () => boolean }>({
	name: "typography",

	// Après les raccourcis Markdown de TipTap (« > », « --- »), qui lisent le
	// même texte.
	priority: 50,

	addOptions: () => ({ isEnabled: () => false }),

	addProseMirrorPlugins() {
		return [typographyPlugin(this.options.isEnabled)];
	},
});

export function typographyPlugin(isEnabled: () => boolean): Plugin<boolean> {
	// Caractère composé à traiter, et nombre de caractères tapés depuis.
	let composed: { data: string; typedAfter: number } | null = null;

	return new Plugin<boolean>({
		key,
		state: {
			init: () => false,
			apply: (tr, current) =>
				tr.getMeta(key) ?? (current && !tr.docChanged && !tr.selectionSet),
		},
		props: {
			handleTextInput(view, _from, _to, text, insert) {
				if (composed && !view.composing) composed.typedAfter += text.length;
				// Plusieurs caractères : suggestion du correcteur, dictée…
				if (view.composing || text.length !== 1 || !isEnabled()) return false;
				const inserted = insert();
				if (!replacement(view.state.apply(inserted))) return false;
				view.dispatch(inserted);
				replaceTyped(view);
				return true;
			},
			handleKeyDown(view, event) {
				const isBackspace =
					event.key === "Backspace" &&
					!(event.shiftKey || event.ctrlKey || event.altKey || event.metaKey);
				if (!isBackspace || view.composing || !key.getState(view.state)) {
					return false;
				}
				return undo(view.state, view.dispatch);
			},
			handleDOMEvents: {
				// Touche morte ou IME : le caractère n'est définitif, et dans le
				// document, qu'une fois la composition finie.
				compositionend(view, { data }) {
					if (data?.length !== 1) return false;
					const current = { data, typedAfter: 0 };
					composed = current;
					setTimeout(() => {
						if (composed === current) composed = null;
						if (view.isDestroyed || view.composing || !isEnabled()) return;
						const { typedAfter } = current;
						const before = view.state.selection.$from.nodeBefore?.text ?? "";
						if (before.at(-1 - typedAfter) === data) {
							replaceTyped(view, typedAfter);
						}
					});
					return false;
				},
			},
		},
	});
}

/**
 * Remplace ce qui vient d'être tapé, typedAfter caractères avant le curseur, en
 * une étape d'annulation à part.
 */
function replaceTyped(view: EditorView, typedAfter = 0): void {
	const tr = replacement(view.state, typedAfter);
	if (!tr) return;
	view.dispatch(closeHistory(tr).scrollIntoView());
	// La suite de la saisie ne doit pas s'annuler avec le remplacement.
	view.dispatch(closeHistory(view.state.tr));
}

function replacement(state: EditorState, typedAfter = 0): Transaction | null {
	const { $from, empty } = state.selection;
	const { parent, parentOffset } = $from;
	if (!empty || !parent.isTextblock) return null;
	// Un caractère par position.
	const text = parent.textBetween(0, parent.content.size, undefined, "\uFFFC");
	const edit = typographicEdit(text, parentOffset - typedAfter);
	if (!edit) return null;

	const start = $from.start();
	const from = start + edit.from;
	const to = start + edit.to;
	// Une espace en trop, retirée, n'a pas à revenir par Retour arrière.
	if (edit.insert === "") return state.tr.delete(from, to);
	const marks = state.doc.nodeAt(to - 1)?.marks;
	return (
		state.tr
			.replaceWith(from, to, state.schema.text(edit.insert, marks))
			// Retour arrière efface d'abord ce qui a été tapé depuis.
			.setMeta(key, typedAfter === 0)
	);
}
