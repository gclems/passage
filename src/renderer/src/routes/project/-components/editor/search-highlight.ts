import type { SearchQuery } from "@shared/text-search";
import { type Editor, Extension } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { findInNode } from "@/routes/project/-components/editor/find-in-node";

type Highlight = {
	query: SearchQuery | null;
	matches: { from: number; to: number }[];
	decorations: DecorationSet;
};

const NONE: Highlight = {
	query: null,
	matches: [],
	decorations: DecorationSet.empty,
};

// Au-delà, les surligner ralentirait la saisie. La liste, elle, les compte tous.
const MAX_HIGHLIGHTS = 2000;

const key = new PluginKey<Highlight>("searchHighlight");

/**
 * Surligne les résultats de la recherche, et davantage celui qui est
 * sélectionné. Purement visuel (des décorations) : ni le document ni
 * l'historique d'annulation ne changent.
 */
export const SearchHighlight = Extension.create({
	name: "searchHighlight",

	addProseMirrorPlugins() {
		return [
			new Plugin<Highlight>({
				key,
				state: {
					init: () => NONE,
					apply(tr, current) {
						const query: SearchQuery | null | undefined = tr.getMeta(key);
						if (query !== undefined) return highlight(tr.doc, query);
						return tr.docChanged ? highlight(tr.doc, current.query) : current;
					},
				},
				props: {
					decorations(state) {
						const { matches, decorations } = key.getState(state) ?? NONE;
						const { from, to, empty } = state.selection;
						const isMatch =
							!empty &&
							matches.some((match) => match.from === from && match.to === to);
						if (!isMatch) return decorations;
						return decorations.add(state.doc, [
							Decoration.inline(from, to, { class: "search-match-current" }),
						]);
					},
				},
			}),
		];
	},
});

function highlight(doc: Node, query: SearchQuery | null): Highlight {
	if (!query) return NONE;
	const matches = findInNode(doc, query);
	return {
		query,
		matches,
		decorations: DecorationSet.create(
			doc,
			matches
				.slice(0, MAX_HIGHLIGHTS)
				.map(({ from, to }) =>
					Decoration.inline(from, to, { class: "search-match" }),
				),
		),
	};
}

/** null : plus rien n'est surligné. */
export function setSearchHighlight(
	{ view }: Editor,
	query: SearchQuery | null,
): void {
	if (key.getState(view.state)?.query === query) return;
	view.dispatch(view.state.tr.setMeta(key, query));
}
