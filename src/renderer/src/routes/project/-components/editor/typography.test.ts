import { docToMarkdown, markdownToDoc } from "@shared/markdown";
import { getSchema } from "@tiptap/core";
import { history, redo, undo } from "@tiptap/pm/history";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import { typographyPlugin } from "@/routes/project/-components/editor/typography";

const schema = getSchema(editorExtensions({ placeholder: "" }));
let enabled = true;
const plugin = typographyPlugin(() => enabled);

beforeEach(() => {
	enabled = true;
});

/** Éditeur réduit à son état. « | » marque le curseur, à la fin par défaut. */
function editorOf(markdown: string) {
	const source = schema.nodeFromJSON(markdownToDoc(markdown || "|"));
	let cursor = -1;
	source.descendants((node, pos) => {
		const index = node.text?.indexOf("|") ?? -1;
		if (index >= 0) cursor = pos + index;
	});
	let state = EditorState.create({
		doc: source,
		plugins: [history(), plugin],
	});
	if (cursor >= 0) state = state.apply(state.tr.delete(cursor, cursor + 1));
	state = EditorState.create({
		doc: state.doc,
		plugins: [history(), plugin],
		selection:
			cursor >= 0
				? TextSelection.create(state.doc, cursor)
				: TextSelection.atEnd(state.doc),
	});
	const view = {
		state,
		composing: false,
		dispatch: (tr: EditorState["tr"]): void => {
			view.state = view.state.apply(tr);
		},
	};
	const asView = view as unknown as EditorView;

	/** Comme ProseMirror : proposé au plugin, sinon inséré tel quel. */
	const insert = (text: string) => {
		const { from, to } = view.state.selection;
		const deflt = () => view.state.tr.insertText(text);
		const { handleTextInput } = plugin.props;
		if (!handleTextInput?.call(plugin, asView, from, to, text, deflt)) {
			view.dispatch(deflt());
		}
	};
	return {
		view,
		insert,
		type: (text: string) => {
			for (const character of text) insert(character);
		},
		backspace: () =>
			plugin.props.handleKeyDown?.call(plugin, asView, {
				key: "Backspace",
			} as KeyboardEvent) ?? false,
		undo: () => undo(view.state, (tr) => view.dispatch(tr)),
		redo: () => redo(view.state, (tr) => view.dispatch(tr)),
		/** « _ » : espace insécable, « ~ » : espace fine insécable. */
		text: () =>
			view.state.doc
				.textBetween(0, view.state.doc.content.size, "¶", "\uFFFC")
				.replaceAll("\u00A0", "_")
				.replaceAll("\u202F", "~"),
	};
}

function typed(text: string, markdown = ""): string {
	const editor = editorOf(markdown);
	editor.type(text);
	return editor.text();
}

