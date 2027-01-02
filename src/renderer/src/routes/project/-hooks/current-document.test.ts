import { markdownToDoc } from "@shared/markdown";
import { getSchema } from "@tiptap/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import { readCurrentDocument } from "@/routes/project/-hooks/current-document";
import { useOpenDocumentsStore } from "@/stores/open-documents";

const PATH = "books/b1/a.md";
const schema = getSchema(editorExtensions({ placeholder: "" }));
const node = (body: string) => schema.nodeFromJSON(markdownToDoc(body));

let content: string | Error;

function openDocument(body: string, saved: string): void {
	useOpenDocumentsStore.getState().setDocument(PATH, {
		doc: node(body),
		saved: node(saved),
		opened: node(saved),
	});
}

beforeEach(() => {
	content = "---\ntitle: A # note\n---\n\nDisque.\n";
	useOpenDocumentsStore.getState().reset();
	const readFile = async () => {
		if (content instanceof Error) throw content;
		return content;
	};
	vi.stubGlobal("window", { api: { projectFs: { readFile } } });
});

describe("readCurrentDocument", () => {
	it("donne le fichier tel quel s'il n'y a rien à enregistrer", async () => {
		openDocument("Disque.", "Disque.");
		expect(await readCurrentDocument(PATH)).toEqual({
			content,
			isUnsaved: false,
		});
	});

	it("comprend le texte et le résumé pas encore enregistrés", async () => {
		openDocument("Éditeur.", "Disque.");
		useOpenDocumentsStore
			.getState()
			.setSummary(PATH, { text: "Résumé", base: "", conflict: null });
		expect(await readCurrentDocument(PATH)).toEqual({
			content: "---\ntitle: A # note\nsummary: Résumé\n---\n\nÉditeur.\n",
			isUnsaved: true,
		});
	});

	it("signale un fichier disparu, mais pas un fichier illisible", async () => {
		content = new Error("[projectFs:notFound]");
		expect(await readCurrentDocument(PATH)).toEqual({
			content: null,
			isUnsaved: false,
		});
		content = new Error("[projectFs:permissionDenied]");
		await expect(readCurrentDocument(PATH)).rejects.toThrow();
	});
});
