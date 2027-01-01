import { NOTE_DEFINITION } from "@shared/markdown/pandoc-syntax";
import HorizontalRule from "@tiptap/extension-horizontal-rule";
import { type Command, TextSelection } from "@tiptap/pm/state";

/**
 * Séparateur de scène (« * * * »). La commande de TipTap effacerait le texte
 * sélectionné : celle-ci insère le séparateur après lui.
 */
export const SceneBreak = HorizontalRule.extend({
	addCommands() {
		return {
			setHorizontalRule:
				() =>
				({ state, dispatch }) =>
					insertSceneBreak(state, dispatch),
		};
	},
});

/**
 * Insère un séparateur à la fin de la sélection, en coupant le paragraphe s'il
 * le faut, et place le curseur au début du paragraphe qui suit, créé au besoin.
 */
export const insertSceneBreak: Command = (state, dispatch) => {
	if (!dispatch) return true;
	const { tr, schema, selection } = state;
	const { $to } = selection;

	let position = $to.pos;
	if ($to.parent.isTextblock) {
		if ($to.parentOffset === 0) {
			position = $to.before();
		} else {
			if ($to.parentOffset < $to.parent.content.size) tr.split($to.pos);
			position = $to.pos + 1;
		}
	}
	tr.insert(position, schema.nodes.horizontalRule.create());

	const after = position + 1;
	const next = tr.doc.resolve(after).nodeAfter;
	// Écrire devant une définition de note en ferait du texte ordinaire.
	if (!next?.isTextblock || NOTE_DEFINITION.test(next.textContent)) {
		tr.insert(after, schema.nodes.paragraph.create());
	}
	tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
	dispatch(tr);
	return true;
};