describe("typographie à la frappe", () => {
	it.each([
		// Guillemets.
		['"Bonjour", dit-il.', "«_Bonjour_», dit-il."],
		['Il dit "oui" et "non".', "Il dit «_oui_» et «_non_»."],
		['" Bonjour "', "«_Bonjour_»"],
		['"Viens !"', "«_Viens~!_»"],
		['"Un (ou "deux")', "«_Un (ou_»deux_»)"],
		['("oui")', "(«_oui_»)"],
		['l\'"ami"', "l’«_ami_»"],
		['""', "«_»"],
		['"Mais je --"', "«_Mais je —_»"],
		['"Mais je--" dit-il', "«_Mais je—_» dit-il"],
		['"Oui -- "non"', "«_Oui — «_non_»"],
		['Il dit:"Viens"', "Il dit_:«_Viens_»"],
		['Il dit :"Viens"', "Il dit_:«_Viens_»"],
		['Il dit: "Viens:"', "Il dit_: «_Viens_:_»"],
		['"Le "Titanic" coule"', "«_Le_»Titanic_» coule_»"],
		['- "Oui"', "—_«_Oui_»"],
		["«Oui»", "«_Oui_»"],
		["« Oui »", "«_Oui_»"],
		// Ponctuation haute.
		["Viens! Quoi? Oui; non: rien", "Viens~! Quoi~? Oui~; non_: rien"],
		["Viens ! Quoi ? Oui ; non : rien", "Viens~! Quoi~? Oui~; non_: rien"],
		["Quoi?! Non!! Hein??? Bah...?", "Quoi~?! Non~!! Hein~??? Bah…?"],
		["Quoi ?! Non !!", "Quoi~?! Non~!!"],
		["Lui (!) et (?)", "Lui (!) et (?)"],
		["!", "!"],
		[" !", " !"],
		["?", "?"],
		// Deux-points.
		["À 10:30 pile", "À 10:30 pile"],
		["En 1945: la paix", "En 1945_: la paix"],
		["En 1945 : la paix", "En 1945_: la paix"],
		["Il dit:", "Il dit_:"],
		// Adresses.
		[
			"Voir https://a.fr/l'a?b=1;c--d... Oui!",
			"Voir https://a.fr/l'a?b=1;c--d... Oui~!",
		],
		["www.a.fr/?b puis?", "www.a.fr/?b puis~?"],
		// Points de suspension.
		["Bah... oui", "Bah… oui"],
		["[...]", "[…]"],
		// Apostrophes.
		["l'ami d'aujourd'hui", "l’ami d’aujourd’hui"],
		// Tirets.
		["Lui -- elle -- rit", "Lui — elle — rit"],
		["rendez-vous", "rendez-vous"],
		["- Oui.", "—_Oui."],
		["-- Oui.", "—_Oui."],
		["—  Oui.", "—_Oui."],
		["-  Oui.", "—_Oui."],
		["a - b", "a - b"],
		["-5", "-5"],
		// Syntaxe affichée en texte brut.
		['[Alice]{ref=a.b alias="l\'é"}!', '[Alice]{ref=a.b alias="l\'é"}~!'],
		[
			'[^1]: Voir l\'auteur ! Et "lui"...',
			'[^1]: Voir l\'auteur ! Et "lui"...',
		],
		["Fin[^a--b]!", "Fin[^a--b]~!"],
	])("%s", (text, expected) => {
		expect(typed(text)).toBe(expected);
	});

	it.each([
		["devant une espace insécable", '"', "|\u00A0Oui", "«_Oui"],
		["au milieu d'une référence", "'", "[Léo]{ref=a.b|}", "[Léo]{ref=a.b'}"],
		[
			"entre deux espaces",
			'"oui"',
			"Il dit | et part",
			"Il dit «_oui_» et part",
		],
		["après un saut de ligne", "!", "Un\\\n|a", "Un\uFFFC!a"],
		["devant un texte existant", "- ", '|l\'ami : "oui"', '—_l\'ami : "oui"'],
		["paragraphe suivant", "- ", "Un.\n\n|Deux", "Un.¶—_Deux"],
		["dans une citation", "- ", "> |Oui", "—_Oui"],
	])("%s", (_, text, markdown, expected) => {
		expect(typed(text, markdown)).toBe(expected);
	});

	it("garde la mise en forme du caractère tapé", () => {
		const editor = editorOf("**Viens|** ici");
		editor.type("!");
		expect(docToMarkdown(editor.view.state.doc.toJSON())).toBe(
			"**Viens\u202F!** ici\n",
		);
	});

	it("ne fait rien si elle est désactivée, pendant une composition ou pour plusieurs caractères", () => {
		enabled = false;
		expect(typed("l'ami !")).toBe("l'ami !");
		enabled = true;
		const editor = editorOf("");
		editor.insert("l'ami !");
		editor.view.composing = true;
		editor.insert("'");
		expect(editor.text()).toBe("l'ami !'");
	});
});

