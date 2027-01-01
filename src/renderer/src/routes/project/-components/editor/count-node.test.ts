import { markdownToDoc } from "@shared/markdown";
import { countDoc } from "@shared/text-count";
import { getSchema } from "@tiptap/core";
import { AllSelection, NodeSelection, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import {
	countNode,
	countSelection,
} from "@/routes/project/-components/editor/count-node";
import { editorExtensions } from "@/routes/project/-components/editor/extensions";

const schema = getSchema(editorExtensions({ placeholder: "" }));
const json = markdownToDoc(
	"Un *mot*\\\nici.[^1]\n\n> Cité deux.\n\n* * *\n\nFin.\n",
);
const doc = schema.nodeFromJSON(json);

describe("compte de l'éditeur", () => {
	it("compte comme pour un fichier", () => {
		expect(countNode(doc)).toEqual(countDoc(json));
		expect(countNode(doc)).toEqual({
			words: 6,
			characters: 24,
			charactersWithoutSpaces: 22,
		});
	});

	it("compte la sélection, sur plusieurs blocs", () => {
		expect(countSelection(new AllSelection(doc))).toEqual(countNode(doc));
		// « mot », « ici. » et « Ci ».
		const end = doc.child(0).nodeSize + 2 + 2;
		expect(countSelection(TextSelection.create(doc, 4, end))).toEqual({
			words: 3,
			characters: 9,
			charactersWithoutSpaces: 9,
		});
	});

	it("ne renvoie rien sans texte sélectionné", () => {
		expect(countSelection(TextSelection.create(doc, 2))).toBeNull();
		const rule = doc.child(0).nodeSize + doc.child(1).nodeSize;
		expect(countSelection(NodeSelection.create(doc, rule))).toBeNull();
	});
});
