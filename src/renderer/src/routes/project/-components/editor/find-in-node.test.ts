import { markdownToDoc } from "@shared/markdown";
import type { SearchQuery } from "@shared/text-search";
import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import type { DecorationSet } from "@tiptap/pm/view";
import { describe, expect, it } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import {
	findInNode,
	relocateMatch,
} from "@/routes/project/-components/editor/find-in-node";

const schema = getSchema(editorExtensions({ placeholder: "" }));
const toDoc = (markdown: string) =>
	schema.nodeFromJSON(markdownToDoc(markdown));
const query = (text: string, exact = false): SearchQuery => ({
	text,
	exact,
	wholeWord: false,
});

/** Texte de l'éditeur aux positions trouvées. */
const find = (markdown: string, text: string) => {
	const doc = toDoc(markdown);
	return findInNode(doc, query(text)).map(({ from, to }) => {
		// La position est valable dans l'éditeur, comme sélection.
		expect(TextSelection.create(doc, from, to)).toMatchObject({ from, to });
		return doc.textBetween(from, to, "¶", "⏎");
	});
};

describe("recherche dans un document", () => {
	it.each([
		[
			"gras et italique",
			"Un **mot** *très* gras.\n",
			"mot tres gras",
			"mot très gras",
		],
		["dans un mot", "Un m**o**t.\n", "mot", "mot"],
		[
			"une phrase par ligne",
			"Il pleut.\nElle sort.\n",
			"pleut. elle",
			"pleut. Elle",
		],
		["saut de ligne", "Un vers\\\nun autre\n", "vers un", "vers⏎un"],
		["citation", "Un.\n\n> Deux\n> trois.\n", "deux trois", "Deux trois"],
		["après un séparateur", "Un.\n\n* * *\n\nDeux.\n", "deux", "Deux"],
		["échappement", "Un \\*astérisque\\*\n", "*aste", "*asté"],
		[
			"note",
			"Fin.[^1]\n\n[^1]: Une *longue* note.\n",
			"longue note",
			"longue note",
		],
		[
			"petites capitales",
			"[**Mar**]{.smallcaps}ie\n",
			"marie",
			"Mar]{.smallcaps}ie",
		],
	])("%s", (_, markdown, text, expected) => {
		expect(find(markdown, text)).toEqual([expected]);
	});

	it("ne trouve rien à cheval sur deux paragraphes", () => {
		expect(find("Un mot\n\nsuivant.\n", "mot suivant")).toEqual([]);
		expect(find("> Un mot\n\nsuivant.\n", "mot suivant")).toEqual([]);
	});

	it("garde les deux façons de comparer un même paragraphe", () => {
		const doc = toDoc("Été, ete.\n");
		expect(findInNode(doc, query("ete"))).toHaveLength(2);
		expect(findInNode(doc, query("ete", true))).toHaveLength(1);
		expect(findInNode(doc, query("ete"))).toHaveLength(2);
	});
});

describe("document changé depuis la recherche", () => {
	const mot = query("mot");
	const [match] = findInNode(toDoc("Autre.\n\nUn mot.\n"), mot);
	const relocate = (markdown: string) => {
		const doc = toDoc(markdown);
		const index = findInNode(doc, mot).findIndex(
			({ from }) => from === relocateMatch(doc, mot, match)?.from,
		);
		return index === -1 ? null : index;
	};

	it.each([
		["inchangé", "Autre.\n\nUn mot.\n", 0],
		["paragraphe déplacé", "Nouveau mot.\n\nAutre.\n\nUn mot.\n", 1],
		["resté en place malgré un double", "Autre.\n\nUn mot.\n\nUn mot.\n", 0],
		["lequel des deux ?", "Un mot.\n\nAutre.\n\nUn mot.\n", null],
		["paragraphe modifié", "Autre.\n\nUn seul mot.\n", null],
		["paragraphe supprimé", "Autre.\n", null],
	])("%s", (_, markdown, expected) => {
		expect(relocate(markdown)).toBe(expected);
	});
});

describe("surlignage", () => {
	it("suit le texte et la sélection, sans changer le document", async () => {
		const { SearchHighlight } = await import(
			"@/routes/project/-components/editor/search-highlight"
		);
		const addPlugins = SearchHighlight.config
			.addProseMirrorPlugins as () => EditorState["plugins"];
		const [plugin] = addPlugins.call(null as never);
		let state = EditorState.create({
			doc: toDoc("Un mot, un mot.\n"),
			plugins: [plugin],
		});
		const classes = () =>
			(
				plugin.props.decorations?.call(plugin, state) as
					| DecorationSet
					| undefined
			)
				?.find()
				.map(({ from }) => from)
				.sort((a, b) => a - b);
		expect(classes()).toEqual([]);

		const start = state.tr.setMeta(plugin, query("mot"));
		expect(start.docChanged).toBe(false);
		state = state.apply(start);
		expect(classes()).toEqual([4, 12]);

		// Le résultat sélectionné est surligné une seconde fois.
		state = state.apply(
			state.tr.setSelection(TextSelection.create(state.doc, 4, 7)),
		);
		expect(classes()).toHaveLength(3);

		state = state.apply(state.tr.insertText("Le ", 1));
		expect(classes()).toEqual([7, 7, 15]);

		state = state.apply(state.tr.setMeta(plugin, null));
		expect(classes()).toEqual([]);
	});
});