describe("touche morte", () => {
	const compose = (after: string) => {
		vi.useFakeTimers();
		const editor = editorOf("");
		editor.type("l");
		editor.view.composing = true;
		editor.insert("'");
		editor.view.composing = false;
		plugin.props.handleDOMEvents?.compositionend?.call(
			plugin,
			editor.view as unknown as EditorView,
			{ data: "'" } as CompositionEvent,
		);
		editor.type(after);
		vi.runAllTimers();
		vi.useRealTimers();
		return editor;
	};

	it("remplace le caractère composé", () => {
		const editor = compose("");
		expect(editor.text()).toBe("l’");
		expect(editor.backspace()).toBe(true);
		expect(editor.text()).toBe("l'");
	});

	it("le remplace aussi si la frappe a continué", () => {
		const editor = compose("am");
		expect(editor.text()).toBe("l’am");
		expect(editor.backspace()).toBe(false);
		editor.type("i");
		expect(editor.text()).toBe("l’ami");
		editor.undo();
		editor.undo();
		expect(editor.text()).toBe("l'am");
	});
});

describe("annulation", () => {
	it.each([
		["Viens!", "Viens~!", "Viens!"],
		["Viens !", "Viens~!", "Viens !"],
		['"', "«_", '"'],
		["l'", "l’", "l'"],
		["Bah...", "Bah…", "Bah..."],
		["a--", "a—", "a--"],
		["- ", "—_", "- "],
		["En 1945: ", "En 1945_: ", "En 1945: "],
	])("%s", (text, replaced, original) => {
		for (const revert of ["undo", "backspace"] as const) {
			const editor = editorOf("");
			editor.type(text);
			expect(editor.text()).toBe(replaced);
			const { from } = editor.view.state.selection;
			expect(editor[revert]()).toBe(true);
			expect(editor.text()).toBe(original);
			// Le curseur reste derrière ce qu'on a tapé.
			expect(editor.view.state.selection.from).toBe(
				from - replaced.length + original.length,
			);
			// Retour arrière n'annule qu'une fois, puis efface normalement.
			expect(editor.backspace()).toBe(false);
			editor.type("x y");
			expect(editor.text()).toBe(`${original}x y`);
		}
	});

	it("n'emporte ni la saisie d'avant, ni celle d'après", () => {
		const editor = editorOf("");
		editor.type("Viens! Oui");
		editor.undo();
		expect(editor.text()).toBe("Viens~!");
		editor.undo();
		expect(editor.text()).toBe("Viens!");
		editor.redo();
		expect(editor.text()).toBe("Viens~!");
	});

	it("ne refait pas un remplacement annulé", () => {
		const quote = editorOf("");
		quote.type('"');
		quote.undo();
		quote.type('Oui" "non"');
		expect(quote.text()).toBe('"Oui" «_non_»');

		const dots = editorOf("");
		dots.type("Bah...");
		dots.undo();
		dots.type(". Oui");
		expect(dots.text()).toBe("Bah.... Oui");

		const dialogue = editorOf("");
		dialogue.type("--");
		dialogue.undo();
		dialogue.type(" Oui");
		expect(dialogue.text()).toBe("-- Oui");
	});

	it("retour arrière efface normalement après un déplacement du curseur", () => {
		const editor = editorOf("");
		editor.type("Viens!");
		const { tr, doc } = editor.view.state;
		editor.view.dispatch(tr.setSelection(TextSelection.create(doc, 2)));
		expect(editor.backspace()).toBe(false);
	});
});

it("le texte obtenu garde l'invariant Markdown", () => {
	const lines = [
		'- "Viens!" dit-il... Puis: "Non?!" Et -- enfin -- rien.',
		"-- Oui.",
		"- ",
		'"',
		"Il pleut! -- Elle sort. - Non; l'ami?",
	];
	for (const mark of ["", "**", "*"]) {
		for (const line of lines) {
			const editor = editorOf(`${mark}x|${mark}`);
			editor.view.dispatch(editor.view.state.tr.delete(1, 2));
			editor.view.dispatch(
				editor.view.state.tr.setStoredMarks(
					{ "": [], "**": [schema.mark("bold")], "*": [schema.mark("italic")] }[
						mark
					] ?? [],
				),
			);
			editor.type(line);
			const markdown = docToMarkdown(editor.view.state.doc.toJSON());
			expect(docToMarkdown(markdownToDoc(markdown))).toBe(markdown);
			const reread = schema.nodeFromJSON(markdownToDoc(markdown));
			expect(reread.textContent.trim()).toBe(
				editor.view.state.doc.textContent.trim(),
			);
		}
	}
});
