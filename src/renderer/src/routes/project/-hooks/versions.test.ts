import { markdownToDoc } from "@shared/markdown";
import { getSchema } from "@tiptap/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { editorExtensions } from "@/routes/project/-components/editor/extensions";
import {
	autoSaveDocuments,
	closeDocuments,
	enqueue,
} from "@/routes/project/-hooks/save-documents";
import {
	createVersion,
	restoreVersion,
} from "@/routes/project/-hooks/versions";
import { useActiveDocumentStore } from "@/stores/active-document";
import { isUnsaved, useOpenDocumentsStore } from "@/stores/open-documents";
import { useProjectTreeStore } from "@/stores/project-tree";

const A = "books/b1/a.md";
const B = "books/b1/b.md";
const schema = getSchema(editorExtensions({ placeholder: "" }));
const node = (body: string) => schema.nodeFromJSON(markdownToDoc(body));
const file = (body: string) => `---\ntitle: Titre\n---\n\n${body}\n`;

let disk: Record<string, string>;
let writeError: Error | null;
/** Disque au moment où le main est appelé. */
let seen: Record<string, string> | null;

const create = vi.fn();
const restore = vi.fn();
const store = () => useOpenDocumentsStore.getState();

/** Document ouvert, modifié si body diffère de saved. */
function openDocument(path: string, body: string, saved = body): void {
	disk[path] = file(saved);
	store().setDocument(path, {
		doc: node(body),
		saved: node(saved),
		opened: node(saved),
	});
}

beforeEach(() => {
	disk = {};
	writeError = null;
	seen = null;
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	create.mockReset().mockImplementation(async () => {
		seen = { ...disk };
		return { status: "done", excluded: [] };
	});
	restore.mockReset();
	const projectFs = {
		readFile: async (path: string) => {
			if (path in disk) return disk[path];
			throw new Error("[projectFs:notFound]");
		},
		writeFile: async (path: string, content: string) => {
			if (writeError) throw writeError;
			disk[path] = content;
		},
		readTree: async () => ({
			kind: "directory",
			name: "",
			path: "",
			children: [],
		}),
		writeDraft: async () => undefined,
		removeDraft: async () => undefined,
	};
	vi.stubGlobal("window", {
		api: { projectFs, versions: { create, restore } },
	});
	closeDocuments();
	useActiveDocumentStore.getState().reset();
	useProjectTreeStore.getState().reset();
});

describe("createVersion", () => {
	it("enregistre d'abord les textes modifiés", async () => {
		openDocument(A, "Nouveau.", "Ancien.");
		expect(await createVersion("v1")).toEqual({
			status: "done",
			excluded: [],
		});
		expect(create).toHaveBeenCalledWith("v1");
		expect(seen?.[A]).toContain("Nouveau.");
		expect(isUnsaved(store().documents[A])).toBe(false);
	});

	it("ne crée rien si un texte ne peut pas être enregistré", async () => {
		openDocument(A, "Nouveau.", "Ancien.");
		writeError = new Error("disque plein");
		expect(await createVersion("v1")).toEqual({
			status: "saveFailed",
			files: [A],
		});
		expect(create).not.toHaveBeenCalled();
	});

	it("ne crée rien tant qu'un conflit est en suspens, et repose la question", async () => {
		openDocument(A, "Nouveau.", "Ancien.");
		disk[A] = file("Ailleurs.");
		await autoSaveDocuments();
		const body = store().conflicts[A].body;
		store().setConflict(A, { body, postponed: true });
		expect(await createVersion("v1")).toEqual({ status: "conflict" });
		expect(store().conflicts[A].postponed).toBe(false);
		expect(create).not.toHaveBeenCalled();
	});

	it("ne crée rien si un résumé est en conflit", async () => {
		openDocument(A, "Texte.");
		store().setSummary(A, { text: "moi", base: "avant", conflict: null });
		disk[A] = "---\ntitle: Titre\nsummary: autre\n---\n\nTexte.\n";
		expect(await createVersion("v1")).toEqual({
			status: "saveFailed",
			files: [A],
		});
		expect(create).not.toHaveBeenCalled();
	});
});

describe("restoreVersion", () => {
	it("recharge les documents ouverts sans conflit, et ferme ceux retirés", async () => {
		openDocument(A, "Actuel, non enregistré.", "Actuel.");
		openDocument(B, "Ajouté depuis.");
		useActiveDocumentStore.getState().setActiveDocument(B);
		restore.mockImplementation(async () => {
			expect(disk[A]).toContain("non enregistré");
			disk[A] = file("D'avant.");
			delete disk[B];
			return { status: "done", deleted: [B], recorded: true, excluded: [] };
		});
		await restoreVersion({ version: "x", path: null });
		const { documents, conflicts } = store();
		expect(documents[A].doc.textContent).toBe("D'avant.");
		expect(isUnsaved(documents[A])).toBe(false);
		expect(documents[B]).toBeUndefined();
		expect(conflicts).toEqual({});
		expect(useActiveDocumentStore.getState().activeDocument).toBeNull();
	});

	it("met l'éditeur à jour avant toute opération suivante", async () => {
		openDocument(A, "Actuel.");
		let text: string | undefined;
		let next: Promise<void> | undefined;
		restore.mockImplementation(async () => {
			// Demandée pendant la restauration, comme un enregistrement automatique.
			next = enqueue(async () => {
				text = store().documents[A].doc.textContent;
			});
			disk[A] = file("D'avant.");
			return { status: "done", deleted: [], recorded: true, excluded: [] };
		});
		await restoreVersion({ version: "x", path: A });
		await next;
		expect(text).toBe("D'avant.");
		expect(useActiveDocumentStore.getState().activeDocument).toBe(A);
	});

	it("recharge aussi ce qu'une restauration interrompue a déjà changé", async () => {
		openDocument(A, "Actuel.");
		restore.mockImplementation(async () => {
			disk[A] = file("D'avant.");
			return { status: "error", code: "fileInUse", partial: true, deleted: [] };
		});
		expect(await restoreVersion({ version: "x", path: null })).toMatchObject({
			code: "fileInUse",
		});
		expect(store().documents[A].doc.textContent).toBe("D'avant.");
	});

	it("ne restaure rien si un texte ne peut pas être enregistré", async () => {
		openDocument(A, "Nouveau.", "Ancien.");
		writeError = new Error("disque plein");
		expect(await restoreVersion({ version: "x", path: A })).toEqual({
			status: "saveFailed",
			files: [A],
		});
		expect(restore).not.toHaveBeenCalled();
	});
});
