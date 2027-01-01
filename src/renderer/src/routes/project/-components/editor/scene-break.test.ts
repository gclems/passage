import { docToMarkdown, markdownToDoc } from "@shared/markdown";
import { getSchema } from "@tiptap/core";
import { history, undo } from "@tiptap/pm/history";
import {
	AllSelection,
	EditorState,
	NodeSelection,
	TextSelection,
} from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import { insertSceneBreak } from "@/routes/project/-components/editor/scene-break";

const schema = getSchema(editorExtensions({ placeholder: "" }));

/** « | » marque le curseur, ou chaque bord de la sélection, dans le texte. */
function stateOf(markdown: string): EditorState {
	const doc = schema.nodeFromJSON(markdownToDoc(markdown));
	let state = EditorState.create({ doc, plugins: [history()] });
	const positions: number[] = [];
	for (let marker = find(state); marker !== null; marker = find(state)) {
		positions.push(marker);
		state = state.apply(state.tr.delete(marker, marker + 1));
	}
	const [from, to = from] = positions;
	return EditorState.create({
		doc: state.doc,
		selection: TextSelection.create(state.doc, from, to),
		plugins: [history()],
	});
}

function find({ doc }: EditorState): number | null {
	let found: number | null = null;
	doc.descendants((node, pos) => {
		const index = node.text?.indexOf("|") ?? -1;
		if (index >= 0) found ??= pos + index;
	});
	return found;
}

function insert(state: EditorState): EditorState {
	let next = state;
	insertSceneBreak(state, (tr) => {
		next = state.apply(tr);
	});
	return next;
}

const markdownOf = ({ doc }: EditorState) => docToMarkdown(doc.toJSON());

describe("séparateur de scène", () => {
	it.each([
		["fin du document", "Un.|", "Un.\n\n* * *\n\nX\n"],
		["fin de paragraphe", "Un.|\n\nDeux.", "Un.\n\n* * *\n\nXDeux.\n"],
		["début de paragraphe", "Un.\n\n|Deux.", "Un.\n\n* * *\n\nXDeux.\n"],
		["milieu de paragraphe", "Un|deux.", "Un\n\n* * *\n\nXdeux.\n"],
		["mise en forme", "**Un|deux**", "**Un**\n\n* * *\n\n**Xdeux**\n"],
		["texte sélectionné", "Un |mot| ici.", "Un mot\n\n* * *\n\nX ici.\n"],
		["avant un séparateur", "Un.|\n\n* * *", "Un.\n\n* * *\n\nX\n\n* * *\n"],
		["avant une citation", "Un.|\n\n> Cité.", "Un.\n\n* * *\n\nX\n\n> Cité.\n"],
		[
			"avant une définition de note",
			"Un.[^1]|\n\n[^1]: Note.",
			"Un.[^1]\n\n* * *\n\nX\n\n[^1]: Note.\n",
		],
		["dans une citation", "> Un.|", "> Un.\n>\n> * * *\n>\n> X\n"],
	])("%s", (_, before, after) => {
		const state = insert(stateOf(before));
		state.doc.check();
		expect(markdownOf(state.apply(state.tr.insertText("X")))).toBe(after);
		const markdown = markdownOf(state);
		expect(docToMarkdown(markdownToDoc(markdown))).toBe(markdown);
	});

	it("s'insère dans un document vide et après un séparateur sélectionné", () => {
		const doc = schema.nodeFromJSON(markdownToDoc(""));
		const empty = insert(EditorState.create({ doc }));
		expect(empty.doc.childCount).toBe(2);
		const selected = empty.apply(
			empty.tr.setSelection(NodeSelection.create(empty.doc, 0)),
		);
		const state = insert(selected);
		expect(state.doc.children.map(({ type }) => type.name)).toEqual([
			"horizontalRule",
			"horizontalRule",
			"paragraph",
		]);
		expect(state.selection.from).toBe(3);
	});

	it("garde tout le texte si tout est sélectionné", () => {
		const before = stateOf("Un.|\n\nDeux.");
		const state = insert(
			before.apply(before.tr.setSelection(new AllSelection(before.doc))),
		);
		expect(markdownOf(state)).toBe("Un.\n\nDeux.\n\n* * *\n");
	});

	it("s'annule en une fois", () => {
		const before = stateOf("Un|deux.");
		let state = insert(before);
		undo(state, (tr) => {
			state = state.apply(tr);
		});
		expect(state.doc.eq(before.doc)).toBe(true);
	});
});
