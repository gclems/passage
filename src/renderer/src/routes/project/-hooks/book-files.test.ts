import { markdownToDoc } from "@shared/markdown";
import { getSchema } from "@tiptap/core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import { deleteBook } from "@/routes/project/-hooks/book-files";
import {
	inspectDirectory,
	UnsavedTextError,
} from "@/routes/project/-hooks/document-files";
import { closeDocuments } from "@/routes/project/-hooks/save-documents";
import { useActiveDocumentStore } from "@/stores/active-document";
import { useOpenDocumentsStore } from "@/stores/open-documents";

const DOCUMENT = "books/b1/a.md";
const OTHER = "books/b10/a.md";
const TEXT = "---\ntitle: A\n---\n\nTexte.\n";

const schema = getSchema(editorExtensions({ placeholder: "" }));
const node = (body: string) => schema.nodeFromJSON(markdownToDoc(body));
const open = (path: string, text: string) => {
	const saved = node("Texte.\n");
	useOpenDocumentsStore
		.getState()
		.setDocument(path, { doc: node(text), saved, opened: saved });
};
const openPaths = () => Object.keys(useOpenDocumentsStore.getState().documents);
const active = () => useActiveDocumentStore.getState();

let disk: Record<string, string>;
const remove = vi.fn(async (_book: string, _expected: unknown) => undefined);

beforeEach(() => {
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	disk = { [DOCUMENT]: TEXT, [OTHER]: TEXT };
	remove.mockReset();
	const projectFs = {
		readFile: async (path: string) => disk[path],
		writeFile: async (path: string, content: string) => {
			disk[path] = content;
		},
		listDirectory: async () => [
			{ path: "a.md", isDirectory: false, version: disk[DOCUMENT] },
		],
		readTree: async () => ({
			kind: "directory",
			name: "p",
			path: "",
			children: [],
		}),
		deleteBook: remove,
		writeDraft: async () => undefined,
		removeDraft: async () => undefined,
	};
	vi.stubGlobal(
		"window",
		Object.assign(new EventTarget(), { api: { projectFs } }),
	);
	closeDocuments();
	active().setActiveDocument(DOCUMENT);
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

it("enregistre les textes du tome, puis ferme les siens et eux seuls", async () => {
	open(DOCUMENT, "Réécrit.\n");
	open(OTHER, "Texte.\n");
	const entries = await inspectDirectory("books/b1");
	expect(entries[0].version).toContain("Réécrit.");
	expect(await deleteBook("b1", entries)).toBe(true);
	expect(remove).toHaveBeenCalledWith("b1", entries);
	expect(openPaths()).toEqual([OTHER]);
	expect(active().activeDocument).toBeNull();
});

it("garde le document affiché si le tome n'a pas pu être supprimé", async () => {
	open(DOCUMENT, "Texte.\n");
	remove.mockRejectedValue(new Error("[projectFs:unknown]"));
	await expect(deleteBook("b1", [])).rejects.toThrow("unknown");
	expect(openPaths()).toEqual([DOCUMENT]);
	expect(active().activeDocument).toBe(DOCUMENT);
});

it("ne supprime rien si un texte est en conflit", async () => {
	open(DOCUMENT, "Réécrit.\n");
	disk[DOCUMENT] = TEXT.replace("Texte.", "Changé ailleurs.");
	await expect(inspectDirectory("books/b1")).rejects.toThrow(UnsavedTextError);
	await expect(deleteBook("b1", [])).rejects.toThrow(UnsavedTextError);
	expect(remove).not.toHaveBeenCalled();
});
