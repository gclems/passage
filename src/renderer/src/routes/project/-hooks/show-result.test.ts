import type { SearchQuery } from "@shared/text-search";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
	createSearcher,
	type SearchedDocument,
} from "@/routes/project/-hooks/search-files";
import { showAdjacentResult } from "@/routes/project/-hooks/show-result";
import { useActiveBookStore } from "@/stores/active-book";
import { useActiveDocumentStore } from "@/stores/active-document";

const query: SearchQuery = { text: "mot", wholeWord: false, exact: false };
const document: SearchedDocument = {
	filePath: "a",
	title: "A",
	location: [],
	book: "book2",
	body: "Un mot.\n",
};
const results = await createSearcher()(
	{ documents: [document], trash: [] },
	{},
	{ query, scope: "project", includeTrash: false, path: null },
);

/** focus : sélecteur auquel répond l'élément qui a le focus. */
function stubPage({ dialog = false, focus = "" }): void {
	vi.stubGlobal("document", {
		body: {},
		activeElement: {
			closest: (selector: string) => (selector === focus ? {} : null),
		},
		querySelector: (selector: string) =>
			dialog && selector.includes('[role="dialog"]') ? {} : null,
	});
}

describe("résultat suivant", () => {
	beforeEach(() => {
		useActiveDocumentStore.getState().reset();
		useActiveBookStore.getState().reset();
		return () => vi.unstubAllGlobals();
	});

	it("ouvre le document et son tome", () => {
		stubPage({ focus: ".tiptap" });
		showAdjacentResult(results, 1);
		expect(useActiveBookStore.getState().activeBook).toBe("book2");
		expect(useActiveDocumentStore.getState()).toMatchObject({
			activeDocument: "a",
			target: { query, match: { from: 4, to: 7 }, shouldFocus: true },
		});
	});

	it("laisse le focus à un champ", () => {
		stubPage({ focus: "input" });
		showAdjacentResult(results, 1);
		expect(useActiveDocumentStore.getState().target?.shouldFocus).toBe(false);
	});

	it("ne fait rien derrière une fenêtre de dialogue", () => {
		stubPage({ dialog: true, focus: ".tiptap" });
		showAdjacentResult(results, 1);
		showAdjacentResult(results, -1);
		expect(useActiveDocumentStore.getState()).toMatchObject({
			activeDocument: null,
			target: null,
		});
	});
});
