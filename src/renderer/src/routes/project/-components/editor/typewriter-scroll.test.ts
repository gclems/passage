import { markdownToDoc } from "@shared/markdown";
import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { beforeEach, describe, expect, it } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import { typewriterPlugin } from "@/routes/project/-components/editor/typewriter-scroll";

const LINE = 20;
/** Caractères par ligne, pour une mise en page simulée. */
const WIDTH = 10;

const schema = getSchema(editorExtensions({ placeholder: "" }));
let enabled = true;

beforeEach(() => {
	enabled = true;
});

/** Éditeur de 100 px de haut, où un paragraphe a une ligne tous les 10 caractères. */
function createEditor() {
	const plugin = typewriterPlugin(() => enabled);
	const viewport = {
		clientHeight: 100,
		scrollTop: 300,
		getBoundingClientRect: () => ({ top: 50 }),
	};
	let state = EditorState.create({
		doc: schema.nodeFromJSON(markdownToDoc("a".repeat(500))),
		plugins: [plugin],
	});
	const view = {
		get state() {
			return state;
		},
		dom: { closest: () => viewport },
		coordsAtPos(pos: number, side: number) {
			const offset = pos - 1;
			const line = Math.floor((side < 0 ? offset - 1 : offset) / WIDTH);
			const top = 50 + line * LINE - viewport.scrollTop;
			return { top, bottom: top + LINE, left: 0, right: 0 };
		},
	} as unknown as EditorView;

	return {
		viewport,
		/** Ligne au centre, la première étant 0. */
		centered: () => (viewport.scrollTop + 50 - LINE / 2) / LINE,
		press(key: string) {
			plugin.props.handleDOMEvents?.keydown?.call(plugin, view, {
				key,
				metaKey: false,
			} as KeyboardEvent);
		},
		select(anchor: number, head = anchor) {
			state = state.apply(
				state.tr.setSelection(
					TextSelection.create(state.doc, anchor + 1, head + 1),
				),
			);
		},
		type(text: string) {
			state = state.apply(state.tr.insertText(text));
		},
		scroll: () => plugin.props.handleScrollToSelection?.call(plugin, view),
	};
}

describe("défilement machine à écrire", () => {
	it("amène la ligne du curseur au centre", () => {
		const editor = createEditor();
		editor.select(205);
		expect(editor.scroll()).toBe(true);
		expect(editor.centered()).toBe(20);
	});

	it("laisse faire l'éditeur s'il est inactif ou pour une sélection", () => {
		const editor = createEditor();
		editor.select(205, 300);
		expect(editor.scroll()).toBe(false);
		editor.select(205);
		enabled = false;
		expect(editor.scroll()).toBe(false);
		expect(editor.viewport.scrollTop).toBe(300);
	});

	it("ne change de ligne qu'au premier caractère de la suivante", () => {
		const editor = createEditor();
		editor.select(209);
		editor.type("b");
		editor.scroll();
		expect(editor.centered()).toBe(20);
		editor.type("b");
		editor.scroll();
		expect(editor.centered()).toBe(21);
	});

	it("distingue le début d'une ligne et la fin de la précédente", () => {
		const editor = createEditor();
		editor.press("ArrowDown");
		editor.select(210);
		editor.scroll();
		expect(editor.centered()).toBe(21);

		editor.press("End");
		editor.select(205);
		editor.select(210);
		editor.scroll();
		expect(editor.centered()).toBe(20);
	});
});
